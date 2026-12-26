'use client';

import { useCallback, useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { PrintOutlined as ImprimirIcon } from '@mui/icons-material';
import { EnLoteContext } from './BarraImpresion';
import { CATALOGO_IMPRESIONES } from './catalogoImpresiones';
import { EtiquetasImpresion } from './EtiquetasImpresion';
import { ExportListImpresion } from './ExportListImpresion';
import { FitoImpresion } from './FitoImpresion';
import { FormaAImpresion } from './FormaAImpresion';
import { GuiasHijasImpresion } from './GuiasHijasImpresion';
import { ManifiestoImpresion } from './ManifiestoImpresion';

export const MAX_LOTE = 60;

const COMPONENTES: Record<string, React.ComponentType<{ id: number }>> = {
  'guias-hijas': GuiasHijasImpresion,
  manifiesto: ManifiestoImpresion,
  'export-list': ExportListImpresion,
  etiquetas: EtiquetasImpresion,
  'forma-a': FormaAImpresion,
  fito: FitoImpresion,
};

const CON_OPCIONES = { conOpciones: true };
/** Las etiquetas cambian el tamaño del papel: en lote van todas con el de por defecto. */
const SIN_OPCIONES = { conOpciones: false };

// Las hojas que traen su propia barra (guías hijas, manifiesto) la pierden dentro del lote.
const CSS = `
.lote .MuiStack-root.no-imprimir:not(.lote-opciones) { display: none !important; }
.lote [data-lote-item] > .MuiBox-root { min-height: 0 !important; background: transparent !important; }
@media print {
  .lote { min-height: 0 !important; background: #fff !important; }
  .lote .no-imprimir, .lote .MuiAlert-root, .lote .MuiCircularProgress-root { display: none !important; }
  .lote .hawb-hojas { position: static !important; display: block !important; }
  .lote [data-lote-item]:not(:has([class$='-hojas'])) { display: none; }
  .lote [data-lote-item] ~ [data-lote-item] { break-before: page; page-break-before: always; }
}
`;

/*
 * El manifiesto de LAN va en vertical y el general en horizontal: con páginas con
 * nombre cada uno conserva su papel aunque se mezclen aerolíneas en el lote. El
 * número de página se quita porque contaría el lote entero. Va DESPUÉS de las hojas:
 * Chrome da prioridad al @page del último <style>, aunque el otro tenga nombre.
 */
const CSS_MANIFIESTO = `
@page man-general { size: A4 landscape; margin: 10mm 10mm 12mm; @bottom-right { content: none; } }
@page man-lan { size: A4 portrait; margin: 7mm; @bottom-right { content: none; } }
@media print {
  .lote .man { page: man-general; }
  .lote .man-lan { page: man-lan; }
}
`;

interface Estado {
  listo: boolean;
  /** Posiciones (desde 1) de las guías que no se pudieron armar. */
  fallidas: number[];
}

/**
 * Un mismo documento para varias guías: la misma hoja de siempre una vez por
 * guía, con salto de página entre guías y una sola barra.
 */
export function LoteImpresion({ doc, ids }: { doc: string; ids: number[] }) {
  const item = CATALOGO_IMPRESIONES.find((c) => c.clave === doc && c.enLote);
  const Hoja = item ? COMPONENTES[item.clave] : undefined;
  const excede = ids.length > MAX_LOTE;
  const [estado, setEstado] = useState<Estado>({ listo: false, fallidas: [] });

  // Cada hoja carga sus datos por su cuenta: se mira lo que ya está dibujado.
  const observar = useCallback((nodo: HTMLDivElement | null) => {
    if (!nodo) return;
    const revisar = () => {
      const items = [...nodo.querySelectorAll('[data-lote-item]')];
      let armadas = 0;
      const fallidas: number[] = [];
      items.forEach((el, i) => {
        if (el.querySelector('[class$="-hojas"]')) armadas++;
        else if (el.querySelector('.MuiAlert-standardError')) fallidas.push(i + 1);
      });
      const listo = armadas > 0 && armadas + fallidas.length === items.length && !nodo.querySelector('.MuiCircularProgress-root');
      setEstado((e) => (e.listo === listo && e.fallidas.join() === fallidas.join() ? e : { listo, fallidas }));
    };
    const observador = new MutationObserver(revisar);
    observador.observe(nodo, { childList: true, subtree: true });
    revisar();
    return () => observador.disconnect();
  }, []);

  const problema = !item
    ? 'Ese documento no se puede imprimir en lote.'
    : ids.length === 0
      ? 'No se eligió ninguna guía.'
      : excede
        ? `Son ${ids.length} guías y el máximo por lote es ${MAX_LOTE}. Vuelve atrás y marca menos.`
        : null;

  return (
    <Box className="lote" sx={{ bgcolor: '#e5e7eb', minHeight: '100vh' }}>
      <style>{CSS}</style>
      <Box
        className="no-imprimir"
        sx={{
          display: 'flex',
          gap: 2,
          alignItems: 'center',
          position: 'sticky',
          top: 0,
          zIndex: 2,
          bgcolor: 'background.paper',
          px: 3,
          py: 1.5,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Typography variant="subtitle1" fontWeight={600} sx={{ flex: 1 }}>
          {item ? `${item.titulo} · ${ids.length} ${ids.length === 1 ? 'guía' : 'guías'}` : 'Impresión en lote'}
        </Typography>
        <Button variant="contained" startIcon={<ImprimirIcon />} disabled={!!problema || !estado.listo} onClick={() => window.print()}>
          Imprimir
        </Button>
        <Button onClick={() => window.close()} sx={{ color: 'text.secondary' }}>
          Cerrar
        </Button>
      </Box>
      {problema && (
        <Alert severity="warning" sx={{ m: 3 }} className="no-imprimir">
          {problema}
        </Alert>
      )}
      {!problema && estado.fallidas.length > 0 && (
        <Alert severity="warning" sx={{ m: 3, mb: 0 }} className="no-imprimir">
          No se imprimirán las guías en la posición {estado.fallidas.join(', ')}: el motivo está en su lugar, más abajo.
        </Alert>
      )}
      {!problema && Hoja && (
        <EnLoteContext.Provider value={doc === 'etiquetas' ? SIN_OPCIONES : CON_OPCIONES}>
          <div ref={observar}>
            {ids.map((id, i) => (
              <div key={id} data-lote-item>
                <Stack className="no-imprimir lote-opciones" alignItems="center" sx={{ pt: 2 }}>
                  <Typography variant="caption" color="text.secondary">
                    Guía {i + 1} de {ids.length}
                  </Typography>
                </Stack>
                <Hoja id={id} />
              </div>
            ))}
          </div>
        </EnLoteContext.Provider>
      )}
      {doc === 'manifiesto' && <style>{CSS_MANIFIESTO}</style>}
    </Box>
  );
}
