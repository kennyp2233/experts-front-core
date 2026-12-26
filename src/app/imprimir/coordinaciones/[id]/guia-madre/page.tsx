import { GuiaMadreImpresion } from '@/features/operacion/components/impresion/GuiaMadreImpresion';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ formato?: string }>;
}) {
  const { id } = await params;
  const { formato } = await searchParams;
  return <GuiaMadreImpresion id={Number(id)} formatoInicial={formato === 'papel' ? 'papel' : 'blanca'} />;
}
