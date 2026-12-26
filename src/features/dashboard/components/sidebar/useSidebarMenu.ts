'use client';

import { useState, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { MENU_SECTIONS } from './menu.config';
import type { MenuItem, MenuItemContextValue, MenuUser } from './types';

const rutasDe = (items?: MenuItem[]): string[] =>
  (items ?? []).flatMap((i) => [...(i.href ? [i.href] : []), ...rutasDe(i.children)]);
const RUTAS = MENU_SECTIONS.flatMap((s) => rutasDe(s.items));
const contiene = (href: string, ruta: string) => ruta === href || ruta.startsWith(href + '/');

export function useSidebarMenu(user?: MenuUser | null): MenuItemContextValue {
  const pathname = usePathname();
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});

  // Activo si es la ruta exacta o una subruta (/ebf/coordinaciones/nueva, /[id]…),
  // salvo que esa subruta tenga su propio ítem (/operacion/daes/correccion).
  const isActive = useCallback(
    (href?: string): boolean => {
      if (!href || !pathname) return false;
      return contiene(href, pathname) && !RUTAS.some((r) => r.length > href.length && contiene(href, r) && contiene(r, pathname));
    },
    [pathname]
  );

  const isChildActive = useCallback(
    (children?: MenuItem[]): boolean => {
      const walk = (items?: MenuItem[]): boolean =>
        Boolean(items?.some((child) => isActive(child.href) || walk(child.children)));
      return walk(children);
    },
    [isActive]
  );

  const toggleExpand = useCallback((key: string) => {
    setExpandedItems((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }, []);

  return {
    expandedItems,
    toggleExpand,
    isActive,
    isChildActive,
    user,
  };
}
