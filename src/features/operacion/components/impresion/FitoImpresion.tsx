'use client';

import { useState } from 'react';
import { Alert, Box, MenuItem, TextField } from '@mui/material';
import useSWR from 'swr';
import api from '@/shared/services/api';
import { HojaImpresion, tituloConGuia } from './BarraImpresion';

type ModoFito = 'finca' | 'agencia' | 'plantaciones';

interface HojaFito {
  exportador: { nombre: string; direccion: string };
  lugarOrigen: string;
  piezas: number;
  tallos: number;
  productos: Array<{ nombre: string; tallos: number }>;
  botanicos: string[];
}

/** `GET /operacion/fito-impreso/:id` */
interface Fito {
  modo: ModoFito;
  awb: string | null;
  paisDestino: string;
  puntoEntrada: string;
  destinatario: { nombre: string; direccion: string };
  leyenda: string;
  tallosEstimados: boolean;
  informacionAdicional: string;
  lugar: string;
  fecha: string;
  hojas: HojaFito[];
  anexo: Array<{ finca: string; piezas: number; tallos: number; botanicos: string[] }> | null;
}

const MODOS: Array<{ valor: ModoFito; etiqueta: string }> = [
  { valor: 'finca', etiqueta: 'Por finca' },
  { valor: 'agencia', etiqueta: 'Consolidado por agencia' },
  { valor: 'plantaciones', etiqueta: 'Consolidado por plantaciones' },
];

const CSS = `
@page { size: A4; margin: 8mm; }
.fito-hojas { display: flex; flex-direction: column; align-items: center; gap: 8mm; padding: 8mm 0; }
.fito { width: 194mm; min-height: 277mm; box-sizing: border-box; background: #fff; color: #000; padding: 6mm;
  font: 8.5pt Arial, Helvetica, sans-serif; box-shadow: 0 1px 4px rgba(0,0,0,.25); }
.fito * { box-sizing: border-box; }
.fito .marco { border: 0.3mm solid #000; }
.fito .r { display: grid; grid-template-columns: 1fr 1fr; border-bottom: 0.3mm solid #000; }
.fito .r.una { grid-template-columns: 1fr; }
.fito .r.tres { grid-template-columns: 1fr 1fr 1fr; }
.fito .r:last-child { border-bottom: none; }
.fito .c { padding: 1.2mm 1.8mm; border-right: 0.3mm solid #000; min-width: 0; min-height: 13mm; overflow-wrap: anywhere; }
.fito .c:last-child { border-right: none; }
.fito .l { display: block; font-size: 7pt; margin-bottom: 1mm; }
.fito .l i { display: block; color: #444; }
.fito .v { font-weight: 700; text-transform: uppercase; }
.fito .texto { white-space: pre-line; font-weight: 700; }
.fito .seccion { min-height: 0; font-weight: 700; background: #e5e7eb; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.fito .certifica { min-height: 0; font-size: 7pt; text-align: justify; }
.fito .certifica i { display: block; margin-top: 1mm; color: #444; }
.fito table { width: 100%; border-collapse: collapse; }
.fito thead { display: table-header-group; }
.fito tr { break-inside: avoid; page-break-inside: avoid; }
.fito th, .fito td { border: 0.2mm solid #000; padding: 1mm 1.5mm; text-align: left; vertical-align: top; }
.fito td { text-transform: uppercase; }
.fito .n { text-align: right; white-space: nowrap; }
.fito .total td { font-weight: 700; }
.fito h2 { font-size: 11pt; text-align: center; margin: 0 0 1mm; text-transform: uppercase; }
.fito .sub { text-align: center; margin-bottom: 4mm; }
@media print {
  /* El 0,5 mm: sin él, el borde derecho cae justo fuera de la hoja y no sale. */
  .fito { box-shadow: none; width: calc(100% - 0.5mm); min-height: 0; padding: 0; break-after: page; page-break-after: always; }
  .fito:last-child { break-after: auto; page-break-after: auto; }
}
`;

const nf = new Intl.NumberFormat('en-US');

function Casilla({ es, en, children }: { es: string; en: string; children?: React.ReactNode }) {
  return (
    <div className="c">
      <span className="l">
        {es}
        <i>{en}</i>
      </span>
      <div className="v">{children}</div>
    </div>
  );
}

function Formulario({ d, h, leyenda }: { d: Fito; h: HojaFito; leyenda: string }) {
  return (
    <div className="fito">
      <div className="marco">
        <div className="r">
          <div className="c">
            <b>Organización de Protección Fitosanitaria de Ecuador</b>
            <div>
              <i>Plant Protection Organization of Ecuador</i>
            </div>
          </div>
          <div className="c">
            <b>A: Organización de Protección Fitosanitaria de</b>
            <div>
              <i>TO: Plant Protection Organization of</i>
            </div>
            <div className="v" style={{ fontSize: '11pt', marginTop: '1mm' }}>{d.paisDestino}</div>
          </div>
        </div>
        <div className="r una">
          <div className="c seccion">I. Descripción del envío / Description of consignment</div>
        </div>
        <div className="r">
          <Casilla es="1. Nombre y dirección del exportador" en="Name and address of exporter">
            {h.exportador.nombre || 'Sin registros para esta selección'}
            <div>{h.exportador.direccion}</div>
          </Casilla>
          <Casilla es="2. Nombre y dirección declarados del destinatario" en="Declared name and address of consignee">
            {d.destinatario.nombre}
            <div>{d.destinatario.direccion}</div>
          </Casilla>
        </div>
        <div className="r">
          <Casilla es="3. Lugar de origen" en="Place of origin">{h.lugarOrigen}</Casilla>
          <Casilla es="4. Medios de transporte declarados" en="Declared means of conveyance">
            VIA AEREA AWB {d.awb}
          </Casilla>
        </div>
        <div className="r">
          <Casilla es="5. Punto de entrada declarado" en="Declared point of entry">{d.puntoEntrada}</Casilla>
          <Casilla es="6. Marcas distintivas" en="Distinguishing marks">LAS DEL EXPORTADOR</Casilla>
        </div>
        <div className="r">
          <Casilla es="7. Número y descripción de los bultos" en="Number and description of packages">
            {nf.format(h.piezas)} {h.piezas === 1 ? 'PIEZA' : 'PIEZAS'}
          </Casilla>
          <Casilla es="8. Cantidad declarada y nombre del producto" en="Name of produce and quantity declared">
            {h.productos.map((p) => `${p.tallos} TALLOS DE ${p.nombre}`).join(', ')}
          </Casilla>
        </div>
        <div className="r una">
          <Casilla es="9. Nombre botánico de las plantas" en="Botanical name of plants">
            <span style={{ fontStyle: 'italic', textTransform: 'none' }}>{h.botanicos.join(', ')}</span>
          </Casilla>
        </div>
        <div className="r una">
          <div className="c certifica">
            Por la presente se certifica que las plantas, productos vegetales u otros artículos reglamentados descritos aquí se han
            inspeccionado y/o sometido a ensayo de acuerdo con los procedimientos oficiales adecuados y se considera que están libres de
            las plagas cuarentenarias especificadas por la parte contratante importadora y que cumplen los requisitos fitosanitarios
            vigentes de la parte contratante importadora, incluidos los relativos a las plagas no cuarentenarias reglamentadas.
            <i>
              This is to certify that the plants, plant products or other regulated articles described herein have been inspected and/or
              tested according to appropriate official procedures and are considered to be free from the quarantine pests specified by
              the importing contracting party and to conform with the current phytosanitary requirements of the importing contracting
              party, including those for regulated non-quarantine pests.
            </i>
          </div>
        </div>
        <div className="r una">
          <div className="c seccion">II. Declaración adicional / Additional declaration</div>
        </div>
        <div className="r una">
          <div className="c texto" style={{ minHeight: '30mm' }}>{leyenda}</div>
        </div>
        <div className="r una">
          <div className="c seccion">III. Tratamiento de desinfestación y/o desinfección / Disinfestation and/or disinfection treatment</div>
        </div>
        <div className="r">
          <Casilla es="10. Fecha" en="Date">NINGUNO</Casilla>
          <Casilla es="11. Tratamiento" en="Treatment">NINGUNO</Casilla>
        </div>
        <div className="r tres">
          <Casilla es="12. Producto químico (ingrediente activo)" en="Chemical (active ingredient)">NINGUNO</Casilla>
          <Casilla es="13. Duración y temperatura" en="Duration and temperature">NINGUNO</Casilla>
          <Casilla es="14. Concentración" en="Concentration">NINGUNO</Casilla>
        </div>
        <div className="r">
          <Casilla es="15. Información adicional" en="Additional information">{d.informacionAdicional}</Casilla>
          <Casilla es="Nombre y funcionario autorizado" en="Name of authorized officer" />
        </div>
        <div className="r tres">
          <Casilla es="Lugar de expedición" en="Place of issue">{d.lugar}</Casilla>
          <Casilla es="Fecha" en="Date">{d.fecha}</Casilla>
          <Casilla es="Firma" en="Signature" />
        </div>
      </div>
    </div>
  );
}

function Anexo({ d }: { d: Fito }) {
  const filas = d.anexo ?? [];
  return (
    <div className="fito">
      <h2>Anexo de fincas</h2>
      <div className="sub">
        AWB {d.awb} · {d.paisDestino} · {d.fecha}
      </div>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Finca</th>
            <th className="n">Piezas</th>
            <th className="n">Tallos</th>
            <th>Nombre botánico</th>
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 && (
            <tr>
              <td colSpan={5}>Sin registros para esta selección</td>
            </tr>
          )}
          {filas.map((f, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td>{f.finca}</td>
              <td className="n">{nf.format(f.piezas)}</td>
              <td className="n">{nf.format(f.tallos)}</td>
              <td style={{ fontStyle: 'italic', textTransform: 'none' }}>{f.botanicos.join(', ')}</td>
            </tr>
          ))}
          <tr className="total">
            <td colSpan={2}>TOTAL</td>
            <td className="n">{nf.format(filas.reduce((s, f) => s + f.piezas, 0))}</td>
            <td className="n">{nf.format(filas.reduce((s, f) => s + f.tallos, 0))}</td>
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/**
 * Formulario fitosanitario de la guía (FITO OTROS.xlt del viejo), bilingüe y con
 * las mismas casillas. La declaración adicional sale de la leyenda del destino y
 * se puede cambiar antes de imprimir; no se guarda. Sin sellos ni logotipos.
 */
export function FitoImpresion({ id }: { id: number }) {
  const [modo, setModo] = useState<ModoFito>('finca');
  /** null = sin tocar: vale la leyenda del destino. */
  const [editada, setEditada] = useState<string | null>(null);
  const { data: d, error, isLoading } = useSWR<Fito>(
    ['operacion/fito-impreso', id, modo],
    async () => (await api.get(`/operacion/fito-impreso/${id}`, { params: { modo } })).data,
  );
  const leyenda = editada ?? d?.leyenda ?? '';

  return (
    <HojaImpresion
      titulo={`FITO${d ? ` · guía ${d.awb ?? ''}` : ''}`}
      tituloPestana={tituloConGuia('FITO', d?.awb)}
      volverA={`/operacion/coordinaciones/${id}`}
      opciones={
        <TextField select size="small" label="FITO" value={modo} onChange={(e) => setModo(e.target.value as ModoFito)} sx={{ minWidth: 250 }}>
          {MODOS.map((m) => (
            <MenuItem key={m.valor} value={m.valor}>
              {m.etiqueta}
            </MenuItem>
          ))}
        </TextField>
      }
      listo={!!d}
      error={error}
      cargando={isLoading}
      mensajeError="No se pudo armar el FITO."
      css={CSS}
      clase="fito"
    >
      {d && (
        <>
          <Box className="no-imprimir" sx={{ width: '194mm', maxWidth: '100%' }}>
            {!d.leyenda && (
              <Alert severity="warning" sx={{ mb: 1.5 }}>
                Este destino no tiene leyenda; se puede cargar en Maestros → Destinos.
              </Alert>
            )}
            {d.tallosEstimados && (
              <Alert severity="info" sx={{ mb: 1.5 }}>
                Hay líneas sin tallos: se calcularon a partir de los fulls.
              </Alert>
            )}
            <TextField
              label="II. Declaración adicional"
              value={leyenda}
              onChange={(e) => setEditada(e.target.value)}
              helperText="Se puede cambiar antes de imprimir; no se guarda."
              size="small"
              fullWidth
              multiline
              minRows={3}
              sx={{ bgcolor: 'background.paper' }}
            />
          </Box>
          {d.hojas.map((h, i) => (
            <Formulario key={i} d={d} h={h} leyenda={leyenda} />
          ))}
          {d.anexo && <Anexo d={d} />}
        </>
      )}
    </HojaImpresion>
  );
}
