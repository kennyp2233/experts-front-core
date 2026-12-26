'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import Link from 'next/link';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { ArrowBack as VolverIcon, DeleteOutline as BorrarIcon, Edit as CorregirIcon } from '@mui/icons-material';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage, leerNumero } from '@/shared/utils';
import { texto } from '@/features/operacion/components/coordinar/formulario';
import { plural } from '@/features/operacion/utils/formato';
import { RegistrarDaeDialog } from './FormularioDae';
import { awb, type CargaFinca, diaVuelo, fullsYCajas, type GuiaFinca, type LineaFinca, portalService, useGuiaFinca } from './portal';

const nf = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
/** Igual que la oficina al coordinar: kg = fulls × cajas por full × kg por caja. */
const kgCalculados = (g: GuiaFinca, fulls: number) => Math.round(fulls * g.cajasPorFull * g.kgPorCaja * 100) / 100;
/** Los kg que puso la finca; vacío si son los que calcula el sistema (así siguen a las cajas). */
const kgPuestos = (l: LineaFinca, g: GuiaFinca) =>
  l.pesoKg === null || Math.abs(l.pesoKg - kgCalculados(g, l.fulls ?? 0)) < 0.01 ? '' : texto(l.pesoKg);

/**
 * Cajas por tipo, como en el portal de EBF: la finca dice cuántas cajas de cada
 * tamaño manda y el sistema saca los fulls (cajas equivalentes) y las piezas.
 * Los tipos y sus factores son los mismos que usa la oficina al coordinar (FB 1,
 * HB 0,5, QB 0,25, EB 0,125 en la tabla de tipos de caja).
 */
type TipoCaja = GuiaFinca['tiposCaja'][number];
const tiposDe = (g: GuiaFinca): TipoCaja[] => [...g.tiposCaja].sort((a, b) => b.factorFull - a.factorFull);
const etiquetaTipo = (t: TipoCaja) => (t.codigo ? `${t.nombre} (${t.codigo})` : t.nombre);

/**
 * Como en EBF, la DAE no se escribe: es una de las que la finca tiene en su
 * registro vigentes para el destino y la fecha del vuelo (la primera es la que
 * propone el sistema). Sin ninguna, se registra ahí mismo, sin salir de la guía.
 */
type FincaGuia = GuiaFinca['fincas'][number];
const daesDe = (f: FincaGuia | undefined) => (f ? (f.daes ?? (f.dae ? [f.dae] : [])) : []);
/** La DAE que había si sigue valiendo; si no, la que propone el registro. */
const daeElegida = (f: FincaGuia | undefined, actual?: string | null) => {
  const ds = daesDe(f);
  return ds.find((d) => d.dae === actual)?.dae ?? ds[0]?.dae ?? '';
};

// La finca carga solo lo físico: factura, valor y tallos normalmente no los sube (tallos y valor
// los calcula el sistema; la factura la pone la oficina en "Facturas, notas y vuelo").
interface Form {
  idFinca: number | '';
  idProducto: number | '';
  /** Marca de la carga; solo se elige si la guía tiene más de una. */
  idConsignatario?: number;
  /** Cajas por id de tipo de caja. */
  cajas: Record<number, string>;
  kg: string;
  dae: string;
}

const variasMarcas = (g: GuiaFinca) => (g.marcas?.length ?? 0) > 1;
const marcaPrincipal = (g: GuiaFinca) => (g.marcas?.find((m) => m.principal) ?? g.marcas?.[0])?.id;

const vacio = (g: GuiaFinca): Form => {
  const f = g.fincas.length === 1 ? g.fincas[0] : undefined;
  return {
    idFinca: f?.id ?? '',
    idProducto: f?.productos.length === 1 ? f.productos[0].id : '',
    idConsignatario: marcaPrincipal(g),
    cajas: {},
    kg: '',
    dae: daeElegida(f),
  };
};

const entero = (s: string | undefined) => (!s || s.trim() === '' ? 0 : Number(s));

/** Fulls y piezas de las cajas por tipo; el tipo, si todas son de uno solo. */
function totalesCajas(cajasPorTipo: Record<number, string>, tipos: TipoCaja[]) {
  const usados = tipos.filter((t) => entero(cajasPorTipo[t.id]) > 0);
  return {
    cajas: tipos.reduce((s, t) => s + entero(cajasPorTipo[t.id]), 0),
    fulls: Math.round(tipos.reduce((s, t) => s + entero(cajasPorTipo[t.id]) * t.factorFull, 0) * 1000) / 1000,
    idTipoCaja: usados.length === 1 ? usados[0].id : undefined,
  };
}

/**
 * Al corregir una línea (guarda fulls, cajas y el tipo si era uno solo) se
 * reparte en tipos: el suyo, uno que cuadre, o dos (p. ej. tabacos y cuartos);
 * si nada cuadra, el tipo más parecido.
 */
function repartir(fulls: number, cajas: number, idTipoCaja: number | null, tipos: TipoCaja[]): Record<number, string> {
  if (cajas <= 0 || tipos.length === 0) return {};
  if (idTipoCaja && tipos.some((t) => t.id === idTipoCaja)) return { [idTipoCaja]: String(cajas) };
  const cerca = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const uno = tipos.find((t) => cerca(cajas * t.factorFull, fulls));
  if (uno) return { [uno.id]: String(cajas) };
  for (let i = 0; i < tipos.length; i++) {
    for (let j = i + 1; j < tipos.length; j++) {
      const a = (fulls - cajas * tipos[j].factorFull) / (tipos[i].factorFull - tipos[j].factorFull);
      if (a > 0 && a < cajas && cerca(a, Math.round(a))) {
        return { [tipos[i].id]: String(Math.round(a)), [tipos[j].id]: String(cajas - Math.round(a)) };
      }
    }
  }
  const t = tipos.reduce((m, x) => (Math.abs(x.factorFull - fulls / cajas) < Math.abs(m.factorFull - fulls / cajas) ? x : m));
  return { [t.id]: String(cajas) };
}

const desdeLinea = (l: LineaFinca, tipos: TipoCaja[], g: GuiaFinca): Form => ({
  idFinca: l.idFinca,
  idProducto: l.idProducto ?? '',
  idConsignatario: l.idConsignatario ?? marcaPrincipal(g),
  cajas: repartir(l.fulls ?? 0, l.cantidadCajas, l.idTipoCaja, tipos),
  kg: kgPuestos(l, g),
  dae: daeElegida(
    g.fincas.find((f) => f.id === l.idFinca),
    l.dae,
  ),
});

/** Lo que cargó la finca en la guía; las de la oficina (o con nota de la oficina) se ven pero no se tocan. */
function Linea({
  l,
  varias,
  marca,
  enCorreccion,
  onCorregir,
  onBorrar,
}: {
  l: LineaFinca;
  varias: boolean;
  /** Marca de la línea, si la guía tiene más de una. */
  marca?: string;
  enCorreccion: boolean;
  onCorregir: () => void;
  onBorrar: () => void;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, ...(enCorreccion ? { borderColor: 'primary.main', borderWidth: 2 } : {}) }}>
      <Stack direction="row" spacing={1} alignItems="flex-start">
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body1" fontWeight={600}>
            {[varias ? l.finca : null, l.producto].filter(Boolean).join(' · ')}
          </Typography>
          <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            {fullsYCajas(l.fulls ?? 0, l.cantidadCajas)} · {nf.format(l.pesoKg ?? 0)} kg
          </Typography>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            DAE {l.dae ?? '—'} · guía hija {l.guiaHija}
            {marca && ` · marca ${marca}`}
          </Typography>
          {l.nota && (
            <Alert severity="warning" icon={false} sx={{ mt: 1, py: 0 }}>
              Nota de la oficina: <strong>{l.nota}</strong>
            </Alert>
          )}
          {!l.editable && (
            <Typography variant="caption" color="text.secondary">
              La cargó la oficina.
            </Typography>
          )}
          {enCorreccion && <Chip size="small" color="primary" label="Corrigiendo arriba" sx={{ mt: 1 }} />}
        </Box>
        {l.editable && (
          <Stack direction="row">
            <Tooltip title="Corregir">
              <IconButton onClick={onCorregir} aria-label="Corregir">
                <CorregirIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Borrar">
              <IconButton onClick={onBorrar} aria-label="Borrar" color="error">
                <BorrarIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}

/**
 * Cargar en una guía (lo de la web vieja): finca, producto (solo los de la
 * finca), fulls, cajas, kg (si no se ponen, cajas × kg por caja) y la DAE
 * (una de las vigentes del registro de la finca, como en EBF).
 */
export function GuiaFincaPage({ id }: { id: number }) {
  const toast = useToast();
  const { data: g, error, isLoading, mutate } = useGuiaFinca(id);
  const [form, setForm] = useState<Form | null>(null);
  const [editando, setEditando] = useState<number | null>(null);
  const [borrando, setBorrando] = useState<LineaFinca | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [intentado, setIntentado] = useState(false);
  /** Ya salió del campo de kg: se puede decir si no cuadran con las cajas (mientras escribe, no). */
  const [kgEscritos, setKgEscritos] = useState(false);
  const [registrandoDae, setRegistrandoDae] = useState(false);

  useEffect(() => {
    if (g && !form) setForm(vacio(g));
  }, [g, form]);

  const finca = useMemo(() => g?.fincas.find((f) => f.id === form?.idFinca), [g, form?.idFinca]);
  const formulario = useRef<HTMLFormElement>(null);

  if (error) {
    return (
      <Stack spacing={2}>
        <Alert severity="error">{getErrorMessage(error, 'No se pudo abrir la guía.')}</Alert>
        <Button component={Link} href="/portal" startIcon={<VolverIcon />}>
          Guías abiertas
        </Button>
      </Stack>
    );
  }
  if (isLoading || !g || !form) return <Skeleton variant="rounded" height={320} />;

  const cambiar = (c: Partial<Form>) => setForm((f) => (f ? { ...f, ...c } : f));
  const elegirFinca = (idFinca: number) => {
    const f = g.fincas.find((x) => x.id === idFinca);
    cambiar({
      idFinca,
      idProducto: f?.productos.length === 1 ? f.productos[0].id : '',
      dae: daeElegida(f),
    });
  };

  const tipos = tiposDe(g);
  const { cajas, fulls, idTipoCaja } = totalesCajas(form.cajas, tipos);
  const kgSugerido = cajas > 0 ? kgCalculados(g, fulls) : undefined;
  const kg = leerNumero(form.kg);
  const lim = g.limites;
  const kgFueraDeRango =
    lim && cajas > 0 && kg.valor !== undefined && (kg.valor < cajas * lim.kgPorCajaMin || kg.valor > cajas * lim.kgPorCajaMax)
      ? `No cuadra con ${plural(cajas, 'caja')}: van entre ${texto(cajas * lim.kgPorCajaMin)} y ${texto(cajas * lim.kgPorCajaMax)} kg.`
      : null;
  // Al corregir: los kg que puso la finca se conservan, pero si cambian las cajas hay que mirarlos.
  const previa = editando ? g.lineas.find((l) => l.id === editando) : undefined;
  const kgDeAntes =
    previa && form.kg !== '' && form.kg === kgPuestos(previa, g) && (previa.cantidadCajas !== cajas || previa.fulls !== fulls)
      ? `Antes ${form.kg} kg para ${plural(previa.cantidadCajas, 'caja')}${previa.cantidadCajas === cajas ? ` (${nf.format(previa.fulls ?? 0)} fulls)` : ''}.`
      : null;
  const opcionesDae = daesDe(finca);
  const daeActual = opcionesDae.find((d) => d.dae === form.dae);
  // Qué falta en cada campo (se muestra debajo del campo al intentar grabar).
  const faltan = {
    finca: form.idFinca === '' ? 'Elige la finca.' : null,
    producto: form.idProducto === '' ? (finca ? 'Elige el producto.' : 'Primero elige la finca.') : null,
    cajas:
      cajas === 0
        ? 'Escribe cuántas cajas de cada tipo.'
        : lim && cajas > lim.cajasMax
          ? `Son demasiadas cajas para una sola carga: el máximo es ${lim.cajasMax}. Revisa el número.`
          : null,
    kg: kg.error ?? kgFueraDeRango,
    dae: !finca
      ? 'Primero elige la finca.'
      : opcionesDae.length === 0
        ? 'No tienes una DAE que valga para este vuelo.'
        : form.dae
          ? null
          : 'Elige la DAE.',
  };
  const hayFaltantes = Object.values(faltan).some(Boolean);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntentado(true);
    if (hayFaltantes) return;
    // Al corregir se conserva la factura que ya tuviera la línea (p. ej. la que puso la oficina). Tallos y
    // valor también, salvo que cambien fulls o cajas: entonces el sistema los vuelve a calcular.
    const mismaCarga = previa && previa.fulls === fulls && previa.cantidadCajas === cajas;
    const carga: CargaFinca = {
      idFinca: form.idFinca as number,
      idProducto: form.idProducto as number,
      idConsignatario: variasMarcas(g) ? form.idConsignatario : undefined,
      fulls,
      cantidadCajas: cajas,
      idTipoCaja,
      pesoKg: kg.valor,
      dae: form.dae,
      factura: previa?.factura || undefined,
      valor: mismaCarga ? (previa.valor ?? undefined) : undefined,
      tallos: mismaCarga ? (previa.tallos ?? undefined) : undefined,
    };
    setTrabajando(true);
    try {
      const nueva = editando ? await portalService.corregir(id, editando, carga) : await portalService.cargar(id, carga);
      await mutate(nueva, { revalidate: false });
      toast.success(editando ? 'Carga corregida.' : 'Carga registrada.');
      setEditando(null);
      setIntentado(false);
      setForm({ ...vacio(nueva), idFinca: form.idFinca, idProducto: form.idProducto, idConsignatario: form.idConsignatario, dae: form.dae });
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo grabar.'));
      // La oficina cortó la guía mientras se cargaba: se muestra que ya no está abierta.
      if (isAxiosError(err) && err.response?.status === 404) mutate();
    } finally {
      setTrabajando(false);
    }
  };

  /** La DAE recién registrada queda elegida; lo demás de la carga sigue como estaba. */
  const daeRegistrada = async (dae: string) => {
    setRegistrandoDae(false);
    cambiar({ dae });
    await mutate();
  };

  const borrar = async () => {
    if (!borrando) return;
    setTrabajando(true);
    try {
      const nueva = await portalService.borrar(id, borrando.id);
      await mutate(nueva, { revalidate: false });
      toast.success('Carga borrada.');
      if (editando === borrando.id) {
        setEditando(null);
        setForm(vacio(nueva));
      }
      setBorrando(null);
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo borrar.'));
    } finally {
      setTrabajando(false);
    }
  };

  const tot = g.lineas.reduce((a, l) => ({ fulls: a.fulls + (l.fulls ?? 0), cajas: a.cajas + l.cantidadCajas }), { fulls: 0, cajas: 0 });
  const err = (k: keyof typeof faltan) => intentado && !!faltan[k];
  const errorKg = !!faltan.kg && (intentado || kgEscritos);
  const ayuda = (k: keyof typeof faltan, normal?: React.ReactNode) => (intentado && faltan[k] ? faltan[k] : normal);

  return (
    <>
      <Stack direction="row" alignItems="center" spacing={1}>
        <IconButton component={Link} href="/portal" aria-label="Volver a las guías abiertas">
          <VolverIcon />
        </IconButton>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" fontWeight={700} sx={{ lineHeight: 1.3, fontVariantNumeric: 'tabular-nums' }}>
            {g.guia ? `Guía ${awb(g.guia)}` : 'Guía sin número'}
          </Typography>
          <Typography variant="body1" fontWeight={600} sx={{ lineHeight: 1.3 }}>
            {g.marca}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {[
              diaVuelo(g.fechaVuelo),
              [g.destino?.codigo, g.destinoFinal?.codigo].filter(Boolean).join(' → '),
              g.paisDestino?.nombre,
              g.aerolinea,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Typography>
        </Box>
      </Stack>

      <Card variant="outlined" component="form" ref={formulario} onSubmit={guardar} noValidate sx={{ p: 2, scrollMarginTop: 80 }}>
        <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 2 }}>
          {editando ? 'Corregir la carga' : 'Agregar carga'}
        </Typography>
        <Grid container spacing={2}>
          {g.fincas.length > 1 && (
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                select
                fullWidth
                required
                label="Finca"
                value={form.idFinca}
                error={err('finca')}
                helperText={ayuda('finca')}
                onChange={(e) => elegirFinca(Number(e.target.value))}
              >
                {g.fincas.map((f) => (
                  <MenuItem key={f.id} value={f.id}>
                    {f.nombre}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
          )}
          <Grid size={{ xs: 12, sm: g.fincas.length > 1 ? 6 : 12 }}>
            <TextField
              select
              fullWidth
              required
              label="Producto"
              value={form.idProducto}
              error={err('producto') && !!finca}
              disabled={!finca}
              helperText={
                finca && finca.productos.length === 0
                  ? 'Tu finca no tiene productos: avisa a la oficina.'
                  : ayuda('producto', !finca ? 'Primero elige la finca.' : undefined)
              }
              onChange={(e) => cambiar({ idProducto: Number(e.target.value) })}
            >
              {(finca?.productos ?? []).map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.nombre}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Typography variant="body2" fontWeight={600} sx={{ mb: 1 }}>
              Cajas por tipo
            </Typography>
            <Grid container spacing={1.5}>
              {tipos.map((t) => (
                <Grid key={t.id} size={{ xs: 6, sm: 3 }}>
                  <TextField
                    fullWidth
                    label={etiquetaTipo(t)}
                    value={form.cajas[t.id] ?? ''}
                    error={err('cajas')}
                    placeholder="0"
                    onChange={(e) => cambiar({ cajas: { ...form.cajas, [t.id]: e.target.value.replace(/\D/g, '') } })}
                    slotProps={{ htmlInput: { inputMode: 'numeric' }, inputLabel: { shrink: true } }}
                  />
                </Grid>
              ))}
            </Grid>
            {/* Como EBF: las cajas equivalentes (fulls) y las piezas salen solas. */}
            <Typography
              variant="body2"
              color={err('cajas') ? 'error' : 'text.secondary'}
              sx={{ mt: 1, fontVariantNumeric: 'tabular-nums' }}
            >
              {err('cajas') ? faltan.cajas : `= ${nf.format(fulls)} ${fulls === 1 ? 'full' : 'fulls'} · ${cajas} ${cajas === 1 ? 'pieza' : 'piezas'}`}
            </Typography>
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              label="Kg"
              value={form.kg}
              // Sin punto de miles, como hay que escribirlo.
              placeholder={texto(kgSugerido)}
              error={errorKg}
              helperText={
                errorKg
                  ? faltan.kg
                  : kgDeAntes
                    ? `${kgDeAntes} Cámbialos si hace falta${kgSugerido !== undefined ? `; vacío se ponen ${texto(kgSugerido)} kg` : ''}.`
                    : form.kg.trim() === '' && kgSugerido !== undefined
                      ? `Si lo dejas vacío se ponen ${texto(kgSugerido)} kg (${texto(kgCalculados(g, 1))} por full).`
                      : `Si lo dejas vacío: ${texto(kgCalculados(g, 1))} kg por full.`
              }
              onChange={(e) => {
                setKgEscritos(false);
                cambiar({ kg: e.target.value });
              }}
              onBlur={() => setKgEscritos(true)}
              slotProps={{
                htmlInput: { inputMode: 'decimal' },
                inputLabel: { shrink: true },
                formHelperText: kgDeAntes && !errorKg ? { sx: { color: 'warning.dark', fontWeight: 600 } } : undefined,
              }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 8 }}>
            {finca && opcionesDae.length === 0 ? (
              // Sin DAE registrada para este vuelo no se puede cargar (como en EBF).
              <Alert severity={intentado ? 'error' : 'warning'}>
                {g.paisDestino ? (
                  <>
                    No tienes una DAE para <strong>{g.paisDestino.nombre}</strong> que valga el{' '}
                    <strong>{formatDate(g.fechaVuelo)}</strong>, el día del vuelo.
                    <Box sx={{ mt: 1 }}>
                      <Button variant="outlined" color="inherit" size="small" onClick={() => setRegistrandoDae(true)}>
                        Registrar la DAE
                      </Button>
                    </Box>
                  </>
                ) : (
                  'El destino de esta guía no tiene país todavía: avisa a la oficina.'
                )}
              </Alert>
            ) : (
              <TextField
                select
                fullWidth
                required
                label="DAE"
                value={form.dae}
                disabled={!finca}
                error={err('dae') && !!finca}
                onChange={(e) => cambiar({ dae: e.target.value })}
                helperText={ayuda(
                  'dae',
                  !finca
                    ? 'Primero elige la finca.'
                    : daeActual
                      ? `De tu registro de DAE, vigente hasta ${formatDate(daeActual.hasta)}.`
                      : undefined,
                )}
                // La vigencia ya va debajo: en el campo, solo el número.
                slotProps={{ select: { renderValue: (v) => String(v), sx: { fontVariantNumeric: 'tabular-nums' } } }}
              >
                {opcionesDae.map((d) => (
                  <MenuItem key={d.dae} value={d.dae} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {d.dae}
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                      hasta {formatDate(d.hasta)}
                    </Typography>
                  </MenuItem>
                ))}
              </TextField>
            )}
          </Grid>
          {variasMarcas(g) && (
            <Grid size={{ xs: 12 }}>
              <TextField
                select
                fullWidth
                required
                label="Marca"
                value={form.idConsignatario ?? ''}
                helperText="Esta guía lleva más de una marca: elige para cuál es esta carga."
                onChange={(e) => cambiar({ idConsignatario: Number(e.target.value) })}
              >
                {g.marcas!.map((m) => (
                  <MenuItem key={m.id} value={m.id}>
                    {m.nombre}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
          )}
        </Grid>
        {intentado && hayFaltantes && (
          <Alert severity="error" sx={{ mt: 2 }}>
            Revisa lo marcado en rojo.
          </Alert>
        )}
        <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1} justifyContent="flex-end" sx={{ mt: 2 }}>
          {editando && (
            <Button
              size="large"
              sx={{ color: 'text.secondary' }}
              onClick={() => {
                setEditando(null);
                setForm(vacio(g));
                setIntentado(false);
              }}
            >
              Cancelar
            </Button>
          )}
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={trabajando}
            startIcon={trabajando ? <CircularProgress size={18} color="inherit" /> : undefined}
            sx={{ width: { xs: '100%', sm: 'auto' } }}
          >
            {editando ? 'Guardar cambios' : 'Agregar a la guía'}
          </Button>
        </Stack>
      </Card>

      <Box>
        <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1 }}>
          Lo que ya cargaste{g.lineas.length ? ` · ${fullsYCajas(tot.fulls, tot.cajas)}` : ''}
        </Typography>
        {g.lineas.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Todavía no cargaste nada en esta guía.
          </Typography>
        ) : (
          <Stack spacing={1}>
            {g.lineas.map((l) => (
              <Linea
                key={l.id}
                l={l}
                varias={g.fincas.length > 1}
                marca={variasMarcas(g) ? g.marcas!.find((m) => m.id === l.idConsignatario)?.nombre : undefined}
                enCorreccion={editando === l.id}
                onCorregir={() => {
                  setEditando(l.id);
                  setForm(desdeLinea(l, tipos, g));
                  setIntentado(false);
                  formulario.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                onBorrar={() => setBorrando(l)}
              />
            ))}
          </Stack>
        )}
      </Box>

      {/* Fuera del formulario de la carga: si no, registrar la DAE también la enviaría. */}
      {registrandoDae && finca && g.paisDestino && (
        <RegistrarDaeDialog
          guia={{ idFinca: finca.id, finca: finca.nombre, pais: g.paisDestino, fechaVuelo: g.fechaVuelo }}
          onRegistrada={daeRegistrada}
          onCerrar={() => setRegistrandoDae(false)}
        />
      )}

      <Dialog open={borrando !== null} onClose={() => setBorrando(null)} maxWidth="xs" fullWidth>
        <DialogTitle>¿Borrar esta carga?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {borrando
              ? [g.fincas.length > 1 ? borrando.finca : null, borrando.producto, fullsYCajas(borrando.fulls ?? 0, borrando.cantidadCajas)]
                  .filter(Boolean)
                  .join(' · ')
              : ''}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBorrando(null)}>Cancelar</Button>
          <Button color="error" variant="contained" disabled={trabajando} onClick={borrar}>
            Borrar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
