'use client';

import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Skeleton, Stack, Typography } from '@mui/material';
import { formatDate, formatDateTime, getErrorMessage } from '@/shared/utils';
import { type CambioDae, type DaeRegistro, type FotoDae, useHistorialDae } from '../../services/daes.service';

const ACCION: Record<CambioDae['accion'], string> = {
  CREAR: 'Registrada',
  EDITAR: 'Editada',
  QUITAR: 'Desactivada',
  REACTIVAR: 'Reactivada',
};

const CAMPOS: Array<{ clave: keyof FotoDae; label: string; texto: (f: FotoDae) => string }> = [
  { clave: 'dae', label: 'DAE', texto: (f) => f.dae },
  { clave: 'pais', label: 'País', texto: (f) => f.pais },
  { clave: 'desde', label: 'Desde', texto: (f) => formatDate(f.desde) },
  { clave: 'hasta', label: 'Hasta', texto: (f) => formatDate(f.hasta) },
];

/** Una línea por dato: "Hasta: 31/12/2026 → 15/01/2027"; en el alta, los valores iniciales. */
function Cambios({ cambio }: { cambio: CambioDae }) {
  const { antes, despues } = cambio;
  if (!despues || (cambio.accion !== 'CREAR' && cambio.accion !== 'EDITAR')) return null;
  return (
    <Box component="dl" sx={{ m: 0, mt: 0.5, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 1.5, rowGap: 0.25 }}>
      {CAMPOS.filter((c) => !antes || antes[c.clave] !== despues[c.clave]).map((c) => (
        <Box key={c.clave} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" color="text.secondary">
            {c.label}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, fontVariantNumeric: 'tabular-nums' }}>
            {antes ? `${c.texto(antes)} → ${c.texto(despues)}` : c.texto(despues)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

/** Quién registró la DAE y cada cambio que se le hizo en este sistema. */
export function HistorialDaeDialog({ dae, onClose }: { dae: DaeRegistro; onClose: () => void }) {
  const { historial, error, isLoading } = useHistorialDae(dae.id);
  const cambios = historial?.cambios ?? [];
  const conAlta = cambios.some((c) => c.accion === 'CREAR');
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Historial de la DAE {dae.dae}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {dae.finca ?? 'Sin finca'} · {dae.nombrePais}
        </Typography>
        {isLoading && <Skeleton variant="rounded" height={80} />}
        {!!error && <Alert severity="error">{getErrorMessage(error, 'No se pudo cargar el historial.')}</Alert>}
        {historial && (
          <Stack spacing={1.5} divider={<Divider />}>
            {cambios.map((c) => (
              <Box key={c.id}>
                <Typography variant="body2" fontWeight={600}>
                  {ACCION[c.accion]}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {formatDateTime(c.creadoEn)}
                  {c.usuario ? ` · ${c.usuario}` : ''}
                </Typography>
                <Cambios cambio={c} />
                {c.motivo && (
                  <Typography variant="body2" sx={{ mt: 0.5 }}>
                    Motivo: {c.motivo}
                  </Typography>
                )}
              </Box>
            ))}
            {!conAlta && (
              <Box>
                <Typography variant="body2" fontWeight={600}>
                  Registrada
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {[historial.registradoEn ? formatDateTime(historial.registradoEn) : 'Sin fecha', historial.registradoPor]
                    .filter(Boolean)
                    .join(' · ')}
                </Typography>
                {cambios.length === 0 && (
                  <Typography variant="body2" sx={{ mt: 0.5 }}>
                    No tiene cambios hechos en este sistema.
                  </Typography>
                )}
              </Box>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}
