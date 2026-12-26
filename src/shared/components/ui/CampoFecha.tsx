'use client';

import React, { useEffect, useRef, useState } from 'react';
import { TextField, type TextFieldProps } from '@mui/material';

export type CampoFechaProps = Omit<TextFieldProps, 'type' | 'value' | 'defaultValue' | 'onChange'> & {
  /** "YYYY-MM-DD" o vacío. */
  value: string;
  onChange: (valorISO: string) => void;
  /** Deja borrar la fecha; sin esto, al vaciarla vuelve la que estaba. */
  permiteVacio?: boolean;
};

const fechaValida = (v: string) => {
  const anio = /^(\d{4})-\d{2}-\d{2}$/.exec(v)?.[1];
  return !!anio && Number(anio) >= 2000 && Number(anio) <= 2100;
};

/** Teclas con las que se escribe dentro del campo. */
const esDeEscritura = (tecla: string) => /^(\d|Arrow(Up|Down)|Page(Up|Down)|Backspace|Delete|Home|End)$/.test(tecla);

/**
 * Campo de fecha que no estorba al escribir: mientras se teclea, el navegador
 * pasa por años como 0002 o 0202. Lo tecleado se queda aquí y se avisa al salir
 * del campo o con Enter; lo elegido en el calendario, enseguida.
 */
export function CampoFecha({ value, onChange, permiteVacio, onBlur, onKeyDown, onMouseDown, ...props }: CampoFechaProps) {
  const [texto, setTexto] = useState(value);
  const [previo, setPrevio] = useState(value);
  // Si la fecha cambia desde fuera, manda la de fuera.
  if (value !== previo) {
    setPrevio(value);
    setTexto(value);
  }
  // Lo último avisado: Enter y luego salir del campo no avisan dos veces.
  const avisado = useRef(value);
  useEffect(() => {
    avisado.current = value;
  }, [value]);
  // true: el último cambio viene del teclado y no del calendario.
  const tecleando = useRef(false);

  const avisar = (v: string) => {
    if (v === avisado.current) return;
    avisado.current = v;
    onChange(v);
  };

  /** Avisa lo que hay en el campo; si está a medias o no sirve, vuelve la fecha anterior. */
  const aplicar = (input: HTMLInputElement) => {
    const v = input.value;
    // Una fecha a medias también se lee como vacía: no cuenta como borrarla.
    if (fechaValida(v) || (permiteVacio && v === '' && !input.validity.badInput)) {
      avisar(v);
      return;
    }
    input.value = value;
    setTexto(value);
  };

  return (
    <TextField
      {...props}
      type="date"
      value={texto}
      onChange={(e) => {
        const v = e.target.value;
        setTexto(v);
        if (!tecleando.current && (fechaValida(v) || (permiteVacio && v === ''))) avisar(v);
      }}
      onBlur={(e) => {
        // Al cambiar de ventana el campo sigue siendo el activo: no se toca lo que está a medias.
        if (e.target !== document.activeElement) {
          aplicar(e.target as HTMLInputElement);
          tecleando.current = false;
        }
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        const input = e.target;
        if (input instanceof HTMLInputElement) {
          if (e.key === 'Enter') aplicar(input);
          // Atajos como Ctrl+S o F3: que la pantalla ya tenga la fecha escrita.
          else if ((e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) && fechaValida(input.value)) avisar(input.value);

          // Enter, espacio o Alt+flecha abren el calendario.
          if (e.altKey || e.key === 'Enter' || e.key === ' ') tecleando.current = false;
          else if (esDeEscritura(e.key)) tecleando.current = true;
        }
        onKeyDown?.(e);
      }}
      onMouseDown={(e) => {
        tecleando.current = false;
        onMouseDown?.(e);
      }}
    />
  );
}
