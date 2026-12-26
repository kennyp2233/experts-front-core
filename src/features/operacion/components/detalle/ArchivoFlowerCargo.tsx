'use client';

import { useState } from 'react';
import useSWR from 'swr';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { Download as DescargarIcon } from '@mui/icons-material';
import { useToast } from '@/shared/providers';
import { getErrorMessage } from '@/shared/utils';
import { operacionService } from '../../services/operacion.service';
import type { CoordinacionDetalle } from '../../types/coordinacion';
import { formatoAwb, num } from '../../utils/formato';

const nums = { fontVariantNumeric: 'tabular-nums' } as const;

/**
 * Archivo de manifiesto para FlowerCargo: lo que antes llegaba de ellos y se
 * corregía a mano (columna T con nuestras guías hijas). Una fila por RUC de
 * finca, como lo arma FlowerCargo. El botón que lo abre está en las acciones
 * de la coordinación.
 */
export function ArchivoFlowerCargo({
  c,
  abierto,
  onCerrar,
  onCompletar,
}: {
  c: CoordinacionDetalle;
  abierto: boolean;
  onCerrar: () => void;
  /** Abre «Facturas, notas y vuelo», donde se escriben el vuelo y el manifiesto. Sin ella no se ofrece. */
  onCompletar?: () => void;
}) {
  const toast = useToast();
  const [bajando, setBajando] = useState(false);
  const { data, error, isLoading } = useSWR(abierto ? ['operacion/flowercargo', c.id, c.version] : null, () =>
    operacionService.archivoFlowerCargo(c.id),
  );

  const descargar = async () => {
    if (!data) return;
    setBajando(true);
    try {
      await operacionService.descargarFlowerCargo(c.id, data.nombreArchivo);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBajando(false);
    }
  };

  // Las DAE distintas de un mismo RUC son para revisar; lo demás son datos que le faltan al archivo.
  const faltan = data?.advertencias.filter((a) => !/DAE distintas/.test(a)) ?? [];
  const revisar = data?.advertencias.filter((a) => !faltan.includes(a)) ?? [];
  const sinFilas = data?.filas.length === 0;
  const completar = data && !sinFilas && (!c.manifiesto?.numero || !c.manifiesto?.secuencial) ? onCompletar : undefined;

  const piezas = data?.filas.reduce((a, f) => a + f.piezas, 0) ?? 0;
  const kg = data?.filas.reduce((a, f) => a + f.kg, 0) ?? 0;

  return (
    <>
      <Dialog open={abierto} onClose={onCerrar} fullWidth maxWidth="md">
        <DialogTitle>Archivo para FlowerCargo · guía {formatoAwb(c.numeroGuia)}</DialogTitle>
        <DialogContent>
          {isLoading && <CircularProgress size={24} />}
          {error && <Alert severity="error">{getErrorMessage(error)}</Alert>}
          {data && (
            <Stack spacing={1.5}>
              <Typography variant="body2" color="text.secondary">
                Una línea por RUC de finca, con nuestros números de guía hija, nuestro peso y el consignatario de la
                marca.
                {!sinFilas && faltan.length === 0 && ' Se descarga listo para enviar: no hace falta abrirlo ni corregirlo.'}
              </Typography>
              {(sinFilas || faltan.length > 0) && (
                <Alert severity="warning">
                  Todavía no está listo para enviar.
                  <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
                    {sinFilas && <li>La guía no tiene guías hijas.</li>}
                    {faltan.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </Box>
                </Alert>
              )}
              {revisar.map((a) => (
                <Alert key={a} severity="warning" variant="outlined">
                  {a}
                </Alert>
              ))}
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>#</TableCell>
                    <TableCell>Guía hija</TableCell>
                    <TableCell>Finca</TableCell>
                    <TableCell>RUC</TableCell>
                    <TableCell align="right">Cajas</TableCell>
                    <TableCell align="right">Kg</TableCell>
                    <TableCell>DAE</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.filas.map((f) => (
                    <TableRow key={f.linea}>
                      <TableCell>{f.linea}</TableCell>
                      <TableCell sx={{ ...nums, fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {f.guiaHija}
                        {f.guiasAgrupadas.length > 1 && (
                          <Tooltip title={`Mismo RUC: ${f.guiasAgrupadas.join(', ')} van juntas (va la de más piezas).`}>
                            <Chip size="small" label={`+${f.guiasAgrupadas.length - 1}`} sx={{ ml: 1 }} />
                          </Tooltip>
                        )}
                      </TableCell>
                      <TableCell>{f.finca}</TableCell>
                      <TableCell sx={nums}>{f.ruc ?? '—'}</TableCell>
                      <TableCell align="right" sx={nums}>{num(f.piezas, 0)}</TableCell>
                      <TableCell align="right" sx={nums}>{num(f.kg)}</TableCell>
                      <TableCell sx={{ ...nums, whiteSpace: 'nowrap' }}>{f.dae ?? '—'}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow sx={{ '& td': { fontWeight: 600, borderBottom: 'none' } }}>
                    <TableCell colSpan={4}>Total ({data.filas.length} {data.filas.length === 1 ? 'línea' : 'líneas'})</TableCell>
                    <TableCell align="right" sx={nums}>{num(piezas, 0)}</TableCell>
                    <TableCell align="right" sx={nums}>{num(kg)}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onCerrar}>Cerrar</Button>
          <Button
            variant={completar ? 'outlined' : 'contained'}
            startIcon={bajando ? <CircularProgress size={16} color="inherit" /> : <DescargarIcon />}
            disabled={!data || bajando}
            onClick={descargar}
          >
            {faltan.length > 0 || sinFilas ? 'Descargar así' : 'Descargar archivo'}
          </Button>
          {completar && (
            <Button variant="contained" onClick={completar}>
              Completar vuelo y manifiesto
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}
