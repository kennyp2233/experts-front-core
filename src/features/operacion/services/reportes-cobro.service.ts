import api from '@/shared/services/api';
import type { EmpresaEmisor } from '../types/cuentas';

/** Reportes informativos de cobro (GET /operacion/reportes-cobro/*). */
export interface FiltrosVentasComision {
  desde: string;
  hasta: string;
  idAgencia?: number;
  idAerolinea?: number;
  idCliente?: number;
  idConsignatario?: number;
  idDestino?: number;
  incluirAbiertas?: boolean;
}

export interface FilaVentaComision {
  id: number;
  awb: string | null;
  cliente: string;
  fecha: string;
  destino: string;
  bxs: number;
  pcs: number;
  pesoBruto: number;
  pesoCobrable: number | null;
  tarifa: number | null;
  baseComision: number;
  porcentaje: number;
  comision: number;
  dueAgent: number;
  dueCarrier: number;
  totalFlete: number;
  totalPagar: number;
  agencia: string | null;
  sinComision: boolean;
}

export interface VentasComision {
  desde: string;
  hasta: string;
  encabezado: {
    empresa: string;
    reporte: string;
    agencia: string;
    aerolinea: string;
    cliente: string;
    consignatario: string;
    periodo: string;
    destino: string | null;
  };
  tituloComision: string;
  filas: FilaVentaComision[];
  totales: {
    guias: number;
    bxs: number;
    pcs: number;
    pesoBruto: number;
    pesoCobrable: number;
    baseComision: number;
    comision: number;
    dueAgent: number;
    dueCarrier: number;
    totalFlete: number;
    totalPagar: number;
  };
  notas: string[];
}

export interface FiltrosGuiasFinca {
  idFinca: number;
  desde: string;
  hasta: string;
}

export interface GuiasPorFinca {
  finca: string;
  desde: string;
  hasta: string;
  empresa: string;
  valorPorGuia: number;
  /** true si no existe el parámetro REPORTES.valorGuiaFinca. */
  valorPorDefecto: boolean;
  filas: Array<{ id: number; guia: string | null; cajas: number; valor: number; fecha: string; marcacion: string }>;
  totales: { guias: number; cajas: number; valor: number };
}

/** Sin filtros vacíos (el servidor rechaza `?idAgencia=`). */
const params = (f: object) =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false));

const descargar = async (ruta: string, query: object, nombre: string): Promise<void> => {
  const r = await api.get(ruta, { params: params(query), responseType: 'blob', timeout: 120_000 });
  const url = URL.createObjectURL(r.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
};

const BASE = '/operacion/reportes-cobro';

export const reportesCobroService = {
  empresa: async (): Promise<EmpresaEmisor> => (await api.get(`${BASE}/empresa`)).data,

  ventasComision: async (f: FiltrosVentasComision): Promise<VentasComision> =>
    (await api.get(`${BASE}/ventas-comision`, { params: params(f) })).data,

  descargarVentasComision: (f: FiltrosVentasComision) =>
    descargar(`${BASE}/ventas-comision.xlsx`, f, `ventas-comision-${f.desde}-${f.hasta}.xlsx`),

  guiasPorFinca: async (f: FiltrosGuiasFinca): Promise<GuiasPorFinca> =>
    (await api.get(`${BASE}/guias-por-finca`, { params: params(f) })).data,

  descargarGuiasPorFinca: (f: FiltrosGuiasFinca) =>
    descargar(`${BASE}/guias-por-finca.xlsx`, f, `guias-por-finca-${f.desde}-${f.hasta}.xlsx`),
};
