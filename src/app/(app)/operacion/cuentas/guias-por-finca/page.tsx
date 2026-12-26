import { Suspense } from 'react';
import { GuiasPorFincaPage } from '@/features/operacion/components/cuentas/GuiasPorFincaPage';

export default function Page() {
  // Los filtros viven en la URL (useSearchParams): requiere un límite de Suspense.
  return (
    <Suspense fallback={null}>
      <GuiasPorFincaPage />
    </Suspense>
  );
}
