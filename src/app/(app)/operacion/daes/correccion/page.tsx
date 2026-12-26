import { Suspense } from 'react';
import { CorreccionDaePage } from '@/features/operacion/components/daes/CorreccionDaePage';

export default function Page() {
  return (
    <Suspense>
      <CorreccionDaePage />
    </Suspense>
  );
}
