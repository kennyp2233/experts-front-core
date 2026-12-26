import api from '@/shared/services/api';

export type ValorFactura = 'estimado' | 'real';

export interface HojaFinca {
  idGuiaHija: number | null;
  hawb: string;
  finca: { nombre: string; ruc: string; direccion: string[]; telefono: string; ciudad: string; alias: string };
  factura: string;
  comprador: string[];
  filas: Array<{
    fulls: number;
    piezas: number;
    descripcion: string;
    arancel: string;
    tallos: number | null;
    ramos: number | null;
    precio: number | null;
    total: number;
  }>;
  totales: { fulls: number; piezas: number; valor: number; kg: number };
}

export interface HojaMaster {
  hawbs: string[];
  marketing: string[];
  comprador: string[];
  filas: Array<{
    fulls: number;
    piezas: number;
    arancel: string;
    finca: string;
    flor: string;
    cantidad: number;
    precio: number | null;
    total: number;
  }>;
  totales: { fulls: number; piezas: number; cantidad: number; valor: number };
  kg: number;
  pesoCobrable: number | null;
}

export interface HojaClientes {
  cliente: string;
  telefono: string;
  filas: Array<{
    razonSocial: string;
    ruc: string;
    direccion: string;
    agrocalidad: string;
    hawb: string;
    piezas: number;
    kg: number;
    factura: string;
    /** Vacía si no se conoce: se escribe sobre la hoja. */
    fechaFactura: string;
    valor: number;
  }>;
  totales: { piezas: number; kg: number; valor: number };
}

/** `GET /operacion/documentos-guia/:id/factura-comercial` */
export interface FacturaComercial {
  formato: {
    id: number;
    nombre: string;
    forma: 'FINCA' | 'MASTER' | 'CLIENTES';
    tituloArancel: string;
    casillasAduana: boolean;
  };
  formatos: Array<{ id: number; nombre: string }>;
  valor: ValorFactura;
  awb: string;
  fecha: string;
  codigoPais: string;
  transporte: string;
  aerolinea: string;
  destino: string;
  certificadoOrigen: string;
  fechaArribo: string;
  embarcador: string[];
  agencia: { nombre: string; direccion: string; telefono: string; ciudad: string };
  agenteCarga: string[];
  avisos: string[];
  hojasFinca: HojaFinca[];
  hojasMaster: HojaMaster[];
  hojasClientes: HojaClientes[];
}

/** `GET /operacion/documentos-guia/:id/guias-hijas-cliente` */
export interface GuiasHijasCliente {
  numero: string;
  fecha: string;
  lugar: string;
  empresa: { nombre: string; ruc: string; direccion: string; ciudad: string; pais: string };
  embarcador: string[];
  origen: { codigo: string; aeropuerto: string };
  destino: { codigo: string | null; aeropuerto: string | null };
  tramos: Array<{ hasta: string | null; por: string | null }>;
  aerolinea: string;
  vuelo: string | null;
  pago: 'PP' | 'CC';
  manifiesto: string | null;
  guias: Array<{
    marca: string;
    consignatario: string[];
    notify: string[];
    piezas: number;
    kg: number;
    fulls: number;
    productos: string[];
    filas: Array<{
      hawb: string;
      finca: string;
      ruc: string;
      direccion: string;
      telefono: string;
      producto: string;
      piezas: number;
      kg: number;
    }>;
  }>;
}

/** `GET /operacion/documentos-guia/:id/anexo-consolidado` */
export interface AnexoConsolidado {
  awb: string;
  fecha: string;
  origen: string;
  destino: string;
  aerolinea: string;
  marcas: Array<{
    marca: string;
    consignatario: string[];
    /** Cantidades en null: componente de un producto compuesto (van en el primero). */
    filas: Array<{
      exportador: string;
      producto: string;
      arancel: string;
      piezas: number | null;
      fulls: number | null;
      kg: number | null;
    }>;
    totales: { piezas: number; fulls: number; kg: number };
  }>;
  totales: { piezas: number; fulls: number; kg: number };
}

const base = '/operacion/documentos-guia';

export const documentosComercialesService = {
  factura: async (
    id: number,
    opciones: { formato?: number; valor: ValorFactura; idGuiaHija?: number },
  ): Promise<FacturaComercial> => (await api.get(`${base}/${id}/factura-comercial`, { params: opciones })).data,

  guiasHijasCliente: async (id: number): Promise<GuiasHijasCliente> =>
    (await api.get(`${base}/${id}/guias-hijas-cliente`)).data,

  anexoConsolidado: async (id: number): Promise<AnexoConsolidado> =>
    (await api.get(`${base}/${id}/anexo-consolidado`)).data,
};
