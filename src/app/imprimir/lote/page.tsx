import { LoteImpresion } from '@/features/operacion/components/impresion/LoteImpresion';

export default async function Page({ searchParams }: { searchParams: Promise<{ doc?: string; ids?: string }> }) {
  const { doc, ids } = await searchParams;
  const lista = [...new Set((ids ?? '').split(',').map(Number))].filter((n) => Number.isInteger(n) && n > 0);
  return <LoteImpresion doc={doc ?? ''} ids={lista} />;
}
