'use client';

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { formatDate } from '@/shared/utils';

export interface FilaAvisoDae {
  key: string;
  finca: string;
  dae: string;
  sugerida?: string;
}

/** Finca, DAE actual y DAE propuesta de cada línea cuya DAE no está vigente en la fecha de vuelo. */
export function TablaAvisosDae({ filas }: { filas: FilaAvisoDae[] }) {
  return (
    <Table size="small" sx={{ '& td': { fontVariantNumeric: 'tabular-nums' } }}>
      <TableHead>
        <TableRow>
          <TableCell>Finca</TableCell>
          <TableCell>DAE actual</TableCell>
          <TableCell>DAE propuesta</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {filas.map((f) => (
          <TableRow key={f.key}>
            <TableCell>{f.finca}</TableCell>
            <TableCell>{f.dae}</TableCell>
            <TableCell sx={{ color: f.sugerida ? undefined : 'text.secondary' }}>{f.sugerida ?? 'No hay una única vigente'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Al cambiar la fecha de vuelo: las DAE que ya no sirven. Se cambian solo si la persona lo pide. */
export function AvisosDaeDialog({
  abierto,
  fechaVuelo,
  filas,
  onReemplazar,
  onDejar,
}: {
  abierto: boolean;
  fechaVuelo: string;
  filas: FilaAvisoDae[];
  onReemplazar: () => void;
  onDejar: () => void;
}) {
  const conPropuesta = filas.filter((f) => f.sugerida).length;
  return (
    <Dialog open={abierto} onClose={onDejar} maxWidth="sm" fullWidth>
      <DialogTitle>DAE que no están vigentes el {formatDate(fechaVuelo)}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2">
            {conPropuesta > 0
              ? 'Se pueden reemplazar por la vigente de cada finca. Las que no tienen propuesta se corrigen a mano en su fila.'
              : 'No hay una DAE vigente para proponer: se corrigen a mano en su fila o se registran primero en DAE.'}
          </Typography>
          <TablaAvisosDae filas={filas} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onDejar} sx={{ color: 'text.secondary' }}>
          Dejar como están
        </Button>
        <Button variant="contained" onClick={onReemplazar} disabled={conPropuesta === 0}>
          Reemplazar las propuestas
        </Button>
      </DialogActions>
    </Dialog>
  );
}
