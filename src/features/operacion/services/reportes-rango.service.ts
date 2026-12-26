import api from '@/shared/services/api';

/** `GET /operacion/reportes-rango/guias` */
export interface GuiaRango {
  id: number;
  destino: string;
  fechaDocumento: string;
  numeroGuia: string;
  fechaDespacho: string;
  marcacion: string;
  aerolinea: string;
}

export interface GuiasRango {
  filas: GuiaRango[];
  /** Hay más guías que las que caben en la rejilla. */
  truncado: boolean;
}

export interface FiltroRango {
  desde: string;
  hasta: string;
  idAerolinea?: number;
}

export const reportesRangoService = {
  guias: async (f: FiltroRango): Promise<GuiasRango> =>
    (
      await api.get('/operacion/reportes-rango/guias', {
        params: { desde: f.desde, hasta: f.hasta, ...(f.idAerolinea ? { idAerolinea: f.idAerolinea } : {}) },
      })
    ).data,

  descargarProgramacion: async (ids: number[], detalle: boolean, nombre: string): Promise<void> => {
    const r = await api.get('/operacion/reportes-rango/programacion', {
      params: { ids: ids.join(','), detalle },
      responseType: 'blob',
      timeout: 120_000,
    });
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  },
};
