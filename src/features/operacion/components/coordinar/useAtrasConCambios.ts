import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

/** Marcas en el estado del historial: la entrada de la pantalla y la de más que atrapa el botón Atrás. */
const BASE = 'coordinarBase';
const GUARDIA = 'coordinarGuardia';

/**
 * El botón Atrás del navegador no se puede frenar: al haber cambios se agrega
 * una entrada igual encima de la de la pantalla, y Atrás cae en la de abajo sin
 * salir. Ahí, con cambios, se pregunta (`alIntentar`); sin cambios, se sigue
 * hacia atrás, para que la entrada de más no se note.
 *
 * Next copia su propio estado en cada entrada; las marcas van junto a él, y los
 * movimientos entre las dos entradas no llegan a Next (es la misma pantalla).
 */
export function useAtrasConCambios(hayCambios: boolean, alIntentar: () => void) {
  const router = useRouter();
  const enGuardia = useRef(false);
  const cambios = useRef(hayCambios);
  const preguntar = useRef(alIntentar);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    preguntar.current = alIntentar;
  });

  useEffect(() => {
    const { pathname } = window.location;
    const ponerGuardia = () => {
      const estado = { ...window.history.state };
      delete estado[GUARDIA];
      window.history.replaceState({ ...estado, [BASE]: true }, '');
      delete estado[BASE];
      window.history.pushState({ ...estado, [GUARDIA]: true }, '');
      enGuardia.current = true;
    };
    // Al recargar la página se sigue en la entrada de más.
    if (window.history.state?.[GUARDIA]) enGuardia.current = true;
    cambios.current = hayCambios;
    if (hayCambios && !enGuardia.current) ponerGuardia();

    const alMover = (e: PopStateEvent) => {
      if (window.location.pathname !== pathname) return;
      if (e.state?.[GUARDIA]) {
        enGuardia.current = true;
        e.stopImmediatePropagation();
        return;
      }
      if (!enGuardia.current && !e.state?.[BASE]) return;
      e.stopImmediatePropagation();
      enGuardia.current = false;
      if (cambios.current) {
        ponerGuardia();
        preguntar.current();
      } else {
        window.history.back();
      }
    };
    // En la captura: antes que el de Next.
    window.addEventListener('popstate', alMover, true);
    return () => window.removeEventListener('popstate', alMover, true);
  }, [hayCambios]);

  useEffect(() => () => clearTimeout(espera.current), []);

  /** Va a otra pantalla; si hay una entrada de más, la reemplaza. */
  const irA = (url: string) => {
    cambios.current = false;
    if (enGuardia.current) router.replace(url);
    else router.push(url);
  };

  /** Completa el Atrás que se había frenado. `siNoHay`: adónde ir si no hay nada antes (pestaña nueva). */
  const salirAtras = (siNoHay: string) => {
    cambios.current = false;
    const { pathname } = window.location;
    window.history.go(-2);
    espera.current = setTimeout(() => {
      if (window.location.pathname === pathname) irA(siNoHay);
    }, 1500);
  };

  return { irA, salirAtras };
}
