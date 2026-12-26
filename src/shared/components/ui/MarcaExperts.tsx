'use client';

import { Box } from '@mui/material';

/**
 * Marca de Experts para barras y menús: un cuadro naranja con la "E". El color
 * de la marca vive aquí y en la acción principal, no en barras enteras.
 */
export function MarcaExperts({ size = 32 }: { size?: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: 1,
        // El naranja del logo, fijo: el del tema es más oscuro para que se lean los botones.
        bgcolor: '#FF6B35',
        color: '#FFFFFF',
        display: 'grid',
        placeItems: 'center',
        fontWeight: 700,
        fontSize: size * 0.5,
        lineHeight: 1,
      }}
    >
      E
    </Box>
  );
}
