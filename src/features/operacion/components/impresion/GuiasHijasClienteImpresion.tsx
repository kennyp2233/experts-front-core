'use client';

import useSWR from 'swr';
import { documentosComercialesService, type GuiasHijasCliente } from '../../services/documentos-comerciales.service';
import { HojaImpresion, tituloConGuia } from './BarraImpresion';

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

// La misma House Air Waybill de las guías hijas por finca (A4, hoja blanca). Sin
// alto fijo: la relación de fincas puede seguir en otra página.
const CSS = `
@page { size: A4; margin: 8mm; }
.hc-hojas { display: flex; flex-direction: column; align-items: center; gap: 8mm; padding: 8mm 0; }
.hc { width: 194mm; box-sizing: border-box; background: #fff; color: #000; font: 9pt Arial, Helvetica, sans-serif;
  box-shadow: 0 1px 4px rgba(0,0,0,.25); }
.hc * { box-sizing: border-box; }
.hc .guia { border: 0.4mm solid #000; }
.hc .r { display: grid; border-bottom: 0.3mm solid #000; break-inside: avoid; }
.hc .r:last-child { border-bottom: none; }
.hc .c { border-right: 0.3mm solid #000; padding: 1mm 1.5mm; min-width: 0; overflow: hidden; }
.hc .c:last-child { border-right: none; }
.hc .l { font-size: 6.5pt; font-style: italic; display: block; margin-bottom: 0.6mm; }
.hc .v { font-weight: 700; text-transform: uppercase; line-height: 1.25; white-space: pre-line; overflow-wrap: anywhere; }
.hc .grande { font-size: 15pt; font-weight: 700; }
.hc .centro { text-align: center; }
.hc .der { text-align: right; }
.hc table { width: 100%; border-collapse: collapse; margin-top: 4mm; font-size: 8pt; }
.hc thead { display: table-header-group; }
.hc tr { break-inside: avoid; page-break-inside: avoid; }
.hc th, .hc td { border: 0.2mm solid #000; padding: 0.8mm 1.2mm; text-align: left; vertical-align: top; }
.hc th { font-size: 7pt; background: #e5e7eb; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.hc td { text-transform: uppercase; }
.hc .n { text-align: right; white-space: nowrap; }
.hc .nw { white-space: nowrap; }
.hc .total td { font-weight: 700; }
.hc .vacio { text-align: center; padding: 5mm; text-transform: none; }
/* El 0,5 mm: sin él, el borde derecho cae justo fuera de la hoja y no sale. */
@media print { .hc { box-shadow: none; width: calc(100% - 0.5mm); } .hc + .hc { break-before: page; page-break-before: always; } }
`;

const CARGA = '18mm 24mm 8mm 24mm 24mm 28mm 1fr';

/** Una hoja: la guía a nombre de la marca y, debajo, la relación de sus fincas. */
export function HojaHijaCliente({ d, g }: { d: GuiasHijasCliente; g: GuiasHijasCliente['guias'][number] }) {
  const vacio = { hasta: null, por: null };
  const tramos = [...d.tramos, vacio, vacio, vacio].slice(0, 3);
  const { empresa } = d;
  return (
    <div className="hc">
      <div className="guia">
        <div className="r" style={{ gridTemplateColumns: '18mm 1fr 1fr' }}>
          <div className="c v centro" style={{ fontSize: '12pt' }}>{d.origen.codigo}</div>
          <div className="c grande">{d.numero}</div>
          <div className="c grande der">{d.numero}</div>
        </div>
        <div className="r" style={{ gridTemplateColumns: '1fr 1fr', minHeight: '26mm' }}>
          <div className="c">
            <span className="l">Shipper&apos;s Name and Address</span>
            <div className="v">{d.embarcador.join('\n')}</div>
          </div>
          <div className="c">
            <span className="l">Not Negotiable</span>
            <div style={{ fontWeight: 700, fontStyle: 'italic' }}>AIR WAYBILL</div>
            <div style={{ fontSize: '16pt', fontWeight: 700, fontStyle: 'italic', marginTop: '2mm' }}>House Air Waybill</div>
            <div style={{ fontSize: '11pt', fontWeight: 700, fontStyle: 'italic' }}>{empresa.nombre}</div>
          </div>
        </div>
        <div className="r" style={{ gridTemplateColumns: '1fr 1fr', minHeight: '24mm' }}>
          <div className="c">
            <span className="l">Consignee&apos;s Name and Address</span>
            <div className="v">{g.consignatario.join('\n')}</div>
          </div>
          <div className="c">
            <span className="l">Accounting Information</span>
            <div className="v">{g.notify.length ? `PLS. NOTIFY TO:\n${g.notify.join('\n')}` : ''}</div>
          </div>
        </div>
        <div className="r" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div className="c">
            <span className="l">Issuing Carrier&apos;s Agent Name and City</span>
            <div className="v">
              {[empresa.nombre, empresa.ruc && `RUC ${empresa.ruc}`, empresa.direccion, [empresa.ciudad, empresa.pais].filter(Boolean).join(' ')]
                .filter(Boolean)
                .join('\n')}
            </div>
          </div>
          <div className="c">
            <span className="l">Airport of Departure (Addr. of First Carrier) and Requested Routing</span>
            <div className="v">{d.origen.aeropuerto}</div>
          </div>
        </div>
        <div className="r" style={{ gridTemplateColumns: '14mm 1fr 14mm 14mm 14mm 14mm 16mm 14mm' }}>
          <div className="c"><span className="l">To</span><div className="v">{tramos[0].hasta ?? ''}</div></div>
          <div className="c"><span className="l">By First Carrier</span><div className="v">{d.aerolinea}</div></div>
          <div className="c"><span className="l">To</span><div className="v">{tramos[1].hasta ?? ''}</div></div>
          <div className="c"><span className="l">By</span><div className="v">{tramos[1].por ?? ''}</div></div>
          <div className="c"><span className="l">To</span><div className="v">{tramos[2].hasta ?? ''}</div></div>
          <div className="c"><span className="l">By</span><div className="v">{tramos[2].por ?? ''}</div></div>
          <div className="c"><span className="l">Currency</span><div className="v">USD</div></div>
          <div className="c"><span className="l">CHGS</span><div className="v">{d.pago}</div></div>
        </div>
        <div className="r" style={{ gridTemplateColumns: '1fr 1fr 40mm' }}>
          <div className="c"><span className="l">Airport of Destination</span><div className="v">{d.destino.aeropuerto ?? d.destino.codigo ?? ''}</div></div>
          <div className="c"><span className="l">Requested Flight / Date</span><div className="v">{[d.vuelo, d.fecha].filter(Boolean).join(' / ')}</div></div>
          <div className="c"><span className="l">Amount of Insurance</span><div className="v">NIL</div></div>
        </div>
        <div className="r" style={{ gridTemplateColumns: '1fr' }}>
          <div className="c">
            <span className="l">Handling Information</span>
            <div className="v" style={{ fontWeight: 400 }}>
              {[`MAWB: ${d.numero}`, `FULL BXS: ${nf.format(g.fulls)}`, d.manifiesto && `MANIFIESTO: ${d.manifiesto}`].filter(Boolean).join('\n')}
            </div>
          </div>
        </div>
        <div className="r" style={{ gridTemplateColumns: CARGA }}>
          {['No. of Pieces', 'Gross Weight', 'kg lb', 'Chargeable Weight', 'Rate / Charge', 'Total', 'Nature and Quantity of Goods'].map((t) => (
            <div key={t} className="c centro"><span className="l">{t}</span></div>
          ))}
        </div>
        <div className="r" style={{ gridTemplateColumns: CARGA, minHeight: '24mm' }}>
          <div className="c v centro">{nf.format(g.piezas)}</div>
          <div className="c v centro">{nf.format(g.kg)}</div>
          <div className="c v centro">K</div>
          <div className="c" />
          <div className="c" />
          <div className="c v centro">AS AGREED</div>
          <div className="c v centro">{[g.productos.join(', '), 'FRESH FLOWERS', 'PERISHABLES', 'ATTACHED DOCUMENTS'].filter(Boolean).join('\n')}</div>
        </div>
        <div className="r" style={{ gridTemplateColumns: '1fr 1fr 1.3fr', minHeight: '16mm' }}>
          <div className="c"><div className="v">{d.fecha}</div><span className="l">Executed on (date)</span></div>
          <div className="c"><div className="v">{d.lugar}</div><span className="l">at (place)</span></div>
          <div className="c"><div className="v">{empresa.nombre}</div><span className="l">Signature of Issuing Carrier or its Agent</span></div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>HAWB</th>
            <th>FINCA Y RUC</th>
            <th>DIRECCIÓN Y TELÉFONO</th>
            <th>PRODUCTO</th>
            <th className="n">PIEZAS</th>
            <th className="n">KG</th>
          </tr>
        </thead>
        <tbody>
          {g.filas.length === 0 && (
            <tr>
              <td className="vacio" colSpan={6}>
                Sin registros para esta selección
              </td>
            </tr>
          )}
          {g.filas.map((f, i) => (
            <tr key={i}>
              <td className="nw">{f.hawb}</td>
              <td>
                {f.finca}
                {f.ruc && <div>RUC: {f.ruc}</div>}
              </td>
              <td>
                {f.direccion}
                {f.telefono && <div>PHONE: {f.telefono}</div>}
              </td>
              <td>{f.producto}</td>
              <td className="n">{nf.format(f.piezas)}</td>
              <td className="n">{nf.format(f.kg)}</td>
            </tr>
          ))}
          <tr className="total">
            <td colSpan={4}>TOTAL</td>
            <td className="n">{nf.format(g.piezas)}</td>
            <td className="n">{nf.format(g.kg)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/**
 * Guía hija a nombre del cliente (Coordinación › Imprimir › "Guía Hija a nombre
 * del Cliente" del viejo, repCoordina1): una House Air Waybill por marca, con la
 * agencia como embarcador y la relación de fincas debajo. Lleva el número de la
 * guía madre.
 */
export function GuiasHijasClienteImpresion({ id }: { id: number }) {
  const { data: d, error, isLoading } = useSWR(['operacion/guias-hijas-cliente', id], () => documentosComercialesService.guiasHijasCliente(id));
  return (
    <HojaImpresion
      titulo={`Guía hija a nombre del cliente${d ? ` · guía ${d.numero}` : ''}`}
      tituloPestana={tituloConGuia('Guía hija a nombre del cliente', d?.numero)}
      volverA={`/operacion/coordinaciones/${id}`}
      listo={!!d}
      error={error}
      cargando={isLoading && !d}
      mensajeError="No se pudo armar la guía hija a nombre del cliente."
      css={CSS}
      clase="hc"
    >
      {d?.guias.map((g, i) => (
        <HojaHijaCliente key={i} d={d} g={g} />
      ))}
    </HojaImpresion>
  );
}
