import type { TransferirLineasDto } from '../../types/coordinacion';

/** Lo que se pide pasar de una línea a otra guía. */
export interface ParteLinea {
  idLinea: number;
  cajasLinea: number;
  kgLinea: number | null;
  cajas: number | undefined;
  kg: number | undefined;
}

/** Kilos que tocan a `cajas` de las `total` de la línea (2 decimales). */
export function proporcional(kg: number | null, cajas: number | undefined, total: number): number | null {
  if (kg === null || cajas === undefined) return null;
  if (total === 0 || cajas === total) return kg;
  return Math.round(((kg * cajas) / total) * 100) / 100;
}

const esEntera = (p: ParteLinea) => p.cajas === p.cajasLinea;

/** Qué está mal en lo escrito para una línea; null si está bien. */
export function problemaParte(p: ParteLinea): string | null {
  if (p.cajasLinea === 0) return null;
  if (p.cajas === undefined || !Number.isInteger(p.cajas) || p.cajas < 1) return 'Escribe las cajas';
  if (p.cajas > p.cajasLinea) return `Tiene ${p.cajasLinea}`;
  if (esEntera(p) || !p.kgLinea) return null;
  if (p.kg === undefined || p.kg <= 0) return 'Faltan los kg';
  // Quedan cajas en esta guía: no se pueden quedar sin kilos.
  return p.kg >= p.kgLinea ? `Menos de ${p.kgLinea} kg` : null;
}

/** Las que pasan completas y las que pasan en parte (fulls y tallos los reparte el servidor según las cajas). */
export function repartirPedido(partes: ParteLinea[]): Pick<TransferirLineasDto, 'idsLinea' | 'parciales'> {
  const parciales = partes
    .filter((p) => !esEntera(p))
    .map((p) => ({ idLinea: p.idLinea, cajas: p.cajas!, ...(p.kg !== undefined ? { pesoKg: p.kg } : {}) }));
  return { idsLinea: partes.filter(esEntera).map((p) => p.idLinea), ...(parciales.length ? { parciales } : {}) };
}
