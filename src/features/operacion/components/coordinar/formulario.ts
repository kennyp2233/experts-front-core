import { daysFromToday, leerNumero, toIsoDate } from '@/shared/utils';
import {
  CODIGOS_AGENCIA,
  CONCEPTOS_AEROLINEA,
  TIPOS_TRAMO,
  type CoordinacionArmada,
  type CoordinacionDetalle,
  type GuardarCoordinacionDto,
  type LineaCoordinacionDto,
  type ParametrosCoordinacion,
  type SugerenciaConsignatario,
  type TipoTramo,
  type ValoresLiquidacion,
} from '../../types/coordinacion';

/**
 * Modelo del formulario de coordinar. Los números se guardan como texto (lo
 * que el usuario escribe, admite coma decimal) y se convierten al armar el DTO.
 * Los campos `auto*` indican que el valor es un default calculado y se sigue
 * recalculando hasta que el usuario lo edita (como la grilla del sistema viejo).
 */
export interface LineaForm {
  key: string;
  /** Línea que ya existía (al modificar): conserva quién y cuándo la registró. */
  idLinea?: number;
  /** Quién la registró: la finca por la web ("E") o la oficina. Solo para mostrar. */
  registro?: { usuario: string | null; fecha: string | null; origen: string | null };
  idFinca: number | null;
  idProducto: number | null;
  /** Marca propia de la línea; null = la del consignatario de la guía (y la sigue si cambia). */
  idConsignatario: number | null;
  idTipoCaja: number | null;
  cajas: string;
  fulls: string;
  pesoKg: string;
  tallos: string;
  valor: string;
  dae: string;
  largo: string;
  ancho: string;
  alto: string;
  nota: string;
  factura: string;
  /** En cursiva = lo propuso el sistema; se recalcula hasta que el usuario lo escribe. `dae`: del registro de DAEs. */
  auto: { fulls: boolean; cajas: boolean; pesoKg: boolean; tallos: boolean; valor: boolean; medidas: boolean; dae: boolean };
  /** Cajas, fulls y kilos como estaban grabados, para saber si se cambiaron (ver `descuadre`). */
  grabada?: { cajas: string; fulls: string; pesoKg?: string };
}

export interface CabeceraForm {
  idGuiaMadre: number | null;
  idAerolinea: number | null;
  idConsignatario: number | null;
  idAgenciaIata: number | null;
  idDestinoAwb: number | null;
  idDestinoFinalDocs: number | null;
  idTipoEmbarque: number | null;
  pago: 'PREPAID' | 'COLLECT';
  fechaVuelo: string;
  referencia: string;
  nota: string;
  /** Vuelo y manifiesto: los da la aerolínea; pueden llegar después de coordinar. */
  vuelo: string;
  /** "YYYY-MM-DDTHH:mm" en hora local (input datetime-local). */
  salida: string;
  llegada: string;
  numeroManifiesto: string;
  secuencial: string;
  /** Aerolínea del manifiesto escrita a mano; vacía = la que sale de la ruta. */
  tipoManifiesto: string;
  /**
   * Ruta (código IATA por tramo: aeropuerto en ORIGEN/DESTINO, aerolínea en VIA). Toda vacía = la de la
   * aerolínea. Se cambia en el 5 % de las guías: Emirates vía CUR, MSC volado por Atlas (5Y)…
   */
  ruta: Record<TipoTramo, string>;
}

/** Los campos de vuelo y manifiesto: al coordinar y al corregirlos sin reabrir la guía. */
export type VueloForm = Pick<CabeceraForm, 'vuelo' | 'salida' | 'llegada' | 'numeroManifiesto' | 'secuencial' | 'tipoManifiesto'>;

export type LiquidacionForm = Partial<Record<keyof ValoresLiquidacion, string>>;

/** Lo que sale de la ficha de la aerolínea (el peso cobrable no: lo da la aerolínea al pesar). */
export const CAMPOS_AEROLINEA = ['tarifa', ...CONCEPTOS_AEROLINEA, 'iva', 'cargoPca'] as const;
export type CampoAerolinea = (typeof CAMPOS_AEROLINEA)[number];
const esCampoAerolinea = (k: string): k is CampoAerolinea => (CAMPOS_AEROLINEA as readonly string[]).includes(k);

/** Campos de la cabecera que se proponen al elegir la marca (y la guía, al elegir la aerolínea). */
type CampoPropuesto = 'idAerolinea' | 'idGuiaMadre' | 'idDestinoAwb' | 'idDestinoFinalDocs' | 'idAgenciaIata' | 'idTipoEmbarque' | 'pago';

export interface FormCoordinar {
  cabecera: CabeceraForm;
  lineas: LineaForm[];
  /** Lo que cobra la aerolínea (va en la guía madre). */
  liquidacion: LiquidacionForm;
  /** true: al cliente se le cobra distinto que la guía madre (96 % de las guías del sistema viejo). */
  conCliente: boolean;
  /** Solo lo que cambia para el cliente; lo vacío es igual a la guía madre. */
  cliente: LiquidacionForm;
  /** Tarifa y cargos de aerolínea que puso una persona; los demás siguen a la aerolínea y al peso. */
  liqEditados: Partial<Record<CampoAerolinea, true>>;
  /** Al modificar: los de `liqEditados` que ya venían grabados y no se tocaron. Son de esa aerolínea: si cambia, no pasan a la otra. */
  liqCargados?: Partial<Record<CampoAerolinea, true>>;
  /** true mientras el handling al cliente sea el de la ficha del cliente. */
  handlingAuto: boolean;
  /** true mientras el cobro al cliente sea el propuesto (última guía de la marca). */
  clienteAuto: boolean;
  /** Datos de la cabecera que puso el sistema y nadie editó: se vuelven a proponer si se corrige la marca. */
  propuestos: Partial<Record<CampoPropuesto, true>>;
  /** Al modificar: la versión cargada, para no pisar lo que cargó una finca mientras tanto. */
  version?: string;
}

/** Campos de la liquidación que no van en el cobro al cliente (Access los guarda solo en el normal). */
export const SOLO_GUIA_MADRE = ['aux3Handling', 'auxOtros', 'tarifaAcordada'] as const;

let secuencia = 0;
const nuevaKey = () => `l${Date.now().toString(36)}${(secuencia++).toString(36)}`;

/** "1,5" → 1.5; vacío, inválido o dudoso ("1.500") → undefined (el error lo da `leerNumero`). */
export const numero = (t: string | undefined | null): number | undefined => leerNumero(t).valor;

/** Número → texto para el input, con coma decimal como el resto de la pantalla ("1,5"; sin ceros de más). */
export const texto = (n: number | null | undefined, decimales = 2): string =>
  n === null || n === undefined ? '' : String(Math.round(n * 10 ** decimales) / 10 ** decimales).replace('.', ',');

/** Formato de la DAE: 055-AAAA-40-XXXXXXXX. */
export const PATRON_DAE = /^\d{3}-\d{4}-\d{2}-\d{8}$/;

/**
 * Pone los guiones de la DAE mientras se escribe ("055202640" → "055-2026-40-").
 * Al borrar (texto más corto que antes) no agrega el guion final, para poder borrarlo.
 */
export function formatearDae(nuevo: string, anterior = ''): string {
  let d = nuevo.replace(/\D/g, '');
  // Una DAE completa pegada o escrita detrás de lo que ya había (el comienzo que trae la fila): vale la nueva.
  const agregado = anterior && nuevo.startsWith(anterior) ? nuevo.slice(anterior.length).replace(/\D/g, '') : '';
  if (agregado.length === 17) d = agregado;
  // Tecleada, se reconoce por su comienzo, aunque sea de otro año: 055-AAAA-40 detrás de una ya completa.
  else if (d.length === 18 && d.slice(9, 12) === d.slice(0, 3) && /^20\d\d$/.test(d.slice(12, 16)) && d.slice(16) === d.slice(7, 9)) d = d.slice(9);
  d = d.slice(0, 17);
  const partes = [d.slice(0, 3), d.slice(3, 7), d.slice(7, 9), d.slice(9)].filter(Boolean);
  const bloqueCompleto = [3, 7, 9].includes(d.length) && nuevo.length > anterior.length;
  return partes.join('-') + (bloqueCompleto ? '-' : '');
}

/** "055-2026-40-12345678" → "055-2026-40-" (para la fila siguiente). */
export const prefijoDae = (dae: string) => /^(\d{3}-\d{4}-\d{2}-)/.exec(dae.trim())?.[1] ?? '';

/** Solo el comienzo que se copia de la fila anterior: falta escribir el número. */
export const soloPrefijoDae = (dae: string) => dae !== '' && dae === prefijoDae(dae);

export const lineaVacia = (base?: Partial<LineaForm>): LineaForm => ({
  key: nuevaKey(),
  idFinca: null,
  idProducto: null,
  idConsignatario: null,
  idTipoCaja: null,
  cajas: '',
  fulls: '',
  pesoKg: '',
  tallos: '',
  valor: '',
  dae: '',
  largo: '',
  ancho: '',
  alto: '',
  nota: '',
  factura: '',
  auto: { fulls: true, cajas: true, pesoKg: true, tallos: true, valor: true, medidas: true, dae: true },
  ...base,
});

// Hora local: con toISOString (UTC), después de las 19:00 en Ecuador proponía el día siguiente.
const hoy = () => toIsoDate(new Date());

export const formVacio = (): FormCoordinar => ({
  cabecera: {
    idGuiaMadre: null,
    idAerolinea: null,
    idConsignatario: null,
    idAgenciaIata: null,
    idDestinoAwb: null,
    idDestinoFinalDocs: null,
    idTipoEmbarque: null,
    pago: 'PREPAID',
    fechaVuelo: hoy(),
    referencia: '',
    nota: '',
    vuelo: '',
    salida: '',
    llegada: '',
    numeroManifiesto: '',
    secuencial: '',
    tipoManifiesto: '',
    ruta: rutaVacia(),
  },
  lineas: [lineaVacia()],
  liquidacion: {},
  conCliente: true,
  cliente: {},
  liqEditados: {},
  handlingAuto: true,
  clienteAuto: true,
  // El pago arranca con un valor que nadie eligió.
  propuestos: { pago: true },
});

/**
 * Defaults de la línea (frmPIN_CoorDetail + _PIN_MParams). Fulls y cajas se
 * calculan en los dos sentidos (en el sistema viejo se piensa en fulls: "dejar
 * 0.5"): fulls = cajas × factor de la caja (sin tipo de caja, 1 / cajas por
 * full); kg = fulls × cajas por full × kg por caja; tallos = fulls × tallos por
 * full; valor = cajas × valor por caja. Solo toca los campos `auto`.
 */
export function recalcularLinea(l: LineaForm, p: ParametrosCoordinacion | undefined): LineaForm {
  if (!p) return l;
  const out = { ...l };
  const factor = p.tiposCaja.find((t) => t.id === l.idTipoCaja)?.factorFull ?? 1 / p.lineas.cajasPorFull;
  if (out.auto.fulls && !out.auto.cajas) {
    const cajas = numero(out.cajas);
    out.fulls = cajas !== undefined ? texto(cajas * factor, 4) : '';
  } else if (out.auto.cajas && !out.auto.fulls) {
    const f = numero(out.fulls);
    out.cajas = f !== undefined ? texto(Math.round(f / factor), 0) : '';
  }
  const cajas = numero(out.cajas);
  const fulls = numero(out.fulls);
  if (out.auto.pesoKg) out.pesoKg = fulls !== undefined ? texto(fulls * p.lineas.cajasPorFull * p.lineas.kgPorCaja) : '';
  if (out.auto.tallos) out.tallos = fulls !== undefined ? texto(fulls * p.lineas.tallosPorFull, 0) : '';
  if (out.auto.valor) out.valor = cajas !== undefined ? texto(cajas * p.lineas.valorPorCaja) : '';
  return out;
}

/** Los valores de una línea grabada que coinciden con el cálculo siguen siendo automáticos; los otros se respetan. */
function autoAlCargar(l: LineaForm, p: ParametrosCoordinacion | undefined): LineaForm['auto'] {
  if (!p || !l.cajas) return l.auto;
  const c = recalcularLinea({ ...l, auto: { ...l.auto, cajas: false, fulls: true } }, p);
  const acopladas = c.fulls === l.fulls;
  const d = recalcularLinea({ ...l, auto: { ...l.auto, cajas: false, fulls: false, pesoKg: true, tallos: true, valor: true } }, p);
  return {
    ...l.auto,
    // Los dos a la vez: ninguno se recalcula hasta que se cambia uno, y entonces el otro lo sigue.
    cajas: acopladas,
    fulls: acopladas,
    pesoKg: d.pesoKg === l.pesoKg,
    tallos: d.tallos === l.tallos,
    valor: d.valor === l.valor,
  };
}

/**
 * Una línea grabada que se tocó en esta sesión y cuyos fulls o kilos no son los
 * que salen de las cajas (hay pesos reales distintos: solo se avisa, y tal como
 * se cargó no lleva aviso). `cambiada`: se tocaron las cajas o los fulls, así que
 * conviene revisar el resto.
 */
export function descuadre(l: LineaForm, p: ParametrosCoordinacion | undefined): { mensaje: string; cambiada: boolean } | null {
  const cajas = numero(l.cajas);
  const fulls = numero(l.fulls);
  const kg = numero(l.pesoKg);
  if (!p || !l.grabada || !cajas) return null;
  const cambiada = l.cajas !== l.grabada.cajas || l.fulls !== l.grabada.fulls;
  if (!cambiada && (l.grabada.pesoKg === undefined || l.pesoKg === l.grabada.pesoKg)) return null;
  const calculada = recalcularLinea({ ...l, auto: { ...l.auto, cajas: false, fulls: true, pesoKg: true } }, p);
  const conSusFulls = recalcularLinea({ ...l, auto: { ...l.auto, cajas: false, fulls: false, pesoKg: true } }, p);
  const difiere = (a: number | undefined, b: string) => a !== undefined && Math.abs(a - (numero(b) ?? 0)) > 0.05;
  const malFulls = fulls !== undefined && Math.abs(fulls - (numero(calculada.fulls) ?? 0)) > 0.001;
  if (!malFulls && !difiere(kg, conSusFulls.pesoKg)) return null;
  const partes = [
    malFulls ? `${calculada.fulls} fulls` : null,
    difiere(kg, calculada.pesoKg) ? `${calculada.pesoKg} kg` : null,
  ].filter(Boolean);
  if (!partes.length) return null;
  return {
    mensaje: `Para ${l.cajas} ${cajas === 1 ? 'caja' : 'cajas'} lo calculado es ${partes.join(' y ')}`,
    cambiada,
  };
}

/** Línea con lo mínimo para mandarla al servidor. */
export const lineaCompleta = (l: LineaForm) =>
  l.idFinca !== null && l.idProducto !== null && numero(l.cajas) !== undefined && numero(l.pesoKg) !== undefined;

/** Las líneas que van al servidor, en el orden del pedido (los avisos vienen con esa posición). */
export const lineasDelPedido = (f: FormCoordinar) => f.lineas.filter(lineaCompleta);

/** Fila que solo tiene lo copiado de la anterior (producto, tipo de caja, comienzo de la DAE): no cuenta. */
const filaSinTocar = (l: LineaForm) =>
  l.idFinca === null && !l.cajas.trim() && !l.fulls.trim() && !l.pesoKg.trim() && !l.nota.trim() && !l.factura.trim();

/** Hay más de una marca entre la de la guía y las de sus líneas. */
export const tieneVariasMarcas = (f: FormCoordinar) =>
  f.lineas.some((l) => l.idConsignatario !== null && l.idConsignatario !== f.cabecera.idConsignatario);

export function aDto(f: FormCoordinar): GuardarCoordinacionDto | null {
  const c = f.cabecera;
  if (!c.idGuiaMadre || !c.idConsignatario || !c.idAgenciaIata || !c.idDestinoAwb || !c.fechaVuelo) return null;
  const lineas: LineaCoordinacionDto[] = lineasDelPedido(f).map((l) => ({
    idLinea: l.idLinea,
    idFinca: l.idFinca!,
    idProducto: l.idProducto!,
    idConsignatario: l.idConsignatario ?? c.idConsignatario!,
    cantidadCajas: numero(l.cajas)!,
    idTipoCaja: l.idTipoCaja ?? undefined,
    fulls: numero(l.fulls),
    pesoKg: numero(l.pesoKg)!,
    tallos: numero(l.tallos),
    valor: numero(l.valor),
    // El servidor exige la DAE; se manda vacía para que la vista previa avise.
    // El comienzo que se copia de la fila anterior, sin el número, también es vacía.
    dae: (l.dae.trim() === prefijoDae(l.dae) ? '' : l.dae.trim()) || '-',
    largo: numero(l.largo),
    ancho: numero(l.ancho),
    alto: numero(l.alto),
    nota: l.nota.trim() || undefined,
    factura: l.factura.trim() || undefined,
  }));
  // Sin líneas también se graba: como en el viejo, la cabecera primero y las fincas cargan su detalle.
  const liquidacion = valoresDe(f.liquidacion);
  return {
    version: f.version,
    idGuiaMadre: c.idGuiaMadre,
    idConsignatario: c.idConsignatario,
    idAgenciaIata: c.idAgenciaIata,
    idDestinoAwb: c.idDestinoAwb,
    idDestinoFinalDocs: c.idDestinoFinalDocs ?? undefined,
    idTipoEmbarque: c.idTipoEmbarque ?? undefined,
    pago: c.pago,
    fechaVuelo: c.fechaVuelo,
    referencia: c.referencia.trim() || undefined,
    nota: c.nota.trim() || undefined,
    vuelo: vueloDto(c),
    rutas: rutasDto(c),
    lineas,
    liquidacion,
    cobroCliente: f.conCliente ? cobroCliente(f) : undefined,
  };
}

/** "2026-10-20T10:11" (hora local) ↔ ISO. */
const aIso = (local: string) => (local ? new Date(local).toISOString() : undefined);
export const aLocal = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const rutaVacia = (): Record<TipoTramo, string> =>
  Object.fromEntries(TIPOS_TRAMO.map((t) => [t, ''])) as Record<TipoTramo, string>;

/** Sin tramos cargados se manda nada (el servidor usa la ruta de la aerolínea). */
function rutasDto(c: CabeceraForm): GuardarCoordinacionDto['rutas'] {
  const tramos = TIPOS_TRAMO.map((t) => ({ tipoRuta: t, codigo: c.ruta[t].trim().toUpperCase() })).filter((t) => t.codigo);
  if (!tramos.some((t) => t.tipoRuta !== 'ORIGEN')) return undefined;
  if (!tramos.some((t) => t.tipoRuta === 'ORIGEN')) tramos.unshift({ tipoRuta: 'ORIGEN', codigo: 'UIO' });
  return tramos;
}

/** Aerolínea del manifiesto según la ruta: la del primer tramo volado (la misma regla del servidor). */
export function tipoSegunRuta(ruta: Partial<Record<TipoTramo, string>>, porDefecto: Partial<Record<TipoTramo, string>>): string {
  const propia = TIPOS_TRAMO.some((t) => t !== 'ORIGEN' && ruta[t]?.trim());
  const r = propia ? ruta : porDefecto;
  return (r.VIA1?.trim() || r.VIA2?.trim() || r.VIA3?.trim() || '').toUpperCase();
}

export function vueloDto(c: VueloForm): GuardarCoordinacionDto['vuelo'] {
  const v = {
    vuelo: c.vuelo.trim().toUpperCase() || undefined,
    salida: aIso(c.salida),
    llegada: aIso(c.llegada),
    numeroManifiesto: c.numeroManifiesto.replace(/\D/g, '') || undefined,
    secuencial: c.secuencial.replace(/\D/g, '') || undefined,
    tipo: c.tipoManifiesto.trim().toUpperCase() || undefined,
  };
  return Object.values(v).some(Boolean) ? v : undefined;
}

function valoresDe(form: LiquidacionForm): ValoresLiquidacion {
  const out: ValoresLiquidacion = {};
  for (const [k, v] of Object.entries(form)) {
    const n = numero(v);
    if (n !== undefined) out[k as keyof ValoresLiquidacion] = n;
  }
  return out;
}

/** Cobro al cliente efectivo: la guía madre con lo que cambia para el cliente encima. */
export function cobroCliente(f: FormCoordinar): ValoresLiquidacion {
  const base = valoresDe(f.liquidacion);
  for (const k of SOLO_GUIA_MADRE) delete base[k];
  const cambios = valoresDe(f.cliente);
  return { ...base, ...cambios };
}

/**
 * Tarifa y cargos según la ficha de la aerolínea, con la misma regla del servidor
 * (`defaultsAerolinea`): fijos por guía o por kg, sobre el peso cobrable o el bruto.
 */
function cargosSegunAerolinea(
  aerolinea: ParametrosCoordinacion['aerolinea'],
  pesoBruto: number,
  v: ValoresLiquidacion,
): Partial<Record<CampoAerolinea, number>> {
  if (!aerolinea) return {};
  const r2 = (n: number) => Math.round(n * 100 + 1e-6) / 100;
  const out: Partial<Record<CampoAerolinea, number>> = {};
  if (aerolinea.tarifa !== null) out.tarifa = aerolinea.tarifa;
  for (const c of aerolinea.conceptos) {
    const base = c.sobrePesoCobrable ? (v.pesoCobrable ?? pesoBruto) : pesoBruto;
    out[c.campo] = r2(c.porPeso ? c.valor * base : c.valor);
  }
  if (aerolinea.pca && v.pesoCobrable !== undefined && v.tarifa !== undefined) {
    const cargos = CONCEPTOS_AEROLINEA.reduce((a, k) => a + (v[k] ?? 0), 0);
    out.cargoPca = r2((r2(v.pesoCobrable * v.tarifa) + r2(cargos)) * aerolinea.pca);
  }
  return out;
}

/** Al modificar: los cargos grabados que no son los que da la aerolínea para ese peso los puso una persona. */
function editadosAlCargar(
  liq: LiquidacionForm,
  p: ParametrosCoordinacion | undefined,
  idAerolinea: number | null,
  pesoBruto: number,
): FormCoordinar['liqEditados'] {
  const conocida = !!p && (p.aerolinea?.id ?? null) === idAerolinea;
  const regla = conocida ? cargosSegunAerolinea(p.aerolinea, pesoBruto, valoresDe(liq)) : {};
  const igual = (k: CampoAerolinea) => {
    const a = numero(liq[k]);
    const b = numero(texto(regla[k], 4));
    // Un cargo vacío o en 0 es lo mismo; una tarifa vacía no (sin tarifa no hay total).
    return k === 'tarifa' ? a === b : (a ?? 0) === (b ?? 0);
  };
  return Object.fromEntries(CAMPOS_AEROLINEA.filter((k) => !conocida || !igual(k)).map((k) => [k, true]));
}

/**
 * Pone lo que propone el servidor en lo que nadie editó: tarifa y cargos de la
 * aerolínea (los que ella no tiene se vacían), el handling de la ficha del
 * cliente y el cobro al cliente de la última guía de la marca.
 */
export function conSugerencias(f: FormCoordinar, a: Pick<CoordinacionArmada, 'sugerida' | 'sugeridaCliente'>): FormCoordinar {
  const liquidacion = { ...f.liquidacion };
  let cambio = false;
  for (const k of [...CAMPOS_AEROLINEA, 'aux3Handling'] as const) {
    if (k === 'aux3Handling' ? !f.handlingAuto : f.liqEditados[k]) continue;
    const t = texto(a.sugerida[k], 4);
    if ((liquidacion[k] ?? '') === t) continue;
    if (t) liquidacion[k] = t;
    else delete liquidacion[k];
    cambio = true;
  }
  let cliente = f.cliente;
  if (f.clienteAuto) {
    const propuesto: LiquidacionForm = {};
    for (const [k, v] of Object.entries(a.sugeridaCliente?.valores ?? {})) {
      if (typeof v === 'number') propuesto[k as keyof ValoresLiquidacion] = texto(v, 4);
    }
    if (JSON.stringify(propuesto) !== JSON.stringify(cliente)) {
      cliente = propuesto;
      cambio = true;
    }
  }
  return cambio ? { ...f, liquidacion, cliente } : f;
}

/** Al escribir un valor de la guía madre, solo ese deja de ser automático. */
export const liquidacionEditada = (f: FormCoordinar, campo: keyof ValoresLiquidacion, valor: string): FormCoordinar => ({
  ...f,
  liquidacion: { ...f.liquidacion, [campo]: valor },
  liqEditados: esCampoAerolinea(campo) ? { ...f.liqEditados, [campo]: true } : f.liqEditados,
  liqCargados: esCampoAerolinea(campo) ? sinCampos(f.liqCargados, [campo]) : f.liqCargados,
  handlingAuto: campo === 'aux3Handling' ? false : f.handlingAuto,
});

const sinCampos = (x: FormCoordinar['liqCargados'], campos: readonly CampoAerolinea[]) => {
  const out = { ...x };
  for (const k of campos) delete out[k];
  return out;
};

/** Vuelven a salir de la aerolínea: todos (F3) o solo los que se piden. Los pone después `conSugerencias`. */
export const sinEditar = (f: FormCoordinar, campos: readonly CampoAerolinea[] = CAMPOS_AEROLINEA): FormCoordinar => ({
  ...f,
  liqEditados: sinCampos(f.liqEditados, campos),
  liqCargados: sinCampos(f.liqCargados, campos),
});

/** Sin la tarifa ni los cargos que nadie escribió: son de otra aerolínea, hasta que llegue el cálculo de esta. */
export const sinCargosPropuestos = (f: FormCoordinar): FormCoordinar => ({
  ...f,
  liquidacion: Object.fromEntries(Object.entries(f.liquidacion).filter(([k]) => !esCampoAerolinea(k) || f.liqEditados[k])),
});

type RutaYVuelo = Pick<CabeceraForm, 'ruta'> & VueloForm;

const RUTA_Y_VUELO_VACIOS: RutaYVuelo = { ruta: rutaVacia(), vuelo: '', salida: '', llegada: '', numeroManifiesto: '', secuencial: '', tipoManifiesto: '' };

/** Los que siguen como en `antes` toman lo de `ahora`; lo que escribió una persona se queda. */
function rutaYVuelo(c: RutaYVuelo, antes: RutaYVuelo, ahora: RutaYVuelo): RutaYVuelo {
  const de = <K extends keyof VueloForm>(k: K) => (c[k] === antes[k] ? ahora[k] : c[k]);
  return {
    ruta: TIPOS_TRAMO.every((t) => c.ruta[t] === antes.ruta[t]) ? { ...ahora.ruta } : c.ruta,
    vuelo: de('vuelo'),
    salida: de('salida'),
    llegada: de('llegada'),
    numeroManifiesto: de('numeroManifiesto'),
    secuencial: de('secuencial'),
    tipoManifiesto: de('tipoManifiesto'),
  };
}

/**
 * Cambió la aerolínea: la tarifa y los cargos grabados eran de la anterior y salen
 * de la nueva (vacíos hasta elegir la guía); lo escrito en esta sesión se queda. Al
 * volver a la que estaba grabada, vuelven los grabados y su guía, que no sale entre las libres.
 * La ruta, el vuelo y el manifiesto grabados siguen la misma regla (si no, la
 * guía madre saldría con el transportista anterior).
 */
function conOtraAerolinea(f: FormCoordinar, inicial: FormCoordinar | null): FormCoordinar {
  const cargados = CAMPOS_AEROLINEA.filter((k) => f.liqCargados?.[k]);
  if (!inicial || inicial.cabecera.idAerolinea !== f.cabecera.idAerolinea) {
    const cabecera = inicial ? { ...f.cabecera, ...rutaYVuelo(f.cabecera, inicial.cabecera, RUTA_Y_VUELO_VACIOS) } : f.cabecera;
    return sinCargosPropuestos({ ...f, cabecera, liqEditados: sinCampos(f.liqEditados, cargados) });
  }
  const deLaFicha = CAMPOS_AEROLINEA.filter((k) => !f.liqEditados[k]);
  return {
    ...f,
    cabecera: {
      ...f.cabecera,
      ...rutaYVuelo(f.cabecera, RUTA_Y_VUELO_VACIOS, inicial.cabecera),
      idGuiaMadre: f.cabecera.idGuiaMadre ?? inicial.cabecera.idGuiaMadre,
    },
    liquidacion: { ...f.liquidacion, ...Object.fromEntries([...deLaFicha, ...cargados].map((k) => [k, inicial.liquidacion[k]])) },
    liqEditados: { ...f.liqEditados, ...Object.fromEntries(cargados.map((k) => [k, true])) },
  };
}

/** Tarifa y cargos escritos a mano en esta sesión: se quedan aunque cambie la aerolínea. */
export const escritosAMano = (f: FormCoordinar): string[] =>
  CAMPOS_AEROLINEA.filter((k) => f.liqEditados[k] && !f.liqCargados?.[k]).map((k) => NOMBRE_LIQUIDACION[k] ?? 'PCA');

const pesoBrutoDe = (f: FormCoordinar) => f.lineas.reduce((a, l) => a + (numero(l.pesoKg) ?? 0), 0);

/**
 * Cargos por kg que puso una persona y no son los que da la aerolínea para el peso
 * de ahora. Al modificar (`inicial`), solo si cambió ese peso o la aerolínea: los
 * grabados pueden ser de una tarifa por kg distinta de la ficha y estar bien.
 */
export function cargosFueraDePeso(
  f: FormCoordinar,
  p: ParametrosCoordinacion | undefined,
  sugerida: ValoresLiquidacion | undefined,
  inicial: FormCoordinar | null,
): CampoAerolinea[] {
  if (!sugerida) return [];
  const pesoDe = (x: FormCoordinar, cobrable: boolean) => (cobrable ? numero(x.liquidacion.pesoCobrable) : undefined) ?? pesoBrutoDe(x);
  const cambio = (cobrable: boolean) =>
    !inicial ||
    f.cabecera.idAerolinea !== inicial.cabecera.idAerolinea ||
    Math.abs(pesoDe(f, cobrable) - pesoDe(inicial, cobrable)) > 0.005;
  return (p?.aerolinea?.conceptos ?? [])
    .filter((c) => c.porPeso && cambio(c.sobrePesoCobrable) && f.liqEditados[c.campo] && !leerNumero(f.liquidacion[c.campo]).error)
    .filter((c) => Math.abs((numero(f.liquidacion[c.campo]) ?? 0) - (sugerida[c.campo] ?? 0)) > 0.005)
    .map((c) => c.campo);
}

const NOMBRE_PROPUESTO: Record<CampoPropuesto, string> = {
  idAerolinea: 'aerolínea',
  idGuiaMadre: 'guía madre',
  idDestinoAwb: 'destino de la guía',
  idDestinoFinalDocs: 'destino final',
  idAgenciaIata: 'agencia IATA',
  idTipoEmbarque: 'tipo de embarque',
  pago: 'pago',
};

/**
 * Propone los datos de la última guía de la marca en lo que está vacío o puso el
 * sistema (al corregir la marca no quedan los de la equivocada). `conservados`:
 * lo que eligió una persona y es distinto de lo propuesto.
 */
export function proponerCabecera(f: FormCoordinar, s: SugerenciaConsignatario) {
  const cabecera = { ...f.cabecera };
  const propuestos = { ...f.propuestos };
  const conservados: string[] = [];
  let puestos = 0;
  const proponer = <K extends CampoPropuesto>(k: K, v: CabeceraForm[K] | null | undefined, vacio: CabeceraForm[K]) => {
    if (cabecera[k] !== null && !propuestos[k]) {
      if (v !== null && v !== undefined && v !== cabecera[k]) conservados.push(NOMBRE_PROPUESTO[k]);
      return;
    }
    cabecera[k] = v ?? vacio;
    propuestos[k] = true;
    if (v !== null && v !== undefined) puestos++;
  };
  // Como el viejo: después del consignatario va la aerolínea (la de su última guía), salvo que ya se eligió la guía.
  if (cabecera.idGuiaMadre === null || propuestos.idGuiaMadre) {
    const antes = cabecera.idAerolinea;
    proponer('idAerolinea', s.ultima?.idAerolinea, null);
    // La guía libre que se había propuesto es de la otra aerolínea: se propone la de esta.
    if (cabecera.idAerolinea !== antes) cabecera.idGuiaMadre = null;
  }
  proponer('idDestinoAwb', s.ultima?.idDestinoAwb, null);
  proponer('idDestinoFinalDocs', s.idDestinoFinalDocs, null);
  proponer('idAgenciaIata', s.ultima?.idAgenciaIata, null);
  proponer('idTipoEmbarque', s.ultima?.idTipoEmbarque, null);
  proponer('pago', s.ultima?.pago, 'PREPAID');
  const form = { ...f, cabecera, propuestos };
  return { form: cabecera.idAerolinea === f.cabecera.idAerolinea ? form : sinCargosPropuestos(form), conservados, puestos };
}

/** La persona cambió la cabecera: lo que tocó ya no es propuesto. `inicial`: la coordinación como se cargó, al modificar. */
export function cabeceraEditada(f: FormCoordinar, cambios: Partial<CabeceraForm>, inicial: FormCoordinar | null): FormCoordinar {
  const propuestos = { ...f.propuestos };
  for (const k of Object.keys(cambios)) delete propuestos[k as CampoPropuesto];
  const nueva = { ...f, cabecera: { ...f.cabecera, ...cambios }, propuestos };
  return nueva.cabecera.idAerolinea === f.cabecera.idAerolinea ? nueva : conOtraAerolinea(nueva, inicial);
}

/** Fecha de vuelo que parece un error (solo avisa: se puede coordinar para atrás). */
export function avisoFechaVuelo(fecha: string): string | null {
  const dias = fecha ? daysFromToday(fecha) : null;
  if (dias === null) return null;
  if (dias < 0) return 'Esta fecha ya pasó';
  return dias > 60 ? `Faltan ${dias} días: revisa la fecha` : null;
}

/** Id del campo en la página (para marcarlo y llevar la pantalla hasta él). */
export const ID_CAMPO = {
  guia: 'coordinar-guia',
  fecha: 'coordinar-fecha',
  consignatario: 'coordinar-consignatario',
  agencia: 'coordinar-agencia',
  destino: 'coordinar-destino',
  fincas: 'coordinar-fincas',
  fila: (key: string, campo: 'finca' | 'producto' | 'cajas' | 'kg' | 'dae' | 'fulls' | 'tallos' | 'valor' | 'largo' | 'ancho' | 'alto') =>
    `coordinar-${key}-${campo}`,
  liquidacion: (campo: keyof ValoresLiquidacion, lado: 'guia' | 'cliente') => `coordinar-liq-${lado}-${campo}`,
} as const;

export interface Faltante {
  /** Id del campo (ver ID_CAMPO). */
  campo: string;
  mensaje: string;
}

const CASILLAS_LINEA = [
  { campo: 'fulls', id: 'fulls', nombre: 'Fulls' },
  { campo: 'cajas', id: 'cajas', nombre: 'Cajas', entero: 'Las cajas van en números enteros' },
  { campo: 'pesoKg', id: 'kg', nombre: 'Kg' },
  { campo: 'tallos', id: 'tallos', nombre: 'Tallos', entero: 'Los tallos van en números enteros' },
  { campo: 'valor', id: 'valor', nombre: 'Valor' },
  { campo: 'largo', id: 'largo', nombre: 'Largo' },
  { campo: 'ancho', id: 'ancho', nombre: 'Ancho' },
  { campo: 'alto', id: 'alto', nombre: 'Alto' },
] as const;

export type CampoNumerico = (typeof CASILLAS_LINEA)[number]['campo'];

/** Números mal escritos de una línea, en el orden de la grilla. */
export const erroresLinea = (l: LineaForm) =>
  CASILLAS_LINEA.flatMap((c) => {
    const { valor, error } = leerNumero(l[c.campo]);
    const mensaje = error ?? ('entero' in c && valor !== undefined && !Number.isInteger(valor) ? c.entero : undefined);
    return mensaje ? [{ campo: c.campo, id: c.id, nombre: c.nombre, mensaje }] : [];
  });

const NOMBRE_LIQUIDACION: Partial<Record<keyof ValoresLiquidacion, string>> = {
  pesoCobrable: 'Peso cobrable',
  tarifa: 'Tarifa',
  guiaAerea: 'Guía aérea',
  combustible: 'Combustible',
  seguridad: 'Seguridad',
  otros: 'Otros',
  aux1: 'Aux 1',
  aux2: 'Aux 2',
  calAux: 'Calc. aux.',
  iva: 'IVA',
  aux3Handling: 'Handling al cliente',
};
/** En el orden de la pantalla. */
const CAMPOS_LIQUIDACION = ['pesoCobrable', 'tarifa', ...CONCEPTOS_AEROLINEA, 'iva', ...CODIGOS_AGENCIA, 'aux3Handling'] as const;

const usadas = (f: FormCoordinar) => f.lineas.filter((l, i) => !filaSinTocar(l) || (i === 0 && l.idProducto !== null));

const nombreFila = (f: FormCoordinar, l: LineaForm, nombresFinca: Record<number, string>) => {
  const n = f.lineas.indexOf(l) + 1;
  return l.idFinca !== null && nombresFinca[l.idFinca] ? `Fila ${n} (${nombresFinca[l.idFinca]})` : `Fila ${n}`;
};

/** Hay algún número mal escrito: no se calcula ni se graba hasta corregirlo. */
export const hayNumerosMal = (f: FormCoordinar) => usadas(f).some((l) => erroresLinea(l).length > 0) || erroresLiquidacion(f).length > 0;

function erroresLiquidacion(f: FormCoordinar, etiquetas?: ParametrosCoordinacion['etiquetasAgencia']): Faltante[] {
  return CAMPOS_LIQUIDACION.flatMap((k) =>
    (['guia', 'cliente'] as const).flatMap((lado) => {
      // El cobro al cliente no se manda si se cobra igual; el handling es una sola casilla.
      if (lado === 'cliente' && (!f.conCliente || k === 'aux3Handling')) return [];
      const { error } = leerNumero((lado === 'guia' ? f.liquidacion : f.cliente)[k]);
      const nombre = NOMBRE_LIQUIDACION[k] ?? etiquetas?.[k as keyof typeof etiquetas] ?? 'Cargo de agencia';
      return error
        ? [{ campo: ID_CAMPO.liquidacion(k, lado), mensaje: `${nombre}${lado === 'cliente' ? ' (cliente)' : ''}: ${error}` }]
        : [];
    }),
  );
}

/** Lo que falta o está mal para grabar (lo mismo que valida el servidor), en el orden de la pantalla. */
export function faltantes(
  f: FormCoordinar,
  nombresFinca: Record<number, string> = {},
  etiquetas?: ParametrosCoordinacion['etiquetasAgencia'],
): Faltante[] {
  const c = f.cabecera;
  const out: Faltante[] = [];
  if (!c.idConsignatario) out.push({ campo: ID_CAMPO.consignatario, mensaje: 'Elige el consignatario.' });
  if (!c.idGuiaMadre) out.push({ campo: ID_CAMPO.guia, mensaje: 'Elige la guía madre.' });
  if (!c.fechaVuelo) out.push({ campo: ID_CAMPO.fecha, mensaje: 'Falta la fecha de vuelo.' });
  if (!c.idDestinoAwb) out.push({ campo: ID_CAMPO.destino, mensaje: 'Elige el destino de la guía.' });
  if (!c.idAgenciaIata) out.push({ campo: ID_CAMPO.agencia, mensaje: 'Elige la agencia IATA.' });
  usadas(f).forEach((l) => {
    const fila = nombreFila(f, l, nombresFinca);
    const mal = erroresLinea(l);
    if (l.idFinca === null) out.push({ campo: ID_CAMPO.fila(l.key, 'finca'), mensaje: `${fila}: falta la finca.` });
    if (l.idProducto === null) out.push({ campo: ID_CAMPO.fila(l.key, 'producto'), mensaje: `${fila}: falta el producto.` });
    for (const e of mal) out.push({ campo: ID_CAMPO.fila(l.key, e.id), mensaje: `${fila}, ${e.nombre}: ${e.mensaje}` });
    // Con un número mal escrito, las cajas o los kilos calculados salen vacíos: el dato que falta es ese.
    if (mal.length > 0) return;
    if (numero(l.cajas) === undefined) out.push({ campo: ID_CAMPO.fila(l.key, 'cajas'), mensaje: `${fila}: faltan las cajas.` });
    if (numero(l.pesoKg) === undefined) out.push({ campo: ID_CAMPO.fila(l.key, 'kg'), mensaje: `${fila}: falta el peso (kg).` });
  });
  return [...out, ...erroresLiquidacion(f, etiquetas)];
}

/**
 * Filas sin DAE o con la DAE a medias: se puede grabar así (la guía queda abierta), pero se pregunta.
 * Las de 0 cajas y 0 kg (novedades) no: no exportan nada y el corte tampoco la exige.
 */
export const daesIncompletas = (f: FormCoordinar, nombresFinca: Record<number, string> = {}): Faltante[] =>
  usadas(f)
    .filter((l) => !PATRON_DAE.test(l.dae.trim()) && !(numero(l.cajas) === 0 && numero(l.pesoKg) === 0))
    .map((l) => ({
      campo: ID_CAMPO.fila(l.key, 'dae'),
      mensaje: `${nombreFila(f, l, nombresFinca)}: ${!l.dae.trim() || soloPrefijoDae(l.dae.trim()) ? 'sin DAE' : `DAE incompleta, ${l.dae.trim()}`}`,
    }));

/** Vuelo y manifiesto guardados → campos del formulario. */
export function vueloDesdeDetalle(c: CoordinacionDetalle): VueloForm {
  const via = c.rutas.find((r) => r.tipoRuta.startsWith('VIA') && (r.vuelo || r.fechaHoraSalida || r.fechaHoraLlegada));
  return {
    vuelo: via?.vuelo ?? c.manifiesto?.vuelo ?? '',
    salida: aLocal(via?.fechaHoraSalida),
    llegada: aLocal(via?.fechaHoraLlegada),
    numeroManifiesto: c.manifiesto?.numero ?? '',
    secuencial: c.manifiesto?.secuencial ?? '',
    tipoManifiesto: c.manifiesto?.tipoManual ? (c.manifiesto.tipo ?? '') : '',
  };
}

/**
 * Coordinación guardada → formulario (para editar). Con los parámetros de su
 * aerolínea se sabe qué valores son los calculados (siguen siéndolo) y cuáles
 * puso una persona (se respetan).
 */
export function desdeDetalle(c: CoordinacionDetalle, parametros: ParametrosCoordinacion | undefined): FormCoordinar {
  const normal = c.liquidaciones.find((l) => l.tipo === 'NORMAL');
  const extra = c.corteExtra ? c.liquidaciones.find((l) => l.tipo === 'CORTE_EXTRA') : undefined;
  const liquidacion: LiquidacionForm = {};
  const cliente: LiquidacionForm = {};
  const campo = (k: string) => typeof k === 'string' && k !== 'handling' && k !== 'tipo' && k !== 'resumen';
  if (normal) {
    for (const [k, v] of Object.entries(normal)) {
      if (campo(k) && typeof v === 'number') liquidacion[k as keyof ValoresLiquidacion] = texto(v, 4);
    }
  }
  const pesoBruto = c.guias.flatMap((g) => g.lineas).reduce((a, l) => a + (l.pesoKg ?? 0), 0);
  const liqEditados = editadosAlCargar(liquidacion, parametros, c.aerolinea?.id ?? null, pesoBruto);
  // Del cobro al cliente solo se cargan los valores que cambian respecto a la guía madre.
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (!campo(k) || typeof v !== 'number') continue;
      const n = normal?.[k as keyof typeof normal];
      if ((typeof n === 'number' ? n : 0) !== v) cliente[k as keyof ValoresLiquidacion] = texto(v, 4);
    }
  }
  return {
    cabecera: {
      idGuiaMadre: c.guiaMadre.id,
      idAerolinea: c.aerolinea?.id ?? null,
      idConsignatario: c.consignatario?.id ?? null,
      idAgenciaIata: c.agencia?.id ?? null,
      idDestinoAwb: c.destino?.id ?? null,
      idDestinoFinalDocs: c.destinoFinal?.id ?? null,
      idTipoEmbarque: c.tipoEmbarque?.id ?? null,
      pago: c.pago,
      fechaVuelo: c.fechaVuelo.slice(0, 10),
      referencia: c.referencia ?? '',
      nota: c.nota ?? '',
      ...vueloDesdeDetalle(c),
      ruta: { ...rutaVacia(), ...Object.fromEntries(c.rutas.filter((r) => r.codigo).map((r) => [r.tipoRuta, r.codigo!])) },
    },
    lineas: c.guias.flatMap((g) =>
      g.lineas.map((l) => {
        const linea = lineaVacia({
          idLinea: l.id,
          registro: { usuario: l.usuario, fecha: l.fechaRegistro, origen: l.origen },
          idFinca: g.finca?.id ?? null,
          idProducto: l.producto?.id ?? null,
          idConsignatario: g.consignatario && g.consignatario.id !== c.consignatario?.id ? g.consignatario.id : null,
          idTipoCaja: l.tipoCaja?.id ?? null,
          cajas: texto(l.cantidadCajas, 0),
          fulls: texto(l.fulls, 4),
          pesoKg: texto(l.pesoKg),
          tallos: texto(l.tallos, 0),
          valor: texto(l.valor),
          // Sin DAE se graba como "-".
          dae: (l.dae ?? g.dae ?? '').replace(/^-$/, ''),
          largo: texto(l.largo),
          ancho: texto(l.ancho),
          alto: texto(l.alto),
          nota: l.nota ?? '',
          factura: l.factura ?? '',
          auto: { fulls: false, cajas: false, pesoKg: false, tallos: false, valor: false, medidas: false, dae: false },
        });
        return { ...linea, auto: autoAlCargar(linea, parametros), grabada: { cajas: linea.cajas, fulls: linea.fulls, pesoKg: linea.pesoKg } };
      }),
    ),
    version: c.version,
    liquidacion,
    conCliente: !!extra,
    cliente,
    liqEditados,
    liqCargados: liqEditados,
    handlingAuto: false,
    clienteAuto: false,
    propuestos: {},
  };
}
