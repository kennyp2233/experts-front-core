'use client';

import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@/shared/utils';
import type { CoordinacionDetalle } from '../../types/coordinacion';
import { cambiosGuia, resumenGuia } from './cambiosGuia';

/**
 * Antes de cortar o anular: lo que tiene la guía ahora mismo y, si es distinto
 * de lo que la persona estaba viendo, qué cambió.
 */
export function EstadoParaConfirmar({
  visto,
  ahora,
  leyendo,
  error,
  onReintentar,
}: {
  /** Lo que mostraba la pantalla al abrir el diálogo. */
  visto: CoordinacionDetalle | null;
  /** Lo recién leído; null mientras se lee. */
  ahora: CoordinacionDetalle | null;
  leyendo: boolean;
  error: string | null;
  onReintentar: () => void;
}) {
  if (error) {
    return (
      <Alert severity="error" action={<Button onClick={onReintentar}>Reintentar</Button>}>
        No se pudo revisar cómo está la guía ahora. {error}
      </Alert>
    );
  }
  if (!ahora || leyendo) {
    return (
      <Stack direction="row" spacing={1} alignItems="center" role="status">
        <CircularProgress size={16} />
        <Typography variant="body2">Revisando cómo está la guía ahora…</Typography>
      </Stack>
    );
  }
  const cambios = visto ? cambiosGuia(visto, ahora) : [];
  const { actualizadoPor, actualizadoEn } = ahora.auditoria;
  const quien = [actualizadoPor, actualizadoEn && formatDateTime(actualizadoEn)].filter(Boolean).join(', ');
  return (
    <>
      {visto && cambios.length > 0 && (
        <Alert severity="warning">
          La guía cambió mientras la mirabas{quien ? ` (${quien})` : ''}. Revísala antes de seguir.
          <Box component="ul" sx={{ m: 0, my: 0.5, pl: 2.5 }}>
            {cambios.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </Box>
          Antes: {resumenGuia(visto)}.
        </Alert>
      )}
      <Typography variant="body2" fontWeight={600} sx={{ fontVariantNumeric: 'tabular-nums' }}>
        {cambios.length > 0 ? 'Ahora: ' : ''}
        {resumenGuia(ahora)}
      </Typography>
    </>
  );
}
