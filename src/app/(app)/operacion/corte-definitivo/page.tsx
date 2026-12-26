import { CorteDefinitivoPage } from '@/features/operacion/components/corte/CorteDefinitivoPage';

export default function Page() {
  // Solo ADMIN: lo controla (app)/layout con los roles del menú.
  return <CorteDefinitivoPage />;
}
