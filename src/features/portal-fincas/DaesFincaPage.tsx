'use client';

import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Skeleton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { DeleteOutline as QuitarIcon } from '@mui/icons-material';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage } from '@/shared/utils';
import { FormularioDae } from './FormularioDae';
import { type DaeRegistrada, portalService, useDaesFinca, usePerfilFinca } from './portal';

/**
 * Mis DAE (como el módulo de DAEs de la web vieja): las de sus fincas por país
 * de destino y período. Con ellas se propone la DAE al cargar en una guía.
 */
export function DaesFincaPage() {
  const toast = useToast();
  const { data: perfil } = usePerfilFinca();
  const { data: daes, error, isLoading, mutate } = useDaesFinca();
  const [quitando, setQuitando] = useState<DaeRegistrada | null>(null);

  const vigentes = useMemo(() => (daes ?? []).filter((d) => d.vigente), [daes]);
  const otras = useMemo(() => (daes ?? []).filter((d) => !d.vigente), [daes]);

  const quitar = async () => {
    if (!quitando) return;
    try {
      await portalService.quitarDae(quitando.id);
      toast.success('DAE quitada.');
      mutate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setQuitando(null);
    }
  };

  const lista = (titulo: string, items: typeof vigentes) =>
    items.length > 0 && (
      <Box>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
          {titulo}
        </Typography>
        <Stack spacing={1}>
          {items.map((d) => (
            <Paper key={d.id} variant="outlined" sx={{ p: 1.5 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography fontWeight={600} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {d.dae}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {[(perfil?.fincas.length ?? 0) > 1 ? d.finca : null, d.nombrePais, `${formatDate(d.desde)} al ${formatDate(d.hasta)}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </Typography>
                </Box>
                {d.vigente && <Chip size="small" color="success" variant="outlined" label="Vigente" />}
                {d.editable && (
                  <Tooltip title="Quitar">
                    <IconButton onClick={() => setQuitando(d)} aria-label="Quitar">
                      <QuitarIcon />
                    </IconButton>
                  </Tooltip>
                )}
              </Stack>
            </Paper>
          ))}
        </Stack>
      </Box>
    );

  return (
    <>
      <Card variant="outlined" sx={{ p: 2 }}>
        <Typography variant="subtitle1" fontWeight={700}>
          Registrar una DAE
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          La del mes para un país de destino. Al cargar en una guía se propone sola.
        </Typography>
        <FormularioDae fincas={perfil?.fincas ?? []} onRegistrada={() => mutate()} />
      </Card>

      {error && <Alert severity="error">{getErrorMessage(error, 'No se pudieron cargar tus DAE.')}</Alert>}
      {isLoading && <Skeleton variant="rounded" height={120} />}
      {daes && daes.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          No tienes DAE registradas de los últimos dos meses.
        </Typography>
      )}
      {lista('Vigentes', vigentes)}
      {lista('Anteriores', otras)}

      <Dialog open={quitando !== null} onClose={() => setQuitando(null)} maxWidth="xs" fullWidth>
        <DialogTitle>¿Quitar esta DAE?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            {quitando ? `${quitando.dae} · ${quitando.nombrePais}` : ''}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Ya no se propondrá al cargar en las guías.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setQuitando(null)}>Cancelar</Button>
          <Button color="error" variant="contained" onClick={quitar}>
            Quitar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
