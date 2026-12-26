'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import * as yup from 'yup';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  InputAdornment,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  DeleteOutline as QuitarIcon,
  EditOutlined as EditarIcon,
  History as HistorialIcon,
  RestoreOutlined as ReactivarIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import { AppPage, DataTable, type DataTableColumn } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage } from '@/shared/utils';
import { type DaeRegistro, daesService, duplicadaEnOtraFinca, useDaesOficina } from '../../services/daes.service';
import { hoyIso, mesDe } from '../../utils/cuentas';
import { OpcionAutocomplete } from '../coordinar/OpcionAutocomplete';
import { HistorialDaeDialog } from './HistorialDaeDialog';

const nums = { fontVariantNumeric: 'tabular-nums' } as const;
const POR_PAGINA = 50;
const FORMATO_DAE = /^055-\d{4}-40-\d{8}$/;

/**
 * Máscara de la DAE "055-AAAA-40-XXXXXXXX": el 055 y el 40 son fijos; se
 * escriben el año y los 8 dígitos. Acepta pegar la DAE completa, con o sin
 * guiones al principio.
 */
export function mascaraDae(raw: string): string {
  const limpio = raw.trim();
  const conPrefijo = limpio.startsWith('055') ? limpio : `055-${limpio}`;
  const partes = conPrefijo.split('-');
  let anio: string;
  let serie: string;
  if (partes.length >= 4) {
    // Ya tiene la forma completa: [055, año, 40, serie]. Lo que sobre del año pasa a la serie.
    const a = partes[1].replace(/\D/g, '');
    anio = a.slice(0, 4);
    serie = (a.slice(4) + partes.slice(3).join('')).replace(/\D/g, '');
  } else {
    const todo = partes.slice(1).join('').replace(/\D/g, '');
    anio = todo.slice(0, 4);
    serie = todo.slice(4);
  }
  serie = serie.slice(0, 8);
  return serie ? `055-${anio}-40-${serie}` : anio ? `055-${anio}` : '055-';
}

const estadoDae = (d: DaeRegistro) => (!d.activa ? 'Inactiva' : d.vigente ? 'Vigente' : d.hasta < hoyIso() ? 'Vencida' : 'Futura');

const esquemaDae = yup.object({
  idFinca: yup.number().nullable().required('Elige la finca.'),
  pais: yup.string().nullable().required('Elige el país de destino.'),
  desde: yup.string().required('Falta la fecha.'),
  hasta: yup
    .string()
    .required('Falta la fecha.')
    .test('orden', 'Es anterior a "desde".', (v, ctx) => !v || !ctx.parent.desde || v >= ctx.parent.desde),
  dae: yup.string().required('Falta el número.').matches(FORMATO_DAE, 'Formato 055-AAAA-40-XXXXXXXX (año y 8 dígitos).'),
});
type CampoDae = keyof yup.InferType<typeof esquemaDae>;

/** Alta de una DAE o, si llega `editar`, cambio de su número, fechas o país. */
function DaeDialog({ editar, onClose, onGuardada }: { editar?: DaeRegistro; onClose: () => void; onGuardada: () => void }) {
  const toast = useToast();
  const hoy = hoyIso();
  const [idFinca, setIdFinca] = useState<number | null>(editar?.idFinca ?? null);
  const [pais, setPais] = useState<{ id: number | null; sigla: string } | null>(
    editar ? { id: editar.idPais, sigla: editar.pais } : null,
  );
  const [desde, setDesde] = useState(editar?.desde ?? hoy);
  const [hasta, setHasta] = useState(editar?.hasta ?? mesDe(hoy).hasta);
  const [dae, setDae] = useState(editar?.dae ?? '055-');
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState<Partial<Record<CampoDae, string>>>({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicadaEn, setDuplicadaEn] = useState<string | null>(null);

  const sinCambios =
    !!editar && editar.pais === pais?.sigla && editar.desde === desde && editar.hasta === hasta && editar.dae === dae;

  const guardar = async (confirmarDuplicada = false) => {
    let datos: yup.InferType<typeof esquemaDae>;
    try {
      // Las DAE del sistema viejo pueden no seguir el formato: solo se exige al escribir una nueva.
      const esquema = editar && editar.dae === dae ? esquemaDae.shape({ dae: yup.string().required() }) : esquemaDae;
      datos = await esquema.validate({ idFinca, pais: pais?.sigla ?? null, desde, hasta, dae }, { abortEarly: false });
      setErrores({});
    } catch (e) {
      if (!(e instanceof yup.ValidationError)) throw e;
      setErrores(Object.fromEntries(e.inner.map((x) => [x.path, x.message])));
      return;
    }
    setGuardando(true);
    setError(null);
    setDuplicadaEn(null);
    try {
      const confirmacion = confirmarDuplicada ? { confirmarDuplicada: true } : {};
      if (editar) {
        await daesService.editar(editar.id, {
          pais: datos.pais,
          desde,
          hasta,
          ...(dae !== editar.dae ? { dae } : {}),
          ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
          ...confirmacion,
        });
        toast.success(`DAE ${dae} actualizada.`);
      } else {
        await daesService.crear({ idFinca: datos.idFinca, pais: datos.pais, desde, hasta, dae, ...confirmacion });
        toast.success(`DAE ${dae} registrada.`);
      }
      onGuardada();
      onClose();
    } catch (e) {
      const otra = duplicadaEnOtraFinca(e);
      if (otra) setDuplicadaEn(otra);
      else setError(getErrorMessage(e, 'No se pudo guardar la DAE.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open onClose={guardando ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{editar ? 'Editar DAE' : 'Registrar DAE'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            {editar
              ? 'El cambio vale para las próximas coordinaciones y queda en el historial. Las guías que ya tienen esta DAE no cambian: para eso está Corrección de DAE.'
              : 'La DAE vale para una finca y un país de destino entre dos fechas. Al coordinar se propone la que esté vigente el día del vuelo.'}
          </Typography>
          <OpcionAutocomplete
            tipo="fincas"
            label="Finca"
            value={idFinca}
            onChange={(id) => {
              setIdFinca(id);
              setDuplicadaEn(null);
            }}
            required
            disabled={!!editar}
            error={!!errores.idFinca}
            helperText={errores.idFinca}
          />
          <OpcionAutocomplete
            tipo="paises"
            label="País de destino"
            value={pais?.id ?? null}
            onChange={(id, o) => setPais(id && o?.codigo ? { id, sigla: o.codigo } : null)}
            conCodigo
            required
            error={!!errores.pais}
            helperText={errores.pais}
          />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              type="date"
              label="Vigente desde"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              error={!!errores.desde}
              helperText={errores.desde}
              slotProps={{ inputLabel: { shrink: true } }}
              fullWidth
              required
            />
            <TextField
              type="date"
              label="Hasta"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              error={!!errores.hasta}
              helperText={errores.hasta}
              slotProps={{ inputLabel: { shrink: true } }}
              fullWidth
              required
            />
          </Stack>
          <TextField
            label="Número de DAE"
            value={dae}
            onChange={(e) => {
              setDae(mascaraDae(e.target.value));
              setDuplicadaEn(null);
            }}
            placeholder="055-AAAA-40-XXXXXXXX"
            required
            error={!!errores.dae}
            helperText={errores.dae ?? 'Escribe el año y los 8 dígitos; el 055 y el 40 se ponen solos.'}
            slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 20, style: nums } }}
          />
          {editar && (
            <TextField
              label="Motivo (opcional)"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />
          )}
          {duplicadaEn && (
            <Alert severity="warning">
              Esta DAE ya está registrada en <b>{duplicadaEn}</b>. No se guardó. Si es correcto que se repita, confírmalo.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={guardando}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          onClick={() => guardar(!!duplicadaEn)}
          disabled={guardando || sinCambios}
          startIcon={guardando ? <CircularProgress size={14} color="inherit" /> : undefined}
        >
          {duplicadaEn ? 'Guardar de todos modos' : editar ? 'Guardar cambios' : 'Registrar'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * DAE desde la oficina (el "Actualizar FUE" del sistema viejo): las fincas
 * registran las suyas en su portal; aquí se consultan todas, se registra la que
 * falta y se corrigen. Las que vienen del sistema viejo se ven pero no se
 * cambian mientras ese sistema mande.
 */
export function DaesPage() {
  const toast = useToast();
  const [idFinca, setIdFinca] = useState<number | null>(null);
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  const [todas, setTodas] = useState(false);
  const [page, setPage] = useState(1);
  const [nueva, setNueva] = useState(false);
  const [aEditar, setAEditar] = useState<DaeRegistro | null>(null);
  const [aHistorial, setAHistorial] = useState<DaeRegistro | null>(null);
  const [aReactivar, setAReactivar] = useState<{ dae: DaeRegistro; duplicadaEn: string } | null>(null);
  const [aQuitar, setAQuitar] = useState<DaeRegistro | null>(null);
  const [quitando, setQuitando] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(texto.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [texto]);

  const { daes, error, isLoading, isValidating, mutate } = useDaesOficina({
    idFinca: idFinca ?? undefined,
    q: q || undefined,
    todas,
    page,
    pageSize: POR_PAGINA,
  });

  const reactivar = async (d: DaeRegistro, confirmarDuplicada = false) => {
    setAReactivar(null);
    try {
      await daesService.reactivar(d.id, confirmarDuplicada);
      toast.success(`DAE ${d.dae} reactivada.`);
      mutate();
    } catch (e) {
      const otra = duplicadaEnOtraFinca(e);
      if (otra) setAReactivar({ dae: d, duplicadaEn: otra });
      else toast.error(getErrorMessage(e, 'No se pudo reactivar la DAE.'));
    }
  };

  const quitar = async () => {
    if (!aQuitar) return;
    setQuitando(true);
    try {
      await daesService.quitar(aQuitar.id);
      toast.success(`DAE ${aQuitar.dae} desactivada.`);
      setAQuitar(null);
      mutate();
    } catch (e) {
      toast.error(getErrorMessage(e, 'No se pudo desactivar la DAE.'));
      setAQuitar(null);
    } finally {
      setQuitando(false);
    }
  };

  const columnas: DataTableColumn<DaeRegistro>[] = [
    { key: 'finca', label: 'Finca', pinned: true, mobile: 'title', value: (d) => d.finca, maxWidth: 240 },
    { key: 'pais', label: 'País', value: (d) => d.nombrePais ?? d.pais, render: (d) => `${d.nombrePais ?? d.pais} (${d.pais})`, maxWidth: 200 },
    { key: 'desde', label: 'Desde', value: (d) => formatDate(d.desde) },
    { key: 'hasta', label: 'Hasta', value: (d) => formatDate(d.hasta), mobile: 'subtitle' },
    {
      key: 'dae',
      label: 'DAE',
      value: (d) => d.dae,
      render: (d) => (
        <Typography variant="body2" fontWeight={600} sx={{ ...nums, whiteSpace: 'nowrap' }}>
          {d.dae}
        </Typography>
      ),
    },
    {
      key: 'vigente',
      label: 'Estado',
      value: (d) => estadoDae(d),
      render: (d) => (
        <Chip
          size="small"
          variant={d.vigente ? 'filled' : 'outlined'}
          color={d.vigente ? 'success' : 'default'}
          label={estadoDae(d)}
        />
      ),
    },
    { key: 'por', label: 'Registrada por', value: (d) => d.registradoPor, maxWidth: 160 },
    {
      key: 'modificada',
      label: 'Modificada',
      value: (d) => (d.modificadoEn ? `${formatDate(d.modificadoEn)}${d.modificadoPor ? ` · ${d.modificadoPor}` : ''}` : null),
      defaultHidden: true,
      maxWidth: 200,
    },
    {
      key: 'origen',
      label: 'Origen',
      description: 'Del sistema viejo: llega por la sincronización y se cambia allá hasta el corte definitivo',
      value: (d) => (d.origenRegistro === 'SISTEMA_VIEJO' ? 'Sistema viejo' : 'Creada aquí'),
      render: (d) =>
        d.origenRegistro === 'SISTEMA_VIEJO' ? (
          <Tooltip title={d.editable ? 'Viene del sistema viejo' : 'Viene del sistema viejo: mientras ese sistema mande, se cambia allá'}>
            <Chip size="small" variant="outlined" label="Sistema viejo" />
          </Tooltip>
        ) : (
          <Chip size="small" variant="outlined" color="primary" label="Creada aquí" />
        ),
    },
  ];

  return (
    <AppPage
      title="DAEs"
      subtitle="Registro de DAE por finca y país de destino. Al coordinar se propone la que esté vigente el día del vuelo."
      actions={
        <>
          <Button component={Link} href="/operacion/daes/correccion" variant="outlined" color="inherit">
            Corregir en guías
          </Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setNueva(true)}>
            Registrar DAE
          </Button>
        </>
      }
    >
      <DataTable
        id="operacion-daes"
        columns={columnas}
        rows={daes?.items ?? []}
        getRowId={(d) => String(d.id)}
        loading={isLoading || isValidating}
        error={error}
        onRetry={() => mutate()}
        onRefresh={() => mutate()}
        dense
        emptyMessage={
          todas ? 'No hay DAE con esos filtros.' : 'No hay DAE activas con esos filtros. Marca "Incluir inactivas y vencidas" para ver las demás.'
        }
        consulta={JSON.stringify([idFinca, q, todas])}
        pagination={{
          page,
          hasNextPage: page * POR_PAGINA < (daes?.total ?? 0),
          onPageChange: setPage,
          total: daes?.total,
          pageSize: POR_PAGINA,
        }}
        actions={[
          {
            label: 'Editar',
            icon: <EditarIcon fontSize="small" />,
            hidden: (d) => !d.editable || !d.activa,
            onClick: (d) => setAEditar(d),
          },
          { label: 'Historial', icon: <HistorialIcon fontSize="small" />, onClick: (d) => setAHistorial(d) },
          {
            label: 'Reactivar',
            icon: <ReactivarIcon fontSize="small" />,
            hidden: (d) => !d.editable || d.activa,
            onClick: (d) => reactivar(d),
          },
          {
            label: 'Desactivar',
            icon: <QuitarIcon fontSize="small" />,
            color: 'error',
            hidden: (d) => !d.editable || !d.activa,
            onClick: (d) => setAQuitar(d),
          },
        ]}
        filters={
          <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} alignItems="center" sx={{ width: '100%' }}>
            <Box sx={{ width: 280 }}>
              <OpcionAutocomplete
                tipo="fincas"
                label="Finca"
                value={idFinca}
                onChange={(id) => {
                  setIdFinca(id);
                  setPage(1);
                }}
              />
            </Box>
            <TextField
              size="small"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Número de DAE"
              sx={{ width: 220 }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={todas}
                  onChange={(e) => {
                    setTodas(e.target.checked);
                    setPage(1);
                  }}
                />
              }
              label="Incluir inactivas y vencidas"
              slotProps={{ typography: { variant: 'body2' } }}
            />
          </Stack>
        }
      />
      {nueva && <DaeDialog onClose={() => setNueva(false)} onGuardada={() => mutate()} />}
      {aEditar && <DaeDialog editar={aEditar} onClose={() => setAEditar(null)} onGuardada={() => mutate()} />}
      {aHistorial && <HistorialDaeDialog dae={aHistorial} onClose={() => setAHistorial(null)} />}
      <Dialog open={!!aReactivar} onClose={() => setAReactivar(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Reactivar DAE</DialogTitle>
        <DialogContent>
          <DialogContentText>
            La DAE <b>{aReactivar?.dae.dae}</b> ya está registrada en {aReactivar?.duplicadaEn}. ¿Reactivarla también en {aReactivar?.dae.finca}?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAReactivar(null)}>Cancelar</Button>
          <Button variant="contained" onClick={() => aReactivar && reactivar(aReactivar.dae, true)}>
            Reactivar de todos modos
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={!!aQuitar} onClose={quitando ? undefined : () => setAQuitar(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Desactivar DAE</DialogTitle>
        <DialogContent>
          <DialogContentText>
            ¿Desactivar la DAE <b>{aQuitar?.dae}</b> de {aQuitar?.finca} ({aQuitar?.nombrePais ?? aQuitar?.pais})? Deja de proponerse al coordinar.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAQuitar(null)} disabled={quitando}>
            Cancelar
          </Button>
          <Button color="error" variant="contained" onClick={quitar} disabled={quitando}>
            Desactivar
          </Button>
        </DialogActions>
      </Dialog>
    </AppPage>
  );
}
