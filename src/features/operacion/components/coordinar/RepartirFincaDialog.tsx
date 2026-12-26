'use client';

import { Fragment, useEffect, useState } from 'react';
import useSWR from 'swr';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { array, number, object, string, ValidationError } from 'yup';
import { useConfirmarDescarte } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage, toIsoDate } from '@/shared/utils';
import { useProductosFinca } from '../../hooks/useCoordinaciones';
import { operacionService } from '../../services/operacion.service';
import type { ParametrosCoordinacion } from '../../types/coordinacion';
import { formatoAwb, nombreCorto, num, plural } from '../../utils/formato';
import { erroresLinea, formatearDae, type LineaForm, lineaVacia, numero, PATRON_DAE, recalcularLinea } from './formulario';
import { OpcionAutocomplete } from './OpcionAutocomplete';
import { enterAvanza } from './teclado';

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  /** Se grabó: ids de las guías a las que se les agregó la finca. */
  onListo: (ids: number[]) => void;
  /** Marca de la guía en pantalla: de ella sale el cliente cuyas guías se ofrecen. */
  idConsignatario: number | null;
  fechaVuelo: string;
  /** Guía en pantalla (si ya está grabada). */
  idActual?: number;
  /** Tiene cambios sin grabar: no se puede incluir, porque el reparto graba directo en el servidor. */
  conCambios: boolean;
  parametros: ParametrosCoordinacion | undefined;
}

const esquema = object({
  idFinca: number().nullable().required('Elige la finca.'),
  idProducto: number().nullable().required('Elige el producto.'),
  dae: string()
    .trim()
    .default('')
    .matches(PATRON_DAE, { message: 'La DAE va con el formato 055-AAAA-40-XXXXXXXX.', excludeEmptyString: true }),
  repartos: array()
    .of(
      object({
        cajas: number().required().integer('Las cajas van en números enteros.').min(1, 'Las cajas van en números enteros.'),
        fulls: number().typeError('Revisa los fulls.').required('Faltan los fulls de una guía.').min(0, 'Revisa los fulls.'),
        pesoKg: number()
          .typeError('Revisa los kilos.')
          .required('Faltan los kilos de una guía.')
          .moreThan(0, 'Faltan los kilos de una guía.'),
      }),
    )
    .required()
    .min(2, 'Escribe las cajas de al menos dos guías.'),
});

const nums = { fontVariantNumeric: 'tabular-nums' } as const;

/**
 * Repartir una finca entre varias guías abiertas del mismo cliente (la ventana
 * de coordinación múltiple del sistema viejo): se elige finca, producto y DAE, y
 * se escriben las cajas de cada guía. Fulls y kilos se proponen igual que en la grilla.
 */
export function RepartirFincaDialog({
  abierto,
  onCerrar,
  onListo,
  idConsignatario,
  fechaVuelo,
  idActual,
  conCambios,
  parametros,
}: Props) {
  const toast = useToast();
  const [idFinca, setIdFinca] = useState<number | null>(null);
  const [idProducto, setIdProducto] = useState<number | null>(null);
  const [dae, setDae] = useState('');
  const [filas, setFilas] = useState<Record<number, LineaForm>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGrabar, setErrorGrabar] = useState<string | null>(null);
  const [grabando, setGrabando] = useState(false);
  const productos = useProductosFinca(idFinca);

  useEffect(() => {
    if (!abierto) return;
    setIdFinca(null);
    setIdProducto(null);
    setDae('');
    setFilas({});
    setErrores({});
    setErrorGrabar(null);
  }, [abierto]);

  // El cliente de la marca, de cualquiera de sus guías; después, las abiertas de ese cliente.
  const { data: cliente, isLoading: buscandoCliente } = useSWR(
    abierto && idConsignatario ? ['repartir/cliente', idConsignatario] : null,
    async () => (await operacionService.listarCoordinaciones({ idConsignatario: idConsignatario!, pageSize: 1 })).items[0]?.cliente ?? null,
    { revalidateOnFocus: false },
  );
  const hoy = toIsoDate(new Date());
  const desde = fechaVuelo && fechaVuelo < hoy ? fechaVuelo : hoy;
  const { data: abiertas, isLoading: buscandoGuias, error } = useSWR(
    abierto && idConsignatario ? ['repartir/guias', desde] : null,
    () => operacionService.listarCoordinaciones({ estado: 'BORRADOR', desde, pageSize: 100 }),
    { revalidateOnFocus: false },
  );
  const guias = (abiertas?.items ?? []).filter(
    (g) => g.origen === 'SISTEMA' && (cliente ? g.cliente?.id === cliente.id : g.consignatario?.id === idConsignatario),
  );

  const cambiar = (id: number, campo: 'cajas' | 'fulls' | 'pesoKg', valor: string) =>
    setFilas((fs) => {
      const l = fs[id] ?? lineaVacia();
      return { ...fs, [id]: recalcularLinea({ ...l, [campo]: valor, auto: { ...l.auto, [campo]: false } }, parametros) };
    });

  // Solo cuentan las guías con cajas; una que dejó de estar en la lista no se manda.
  const conCajas = guias.filter((g) => filas[g.id]?.cajas.trim() && numero(filas[g.id].cajas) !== 0);
  // Números mal escritos, por guía (también en las que no tienen cajas: puede ser justo la casilla de las cajas).
  const malEscritos = (id: number) => (filas[id] ? erroresLinea(filas[id]) : []);
  const idCasilla = (id: number, campo: string) => `repartir-${id}-${campo}`;
  const total = conCajas.reduce(
    (a, g) => ({
      cajas: a.cajas + (numero(filas[g.id].cajas) ?? 0),
      fulls: a.fulls + (numero(filas[g.id].fulls) ?? 0),
      kg: a.kg + (numero(filas[g.id].pesoKg) ?? 0),
    }),
    { cajas: 0, fulls: 0, kg: 0 },
  );

  const { intentarCerrar, dialogo } = useConfirmarDescarte({
    hayCambios:
      idFinca !== null ||
      idProducto !== null ||
      dae.trim() !== '' ||
      Object.values(filas).some((f) => f.cajas.trim() || f.fulls.trim() || f.pesoKg.trim()),
    onCerrar,
  });

  const repartir = async () => {
    setErrorGrabar(null);
    const conError = guias.find((g) => malEscritos(g.id).length > 0);
    if (conError) {
      document.getElementById(idCasilla(conError.id, malEscritos(conError.id)[0].campo))?.focus();
      return;
    }
    const repartos = conCajas.map((g) => ({
      idCoordinacion: g.id,
      cajas: numero(filas[g.id].cajas),
      fulls: numero(filas[g.id].fulls),
      pesoKg: numero(filas[g.id].pesoKg),
    }));
    let datos;
    try {
      datos = await esquema.validate({ idFinca, idProducto, dae, repartos }, { abortEarly: false });
      setErrores({});
    } catch (e) {
      if (!(e instanceof ValidationError)) throw e;
      const porCampo: Record<string, string> = {};
      for (const x of e.inner) porCampo[(x.path ?? '').split(/[.[]/)[0]] ??= x.message;
      setErrores(porCampo);
      return;
    }
    setGrabando(true);
    try {
      const { guias: hechas = [] } = await operacionService.repartirFinca({
        idFinca: datos.idFinca,
        idProducto: datos.idProducto,
        dae: datos.dae || undefined,
        repartos: datos.repartos.map((r, i) => ({ ...r, idCoordinacion: repartos[i].idCoordinacion })),
      });
      toast.success(`Finca repartida entre ${plural(repartos.length, 'guía')}. Revisa el peso cobrable de cada una antes de cortarla.`);
      const conAviso = hechas.filter((g) => g.avisos?.length);
      if (conAviso.length) {
        toast.warning(`La DAE no está vigente para el vuelo de ${conAviso.map((g) => formatoAwb(g.numeroGuia)).join(', ')}.`);
      }
      onListo(repartos.map((r) => r.idCoordinacion));
    } catch (e) {
      setErrorGrabar(getErrorMessage(e, 'No se pudo repartir la finca.'));
    } finally {
      setGrabando(false);
    }
  };

  return (
    <>
      <Dialog open={abierto} onClose={grabando ? undefined : intentarCerrar} maxWidth="md" fullWidth>
        <DialogTitle>Repartir una finca entre varias guías</DialogTitle>
        <DialogContent>
          {!idConsignatario ? (
            <Alert severity="info">Elige primero el consignatario de la guía: se ofrecen las guías abiertas de ese cliente.</Alert>
          ) : (
            <Stack spacing={2} sx={{ pt: 1 }} {...enterAvanza()}>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <OpcionAutocomplete
                    tipo="fincas"
                    label="Finca"
                    required
                    value={idFinca}
                    error={!!errores.idFinca}
                    helperText={errores.idFinca}
                    onChange={setIdFinca}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <OpcionAutocomplete
                    tipo="productos"
                    label="Producto"
                    required
                    value={idProducto}
                    error={!!errores.idProducto}
                    helperText={errores.idProducto}
                    primero={productos ? { titulo: 'De la finca', ids: productos, resto: 'Otros productos' } : undefined}
                    onChange={setIdProducto}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    size="small"
                    fullWidth
                    label="DAE"
                    placeholder="055-AAAA-40-XXXXXXXX"
                    value={dae}
                    error={!!errores.dae}
                    // Las guías pueden tener otro destino u otra fecha: vacía, el servidor busca la de cada una.
                    helperText={errores.dae ?? 'Vacía: la vigente de la finca para cada guía.'}
                    onChange={(e) => setDae(formatearDae(e.target.value, dae))}
                    slotProps={{ htmlInput: { inputMode: 'numeric', spellCheck: false }, inputLabel: { shrink: true } }}
                    sx={{ '& input': nums }}
                  />
                </Grid>
              </Grid>
              {(buscandoCliente || buscandoGuias) && <LinearProgress />}
              {error && <Alert severity="error">{getErrorMessage(error)}</Alert>}
              {abiertas && !buscandoCliente && guias.length < 2 && (
                <Alert severity="info">
                  Hacen falta al menos dos guías abiertas {cliente ? `de ${nombreCorto(cliente)}` : 'de esta marca'}, con vuelo desde el{' '}
                  {formatDate(desde)}.
                </Alert>
              )}
              {abiertas && abiertas.total > abiertas.items.length && (
                <Alert severity="warning">
                  Hay {num(abiertas.total, 0)} guías abiertas y solo se revisaron las primeras {abiertas.items.length}: puede faltar alguna.
                </Alert>
              )}
              {!buscandoCliente && guias.length > 0 && (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Guía</TableCell>
                        <TableCell>Consignatario</TableCell>
                        <TableCell>Vuelo</TableCell>
                        <TableCell align="right" sx={{ width: 90 }}>
                          Cajas
                        </TableCell>
                        <TableCell align="right" sx={{ width: 90 }}>
                          Fulls
                        </TableCell>
                        <TableCell align="right" sx={{ width: 100 }}>
                          Kg
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {guias.map((g) => {
                        const esActual = g.id === idActual;
                        const f = filas[g.id];
                        const mal = malEscritos(g.id);
                        return (
                          <Fragment key={g.id}>
                            <TableRow sx={mal.length ? { '& td': { borderBottom: 'none' } } : undefined}>
                              <TableCell sx={{ ...nums, whiteSpace: 'nowrap' }}>
                                {formatoAwb(g.numeroGuia)}
                                {esActual && (
                                  <Typography variant="caption" color="text.secondary" component="div">
                                    {conCambios ? 'Esta guía: grábala antes' : 'Esta guía'}
                                  </Typography>
                                )}
                              </TableCell>
                              <TableCell>{g.consignatario?.nombre}</TableCell>
                              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                {formatDate(g.fechaVuelo)} · {g.destino?.codigo ?? '—'}
                              </TableCell>
                              {(['cajas', 'fulls', 'pesoKg'] as const).map((k) => (
                                <TableCell key={k} align="right">
                                  <TextField
                                    id={idCasilla(g.id, k)}
                                    size="small"
                                    variant="standard"
                                    error={mal.some((e) => e.campo === k)}
                                    value={f?.[k] ?? ''}
                                    disabled={esActual && conCambios}
                                    onChange={(e) => cambiar(g.id, k, e.target.value)}
                                    slotProps={{
                                      htmlInput: {
                                        inputMode: 'decimal',
                                        'aria-label': `${k === 'pesoKg' ? 'Kg' : k} de la guía ${formatoAwb(g.numeroGuia)}`,
                                      },
                                    }}
                                    sx={{
                                      '& input': {
                                        ...nums,
                                        textAlign: 'right',
                                        fontStyle: f?.auto[k] && f[k] ? 'italic' : undefined,
                                        color: f?.auto[k] && f[k] ? 'text.secondary' : undefined,
                                      },
                                    }}
                                  />
                                </TableCell>
                              ))}
                            </TableRow>
                            {mal.length > 0 && (
                              <TableRow>
                                <TableCell colSpan={6} align="right" sx={{ pt: 0 }}>
                                  <Typography variant="caption" color="error">
                                    {mal.map((e) => `${e.nombre}: ${e.mensaje}`).join(' · ')}
                                  </Typography>
                                </TableCell>
                              </TableRow>
                            )}
                          </Fragment>
                        );
                      })}
                      <TableRow sx={{ '& td': { fontWeight: 600, borderBottom: 'none' } }}>
                        <TableCell colSpan={3}>Total ({plural(conCajas.length, 'guía')})</TableCell>
                        <TableCell align="right" sx={nums}>{num(total.cajas, 0)}</TableCell>
                        <TableCell align="right" sx={nums}>{num(total.fulls, 4)}</TableCell>
                        <TableCell align="right" sx={nums}>{num(total.kg)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
              {errores.repartos && <Alert severity="warning">{errores.repartos}</Alert>}
              <Typography variant="caption" color="text.secondary">
                Se graba directo en cada guía, con la marca de esa guía. Si una falla, no se graba ninguna.
              </Typography>
            </Stack>
          )}
        </DialogContent>
        {/* Fuera de lo que se desplaza: queda a la vista. */}
        {errorGrabar && (
          <Alert severity="error" sx={{ mx: 3 }}>
            {errorGrabar}
          </Alert>
        )}
        <DialogActions>
          <Button onClick={() => intentarCerrar()} disabled={grabando}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={repartir}
            disabled={grabando || !idConsignatario || guias.length < 2}
            startIcon={grabando ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            Repartir
          </Button>
        </DialogActions>
      </Dialog>
      {dialogo}
    </>
  );
}
