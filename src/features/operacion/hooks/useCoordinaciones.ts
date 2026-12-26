import useSWR from 'swr';
import { operacionService } from '../services/operacion.service';
import type { AnotacionBitacora, JuegoVuelo } from '../services/operacion.service';
import type { CoordinacionDetalle, CoordinacionFiltros, CoordinacionPagina } from '../types/coordinacion';

/** Lista paginada; conserva la página anterior mientras carga la siguiente. Con `null` no consulta. */
export const useCoordinaciones = (filtros: CoordinacionFiltros | null) => {
  const { data, error, isLoading, isValidating, mutate } = useSWR<CoordinacionPagina>(
    filtros ? ['operacion/coordinaciones', JSON.stringify(filtros)] : null,
    () => operacionService.listarCoordinaciones(filtros!),
    { keepPreviousData: true, revalidateOnFocus: false },
  );
  return { pagina: data, error, isLoading, isValidating, mutate };
};

export const useCoordinacion = (id: number | null) => {
  const { data, error, isLoading, mutate } = useSWR<CoordinacionDetalle>(
    id ? ['operacion/coordinacion', id] : null,
    () => operacionService.coordinacion(id!),
    { revalidateOnFocus: false },
  );
  return { coordinacion: data, error, isLoading, mutate };
};

/** Historial de la coordinación. `version` cambia con cada grabación: así se vuelve a pedir. */
export const useBitacora = (id: number | null, version: string) => {
  const { data } = useSWR<AnotacionBitacora[] | null>(
    id ? ['operacion/coordinacion/bitacora', id, version] : null,
    () => operacionService.bitacora(id!),
    { revalidateOnFocus: false, keepPreviousData: true, shouldRetryOnError: false },
  );
  return data ?? [];
};

/** Vuelo y manifiesto de otras guías del día. null = el servidor no lo ofrece; undefined = cargando o sin fecha. */
export const useVuelosDelDia = (fecha: string, idAerolinea: number | null, excluir?: number) => {
  // Mientras se escribe la fecha pasa por años como 0002.
  const valida = /^20\d\d-\d\d-\d\d$/.test(fecha);
  const { data } = useSWR<JuegoVuelo[] | null>(
    valida ? ['operacion/coordinaciones/vuelos-del-dia', fecha, idAerolinea, excluir] : null,
    () => operacionService.vuelosDelDia(fecha, idAerolinea, excluir),
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  return data;
};

/** Ids de los productos de la finca, los más usados primero. */
export const useProductosFinca = (idFinca: number | null) => {
  const { data } = useSWR<number[] | null>(
    idFinca ? ['operacion/coordinaciones/productos-finca', idFinca] : null,
    () => operacionService.productosFinca(idFinca!),
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  return data ?? undefined;
};
