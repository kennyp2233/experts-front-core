'use client';

import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import type { Faltante } from './formulario';

interface Props {
  abierto: boolean;
  /** Filas sin DAE o con la DAE a medias. */
  filas: Faltante[];
  onCorregir: () => void;
  onGrabar: () => void;
}

/** Al grabar con filas sin DAE válida: se puede (la guía queda abierta), pero que se sepa cuáles son. */
export function DaeIncompletaDialog({ abierto, filas, onCorregir, onGrabar }: Props) {
  return (
    <Dialog open={abierto} onClose={onCorregir} maxWidth="sm" fullWidth>
      <DialogTitle>{filas.length === 1 ? 'Hay una fila sin DAE completa' : `Hay ${filas.length} filas sin DAE completa`}</DialogTitle>
      <DialogContent>
        <Box component="ul" sx={{ mt: 0, mb: 2, pl: 2.5 }}>
          {filas.map((f) => (
            <Typography key={f.campo} component="li" variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {f.mensaje}
            </Typography>
          ))}
        </Box>
        <Typography variant="body2" color="text.secondary">
          Puedes grabar así y completarlas después: la guía queda abierta. Hacen falta antes del corte.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onGrabar} sx={{ color: 'text.secondary' }}>
          Grabar así
        </Button>
        <Button variant="contained" onClick={onCorregir} autoFocus>
          Corregir
        </Button>
      </DialogActions>
    </Dialog>
  );
}
