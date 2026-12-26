'use client';

import React, { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';

interface Opciones {
  /** Hay datos escritos que se perderían al cerrar. */
  hayCambios: boolean;
  onCerrar: () => void;
}

/**
 * Para diálogos con datos escritos: `intentarCerrar` va en el `onClose` del
 * diálogo y en Cancelar y la X; `dialogo` se dibuja junto a él. Con cambios, un
 * clic afuera no hace nada y lo demás pregunta antes de cerrar.
 */
export function useConfirmarDescarte({ hayCambios, onCerrar }: Opciones) {
  const [preguntando, setPreguntando] = useState(false);

  /** `motivo` es el que da el Dialog de MUI en `onClose`. */
  const intentarCerrar = (_evento?: unknown, motivo?: string) => {
    if (!hayCambios) onCerrar();
    else if (motivo !== 'backdropClick') setPreguntando(true);
  };

  const dialogo = (
    <Dialog open={preguntando} onClose={() => setPreguntando(false)} maxWidth="xs" fullWidth>
      <DialogTitle>¿Descartar lo escrito?</DialogTitle>
      <DialogContent>
        <DialogContentText>Todavía no se grabó.</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={() => setPreguntando(false)} autoFocus>
          Seguir escribiendo
        </Button>
        <Button
          color="error"
          onClick={() => {
            setPreguntando(false);
            onCerrar();
          }}
        >
          Descartar
        </Button>
      </DialogActions>
    </Dialog>
  );

  return { intentarCerrar, dialogo };
}
