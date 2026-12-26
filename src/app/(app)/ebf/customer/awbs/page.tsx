'use client';

import { AppPage } from '@/shared/components/ui';
import { CustomerAwbsListPage, EbfClienteHealthBadge } from '../../../../../features/ebf';

export default function EbfCustomerAwbsPage() {
  return (
    <AppPage
      title="AWBs en EBF"
      subtitle="Guías aéreas de la cuenta cliente en el portal EBF, filtradas por fecha de salida (ETD). Solo consulta."
      actions={<EbfClienteHealthBadge />}
    >
      <CustomerAwbsListPage />
    </AppPage>
  );
}
