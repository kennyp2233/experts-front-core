import { isAxiosError } from 'axios';
import useSWR from 'swr';
import api from '@/shared/services/api';
import type { EstadoCoordinacion } from '../types/coordinacion';

/** DAE desde la oficina (/operacion/daes): registro, historial y corrección en guías. */
export interface DaeRegistro {
  id: number;
  idFinca: number | null;
  finca: string | null;
  /** Siglas del país de destino. */
  pais: string;
  idPais: number | null;
  nombrePais: string;
  desde: string;
  hasta: string;
  dae: string;
  activa: boolean;
  vigente: boolean;
  registradoPor: string | null;
  modificadoPor: string | null;
  modificadoEn: string | null;
  origenRegistro: 'SISTEMA' | 'SISTEMA_VIEJO';
  editable: boolean;
}

export interface FiltrosDaes {
  idFinca?: number;
  q?: string;
  /** Incluye inactivas y vencidas. */
  todas?: boolean;
  page: number;
  pageSize: number;
}

export interface PaginaDaes {
  items: DaeRegistro[];
  total: number;
  page: number;
  pageSize: number;
}

export interface NuevaDae {
  idFinca: number;
  pais: string;
  desde: string;
  hasta: string;
  dae: string;
  confirmarDuplicada?: boolean;
}

export type CambiosDae = Partial<Omit<NuevaDae, 'idFinca'>> & { motivo?: string };

/** Los datos de una DAE en un momento dado. */
export interface FotoDae {
  dae: string;
  pais: string;
  desde: string;
  hasta: string;
  activa: boolean;
}

export interface CambioDae {
  id: number;
  accion: 'CREAR' | 'EDITAR' | 'QUITAR' | 'REACTIVAR';
  antes: FotoDae | null;
  despues: FotoDae | null;
  motivo: string | null;
  usuario: string | null;
  creadoEn: string;
}

export interface HistorialDae {
  registradoPor: string | null;
  registradoEn: string | null;
  cambios: CambioDae[];
}

export interface FiltrosLineasDae {
  /** Opcional si se busca por guía. */
  idFinca?: number;
  q?: string;
  desde?: string;
  hasta?: string;
}

/** Una línea de guía hija a la que se le puede corregir la DAE. */
export interface LineaDae {
  id: number;
  /** Finca de la línea (un back anterior no la manda). */
  idFinca?: number | null;
  finca?: string | null;
  numeroLinea: number | null;
  idCoordinacion: number;
  numero: number;
  numeroGuia: string | null;
  fechaVuelo: string;
  estado: EstadoCoordinacion;
  consignatario: string | null;
  destino: string | null;
  guiaHija: string;
  producto: string | null;
  cajas: number;
  fulls: number | null;
  dae: string | null;
  editable: boolean;
}

export interface ResultadoCorreccionDae {
  lineas: number;
  sinCambio: number;
  guias: Array<{ id: number; numeroGuia: string | null; guiasHijas: string[] }>;
  avisos: string[];
}

/** Si el servidor pide confirmar porque otra finca ya tiene la DAE, dice cuál; si no, null. */
export const duplicadaEnOtraFinca = (e: unknown): string | null => {
  if (!isAxiosError(e) || e.response?.status !== 409) return null;
  const data = e.response.data as { error?: string; errores?: { duplicadaEn?: string } } | undefined;
  return data?.error === 'DAE_EN_OTRA_FINCA' ? (data.errores?.duplicadaEn ?? 'otra finca') : null;
};

export const daesService = {
  listar: async ({ todas, ...f }: FiltrosDaes): Promise<PaginaDaes> =>
    (await api.get('/operacion/daes', { params: { ...f, ...(todas ? { todas: 'true' } : {}) } })).data,

  crear: async (dto: NuevaDae): Promise<{ id: number }> => (await api.post('/operacion/daes', dto)).data,

  editar: async (id: number, dto: CambiosDae): Promise<{ id: number }> => (await api.put(`/operacion/daes/${id}`, dto)).data,

  quitar: async (id: number): Promise<void> => {
    await api.delete(`/operacion/daes/${id}`);
  },

  reactivar: async (id: number, confirmarDuplicada = false): Promise<void> => {
    await api.post(`/operacion/daes/${id}/reactivar`, confirmarDuplicada ? { confirmarDuplicada } : {});
  },

  historial: async (id: number): Promise<HistorialDae> => (await api.get(`/operacion/daes/${id}/historial`)).data,

  lineas: async (f: FiltrosLineasDae): Promise<{ lineas: LineaDae[]; incompleta: boolean }> =>
    (await api.get('/operacion/daes/correccion/lineas', { params: f })).data,

  corregir: async (dto: { idsLinea: number[]; daeNueva: string; motivo: string }): Promise<ResultadoCorreccionDae> =>
    (await api.post('/operacion/daes/correccion', dto)).data,
};

export const useDaesOficina = (f: FiltrosDaes) => {
  const { data, error, isLoading, isValidating, mutate } = useSWR(
    ['operacion/daes', f.idFinca ?? null, f.q ?? '', !!f.todas, f.page, f.pageSize],
    () => daesService.listar(f),
    { revalidateOnFocus: false, keepPreviousData: true },
  );
  return { daes: data, error, isLoading, isValidating, mutate };
};

export const useHistorialDae = (id: number) => {
  const { data, error, isLoading } = useSWR(['operacion/daes/historial', id], () => daesService.historial(id), {
    revalidateOnFocus: false,
  });
  return { historial: data, error, isLoading };
};

export const useLineasDae = (f: FiltrosLineasDae | null) => {
  const { data, error, isLoading, isValidating, mutate } = useSWR(
    f ? ['operacion/daes/lineas', f.idFinca ?? null, f.q ?? '', f.desde ?? '', f.hasta ?? ''] : null,
    () => daesService.lineas(f!),
    { revalidateOnFocus: false },
  );
  return { lineas: data?.lineas, incompleta: !!data?.incompleta, error, isLoading, isValidating, mutate };
};
