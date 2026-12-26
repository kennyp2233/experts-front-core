import { FitoImpresion } from '@/features/operacion/components/impresion/FitoImpresion';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FitoImpresion id={Number(id)} />;
}
