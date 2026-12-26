/**
 * Recuerda si en este navegador había una sesión abierta, para distinguir
 * «se venció» (avisar y volver a la misma pantalla) de «salí yo» o «nunca entré».
 */
import { puedeVerRuta } from '@/features/dashboard/permisos';

const CLAVE = 'experts_sesion';

/** La marca, solo cuando el navegador no deja guardarla (almacenamiento lleno o bloqueado): dura hasta recargar. */
let enMemoria: string | null = null;

const leer = (): string | null => {
  if (enMemoria || typeof window === 'undefined') return enMemoria;
  try {
    return localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
};
const guardar = (estado: string) => {
  try {
    localStorage.setItem(CLAVE, estado);
    enMemoria = null;
  } catch {
    enMemoria = estado;
  }
};
export const marcarSesionAbierta = () => guardar('abierta');
export const marcarSalida = () => guardar('salio');

/**
 * Dirección del ingreso desde la pantalla actual. `rechazada`: el servidor no
 * aceptó la sesión (401); solo entonces, y si había una abierta, se dice que venció.
 */
export function urlDeIngreso(rechazada: boolean): string {
  const estado = leer();
  const { pathname, search } = window.location;
  if (estado === 'salio' || pathname === '/' || pathname.startsWith('/auth')) return '/auth';
  const params = new URLSearchParams({ volver: pathname + search });
  if (rechazada && estado === 'abierta') params.set('motivo', 'sesion');
  return `/auth?${params}`;
}

const dentroDe = (ruta: string, base: string) => ruta === base || ruta.startsWith(base + '/');

/**
 * Valida la dirección de vuelta: solo rutas internas que empiecen por una sola
 * «/» y que el rol pueda ver. Devuelve null si no sirve.
 */
export function rutaDeVuelta(valor: string | null, role?: string | null): string | null {
  // Sin «//», barras invertidas ni caracteres de control (el navegador los quita y queda otra dirección).
  if (!valor || !/^\/(?!\/)[^\\\x00-\x1f]*$/.test(valor)) return null;
  const base = 'http://interno.invalid';
  const url = new URL(valor, base);
  const ruta = url.pathname;
  if (url.origin !== base || ruta.startsWith('//') || ruta === '/' || dentroDe(ruta, '/auth')) return null;
  const deClientes = dentroDe(ruta, '/portal-clientes');
  const deFincas = dentroDe(ruta, '/portal');
  const permitida =
    role === 'FINCA' ? deFincas : role === 'CLIENTE' ? deClientes : !deFincas && !deClientes && puedeVerRuta(ruta, role);
  return permitida ? ruta + url.search + url.hash : null;
}
