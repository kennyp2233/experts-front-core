'use client';

import { Chip, Tooltip } from '@mui/material';
import { formatDateTime } from '@/shared/utils';
import type { CoordinacionResumen, EstadoCoordinacion, OrigenDocumento } from '../types/coordinacion';

const ESTADOS: Record<EstadoCoordinacion, { label: string; color: 'info' | 'success' | 'error'; ayuda: string }> = {
  BORRADOR: { label: 'Abierta', color: 'info', ayuda: 'Todavía se puede modificar.' },
  CORTADO: { label: 'Cortada', color: 'success', ayuda: 'Guía cortada: no se modifica (se puede reabrir desde ⋯).' },
  ANULADO: { label: 'Anulada', color: 'error', ayuda: 'Anulada (en el sistema viejo: eliminada).' },
};

export const ETIQUETA_ESTADO: Record<EstadoCoordinacion, string> = {
  BORRADOR: ESTADOS.BORRADOR.label,
  CORTADO: ESTADOS.CORTADO.label,
  ANULADO: ESTADOS.ANULADO.label,
};

/** `reaperturas`: la última; una guía abierta que ya estuvo cortada se marca «Reabierta» (su archivo pudo haberse enviado). */
export function EstadoCoordinacionChip({
  estado,
  reaperturas,
}: {
  estado: EstadoCoordinacion;
  reaperturas?: CoordinacionResumen['reaperturas'];
}) {
  if (estado === 'BORRADOR' && reaperturas) {
    const { motivo, usuario, en } = reaperturas;
    const ayuda = `Ya estuvo cortada. La reabrió ${usuario ?? 'alguien'} el ${formatDateTime(en)}${motivo ? `: ${motivo}` : ''}`;
    return (
      <Tooltip title={ayuda}>
        <Chip size="small" label="Reabierta" aria-label={`Reabierta. ${ayuda}`} color="warning" variant="outlined" />
      </Tooltip>
    );
  }
  const e = ESTADOS[estado];
  return (
    <Tooltip title={e.ayuda}>
      <Chip size="small" label={e.label} color={e.color} variant="outlined" />
    </Tooltip>
  );
}

/** Solo marca las del sistema viejo: esas se ven aquí pero se modifican allá. */
export function OrigenChip({ origen }: { origen: OrigenDocumento }) {
  if (origen !== 'ACCESS') return null;
  return (
    <Tooltip title="Se modifica en el sistema viejo.">
      <Chip size="small" label="Sistema viejo · solo lectura" variant="outlined" />
    </Tooltip>
  );
}
