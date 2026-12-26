import { CAMPOS_AEROLINEA, type FormCoordinar, type LineaForm } from './formulario';

/**
 * Borrador local: lo escrito y todavía no grabado, guardado en este navegador
 * por si se cierra la ventana, se vence la sesión o se vuelve atrás. Va separado
 * por usuario y por coordinación. Cada pantalla abierta guarda el suyo
 * (`autor`): dos pestañas no se pisan.
 */
export interface Borrador {
  autor: string;
  /** Cuándo se guardó (ms). */
  en: number;
  form: FormCoordinar;
  /** Al modificar: la coordinación como estaba al empezar, para saber qué cambió cada uno. */
  base: FormCoordinar | null;
  nombresFinca: Record<number, string>;
  verMarcas: boolean;
}

const PREFIJO = 'experts_borrador_coordinacion:v1:';
const DURA = 24 * 60 * 60 * 1000;
/** Los más nuevos por coordinación; los demás se descartan. */
const MAXIMO = 3;

export const claveBorrador = (idUsuario: string, idCoordinacion?: number) => `${PREFIJO}${idUsuario}:${idCoordinacion ?? 'nueva'}`;

export const nuevoAutor = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** Lo grabado o descartado no se vuelve a guardar, aunque quede un guardado en camino. */
const cerrados = new Set<string>();

/** Los vigentes, del más nuevo al más viejo. Con el almacenamiento bloqueado o dañado, ninguno. */
function leer(clave: string): Borrador[] {
  try {
    const xs: unknown = JSON.parse(window.localStorage.getItem(clave) ?? '[]');
    if (!Array.isArray(xs)) return [];
    return (xs as Borrador[])
      .filter((b) => b && Date.now() - b.en < DURA && !!b.form?.cabecera && Array.isArray(b.form.lineas))
      .sort((a, b) => b.en - a.en);
  } catch {
    return [];
  }
}

function escribir(clave: string, borradores: Borrador[]) {
  try {
    if (borradores.length) window.localStorage.setItem(clave, JSON.stringify(borradores));
    else window.localStorage.removeItem(clave);
  } catch {
    // Almacenamiento lleno o bloqueado: se sigue sin borrador.
  }
}

export function guardarBorrador(clave: string, b: Borrador) {
  if (cerrados.has(b.autor)) return;
  escribir(clave, [b, ...leer(clave).filter((x) => x.autor !== b.autor)].slice(0, MAXIMO));
}

export function borrarBorrador(clave: string, autor: string) {
  cerrados.add(autor);
  escribir(clave, leer(clave).filter((x) => x.autor !== autor));
}

/** Claves guardadas sin saber de quién eran: no se ofrecen a nadie. */
const SIN_USUARIO = [`${PREFIJO}undefined:`, `${PREFIJO}null:`];

/** El borrador más nuevo para ofrecer. De paso borra los vencidos de cualquier coordinación y los que no tienen dueño. */
export function ultimoBorrador(clave: string): Borrador | null {
  try {
    for (const k of Object.keys(window.localStorage)) {
      if (k.startsWith(PREFIJO)) escribir(k, SIN_USUARIO.some((x) => k.startsWith(x)) ? [] : leer(k));
    }
  } catch {
    return null;
  }
  return leer(clave)[0] ?? null;
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Lo último grabado con lo que la persona cambió encima. */
function combinar<T extends object>(base: T, mio: T, actual: T): T {
  const out = { ...actual };
  for (const k of new Set([...Object.keys(base), ...Object.keys(mio)]) as Set<string & keyof T>) {
    if (igual(mio[k], base[k])) continue;
    if (mio[k] === undefined) delete out[k];
    else out[k] = mio[k];
  }
  return out;
}

const DATOS_LINEA = [
  'idFinca', 'idProducto', 'idConsignatario', 'idTipoCaja', 'cajas', 'fulls', 'pesoKg', 'tallos',
  'valor', 'dae', 'largo', 'ancho', 'alto', 'nota', 'factura',
] as const satisfies ReadonlyArray<keyof LineaForm>;
const huella = (l: LineaForm) => JSON.stringify(DATOS_LINEA.map((k) => l[k]));

/**
 * Junta el borrador con la coordinación que otra persona grabó mientras tanto:
 * queda lo último, con lo que cambió el borrador encima. Las filas se comparan
 * por su contenido (al grabar cambian de id). `deOtros`: filas nuevas o
 * cambiadas por otra persona, que quedan al final.
 */
export function juntarConLoUltimo(base: FormCoordinar, mio: FormCoordinar, actual: FormCoordinar): { form: FormCoordinar; deOtros: number } {
  const sinPareja = [...actual.lineas];
  const sigue = new Map<number, LineaForm>();
  for (const b of base.lineas) {
    const i = sinPareja.findIndex((x) => huella(x) === huella(b));
    if (i < 0) continue;
    const [pareja] = sinPareja.splice(i, 1);
    if (b.idLinea !== undefined) sigue.set(b.idLinea, pareja);
  }
  const alEmpezar = new Map(base.lineas.map((l) => [l.idLinea, l]));
  const mias = mio.lineas.flatMap((l) => {
    const antes = l.idLinea === undefined ? undefined : alEmpezar.get(l.idLinea);
    if (!antes) return [l];
    const ahora = sigue.get(l.idLinea!);
    // Sin tocar por la persona: vale lo que haya ahora (si otro la quitó o la cambió, la suya ya está en `sinPareja`).
    if (huella(l) === huella(antes)) return ahora ? [ahora] : [];
    return [{ ...l, idLinea: ahora?.idLinea, registro: ahora?.registro }];
  });
  const liqEditados = { ...actual.liqEditados };
  const liqCargados = { ...actual.liqCargados };
  const mismaAerolinea = mio.cabecera.idAerolinea === base.cabecera.idAerolinea;
  for (const k of CAMPOS_AEROLINEA) {
    if (mismaAerolinea && igual(mio.liquidacion[k], base.liquidacion[k])) continue;
    if (!mio.liqCargados?.[k]) delete liqCargados[k];
    if (mio.liqEditados[k]) liqEditados[k] = true;
    else delete liqEditados[k];
  }
  return {
    form: {
      ...mio,
      version: actual.version,
      cabecera: combinar(base.cabecera, mio.cabecera, actual.cabecera),
      lineas: [...mias, ...sinPareja],
      liquidacion: combinar(base.liquidacion, mio.liquidacion, actual.liquidacion),
      liqEditados,
      liqCargados,
      conCliente: mio.conCliente === base.conCliente ? actual.conCliente : mio.conCliente,
      cliente: combinar(base.cliente, mio.cliente, actual.cliente),
    },
    deOtros: sinPareja.length,
  };
}
