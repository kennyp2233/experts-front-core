'use client';

import { usePathname } from 'next/navigation';
import { Box, Typography } from '@mui/material';
import { useAuth } from '../../auth/hooks/useAuth.hook';
import { puedeVerRuta } from '../permisos';

/** Si el rol no puede ver la pantalla (según el menú), no se monta nada de ella. */
export default function SoloConPermiso({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();

  if (puedeVerRuta(pathname, user?.role)) return <>{children}</>;

  return (
    <Box sx={{ p: 4, textAlign: 'center' }}>
      <Typography variant="h6" component="h1" gutterBottom>
        No tienes acceso
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Esta pantalla es solo para administradores. Elige otra opción en el menú.
      </Typography>
    </Box>
  );
}
