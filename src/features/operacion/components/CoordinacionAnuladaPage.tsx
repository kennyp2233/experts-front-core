'use client';

import { useState, useSyncExternalStore } from 'react';
import useSWR from 'swr';
import { Alert, Button, Skeleton, Stack, Tab, Tabs } from '@mui/material';
import { AppPage, VolverLink } from '@/shared/components/ui';
import { formatDate, formatDateTime, getErrorMessage } from '@/shared/utils';
import { operacionService } from '../services/operacion.service';
import { formatoAwb } from '../utils/formato';
import { ENLACE_ANULADAS, enlaceAnuladas } from '../utils/ultimaLista';
import { RutaPanel } from './CoordinacionDetallePage';
import { EstadoCoordinacionChip } from './EstadoCoordinacionChip';
import { DetalleCoordinadoTabla } from './detalle/DetalleCoordinadoTabla';
import { FichaCoordinacion } from './detalle/FichaCoordinacion';
import { GuiasHijasTabla } from './detalle/GuiasHijasTabla';
import { LiquidacionPanel } from './detalle/LiquidacionPanel';

/**
 * Una coordinación anulada, tal como estaba: la misma ficha y las mismas
 * pestañas que una viva, sin acciones. `id` = el de la lista de anuladas.
 */
export function CoordinacionAnuladaPage({ id }: { id: number }) {
  const { data, error, mutate } = useSWR(['operacion/coordinacion-anulada', id], () => operacionService.coordinacionAnulada(id));
  const [tab, setTab] = useState<'detalle' | 'valores' | 'ruta' | 'guias'>('detalle');
  // En el servidor no hay lista recordada: así no difiere lo que se dibuja al cargar la página.
  const lista = useSyncExternalStore(
    () => () => {},
    enlaceAnuladas,
    () => ENLACE_ANULADAS,
  );
  const volver = <VolverLink href={lista}>Anuladas</VolverLink>;

  if (!data) {
    return (
      <AppPage title="Coordinación anulada" back={volver}>
        {error ? (
          <Alert severity="error" action={<Button onClick={() => mutate()}>Reintentar</Button>}>
            {getErrorMessage(error, 'No se pudo cargar la coordinación anulada.')}
          </Alert>
        ) : (
          <>
            <Skeleton variant="rounded" height={170} sx={{ mb: 2 }} />
            <Skeleton variant="rounded" height={320} />
          </>
        )}
      </AppPage>
    );
  }

  const c = data.coordinacion;
  return (
    <AppPage
      title={`Coordinación N° ${c.numero} · ${formatoAwb(c.numeroGuia)}`}
      subtitle={
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <EstadoCoordinacionChip estado={c.estado} />
          <span>Coordinada el {formatDate(c.fechaAsignacion)}</span>
        </Stack>
      }
      back={volver}
    >
      <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
        La anuló {data.anuladoPor ?? 'alguien (no quedó registrado)'} el {formatDateTime(data.anuladoEn)}.{' '}
        {data.motivo ? `Motivo: ${data.motivo}.` : 'No se escribió el motivo.'} Se muestra lo que tenía; no se puede modificar.
      </Alert>
      <FichaCoordinacion c={c} />
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        variant="scrollable"
        allowScrollButtonsMobile
        sx={{ mt: 1, mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab value="detalle" label="Detalle de coordinación" />
        <Tab value="valores" label="Valores" />
        <Tab value="ruta" label="Ruta, vuelos y manifiesto" />
        <Tab value="guias" label={`Guías hijas (${c.guias.length})`} />
      </Tabs>
      {tab === 'detalle' && <DetalleCoordinadoTabla guias={c.guias} />}
      {tab === 'valores' && <LiquidacionPanel c={c} />}
      {tab === 'ruta' && <RutaPanel c={c} />}
      {tab === 'guias' && <GuiasHijasTabla guias={c.guias} />}
    </AppPage>
  );
}
