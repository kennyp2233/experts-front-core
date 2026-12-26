import { FacturaComercialImpresion } from '@/features/operacion/components/impresion/FacturaComercialImpresion';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ guiaHija?: string }>;
}) {
  const { id } = await params;
  const { guiaHija } = await searchParams;
  return <FacturaComercialImpresion id={Number(id)} guiaHija={guiaHija ? Number(guiaHija) : undefined} />;
}
