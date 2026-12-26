'use client';

import { useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  FormControlLabel,
  LinearProgress,
  Paper,
  Skeleton,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { FileDownloadOutlined as ExcelIcon } from '@mui/icons-material';
import { AppPage, DataTable, type DataTableColumn } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage } from '@/shared/utils';
import { useVentas } from '../../hooks/useCuentas';
import { cuentasService } from '../../services/cuentas.service';
import {
  reportesCobroService,
  type FilaVentaComision,
  type FiltrosVentasComision,
} from '../../services/reportes-cobro.service';
import type { FilaVentas, ResumenVentas } from '../../types/cuentas';
import { formatoAwb, nombreCorto, num } from '../../utils/formato';
import { hoyIso, mesDe, monto } from '../../utils/cuentas';
import { OpcionAutocomplete } from '../coordinar/OpcionAutocomplete';
import { PeriodoSelector } from './PeriodoSelector';

const nums = { fontVariantNumeric: 'tabular-nums' } as const;

/** Margen sobre lo cobrado: ganancia / cobrado. */
const margen = (ganancia: number, cobrado: number): number | null => (cobrado > 0 ? (ganancia / cobrado) * 100 : null);
const pct = (v: number | null) => (v === null ? '—' : `${num(v, 1)} %`);
const colorGanancia = (v: number) => (v < 0 ? 'error.main' : undefined);

function Tarjeta({ titulo, valor, ayuda, color }: { titulo: string; valor: string; ayuda?: string; color?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, flex: '1 1 150px', minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary">
        {titulo}
      </Typography>
      <Typography variant="h6" fontWeight={700} color={color} sx={nums} noWrap>
        {valor}
      </Typography>
      {ayuda && (
        <Typography variant="caption" color="text.secondary" noWrap component="div">
          {ayuda}
        </Typography>
      )}
    </Paper>
  );
}

/** Resumen por aerolínea o por cliente: una fila por nombre con su costo, lo cobrado y la ganancia. */
function TablaResumen({ titulo, columna, filas }: { titulo: string; columna: string; filas: ResumenVentas[] }) {
  return (
    <Paper variant="outlined" sx={{ flex: '1 1 460px', minWidth: 0 }}>
      <Typography variant="subtitle2" fontWeight={600} sx={{ px: 2, pt: 1.5, pb: 0.5 }}>
        {titulo}
      </Typography>
      <TableContainer sx={{ maxHeight: 320 }}>
        <Table size="small" stickyHeader sx={{ '&& .MuiTableCell-root': { px: 1.25, py: 0.5 } }}>
          <TableHead>
            <TableRow>
              <TableCell>{columna}</TableCell>
              <TableCell align="right">Guías</TableCell>
              <TableCell align="right">Costo</TableCell>
              <TableCell align="right">Cobrado</TableCell>
              <TableCell align="right">Handling</TableCell>
              <TableCell align="right">Ganancia</TableCell>
              <TableCell align="right">Margen</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filas.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} sx={{ color: 'text.secondary' }}>
                  Sin guías en el período.
                </TableCell>
              </TableRow>
            )}
            {filas.map((r) => (
              <TableRow key={r.nombre} hover>
                <TableCell sx={{ maxWidth: 190, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.nombre}>
                  {r.nombre}
                </TableCell>
                <TableCell align="right" sx={nums}>{num(r.guias, 0)}</TableCell>
                <TableCell align="right" sx={nums}>{monto(r.costo)}</TableCell>
                <TableCell align="right" sx={nums}>{monto(r.cobrado)}</TableCell>
                <TableCell align="right" sx={nums}>{monto(r.handling)}</TableCell>
                <TableCell align="right" sx={{ ...nums, fontWeight: 600, color: colorGanancia(r.ganancia) }}>
                  {monto(r.ganancia)}
                </TableCell>
                <TableCell align="right" sx={{ ...nums, color: colorGanancia(r.ganancia) }}>
                  {pct(margen(r.ganancia, r.cobrado))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

const columnas: DataTableColumn<FilaVentas>[] = [
  { key: 'numero', label: 'N°', description: 'N° de coordinación', value: (f) => f.numero, mobile: 'hidden' },
  {
    key: 'guia',
    label: 'Guía',
    pinned: true,
    mobile: 'title',
    value: (f) => formatoAwb(f.numeroGuia),
    render: (f) => (
      <Typography variant="body2" fontWeight={600} sx={{ ...nums, whiteSpace: 'nowrap' }}>
        {formatoAwb(f.numeroGuia)}
      </Typography>
    ),
  },
  { key: 'fecha', label: 'Vuelo', description: 'Fecha de vuelo', value: (f) => formatDate(f.fechaVuelo), mobile: 'subtitle' },
  { key: 'aerolinea', label: 'Aerolínea', value: (f) => (f.aerolinea ? nombreCorto(f.aerolinea) : null), maxWidth: 130 },
  { key: 'cliente', label: 'Cliente', value: (f) => f.cliente?.nombre, maxWidth: 170 },
  { key: 'costo', label: 'Costo aerolínea', description: 'Lo que cobra la aerolínea (total de la guía madre)', align: 'right', value: (f) => monto(f.costoAerolinea) },
  { key: 'totalGuia', label: 'Total guía cliente', description: 'Flete + cargos + IVA que se le cobra al cliente (sin handling)', align: 'right', value: (f) => monto(f.totalGuia) },
  { key: 'handling', label: 'Handling', description: 'Handling de Experts al cliente', align: 'right', value: (f) => monto(f.handling) },
  { key: 'cobrado', label: 'Cobrado', description: 'Total de la guía + handling', align: 'right', value: (f) => monto(f.totalCobrar) },
  {
    key: 'ganancia',
    label: 'Ganancia',
    description: 'Cobrado − costo aerolínea',
    align: 'right',
    value: (f) => monto(f.ganancia),
    render: (f) => (
      <Typography variant="body2" fontWeight={600} color={colorGanancia(f.ganancia)} sx={nums}>
        {monto(f.ganancia)}
      </Typography>
    ),
  },
];

/** Vista de siempre: costo de la aerolínea, cobrado y ganancia. */
function VistaActual({ filtros, controles }: { filtros: FiltrosVentasComision; controles: React.ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const { ventas, error, isLoading, isValidating, mutate } = useVentas(filtros);
  const t = ventas?.totales;
  const mg = t ? margen(t.ganancia, t.totalCobrar) : null;

  const [bajando, setBajando] = useState(false);
  const excel = async () => {
    setBajando(true);
    try {
      await cuentasService.descargarVentas(filtros);
    } catch (e) {
      toast.error(getErrorMessage(e, 'No se pudo generar el Excel.'));
    } finally {
      setBajando(false);
    }
  };

  const filas = ventas?.filas ?? [];
  const totales = t
    ? {
        numero: `Totales · ${t.guias} ${t.guias === 1 ? 'guía' : 'guías'}`,
        costo: monto(t.costoAerolinea),
        totalGuia: monto(t.totalGuia),
        handling: monto(t.handling),
        cobrado: monto(t.totalCobrar),
        ganancia: (
          <Box component="span" sx={{ color: colorGanancia(t.ganancia) }}>
            {monto(t.ganancia)}
          </Box>
        ),
      }
    : undefined;

  return (
    <AppPage
      title="Ventas y liquidación"
      subtitle="Por guía: lo que cobra la aerolínea contra lo que se le cobró al cliente (con el handling) y la ganancia que queda."
      actions={
        <Button
          variant="outlined"
          startIcon={bajando ? <CircularProgress size={14} color="inherit" /> : <ExcelIcon />}
          disabled={bajando || filas.length === 0}
          onClick={excel}
        >
          Excel
        </Button>
      }
    >
      {controles}

      {error && (
        <Alert severity="error" action={<Button onClick={() => mutate()}>Reintentar</Button>} sx={{ mb: 2 }}>
          {getErrorMessage(error, 'No se pudieron calcular las ventas.')}
        </Alert>
      )}
      {isValidating && ventas && <LinearProgress sx={{ mb: 1 }} />}

      {isLoading && !ventas ? (
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} sx={{ mb: 2 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="rounded" height={76} sx={{ flex: '1 1 150px' }} />
          ))}
        </Stack>
      ) : (
        t && (
          <>
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} sx={{ mb: 2 }}>
              <Tarjeta titulo="Guías" valor={num(t.guias, 0)} ayuda={`${num(t.pesoCobrable, 0)} kg cobrables`} />
              <Tarjeta titulo="Costo aerolínea" valor={`$ ${monto(t.costoAerolinea)}`} ayuda="Lo que cobran las aerolíneas" />
              <Tarjeta titulo="Cobrado" valor={`$ ${monto(t.totalCobrar)}`} ayuda="Guías al cliente + handling" />
              <Tarjeta titulo="Handling" valor={`$ ${monto(t.handling)}`} ayuda="Incluido en lo cobrado" />
              <Tarjeta
                titulo="Ganancia"
                valor={`$ ${monto(t.ganancia)}`}
                ayuda={`Margen ${pct(mg)} sobre lo cobrado`}
                color={colorGanancia(t.ganancia)}
              />
            </Stack>
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} sx={{ mb: 2.5 }}>
              <TablaResumen titulo="Por aerolínea" columna="Aerolínea" filas={ventas.porAerolinea} />
              <TablaResumen titulo="Por cliente" columna="Cliente" filas={ventas.porCliente} />
            </Stack>
          </>
        )
      )}

      <DataTable
        id="operacion-ventas"
        columns={columnas}
        rows={filas}
        getRowId={(f) => String(f.id)}
        loading={isLoading || isValidating}
        error={undefined}
        onRefresh={() => mutate()}
        onRowClick={(f) => router.push(`/operacion/coordinaciones/${f.id}`)}
        emptyMessage="No hay guías con vuelo en ese período con esos filtros."
        dense
        totals={totales}
        searchable
        searchPlaceholder="Buscar guía, aerolínea o cliente"
      />
    </AppPage>
  );
}

const columnasComision = (tituloComision: string): DataTableColumn<FilaVentaComision & { n: number }>[] => [
  { key: 'n', label: '#', value: (f) => f.n, mobile: 'hidden' },
  { key: 'awb', label: 'AWB', pinned: true, mobile: 'title', value: (f) => formatoAwb(f.awb) },
  { key: 'cliente', label: 'CLIENTE', value: (f) => f.cliente, maxWidth: 170 },
  { key: 'fecha', label: 'FECHA', mobile: 'subtitle', value: (f) => formatDate(f.fecha) },
  { key: 'destino', label: 'DESTINO', value: (f) => f.destino },
  { key: 'bxs', label: 'BXS', description: 'Fulls', align: 'right', value: (f) => num(f.bxs) },
  { key: 'pcs', label: 'PCS', description: 'Piezas', align: 'right', value: (f) => num(f.pcs, 0) },
  { key: 'pesoBruto', label: 'GROSS WEIGHT', align: 'right', value: (f) => num(f.pesoBruto) },
  { key: 'pesoCobrable', label: 'CHARGEABLE WEIGHT', align: 'right', value: (f) => num(f.pesoCobrable) },
  { key: 'tarifa', label: 'RATE', align: 'right', value: (f) => (f.tarifa === null ? '—' : monto(f.tarifa)) },
  { key: 'baseComision', label: 'BASE COMISION', description: 'Flete de la guía', align: 'right', value: (f) => monto(f.baseComision) },
  {
    key: 'comision',
    label: tituloComision,
    align: 'right',
    value: (f) => monto(f.comision),
    render: (f) =>
      f.sinComision ? (
        <Tooltip title="Sin comisión definida">
          <span>{monto(f.comision)} *</span>
        </Tooltip>
      ) : (
        <Tooltip title={`${num(f.porcentaje)} % · ${f.agencia ?? ''}`}>
          <span>{monto(f.comision)}</span>
        </Tooltip>
      ),
  },
  { key: 'dueAgent', label: 'Due Agent', align: 'right', value: (f) => monto(f.dueAgent) },
  { key: 'dueCarrier', label: 'Due Carrier', align: 'right', value: (f) => monto(f.dueCarrier) },
  { key: 'totalFlete', label: 'Total Flete', description: 'Base + due agent + due carrier', align: 'right', value: (f) => monto(f.totalFlete) },
  { key: 'totalPagar', label: 'Total a Pagar', description: 'Total flete − comisión', align: 'right', value: (f) => monto(f.totalPagar) },
];

/** Reporte de ventas por aerolínea con la comisión de la agencia de cada guía. Solo informa. */
function VistaComision({
  filtros,
  controles,
  onFiltro,
}: {
  filtros: FiltrosVentasComision;
  controles: React.ReactNode;
  onFiltro: (cambios: Record<string, string | undefined>) => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const { data, error, isLoading, isValidating, mutate } = useSWR(
    ['operacion/reportes-cobro/ventas-comision', filtros],
    () => reportesCobroService.ventasComision(filtros),
    { revalidateOnFocus: false, keepPreviousData: true },
  );

  const [bajando, setBajando] = useState(false);
  const excel = async () => {
    setBajando(true);
    try {
      await reportesCobroService.descargarVentasComision(filtros);
    } catch (e) {
      toast.error(getErrorMessage(e, 'No se pudo generar el Excel.'));
    } finally {
      setBajando(false);
    }
  };

  const filas = (data?.filas ?? []).map((f, i) => ({ ...f, n: i + 1 }));
  const t = data?.totales;
  const e = data?.encabezado;
  const extras = [
    { tipo: 'agencias', label: 'Agencia', clave: 'agencia', value: filtros.idAgencia },
    { tipo: 'consignatarios', label: 'Consignatario', clave: 'consignatario', value: filtros.idConsignatario },
    { tipo: 'destinos', label: 'Destino', clave: 'destino', value: filtros.idDestino },
  ] as const;

  return (
    <AppPage
      title="Ventas y liquidación"
      subtitle="Ventas por aerolínea con la comisión de la agencia de cada guía. Es informativo: no cambia guías ni estados de cuenta."
      actions={
        <Button
          variant="outlined"
          startIcon={bajando ? <CircularProgress size={14} color="inherit" /> : <ExcelIcon />}
          disabled={bajando || filas.length === 0}
          onClick={excel}
        >
          Excel
        </Button>
      }
    >
      {controles}
      <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} sx={{ mb: 2 }}>
        {extras.map((x) => (
          <Box key={x.clave} sx={{ width: 240 }}>
            <OpcionAutocomplete
              tipo={x.tipo}
              label={x.label}
              value={x.value ?? null}
              onChange={(id) => onFiltro({ [x.clave]: id ? String(id) : undefined })}
            />
          </Box>
        ))}
      </Stack>

      {error && (
        <Alert severity="error" action={<Button onClick={() => mutate()}>Reintentar</Button>} sx={{ mb: 2 }}>
          {getErrorMessage(error, 'No se pudo armar el reporte.')}
        </Alert>
      )}
      {isValidating && data && <LinearProgress sx={{ mb: 1 }} />}
      {e && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          EMPRESA: {e.empresa} · REPORTE: {e.reporte} · AGENCIA: {e.agencia} · AEROLINEA: {e.aerolinea} · CLIENTE: {e.cliente} ·
          CONSIGNATARIO: {e.consignatario} · {e.periodo}
          {e.destino ? ` · DESTINO: ${e.destino}` : ''}
        </Typography>
      )}
      {data?.notas.map((n) => (
        <Alert key={n} severity="info" sx={{ mb: 1 }}>
          {n}
        </Alert>
      ))}

      <DataTable
        id="operacion-ventas-comision"
        columns={columnasComision(data?.tituloComision ?? 'COMISION')}
        rows={filas}
        getRowId={(f) => String(f.id)}
        loading={isLoading || isValidating}
        error={undefined}
        onRefresh={() => mutate()}
        onRowClick={(f) => router.push(`/operacion/coordinaciones/${f.id}`)}
        emptyMessage="Sin registros para esta selección."
        dense
        totals={
          t && {
            awb: `Totales · ${t.guias} ${t.guias === 1 ? 'guía' : 'guías'}`,
            bxs: num(t.bxs),
            pcs: num(t.pcs, 0),
            pesoBruto: num(t.pesoBruto),
            pesoCobrable: num(t.pesoCobrable),
            baseComision: monto(t.baseComision),
            comision: monto(t.comision),
            dueAgent: monto(t.dueAgent),
            dueCarrier: monto(t.dueCarrier),
            totalFlete: monto(t.totalFlete),
            totalPagar: monto(t.totalPagar),
          }
        }
      />
    </AppPage>
  );
}

/**
 * Ventas y liquidación: por guía, lo que cobra la aerolínea contra lo que se
 * cobró al cliente (con el handling), y la ganancia que queda. Filtros en la
 * URL (?desde=&hasta=&aerolinea=&cliente=&abiertas=1). La vista "Con comisión"
 * (?vista=comision) suma agencia, consignatario y destino. Usa `useSearchParams`:
 * la página que la monta la envuelve en <Suspense>.
 */
export function VentasPage() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const mes = useMemo(() => mesDe(hoyIso()), []);
  const desde = sp.get('desde') ?? mes.desde;
  const hasta = sp.get('hasta') ?? mes.hasta;
  const idAerolinea = sp.get('aerolinea') ? Number(sp.get('aerolinea')) || undefined : undefined;
  const idCliente = sp.get('cliente') ? Number(sp.get('cliente')) || undefined : undefined;
  const incluirAbiertas = sp.get('abiertas') === '1';
  const vista = sp.get('vista') === 'comision' ? 'comision' : 'actual';
  const idAgencia = Number(sp.get('agencia')) || undefined;
  const idConsignatario = Number(sp.get('consignatario')) || undefined;
  const idDestino = Number(sp.get('destino')) || undefined;

  const actualizar = (cambios: Record<string, string | undefined>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(cambios)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const filtros = useMemo(
    () => ({ desde, hasta, idAerolinea, idCliente, incluirAbiertas }),
    [desde, hasta, idAerolinea, idCliente, incluirAbiertas],
  );
  const controles = (
    <>
      {/* Primero el período, después los filtros: cada grupo en su fila (antes se partían al azar). */}
      <Stack spacing={1.5} sx={{ mb: 2 }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          sx={{ alignSelf: 'flex-start' }}
          value={vista}
          onChange={(_, v: string | null) => v && actualizar({ vista: v === 'comision' ? v : undefined })}
          aria-label="Vista del reporte"
        >
          <ToggleButton value="actual">Ganancia</ToggleButton>
          <ToggleButton value="comision">Con comisión</ToggleButton>
        </ToggleButtonGroup>
        <PeriodoSelector desde={desde} hasta={hasta} onChange={(p) => actualizar({ desde: p.desde, hasta: p.hasta })} />
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} alignItems="center">
          <Box sx={{ width: 200 }}>
            <OpcionAutocomplete
              tipo="aerolineas"
              label="Aerolínea"
              value={idAerolinea ?? null}
              onChange={(id) => actualizar({ aerolinea: id ? String(id) : undefined })}
            />
          </Box>
          <Box sx={{ width: 260 }}>
            <OpcionAutocomplete
              tipo="clientes"
              label="Cliente"
              value={idCliente ?? null}
              onChange={(id) => actualizar({ cliente: id ? String(id) : undefined })}
            />
          </Box>
          <Tooltip title="Por defecto solo salen las guías cortadas, con valores definitivos">
            <FormControlLabel
              control={<Switch size="small" checked={incluirAbiertas} onChange={(e) => actualizar({ abiertas: e.target.checked ? '1' : undefined })} />}
              label="Incluir sin cortar"
              slotProps={{ typography: { variant: 'body2' } }}
            />
          </Tooltip>
        </Stack>
      </Stack>
    </>
  );

  return vista === 'comision' ? (
    <VistaComision
      filtros={{ ...filtros, idAgencia, idConsignatario, idDestino }}
      controles={controles}
      onFiltro={actualizar}
    />
  ) : (
    <VistaActual filtros={filtros} controles={controles} />
  );
}
