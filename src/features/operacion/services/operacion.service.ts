import { isAxiosError } from 'axios';
import api from '@/shared/services/api';
import type {
  ArchivoFlowerCargo,
  AvisoDaeNoVigente,
  CortarCoordinacionDto,
  CoordinacionAnulada,
  CoordinacionAnuladaDetalle,
  CoordinacionArmada,
  CoordinacionDetalle,
  CorregirCoordinacionDto,
  FaltanteCorte,
  GuardarCoordinacionDto,
  Opcion,
  ParametrosCoordinacion,
  RepartirFincaDto,
  SugerenciaConsignatario,
  TipoOpcion,
  TransferirLineasDto,
  CoordinacionFiltros,
  CoordinacionPagina,
  GuiasMadreFiltros,
  GuiasMadrePagina,
  GuardarIngresoDto,
  IngresoDetalle,
  IngresosFiltros,
  IngresosPagina,
  PrevisualizacionIngreso,
  ReporteValidacion,
  ResumenStockAerolinea,
  ValidacionCoordinacion,
} from '../types/coordinacion';

/** Quita los filtros vacíos para no mandar `?q=&estado=`. */
const params = (f: object) =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== null && v !== ''));

/** Vuelo y manifiesto que ya tiene otra guía del mismo día (para copiarlos). */
export interface JuegoVuelo {
  vuelo: string | null;
  salida: string | null;
  llegada: string | null;
  numeroManifiesto: string | null;
  tipo: string | null;
  /** Guía de la que sale. */
  deGuia: string | null;
}

/** Una anotación de la bitácora: cortes, reaperturas, correcciones, transferencias y repartos. */
export interface AnotacionBitacora {
  id: number;
  accion: string;
  detalle: Record<string, unknown> | null;
  usuario: string | null;
  creadoEn: string;
}

/**
 * Lo que un servidor anterior todavía no ofrece da null y la pantalla lo oculta: 404, o 400 si la
 * ruta cae en la del detalle (`/:id` con un texto que no es un número).
 */
async function siExiste<T>(pedido: Promise<{ data: T }>): Promise<T | null> {
  try {
    return (await pedido).data;
  } catch (e) {
    if (isAxiosError(e) && (e.response?.status === 404 || e.response?.status === 400)) return null;
    throw e;
  }
}

/**
 * Las DAE no vigentes por las que el servidor pidió confirmar (409); null si el error es otro. La lista
 * puede venir vacía si solo llegó el mensaje.
 */
export function avisosParaConfirmar(e: unknown): AvisoDaeNoVigente[] | null {
  if (!isAxiosError(e) || e.response?.status !== 409) return null;
  const d = e.response.data as { avisos?: unknown; errores?: unknown; message?: unknown } | undefined;
  const lista = [d?.avisos, d?.errores, (d?.errores as { avisos?: unknown } | undefined)?.avisos].find(Array.isArray) as
    | AvisoDaeNoVigente[]
    | undefined;
  const avisos = (lista ?? []).filter((a) => a?.tipo === 'DAE_NO_VIGENTE');
  if (avisos.length) return avisos;
  return typeof d?.message === 'string' && /DAE/.test(d.message) && /vigen/i.test(d.message) ? [] : null;
}

export const operacionService = {
  listarCoordinaciones: async (filtros: CoordinacionFiltros): Promise<CoordinacionPagina> =>
    (await api.get('/operacion/coordinaciones', { params: params(filtros) })).data,

  coordinacion: async (id: number): Promise<CoordinacionDetalle> =>
    (await api.get(`/operacion/coordinaciones/${id}`)).data,

  listarGuiasMadre: async (filtros: GuiasMadreFiltros): Promise<GuiasMadrePagina> =>
    (await api.get('/operacion/guias-madre', { params: params(filtros) })).data,

  resumenStock: async (): Promise<ResumenStockAerolinea[]> =>
    (await api.get('/operacion/guias-madre/resumen')).data,

  // ----- Ingreso de guías (documentos CGU) -----

  listarIngresos: async (filtros: IngresosFiltros): Promise<IngresosPagina> =>
    (await api.get('/operacion/guias-madre/ingresos', { params: params(filtros) })).data,

  ingreso: async (id: number): Promise<IngresoDetalle> => (await api.get(`/operacion/guias-madre/ingresos/${id}`)).data,

  /** Revisa formato, verificador y repetidas (aquí y en el sistema viejo). `id` al modificar. */
  previsualizarIngreso: async (dto: GuardarIngresoDto, id?: number): Promise<PrevisualizacionIngreso> =>
    (await api.post('/operacion/guias-madre/ingresos/previsualizar', dto, { params: params({ id }) })).data,

  crearIngreso: async (dto: GuardarIngresoDto): Promise<{ id: number; numero: number }> =>
    (await api.post('/operacion/guias-madre/ingresos', dto)).data,

  actualizarIngreso: async (id: number, dto: GuardarIngresoDto): Promise<{ id: number; numero: number }> =>
    (await api.put(`/operacion/guias-madre/ingresos/${id}`, dto)).data,

  anularIngreso: async (id: number) => (await api.delete(`/operacion/guias-madre/ingresos/${id}`)).data,

  corregirEstadoIngreso: async (id: number): Promise<IngresoDetalle> =>
    (await api.post(`/operacion/guias-madre/ingresos/${id}/corregir-estado`)).data,

  // ----- Administración de guías -----

  prestarGuia: async (id: number, dto: { fecha?: string; observaciones?: string }) =>
    (await api.post(`/operacion/guias-madre/${id}/prestamo`, dto)).data,

  quitarPrestamo: async (id: number) => (await api.delete(`/operacion/guias-madre/${id}/prestamo`)).data,

  devolverGuia: async (id: number, dto: { fecha?: string; observaciones?: string }) =>
    (await api.post(`/operacion/guias-madre/${id}/devolucion`, dto)).data,

  verificarGuia: async (id: number) => (await api.post(`/operacion/guias-madre/${id}/verificar`)).data,

  reporteValidacion: async (fresco = false): Promise<ReporteValidacion> =>
    (await api.get('/operacion/validacion', { params: fresco ? { fresco: true } : {}, timeout: 300_000 })).data,

  validacionCoordinacion: async (id: number): Promise<ValidacionCoordinacion> =>
    (await api.get(`/operacion/coordinaciones/${id}/validacion`)).data,

  // ----- Coordinar -----

  /** `idAerolinea` (solo guías): las libres de esa aerolínea. */
  opciones: async (tipo: TipoOpcion, q: string, ids?: number[], idAerolinea?: number | null, limite?: number): Promise<Opcion[]> =>
    (await api.get(`/operacion/opciones/${tipo}`, { params: params({ q, ids: ids?.join(','), idAerolinea, limite }) })).data,

  /** DAE vigente de cada finca para el destino y la fecha de vuelo (registro de DAEs, como el F2 del viejo). */
  daesVigentes: async (
    fincas: number[],
    idDestino: number,
    fecha: string,
  ): Promise<Record<number, { dae: string; desde: string; hasta: string } | null>> =>
    (await api.get('/operacion/opciones/daes', { params: { fincas: fincas.join(','), idDestino, fecha } })).data,

  sugerenciaConsignatario: async (id: number): Promise<SugerenciaConsignatario> =>
    (await api.get(`/operacion/opciones/consignatarios/${id}/sugerencia`)).data,

  parametrosCoordinacion: async (idAerolinea?: number | null): Promise<ParametrosCoordinacion> =>
    (await api.get('/operacion/coordinaciones/parametros', { params: params({ idAerolinea }) })).data,

  /** `id` al editar: la vista previa muestra los números de guía hija que se conservan. */
  simular: async (dto: GuardarCoordinacionDto, id?: number): Promise<CoordinacionArmada> =>
    (await api.post('/operacion/coordinaciones/simular', dto, { params: params({ id }) })).data,

  crearCoordinacion: async (dto: GuardarCoordinacionDto): Promise<{ id: number; numero?: number | null }> =>
    (await api.post('/operacion/coordinaciones', dto)).data,

  actualizarCoordinacion: async (id: number, dto: GuardarCoordinacionDto): Promise<{ id: number }> =>
    (await api.put(`/operacion/coordinaciones/${id}`, dto)).data,

  /** Con DAE no vigentes responde 409 (ver `avisosParaConfirmar`) hasta que se manda `confirmarAvisos`. */
  cortarCoordinacion: async (id: number, dto: CortarCoordinacionDto = {}): Promise<{ id: number; estado: 'CORTADO' }> =>
    (await api.post(`/operacion/coordinaciones/${id}/corte`, dto)).data,

  /** Todo lo que falta para poder cortar, junto; vacía si no falta nada (o si el servidor todavía no lo ofrece). */
  faltaParaCortar: async (id: number): Promise<FaltanteCorte[]> =>
    (await siExiste<{ faltantes: FaltanteCorte[] }>(api.get(`/operacion/coordinaciones/${id}/falta-para-cortar`)))?.faltantes ?? [],

  /** Deshace el corte: la guía vuelve a quedar abierta (no borra nada). El motivo queda en el historial. */
  reabrirCoordinacion: async (id: number, motivo: string): Promise<{ id: number; estado: 'BORRADOR' }> =>
    (await api.delete(`/operacion/coordinaciones/${id}/corte`, { params: params({ motivo }) })).data,

  /** `version`: la que se mostró; si la guía cambió, 409 y no se anula. */
  anularCoordinacion: async (id: number, motivo?: string, version?: string): Promise<{ id: number; anulada: true }> =>
    (await api.delete(`/operacion/coordinaciones/${id}`, { params: params({ motivo, version }) })).data,

  /** Una anulada con lo que tenía, por el id de la lista de anuladas. */
  coordinacionAnulada: async (id: number): Promise<CoordinacionAnuladaDetalle> =>
    (await api.get(`/operacion/coordinaciones/anuladas/${id}`)).data,

  /** La anulada que tenía ese id de coordinación (enlaces viejos); null si no se anuló. */
  anuladaDe: async (idCoordinacion: number): Promise<CoordinacionAnuladaDetalle | null> =>
    siExiste(api.get(`/operacion/coordinaciones/${idCoordinacion}/anulada`)),

  coordinacionesAnuladas: async (desde?: string, hasta?: string): Promise<CoordinacionAnulada[]> =>
    (await api.get('/operacion/coordinaciones/anuladas', { params: params({ desde, hasta }) })).data,

  /** Factura / nota de las líneas, nota de la guía, vuelo y manifiesto (también después del corte). */
  corregirCoordinacion: async (id: number, dto: CorregirCoordinacionDto): Promise<{ id: number }> =>
    (await api.patch(`/operacion/coordinaciones/${id}`, dto)).data,

  /** Pasa líneas, enteras o en parte, a otra coordinación abierta (las dos se recalculan). */
  transferirLineas: async (id: number, dto: TransferirLineasDto) =>
    (await api.post(`/operacion/coordinaciones/${id}/transferir`, dto)).data as {
      idOrigen: number;
      idDestino: number;
      lineas: number;
    },

  /** Una finca y un producto repartidos entre varias guías abiertas: o se graban todas o ninguna. */
  repartirFinca: async (
    dto: RepartirFincaDto,
  ): Promise<{ guias: Array<{ idCoordinacion: number; numeroGuia: string | null; avisos?: AvisoDaeNoVigente[] }> }> =>
    (await api.post('/operacion/coordinaciones/repartir', dto)).data,

  /** Vuelo y manifiesto de las otras guías del día (sin la guía `excluir`); null si el servidor todavía no lo ofrece. */
  vuelosDelDia: async (fecha: string, idAerolinea?: number | null, excluir?: number): Promise<JuegoVuelo[] | null> =>
    siExiste(api.get('/operacion/coordinaciones/vuelos-del-dia', { params: params({ fecha, idAerolinea, excluir }) })),

  /** Productos de la finca, los más usados primero; null si el servidor todavía no lo ofrece. */
  productosFinca: async (idFinca: number): Promise<number[] | null> =>
    siExiste(api.get('/operacion/coordinaciones/productos-finca', { params: { idFinca } })),

  /** Historial de la coordinación; null si el servidor todavía no lo ofrece. */
  bitacora: async (id: number): Promise<AnotacionBitacora[] | null> =>
    siExiste(api.get(`/operacion/coordinaciones/${id}/bitacora`)),

  archivoFlowerCargo: async (id: number): Promise<ArchivoFlowerCargo> =>
    (await api.get(`/operacion/coordinaciones/${id}/flowercargo`)).data,

  /** Descarga el .txt tal cual lo arma el servidor (sin tocar bytes ni fin de línea). */
  descargarFlowerCargo: async (id: number, nombre: string): Promise<void> => {
    const r = await api.get(`/operacion/coordinaciones/${id}/flowercargo.txt`, { responseType: 'blob' });
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  },

  /** Excel del día de vuelo, como los botones de la lista vieja. */
  descargarReporteDia: async (
    tipo: 'programacion' | 'antinarcoticos' | 'reservas',
    dia: string,
    idAerolinea?: number,
  ): Promise<void> => {
    const r = await api.get(`/operacion/coordinaciones/reportes/${tipo}`, {
      params: params({ dia, idAerolinea }),
      responseType: 'blob',
    });
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tipo}-${dia}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
