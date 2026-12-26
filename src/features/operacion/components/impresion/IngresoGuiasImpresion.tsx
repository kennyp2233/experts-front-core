'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { useAuth } from '@/features/auth';
import { formatDate } from '@/shared/utils';
import { useIngreso } from '../../hooks/useStockGuias';
import { reportesCobroService } from '../../services/reportes-cobro.service';
import type { EstadoIngreso, GuiaDeIngreso } from '../../types/coordinacion';
import { formatoAwb, nombreCorto, textoIngreso } from '../../utils/formato';
import { HojaImpresion } from './BarraImpresion';

/** Filas por hoja: caben con la cabecera y el pie en un A4 vertical. */
const FILAS_POR_HOJA = 44;

const ESTADO_DOCUMENTO: Record<EstadoIngreso, string> = {
  ANULADO: 'ANULADO',
  INGRESADO: 'INGRESADO',
  GUIAS_COORDINADAS: 'GUIAS COORDINADAS',
  CANCELADO: 'CANCELADO',
};

/** Como los rótulos del reporte viejo ("ACTIVA" es la guía libre). */
const estadoGuia = (g: GuiaDeIngreso): string =>
  g.estado === 'INGRESADA' ? 'ACTIVA' : (g.estado ?? '');

/** "COO-0012345": la coordinación que usó la guía. */
const relacionado = (g: GuiaDeIngreso) => (g.coordinacion ? `COO-${String(g.coordinacion.numero).padStart(7, '0')}` : '');

const CSS = `
@page { size: A4 portrait; margin: 10mm; }
.ig-hojas { display: flex; flex-direction: column; align-items: center; gap: 6mm; padding: 8mm 0; }
.ig { width: 190mm; min-height: 275mm; box-sizing: border-box; display: flex; flex-direction: column; background: #fff; color: #000;
  padding: 6mm; font: 9pt Arial, Helvetica, sans-serif; box-shadow: 0 1px 4px rgba(0,0,0,.25); }
.ig * { box-sizing: border-box; }
.ig .emp { font-weight: 700; font-size: 10pt; }
.ig h1 { font-size: 13pt; text-align: center; margin: 2mm 0 4mm; }
.ig .cab { display: grid; grid-template-columns: 30mm 1fr 30mm 1fr; gap: 1mm 2mm; margin-bottom: 4mm; }
.ig .cab b { font-size: 8pt; }
.ig table { width: 100%; border-collapse: collapse; }
.ig th, .ig td { border-bottom: 0.2mm solid #999; padding: 0.7mm 1.5mm; text-align: left; white-space: nowrap; }
.ig th { border: 0.2mm solid #000; font-size: 8pt; background: #e5e7eb; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.ig .pie { margin-top: auto; display: flex; justify-content: space-between; gap: 4mm; padding-top: 3mm; font-size: 7.5pt; }
@media print {
  .ig { box-shadow: none; width: auto; padding: 0; min-height: 270mm; break-after: page; page-break-after: always; }
  .ig:last-child { break-after: auto; page-break-after: auto; }
}
`;

/**
 * Ingreso de guías impreso (repCoorGuias del sistema viejo): documento, fecha,
 * referencia, estado y aerolínea; una fila por guía con su estado y la
 * coordinación que la usó; al pie página, fecha y hora de impresión y usuario.
 */
export function IngresoGuiasImpresion({ id }: { id: number }) {
  const { ingreso: i, error, isLoading } = useIngreso(id);
  const { data: empresa } = useSWR('operacion/reportes-cobro/empresa', () => reportesCobroService.empresa(), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const { user } = useAuth();
  const [impreso] = useState(() => new Date().toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' }));
  const usuario = user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username : '';

  const guias = i?.guias ?? [];
  const hojas = Array.from({ length: Math.max(1, Math.ceil(guias.length / FILAS_POR_HOJA)) }, (_, n) =>
    guias.slice(n * FILAS_POR_HOJA, (n + 1) * FILAS_POR_HOJA),
  );

  return (
    <HojaImpresion
      titulo={`Ingreso de guías${i ? ` ${textoIngreso(i.numero)}` : ''}`}
      tituloPestana={`Ingreso de guías${i ? ` ${textoIngreso(i.numero)}` : ''}`}
      volverA={`/operacion/guias/ingresos/${id}`}
      listo={!!i}
      error={error}
      cargando={isLoading}
      mensajeError="No se pudo cargar el ingreso de guías."
      css={CSS}
      clase="ig"
    >
      {i &&
        hojas.map((filas, n) => (
          <div className="ig" key={n}>
            <div className="emp">{empresa?.nombre}</div>
            <h1>INGRESO DE GUIAS</h1>
            <div className="cab">
              <b>DOCUMENTO:</b>
              <span>{textoIngreso(i.numero)}</span>
              <b>FECHA:</b>
              <span>{formatDate(i.fecha, '')}</span>
              <b>REFERENCIA:</b>
              <span>{i.referencia ?? ''}</span>
              <b>ESTADO:</b>
              <span>{i.estado ? ESTADO_DOCUMENTO[i.estado] : ''}</span>
              <b>AEROLINEA:</b>
              <span>{i.aerolinea ? nombreCorto(i.aerolinea) : ''}</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th>NUMERO DE GUIA</th>
                  <th>ESTADO</th>
                  <th>DOCUMENTO RELACIONADO</th>
                </tr>
              </thead>
              <tbody>
                {filas.length === 0 && (
                  <tr>
                    <td colSpan={3}>Sin registros para esta selección</td>
                  </tr>
                )}
                {filas.map((g) => (
                  <tr key={g.id}>
                    <td>{formatoAwb(g.numero)}</td>
                    <td>{estadoGuia(g)}</td>
                    <td>{relacionado(g)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pie">
              <span>
                Pág.: {n + 1} de {hojas.length}
              </span>
              <span>
                Fecha/Hora Impresión: {impreso}
                {usuario ? ` · Usuario: ${usuario.toUpperCase()}` : ''}
              </span>
            </div>
          </div>
        ))}
    </HojaImpresion>
  );
}
