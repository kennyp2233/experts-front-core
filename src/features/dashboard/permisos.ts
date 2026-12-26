import { MENU_SECTIONS } from './components/sidebar/menu.config';
import { canSeeMenuItem } from './components/sidebar/menu.utils';
import type { MenuItem } from './components/sidebar/types';

const aplanar = (items: MenuItem[]): MenuItem[] => items.flatMap((i) => [i, ...aplanar(i.children ?? [])]);

/**
 * Los roles del menú son también los permisos de cada pantalla: manda el ítem
 * más específico que contiene la ruta. Una ruta que no está en el menú se deja
 * pasar (el servidor igual revisa cada pedido).
 */
export function puedeVerRuta(ruta: string, role?: string | null): boolean {
  // Se arma al preguntar: api.ts llega hasta aquí y no debe leer el menú al cargarse.
  const items = MENU_SECTIONS.flatMap((s) => aplanar(s.items));
  const item = items.filter((i) => i.href && (ruta === i.href || ruta.startsWith(i.href + '/'))).sort(
    (a, b) => b.href!.length - a.href!.length,
  )[0];
  return !item || canSeeMenuItem(item, role);
}
