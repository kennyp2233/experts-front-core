/**
 * Catálogo de los documentos imprimibles de una guía. Es la lista única: de aquí
 * salen el menú «Imprimir» del detalle y la impresión en lote.
 */
export interface ImpresionCatalogo {
  clave: string;
  titulo: string;
  /** Último tramo de `/imprimir/coordinaciones/:id/<ruta>`. */
  ruta: string;
  /** `principal` = los de todos los días; `otros` = por si se necesitan. */
  grupo: 'principal' | 'otros';
  /** Se imprime desde el detalle de una guía. */
  porGuia: boolean;
  /** Se puede imprimir de varias guías a la vez (Documentos por fechas). */
  enLote: boolean;
  ayuda: string;
  /** Sin guías hijas no hay nada que imprimir: el menú lo deshabilita. */
  necesitaHijas: boolean;
}

export const CATALOGO_IMPRESIONES: readonly ImpresionCatalogo[] = [
  // Los de todos los días primero.
  {
    clave: 'guia-madre',
    titulo: 'Guía madre',
    ruta: 'guia-madre',
    grupo: 'principal',
    porGuia: true,
    enLote: false,
    ayuda: 'Hoja blanca o papel de guía',
    necesitaHijas: false,
  },
  {
    clave: 'guias-hijas',
    titulo: 'Guías hijas por finca',
    ruta: 'guias-hijas',
    grupo: 'principal',
    porGuia: true,
    enLote: true,
    ayuda: 'Una House Air Waybill por guía hija',
    necesitaHijas: true,
  },
  {
    clave: 'manifiesto',
    titulo: 'Manifiesto',
    ruta: 'manifiesto',
    grupo: 'principal',
    porGuia: true,
    enLote: true,
    ayuda: 'Consolidated cargo manifest',
    necesitaHijas: true,
  },
  {
    clave: 'liquidacion-cliente',
    titulo: 'Liquidación al cliente',
    ruta: 'liquidacion-cliente',
    grupo: 'principal',
    porGuia: true,
    enLote: false,
    ayuda: 'Lo que se le cobra: valores del cliente + handling',
    necesitaHijas: false,
  },
  // Los demás documentos del viejo: por si se necesitan.
  {
    clave: 'export-list',
    titulo: 'Export List',
    ruta: 'export-list',
    grupo: 'otros',
    porGuia: true,
    enLote: true,
    ayuda: 'Fincas, guías hijas, DAE, cajas, tallos, kg y valor',
    necesitaHijas: true,
  },
  {
    clave: 'etiquetas',
    titulo: 'Etiquetas',
    ruta: 'etiquetas',
    grupo: 'otros',
    porGuia: true,
    enLote: true,
    ayuda: 'Por guía hija o por caja (formato provisional)',
    necesitaHijas: true,
  },
  {
    clave: 'forma-a',
    titulo: 'Form A',
    ruta: 'forma-a',
    grupo: 'otros',
    porGuia: true,
    enLote: true,
    ayuda: 'Certificado de origen (hoy lo emiten EBF y FlowerCargo)',
    necesitaHijas: false,
  },
  {
    clave: 'factura-comercial',
    titulo: 'Factura comercial',
    ruta: 'factura-comercial',
    grupo: 'otros',
    porGuia: true,
    enLote: false,
    ayuda: 'Por finca, master invoice o por cliente',
    necesitaHijas: false,
  },
  {
    clave: 'guias-hijas-cliente',
    titulo: 'Guía hija a nombre del cliente',
    ruta: 'guias-hijas-cliente',
    grupo: 'otros',
    porGuia: true,
    enLote: false,
    ayuda: 'Una por marca, con la relación de fincas',
    necesitaHijas: false,
  },
  {
    clave: 'anexo-consolidado',
    titulo: 'Anexo consolidado por marca',
    ruta: 'anexo-consolidado',
    grupo: 'otros',
    porGuia: true,
    enLote: false,
    ayuda: 'Consolidated manifest: fincas y productos de cada marca',
    necesitaHijas: false,
  },
  {
    clave: 'fito',
    titulo: 'FITO',
    ruta: 'fito',
    grupo: 'otros',
    porGuia: true,
    enLote: true,
    ayuda: 'Formulario fitosanitario con la leyenda del destino',
    necesitaHijas: false,
  },
];
