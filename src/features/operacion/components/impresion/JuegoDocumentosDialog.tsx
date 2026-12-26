'use client';

import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Menu,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import { PrintOutlined as ImprimirIcon } from '@mui/icons-material';
import { useCoordinacion } from '../../hooks/useCoordinaciones';
import { formatoAwb } from '../../utils/formato';
import { CATALOGO_IMPRESIONES, MAX_DOCUMENTOS, MAX_LOTE, urlLote, type ImpresionCatalogo } from './catalogoImpresiones';

interface GuiaElegida {
  id: number;
  numeroGuia: string;
}

const DEL_JUEGO = CATALOGO_IMPRESIONES.filter((c) => c.porGuia && !c.papelAparte);
const APARTE = CATALOGO_IMPRESIONES.filter((c) => c.porGuia && c.papelAparte);

// ---------------------------------------------------------------- última selección (localStorage)

const CLAVE = 'experts:juego-documentos';

function leerSeleccion(): Set<string> {
  try {
    const guardada: unknown = JSON.parse(window.localStorage.getItem(CLAVE) ?? 'null');
    if (Array.isArray(guardada)) return new Set(guardada.filter((x) => DEL_JUEGO.some((c) => c.clave === x)));
  } catch {
    // Sin almacenamiento o dañado: valen los de todos los días.
  }
  return new Set(DEL_JUEGO.filter((c) => c.grupo === 'principal').map((c) => c.clave));
}

function guardarSeleccion(claves: ReadonlySet<string>) {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify([...claves]));
  } catch {
    // Sin almacenamiento (modo privado, bloqueado): la próxima vez vuelven los de todos los días.
  }
}

/** Un documento con papel propio: por qué va aparte y su botón. `porGuia`: con varias guías hay que elegir cuál. */
function FilaAparte({
  titulo,
  motivo,
  deshabilitado,
  guias,
  porGuia,
  onAbrir,
}: {
  titulo: string;
  motivo: string;
  deshabilitado?: boolean;
  guias: GuiaElegida[];
  porGuia?: boolean;
  onAbrir: (guias: GuiaElegida[]) => void;
}) {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const elegir = porGuia && guias.length > 1;
  return (
    <Stack direction="row" spacing={2} alignItems="center">
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2">{titulo}</Typography>
        <Typography variant="caption" color="text.secondary" component="div">
          {motivo}
        </Typography>
      </Box>
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        disabled={deshabilitado || guias.length === 0}
        aria-label={`Abrir ${titulo}`}
        onClick={(e) => (elegir ? setMenu(e.currentTarget) : onAbrir(guias))}
      >
        {elegir ? 'Elegir guía' : 'Abrir'}
      </Button>
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { maxHeight: 320 } } }}>
        {guias.map((g) => (
          <MenuItem
            key={g.id}
            onClick={() => {
              setMenu(null);
              onAbrir([g]);
            }}
          >
            {formatoAwb(g.numeroGuia)}
          </MenuItem>
        ))}
      </Menu>
    </Stack>
  );
}

function Contenido({ guias, onCerrar }: { guias: GuiaElegida[]; onCerrar: () => void }) {
  const [marcados, setMarcados] = useState(leerSeleccion);
  // Con una sola guía se sabe si tiene guías hijas; con varias lo dice la vista, guía por guía.
  const { coordinacion } = useCoordinacion(guias.length === 1 ? guias[0].id : null);
  const sinHijas = coordinacion?.guias.length === 0;
  const noAplica = (c: ImpresionCatalogo) => c.necesitaHijas && sinHijas;

  // Lo marcado que hoy no aplica se conserva para la próxima guía, pero no se imprime.
  const elegidos = DEL_JUEGO.filter((c) => marcados.has(c.clave) && !noAplica(c));
  const total = elegidos.length * guias.length;
  const excesoGuias = guias.length > MAX_LOTE;
  const exceso = excesoGuias
    ? `Se imprimen hasta ${MAX_LOTE} guías a la vez; hay ${guias.length}.`
    : total > MAX_DOCUMENTOS
      ? `Son ${total} documentos y se imprimen hasta ${MAX_DOCUMENTOS} a la vez: marca menos documentos o menos guías.`
      : null;

  const marcar = (clave: string, si: boolean) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (si) n.add(clave);
      else n.delete(clave);
      return n;
    });

  const imprimir = () => {
    guardarSeleccion(marcados);
    window.open(urlLote(elegidos.map((c) => c.clave), guias), '_blank');
    onCerrar();
  };

  const casilla = (c: ImpresionCatalogo) => (
    <FormControlLabel
      key={c.clave}
      disabled={noAplica(c)}
      control={<Checkbox size="small" checked={marcados.has(c.clave) && !noAplica(c)} onChange={(e) => marcar(c.clave, e.target.checked)} />}
      label={
        <>
          <Typography variant="body2">{c.titulo}</Typography>
          <Typography variant="caption" color="text.secondary" component="div">
            {noAplica(c) ? 'La coordinación no tiene guías hijas' : c.clave === 'guia-madre' ? 'En hoja blanca' : c.ayuda}
          </Typography>
        </>
      }
    />
  );

  return (
    <>
      <DialogContent>
        <Stack spacing={1.5}>
          <Typography variant="body2" color="text.secondary">
            Se imprimen todos juntos, cada documento en hoja nueva. Se recuerda lo que marques.
          </Typography>
          <Stack>{DEL_JUEGO.filter((c) => c.grupo === 'principal').map(casilla)}</Stack>
          <Divider />
          <Stack>{DEL_JUEGO.filter((c) => c.grupo === 'otros').map(casilla)}</Stack>
          <Divider />
          <Typography variant="subtitle2">Van aparte porque usan otro papel</Typography>
          <FilaAparte
            titulo="Guía madre en papel de guía"
            motivo="Va en el papel preimpreso de la aerolínea, sin márgenes."
            guias={guias}
            porGuia
            onAbrir={([g]) => window.open(`/imprimir/coordinaciones/${g.id}/guia-madre?formato=papel`, '_blank')}
          />
          {APARTE.map((c) => (
            <FilaAparte
              key={c.clave}
              titulo={c.titulo}
              motivo={noAplica(c) ? 'La coordinación no tiene guías hijas' : (c.papelAparte ?? '')}
              deshabilitado={noAplica(c) || excesoGuias}
              guias={guias}
              porGuia={!c.enLote}
              onAbrir={(gs) =>
                window.open(gs.length === 1 ? `/imprimir/coordinaciones/${gs[0].id}/${c.ruta}` : urlLote([c.clave], gs), '_blank')
              }
            />
          ))}
          {exceso && <Alert severity="warning">{exceso}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCerrar} sx={{ color: 'text.secondary' }}>
          Cancelar
        </Button>
        <Button variant="contained" startIcon={<ImprimirIcon />} disabled={total === 0 || !!exceso} onClick={imprimir}>
          Imprimir{elegidos.length > 0 ? ` (${elegidos.length})` : ''}
        </Button>
      </DialogActions>
    </>
  );
}

/**
 * Juego de documentos de una o varias guías: se marcan los que hacen falta y se
 * abre una sola vista que los imprime en un trabajo. Los que usan otro papel no
 * se pueden mezclar y se abren aparte.
 */
export function JuegoDocumentosDialog({
  abierto,
  onCerrar,
  coordinaciones,
}: {
  abierto: boolean;
  onCerrar: () => void;
  coordinaciones: GuiaElegida[];
}) {
  return (
    <Dialog open={abierto} onClose={onCerrar} maxWidth="sm" fullWidth>
      <DialogTitle>
        Juego de documentos · {coordinaciones.length === 1 ? `guía ${formatoAwb(coordinaciones[0].numeroGuia)}` : `${coordinaciones.length} guías`}
      </DialogTitle>
      <Contenido guias={coordinaciones} onCerrar={onCerrar} />
    </Dialog>
  );
}
