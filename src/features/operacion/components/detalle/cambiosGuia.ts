import type { CoordinacionDetalle } from '../../types/coordinacion';
import { kg, nombreCorto, plural, tarifa, usd } from '../../utils/formato';
import { formatDate } from '@/shared/utils';

/** Lo que identifica la carga de una guía en una línea: "3 guías hijas · 6 cajas · 120 kg · peso cobrable 120 kg". */
export const resumenGuia = (c: CoordinacionDetalle): string =>
  [
    plural(c.guias.length, 'guía hija', 'guías hijas'),
    plural(c.totalCajas ?? 0, 'caja'),
    kg(c.totalKgs ?? 0),
    c.pesoCobrable ? `peso cobrable ${kg(c.pesoCobrable)}` : 'sin peso cobrable',
  ].join(' · ');

interface CargaFinca {
  nombre: string;
  cajas: number;
  /** Cajas que cargó la propia finca por su portal. */
  propias: number;
  kgs: number;
  daes: string;
}

function porFinca(c: CoordinacionDetalle): Map<number, CargaFinca> {
  const m = new Map<number, CargaFinca>();
  for (const g of c.guias) {
    const id = g.finca?.id ?? 0;
    const x = m.get(id) ?? { nombre: g.finca ? nombreCorto(g.finca) : 'Una finca', cajas: 0, propias: 0, kgs: 0, daes: '' };
    for (const l of g.lineas) {
      x.cajas += l.cantidadCajas;
      if (l.origen === 'E') x.propias += l.cantidadCajas;
      x.kgs += l.pesoKg ?? 0;
      if (l.dae && !x.daes.split(' ').includes(l.dae)) x.daes = [...x.daes.split(' ').filter(Boolean), l.dae].sort().join(' ');
    }
    m.set(id, x);
  }
  return m;
}

const VACIA: CargaFinca = { nombre: '', cajas: 0, propias: 0, kgs: 0, daes: '' };

/**
 * Lo que cambió entre lo que la persona veía y lo que hay ahora, en frases. Se
 * compara por finca: al regrabar, las líneas cambian de id. Vacío = es la misma
 * versión.
 */
export function cambiosGuia(antes: CoordinacionDetalle, ahora: CoordinacionDetalle): string[] {
  if (antes.version === ahora.version) return [];
  const out: string[] = [];
  const a = porFinca(antes);
  const b = porFinca(ahora);
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(id) ?? VACIA;
    const y = b.get(id) ?? VACIA;
    const nombre = y.nombre || x.nombre;
    const mas = y.cajas - x.cajas;
    if (mas > 0 && y.propias - x.propias === mas) out.push(`La finca ${nombre} cargó ${plural(mas, 'caja')}.`);
    else if (!b.has(id)) out.push(`Ya no está ${nombre} (tenía ${plural(x.cajas, 'caja')}).`);
    else if (mas !== 0) out.push(`${nombre}: antes ${plural(x.cajas, 'caja')}, ahora ${y.cajas}.`);
    else if (Math.abs(y.kgs - x.kgs) > 0.005) out.push(`${nombre}: antes ${kg(x.kgs)}, ahora ${kg(y.kgs)}.`);
    if (a.has(id) && b.has(id) && x.daes !== y.daes) out.push(`Cambió la DAE de ${nombre}.`);
  }
  const normal = (c: CoordinacionDetalle) => c.liquidaciones.find((l) => l.tipo === 'NORMAL');
  const cliente = (c: CoordinacionDetalle) => (c.corteExtra ? c.liquidaciones.find((l) => l.tipo === 'CORTE_EXTRA') : undefined);
  const dato = (rotulo: string, x: string, y: string) => {
    if (x !== y) out.push(`${rotulo}: antes ${x}, ahora ${y}.`);
  };
  dato('Fecha de vuelo', formatDate(antes.fechaVuelo), formatDate(ahora.fechaVuelo));
  dato('Peso cobrable', kg(antes.pesoCobrable), kg(ahora.pesoCobrable));
  dato('Tarifa', tarifa(normal(antes)?.tarifa), tarifa(normal(ahora)?.tarifa));
  dato('Total de la guía madre', usd(normal(antes)?.resumen.total), usd(normal(ahora)?.resumen.total));
  dato('Cobro al cliente', usd(cliente(antes)?.resumen.total), usd(cliente(ahora)?.resumen.total));
  // Otra cosa (nota, factura, vuelo…): no se detalla, pero se avisa que alguien la grabó.
  return out.length ? out : ['Alguien más la grabó, sin cambiar cajas, kilos ni valores.'];
}
