import { IngresoGuiasImpresion } from '@/features/operacion/components/impresion/IngresoGuiasImpresion';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IngresoGuiasImpresion id={Number(id)} />;
}
