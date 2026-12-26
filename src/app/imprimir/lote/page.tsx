import { LoteImpresion } from '@/features/operacion/components/impresion/LoteImpresion';

/** `docs` = varios documentos de cada guía; `doc` = uno solo. `guias` son los números de guía, en el orden de `ids`. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ doc?: string; docs?: string; ids?: string; guias?: string }>;
}) {
  const { doc, docs, ids, guias } = await searchParams;
  const numeros = (guias ?? '').split(',');
  const lista = new Map<number, string>();
  (ids ?? '').split(',').forEach((x, i) => {
    const id = Number(x);
    if (Number.isInteger(id) && id > 0 && !lista.has(id)) lista.set(id, numeros[i] ?? '');
  });
  return (
    <LoteImpresion
      docs={[...new Set((docs ?? doc ?? '').split(',').filter(Boolean))]}
      guias={[...lista].map(([id, numeroGuia]) => ({ id, numeroGuia }))}
    />
  );
}
