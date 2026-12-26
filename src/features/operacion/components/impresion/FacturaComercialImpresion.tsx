'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { MenuItem, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material';
import {
  documentosComercialesService,
  type FacturaComercial,
  type HojaClientes,
  type HojaFinca,
  type HojaMaster,
  type ValorFactura,
} from '../../services/documentos-comerciales.service';
import { HojaImpresion, tituloConGuia } from './BarraImpresion';

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Precio unitario: hasta 4 decimales, porque el del valor real sale de dividir. */
const precio = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });

const css = (horizontal: boolean) => `
@page { size: A4 ${horizontal ? 'landscape' : 'portrait'}; margin: 8mm; }
.fc-hojas { display: flex; flex-direction: column; align-items: center; gap: 8mm; padding: 8mm 0; }
.fc { width: ${horizontal ? 281 : 194}mm; box-sizing: border-box; background: #fff; color: #000; padding: 6mm;
  font: 8pt Arial, Helvetica, sans-serif; box-shadow: 0 1px 4px rgba(0,0,0,.25); }
.fc * { box-sizing: border-box; }
.fc h1 { font-size: 12pt; font-weight: 700; text-align: center; margin: 0 0 3mm; letter-spacing: 0.3pt; }
.fc .cab { display: grid; grid-template-columns: 1.15fr 1fr; border: 0.3mm solid #000; }
.fc .col { display: flex; flex-direction: column; min-width: 0; }
.fc .col + .col { border-left: 0.3mm solid #000; }
.fc .par { display: grid; grid-template-columns: 1fr 1fr; }
.fc .par > * + * { border-left: 0.2mm solid #000; }
.fc .caja { padding: 1mm 1.5mm; min-height: 9mm; min-width: 0; }
.fc .col > * + * { border-top: 0.2mm solid #000; }
.fc .crece { flex: 1 0 auto; }
.fc .l { font-size: 6.5pt; font-style: italic; display: block; margin-bottom: 0.6mm; }
.fc .v { font-weight: 700; text-transform: uppercase; white-space: pre-line; line-height: 1.3; overflow-wrap: anywhere; min-height: 3mm; }
.fc table { width: 100%; border-collapse: collapse; margin-top: 3mm; }
.fc thead { display: table-header-group; }
.fc tr { break-inside: avoid; page-break-inside: avoid; }
.fc th, .fc td { border: 0.2mm solid #000; padding: 0.8mm 1.2mm; vertical-align: top; text-align: left; }
.fc th { font-size: 7pt; background: #e5e7eb; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.fc td { text-transform: uppercase; }
.fc .n { text-align: right; white-space: nowrap; }
.fc .nw { white-space: nowrap; }
.fc .total td { font-weight: 700; }
.fc .vacio { text-align: center; padding: 5mm; text-transform: none; }
.fc .pie { break-inside: avoid; page-break-inside: avoid; margin-top: 3mm; }
.fc .pesos { display: grid; grid-template-columns: repeat(4, 1fr); border: 0.3mm solid #000; }
.fc .pesos > * + * { border-left: 0.2mm solid #000; }
.fc .firmas { display: grid; grid-template-columns: 1fr 1fr; border: 0.3mm solid #000; margin-top: 3mm; }
.fc .firmas > div { padding: 1mm 1.5mm; min-height: 24mm; }
.fc .firmas > * + * { border-left: 0.3mm solid #000; }
.fc .datos { display: grid; grid-template-columns: auto 1.3fr auto 1fr auto 1fr; gap: 1mm 2mm; margin-top: 3mm; align-items: baseline; }
.fc .datos .r { font-weight: 700; font-size: 7pt; white-space: nowrap; }
.fc .escribir { display: inline-block; min-width: 22mm; min-height: 3.5mm; outline: none; }
@media screen { .fc .escribir { background: #fef9c3; } }
/* El 0,5 mm: sin él, el borde derecho cae justo fuera de la hoja y no sale. */
@media print { .fc { box-shadow: none; width: calc(100% - 0.5mm); padding: 0; } .fc + .fc { break-before: page; page-break-before: always; } }
`;

/** Dato que el sistema no conoce: en blanco, se escribe sobre la hoja antes de imprimir (no se guarda). */
function Escribir({ etiqueta }: { etiqueta: string }) {
  return (
    <span className="escribir" contentEditable suppressContentEditableWarning role="textbox" aria-label={etiqueta} title="Se puede escribir antes de imprimir" />
  );
}

function Caja({ titulo, children, crece }: { titulo: string; children?: React.ReactNode; crece?: boolean }) {
  return (
    <div className={crece ? 'caja crece' : 'caja'}>
      <span className="l">{titulo}</span>
      <div className="v">{children}</div>
    </div>
  );
}

function SinRegistros({ columnas }: { columnas: number }) {
  return (
    <tr>
      <td className="vacio" colSpan={columnas}>
        Sin registros para esta selección
      </td>
    </tr>
  );
}

function Firmas({ d }: { d: FacturaComercial }) {
  return (
    <div className="firmas">
      <div>
        <span className="l">Name and title of person preparing invoice / Nombre y título de la persona que prepara la factura</span>
        <div className="v">
          <Escribir etiqueta="Persona que prepara la factura" />
        </div>
      </div>
      <div>
        <span className="l">Freight Forwarder / Agente de carga</span>
        <div className="v">{d.agenteCarga.join('\n')}</div>
      </div>
    </div>
  );
}

/** Espacios que llena la aduana de destino. La plantilla vieja de la master invoice también los trae (repMasterInvoiceFarm.xlt, fila 151). */
function CasillasAduana() {
  return (
    <div className="firmas">
      <div>
        <span className="l">Customs Use Only</span>
      </div>
      <div>
        <span className="l">USDA, APHIS, P.P.Q. Use Only</span>
      </div>
    </div>
  );
}

/** Factura de una finca (repFacturaUSA, repFacturaEuropa, repFacturaNANDINA): una hoja por guía hija. */
function Finca({ d, h }: { d: FacturaComercial; h: HojaFinca }) {
  const f = h.finca;
  return (
    <div className="fc">
      <h1>COMMERCIAL INVOICE</h1>
      <div className="cab">
        <div className="col">
          <Caja titulo="Grower Name & Address / Nombre y dirección del cultivo" crece>
            {[f.nombre, f.ruc && `RUC: ${f.ruc}`, ...f.direccion, f.telefono && `PHONE: ${f.telefono}`, f.ciudad].filter(Boolean).join('\n')}
          </Caja>
          <Caja titulo="Marketing Name / Nombre comercial">{f.alias}</Caja>
          <Caja titulo="Foreign Purchaser / Comprador extranjero" crece>
            {h.comprador.join('\n')}
          </Caja>
        </div>
        <div className="col">
          <div className="par">
            <Caja titulo="Farm Code">
              <Escribir etiqueta="Farm code" />
            </Caja>
            <Caja titulo="Date / Fecha">{d.fecha}</Caja>
          </div>
          <div className="par">
            <Caja titulo="Country Code">{d.codigoPais}</Caja>
            <Caja titulo="INVOICE No.">{h.factura || <Escribir etiqueta="Número de factura" />}</Caja>
          </div>
          <Caja titulo="MAWB No. / Guía aérea">{d.awb}</Caja>
          <Caja titulo="HAWB #">{h.hawb}</Caja>
          <Caja titulo="Carrier & Flight # / Línea aérea y vuelo" crece>
            {d.transporte}
          </Caja>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th className="n">Boxes (fulls)</th>
            <th className="n">PCS</th>
            <th>Description</th>
            <th>{d.formato.tituloArancel}</th>
            <th className="n">Stems</th>
            <th className="n">Bunches</th>
            <th className="n">Unit Price</th>
            <th className="n">Total</th>
          </tr>
        </thead>
        <tbody>
          {h.filas.length === 0 && <SinRegistros columnas={8} />}
          {h.filas.map((x, i) => (
            <tr key={i}>
              <td className="n">{nf2.format(x.fulls)}</td>
              <td className="n">{nf.format(x.piezas)}</td>
              <td>{x.descripcion}</td>
              <td className="nw">{x.arancel}</td>
              <td className="n">{x.tallos === null ? '' : nf.format(x.tallos)}</td>
              <td className="n">{x.ramos === null ? '' : nf.format(x.ramos)}</td>
              <td className="n">{x.precio === null ? '' : precio.format(x.precio)}</td>
              <td className="n">{nf2.format(x.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pie">
        <div className="pesos">
          <Caja titulo="TOTAL PIECES">{nf.format(h.totales.piezas)}</Caja>
          <Caja titulo="TOTAL VALUE / TOTAL VALOR">USD {nf2.format(h.totales.valor)}</Caja>
          <Caja titulo="NET WEIGHT (KG)">
            <Escribir etiqueta="Peso neto" />
          </Caja>
          <Caja titulo="GROSS WEIGHT (KG)">{nf.format(h.totales.kg)}</Caja>
        </div>
        <Firmas d={d} />
        {d.formato.casillasAduana && <CasillasAduana />}
      </div>
    </div>
  );
}

/** Con muchas guías hijas se escriben la primera, la última y cuántas son. */
const rangoHawb = (hs: string[]) => (hs.length <= 6 ? hs.join(', ') : `${hs[0]} … ${hs[hs.length - 1]} (${hs.length})`);

/** Master invoice (repMasterInvoiceFarm): una por guía, o una por marca en el formato por cliente. */
function Master({ d, h }: { d: FacturaComercial; h: HojaMaster }) {
  return (
    <div className="fc">
      <h1>COMMERCIAL MASTER INVOICE</h1>
      <div className="cab">
        <div className="col">
          <Caja titulo="Grower/Shipper Name & Address" crece>
            {d.embarcador.join('\n')}
          </Caja>
          <Caja titulo="Marketing Name" crece>
            {h.marketing.join('\n')}
          </Caja>
          <Caja titulo="Foreign Purchaser / Consignee" crece>
            {h.comprador.join('\n')}
          </Caja>
        </div>
        <div className="col">
          <Caja titulo="Date">{d.fecha}</Caja>
          <div className="par">
            <Caja titulo="Country Code">{d.codigoPais}</Caja>
            <Caja titulo="INVOICE No">
              <Escribir etiqueta="Número de factura" />
            </Caja>
          </div>
          <Caja titulo="AWB Number">{d.awb}</Caja>
          <Caja titulo="HOUSE AWB">{rangoHawb(h.hawbs)}</Caja>
          <Caja titulo="Carrier & Flight" crece>
            {d.transporte}
          </Caja>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th className="n">BOXES</th>
            <th className="n">PCS</th>
            <th>HTSUSA</th>
            <th>FARM</th>
            <th>FLOWER</th>
            <th className="n">STEMS</th>
            <th className="n">
              PRICE UNITARY
              <br />
              US DOLLARS
            </th>
            <th className="n">
              PRICE TOTAL
              <br />
              US DOLLARS
            </th>
          </tr>
        </thead>
        <tbody>
          {h.filas.length === 0 && <SinRegistros columnas={8} />}
          {h.filas.map((x, i) => (
            <tr key={i}>
              <td className="n">{nf2.format(x.fulls)}</td>
              <td className="n">{nf.format(x.piezas)}</td>
              <td className="nw">{x.arancel}</td>
              <td>{x.finca}</td>
              <td>{x.flor}</td>
              <td className="n">{nf.format(x.cantidad)}</td>
              <td className="n">{x.precio === null ? '' : precio.format(x.precio)}</td>
              <td className="n">{nf2.format(x.total)}</td>
            </tr>
          ))}
          <tr className="total">
            <td className="n">{nf2.format(h.totales.fulls)}</td>
            <td className="n">{nf.format(h.totales.piezas)}</td>
            <td colSpan={3}>TOTAL FULL BOXES</td>
            <td className="n">{nf.format(h.totales.cantidad)}</td>
            <td className="n">TOTAL USD</td>
            <td className="n">{nf2.format(h.totales.valor)}</td>
          </tr>
        </tbody>
      </table>
      <div className="pie">
        <div className="pesos" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <Caja titulo="GROSS WEIGHT">{nf.format(h.kg)} K</Caja>
          <Caja titulo="CHARGEABLE WEIGHT">{h.pesoCobrable === null ? '' : `${nf.format(h.pesoCobrable)} K`}</Caja>
        </div>
        <Firmas d={d} />
        <CasillasAduana />
      </div>
    </div>
  );
}

/** Master invoice con una fila por finca (comercial_master_invoice), horizontal. */
function Clientes({ d, h }: { d: FacturaComercial; h: HojaClientes }) {
  const { piezas, kg, valor } = h.totales;
  const datos: Array<[string, React.ReactNode]> = [
    ['CLIENTE:', h.cliente],
    ['PIEZAS:', nf.format(piezas)],
    ['WEIGHT KG:', nf.format(kg)],
    ['TELÉFONO:', h.telefono],
    ['PESO/PIEZA:', piezas > 0 ? nf2.format(kg / piezas) : ''],
    ['DESTINO:', d.destino],
    ['AWB#:', d.awb],
    ['FECHA EMBARQUE:', d.fecha],
    ['FECHA DE ARRIBO:', d.fechaArribo || <Escribir key="arribo" etiqueta="Fecha de arribo" />],
    ['AEROLÍNEA:', d.aerolinea],
    ['N° C.O. FORM A:', d.certificadoOrigen || <Escribir key="co" etiqueta="Número de certificado de origen" />],
    ['FYTO #:', <Escribir key="fyto" etiqueta="Número de fitosanitario" />],
  ];
  return (
    <div className="fc">
      <h1>COMMERCIAL MASTER INVOICE</h1>
      <div className="cab">
        <div className="col">
          <Caja titulo="SHIPPER (AGENCIA DE CARGA)">{d.agencia.nombre}</Caja>
          <Caja titulo="DIRECCIÓN AGENCIA DE CARGA">{[d.agencia.direccion, d.agencia.ciudad].filter(Boolean).join('\n')}</Caja>
        </div>
        <div className="col">
          <div className="par">
            <Caja titulo="# COMMERCIAL MASTER INVOICE">
              <Escribir etiqueta="Número de factura" />
            </Caja>
            <Caja titulo="FECHA COMMERCIAL INVOICE">{d.fecha}</Caja>
          </div>
          <div className="par crece">
            <Caja titulo="TELÉFONO">{d.agencia.telefono}</Caja>
            <Caja titulo="COUNTRY">ECUADOR</Caja>
          </div>
        </div>
      </div>
      <div className="datos">
        {datos.map(([rotulo, dato]) => [
          <span key={rotulo} className="r">
            {rotulo}
          </span>,
          <span key={`${rotulo}v`}>{dato}</span>,
        ])}
      </div>
      <table>
        <thead>
          <tr>
            <th>RAZÓN SOCIAL</th>
            <th># RUC</th>
            <th>DIRECCIÓN / TELÉFONO</th>
            <th>CF AGROCALIDAD</th>
            <th>HAWB</th>
            <th className="n">PIEZAS</th>
            <th className="n">PESO</th>
            <th># FACTURA FINCA</th>
            <th>FECHA FACTURA FINCA</th>
            <th className="n">VALOR USD</th>
          </tr>
        </thead>
        <tbody>
          {h.filas.length === 0 && <SinRegistros columnas={10} />}
          {h.filas.map((x, i) => (
            <tr key={i}>
              <td>{x.razonSocial}</td>
              <td className="nw">{x.ruc}</td>
              <td>{x.direccion}</td>
              <td className="nw">{x.agrocalidad}</td>
              <td className="nw">{x.hawb}</td>
              <td className="n">{nf.format(x.piezas)}</td>
              <td className="n">{nf.format(x.kg)}</td>
              <td>{x.factura}</td>
              <td className="nw">
                {x.fechaFactura ? (
                  x.fechaFactura.split(' / ').map((f) => <div key={f}>{f}</div>)
                ) : (
                  <Escribir etiqueta={`Fecha de la factura de ${x.razonSocial}, guía hija ${x.hawb}`} />
                )}
              </td>
              <td className="n">{nf2.format(x.valor)}</td>
            </tr>
          ))}
          <tr className="total">
            <td colSpan={5}>TOTAL</td>
            <td className="n">{nf.format(piezas)}</td>
            <td className="n">{nf.format(kg)}</td>
            <td colSpan={2} />
            <td className="n">{nf2.format(valor)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Las hojas de la factura según la forma del formato elegido. */
export function HojasFactura({ d }: { d: FacturaComercial }) {
  // La clave cambia con el formato: lo escrito a mano en una hoja no pasa a otra.
  return (
    <>
      {d.hojasFinca.map((h, i) => (
        <Finca key={`${d.formato.id}-${h.idGuiaHija ?? i}`} d={d} h={h} />
      ))}
      {d.hojasMaster.map((h, i) => (
        <Master key={`${d.formato.id}-${i}`} d={d} h={h} />
      ))}
      {d.hojasClientes.map((h, i) => (
        <Clientes key={`${d.formato.id}-${i}`} d={d} h={h} />
      ))}
    </>
  );
}

/**
 * Factura comercial de la guía (Coordinación › Imprimir › "Factura" del viejo).
 * El formato sale del maestro de destinos de factura y define la forma: por
 * finca, master invoice o una fila por finca. Los precios pueden ser los
 * estimados (tallos × precio del producto) o el valor real de las líneas.
 */
export function FacturaComercialImpresion({ id, guiaHija }: { id: number; guiaHija?: number }) {
  const [formato, setFormato] = useState<number | undefined>();
  const [valor, setValor] = useState<ValorFactura>('estimado');
  const { data: d, error, isLoading, isValidating } = useSWR(
    ['operacion/factura-comercial', id, formato, valor, guiaHija],
    () => documentosComercialesService.factura(id, { formato, valor, idGuiaHija: guiaHija }),
    // Mientras llega otro formato se ve el anterior, sin perder el selector.
    { keepPreviousData: true, revalidateOnFocus: false },
  );
  const alDia = !!d && !error && !(isValidating && (d.valor !== valor || (formato !== undefined && d.formato.id !== formato)));

  return (
    <HojaImpresion
      titulo={`Factura comercial${d ? ` · guía ${d.awb}` : ''}`}
      tituloPestana={tituloConGuia('Factura comercial', d?.awb)}
      volverA={`/operacion/coordinaciones/${id}`}
      opciones={
        d && (
          <>
            <TextField
              select
              size="small"
              label="Formato"
              value={formato ?? d.formato.id}
              onChange={(e) => setFormato(Number(e.target.value))}
              sx={{ minWidth: 240 }}
            >
              {d.formatos.map((f) => (
                <MenuItem key={f.id} value={f.id}>
                  {f.nombre}
                </MenuItem>
              ))}
            </TextField>
            <ToggleButtonGroup exclusive size="small" value={valor} onChange={(_, v: ValorFactura | null) => v && setValor(v)} aria-label="Valor">
              <ToggleButton value="estimado">Valor estimado</ToggleButton>
              <ToggleButton value="real">Valor real</ToggleButton>
            </ToggleButtonGroup>
          </>
        )
      }
      listo={alDia}
      error={error}
      cargando={isLoading && !d}
      mensajeError="No se pudo armar la factura comercial."
      aviso={d && d.avisos.length > 0 ? d.avisos.join(' ') : undefined}
      css={css(d?.formato.forma === 'CLIENTES')}
      clase="fc"
      horizontal={d?.formato.forma === 'CLIENTES'}
    >
      {d && !error && <HojasFactura d={d} />}
    </HojaImpresion>
  );
}
