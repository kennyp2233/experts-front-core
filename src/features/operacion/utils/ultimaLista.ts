import { useEffect, useRef } from 'react';

const CLAVE = 'operacion:coordinaciones:lista';
const CLAVE_POSICION = 'operacion:coordinaciones:posicion';
const ANULADAS = '/operacion/coordinaciones?estado=ANULADO';

/** La lista de coordinaciones deja aquí sus filtros (lo que va después de `?`) para poder volver a ellos. */
export function recordarLista(consulta: string): void {
  try {
    sessionStorage.setItem(CLAVE, consulta);
  } catch {
    // Sin almacenamiento del navegador se vuelve al día de vuelo.
  }
}

/**
 * A dónde vuelve el detalle: a la lista como se dejó, si era la de ese día de
 * vuelo o la de todos los días; si no, a la del día.
 */
export function enlaceLista(fechaVuelo: string): { href: string; delDia: boolean } {
  let consulta: string | null = null;
  try {
    consulta = sessionStorage.getItem(CLAVE);
  } catch {
    // Igual que arriba.
  }
  if (consulta !== null) {
    const dia = new URLSearchParams(consulta).get('dia');
    if (!dia || dia === fechaVuelo) {
      return { href: `/operacion/coordinaciones${consulta ? `?${consulta}` : ''}`, delDia: dia === fechaVuelo };
    }
  }
  return { href: `/operacion/coordinaciones?dia=${fechaVuelo}`, delDia: true };
}

/** A dónde vuelve una anulada: a la lista de anuladas como se dejó (con su día), si fue la última que se vio. */
export function enlaceAnuladas(): string {
  try {
    const consulta = sessionStorage.getItem(CLAVE);
    if (consulta && new URLSearchParams(consulta).get('estado') === 'ANULADO') return `/operacion/coordinaciones?${consulta}`;
  } catch {
    // Igual que arriba.
  }
  return ANULADAS;
}

export const ENLACE_ANULADAS = ANULADAS;

/**
 * Recuerda por dónde iba la tabla al abrir una fila y la deja ahí al volver.
 * `ref` va en el contenedor que se desplaza, `guardar` al abrir la fila y
 * `listo` cuando la lista ya tiene sus filas. Solo vale una vez y para la misma consulta.
 */
export function usePosicionTabla(consulta: string, listo: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const hecho = useRef(false);
  useEffect(() => {
    if (!listo || hecho.current) return;
    hecho.current = true;
    try {
      const guardada = sessionStorage.getItem(CLAVE_POSICION);
      if (!guardada) return;
      sessionStorage.removeItem(CLAVE_POSICION);
      const p = JSON.parse(guardada) as { consulta: string; top: number; left: number };
      if (p.consulta === consulta) ref.current?.scrollTo(p.left, p.top);
    } catch {
      // Sin almacenamiento la tabla queda arriba.
    }
  }, [listo, consulta]);

  const guardar = () => {
    const caja = ref.current;
    if (!caja) return;
    try {
      sessionStorage.setItem(CLAVE_POSICION, JSON.stringify({ consulta, top: caja.scrollTop, left: caja.scrollLeft }));
    } catch {
      // Igual que arriba.
    }
  };
  return { ref, guardar };
}
