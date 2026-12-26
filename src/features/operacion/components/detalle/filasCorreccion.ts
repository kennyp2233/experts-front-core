import type { CoordinacionDetalle } from '../../types/coordinacion';

/** Una fila del diálogo de facturas y notas. `kg`, `dae` y `registro` no se muestran: sirven para reconocerla. */
export interface FilaEdicion {
  idLinea: number;
  finca: string;
  producto: string;
  cajas: number;
  guiaHija: string;
  factura: string;
  nota: string;
  kg: number | null;
  dae: string | null;
  registro: string | null;
}

export const filasDe = (c: CoordinacionDetalle): FilaEdicion[] =>
  c.guias.flatMap((g) =>
    g.lineas.map((l) => ({
      idLinea: l.id,
      finca: g.finca ? g.finca.alias || g.finca.nombre : '',
      producto: l.producto?.nombre ?? l.codigoProducto ?? '',
      cajas: l.cantidadCajas,
      guiaHija: g.numeroGuiaHija,
      factura: l.factura && l.factura !== '0' ? l.factura : '',
      nota: l.nota ?? '',
      kg: l.pesoKg,
      dae: l.dae,
      registro: l.fechaRegistro,
    })),
  );

/** De lo más exacto a lo más flojo; la última solo vale si no hay otra fila igual. */
const HUELLAS: Array<{ de: (f: FilaEdicion) => unknown[]; unica?: boolean }> = [
  { de: (f) => [f.idLinea] },
  { de: (f) => [f.finca, f.producto, f.guiaHija, f.cajas, f.kg, f.dae, f.registro, f.factura, f.nota] },
  { de: (f) => [f.finca, f.producto, f.guiaHija, f.cajas, f.kg, f.dae] },
  { de: (f) => [f.finca, f.producto, f.guiaHija], unica: true },
];

/**
 * La guía se volvió a leer mientras se escribía (al regrabarla, las líneas
 * cambian de id): pasa lo escrito (`escritas` frente a `originales`) a las filas
 * nuevas que son la misma. Ante la duda no se adivina: se devuelve en `perdidas`.
 */
export function conservar(
  originales: FilaEdicion[],
  escritas: FilaEdicion[],
  nuevas: FilaEdicion[],
): { filas: FilaEdicion[]; perdidas: string[] } {
  const pareja = new Map<number, number>(); // índice nuevo → índice anterior
  const usadas = new Set<number>();
  for (const { de, unica } of HUELLAS) {
    const agrupar = (filas: FilaEdicion[], libre: (i: number) => boolean) => {
      const m = new Map<string, number[]>();
      filas.forEach((f, i) => {
        if (!libre(i)) return;
        const k = JSON.stringify(de(f));
        m.set(k, [...(m.get(k) ?? []), i]);
      });
      return m;
    };
    const antes = agrupar(originales, (i) => !usadas.has(i));
    for (const [k, ahora] of agrupar(nuevas, (i) => !pareja.has(i))) {
      const viejas = antes.get(k);
      // Varias filas idénticas se emparejan en orden, solo si siguen siendo las mismas.
      if (!viejas || viejas.length !== ahora.length || (unica && ahora.length !== 1)) continue;
      ahora.forEach((n, j) => {
        pareja.set(n, viejas[j]);
        usadas.add(viejas[j]);
      });
    }
  }

  const filas = nuevas.map((f, i) => {
    const j = pareja.get(i);
    if (j === undefined) return f;
    const o = originales[j];
    const e = escritas[j];
    return { ...f, factura: e.factura !== o.factura ? e.factura : f.factura, nota: e.nota !== o.nota ? e.nota : f.nota };
  });

  const perdidas = originales.flatMap((o, i) => {
    if (usadas.has(i)) return [];
    const e = escritas[i];
    const escrito = [
      e.factura !== o.factura ? `factura «${e.factura}»` : '',
      e.nota !== o.nota ? `nota «${e.nota}»` : '',
    ].filter(Boolean);
    return escrito.length ? [`${o.finca}, ${o.producto}, ${o.cajas} cajas (${escrito.join(', ')})`] : [];
  });
  return { filas, perdidas };
}
