'use client';

import useSWR from 'swr';
import { documentosComercialesService, type AnexoConsolidado } from '../../services/documentos-comerciales.service';
import { HojaImpresion, tituloConGuia } from './BarraImpresion';

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CSS = `
@page { size: A4 portrait; margin: 10mm; }
.ac-hojas { display: flex; justify-content: center; padding: 8mm 0; }
.ac { width: 190mm; box-sizing: border-box; background: #fff; color: #000; padding: 6mm; font: 8.5pt Arial, Helvetica, sans-serif;
  box-shadow: 0 1px 4px rgba(0,0,0,.25); }
.ac * { box-sizing: border-box; }
.ac h1 { font-size: 13pt; font-weight: 700; text-align: center; margin: 0 0 2mm; }
.ac .fecha { font-weight: 700; margin-bottom: 3mm; }
.ac section + section { margin-top: 8mm; }
.ac .cab { display: grid; grid-template-columns: 1.2fr 1fr; border: 0.3mm solid #000; break-inside: avoid; break-after: avoid; }
.ac .cab > * { padding: 1.5mm 2mm; }
.ac .cab > * + * { border-left: 0.3mm solid #000; }
.ac .l { font-size: 7pt; font-weight: 700; display: block; margin-bottom: 0.8mm; }
.ac .v { text-transform: uppercase; white-space: pre-line; line-height: 1.3; }
.ac dl { display: grid; grid-template-columns: 20mm 1fr; gap: 0.8mm 2mm; margin: 0; align-content: start; }
.ac dt { font-weight: 700; }
.ac dd { margin: 0; text-transform: uppercase; }
.ac table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-top: 3mm; }
.ac thead { display: table-header-group; }
.ac tr { break-inside: avoid; page-break-inside: avoid; }
.ac th, .ac td { overflow-wrap: anywhere; border: 0.2mm solid #000; padding: 0.8mm 1.2mm; text-align: left; vertical-align: top; }
.ac th { font-size: 7pt; background: #e5e7eb; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.ac td { text-transform: uppercase; }
.ac .n { text-align: right; white-space: nowrap; }
.ac .total td { font-weight: 700; }
.ac .vacio { text-align: center; padding: 5mm; text-transform: none; }
@media print { .ac { box-shadow: none; width: auto; padding: 0; } }
`;

/** Anchos fijos: las columnas de todas las marcas quedan alineadas. */
const Columnas = () => (
  <colgroup>
    <col style={{ width: '9mm' }} />
    <col />
    <col style={{ width: '42mm' }} />
    <col style={{ width: '28mm' }} />
    <col style={{ width: '15mm' }} />
    <col style={{ width: '19mm' }} />
    <col style={{ width: '19mm' }} />
  </colgroup>
);

/** La hoja del anexo: una sección por marca, con su subtotal, y el total de la guía. */
export function HojaAnexo({ d }: { d: AnexoConsolidado }) {
  return (
    <div className="ac">
      <h1>CONSOLIDATED MANIFEST</h1>
      <div className="fecha">{d.fecha}</div>
      {d.marcas.map((m, i) => (
        <section key={i}>
          <div className="cab">
            <div>
              <span className="l">CONSIGNEE NAME &amp; ADDRESS</span>
              <div className="v">{m.consignatario.join('\n')}</div>
            </div>
            <dl>
              <dt>ORIGEN:</dt>
              <dd>{d.origen}</dd>
              <dt>DESTINY:</dt>
              <dd>{d.destino}</dd>
              <dt>AIRLINE:</dt>
              <dd>{d.aerolinea}</dd>
              <dt>AWB:</dt>
              <dd>{d.awb}</dd>
            </dl>
          </div>
          <table>
            <Columnas />
            <thead>
              <tr>
                <th className="n">#</th>
                <th>EXPORTER</th>
                <th>ITEM</th>
                <th>HTPS #</th>
                <th className="n">PCS</th>
                <th className="n">FULL BOX</th>
                <th className="n">KG.</th>
              </tr>
            </thead>
            <tbody>
              {m.filas.length === 0 && (
                <tr>
                  <td className="vacio" colSpan={7}>
                    Sin registros para esta selección
                  </td>
                </tr>
              )}
              {m.filas.map((f, j) => (
                <tr key={j}>
                  <td className="n">{j + 1}</td>
                  <td>{f.exportador}</td>
                  <td>{f.producto}</td>
                  <td>{f.arancel}</td>
                  <td className="n">{f.piezas === null ? '' : nf.format(f.piezas)}</td>
                  <td className="n">{f.fulls === null ? '' : nf2.format(f.fulls)}</td>
                  <td className="n">{f.kg === null ? '' : nf.format(f.kg)}</td>
                </tr>
              ))}
              <tr className="total">
                <td colSpan={4} className="n">
                  {d.marcas.length > 1 ? `SUBTOTAL ${m.marca}` : 'TOTALES'}
                </td>
                <td className="n">{nf.format(m.totales.piezas)}</td>
                <td className="n">{nf2.format(m.totales.fulls)}</td>
                <td className="n">{nf.format(m.totales.kg)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      ))}
      {d.marcas.length > 1 && (
        <table>
          <Columnas />
          <tbody>
            <tr className="total">
              <td colSpan={4} className="n">
                TOTALES
              </td>
              <td className="n">{nf.format(d.totales.piezas)}</td>
              <td className="n">{nf2.format(d.totales.fulls)}</td>
              <td className="n">{nf.format(d.totales.kg)}</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  );
}

/**
 * Anexo consolidado por marca, como repManifiestoConsolidadoLAN.xlt del viejo
 * (Coordinación › Imprimir › "Anexo"): por cada marca su consignatario y las
 * fincas y productos con código arancelario, piezas, fulls y kilos.
 */
export function AnexoConsolidadoImpresion({ id }: { id: number }) {
  const { data: d, error, isLoading } = useSWR(['operacion/anexo-consolidado', id], () => documentosComercialesService.anexoConsolidado(id));
  return (
    <HojaImpresion
      titulo={`Anexo consolidado${d ? ` · guía ${d.awb}` : ''}`}
      tituloPestana={tituloConGuia('Anexo consolidado', d?.awb)}
      volverA={`/operacion/coordinaciones/${id}`}
      listo={!!d}
      error={error}
      cargando={isLoading && !d}
      mensajeError="No se pudo armar el anexo consolidado."
      css={CSS}
      clase="ac"
    >
      {d && <HojaAnexo d={d} />}
    </HojaImpresion>
  );
}
