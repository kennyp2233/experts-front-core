'use client';

import { createContext, useContext, useEffect } from 'react';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import { PrintOutlined as ImprimirIcon } from '@mui/icons-material';
import { getErrorMessage } from '@/shared/utils';
import { formatoAwb } from '../../utils/formato';

/**
 * Dentro de una impresión en lote (`LoteImpresion`) la barra la pone el lote:
 * cada hoja se dibuja sin la suya. `conOpciones` deja las opciones propias
 * sobre cada hoja; se quitan cuando cambian el papel (chocarían entre guías).
 */
export const EnLoteContext = createContext<{ conOpciones: boolean } | null>(null);

/** Título de pestaña con la guía: "Manifiesto 369-9783 3083" (sin la guía mientras carga). */
export const tituloConGuia = (documento: string, guia: string | null | undefined) =>
  guia ? `${documento} ${formatoAwb(guia)}` : documento;

/** Título de la pestaña, que es también el nombre que propone el navegador al guardar el PDF. En lote lo pone el lote. */
export function useTituloPestana(titulo: string) {
  const enLote = useContext(EnLoteContext) !== null;
  useEffect(() => {
    if (enLote) return;
    const anterior = document.title;
    document.title = titulo;
    return () => {
      document.title = anterior;
    };
  }, [enLote, titulo]);
}

/**
 * Cierra la pestaña. El navegador solo deja cerrar las que abrió el portal: si la
 * vista se abrió por enlace directo, lleva a `volverA`.
 */
export function BotonCerrar({ volverA }: { volverA: string }) {
  const cerrar = () => {
    window.close();
    window.setTimeout(() => {
      if (!window.closed) window.location.assign(volverA);
    }, 200);
  };
  return (
    <Button onClick={cerrar} sx={{ color: 'text.secondary' }}>
      Cerrar
    </Button>
  );
}

/**
 * Marco de una hoja para imprimir: barra fija (título, opciones, Imprimir,
 * Cerrar) que no sale en papel, el error o la carga, y la hoja centrada sobre
 * fondo gris. `clase` es la clase de la hoja que sí se imprime; `horizontal` le
 * dice al lote que esa hoja va apaisada (solo si el documento puede ir de las dos formas).
 */
export function HojaImpresion({
  titulo,
  tituloPestana,
  volverA,
  opciones,
  listo,
  error,
  cargando,
  mensajeError,
  aviso,
  css,
  clase,
  horizontal,
  children,
}: {
  titulo: React.ReactNode;
  /** Documento y guía: título de la pestaña y nombre del PDF. */
  tituloPestana: string;
  /** A dónde lleva Cerrar si la pestaña no se puede cerrar. */
  volverA: string;
  opciones?: React.ReactNode;
  listo: boolean;
  error?: unknown;
  cargando?: boolean;
  mensajeError: string;
  aviso?: React.ReactNode;
  css: string;
  clase: string;
  horizontal?: boolean;
  children?: React.ReactNode;
}) {
  const base = `
@media print {
  body * { visibility: hidden; }
  .${clase}-hojas, .${clase}-hojas * { visibility: visible; }
  .${clase}-hojas { padding: 0 !important; display: block !important; }
  .no-imprimir { display: none !important; }
  .hoja-raiz { min-height: 0 !important; background: #fff !important; }
}`;
  const lote = useContext(EnLoteContext);
  useTituloPestana(tituloPestana);
  const avisos = (margen: number) => (
    <>
      {aviso && (
        <Alert severity="info" sx={{ m: margen, mb: 0 }} className="no-imprimir">
          {aviso}
        </Alert>
      )}
      {Boolean(error) && (
        <Alert severity="error" sx={{ m: margen }} className="no-imprimir">
          {getErrorMessage(error, mensajeError)}
        </Alert>
      )}
    </>
  );
  if (lote) {
    return (
      <Box>
        <style>{css + base}</style>
        {lote.conOpciones && opciones && (
          <Stack className="no-imprimir lote-opciones" direction="row" spacing={2} useFlexGap flexWrap="wrap" justifyContent="center" sx={{ mt: 1 }}>
            {opciones}
          </Stack>
        )}
        {avisos(1)}
        {cargando && <CircularProgress sx={{ m: 4 }} />}
        {children && (
          <div className={`${clase}-hojas`} data-horizontal={horizontal || undefined}>
            {children}
          </div>
        )}
      </Box>
    );
  }
  return (
    <Box className="hoja-raiz" sx={{ bgcolor: '#e5e7eb', minHeight: '100vh' }}>
      <style>{css + base}</style>
      <Stack
        className="no-imprimir"
        direction="row"
        spacing={2}
        alignItems="center"
        useFlexGap
        flexWrap="wrap"
        sx={{ position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper', px: 3, py: 1.5, borderBottom: 1, borderColor: 'divider' }}
      >
        <Typography variant="subtitle1" fontWeight={600} sx={{ flex: 1 }}>
          {titulo}
        </Typography>
        {opciones}
        <Button variant="contained" startIcon={<ImprimirIcon />} disabled={!listo} onClick={() => window.print()}>
          Imprimir
        </Button>
        <BotonCerrar volverA={volverA} />
      </Stack>
      {avisos(3)}
      {cargando && <CircularProgress sx={{ m: 4 }} />}
      {children && <div className={`${clase}-hojas`}>{children}</div>}
    </Box>
  );
}
