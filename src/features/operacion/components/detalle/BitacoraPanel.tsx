'use client';

import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { ExpandMore as AbrirIcon } from '@mui/icons-material';
import { formatDateTime } from '@/shared/utils';
import { useBitacora } from '../../hooks/useCoordinaciones';
import type { AnotacionBitacora } from '../../services/operacion.service';
import type { CoordinacionDetalle } from '../../types/coordinacion';
import { plural } from '../../utils/formato';

const ACCION: Record<string, string> = {
  CORTE: 'Corte de guía',
  REAPERTURA: 'Reapertura',
  CORRECCION: 'Corrección',
  CORRECCION_MANIFIESTO: 'Corrección de vuelo y manifiesto',
  TRANSFERENCIA: 'Pase de cajas entre guías',
  REPARTO: 'Reparto de una finca',
  CORRECCION_DAE: 'Corrección de DAE',
};

const CAMPO: Record<string, string> = {
  vuelo: 'Vuelo',
  salida: 'Salida',
  llegada: 'Llegada',
  numeroManifiesto: 'N° de manifiesto',
  numero: 'Coordinación',
  secuencial: 'Secuencial',
  tipo: 'Aerolínea del manifiesto',
  SALIDA: 'pasó a otra guía',
  ENTRADA: 'llegó de otra guía',
  dae: 'DAE',
  daeNueva: 'DAE nueva',
  daeAnterior: 'DAE anterior',
  cajas: 'Cajas',
  fulls: 'Fulls',
  pesoKg: 'Kg',
  tallos: 'Tallos',
  finca: 'Finca',
  producto: 'Producto',
  nota: 'Nota',
  factura: 'Factura',
  motivo: 'Motivo',
  lineas: 'Líneas',
  avisosConfirmados: 'DAE no vigentes aceptadas',
  sugerida: 'propuesta',
  pesoCobrable: 'Peso cobrable',
  totalFulls: 'Fulls',
  totalCajas: 'Cajas',
  totalKgs: 'Kg',
  guiaHija: 'Guía hija',
  numeroLinea: 'línea',
  numeroGuia: 'Guía',
  otraGuia: 'Otra guía',
  guias: 'Guías',
  sentido: 'Sentido',
  conservarMarca: 'Conserva la marca',
  parcial: 'solo una parte',
  tipoManual: 'Aerolínea escrita a mano',
  cortadoPor: 'La había cortado',
  cortadoEn: 'Cortada el',
};

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const rotulo = (k: string) => CAMPO[k] ?? k.replace(/([A-Z])/g, ' $1').replace(/^./, (x) => x.toUpperCase());

function valor(v: unknown): string {
  if (v === null || v === undefined || v === '') return 'vacío';
  if (typeof v === 'boolean') return v ? 'sí' : 'no';
  if (typeof v === 'string') return /^\d{4}-\d\d-\d\dT/.test(v) ? formatDateTime(v) : v === 'SALIDA' || v === 'ENTRADA' ? CAMPO[v] : v;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(valor).join('; ');
  return partes(v as Record<string, unknown>)
    .map(([k, x]) => (k ? `${rotulo(k)} ${x}` : x))
    .join(', ');
}

/** Ids internos y el tipo del aviso: no le dicen nada a la oficina. */
const interno = (k: string, v: unknown) => /^id([A-Z]|$)/.test(k) || k === 'indice' || v === 'DAE_NO_VIGENTE';

/** Los datos de un registro en palabras; con `antes` / `despues`, solo lo que cambió. */
function partes(o: Record<string, unknown>): Array<[string, string]> {
  const { antes, despues, ...resto } = o;
  const out = Object.entries(resto)
    .filter(([k, v]) => v !== null && v !== undefined && v !== '' && !interno(k, v))
    .map(([k, v]): [string, string] => [k, valor(v)]);
  if (objeto(antes) || objeto(despues)) {
    const a = objeto(antes) ? antes : {};
    const d = objeto(despues) ? despues : {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(d)])) {
      if (!interno(k, a[k]) && JSON.stringify(a[k] ?? null) !== JSON.stringify(d[k] ?? null)) {
        out.push([k, `${valor(a[k])} → ${valor(d[k])}`]);
      }
    }
  } else if ('antes' in o || 'despues' in o) {
    out.push(['', `${valor(antes)} → ${valor(despues)}`]);
  }
  return out;
}

/** El detalle de la anotación en palabras, un dato por renglón. */
function textos(detalle: AnotacionBitacora['detalle']): string[] {
  if (!objeto(detalle)) return [];
  return partes(detalle).map(([k, x]) => (k ? `${rotulo(k)}: ${x}` : x));
}

/** Historial de la coordinación: quién cortó, reabrió, corrigió o pasó cajas, y cuándo. Solo lectura. */
export function BitacoraPanel({ c }: { c: CoordinacionDetalle }) {
  const filas = useBitacora(c.id, `${c.version}-${c.estado}`);
  if (filas.length === 0) return null;
  return (
    <Accordion
      disableGutters
      elevation={0}
      sx={{ mb: 2, border: 1, borderColor: 'divider', borderRadius: 1, '&::before': { display: 'none' } }}
    >
      <AccordionSummary expandIcon={<AbrirIcon />} sx={{ minHeight: 44, '& .MuiAccordionSummary-content': { my: 1 } }}>
        <Typography variant="body2" fontWeight={600} sx={{ mr: 1.5 }}>
          Historial
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {plural(filas.length, 'anotación', 'anotaciones')}
        </Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 0, overflowX: 'auto' }}>
        <Table size="small" sx={{ '& td': { verticalAlign: 'top' } }}>
          <TableHead>
            <TableRow>
              <TableCell>Fecha</TableCell>
              <TableCell>Qué se hizo</TableCell>
              <TableCell>Detalle</TableCell>
              <TableCell>Usuario</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filas.map((f) => (
              <TableRow key={f.id}>
                <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatDateTime(f.creadoEn)}</TableCell>
                <TableCell>{ACCION[f.accion] ?? f.accion}</TableCell>
                <TableCell sx={{ overflowWrap: 'anywhere' }}>
                  {textos(f.detalle).map((t) => (
                    <div key={t}>{t}</div>
                  ))}
                </TableCell>
                <TableCell>{f.usuario ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </AccordionDetails>
    </Accordion>
  );
}
