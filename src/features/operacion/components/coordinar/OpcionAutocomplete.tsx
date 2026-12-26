'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { Autocomplete, Box, TextField, Typography } from '@mui/material';
import { operacionService } from '../../services/operacion.service';
import type { Opcion, TipoOpcion } from '../../types/coordinacion';

interface Props {
  tipo: TipoOpcion;
  label: string;
  value: number | null;
  onChange: (id: number | null, opcion: Opcion | null) => void;
  required?: boolean;
  error?: boolean;
  helperText?: string;
  size?: 'small' | 'medium';
  disabled?: boolean;
  placeholder?: string;
  /** Muestra el código antes del nombre (ej. "AMS · Amsterdam"). */
  conCodigo?: boolean;
  /** Sin etiqueta visible (dentro de una tabla); `label` queda como aria-label. */
  sinEtiqueta?: boolean;
  /** Sin la flecha ni la X, para que se lea el nombre en una columna angosta (se abre con un clic y se vacía borrando). */
  compacto?: boolean;
  /** Id del input (para llevar la pantalla hasta el campo). */
  id?: string;
  /** Debajo del campo, el detalle de la opción elegida (p. ej. el cliente de la marca). */
  mostrarDetalle?: boolean;
  /** Qué decir cuando la búsqueda no trae nada (default "Sin resultados"). */
  sinResultados?: React.ReactNode | ((buscado: string) => React.ReactNode);
  /** Arranca con el cursor aquí (en un diálogo). */
  autoFocus?: boolean;
  /** Solo guías: las libres de esta aerolínea (como el combo del sistema viejo). */
  idAerolinea?: number | null;
  /** Opciones que van primero, en su propio grupo y en este orden (p. ej. los productos de la finca). */
  primero?: { titulo: string; ids: number[]; resto: string };
}

/** Las props de la opción sin su `key` (MUI la arma con la etiqueta; se usa el id). */
const sinKey = <T extends object>(props: T): Omit<T, 'key'> => {
  const resto = { ...props } as T & { key?: unknown };
  delete resto.key;
  return resto;
};

const etiqueta = (o: Opcion, conCodigo: boolean) => (conCodigo && o.codigo ? `${o.codigo} · ${o.nombre}` : o.nombre);

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();

/** La opción contiene lo escrito (sin mirar tildes, espacios ni guiones: "11763846" encuentra "369-1176 3846"). */
const contiene = (o: Opcion, buscado: string) =>
  sinTildes(buscado) !== '' && [o.nombre, o.codigo, o.detalle].some((x) => x && sinTildes(x).includes(sinTildes(buscado)));

/**
 * Buscador de datos maestros activos (GET /operacion/opciones/:tipo). Busca
 * mientras se escribe (300 ms) y, si llega un id ya elegido (al editar), trae
 * esa opción para mostrar su nombre.
 *
 * Teclado: al escribir queda marcada la primera opción, y Enter o Tab la eligen
 * (en el combo del viejo, escribir y salir ya elegía). Sin escribir nada no se
 * marca ni se elige ninguna: pasar por un campo opcional no lo llena.
 */
export function OpcionAutocomplete({
  tipo,
  label,
  value,
  onChange,
  required,
  error,
  helperText,
  size = 'small',
  disabled,
  placeholder,
  conCodigo = false,
  sinEtiqueta = false,
  compacto = false,
  id,
  mostrarDetalle = false,
  sinResultados = 'Sin resultados',
  autoFocus,
  idAerolinea,
  primero,
}: Props) {
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  const [elegida, setElegida] = useState<Opcion | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(texto), 300);
    return () => clearTimeout(t);
  }, [texto]);

  const { data: opciones, isLoading } = useSWR(
    disabled ? null : ['operacion/opciones', tipo, q, idAerolinea ?? null],
    () => operacionService.opciones(tipo, q, undefined, idAerolinea),
    { keepPreviousData: true, revalidateOnFocus: false },
  );

  // Opción del id recibido desde afuera (editar / sugerencias).
  const faltante = value !== null && elegida?.id !== value;
  const { data: porId } = useSWR(
    faltante ? ['operacion/opciones', tipo, 'id', value] : null,
    () => operacionService.opciones(tipo, '', [value!]),
    { revalidateOnFocus: false },
  );
  const actual = value === null ? null : elegida?.id === value ? elegida : (porId?.find((o) => o.id === value) ?? null);

  // Llegó una propuesta con el cursor en el campo: queda seleccionada, para que lo que se escriba la reemplace.
  const campo = useRef<HTMLInputElement>(null);
  const propuesto = actual && elegida?.id !== actual.id ? actual.id : null;
  useEffect(() => {
    if (propuesto === null || document.activeElement !== campo.current) return;
    const t = setTimeout(() => {
      if (document.activeElement === campo.current) campo.current?.select();
    }, 0);
    return () => clearTimeout(t);
  }, [propuesto]);

  const idsPrimero = primero?.ids.length ? primero.ids : null;
  const { data: opcionesPrimero } = useSWR(
    idsPrimero && !disabled ? ['operacion/opciones', tipo, 'primero', idsPrimero.join(',')] : null,
    () => operacionService.opciones(tipo, '', idsPrimero!, undefined, 100),
    { revalidateOnFocus: false },
  );

  // Mientras llega la respuesta de lo último escrito se ve la lista anterior: de ella solo vale lo que coincide.
  const pendiente = texto !== '' && (texto !== q || isLoading);
  const { lista, visibles, delGrupo } = useMemo(() => {
    const encontradas = opciones ?? [];
    const deLaFinca = (idsPrimero ?? [])
      .map((i) => opcionesPrimero?.find((o) => o.id === i))
      .filter((o): o is Opcion => !!o);
    const grupo = new Set(deLaFinca.map((o) => o.id));
    const todas = [...deLaFinca, ...encontradas.filter((o) => !grupo.has(o.id))];
    const halladas = new Set(encontradas.map((o) => o.id));
    const ver = new Set(
      todas.filter((o) => texto === '' || contiene(o, texto) || (!pendiente && halladas.has(o.id))).map((o) => o.id),
    );
    // La elegida va siempre en la lista (la pide MUI), pero al buscar otra no se muestra si no coincide.
    if (actual && !todas.some((o) => o.id === actual.id)) {
      todas.splice(deLaFinca.length, 0, actual);
      if (texto === '') ver.add(actual.id);
    }
    return { lista: todas, visibles: ver, delGrupo: grupo };
  }, [opciones, opcionesPrimero, idsPrimero, texto, pendiente, actual]);

  return (
    <Autocomplete
      id={id}
      size={size}
      fullWidth
      options={lista}
      value={actual}
      loading={isLoading || pendiente}
      loadingText="Buscando…"
      disabled={disabled}
      {...(compacto
        ? {
            forcePopupIcon: false,
            slotProps: { clearIndicator: { sx: { display: 'none' } } },
            sx: { '&&& .MuiOutlinedInput-root': { pr: 0.5 } },
          }
        : {})}
      filterOptions={(xs) => xs.filter((o) => visibles.has(o.id))}
      groupBy={primero && delGrupo.size ? (o) => (delGrupo.has(o.id) ? primero.titulo : primero.resto) : undefined}
      autoHighlight={texto !== ''}
      autoSelect={texto !== ''}
      onKeyDown={(e) => {
        // Enter con algo escrito y nada que elegir todavía: se queda en el campo en vez de perderlo.
        if (e.key === 'Enter' && texto !== '' && visibles.size === 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onChange={(_, o) => {
        setTexto('');
        setElegida(o);
        onChange(o?.id ?? null, o);
      }}
      onInputChange={(_, v, reason) => {
        setTexto(reason === 'input' ? v : '');
      }}
      getOptionLabel={(o) => etiqueta(o, conCodigo)}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      noOptionsText={
        q || tipo === 'guias' ? (typeof sinResultados === 'function' ? sinResultados(q) : sinResultados) : 'Escribe para buscar'
      }
      // Clave por id: dos opciones pueden llamarse igual (p. ej. agencias con el mismo nombre).
      renderOption={(props, o) => (
        <Box component="li" {...sinKey(props)} key={o.id}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" noWrap>
              {etiqueta(o, conCodigo)}
            </Typography>
            {(o.detalle || (!conCodigo && o.codigo)) && (
              <Typography variant="caption" color="text.secondary" noWrap component="div">
                {[!conCodigo ? o.codigo : null, o.detalle].filter(Boolean).join(' · ')}
              </Typography>
            )}
          </Box>
        </Box>
      )}
      renderInput={(p) => (
        <TextField
          {...p}
          label={sinEtiqueta ? undefined : label}
          required={required}
          autoFocus={autoFocus}
          inputRef={campo}
          error={error}
          helperText={helperText ?? (mostrarDetalle && actual?.detalle ? actual.detalle : undefined)}
          placeholder={sinEtiqueta ? (placeholder ?? label) : placeholder}
          // `data-buscando`: hay algo escrito sin elegir (lo mira `useAtajos` antes de grabar).
          inputProps={{ ...p.inputProps, 'aria-label': label, ...(texto !== '' ? { 'data-buscando': '' } : {}) }}
        />
      )}
    />
  );
}
