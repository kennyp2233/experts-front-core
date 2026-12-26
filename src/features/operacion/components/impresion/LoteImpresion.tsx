'use client';

import { Component, useCallback, useState } from 'react';
import useSWR from 'swr';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { PrintOutlined as ImprimirIcon } from '@mui/icons-material';
import { operacionService } from '../../services/operacion.service';
import { formatoAwb } from '../../utils/formato';
import { AnexoConsolidadoImpresion } from './AnexoConsolidadoImpresion';
import { BotonCerrar, EnLoteContext, useTituloPestana } from './BarraImpresion';
import { CATALOGO_IMPRESIONES, MAX_DOCUMENTOS, MAX_LOTE } from './catalogoImpresiones';
import { EtiquetasImpresion } from './EtiquetasImpresion';
import { ExportListImpresion } from './ExportListImpresion';
import { FacturaComercialImpresion } from './FacturaComercialImpresion';
import { FitoImpresion } from './FitoImpresion';
import { FormaAImpresion } from './FormaAImpresion';
import { GuiaMadreImpresion } from './GuiaMadreImpresion';
import { GuiasHijasClienteImpresion } from './GuiasHijasClienteImpresion';
import { GuiasHijasImpresion } from './GuiasHijasImpresion';
import { LiquidacionClienteImpresion } from './LiquidacionClienteImpresion';
import { ManifiestoImpresion } from './ManifiestoImpresion';

const COMPONENTES: Record<string, React.ComponentType<{ id: number }>> = {
  'guia-madre': GuiaMadreImpresion,
  'guias-hijas': GuiasHijasImpresion,
  manifiesto: ManifiestoImpresion,
  'liquidacion-cliente': LiquidacionClienteImpresion,
  'export-list': ExportListImpresion,
  etiquetas: EtiquetasImpresion,
  'forma-a': FormaAImpresion,
  'factura-comercial': FacturaComercialImpresion,
  'guias-hijas-cliente': GuiasHijasClienteImpresion,
  'anexo-consolidado': AnexoConsolidadoImpresion,
  fito: FitoImpresion,
};

const CON_OPCIONES = { conOpciones: true };
/** Las etiquetas cambian el tamaño del papel: en lote van todas con el de por defecto. El juego, también. */
const SIN_OPCIONES = { conOpciones: false };

// Las hojas que traen su propia barra (guías hijas, manifiesto, liquidación) la pierden dentro del lote.
const CSS = `
.lote .MuiStack-root.no-imprimir:not(.lote-opciones) { display: none !important; }
.lote [data-lote-item] > .MuiBox-root { min-height: 0 !important; background: transparent !important; }
@media print {
  .lote { min-height: 0 !important; background: #fff !important; }
  .lote .no-imprimir, .lote .MuiAlert-root, .lote .MuiCircularProgress-root { display: none !important; }
  .lote .hawb-hojas, .lote .gm-hojas { position: static !important; display: block !important; }
  .lote [data-lote-item]:not(:has([class$='-hojas'] > *)) { display: none; }
  .lote [data-lote-item] ~ [data-lote-item] { break-before: page; page-break-before: always; }
}
`;

/*
 * Cada documento tiene su orientación y sus márgenes: con páginas con nombre los
 * conserva aunque se mezclen en un mismo trabajo (los valores son los del @page de
 * cada hoja; la guía madre, que no fija papel, va en A4). El número de página se
 * quita porque contaría el lote entero. Va DESPUÉS de las hojas: Chrome da
 * prioridad al @page del último <style>, aunque el otro tenga nombre.
 */
const CSS_PAGINAS = `
@page man-general { size: A4 landscape; margin: 10mm 10mm 12mm; @bottom-right { content: none; } }
@page man-lan { size: A4 portrait; margin: 7mm; @bottom-right { content: none; } }
@page a4-madre { size: A4 portrait; margin: 7mm; @bottom-right { content: none; } }
@page a4-vertical { size: A4 portrait; margin: 8mm; @bottom-right { content: none; } }
@page a4-horizontal { size: A4 landscape; margin: 8mm; @bottom-right { content: none; } }
@page a4-anexo { size: A4 portrait; margin: 10mm; @bottom-right { content: none; } }
@page a4-liquidacion { size: A4 portrait; margin: 12mm; @bottom-right { content: none; } }
@media screen {
  .lote .fc-hojas .fc { width: 194mm; }
  .lote .fc-hojas[data-horizontal] .fc { width: 281mm; }
}
@media print {
  .lote .man { page: man-general; }
  .lote .man-lan { page: man-lan; }
  .lote .gm-hojas { page: a4-madre; }
  .lote .hawb-hojas, .lote .hc-hojas, .lote .fito-hojas, .lote .fc-hojas { page: a4-vertical; }
  .lote .el-hojas, .lote .fc-hojas[data-horizontal] { page: a4-horizontal; }
  .lote .ac-hojas { page: a4-anexo; }
  .lote .liq-hojas { page: a4-liquidacion; }
}
`;

interface Problema {
  /** Posición del documento en el lote. */
  i: number;
  motivo: string;
}

interface Estado {
  /** Documentos que ya se ven y se pueden imprimir. */
  armados: number;
  /** Ya no queda ninguno cargando. */
  completo: boolean;
  /** Los que no se pudieron armar: no se imprimen. */
  fallidos: Problema[];
  /** Se imprimen, pero con algo por revisar. */
  avisos: Problema[];
}

const texto = (el: Element) => (el.querySelector('.MuiAlert-message') ?? el).textContent?.trim() ?? '';

/** Si una hoja se cae al dibujarse, el resto del lote sigue. */
class LimiteHoja extends Component<{ children: React.ReactNode }, { fallo: boolean }> {
  state = { fallo: false };
  static getDerivedStateFromError() {
    return { fallo: true };
  }
  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <Alert severity="error" sx={{ m: 1 }} className="no-imprimir">
        No se pudo armar este documento.
      </Alert>
    );
  }
}

/** Números de las guías que no vinieron en el enlace, para nombrarlas. De a pocas, para no cargar el servidor. */
function useNumerosGuia(guias: ReadonlyArray<{ id: number; numeroGuia: string }>, activo: boolean) {
  const faltan = activo ? guias.filter((g) => !g.numeroGuia).map((g) => g.id) : [];
  const { data } = useSWR(
    faltan.length ? ['operacion/numeros-guia', faltan.join()] : null,
    async () => {
      const numeros = new Map<number, string>();
      for (let i = 0; i < faltan.length; i += 5) {
        await Promise.all(
          faltan.slice(i, i + 5).map(async (id) => {
            const c = await operacionService.coordinacion(id).catch(() => null);
            if (c?.numeroGuia) numeros.set(id, c.numeroGuia);
          }),
        );
      }
      return numeros;
    },
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  return (g: { id: number; numeroGuia: string }) => {
    const numero = g.numeroGuia || data?.get(g.id);
    return numero ? formatoAwb(numero) : null;
  };
}

/**
 * Uno o varios documentos de una o varias guías en un solo trabajo de impresión:
 * las mismas hojas de siempre, cada documento empezando en hoja nueva, guía por
 * guía y con una sola barra.
 */
export function LoteImpresion({ docs, guias }: { docs: string[]; guias: Array<{ id: number; numeroGuia: string }> }) {
  // En el orden del catálogo, no en el del enlace.
  const elegidos = CATALOGO_IMPRESIONES.filter((c) => docs.includes(c.clave));
  const unico = elegidos.length === 1 ? elegidos[0] : null;
  const [estado, setEstado] = useState<Estado>({ armados: 0, completo: false, fallidos: [], avisos: [] });

  // Cada hoja carga sus datos por su cuenta: se mira lo que ya está dibujado.
  const observar = useCallback((nodo: HTMLDivElement | null) => {
    if (!nodo) return;
    const revisar = () => {
      const e: Estado = { armados: 0, completo: true, fallidos: [], avisos: [] };
      nodo.querySelectorAll('[data-lote-item]').forEach((el, i) => {
        const error = el.querySelector('.MuiAlert-standardError');
        const cargando = el.querySelector('.MuiCircularProgress-root');
        if (el.querySelector('[class$="-hojas"] > *')) {
          if (cargando) e.completo = false;
          else e.armados++;
          el.querySelectorAll('.MuiAlert-standardWarning').forEach((a) => e.avisos.push({ i, motivo: texto(a) }));
        } else if (error) e.fallidos.push({ i, motivo: texto(error) });
        else if (cargando) e.completo = false;
        else e.fallidos.push({ i, motivo: 'No hay nada que imprimir.' });
      });
      setEstado((previo) => (JSON.stringify(previo) === JSON.stringify(e) ? previo : e));
    };
    const observador = new MutationObserver(revisar);
    observador.observe(nodo, { childList: true, subtree: true });
    revisar();
    return () => observador.disconnect();
  }, []);

  const total = guias.length * elegidos.length;
  const aparte = elegidos.find((c) => c.papelAparte);
  const problema =
    elegidos.length === 0 || elegidos.length !== docs.length
      ? 'Alguno de los documentos pedidos no existe o no se puede imprimir así.'
      : guias.length === 0
        ? 'No se eligió ninguna guía.'
        : !unico && aparte
          ? `${aparte.titulo} no se puede mezclar con los demás documentos. ${aparte.papelAparte}`
          : guias.length > MAX_LOTE
            ? `Son ${guias.length} guías y el máximo por lote es ${MAX_LOTE}. Vuelve atrás y marca menos.`
            : total > MAX_DOCUMENTOS
              ? `Son ${total} documentos y el máximo a la vez es ${MAX_DOCUMENTOS}. Vuelve atrás y marca menos guías o menos documentos.`
              : null;

  const numeroDe = useNumerosGuia(guias, !problema);
  const nombreGuia = (g: { id: number; numeroGuia: string }, i: number) => numeroDe(g) ?? `${i + 1} de ${guias.length}`;
  const deQue = guias.length === 1 ? (numeroDe(guias[0]) ?? '1 guía') : `${guias.length} guías`;
  const titulo = elegidos.length === 0 ? 'Impresión en lote' : unico ? unico.titulo : 'Juego de documentos';
  useTituloPestana(elegidos.length ? `${titulo} ${deQue}` : titulo);

  const items = problema
    ? []
    : guias.flatMap((g, i) => elegidos.map((c) => ({ g, c, Hoja: COMPONENTES[c.clave], guia: nombreGuia(g, i) })));
  const nombreItem = (i: number) => (items[i] ? `${items[i].c.titulo}, guía ${items[i].guia}` : '');
  const lista = (problemas: Problema[]) => (
    <Box component="ul" sx={{ m: 0, pl: 2.5, maxHeight: 140, overflowY: 'auto' }}>
      {problemas.map((p, n) => (
        <li key={n}>
          <strong>{nombreItem(p.i)}:</strong> {p.motivo}
        </li>
      ))}
    </Box>
  );

  return (
    <Box className="lote" sx={{ bgcolor: '#e5e7eb', minHeight: '100vh' }}>
      <style>{CSS}</style>
      <Box
        className="no-imprimir"
        sx={{ position: 'sticky', top: 0, zIndex: 2, bgcolor: 'background.paper', px: 3, py: 1.5, borderBottom: 1, borderColor: 'divider' }}
      >
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <Typography variant="subtitle1" fontWeight={600} sx={{ flex: 1 }}>
            {elegidos.length ? `${titulo} · ${deQue}` : titulo}
            {!problema && total > 1 && (
              <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1.5 }}>
                {estado.completo ? `${estado.armados} de ${total} documentos listos` : `Preparando ${total} documentos…`}
              </Typography>
            )}
          </Typography>
          <Button
            variant="contained"
            startIcon={<ImprimirIcon />}
            disabled={!!problema || !estado.completo || estado.armados === 0}
            onClick={() => window.print()}
          >
            Imprimir
          </Button>
          <BotonCerrar volverA={guias.length === 1 ? `/operacion/coordinaciones/${guias[0].id}` : '/operacion/documentos'} />
        </Box>
        {/* Dentro de la barra fija: tiene que verse al momento de imprimir. */}
        {!problema && estado.fallidos.length > 0 && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            {estado.fallidos.length === 1 ? 'Este documento no se va a imprimir:' : `Estos ${estado.fallidos.length} documentos no se van a imprimir:`}
            {lista(estado.fallidos)}
          </Alert>
        )}
        {!problema && estado.avisos.length > 0 && (
          <Alert severity="warning" sx={{ mt: 1.5 }}>
            Revisa antes de imprimir:
            {lista(estado.avisos)}
          </Alert>
        )}
      </Box>
      {problema && (
        <Alert severity="warning" sx={{ m: 3 }} className="no-imprimir">
          {problema}
        </Alert>
      )}
      {items.length > 0 && (
        <EnLoteContext.Provider value={unico && unico.clave !== 'etiquetas' ? CON_OPCIONES : SIN_OPCIONES}>
          <div ref={observar}>
            {items.map(({ g, c, Hoja, guia }) => (
              <div key={`${g.id}-${c.clave}`} data-lote-item>
                <Stack className="no-imprimir lote-opciones" alignItems="center" sx={{ pt: 2 }}>
                  <Typography variant="caption" color="text.secondary">
                    Guía {guia}
                    {!unico && ` · ${c.titulo}`}
                  </Typography>
                </Stack>
                <LimiteHoja>
                  <Hoja id={g.id} />
                </LimiteHoja>
              </div>
            ))}
          </div>
        </EnLoteContext.Provider>
      )}
      {/* Los que usan otro papel van solos, con el suyo. */}
      {!aparte && <style>{CSS_PAGINAS}</style>}
    </Box>
  );
}
