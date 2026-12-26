import { GuiasHijasClienteImpresion } from '@/features/operacion/components/impresion/GuiasHijasClienteImpresion';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GuiasHijasClienteImpresion id={Number(id)} />;
}
