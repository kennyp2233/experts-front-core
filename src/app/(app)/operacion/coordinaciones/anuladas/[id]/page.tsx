import { CoordinacionAnuladaPage } from '@/features/operacion/components/CoordinacionAnuladaPage';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CoordinacionAnuladaPage id={Number(id)} />;
}
