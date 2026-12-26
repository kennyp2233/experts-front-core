'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
} from '@mui/material';
import {
  FileDownloadOutlined as DescargarIcon,
  OpenInNewOutlined as AbrirIcon,
  PrintOutlined as ImprimirIcon,
} from '@mui/icons-material';
import { AppPage } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage } from '@/shared/utils';
import { operacionService } from '../../services/operacion.service';
import { reportesRangoService } from '../../services/reportes-rango.service';
import type { CoordinacionFiltros, EstadoCoordinacion } from '../../types/coordinacion';
import { hoyIso } from '../../utils/cuentas';
import { formatoAwb } from '../../utils/formato';
import { OpcionAutocomplete } from '../coordinar/OpcionAutocomplete';
import { PeriodoSelector } from '../cuentas/PeriodoSelector';
import { EstadoCoordinacionChip } from '../EstadoCoordinacionChip';
import { CATALOGO_IMPRESIONES, MAX_LOTE, urlLote } from '../impresion/catalogoImpresiones';
import { JuegoDocumentosDialog } from '../impresion/JuegoDocumentosDialog';

const DOCUMENTOS = [
  ...CATALOGO_IMPRESIONES.filter((c) => c.enLote).map((c) => ({ clave: c.clave, titulo: c.titulo })),
  { clave: 'programacion', titulo: 'Programación (Excel)' },
  { clave: 'formato-rem', titulo: 'Formato REM (en Aduana)' },
];

/** Estado de cada guía del período, por id (la rejilla de documentos no lo trae). */
async function estadosDe(filtros: CoordinacionFiltros) {
  const estados = new Map<number, EstadoCoordinacion>();
  for (let page = 1; ; page++) {
    const r = await operacionService.listarCoordinaciones({ ...filtros, page, pageSize: 200 });
    for (const c of r.items) estados.set(c.id, c.estado);
    if (r.items.length === 0 || page * 200 >= r.total) return estados;
  }
}

/**
 * Documentos de varias guías a la vez (frmPINRepGen del viejo): período de
 * despacho y aerolínea, la rejilla de guías con casillas y un documento.
 */
export function DocumentosPorFechasPage() {
  const router = useRouter();
  const toast = useToast();
  const [periodo, setPeriodo] = useState(() => ({ desde: hoyIso(), hasta: hoyIso() }));
  const [idAerolinea, setIdAerolinea] = useState<number | null>(null);
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set());
  const [doc, setDoc] = useState(DOCUMENTOS[0].clave);
  const [detalle, setDetalle] = useState(false);
  const [bajando, setBajando] = useState(false);
  const [juego, setJuego] = useState(false);

  const { data, error, isLoading, mutate } = useSWR(
    ['operacion/reportes-rango/guias', periodo.desde, periodo.hasta, idAerolinea],
    () => reportesRangoService.guias({ ...periodo, idAerolinea: idAerolinea ?? undefined }),
  );
  const filas = data?.filas ?? [];
  const { data: estados } = useSWR(['operacion/reportes-rango/estados', periodo.desde, periodo.hasta, idAerolinea], () =>
    estadosDe({ ...periodo, idAerolinea: idAerolinea ?? undefined }),
  );
  // Solo cuentan las marcadas que están a la vista, en el orden de la rejilla.
  const guias = filas.filter((f) => marcadas.has(f.id));
  const elegidas = guias.map((f) => f.id);
  const todas = filas.length > 0 && elegidas.length === filas.length;
  const sinCortar = elegidas.filter((id) => estados?.get(id) === 'BORRADOR').length;

  const esProgramacion = doc === 'programacion';
  const esRem = doc === 'formato-rem';
  const enLote = !esProgramacion && !esRem;
  const excede = enLote && elegidas.length > MAX_LOTE;

  const marcar = (id: number, si: boolean) =>
    setMarcadas((m) => {
      const n = new Set(m);
      if (si) n.add(id);
      else n.delete(id);
      return n;
    });

  const hacer = async () => {
    if (esRem) return router.push('/operacion/aduana');
    if (enLote) {
      window.open(urlLote([doc], guias), '_blank');
      return;
    }
    setBajando(true);
    try {
      await reportesRangoService.descargarProgramacion(
        elegidas,
        detalle,
        `programacion-${detalle ? 'detalle-' : ''}${periodo.desde}-${periodo.hasta}.xlsx`,
      );
    } catch (e) {
      toast.error(getErrorMessage(e, 'No se pudo generar la programación.'));
    } finally {
      setBajando(false);
    }
  };

  return (
    <AppPage title="Documentos por fechas" subtitle="Elige las guías por fecha de despacho y saca un documento de todas a la vez.">
      <Stack spacing={1.5} sx={{ mb: 2 }}>
        <PeriodoSelector desde={periodo.desde} hasta={periodo.hasta} onChange={(p) => setPeriodo({ desde: p.desde, hasta: p.hasta })} />
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} alignItems="center">
          <Box sx={{ width: 220 }}>
            <OpcionAutocomplete tipo="aerolineas" label="Aerolínea" value={idAerolinea} onChange={setIdAerolinea} />
          </Box>
          <TextField select size="small" label="Documento" value={doc} onChange={(e) => setDoc(e.target.value)} sx={{ minWidth: 260 }}>
            {DOCUMENTOS.map((d) => (
              <MenuItem key={d.clave} value={d.clave}>
                {d.titulo}
              </MenuItem>
            ))}
          </TextField>
          {esProgramacion && (
            <FormControlLabel
              control={<Checkbox size="small" checked={detalle} onChange={(e) => setDetalle(e.target.checked)} />}
              label="Mostrar detalle"
            />
          )}
          <Button
            variant="contained"
            startIcon={
              bajando ? <CircularProgress size={14} color="inherit" /> : esRem ? <AbrirIcon /> : enLote ? <ImprimirIcon /> : <DescargarIcon />
            }
            disabled={bajando || (!esRem && (elegidas.length === 0 || excede))}
            onClick={hacer}
          >
            {esRem ? 'Ir a Aduana' : enLote ? 'Imprimir' : 'Descargar'}
            {!esRem && elegidas.length > 0 ? ` (${elegidas.length})` : ''}
          </Button>
          <Button variant="outlined" color="inherit" disabled={elegidas.length === 0} onClick={() => setJuego(true)}>
            Juego de documentos…
          </Button>
        </Stack>
      </Stack>

      {excede && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Se imprimen hasta {MAX_LOTE} guías por lote; hay {elegidas.length} marcadas.
        </Alert>
      )}
      {sinCortar > 0 && !esRem && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {sinCortar === 1 ? 'Una de las guías marcadas todavía no está cortada' : `${sinCortar} de las guías marcadas todavía no están cortadas`}: sus
          datos pueden cambiar.
        </Alert>
      )}
      {data?.truncado && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Se muestran las primeras {filas.length} guías. Acorta el período para ver las demás.
        </Alert>
      )}
      {error && (
        <Alert severity="error" action={<Button onClick={() => mutate()}>Reintentar</Button>} sx={{ mb: 2 }}>
          {getErrorMessage(error, 'No se pudieron cargar las guías.')}
        </Alert>
      )}
      {isLoading && <LinearProgress />}

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox
                  size="small"
                  checked={todas}
                  indeterminate={!todas && elegidas.length > 0}
                  disabled={filas.length === 0}
                  onChange={(e) => setMarcadas(new Set(e.target.checked ? filas.map((f) => f.id) : []))}
                  slotProps={{ input: { 'aria-label': 'Marcar todas' } }}
                />
              </TableCell>
              <TableCell>Destino</TableCell>
              <TableCell>Fec. Doc.</TableCell>
              <TableCell>Núm. Guía</TableCell>
              <TableCell>Estado</TableCell>
              <TableCell>Despacho</TableCell>
              <TableCell>Marcación</TableCell>
              <TableCell>Aerolínea</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {!isLoading && filas.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} sx={{ color: 'text.secondary', py: 3, textAlign: 'center' }}>
                  No hay guías con despacho en ese período.
                </TableCell>
              </TableRow>
            )}
            {filas.map((f) => (
              <TableRow key={f.id} hover selected={marcadas.has(f.id)} onClick={() => marcar(f.id, !marcadas.has(f.id))} sx={{ cursor: 'pointer' }}>
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    checked={marcadas.has(f.id)}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => marcar(f.id, e.target.checked)}
                    slotProps={{ input: { 'aria-label': `Marcar la guía ${f.numeroGuia}` } }}
                  />
                </TableCell>
                <TableCell>{f.destino}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(f.fechaDocumento)}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{formatoAwb(f.numeroGuia)}</TableCell>
                <TableCell>{estados?.get(f.id) ? <EstadoCoordinacionChip estado={estados.get(f.id)!} /> : null}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(f.fechaDespacho)}</TableCell>
                <TableCell>{f.marcacion}</TableCell>
                <TableCell>{f.aerolinea}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <JuegoDocumentosDialog abierto={juego} onCerrar={() => setJuego(false)} coordinaciones={guias} />
    </AppPage>
  );
}
