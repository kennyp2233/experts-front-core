import { isAxiosError } from 'axios';
import useSWR from 'swr';
import api from '@/shared/services/api';
import type { EstadoCoordinacion } from '../types/coordinacion';

/** Archivos para la aduana (/operacion/aduana). El portal solo los arma: no transmite nada. */
export interface HijaAduana {
  id: number;
  numero: string;
  finca: string;
  cajas: number;
  kg: number;
  daes: string[];
}

export interface GuiaAduana {
  id: number;
  numero: number;
  awb: string;
  fechaVuelo: string;
  estado: EstadoCoordinacion;
  aerolinea: string;
  consignatario: string;
  manifiesto: string | null;
  cajas: number;
  kg: number;
  hijas: HijaAduana[];
  /** Lo que falta para declararla; no impide bajar el archivo. */
  faltantes: string[];
}

export interface FiltrosAduana {
  desde: string;
  hasta: string;
  idAerolinea?: number;
}

/** Un error de descarga llega como archivo: se abre para mostrar el motivo del servidor. */
async function conMensaje(e: unknown): Promise<never> {
  if (isAxiosError(e) && e.response?.data instanceof Blob) {
    try {
      e.response.data = JSON.parse(await e.response.data.text());
    } catch {
      // No era JSON: queda el mensaje general.
    }
  }
  throw e;
}

async function descargar(ruta: string, params: Record<string, string | number>, nombre: string): Promise<void> {
  const r = await api.get(ruta, { params, responseType: 'blob', timeout: 120_000 }).catch(conMensaje);
  const url = URL.createObjectURL(r.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

const nombreDe = (guias: GuiaAduana[]) => (guias.length === 1 ? guias[0].awb.replace(/\s/g, '') : guias[0].fechaVuelo);
const ids = (guias: GuiaAduana[]) => guias.map((g) => g.id).join(',');

export const aduanaService = {
  guias: async (f: FiltrosAduana): Promise<GuiaAduana[]> => (await api.get('/operacion/aduana/guias', { params: f })).data,

  descargarDeclaracion: (guias: GuiaAduana[]) =>
    descargar('/operacion/aduana/declaracion-034.xlsx', { ids: ids(guias) }, `declaracion-034-${nombreDe(guias)}.xlsx`),

  descargarRem: (guias: GuiaAduana[]) =>
    descargar('/operacion/aduana/formato-rem.xlsx', { ids: ids(guias) }, `formato-rem-${nombreDe(guias)}.xlsx`),

  descargarXml: (g: GuiaAduana, h: HijaAduana) =>
    descargar(
      `/operacion/aduana/declaracion-034/${g.id}/xml`,
      { idGuiaHija: h.id },
      `034_${g.awb.replace(/\D/g, '').padStart(12, '0')}_${h.numero}.xml`,
    ),
};

export const useGuiasAduana = (f: FiltrosAduana) => {
  const { data, error, isLoading, isValidating, mutate } = useSWR(
    ['operacion/aduana/guias', f.desde, f.hasta, f.idAerolinea ?? null],
    () => aduanaService.guias(f),
    { revalidateOnFocus: false },
  );
  return { guias: data, error, isLoading, isValidating, mutate };
};
