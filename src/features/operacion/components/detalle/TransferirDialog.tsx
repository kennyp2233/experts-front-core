'use client';

import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  Alert,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage, leerNumero } from '@/shared/utils';
import { operacionService } from '../../services/operacion.service';
import type { CoordinacionDetalle } from '../../types/coordinacion';
import { formatoAwb, num } from '../../utils/formato';
import { numero, texto } from '../coordinar/formulario';
import { type ParteLinea, problemaParte, proporcional, repartirPedido } from './transferencia';

/**
 * Pasar cajas a otra guía abierta, como el asistente de transferencia del
 * sistema viejo ("va a KAM"): líneas enteras o solo una parte de sus cajas. Las
 * dos guías se recalculan; las líneas conservan su marca, salvo que se quite la casilla.
 */
export function TransferirDialog({
  c,
  abierto,
  onCerrar,
  onCambio,
}: {
  c: CoordinacionDetalle;
  abierto: boolean;
  onCerrar: () => void;
  onCambio: () => void;
}) {
  const toast = useToast();
  /** Lo que pasa de cada línea marcada; `kg` null = proporcional a las cajas. */
  const [elegidas, setElegidas] = useState<Map<number, { cajas: string; kg: string | null }>>(new Map());
  const [conservarMarca, setConservarMarca] = useState(true);
  const [destino, setDestino] = useState<number | ''>('');
  const [trabajando, setTrabajando] = useState(false);

  // Guías abiertas del sistema nuevo desde el día de vuelo de esta (las de más adelante también).
  const { data, isLoading } = useSWR(abierto ? ['transferir-destinos', c.fechaVuelo] : null, () =>
    operacionService.listarCoordinaciones({ estado: 'BORRADOR', desde: c.fechaVuelo, pageSize: 100 }),
  );
  const destinos = useMemo(() => (data?.items ?? []).filter((x) => x.id !== c.id && x.origen === 'SISTEMA'), [data, c.id]);

  useEffect(() => {
    if (abierto) {
      setElegidas(new Map());
      setConservarMarca(true);
      setDestino('');
    }
  }, [abierto]);

  const lineas = c.guias.flatMap((g) =>
    g.lineas.map((l) => ({ ...l, finca: g.finca ? g.finca.alias || g.finca.nombre : '', guiaHija: g.numeroGuiaHija })),
  );
  const alternar = (l: (typeof lineas)[number]) =>
    setElegidas((s) => {
      const n = new Map(s);
      if (n.has(l.id)) n.delete(l.id);
      else n.set(l.id, { cajas: String(l.cantidadCajas), kg: null });
      return n;
    });
  const cambiar = (id: number, cambios: Partial<{ cajas: string; kg: string | null }>) =>
    setElegidas((s) => new Map(s).set(id, { ...s.get(id)!, ...cambios }));

  /** Kilos que se muestran: los escritos o, si no, los proporcionales a las cajas. */
  const kgDe = (l: (typeof lineas)[number]) => {
    const e = elegidas.get(l.id)!;
    return e.kg ?? texto(proporcional(l.pesoKg, numero(e.cajas), l.cantidadCajas));
  };
  const partes: ParteLinea[] = lineas
    .filter((l) => elegidas.has(l.id))
    .map((l) => ({
      idLinea: l.id,
      cajasLinea: l.cantidadCajas,
      kgLinea: l.pesoKg,
      cajas: numero(elegidas.get(l.id)!.cajas),
      kg: numero(kgDe(l)),
    }));
  // Un número que no se entiende ("1.500") se dice en su propio campo.
  const erroresKg = new Map(lineas.filter((l) => elegidas.has(l.id)).map((l) => [l.id, leerNumero(kgDe(l)).error]));
  const problemas = new Map(
    partes.map((p) => [
      p.idLinea,
      leerNumero(elegidas.get(p.idLinea)!.cajas).error ?? (erroresKg.get(p.idLinea) ? null : problemaParte(p)),
    ]),
  );
  const hayProblema = [...problemas.values(), ...erroresKg.values()].some(Boolean);
  const cajas = partes.reduce((s, p) => s + (p.cajas ?? 0), 0);

  const pasar = async () => {
    if (!destino || !partes.length || hayProblema) return;
    setTrabajando(true);
    try {
      const r = await operacionService.transferirLineas(c.id, { idDestino: destino, ...repartirPedido(partes), conservarMarca });
      const d = destinos.find((x) => x.id === destino);
      toast.success(`${r.lineas === 1 ? '1 línea pasó' : `${r.lineas} líneas pasaron`} a la guía ${formatoAwb(d?.numeroGuia ?? null)}.`);
      onCerrar();
      onCambio();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <Dialog open={abierto} onClose={trabajando ? undefined : onCerrar} maxWidth="md" fullWidth>
      <DialogTitle>Pasar cajas a otra guía</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            select
            label="Guía de destino (abierta)"
            value={destino}
            onChange={(e) => setDestino(Number(e.target.value))}
            size="small"
            fullWidth
            helperText={isLoading ? 'Buscando guías abiertas…' : destinos.length ? undefined : 'No hay otra guía abierta desde este día de vuelo.'}
          >
            {destinos.map((d) => (
              <MenuItem key={d.id} value={d.id}>
                N° {d.numero} · {formatoAwb(d.numeroGuia)} · {d.aerolinea?.alias || d.aerolinea?.nombre} · {d.consignatario?.nombre} ·
                vuelo {formatDate(d.fechaVuelo)}
              </MenuItem>
            ))}
          </TextField>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>Finca</TableCell>
                <TableCell>Producto</TableCell>
                <TableCell align="right">Fulls</TableCell>
                <TableCell align="right">Cajas</TableCell>
                <TableCell align="right">Kg</TableCell>
                <TableCell>Guía hija</TableCell>
                {elegidas.size > 0 && <TableCell sx={{ width: 96 }}>Cajas a pasar</TableCell>}
                {elegidas.size > 0 && <TableCell sx={{ width: 96 }}>Kg a pasar</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {lineas.map((l) => (
                <TableRow key={l.id} hover onClick={() => alternar(l)} sx={{ cursor: 'pointer' }}>
                  <TableCell padding="checkbox">
                    <Checkbox checked={elegidas.has(l.id)} size="small" />
                  </TableCell>
                  <TableCell>{l.finca}</TableCell>
                  <TableCell>{l.producto?.nombre ?? l.codigoProducto}</TableCell>
                  <TableCell align="right">{l.fulls}</TableCell>
                  <TableCell align="right">{l.cantidadCajas}</TableCell>
                  <TableCell align="right">{l.pesoKg}</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace' }}>{l.guiaHija}</TableCell>
                  {elegidas.size > 0 && (
                    <TableCell onClick={(e) => elegidas.has(l.id) && e.stopPropagation()}>
                      {elegidas.has(l.id) && (
                        <TextField
                          size="small"
                          variant="standard"
                          value={elegidas.get(l.id)!.cajas}
                          // Una novedad (0 cajas) pasa entera.
                          disabled={l.cantidadCajas === 0}
                          error={!!problemas.get(l.id)}
                          helperText={problemas.get(l.id)}
                          onChange={(e) => cambiar(l.id, { cajas: e.target.value, kg: null })}
                          slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `Cajas a pasar de ${l.finca}` } }}
                        />
                      )}
                    </TableCell>
                  )}
                  {elegidas.size > 0 && (
                    <TableCell onClick={(e) => elegidas.has(l.id) && e.stopPropagation()}>
                      {elegidas.has(l.id) && (
                        <TextField
                          size="small"
                          variant="standard"
                          value={kgDe(l)}
                          // Con todas las cajas pasa la línea tal cual, con todos sus kilos.
                          disabled={numero(elegidas.get(l.id)!.cajas) === l.cantidadCajas}
                          error={!!erroresKg.get(l.id)}
                          helperText={erroresKg.get(l.id)}
                          onChange={(e) => cambiar(l.id, { kg: e.target.value })}
                          slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': `Kg a pasar de ${l.finca}` } }}
                          sx={{ '& input': { fontStyle: elegidas.get(l.id)!.kg === null ? 'italic' : undefined } }}
                        />
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <FormControlLabel
            control={<Checkbox size="small" checked={conservarMarca} onChange={(e) => setConservarMarca(e.target.checked)} />}
            label={<Typography variant="body2">Conservar la marca</Typography>}
          />
          {elegidas.size > 0 && !hayProblema && (
            <Alert severity="info" variant="outlined">
              Pasan {elegidas.size === 1 ? '1 línea' : `${elegidas.size} líneas`} ({num(cajas, 0)} cajas). Las dos guías se recalculan
              (totales, guías hijas y liquidación); revisa el peso cobrable de la de destino antes de cortarla.
            </Alert>
          )}
          <Typography variant="caption" color="text.secondary">
            Solo entre guías abiertas.{' '}
            {conservarMarca
              ? 'Cada línea sigue con la marca que tiene aquí, aunque la guía de destino sea de otra.'
              : 'Las líneas toman la marca de la guía de destino.'}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCerrar} disabled={trabajando}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          onClick={pasar}
          disabled={trabajando || !destino || !elegidas.size || hayProblema}
          startIcon={trabajando ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          Pasar cajas
        </Button>
      </DialogActions>
    </Dialog>
  );
}
