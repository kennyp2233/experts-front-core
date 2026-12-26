'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link as MuiLink,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import { FileDownloadOutlined as DescargarIcon } from '@mui/icons-material';
import { AppPage, CampoFecha, DataTable, type DataTableColumn } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage } from '@/shared/utils';
import { aduanaService, type GuiaAduana, type HijaAduana, useGuiasAduana } from '../../services/aduana.service';
import { hoyIso } from '../../utils/cuentas';
import { num, plural } from '../../utils/formato';
import { EstadoCoordinacionChip } from '../EstadoCoordinacionChip';
import { OpcionAutocomplete } from '../coordinar/OpcionAutocomplete';

const nums = { fontVariantNumeric: 'tabular-nums' } as const;
/** Lo que acepta el servidor en un solo archivo. */
const MAX_GUIAS = 200;

/** Los XML van uno por guía hija, como los del sistema viejo. */
function XmlDialog({ guia, onClose }: { guia: GuiaAduana; onClose: () => void }) {
  const toast = useToast();
  const [bajando, setBajando] = useState<number | 'todos' | null>(null);

  const bajar = async (hijas: HijaAduana[], clave: number | 'todos') => {
    setBajando(clave);
    try {
      for (const h of hijas) await aduanaService.descargarXml(guia, h);
    } catch (e) {
      toast.error(getErrorMessage(e, 'No se pudo descargar el XML.'));
    } finally {
      setBajando(null);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>XML de la guía {guia.awb}</DialogTitle>
      <DialogContent>
        <Alert severity="info" sx={{ mb: 1 }}>
          El archivo sale sin número de declaración: donde va el número dice PENDIENTE-NUMERO y hay que reemplazarlo antes de usarlo.
        </Alert>
        {guia.faltantes.length > 0 && <Alert severity="warning">{guia.faltantes.join('. ')}.</Alert>}
        <List dense>
          {guia.hijas.map((h) => (
            <ListItem
              key={h.id}
              disableGutters
              secondaryAction={
                <Button size="small" color="inherit" disabled={bajando !== null} onClick={() => bajar([h], h.id)}>
                  {bajando === h.id ? 'Descargando…' : 'Descargar'}
                </Button>
              }
            >
              <ListItemText
                primary={`${h.numero} · ${h.finca}`}
                secondary={`${plural(h.cajas, 'caja')} · ${num(h.kg)} kg · ${h.daes.join(', ') || 'Sin DAE'}`}
                slotProps={{ primary: { sx: nums }, secondary: { sx: nums } }}
              />
            </ListItem>
          ))}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
        {guia.hijas.length > 1 && (
          <Button variant="contained" disabled={bajando !== null} onClick={() => bajar(guia.hijas, 'todos')}>
            Descargar los {guia.hijas.length}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

/**
 * Declaración de guías hijas (034) y formato REM. Solo arma los archivos: el
 * portal no transmite nada a la aduana.
 */
export function DeclaracionPage() {
  const toast = useToast();
  const [desde, setDesde] = useState(hoyIso);
  const [hasta, setHasta] = useState(hoyIso);
  const [idAerolinea, setIdAerolinea] = useState<number | null>(null);
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set());
  const [bajando, setBajando] = useState<'034' | 'rem' | null>(null);
  const [xml, setXml] = useState<GuiaAduana | null>(null);

  const { guias, error, isLoading, isValidating, mutate } = useGuiasAduana({ desde, hasta, idAerolinea: idAerolinea ?? undefined });
  const filas = guias ?? [];
  const conCarga = filas.filter((g) => g.hijas.length > 0);
  const elegidas = conCarga.filter((g) => marcadas.has(g.id));
  const conFaltantes = elegidas.filter((g) => g.faltantes.length > 0);
  const todas = conCarga.length > 0 && elegidas.length === conCarga.length;

  const cambiarFechas = (d: string, h: string) => {
    setDesde(d);
    setHasta(h);
    setMarcadas(new Set());
  };

  const alternar = (id: number) =>
    setMarcadas((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  const bajar = async (cual: '034' | 'rem') => {
    setBajando(cual);
    try {
      await (cual === '034' ? aduanaService.descargarDeclaracion(elegidas) : aduanaService.descargarRem(elegidas));
    } catch (e) {
      toast.error(getErrorMessage(e, 'No se pudo descargar el archivo.'));
    } finally {
      setBajando(null);
    }
  };

  const columnas: DataTableColumn<GuiaAduana>[] = [
    {
      key: 'elegir',
      // Sin rótulo: la casilla se explica sola y la columna queda angosta.
      label: '',
      pinned: true,
      render: (g) => (
        <Checkbox
          size="small"
          sx={{ p: 0 }}
          checked={marcadas.has(g.id)}
          disabled={g.hijas.length === 0}
          onChange={() => alternar(g.id)}
          slotProps={{ input: { 'aria-label': `Elegir la guía ${g.awb}` } }}
        />
      ),
    },
    { key: 'fecha', label: 'Vuelo', value: (g) => formatDate(g.fechaVuelo) },
    {
      key: 'awb',
      label: 'Guía aérea',
      mobile: 'title',
      value: (g) => g.awb,
      render: (g) => (
        <MuiLink component={Link} href={`/operacion/coordinaciones/${g.id}`} sx={nums}>
          {g.awb || `N° ${g.numero}`}
        </MuiLink>
      ),
    },
    { key: 'aerolinea', label: 'Aerolínea', value: (g) => g.aerolinea, maxWidth: 90 },
    { key: 'consignatario', label: 'Consignatario', mobile: 'subtitle', value: (g) => g.consignatario, maxWidth: 120 },
    {
      key: 'manifiesto',
      label: 'Manifiesto',
      value: (g) => g.manifiesto,
      // Como en Coordinaciones: sin el "CEC-año-" que se repite (el código completo, al pasar el mouse).
      render: (g) => <span title={g.manifiesto ?? undefined}>{g.manifiesto?.replace(/^[A-Z]{3}-\d{4}-/, '') || '—'}</span>,
    },
    { key: 'hijas', label: 'Hijas', description: 'Guías hijas', align: 'right', value: (g) => num(g.hijas.length, 0) },
    { key: 'cajas', label: 'Cajas', align: 'right', value: (g) => num(g.cajas, 0) },
    { key: 'kg', label: 'Kg', align: 'right', value: (g) => num(g.kg) },
    { key: 'estado', label: 'Estado', value: (g) => g.estado, render: (g) => <EstadoCoordinacionChip estado={g.estado} /> },
    {
      key: 'faltantes',
      label: 'Qué le falta',
      value: (g) => g.faltantes.join('. '),
      maxWidth: 380,
      render: (g) =>
        g.faltantes.length === 0 ? (
          <Chip size="small" color="success" variant="outlined" label="Completa" />
        ) : (
          // Con ancho mínimo: si no, la tabla la aprieta a una palabra por línea.
          <Typography variant="body2" color="warning.texto" sx={{ whiteSpace: 'normal', minWidth: { sm: 170 } }}>
            {g.faltantes.join('. ')}
          </Typography>
        ),
    },
  ];

  const nada = elegidas.length === 0 || elegidas.length > MAX_GUIAS || bajando !== null;
  return (
    <AppPage
      title="Declaración de guías hijas"
      subtitle="Arma los archivos para la aduana. Solo se descargan: el portal no los transmite."
      actions={
        <>
          <Button variant="outlined" color="inherit" disabled={nada} onClick={() => bajar('rem')}>
            {bajando === 'rem' ? 'Descargando…' : 'Formato REM'}
          </Button>
          <Button
            variant="contained"
            disabled={nada}
            onClick={() => bajar('034')}
            startIcon={bajando === '034' ? <CircularProgress size={14} color="inherit" /> : <DescargarIcon />}
          >
            Declaración en Excel{elegidas.length ? ` (${elegidas.length})` : ''}
          </Button>
        </>
      }
    >
      <Stack spacing={2}>
        {conFaltantes.length > 0 && (
          <Alert severity="warning">
            {conFaltantes.length === 1
              ? `A la guía ${conFaltantes[0].awb} le faltan datos`
              : `A ${conFaltantes.length} de las guías elegidas les faltan datos`}
            : el archivo se puede descargar, pero esas celdas salen vacías o con el valor por defecto.
          </Alert>
        )}
        {elegidas.length > MAX_GUIAS && <Alert severity="info">Son demasiadas guías para un solo archivo: elige hasta {MAX_GUIAS}.</Alert>}
        <DataTable
          id="operacion-aduana"
          columns={columnas}
          rows={filas}
          getRowId={(g) => String(g.id)}
          loading={isLoading || isValidating}
          error={error}
          onRetry={() => mutate()}
          onRefresh={() => mutate()}
          dense
          emptyMessage="No hay guías con vuelo en esas fechas."
          actions={[
            {
              label: 'XML por guía hija',
              icon: <DescargarIcon fontSize="small" />,
              hidden: (g) => g.hijas.length === 0,
              onClick: (g) => setXml(g),
            },
          ]}
          filters={
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1.5} alignItems="center" sx={{ width: '100%' }}>
              <CampoFecha
                size="small"
                label="Vuelos desde"
                value={desde}
                onChange={(v) => cambiarFechas(v, hasta < v ? v : hasta)}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 160 }}
              />
              <CampoFecha
                size="small"
                label="Hasta"
                value={hasta}
                onChange={(v) => cambiarFechas(desde > v ? v : desde, v)}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 160 }}
              />
              <Box sx={{ width: 260 }}>
                <OpcionAutocomplete
                  tipo="aerolineas"
                  label="Aerolínea"
                  value={idAerolinea}
                  onChange={(id) => {
                    setIdAerolinea(id);
                    setMarcadas(new Set());
                  }}
                />
              </Box>
              {conCarga.length > 0 && (
                <Button size="small" color="inherit" onClick={() => setMarcadas(todas ? new Set() : new Set(conCarga.map((g) => g.id)))}>
                  {todas ? 'Quitar todas' : `Elegir todas (${conCarga.length})`}
                </Button>
              )}
            </Stack>
          }
        />
      </Stack>
      {xml && <XmlDialog guia={xml} onClose={() => setXml(null)} />}
    </AppPage>
  );
}
