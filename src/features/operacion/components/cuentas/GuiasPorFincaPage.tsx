'use client';

import { useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { FileDownloadOutlined as ExcelIcon } from '@mui/icons-material';
import { AppPage } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage } from '@/shared/utils';
import { reportesCobroService } from '../../services/reportes-cobro.service';
import { hoyIso, mesDe, monto } from '../../utils/cuentas';
import { formatoAwb, num } from '../../utils/formato';
import { OpcionAutocomplete } from '../coordinar/OpcionAutocomplete';
import { PeriodoSelector } from './PeriodoSelector';

const nums = { fontVariantNumeric: 'tabular-nums' } as const;

/**
 * Guías por finca (reporte del sistema viejo): las guías cortadas en las que la
 * finca tiene cajas, con un importe por guía. Solo informa, no genera cobros.
 * Filtros en la URL (?finca=&desde=&hasta=).
 */
export function GuiasPorFincaPage() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const toast = useToast();

  const mes = useMemo(() => mesDe(hoyIso()), []);
  const desde = sp.get('desde') ?? mes.desde;
  const hasta = sp.get('hasta') ?? mes.hasta;
  const idFinca = Number(sp.get('finca')) || undefined;

  const actualizar = (cambios: Record<string, string | undefined>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(cambios)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  };

  const { data, error, isLoading, mutate } = useSWR(
    idFinca ? ['operacion/reportes-cobro/guias-por-finca', idFinca, desde, hasta] : null,
    () => reportesCobroService.guiasPorFinca({ idFinca: idFinca!, desde, hasta }),
    { revalidateOnFocus: false },
  );

  const [bajando, setBajando] = useState(false);
  const excel = async () => {
    if (!idFinca) return;
    setBajando(true);
    try {
      await reportesCobroService.descargarGuiasPorFinca({ idFinca, desde, hasta });
    } catch (e) {
      toast.error(getErrorMessage(e, 'No se pudo generar el Excel.'));
    } finally {
      setBajando(false);
    }
  };

  return (
    <AppPage
      title="Guías por finca"
      subtitle="Guías cortadas en las que la finca tiene cajas. Es solo informativo: no genera cobros."
      actions={
        <Button
          variant="contained"
          startIcon={bajando ? <CircularProgress size={14} color="inherit" /> : <ExcelIcon />}
          disabled={bajando || !data}
          onClick={excel}
        >
          Excel
        </Button>
      }
    >
      <Stack spacing={1.5} sx={{ mb: 2 }}>
        <PeriodoSelector desde={desde} hasta={hasta} onChange={(p) => actualizar({ desde: p.desde, hasta: p.hasta })} />
        <Box sx={{ width: 320 }}>
          <OpcionAutocomplete
            tipo="fincas"
            label="Finca"
            value={idFinca ?? null}
            onChange={(id) => actualizar({ finca: id ? String(id) : undefined })}
          />
        </Box>
      </Stack>

      {error && (
        <Alert severity="error" action={<Button onClick={() => mutate()}>Reintentar</Button>} sx={{ mb: 2 }}>
          {getErrorMessage(error, 'No se pudo armar el reporte.')}
        </Alert>
      )}
      {isLoading && <LinearProgress sx={{ mb: 1 }} />}
      {!idFinca && <Alert severity="info">Elige la finca.</Alert>}

      {data && (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            REPORTE: GUIAS POR FINCA · FINCA: <strong>{data.finca}</strong> · FECHA: {formatDate(data.desde)} al{' '}
            {formatDate(data.hasta)} · Valor por guía: {monto(data.valorPorGuia)}
            {data.valorPorDefecto ? ' (por defecto)' : ''}
          </Typography>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>GUIA</TableCell>
                  <TableCell align="right">CAJAS</TableCell>
                  <TableCell align="right">VALOR</TableCell>
                  <TableCell>FECHA</TableCell>
                  <TableCell>MARCACION</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.filas.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} sx={{ color: 'text.secondary' }}>
                      Sin registros para esta selección.
                    </TableCell>
                  </TableRow>
                )}
                {data.filas.map((f) => (
                  <TableRow key={f.id} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/operacion/coordinaciones/${f.id}`)}>
                    <TableCell sx={{ ...nums, whiteSpace: 'nowrap' }}>{formatoAwb(f.guia)}</TableCell>
                    <TableCell align="right" sx={nums}>{num(f.cajas, 0)}</TableCell>
                    <TableCell align="right" sx={nums}>{monto(f.valor)}</TableCell>
                    <TableCell sx={nums}>{formatDate(f.fecha)}</TableCell>
                    <TableCell>{f.marcacion}</TableCell>
                  </TableRow>
                ))}
                <TableRow sx={{ '& .MuiTableCell-root': { fontWeight: 700 } }}>
                  <TableCell>TOTAL · {data.totales.guias} {data.totales.guias === 1 ? 'guía' : 'guías'}</TableCell>
                  <TableCell align="right" sx={nums}>{num(data.totales.cajas, 0)}</TableCell>
                  <TableCell align="right" sx={nums}>{monto(data.totales.valor)}</TableCell>
                  <TableCell />
                  <TableCell />
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}
    </AppPage>
  );
}
