'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { object, string, ValidationError } from 'yup';
import { useConfirmarDescarte } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { getErrorMessage } from '@/shared/utils';
import { operacionService } from '../../services/operacion.service';
import type { CoordinacionDetalle, VueloManifiestoDto } from '../../types/coordinacion';
import { formatoAwb } from '../../utils/formato';
import { vueloDesdeDetalle, vueloDto, type VueloForm } from '../coordinar/formulario';
import { conservar, filasDe, type FilaEdicion } from './filasCorreccion';

const esquemaVuelo = object({
  vuelo: string().trim().max(20, 'Hasta 20 letras.'),
  salida: string(),
  llegada: string().test('despues', 'Llega antes de salir.', (v, ctx) => {
    const { salida } = ctx.parent as VueloForm;
    return !v || !salida || v >= salida;
  }),
  numeroManifiesto: string().matches(/^\d{0,6}$/, 'Son hasta 6 dígitos.'),
  secuencial: string().matches(/^\d{0,5}$/, 'Son hasta 5 dígitos.'),
  tipoManifiesto: string().trim().max(3, 'Son hasta 3 letras.'),
});

const CAMPO_DTO: Record<keyof VueloForm, keyof VueloManifiestoDto> = {
  vuelo: 'vuelo',
  salida: 'salida',
  llegada: 'llegada',
  numeroManifiesto: 'numeroManifiesto',
  secuencial: 'secuencial',
  tipoManifiesto: 'tipo',
};

/** Solo lo que cambió: lo que no se manda queda como estaba y `null` lo borra. */
function cambiosVuelo(v: VueloForm, o: VueloForm): VueloManifiestoDto | undefined {
  const dto = vueloDto(v) ?? {};
  const campos = (Object.keys(CAMPO_DTO) as Array<keyof VueloForm>).filter((k) => v[k] !== o[k]);
  if (!campos.length) return undefined;
  return Object.fromEntries(campos.map((k) => [CAMPO_DTO[k], dto[CAMPO_DTO[k]] ?? null]));
}

/**
 * Factura y nota de cada línea, nota de la guía, y vuelo y manifiesto. Es lo
 * único que se corrige después del corte (el corte fija pesos y valores): las
 * fincas a veces mandan su factura cuando la guía ya se cortó, y el número de
 * manifiesto llega con el vuelo. Factura vacía = el número de guía hija.
 */
export function CorregirDialog({
  c: actual,
  abierto,
  onCerrar,
  onCambio,
}: {
  c: CoordinacionDetalle;
  abierto: boolean;
  onCerrar: () => void;
  /** Con la guía ya leída, si se tiene. */
  onCambio: (nueva?: CoordinacionDetalle) => void;
}) {
  const toast = useToast();
  // La guía como estaba al abrir: si se vuelve a leer mientras se escribe, no se pierde lo escrito.
  const [c, setC] = useState(actual);
  const original = useMemo(() => filasDe(c), [c]);
  const [filas, setFilas] = useState<FilaEdicion[]>(original);
  const [nota, setNota] = useState(c.nota ?? '');
  const vueloOriginal = useMemo(() => vueloDesdeDetalle(c), [c]);
  const [vuelo, setVuelo] = useState<VueloForm>(vueloOriginal);
  const [errores, setErrores] = useState<Partial<Record<keyof VueloForm, string>>>({});
  const [grabando, setGrabando] = useState(false);
  /** La guía cambió al grabar: se volvió a llenar y se le dice qué hacer. */
  const [aviso, setAviso] = useState<string | null>(null);
  // Se trae a la vista: el botón Grabar queda abajo y el aviso arriba.
  const cajaAviso = useRef<HTMLDivElement>(null);
  useEffect(() => {
    cajaAviso.current?.scrollIntoView({ block: 'nearest' });
  }, [aviso]);

  useEffect(() => {
    if (abierto) {
      setC(actual);
      setFilas(filasDe(actual));
      setNota(actual.nota ?? '');
      setVuelo(vueloDesdeDetalle(actual));
      setErrores({});
      setAviso(null);
    }
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const hayCambios =
    nota !== (c.nota ?? '') ||
    filas.some((f, i) => f.factura !== original[i]?.factura || f.nota !== original[i]?.nota) ||
    (Object.keys(CAMPO_DTO) as Array<keyof VueloForm>).some((k) => vuelo[k] !== vueloOriginal[k]);
  const { intentarCerrar, dialogo: descartar } = useConfirmarDescarte({ hayCambios, onCerrar });

  const cambiar = (i: number, campo: 'factura' | 'nota', valor: string) =>
    setFilas((fs) => fs.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)));

  /** Un campo de "Vuelo y manifiesto". */
  const campoVuelo = (k: keyof VueloForm, label: string, md: number, ayuda?: string) => {
    const esFecha = k === 'salida' || k === 'llegada';
    return (
      <Grid size={{ xs: 12, sm: 6, md }}>
        <TextField
          size="small"
          fullWidth
          label={label}
          type={esFecha ? 'datetime-local' : 'text'}
          value={vuelo[k]}
          error={!!errores[k]}
          helperText={errores[k] ?? ayuda}
          placeholder={k === 'tipoManifiesto' ? (c.manifiesto?.tipo ?? undefined) : undefined}
          onChange={(e) => {
            const v = e.target.value;
            setVuelo((x) => ({ ...x, [k]: k === 'vuelo' || k === 'tipoManifiesto' ? v.toUpperCase() : v }));
            setErrores((x) => ({ ...x, [k]: undefined }));
          }}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </Grid>
    );
  };

  /**
   * Si la guía cambió mientras se escribía, la vuelve a leer y rellena las filas
   * conservando lo escrito. false = no cambió (o no se pudo leer): el error es otro.
   */
  const rellenar = async (error: unknown): Promise<boolean> => {
    const nueva = await operacionService.coordinacion(c.id).catch(() => null);
    if (!nueva) return false;
    const nuevas = filasDe(nueva);
    const ids = new Set(nuevas.map((f) => f.idLinea));
    const cambiaronFilas = original.some((f) => !ids.has(f.idLinea));
    if (!cambiaronFilas && nueva.version === c.version) return false;

    const { filas: unidas, perdidas } = conservar(original, filas, nuevas);
    const vueloNuevo = vueloDesdeDetalle(nueva);
    const escrito = (Object.keys(CAMPO_DTO) as Array<keyof VueloForm>).filter((k) => vuelo[k] !== vueloOriginal[k]);
    setC(nueva);
    setFilas(unidas);
    if (nota === (c.nota ?? '')) setNota(nueva.nota ?? '');
    setVuelo({ ...vueloNuevo, ...Object.fromEntries(escrito.map((k) => [k, vuelo[k]])) });
    setAviso(
      [
        // Si las filas cambiaron, ese es el motivo; si no, se dice además el que dio el servidor.
        cambiaronFilas ? '' : getErrorMessage(error),
        'La guía cambió mientras escribías. Se volvió a leer y se conservó lo que escribiste: revisa y pulsa Grabar.',
        perdidas.length ? `Estas filas ya no están y lo escrito en ellas no se grabó: ${perdidas.join('; ')}.` : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    onCambio(nueva);
    return true;
  };

  const grabar = async () => {
    const manifiesto = cambiosVuelo(vuelo, vueloOriginal);
    if (manifiesto) {
      try {
        esquemaVuelo.validateSync(vuelo, { abortEarly: false });
        setErrores({});
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
        setErrores(Object.fromEntries(e.inner.map((x) => [x.path, x.message])));
        return;
      }
    }
    const lineas = filas
      .map((f, i) => ({ f, o: original[i] }))
      .filter(({ f, o }) => f.factura !== o.factura || f.nota !== o.nota)
      .map(({ f, o }) => ({
        idLinea: f.idLinea,
        ...(f.factura !== o.factura ? { factura: f.factura.trim() } : {}),
        ...(f.nota !== o.nota ? { nota: f.nota.trim() } : {}),
      }));
    const cambioNota = nota !== (c.nota ?? '');
    if (!lineas.length && !cambioNota && !manifiesto) {
      onCerrar();
      return;
    }
    setGrabando(true);
    setAviso(null);
    try {
      await operacionService.corregirCoordinacion(c.id, {
        lineas,
        ...(cambioNota ? { nota } : {}),
        ...(manifiesto ? { manifiesto } : {}),
      });
      toast.success('Correcciones grabadas.');
      onCerrar();
      onCambio();
    } catch (e) {
      if (!(await rellenar(e))) toast.error(getErrorMessage(e));
    } finally {
      setGrabando(false);
    }
  };

  return (
    <>
    <Dialog open={abierto} onClose={grabando ? undefined : intentarCerrar} maxWidth="md" fullWidth>
      <DialogTitle>Facturas, notas y vuelo · {formatoAwb(c.numeroGuia)}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {aviso && (
            <Alert severity="warning" ref={cajaAviso}>
              {aviso}
            </Alert>
          )}
          {c.estado === 'CORTADO' && (
            <Alert severity="info" variant="outlined">
              La guía está cortada: aquí solo se corrigen facturas, notas, vuelo y manifiesto (pesos y valores quedan como
              se cortaron).
            </Alert>
          )}
          <TextField
            label="Nota de la guía"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            size="small"
            fullWidth
            multiline
            maxRows={3}
            inputProps={{ maxLength: 2000 }}
            helperText="P. ej. el termógrafo"
          />
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Finca</TableCell>
                <TableCell>Producto</TableCell>
                <TableCell align="right">Cajas</TableCell>
                <TableCell>Guía hija</TableCell>
                <TableCell sx={{ width: 150 }}>Factura</TableCell>
                <TableCell sx={{ width: 220 }}>Nota</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filas.map((f, i) => (
                <TableRow key={f.idLinea}>
                  <TableCell>{f.finca}</TableCell>
                  <TableCell>{f.producto}</TableCell>
                  <TableCell align="right">{f.cajas}</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace' }}>{f.guiaHija}</TableCell>
                  <TableCell>
                    <TextField
                      value={f.factura}
                      onChange={(e) => cambiar(i, 'factura', e.target.value)}
                      placeholder={f.guiaHija}
                      size="small"
                      variant="standard"
                      inputProps={{ maxLength: 20 }}
                      fullWidth
                    />
                  </TableCell>
                  <TableCell>
                    <TextField
                      value={f.nota}
                      onChange={(e) => cambiar(i, 'nota', e.target.value)}
                      size="small"
                      variant="standard"
                      inputProps={{ maxLength: 120 }}
                      fullWidth
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Typography variant="caption" color="text.secondary">
            Factura vacía = el número de guía hija, como en el sistema viejo.
          </Typography>
          <Typography variant="body2" fontWeight={600}>
            Vuelo y manifiesto
          </Typography>
          <Grid container spacing={1.5}>
            {campoVuelo('vuelo', 'Vuelo', 4)}
            {campoVuelo('salida', 'Salida', 4)}
            {campoVuelo('llegada', 'Llegada', 4)}
            {campoVuelo('numeroManifiesto', 'N° de manifiesto', 4)}
            {campoVuelo('secuencial', 'Secuencial', 4)}
            {campoVuelo('tipoManifiesto', 'Aerolínea del manifiesto', 4, 'Se propone según la ruta')}
          </Grid>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={intentarCerrar} disabled={grabando}>
          Cancelar
        </Button>
        <Button variant="contained" onClick={grabar} disabled={grabando} startIcon={grabando ? <CircularProgress size={16} color="inherit" /> : undefined}>
          Grabar
        </Button>
      </DialogActions>
    </Dialog>
    {descartar}
    </>
  );
}
