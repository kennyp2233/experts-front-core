'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  ContentCut as CortarIcon,
  DeleteOutline as AnularIcon,
  PrintOutlined as ImprimirIcon,
  Description as ArchivoIcon,
  Edit as ModificarIcon,
  MoreHoriz as MasIcon,
  KeyboardArrowDown as AbrirIcon,
  LockOpenOutlined as ReabrirIcon,
  ReceiptLongOutlined as FacturaIcon,
  AssignmentOutlined as DaeIcon,
  SwapHoriz as TransferirIcon,
} from '@mui/icons-material';
import { isAxiosError } from 'axios';
import { string, ValidationError } from 'yup';
import { useToast } from '@/shared/providers';
import { formatDate, formatDateTime, getErrorMessage } from '@/shared/utils';
import { avisosParaConfirmar, operacionService } from '../../services/operacion.service';
import type { AvisoDaeNoVigente, CoordinacionDetalle, FaltanteCorte } from '../../types/coordinacion';
import { formatoAwb, usd } from '../../utils/formato';
import { TablaAvisosDae } from '../coordinar/AvisosDaeDialog';
import { CATALOGO_IMPRESIONES } from '../impresion/catalogoImpresiones';
import { JuegoDocumentosDialog } from '../impresion/JuegoDocumentosDialog';
import { ArchivoFlowerCargo } from './ArchivoFlowerCargo';
import { CorregirDialog } from './CorregirDialog';
import { EstadoParaConfirmar } from './EstadoParaConfirmar';
import { TransferirDialog } from './TransferirDialog';

/** Documentos imprimibles: cada uno abre su hoja en una pestaña nueva. Los de todos los días primero. */
const IMPRESIONES = CATALOGO_IMPRESIONES.filter((x) => x.porGuia && x.grupo === 'principal');
/** Los demás documentos del viejo: por si se necesitan. */
const OTRAS_IMPRESIONES = CATALOGO_IMPRESIONES.filter((x) => x.porGuia && x.grupo === 'otros');

const motivoReapertura = string()
  .trim()
  .required('Escribe por qué se reabre.')
  .min(5, 'Escribe el motivo con al menos 5 letras.')
  .max(200);

type Accion = 'cortar' | 'reabrir' | 'anular';

const estadoHttp = (e: unknown) => (isAxiosError(e) ? e.response?.status : undefined);
/** Sin respuesta, con error del servidor o 409 no se sabe si la acción quedó hecha: hay que mirar la guía. */
const resultadoDudoso = (e: unknown) => {
  if (!isAxiosError(e)) return false;
  const s = e.response?.status;
  return s === undefined || s === 409 || s >= 500;
};

/** " por fulano el 26/12/2026 09:10", o nada si no se sabe. */
const cortadaPor = (c: CoordinacionDetalle) =>
  `${c.cortadoPor ? ` por ${c.cortadoPor}` : ''}${c.cortadoEn ? ` el ${formatDateTime(c.cortadoEn)}` : ''}`;

/**
 * Acciones de la coordinación, con una sola acción principal (naranja, al
 * final) según el estado:
 * - Abierta (sistema nuevo): Imprimir · Modificar · **Cortar guía** · ⋯
 *   (FlowerCargo; facturas, notas y vuelo; pasar cajas; anular).
 * - Cortada: Imprimir · Facturas, notas y vuelo · **Archivo FlowerCargo** (lo que sigue) · ⋯
 *   (reabrir: deshace el corte por si algo salió mal).
 * - Del sistema viejo: se ven pero no se tocan (Imprimir · Archivo FlowerCargo).
 * "Imprimir" (guía madre, guías hijas, manifiesto) está siempre primero, antes y
 * después del corte, como el "Pre-Corte de AWB" del viejo.
 *
 * Cortar y anular vuelven a leer la guía al abrir el diálogo y mandan la versión
 * que mostraron: nadie corta ni borra cajas que no vio.
 */
export function AccionesCoordinacion({
  c,
  onCambio,
}: {
  c: CoordinacionDetalle;
  /** Con la guía ya leída, si se tiene; sin ella se vuelve a pedir. */
  onCambio: (nueva?: CoordinacionDetalle) => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [dialogo, setDialogo] = useState<'cortar' | 'reabrir' | 'anular' | 'flowercargo' | 'corregir' | 'transferir' | 'juego' | null>(null);
  const [motivo, setMotivo] = useState('');
  const [errorMotivo, setErrorMotivo] = useState<string | null>(null);
  /** El servidor pidió confirmar el corte: estas DAE no están vigentes en la fecha de vuelo. */
  const [avisosCorte, setAvisosCorte] = useState<AvisoDaeNoVigente[] | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [menuImprimir, setMenuImprimir] = useState<HTMLElement | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  /** Lo que se veía al abrir el diálogo de cortar o anular, y lo que tiene la guía ahora. */
  const [visto, setVisto] = useState<CoordinacionDetalle | null>(null);
  const [ahora, setAhora] = useState<CoordinacionDetalle | null>(null);
  const [faltantes, setFaltantes] = useState<FaltanteCorte[]>([]);
  const [leyendo, setLeyendo] = useState(false);
  const [errorLectura, setErrorLectura] = useState<string | null>(null);
  /** Descarta la lectura de un diálogo que ya se cerró. */
  const lectura = useRef(0);

  const abierta = c.origen === 'SISTEMA' && c.estado === 'BORRADOR';
  const cortadaPropia = c.origen === 'SISTEMA' && c.estado === 'CORTADO';
  const guia = formatoAwb(c.numeroGuia);
  const normal = ahora?.liquidaciones.find((l) => l.tipo === 'NORMAL');
  const cliente = ahora?.corteExtra ? ahora.liquidaciones.find((l) => l.tipo === 'CORTE_EXTRA') : undefined;

  const cerrar = () => {
    lectura.current++;
    setDialogo(null);
  };

  /** La acción ya está hecha (la respuesta se perdió, o la hizo otra persona): se dice como lo que es, un éxito. */
  const yaHecha = (accion: Accion, nueva: CoordinacionDetalle | null): boolean => {
    if (accion === 'cortar' && nueva?.estado === 'CORTADO') toast.success(`La guía ${guia} ya quedó cortada${cortadaPor(nueva)}.`);
    else if (accion === 'reabrir' && nueva?.estado === 'BORRADOR') toast.success(`La guía ${guia} ya quedó reabierta: se puede modificar.`);
    else if (accion === 'anular' && !nueva) toast.success(`La coordinación ya quedó anulada: la guía ${guia} está libre.`);
    else return false;
    cerrar();
    if (nueva) onCambio(nueva);
    else router.push('/operacion/coordinaciones');
    return true;
  };

  /** La guía como está en el servidor; null = ya no existe (la anularon). */
  const leerGuia = async (): Promise<CoordinacionDetalle | null> => {
    try {
      return await operacionService.coordinacion(c.id);
    } catch (e) {
      if (estadoHttp(e) === 404) return null;
      throw e;
    }
  };

  /**
   * Relee la guía para el diálogo de cortar o anular. Devuelve si cambió desde
   * lo último que mostró el diálogo; null = el diálogo se cerró.
   */
  const releer = async (accion: 'cortar' | 'anular', previa: CoordinacionDetalle): Promise<boolean | null> => {
    const turno = ++lectura.current;
    setLeyendo(true);
    setErrorLectura(null);
    try {
      const [nueva, faltan] = await Promise.all([
        leerGuia(),
        accion === 'cortar' ? operacionService.faltaParaCortar(c.id) : Promise.resolve<FaltanteCorte[]>([]),
      ]);
      if (turno !== lectura.current) return null;
      if (yaHecha(accion, nueva)) return null;
      if (!nueva) {
        toast.error('La coordinación fue anulada.');
        cerrar();
        onCambio();
        return null;
      }
      onCambio(nueva);
      if (nueva.estado !== 'BORRADOR') {
        toast.error(`La guía ya fue cortada${cortadaPor(nueva)}: para anularla hay que reabrirla.`);
        cerrar();
        return null;
      }
      setAhora(nueva);
      setFaltantes(faltan);
      const cambio = nueva.version !== previa.version;
      // Las DAE que se iban a confirmar eran las de antes.
      if (cambio) setAvisosCorte(null);
      return cambio;
    } catch (e) {
      if (turno === lectura.current) setErrorLectura(getErrorMessage(e));
      return false;
    } finally {
      if (turno === lectura.current) setLeyendo(false);
    }
  };

  const abrirConfirmacion = (accion: 'cortar' | 'anular') => {
    setAvisosCorte(null);
    setMotivo('');
    setVisto(c);
    setAhora(null);
    setFaltantes([]);
    setDialogo(accion);
    void releer(accion, c);
  };

  /** Falló cortar, reabrir o anular: se mira cómo quedó la guía antes de decir que no se pudo. */
  const revisarResultado = async (accion: Accion, e: unknown) => {
    let nueva: CoordinacionDetalle | null;
    try {
      nueva = await leerGuia();
    } catch {
      toast.error(`${getErrorMessage(e)} No se sabe si la acción quedó hecha: revisa la guía antes de repetirla.`);
      return;
    }
    if (yaHecha(accion, nueva)) return;
    if (accion === 'reabrir') {
      toast.error(nueva ? getErrorMessage(e) : 'La coordinación fue anulada.');
      if (!nueva) cerrar();
      onCambio(nueva ?? undefined);
      return;
    }
    // Si cambió, el diálogo muestra qué: el mensaje de error sobra.
    if ((await releer(accion, ahora ?? c)) === false) toast.error(getErrorMessage(e));
  };

  const ejecutar = async (accion: Accion) => {
    if (accion === 'reabrir') {
      try {
        motivoReapertura.validateSync(motivo);
        setErrorMotivo(null);
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
        setErrorMotivo(e.message);
        return;
      }
    }
    setTrabajando(true);
    try {
      if (accion === 'cortar') {
        await operacionService.cortarCoordinacion(c.id, { version: ahora?.version, ...(avisosCorte ? { confirmarAvisos: true } : {}) });
        toast.success(
          ahora?.manifiesto?.numero && ahora.manifiesto.secuencial
            ? 'Guía cortada. Lo que sigue: bajar el archivo de FlowerCargo.'
            : 'Guía cortada. Lo que sigue: completar el manifiesto y bajar el archivo de FlowerCargo.',
        );
        cerrar();
        onCambio();
      } else if (accion === 'reabrir') {
        await operacionService.reabrirCoordinacion(c.id, motivo.trim());
        toast.success(`Guía ${guia} reabierta: se puede modificar otra vez.`);
        cerrar();
        onCambio();
      } else {
        await operacionService.anularCoordinacion(c.id, motivo.trim() || undefined, ahora?.version);
        toast.success(`Coordinación anulada: la guía ${guia} vuelve a quedar libre.`);
        router.push('/operacion/coordinaciones');
      }
    } catch (e) {
      const avisos = accion === 'cortar' && !avisosCorte ? avisosParaConfirmar(e) : null;
      if (avisos) setAvisosCorte(avisos);
      else if (resultadoDudoso(e)) await revisarResultado(accion, e);
      else {
        toast.error(getErrorMessage(e));
        // Algo que faltaba y no se veía: la lista del diálogo se pone al día.
        if (accion === 'cortar') await releer('cortar', ahora ?? c);
      }
    } finally {
      setTrabajando(false);
    }
  };

  const fincaDeAviso = (a: AvisoDaeNoVigente) => {
    const g = (ahora ?? c).guias.find((x) => x.lineas.some((l) => l.id === a.idLinea));
    return g?.finca ? g.finca.alias || g.finca.nombre : a.finca || '—';
  };

  /** Se sabe cómo está la guía ahora: recién entonces se puede cortar o anular. */
  const listo = !!ahora && !leyendo && !errorLectura;

  const flowerCargo = c.estado !== 'ANULADO';
  // La guía madre se imprime siempre (también en pre-corte); guías hijas y manifiesto necesitan guías hijas.
  const imprimir = c.estado !== 'ANULADO';
  const hayHijas = c.guias.length > 0;
  const abrirImpresion = (ruta: string) => {
    setMenuImprimir(null);
    window.open(`/imprimir/coordinaciones/${c.id}/${ruta}`, '_blank');
  };
  const botonImprimir = imprimir && (
    <>
      <Button startIcon={<ImprimirIcon />} endIcon={<AbrirIcon />} variant="outlined" onClick={(e) => setMenuImprimir(e.currentTarget)}>
        Imprimir
      </Button>
      <Menu anchorEl={menuImprimir} open={menuImprimir !== null} onClose={() => setMenuImprimir(null)}>
        <MenuItem
          onClick={() => {
            setMenuImprimir(null);
            setDialogo('juego');
          }}
        >
          <ListItemText primary="Juego de documentos…" secondary="Varios en una sola impresión" />
        </MenuItem>
        <Divider sx={{ my: 0.5 }} />
        {[...IMPRESIONES, null, ...OTRAS_IMPRESIONES].map((x) => {
          if (!x) return <Divider key="otros" sx={{ my: 0.5 }} />;
          const deshabilitado = x.necesitaHijas && !hayHijas;
          return (
            <MenuItem key={x.clave} disabled={deshabilitado} onClick={() => abrirImpresion(x.ruta)}>
              <ListItemText primary={x.titulo} secondary={deshabilitado ? 'La coordinación no tiene guías hijas' : x.ayuda} />
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );

  return (
    <>
      {abierta ? (
        <>
          {botonImprimir}
          <Button component={Link} href={`/operacion/coordinaciones/${c.id}/editar`} startIcon={<ModificarIcon />} variant="outlined">
            Modificar
          </Button>
          <Button startIcon={<CortarIcon />} variant="contained" onClick={() => abrirConfirmacion('cortar')}>
            Cortar guía
          </Button>
          <Tooltip title="Más acciones">
            <IconButton aria-label="Más acciones" onClick={(e) => setMenu(e.currentTarget)} sx={{ border: 1, borderColor: 'divider', width: 36, height: 36 }}>
              <MasIcon />
            </IconButton>
          </Tooltip>
          <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
            <MenuItem
              onClick={() => {
                setMenu(null);
                setDialogo('flowercargo');
              }}
            >
              <ListItemIcon>
                <ArchivoIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Archivo FlowerCargo</ListItemText>
            </MenuItem>
            <MenuItem
              disabled={!hayHijas}
              onClick={() => {
                setMenu(null);
                setDialogo('corregir');
              }}
            >
              <ListItemIcon>
                <FacturaIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Facturas, notas y vuelo</ListItemText>
            </MenuItem>
            <MenuItem
              disabled={!hayHijas}
              onClick={() => {
                setMenu(null);
                setDialogo('transferir');
              }}
            >
              <ListItemIcon>
                <TransferirIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Pasar cajas a otra guía</ListItemText>
            </MenuItem>
            <Divider sx={{ my: 0.5 }} />
            <MenuItem
              onClick={() => {
                setMenu(null);
                abrirConfirmacion('anular');
              }}
              sx={{ color: 'error.main' }}
            >
              <ListItemIcon>
                <AnularIcon fontSize="small" color="error" />
              </ListItemIcon>
              <ListItemText>Anular</ListItemText>
            </MenuItem>
          </Menu>
        </>
      ) : (
        <>
          {botonImprimir}
          {c.origen === 'SISTEMA' && c.estado === 'CORTADO' && hayHijas && (
            <Button startIcon={<FacturaIcon />} variant="outlined" onClick={() => setDialogo('corregir')}>
              Facturas, notas y vuelo
            </Button>
          )}
          {/* Después del corte lo que sigue es el archivo de FlowerCargo: va al final, como acción principal. */}
          {flowerCargo && (
            <Button
              startIcon={<ArchivoIcon />}
              variant={c.origen === 'SISTEMA' ? 'contained' : 'outlined'}
              onClick={() => setDialogo('flowercargo')}
            >
              Archivo FlowerCargo
            </Button>
          )}
          {/* Reabrir es la red de seguridad (por si algo salió mal): a mano pero no a la vista. */}
          {cortadaPropia && (
            <>
              <Tooltip title="Más acciones">
                <IconButton aria-label="Más acciones" onClick={(e) => setMenu(e.currentTarget)} sx={{ border: 1, borderColor: 'divider', width: 36, height: 36 }}>
                  <MasIcon />
                </IconButton>
              </Tooltip>
              <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
                <MenuItem
                  onClick={() => {
                    setMenu(null);
                    setMotivo('');
                    setErrorMotivo(null);
                    setDialogo('reabrir');
                  }}
                >
                  <ListItemIcon>
                    <ReabrirIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary="Reabrir guía" secondary="Deshace el corte" />
                </MenuItem>
                <MenuItem component={Link} href={`/operacion/daes/correccion?q=${c.numeroGuia ?? ''}`} disabled={!hayHijas}>
                  <ListItemIcon>
                    <DaeIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary="Corregir la DAE" secondary="Sin reabrir la guía" />
                </MenuItem>
              </Menu>
            </>
          )}
        </>
      )}

      {c.origen === 'SISTEMA' && (
        <>
          <CorregirDialog c={c} abierto={dialogo === 'corregir'} onCerrar={() => setDialogo(null)} onCambio={onCambio} />
          {abierta && <TransferirDialog c={c} abierto={dialogo === 'transferir'} onCerrar={() => setDialogo(null)} onCambio={onCambio} />}
        </>
      )}

      {imprimir && (
        <JuegoDocumentosDialog
          abierto={dialogo === 'juego'}
          onCerrar={() => setDialogo(null)}
          coordinaciones={[{ id: c.id, numeroGuia: c.numeroGuia ?? '' }]}
        />
      )}

      {flowerCargo && (
        <ArchivoFlowerCargo
          c={c}
          abierto={dialogo === 'flowercargo'}
          onCerrar={() => setDialogo(null)}
          onCompletar={c.origen === 'SISTEMA' ? () => setDialogo('corregir') : undefined}
        />
      )}

      <Dialog
        open={dialogo === 'cortar'}
        onClose={trabajando ? undefined : cerrar}
        maxWidth={avisosCorte ? 'sm' : 'xs'}
        fullWidth
      >
        <DialogTitle>{avisosCorte ? `¿Cortar la guía ${guia} con DAE no vigentes?` : `Cortar guía ${guia}`}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5}>
            <EstadoParaConfirmar
              visto={visto}
              ahora={ahora}
              leyendo={leyendo}
              error={errorLectura}
              onReintentar={() => void releer('cortar', ahora ?? c)}
            />
            {listo && faltantes.length > 0 && (
              <Alert severity="warning">
                Falta para cortar:
                <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
                  {faltantes.map((f) => (
                    <li key={`${f.codigo}-${f.mensaje}`}>{f.mensaje}</li>
                  ))}
                </Box>
              </Alert>
            )}
            {avisosCorte && (
              <>
                <Alert severity="warning">
                  Hay DAE que no están vigentes el {formatDate((ahora ?? c).fechaVuelo)}. Para cambiarlas, modifica la coordinación.
                </Alert>
                {avisosCorte.length > 0 && (
                  <TablaAvisosDae
                    filas={avisosCorte.map((a, i) => ({
                      key: `${a.idLinea ?? 'n'}-${i}`,
                      finca: fincaDeAviso(a),
                      dae: a.dae,
                      sugerida: a.sugerida,
                    }))}
                  />
                )}
              </>
            )}
            {listo && (
              <>
                <Typography variant="body2">
                  Guía madre (aerolínea): <strong>{usd(normal?.resumen.total)}</strong>
                </Typography>
                {cliente && (
                  <Typography variant="body2">
                    Cobro al cliente (corte extra): <strong>{usd(cliente.resumen.total)}</strong>
                  </Typography>
                )}
              </>
            )}
            {faltantes.length === 0 && (
              <Alert severity="info" variant="outlined">
                Cortada, la guía ya no se modifica ni se anula, sale del portal de las fincas y pasa al estado de cuenta del
                cliente. Si algo sale mal, se reabre desde «⋯ → Reabrir guía».
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={cerrar} disabled={trabajando}>
            Cancelar
          </Button>
          {(faltantes.length > 0 || avisosCorte) && (
            <Button
              component={Link}
              href={`/operacion/coordinaciones/${c.id}/editar`}
              variant={faltantes.length > 0 ? 'contained' : 'outlined'}
              startIcon={<ModificarIcon />}
              disabled={trabajando}
            >
              Modificar
            </Button>
          )}
          {faltantes.length === 0 && (
            <Button
              variant="contained"
              onClick={() => ejecutar('cortar')}
              disabled={trabajando || !listo}
              startIcon={trabajando ? <CircularProgress size={16} color="inherit" /> : <CortarIcon />}
            >
              {avisosCorte ? 'Cortar de todos modos' : 'Cortar guía'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Dialog open={dialogo === 'reabrir'} onClose={trabajando ? undefined : cerrar} maxWidth="xs" fullWidth>
        <DialogTitle>¿Reabrir la guía {guia}?</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Typography variant="body2">
              Vuelve a quedar abierta, como antes del corte: se puede modificar y, si el vuelo es de hoy en adelante, las fincas
              la ven otra vez en su portal. No se borra nada: lo que cargaron las fincas y los valores quedan igual.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Mientras esté abierta sale del estado de cuenta del cliente y el cliente la ve «en preparación». Si cambias algo y ya
              mandaste el archivo de FlowerCargo, vuelve a generarlo después del nuevo corte.
            </Typography>
            <TextField
              label="Motivo"
              required
              autoFocus
              value={motivo}
              onChange={(e) => {
                setMotivo(e.target.value);
                setErrorMotivo(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !trabajando) void ejecutar('reabrir');
              }}
              error={!!errorMotivo}
              helperText={errorMotivo ?? 'Queda en el historial de la guía.'}
              size="small"
              fullWidth
              placeholder="P. ej. la aerolínea cambió el peso cobrable"
              inputProps={{ maxLength: 200 }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={cerrar} disabled={trabajando}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={() => ejecutar('reabrir')}
            disabled={trabajando}
            startIcon={trabajando ? <CircularProgress size={16} color="inherit" /> : <ReabrirIcon />}
          >
            Reabrir guía
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialogo === 'anular'} onClose={trabajando ? undefined : cerrar} maxWidth="xs" fullWidth>
        <DialogTitle>¿Anular la coordinación?</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Typography variant="body2">
              Se borran sus guías hijas y la guía {guia} vuelve al stock como libre. Los números de guía hija usados no se
              reutilizan. Queda constancia de quién la anuló, cuándo y lo que tenía.
            </Typography>
            <EstadoParaConfirmar
              visto={visto}
              ahora={ahora}
              leyendo={leyendo}
              error={errorLectura}
              onReintentar={() => void releer('anular', ahora ?? c)}
            />
            <TextField
              label="Motivo (opcional)"
              autoFocus
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              size="small"
              fullWidth
              placeholder="P. ej. la aerolínea cambió el número de guía"
              inputProps={{ maxLength: 200 }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={cerrar} disabled={trabajando}>
            Cancelar
          </Button>
          <Button color="error" variant="contained" onClick={() => ejecutar('anular')} disabled={trabajando || !listo}>
            Anular
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
