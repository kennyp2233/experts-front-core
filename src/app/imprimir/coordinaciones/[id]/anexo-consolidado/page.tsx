import { AnexoConsolidadoImpresion } from '@/features/operacion/components/impresion/AnexoConsolidadoImpresion';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AnexoConsolidadoImpresion id={Number(id)} />;
}
