'use client';

import { useEffect, useState } from 'react';
import * as yup from 'yup';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { ebfCoordinarService } from '../services/ebf-coordinar.service';
import type { CoordinacionListItem } from '../types/coordinacion';
import type { DeleteCoordinacionResult } from '../types/coordinar-update';
import { mensajeEbf } from '../utils/errores';

const esquemaMotivo = yup.string().trim().required().min(5).max(500);

export const motivoValido = (motivo: string) => esquemaMotivo.isValidSync(motivo);

/** Aviso y motivo de toda escritura directa al portal EBF. */
export function ConfirmacionEscrituraEbf({ motivo, onChange }: { motivo: string; onChange: (v: string) => void }) {
  return (
    <Stack spacing={1.5}>
      <Alert severity="warning">Esto escribe en el portal EBF real. Queda registrado quién lo hizo y por qué.</Alert>
      <TextField
        size="small"
        fullWidth
        required
        label="Motivo"
        value={motivo}
        onChange={(e) => onChange(e.target.value)}
        error={motivo.trim().length > 0 && !motivoValido(motivo)}
        helperText="Al menos 5 caracteres."
        slotProps={{ htmlInput: { maxLength: 500 } }}
      />
    </Stack>
  );
}

interface Props {
  /** Fila a borrar (null cierra el dialog). */
  row: CoordinacionListItem | null;
  onClose: () => void;
  /** Llamado tras un delete exitoso (302) para refrescar listas. */
  onDeleted?: () => void;
}

export function DeleteCoordinacionDialog({ row, onClose, onDeleted }: Props) {
  const [motivo, setMotivo] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [result, setResult] = useState<DeleteCoordinacionResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const open = row != null;

  useEffect(() => {
    if (open) return;
    setMotivo('');
    setResult(null);
    setError(null);
  }, [open]);

  useEffect(() => {
    if (result?.ok && onDeleted) onDeleted();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.ok]);

  const onConfirm = async () => {
    if (!row?.detalleId) return;
    const detalleId = parseInt(row.detalleId, 10);
    if (!Number.isFinite(detalleId) || !motivoValido(motivo)) return;
    setDeleting(true);
    setError(null);
    try {
      setResult(await ebfCoordinarService.delete(detalleId, { confirmado: true, motivo: motivo.trim() }));
    } catch (e) {
      setError(e);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Eliminar coordinación en EBF</DialogTitle>
      <DialogContent>
        <DialogContentText>
          ¿Confirmas eliminar la coordinación{' '}
          {row?.hawb && <strong>{row.hawb}</strong>}
          {row?.awb && ` del AWB ${row.awb}`}? Esta acción es{' '}
          <strong>irreversible</strong>.
        </DialogContentText>
        {!result?.ok && (
          <Box sx={{ mt: 2 }}>
            <ConfirmacionEscrituraEbf motivo={motivo} onChange={setMotivo} />
          </Box>
        )}
        {result && (
          <Alert
            severity={result.ok ? 'success' : 'error'}
            sx={{ mt: 2 }}
          >
            {result.ok
              ? 'Coordinación eliminada en EBF.'
              : `El portal EBF no permitió eliminarla${
                  result.errors?.length ? ': ' + result.errors.join('; ') : '.'
                }`}
          </Alert>
        )}
        {error != null && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {mensajeEbf(error, { escritura: true })}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>
          {result?.ok ? 'Cerrar' : 'Cancelar'}
        </Button>
        {!result?.ok && (
          <Button
            color="error"
            variant="contained"
            onClick={onConfirm}
            disabled={deleting || !row?.detalleId || !motivoValido(motivo)}
            startIcon={deleting ? <CircularProgress size={14} /> : undefined}
          >
            {deleting ? 'Eliminando…' : 'Eliminar en EBF'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
