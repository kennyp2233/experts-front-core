/**
 * Lectura de números escritos a mano. Coma o punto son decimales ("1,5" = "1.5");
 * "1.500" no se adivina (puede ser mil quinientos o uno y medio) y se pide
 * escribirlo sin punto. Lo que carga el sistema va con coma decimal, así que
 * nunca cae en esa duda.
 */
export function leerNumero(texto: string | null | undefined): { valor?: number; error?: string } {
  const s = (texto ?? '').replace(/\s/g, '');
  if (s === '') return {};

  // Un solo punto con tres dígitos detrás y algo distinto de 0 delante.
  if (/^(?!0+\.)\d{1,3}\.\d{3}$/.test(s)) {
    const n = Number(s.replace('.', ''));
    return { error: `¿${enPalabras(n)}? Escríbelo sin punto: ${n}` };
  }

  let limpio: string | null = null;
  // Miles sin duda posible: "1.500,50" y "12.345.678".
  if (/^[1-9]\d{0,2}((\.\d{3})+,\d+|(\.\d{3}){2,})$/.test(s)) limpio = s.replace(/\./g, '').replace(',', '.');
  else if (/^(\d+([.,]\d*)?|[.,]\d+)$/.test(s)) limpio = s.replace(',', '.');

  const valor = limpio === null ? NaN : Number(limpio);
  return Number.isFinite(valor) ? { valor } : { error: 'No es un número' };
}

const HASTA_29 = [
  '', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece',
  'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós',
  'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve',
];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = [
  '', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos',
  'ochocientos', 'novecientos',
];

/** 1 a 999. */
function hastaMil(n: number): string {
  if (n === 100) return 'cien';
  const resto = n % 100;
  const fin = resto < 30 ? HASTA_29[resto] : DECENAS[Math.floor(resto / 10)] + (resto % 10 ? ` y ${HASTA_29[resto % 10]}` : '');
  return [CENTENAS[Math.floor(n / 100)], fin].filter(Boolean).join(' ');
}

/** 1000 a 999999, que es lo que puede salir de un número con un solo punto de miles. */
function enPalabras(n: number): string {
  const miles = Math.floor(n / 1000);
  // "veintiún mil", "treinta y un mil".
  const antes = miles === 1 ? '' : `${hastaMil(miles).replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un')} `;
  const frase = `${antes}mil ${n % 1000 ? hastaMil(n % 1000) : ''}`.trim();
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}
