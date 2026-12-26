'use client';

import { Chip, Tooltip } from '@mui/material';
import { CheckCircle, ErrorOutline, HourglassEmpty } from '@mui/icons-material';
import { useCustomerHealth } from '../hooks/useCustomerAwbs';
import { useEbfHealth } from '../hooks/useEbf';
import { mensajeEbf } from '../utils/errores';

export function EbfHealthBadge() {
  return <ConexionChip {...useEbfHealth()} />;
}

/** El de las AWBs: esa pantalla entra a EBF con la cuenta de cliente. */
export function EbfClienteHealthBadge() {
  return <ConexionChip {...useCustomerHealth()} />;
}

function ConexionChip({ ok, error, isLoading }: { ok: boolean; error?: unknown; isLoading: boolean }) {
  if (isLoading) {
    return (
      <Chip
        icon={<HourglassEmpty />}
        label="EBF: verificando…"
        size="small"
        color="default"
      />
    );
  }

  if (error || !ok) {
    return (
      <Tooltip
        title={error ? mensajeEbf(error) : 'No hay sesión activa con el portal EBF.'}
      >
        <Chip
          icon={<ErrorOutline />}
          label="EBF: sin conexión"
          size="small"
          color="error"
        />
      </Tooltip>
    );
  }

  return (
    <Tooltip title="Sesión activa con portal.ebfcargo.com">
      <Chip
        icon={<CheckCircle />}
        label="EBF: conectado"
        size="small"
        color="success"
      />
    </Tooltip>
  );
}
