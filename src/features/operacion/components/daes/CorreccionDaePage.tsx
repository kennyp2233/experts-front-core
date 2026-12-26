'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import * as yup from 'yup';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Link as MuiLink,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { AppPage, CampoFecha, DataTable, type DataTableColumn, VolverLink } from '@/shared/components/ui';
import { formatDate, getErrorMessage } from '@/shared/utils';
import {
  daesService,
  type LineaDae,
  type ResultadoCorreccionDae,
  useLineasDae,
} from '../../services/daes.service';
import { hoyIso } from '../../utils/cuentas';
import { num, plural } from '../../utils/formato';
import { EstadoCoordinacionChip } from '../EstadoCoordinacionChip';
import { OpcionAutocomplete } from '../coordinar/OpcionAutocomplete';
import { mascaraDae } from './DaesPage';

const nums = { fontVariantNumeric: 'tabular-nums' } as const;

/** Con esto escrito ya se puede buscar por guía sin elegir la finca. */
const esGuia = (q: string) => q.replace(/[\s-]/g, '').length >= 6;

/**
 * Lo que hay que mirar antes de poner `dae` en esas líneas: si cada finca la
 * tiene registrada y si está vigente el día de cada vuelo.
 */
async function revisarDae(dae: string, lineas: LineaDae[]): Promise<string[]> {
  const avisos: string[] = [];
  for (const idFinca of new Set(lineas.map((l) => l.idFinca))) {
    if (!idFinca) continue;
    const suyas = lineas.filter((l) => l.idFinca === idFinca);
    const finca = suyas[0].finca ?? 'una de las fincas';
    const { items } = await daesService.listar({ idFinca, q: dae, todas: true, page: 1, pageSize: 50 });
    const registros = items.filter((d) => d.activa && d.dae === dae);
    if (registros.length === 0) {
      avisos.push(`La DAE ${dae} no está registrada como activa para ${finca}.`);
      continue;
    }
    // El destino de la línea viene como "AMS · NL": si trae el país, la DAE tiene que ser de ese país.
    const fuera = suyas.filter((l) => {
      const pais = l.destino?.split(' · ')[1];
      return !registros.some((d) => (!pais || d.pais === pais) && d.desde <= l.fechaVuelo && l.fechaVuelo <= d.hasta);
    });
    if (fuera.length) {
      const vuelos = [...new Set(fuera.map((l) => formatDate(l.fechaVuelo)))].join(', ');
      avisos.push(`La DAE ${dae} de ${finca} no está vigente para el destino y la fecha del vuelo (${vuelos}).`);
    }
  }
  return avisos;
}

const esquema = yup.object({
  daeNueva: yup.string().required().matches(/^055-\d{4}-40-\d{8}$/, 'Formato 055-AAAA-40-XXXXXXXX (año y 8 dígitos).'),
  motivo: yup.string().trim().required('Escribe el motivo.').min(5, 'Escribe el motivo (al menos 5 letras).').max(200),
});
type Campo = keyof yup.InferType<typeof esquema>;

/** Hace `dias` días, en "YYYY-MM-DD". */
const haceDias = (dias: number) => {
  const d = new Date(`${hoyIso()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
};

/**
 * Cambiar la DAE de varias líneas ya coordinadas, aunque la guía esté cortada
 * (el "Actualizar FUE" por lote del sistema viejo). Solo cambia la DAE: ni
 * cajas, ni pesos, ni valores. Cada guía guarda en su bitácora la DAE anterior.
 * `?q=` = guía aérea ya buscada (enlace desde la guía). Usa `useSearchParams`: la
 * página que la monta la envuelve en <Suspense>.
 */
export function CorreccionDaePage() {
  const qInicial = useSearchParams().get('q')?.trim() ?? '';
  const [idFinca, setIdFinca] = useState<number | null>(null);
  const [texto, setTexto] = useState(qInicial);
  const [q, setQ] = useState(qInicial);
  // Con una guía ya elegida no se limita por fecha.
  const [desde, setDesde] = useState(() => (qInicial ? '' : haceDias(30)));
  const [hasta, setHasta] = useState('');
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set());
  const [dae, setDae] = useState('055-');
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [confirmar, setConfirmar] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [avisosDae, setAvisosDae] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoCorreccionDae | null>(null);

  const limpiarSeleccion = () => setMarcadas(new Set());

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(texto.trim());
      setMarcadas(new Set());
    }, 350);
    return () => clearTimeout(t);
  }, [texto]);

  const buscando = !!idFinca || esGuia(q);
  const { lineas, incompleta, error: errorLineas, isLoading, isValidating, mutate } = useLineasDae(
    // Sin finca salen todas las líneas de la guía.
    buscando ? { idFinca: idFinca ?? undefined, q: q || undefined, desde: desde || undefined, hasta: hasta || undefined } : null,
  );
  const filas: LineaDae[] = useMemo(() => lineas ?? [], [lineas]);
  const editables = filas.filter((l) => l.editable);
  const elegidas = editables.filter((l) => marcadas.has(l.id));
  const guias = new Set(elegidas.map((l) => l.idCoordinacion)).size;
  const cortadas = new Set(elegidas.filter((l) => l.estado === 'CORTADO').map((l) => l.idCoordinacion)).size;
  const todasMarcadas = editables.length > 0 && elegidas.length === editables.length;
  /** DAE que se van a reemplazar, con cuántas líneas tiene cada una. */
  const anteriores = [...new Set(elegidas.map((l) => l.dae || ''))].map((d) => ({
    dae: d,
    lineas: elegidas.filter((l) => (l.dae || '') === d).length,
  }));

  const alternar = (id: number) =>
    setMarcadas((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  const revisar = async () => {
    try {
      await esquema.validate({ daeNueva: dae, motivo }, { abortEarly: false });
      setErrores({});
      setError(null);
    } catch (e) {
      if (!(e instanceof yup.ValidationError)) throw e;
      setErrores(Object.fromEntries(e.inner.map((x) => [x.path, x.message])));
      return;
    }
    setRevisando(true);
    try {
      setAvisosDae(await revisarDae(dae, elegidas));
    } catch {
      setAvisosDae(['No se pudo comprobar si la DAE nueva está registrada y vigente. Revísala en DAEs.']);
    } finally {
      setRevisando(false);
    }
    setConfirmar(true);
  };

  const corregir = async () => {
    setGuardando(true);
    setError(null);
    try {
      const r = await daesService.corregir({ idsLinea: elegidas.map((l) => l.id), daeNueva: dae, motivo: motivo.trim() });
      setResultado(r);
      setConfirmar(false);
      limpiarSeleccion();
      setMotivo('');
      mutate();
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo corregir la DAE.'));
    } finally {
      setGuardando(false);
    }
  };

  const columnas: DataTableColumn<LineaDae>[] = [
    {
      key: 'elegir',
      label: 'Elegir',
      pinned: true,
      render: (l) => (
        <Checkbox
          size="small"
          sx={{ p: 0 }}
          checked={l.editable && marcadas.has(l.id)}
          disabled={!l.editable}
          onChange={() => alternar(l.id)}
          slotProps={{ input: { 'aria-label': `Elegir la guía hija ${l.guiaHija}` } }}
        />
      ),
    },
    { key: 'fecha', label: 'Vuelo', value: (l) => formatDate(l.fechaVuelo) },
    {
      key: 'guia',
      label: 'Guía aérea',
      mobile: 'title',
      value: (l) => l.numeroGuia,
      render: (l) => (
        <MuiLink component={Link} href={`/operacion/coordinaciones/${l.idCoordinacion}`} sx={nums}>
          {l.numeroGuia ?? `N° ${l.numero}`}
        </MuiLink>
      ),
    },
    { key: 'hija', label: 'Guía hija', mobile: 'subtitle', value: (l) => l.guiaHija },
    { key: 'marca', label: 'Consignatario', value: (l) => l.consignatario, maxWidth: 200 },
    { key: 'destino', label: 'Destino', value: (l) => l.destino },
    { key: 'finca', label: 'Finca', value: (l) => l.finca, maxWidth: 180 },
    { key: 'producto', label: 'Producto', value: (l) => l.producto, maxWidth: 140 },
    { key: 'cajas', label: 'Cajas', align: 'right', value: (l) => num(l.cajas, 0) },
    {
      key: 'dae',
      label: 'DAE actual',
      value: (l) => l.dae,
      render: (l) => (
        <Typography variant="body2" sx={nums} color={l.dae ? undefined : 'warning.main'}>
          {l.dae || 'Sin DAE'}
        </Typography>
      ),
    },
    { key: 'estado', label: 'Estado', value: (l) => l.estado, render: (l) => <EstadoCoordinacionChip estado={l.estado} /> },
    {
      key: 'origen',
      label: 'Origen',
      description: 'Las guías del sistema viejo se corrigen allá mientras ese sistema mande',
      value: (l) => (l.editable ? '' : 'Sistema viejo'),
    },
  ];

  return (
    <AppPage
      title="Corrección de DAE"
      subtitle="Cambia la DAE de guías ya coordinadas, también de las cortadas. No cambia cajas, pesos ni valores."
      back={<VolverLink href="/operacion/daes">DAEs</VolverLink>}
    >
      <Stack spacing={2}>
        {resultado && (
          <Alert severity="success" onClose={() => setResultado(null)}>
            Se cambió la DAE en {plural(resultado.lineas, 'línea')}. Reimprime las guías hijas:
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} sx={{ mt: 0.5 }}>
              {resultado.guias.map((g) => (
                <MuiLink key={g.id} component={Link} href={`/imprimir/coordinaciones/${g.id}/guias-hijas`} target="_blank" sx={nums}>
                  {g.numeroGuia ?? g.id} ({g.guiasHijas.join(', ')})
                </MuiLink>
              ))}
            </Stack>
          </Alert>
        )}
        {resultado?.avisos.map((a) => (
          <Alert key={a} severity="warning">
            {a}
          </Alert>
        ))}

        <DataTable
          id="operacion-correccion-dae"
          columns={columnas}
          rows={filas}
          getRowId={(l) => String(l.id)}
          loading={isLoading || isValidating}
          error={errorLineas}
          onRetry={() => mutate()}
          dense
          maxHeight="50vh"
          emptyMessage={
            idFinca ? 'No hay líneas de esa finca con esos filtros.' : buscando ? 'No hay líneas de esa guía con esos filtros.' : 'Elige la finca o escribe la guía para ver sus líneas.'
          }
          filters={
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} alignItems="center" sx={{ width: '100%' }}>
              <Box sx={{ width: 280 }}>
                <OpcionAutocomplete
                  tipo="fincas"
                  label="Finca"
                  value={idFinca}
                  onChange={(id) => {
                    setIdFinca(id);
                    limpiarSeleccion();
                  }}
                />
              </Box>
              <TextField
                size="small"
                label="Guía aérea o guía hija"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                sx={{ width: 200 }}
                slotProps={{ htmlInput: { maxLength: 20 } }}
              />
              <CampoFecha
                size="small"
                permiteVacio
                label="Vuelos desde"
                value={desde}
                onChange={(v) => {
                  setDesde(v);
                  limpiarSeleccion();
                }}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 160 }}
              />
              <CampoFecha
                size="small"
                permiteVacio
                label="Hasta"
                value={hasta}
                onChange={(v) => {
                  setHasta(v);
                  limpiarSeleccion();
                }}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 160 }}
              />
              {editables.length > 0 && (
                <Button
                  size="small"
                  color="inherit"
                  onClick={() => setMarcadas(todasMarcadas ? new Set() : new Set(editables.map((l) => l.id)))}
                >
                  {todasMarcadas ? 'Quitar todas' : `Elegir todas (${editables.length})`}
                </Button>
              )}
            </Stack>
          }
        />
        {incompleta && (
          <Alert severity="info">Se muestran las 500 líneas más recientes. Acorta las fechas o busca por guía para ver las demás.</Alert>
        )}

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'flex-start' }}>
            <TextField
              size="small"
              label="DAE nueva"
              value={dae}
              onChange={(e) => setDae(mascaraDae(e.target.value))}
              error={!!errores.daeNueva}
              helperText={errores.daeNueva}
              required
              sx={{ width: { md: 240 } }}
              slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 20, style: nums } }}
            />
            <TextField
              size="small"
              label="Motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              error={!!errores.motivo}
              helperText={errores.motivo}
              required
              fullWidth
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />
            <Button
              variant="contained"
              onClick={revisar}
              disabled={elegidas.length === 0 || revisando}
              startIcon={revisando ? <CircularProgress size={14} color="inherit" /> : undefined}
              sx={{ flexShrink: 0 }}
            >
              {elegidas.length ? `Corregir ${plural(elegidas.length, 'línea')}` : 'Corregir'}
            </Button>
          </Stack>
        </Paper>
      </Stack>

      <Dialog open={confirmar} onClose={guardando ? undefined : () => setConfirmar(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Corregir la DAE</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Se cambiará la DAE en {plural(elegidas.length, 'línea')} de {plural(guias, 'guía')} a <b>{dae}</b>.
            {cortadas > 0 && ` ${cortadas === 1 ? 'Una de ellas ya está cortada' : `${cortadas} ya están cortadas`}: después hay que reimprimir sus guías hijas.`}
          </DialogContentText>
          <DialogContentText sx={{ mt: 1 }}>
            DAE anterior: {anteriores.map((a) => `${a.dae || 'sin DAE'} (${plural(a.lineas, 'línea')})`).join(', ')}.
          </DialogContentText>
          {avisosDae.map((a) => (
            <Alert key={a} severity="warning" sx={{ mt: 2 }}>
              {a}
            </Alert>
          ))}
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmar(false)} disabled={guardando}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={corregir}
            disabled={guardando}
            startIcon={guardando ? <CircularProgress size={14} color="inherit" /> : undefined}
          >
            {avisosDae.length ? 'Corregir de todos modos' : 'Corregir'}
          </Button>
        </DialogActions>
      </Dialog>
    </AppPage>
  );
}
