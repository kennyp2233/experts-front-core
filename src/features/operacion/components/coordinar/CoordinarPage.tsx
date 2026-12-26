'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isAxiosError } from 'axios';
import useSWR, { useSWRConfig } from 'swr';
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
  LinearProgress,
  Paper,
  Snackbar,
  Stack,
  Typography,
} from '@mui/material';
import { ArrowBack as VolverIcon, Save as GrabarIcon } from '@mui/icons-material';
import { useAuth } from '@/features/auth';
import { AppPage, VolverLink } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { formatDate, formatDateTime, getErrorMessage } from '@/shared/utils';
import { claveCoordinacion, useCoordinacionAlDia } from '../../hooks/useCoordinaciones';
import { operacionService } from '../../services/operacion.service';
import type { AvisoDaeNoVigente, CoordinacionDetalle, Opcion, ParametrosCoordinacion, ValoresLiquidacion } from '../../types/coordinacion';
import { formatoAwb, num, plural, usd } from '../../utils/formato';
import { AvisosCoordinacion } from './AvisosCoordinacion';
import { AvisosDaeDialog } from './AvisosDaeDialog';
import {
  type Borrador,
  borrarBorrador,
  claveBorrador,
  guardarBorrador,
  juntarConLoUltimo,
  nuevoAutor,
  ultimoBorrador,
} from './borrador';
import { DaeIncompletaDialog } from './DaeIncompletaDialog';
import { AvisoEbfPendiente } from '../ebf/AvisoEbfPendiente';
import { vaConEbf } from '../ebf/estadoEbf';
import { CabeceraCoordinacion } from './CabeceraCoordinacion';
import {
  aDto,
  cabeceraEditada,
  CabeceraForm,
  type CampoAerolinea,
  cargosFueraDePeso,
  conSugerencias,
  daesIncompletas,
  desdeDetalle,
  erroresLinea,
  escritosAMano,
  faltantes as calcularFaltantes,
  FormCoordinar,
  formVacio,
  hayNumerosMal,
  ID_CAMPO,
  lineaCompleta,
  LineaForm,
  lineasDelPedido,
  liquidacionEditada,
  LiquidacionForm,
  lineaVacia,
  numero,
  prefijoDae,
  proponerCabecera,
  recalcularLinea,
  sinCargosPropuestos,
  sinEditar,
  texto,
  tieneVariasMarcas,
} from './formulario';
import { LineasEditor } from './LineasEditor';
import { LiquidacionEditor } from './LiquidacionEditor';
import { RepartirFincaDialog } from './RepartirFincaDialog';
import { enterAvanza, useAtajos } from './teclado';
import { useAtrasConCambios } from './useAtrasConCambios';

const nums = { fontVariantNumeric: 'tabular-nums' } as const;

/** Lleva la pantalla hasta un campo y lo deja listo para escribir. */
function irACampo(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.focus({ preventScroll: true });
}

/** Pone el cursor en un campo cuando la pantalla ya se dibujó. */
const enfocarLuego = (id: string) => setTimeout(() => document.getElementById(id)?.focus({ preventScroll: true }), 0);

/** `salida` cuando se pulsó Atrás en el navegador (las demás son direcciones). */
const ATRAS = 'atras';
/** `salida` cuando se pulsó Cerrar sesión en el menú. */
const SESION = 'sesion';

const nombresDe = (c: CoordinacionDetalle): Record<number, string> =>
  Object.fromEntries(c.guias.filter((g) => g.finca).map((g) => [g.finca!.id, g.finca!.alias || g.finca!.nombre]));

/** Otra persona grabó la coordinación desde que se abrió (409): quién y cuándo, si se sabe. */
function cambioAjeno(e: unknown): { por?: string; en?: string } | null {
  if (!isAxiosError(e) || e.response?.status !== 409) return null;
  const d = e.response.data as { codigo?: string; modificadoPor?: string; modificadoEn?: string } | undefined;
  return d?.codigo === 'COORDINACION_CAMBIADA' ? { por: d.modificadoPor, en: d.modificadoEn } : null;
}

/** La guía elegida ya no se puede usar: otra persona la coordinó, se prestó o se anuló. */
const guiaOcupada = (e: unknown) =>
  isAxiosError(e) && e.response?.status === 409 && /^La guía .+ está (coordinada|prestada|anulada)/.test(getErrorMessage(e));

/** Un monto de la barra de abajo. */
function Monto({ label, valor, color }: { label: string; valor: string; color?: string }) {
  return (
    <Box sx={{ textAlign: 'right' }}>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ lineHeight: 1.2 }}>
        {label}
      </Typography>
      <Typography variant="subtitle1" fontWeight={700} color={color} sx={{ ...nums, lineHeight: 1.3 }}>
        {valor}
      </Typography>
    </Box>
  );
}

/**
 * Crear o modificar una coordinación del sistema nuevo. Cada cambio se calcula
 * en el servidor (mismas reglas que al grabar): guías hijas, totales y
 * liquidación. Los totales y el botón de grabar quedan fijos abajo.
 */
export function CoordinarPage({ id }: { id?: number }) {
  const toast = useToast();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { mutate: refrescar } = useSWRConfig();
  const { coordinacion, error: errorCarga, mutate: recargar } = useCoordinacionAlDia(id ?? null);
  // Un enlace viejo a una coordinación que después se anuló lleva a lo que tenía, como en el detalle.
  const noExiste = isAxiosError(errorCarga) && errorCarga.response?.status === 404;
  const { data: anulada, isLoading: buscandoAnulada } = useSWR(
    id && noExiste ? ['operacion/coordinacion/anulada-de', id] : null,
    () => operacionService.anuladaDe(id!),
    { shouldRetryOnError: false },
  );
  const [form, setForm] = useState<FormCoordinar | null>(id ? null : formVacio());
  const [nombresFinca, setNombresFinca] = useState<Record<number, string>>({});
  const [guardando, setGuardando] = useState(false);
  const [intentoGuardar, setIntentoGuardar] = useState(false);
  /** El usuario cambió algo (para avisar antes de salir sin grabar). */
  const [tocado, setTocado] = useState(false);
  /** Adónde quería ir cuando se le preguntó si sale sin grabar. */
  const [salida, setSalida] = useState<string | null>(null);
  const { irA, salirAtras } = useAtrasConCambios(tocado, () => setSalida(ATRAS));

  /** Al modificar: la coordinación como se cargó, para saber qué cambió cada uno si otra persona graba. */
  const [inicial, setInicial] = useState<FormCoordinar | null>(null);
  /** Sin saber quién es, no se guarda ni se ofrece nada: podría ser lo de otra persona. */
  const claveLocal = user?.id ? claveBorrador(user.id, id) : null;
  const [autor, setAutor] = useState(nuevoAutor);
  /** Lo que quedó sin grabar la vez anterior: se ofrece, nunca se pone solo. */
  const [ofrecido, setOfrecido] = useState<Borrador | null>(null);
  const [avisoRecuperado, setAvisoRecuperado] = useState<string | null>(null);
  /** Por qué no se grabó; queda a la vista hasta volver a grabar. */
  const [errorGrabar, setErrorGrabar] = useState<ReactNode>(null);
  const [conflicto, setConflicto] = useState<{ por?: string; en?: string } | null>(null);
  /** La última fila quitada, para deshacer. */
  const [quitada, setQuitada] = useState<{ linea: LineaForm; indice: number } | null>(null);

  /** Se pidió ver la columna "Marca" aunque todavía haya una sola. */
  const [verMarcas, setVerMarcas] = useState(false);
  const [repartiendo, setRepartiendo] = useState(false);
  /** Cambió la fecha de vuelo: al llegar el cálculo se revisan las DAE; con alguna no vigente, se pregunta. */
  const [revisionDae, setRevisionDae] = useState<'pendiente' | 'abierta' | null>(null);
  /** Se pidió grabar con filas sin DAE o con la DAE a medias. */
  const [confirmarDae, setConfirmarDae] = useState<{ otra: boolean } | null>(null);

  // Al modificar, mientras se carga: los de la aerolínea grabada.
  const idAerolinea = (form ? form.cabecera.idAerolinea : coordinacion?.aerolinea?.id) ?? null;
  const { data: parametros, error: errorParametros } = useSWR<ParametrosCoordinacion>(
    form || coordinacion ? ['operacion/coordinar/parametros', idAerolinea] : null,
    () => operacionService.parametrosCoordinacion(idAerolinea),
    { revalidateOnFocus: false, keepPreviousData: true },
  );

  // Al modificar: cargar la coordinación en el formulario una sola vez, cuando ya se sabe qué valores
  // son los calculados (sin los parámetros se carga igual, con todo como escrito a mano).
  useEffect(() => {
    if (id && coordinacion && !form && (parametros || errorParametros)) {
      const cargada = desdeDetalle(coordinacion, parametros);
      setForm(cargada);
      setInicial(cargada);
      setVerMarcas(new Set(coordinacion.marcas.map((m) => m.consignatario?.id)).size > 1);
      setNombresFinca(nombresDe(coordinacion));
    }
  }, [id, coordinacion, form, parametros, errorParametros]);

  const idAnulada = form ? undefined : anulada?.id;
  useEffect(() => {
    if (idAnulada) router.replace(`/operacion/coordinaciones/anuladas/${idAnulada}`);
  }, [idAnulada, router]);

  // Una coordinación nueva empieza por el consignatario.
  useEffect(() => {
    if (!id) document.getElementById(ID_CAMPO.consignatario)?.focus({ preventScroll: true });
  }, [id]);

  // El borrador se busca cuando ya se sabe quién es el usuario (el de esta pantalla no se ofrece).
  const autorActual = useRef(autor);
  useEffect(() => {
    autorActual.current = autor;
  });
  useEffect(() => {
    const b = claveLocal ? ultimoBorrador(claveLocal) : null;
    if (b && b.autor !== autorActual.current) setOfrecido(b);
  }, [claveLocal]);

  // Lo escrito se guarda en el navegador con una pausa corta, y enseguida si se cierra la página o se sale de la pantalla.
  const guardarAlSalir = useRef<(() => void) | null>(null);
  useEffect(() => {
    guardarAlSalir.current = null;
    if (!tocado || !claveLocal || !form) return;
    const guardar = () => guardarBorrador(claveLocal, { autor, en: Date.now(), form, base: inicial, nombresFinca, verMarcas });
    guardarAlSalir.current = guardar;
    const t = setTimeout(guardar, 800);
    window.addEventListener('pagehide', guardar);
    return () => {
      clearTimeout(t);
      window.removeEventListener('pagehide', guardar);
    };
  }, [tocado, claveLocal, form, inicial, nombresFinca, verMarcas, autor]);
  // Lo grabado o descartado ya no se guarda (ver `borrarBorrador`).
  useEffect(() => () => guardarAlSalir.current?.(), []);

  // Cálculo en el servidor, 500 ms después del último cambio.
  const dto = useMemo(() => (form ? aDto(form) : null), [form]);
  const dtoJson = dto ? JSON.stringify(dto) : null;
  // Las filas del pedido, en su orden: los avisos del servidor vienen con esa posición.
  const filasPedido = form && dto ? lineasDelPedido(form).map((l) => l.key).join(',') : '';
  // Con un número mal escrito no se calcula: queda lo último, marcado "sin actualizar".
  const numerosMal = useMemo(() => !!form && hayNumerosMal(form), [form]);
  const [simKey, setSimKey] = useState<string | null>(null);
  const [simFilas, setSimFilas] = useState('');
  useEffect(() => {
    if (numerosMal) return;
    const t = setTimeout(() => {
      setSimKey(dtoJson);
      setSimFilas(filasPedido);
    }, 500);
    return () => clearTimeout(t);
  }, [dtoJson, filasPedido, numerosMal]);
  const {
    data: simulada,
    error: errorSim,
    isValidating: simulando,
  } = useSWR(
    simKey ? ['operacion/coordinar/simular', simKey, simFilas] : null,
    async () => {
      const pedido = JSON.parse(simKey!) as NonNullable<typeof dto>;
      return {
        armada: await operacionService.simular(pedido, id),
        pedido: simKey,
        idGuiaMadre: pedido.idGuiaMadre,
        filas: simFilas.split(','),
      };
    },
    {
      keepPreviousData: true,
      revalidateOnFocus: false,
      shouldRetryOnError: false,
    },
  );
  const armadaUltima = simulada?.armada;
  // Sin guía, marca o fincas completas no hay nada que mostrar.
  const armada = dto ? armadaUltima : undefined;
  // Con otra guía (o ninguna todavía), los cargos del último cálculo pueden ser de otra aerolínea.
  const calculoDeEstaGuia = !!simulada && simulada.idGuiaMadre === form?.cabecera.idGuiaMadre;

  // DAE no vigentes, por fila. Se descartan los de filas que cambiaron desde ese cálculo.
  const avisosDae = useMemo(() => {
    const out = new Map<string, AvisoDaeNoVigente>();
    for (const a of dto ? (simulada?.armada.avisos ?? []) : []) {
      if (a.tipo !== 'DAE_NO_VIGENTE') continue;
      const l = form?.lineas.find((x) =>
        a.indice !== undefined ? x.key === simulada!.filas[a.indice] : a.idLinea !== null && x.idLinea === a.idLinea,
      );
      if (l && l.dae.trim() === a.dae.trim()) out.set(l.key, a);
    }
    return out;
  }, [dto, simulada, form]);
  // Las propuestas por el registro (en cursiva) se vuelven a proponer solas: no se preguntan.
  const daePorRevisar = (form?.lineas ?? []).flatMap((l) => {
    const a = avisosDae.get(l.key);
    return a && !(l.auto.dae && a.sugerida) ? [{ key: l.key, aviso: a, idFinca: l.idFinca }] : [];
  });
  const calculoAlDia = !!simulada && simulada.pedido === dtoJson && !simulando && !numerosMal;
  const hayDaePorRevisar = daePorRevisar.length > 0;
  useEffect(() => {
    if (revisionDae && calculoAlDia) setRevisionDae(hayDaePorRevisar ? 'abierta' : null);
  }, [revisionDae, calculoAlDia, hayDaePorRevisar]);

  /** El campo que se iba a corregir cuando se abrió el aviso de vigencia: se va a él al cerrarlo. */
  const corregirDespues = useRef<string | null>(null);
  const cerrarAvisosDae = () => {
    setRevisionDae(null);
    const campo = corregirDespues.current;
    corregirDespues.current = null;
    if (campo) setTimeout(() => irACampo(campo), 300);
  };
  const reemplazarDaes = () => {
    setTocado(true);
    const nuevas = new Map(daePorRevisar.filter((x) => x.aviso.sugerida).map((x) => [x.key, x.aviso.sugerida!]));
    setForm(
      (f) =>
        f && {
          ...f,
          lineas: f.lineas.map((l) => (nuevas.has(l.key) ? { ...l, dae: nuevas.get(l.key)!, auto: { ...l.auto, dae: false } } : l)),
        },
    );
    cerrarAvisosDae();
  };

  // Lo que nadie editó sigue al cálculo: tarifa y cargos a la aerolínea y al peso, el handling a la
  // ficha del cliente y el cobro al cliente a la última guía de la marca. Al modificar, nada se mueve
  // hasta que la persona cambia algo: abrir y grabar no altera ningún monto.
  const aplicaSugerencias = !id || tocado;
  useEffect(() => {
    if (armadaUltima && calculoDeEstaGuia && aplicaSugerencias) setForm((f) => f && conSugerencias(f, armadaUltima));
  }, [armadaUltima, calculoDeEstaGuia, aplicaSugerencias]);

  // Avisar antes de salir con cambios sin grabar: al cerrar o recargar la pestaña, y al
  // hacer clic en cualquier enlace de la app (menú lateral incluido) o en Cerrar sesión.
  useEffect(() => {
    if (!tocado) return;
    const antesDeCerrar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const alClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      // Es un botón del menú, no un enlace: se reconoce por su nombre.
      if ((e.target as HTMLElement | null)?.closest('button[aria-label="Cerrar sesión"]')) {
        e.preventDefault();
        e.stopPropagation();
        setSalida(SESION);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setSalida(url.pathname + url.search);
    };
    window.addEventListener('beforeunload', antesDeCerrar);
    document.addEventListener('click', alClic, true);
    return () => {
      window.removeEventListener('beforeunload', antesDeCerrar);
      document.removeEventListener('click', alClic, true);
    };
  }, [tocado]);

  // ---- cambios (los que hace el usuario marcan el formulario como tocado) ----

  const cambiarCabecera = (cambios: Partial<CabeceraForm>) => {
    setTocado(true);
    if (cambios.fechaVuelo !== undefined) {
      setRevisionDae(cambios.fechaVuelo && form?.lineas.some(lineaCompleta) ? 'pendiente' : null);
    }
    const nueva = form && cabeceraEditada(form, cambios, inicial);
    if (form && nueva?.cabecera.idAerolinea && nueva.cabecera.idAerolinea !== form.cabecera.idAerolinea) {
      const aMano = escritosAMano(nueva);
      if (aMano.length) {
        toast.warning(`Con esta aerolínea se mantiene lo que escribiste a mano: ${aMano.join(', ')}. Revísalo, o pulsa F3 para usar lo de la aerolínea.`, 12_000);
      }
    }
    setForm((f) => f && cabeceraEditada(f, cambios, inicial));
  };

  // El formulario de ahora, para avisar qué se propuso cuando llega la respuesta.
  const formActual = useRef(form);
  useEffect(() => {
    formActual.current = form;
  });
  const alElegirConsignatario = useCallback(
    async (idConsignatario: number | null) => {
      if (!idConsignatario) return;
      // Si mientras tanto se eligió otra marca, esta respuesta ya no sirve.
      const sigue = (f: FormCoordinar | null) => f?.cabecera.idConsignatario === idConsignatario;
      try {
        const s = await operacionService.sugerenciaConsignatario(idConsignatario);
        const f = formActual.current;
        if (!f || !sigue(f)) return;
        setForm((x) => (x && sigue(x) ? proponerCabecera(x, s).form : x));
        const { form: propuesta, conservados, puestos } = proponerCabecera(f, s);
        const frases = [
          puestos > 0 &&
            (s.ultima
              ? `Datos propuestos de la última coordinación de esta marca (${formatDate(s.ultima.fechaVuelo)}). Revísalos.`
              : 'Se propuso el destino final de la ficha de esta marca. Revísalo.'),
          conservados.length > 0 && `Se dejó como estaba, aunque la última vez fue distinto: ${conservados.join(', ')}.`,
        ].filter(Boolean);
        if (frases.length) toast.info(frases.join(' '));
        else if (!propuesta.cabecera.idDestinoAwb || !propuesta.cabecera.idAgenciaIata) {
          toast.info('Esta marca no tiene coordinaciones anteriores: completa el destino y la agencia.');
        }
      } catch {
        // Sin sugerencias se escribe a mano; solo importa si quedaron las de otra marca.
        const f = formActual.current;
        if (f && sigue(f) && Object.keys(f.propuestos).some((k) => k !== 'pago')) {
          toast.warning('No se pudieron traer los datos de esta marca: revisa la aerolínea, los destinos y la agencia.');
        }
      }
    },
    [toast],
  );

  const cambiarLinea = (key: string, cambios: Partial<LineaForm>, finca?: Opcion | null) => {
    setTocado(true);
    if (finca) setNombresFinca((n) => ({ ...n, [finca.id]: finca.nombre }));
    setForm((f) => {
      if (!f) return f;
      const lineas = f.lineas.map((l) => {
        if (l.key !== key) return l;
        let nueva: LineaForm = { ...l, ...cambios };
        if (finca && 'idFinca' in cambios) {
          // Medidas de la caja de la finca y la DAE que ya tenga en otra fila.
          const m = finca.extra as { largo?: number | null; ancho?: number | null; alto?: number | null } | undefined;
          if (nueva.auto.medidas && m) {
            nueva = { ...nueva, largo: texto(m.largo), ancho: texto(m.ancho), alto: texto(m.alto) };
          }
          const otra = f.lineas.find((x) => x.key !== key && x.idFinca === finca.id && x.dae.trim().length > 12);
          if (otra && nueva.dae.trim().length <= 12) nueva.dae = otra.dae;
        }
        return recalcularLinea(nueva, parametros);
      });
      return { ...f, lineas };
    });
  };

  // DAE del registro (el F2 "Obtiene FUE" del viejo): para cada finca de una fila
  // con la DAE propuesta (no escrita a mano), la vigente para el destino final y
  // la fecha de vuelo. Si cambia la fecha o el destino, se vuelven a proponer.
  const [daesRegistro, setDaesRegistro] = useState<Record<number, { dae: string; hasta: string } | null>>({});
  const idDestinoDae = form ? (form.cabecera.idDestinoFinalDocs ?? form.cabecera.idDestinoAwb) : null;
  const fechaDae = form?.cabecera.fechaVuelo ?? '';
  const fincasDae = form
    ? [...new Set(form.lineas.filter((l) => l.auto.dae && l.idFinca).map((l) => l.idFinca!))].sort((a, b) => a - b).join(',')
    : '';
  useEffect(() => {
    if (!idDestinoDae || !fechaDae || !fincasDae) return;
    let vigente = true;
    const t = setTimeout(async () => {
      try {
        const r = await operacionService.daesVigentes(fincasDae.split(',').map(Number), idDestinoDae, fechaDae);
        if (!vigente) return;
        setDaesRegistro((prev) => ({ ...prev, ...r }));
        setForm((f) => {
          if (!f) return f;
          let cambio = false;
          const lineas = f.lineas.map((l) => {
            const s = l.auto.dae && l.idFinca ? r[l.idFinca] : undefined;
            if (!s || s.dae === l.dae) return l;
            cambio = true;
            return { ...l, dae: s.dae };
          });
          return cambio ? { ...f, lineas } : f;
        });
      } catch {
        // Sin registro: la DAE se escribe a mano, como siempre.
      }
    }, 300);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [idDestinoDae, fechaDae, fincasDae]);

  /** Fila nueva: copia producto, tipo de caja y el comienzo de la DAE de la última (o duplica una fila). */
  const agregarLinea = (duplicarKey?: string) => {
    setTocado(true);
    // La clave se crea afuera del updater (React puede llamarlo dos veces).
    const nuevaKey = lineaVacia().key;
    setForm((f) => {
      if (!f) return f;
      const base = duplicarKey ? f.lineas.find((l) => l.key === duplicarKey) : undefined;
      const ultima = f.lineas[f.lineas.length - 1];
      const nueva = base
        ? { ...base, key: nuevaKey, idLinea: undefined, registro: undefined, grabada: undefined, auto: { ...base.auto } }
        : lineaVacia({
            key: nuevaKey,
            ...(ultima ? { idProducto: ultima.idProducto, idTipoCaja: ultima.idTipoCaja, dae: prefijoDae(ultima.dae) } : {}),
          });
      const lineas = [...f.lineas];
      const i = base ? lineas.findIndex((l) => l.key === duplicarKey) + 1 : lineas.length;
      lineas.splice(i, 0, nueva);
      return { ...f, lineas };
    });
    // La fila nueva queda lista para elegir la finca.
    if (!duplicarKey) setTimeout(() => document.getElementById(ID_CAMPO.fila(nuevaKey, 'finca'))?.focus(), 0);
  };

  /**
   * "Ingreso Peso Neto" del sistema viejo: reparte el peso de la báscula entre
   * las filas con cajas, según su peso actual (o sus cajas), en kilos enteros;
   * el resto va a la fila más grande. Devuelve el problema, si lo hay.
   */
  const repartirPeso = (total: number): string | null => {
    if (!form) return null;
    if (form.lineas.some((l) => erroresLinea(l).some((e) => e.campo === 'cajas'))) return 'Corrige primero las cajas marcadas en rojo.';
    const conCajas = form.lineas.filter((l) => (numero(l.cajas) ?? 0) > 0);
    if (conCajas.length === 0) return 'No hay filas con cajas para repartir el peso.';
    const porKg = conCajas.every((l) => (numero(l.pesoKg) ?? 0) > 0);
    const peso = (l: LineaForm) => (porKg ? numero(l.pesoKg)! : numero(l.cajas)!);
    const suma = conCajas.reduce((a, l) => a + peso(l), 0);
    const reparto = new Map(conCajas.map((l) => [l.key, Math.floor((total * peso(l)) / suma)]));
    const resto = Math.round(total) - [...reparto.values()].reduce((a, b) => a + b, 0);
    const mayor = conCajas.reduce((a, l) => (peso(l) > peso(a) ? l : a));
    reparto.set(mayor.key, reparto.get(mayor.key)! + resto);
    if ([...reparto.values()].some((kg) => kg <= 0)) {
      return 'Con ese peso alguna finca queda en 0 kg: realiza el ajuste de pesos manualmente.';
    }
    setTocado(true);
    setForm(
      (f) =>
        f && {
          ...f,
          lineas: f.lineas.map((l) =>
            reparto.has(l.key) ? recalcularLinea({ ...l, pesoKg: texto(reparto.get(l.key)!, 0), auto: { ...l.auto, pesoKg: false } }, parametros) : l,
          ),
        },
    );
    return null;
  };

  const quitarLinea = (key: string) => {
    if (!form) return;
    const indice = form.lineas.findIndex((l) => l.key === key);
    if (indice < 0) return;
    setTocado(true);
    setQuitada({ linea: form.lineas[indice], indice });
    setForm((f) => f && { ...f, lineas: f.lineas.filter((l) => l.key !== key) });
    // El cursor pasa a la fila que quedó en su lugar (o a la anterior, si era la última).
    const vecina = form.lineas[indice + 1] ?? form.lineas[indice - 1];
    if (vecina) enfocarLuego(ID_CAMPO.fila(vecina.key, 'finca'));
  };

  const deshacerQuitar = () => {
    if (!quitada) return;
    const { linea, indice } = quitada;
    setQuitada(null);
    setTocado(true);
    setForm((f) => {
      if (!f || f.lineas.some((l) => l.key === linea.key)) return f;
      const lineas = [...f.lineas];
      lineas.splice(indice, 0, linea);
      return { ...f, lineas };
    });
    enfocarLuego(ID_CAMPO.fila(linea.key, 'finca'));
  };

  const cambiarLiquidacion = (campo: keyof ValoresLiquidacion, valor: string) => {
    setTocado(true);
    setForm((f) => f && liquidacionEditada(f, campo, valor));
  };

  const cambiarCliente = (campo: keyof ValoresLiquidacion, valor: string) => {
    setTocado(true);
    setForm((f) => f && { ...f, cliente: { ...f.cliente, [campo]: valor }, clienteAuto: false });
  };

  const aplicarSugerencias = (cambios: LiquidacionForm) => {
    setTocado(true);
    setForm((f) => f && { ...f, cliente: { ...f.cliente, ...cambios }, clienteAuto: false });
  };

  /** Vuelve a lo que da la aerolínea: todo (F3) o solo los cargos que se piden. */
  const recalcular = (campos?: CampoAerolinea[]) => {
    setTocado(true);
    setForm((f) => {
      if (!f || !armadaUltima) return f;
      const libre = sinEditar(f, campos);
      // Sin la guía de esta aerolínea quedan vacíos: los pone el cálculo cuando se elija.
      return calculoDeEstaGuia ? conSugerencias(libre, armadaUltima) : sinCargosPropuestos(libre);
    });
  };

  // Al elegir la aerolínea (sin guía todavía) se propone su primera guía libre: la virtual
  // de menor número y, si no hay, la normal más antigua (Proc_6FFB80 del sistema viejo).
  // Una sola vez por aerolínea: si después borra la guía para buscar otra, no se vuelve a proponer.
  // Si la aerolínea queda vacía (una marca sin historial), se empieza de nuevo.
  const sinAerolinea = !form?.cabecera.idAerolinea;
  const aerolineaSinGuia = !id && form?.cabecera.idAerolinea && !form.cabecera.idGuiaMadre ? form.cabecera.idAerolinea : null;
  const guiaPropuestaPara = useRef<number | null>(null);
  useEffect(() => {
    if (sinAerolinea) guiaPropuestaPara.current = null;
    if (!aerolineaSinGuia || guiaPropuestaPara.current === aerolineaSinGuia) return;
    guiaPropuestaPara.current = aerolineaSinGuia;
    let vigente = true;
    operacionService
      .opciones('guias', '', undefined, aerolineaSinGuia, 1)
      .then((ops) => {
        const g = ops[0];
        if (!vigente || !g) return;
        setForm((f) =>
          f && !f.cabecera.idGuiaMadre && f.cabecera.idAerolinea === aerolineaSinGuia
            ? { ...f, cabecera: { ...f.cabecera, idGuiaMadre: g.id }, propuestos: { ...f.propuestos, idGuiaMadre: true } }
            : f,
        );
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [aerolineaSinGuia, sinAerolinea]);

  // Las filas recalculan sus valores sugeridos cuando llegan los parámetros.
  useEffect(() => {
    if (parametros) setForm((f) => f && { ...f, lineas: f.lineas.map((l) => recalcularLinea(l, parametros)) });
  }, [parametros]);

  // ---- grabar ----

  const faltantes = form ? calcularFaltantes(form, nombresFinca, parametros?.etiquetasAgencia) : [];
  const daesMal = form ? daesIncompletas(form, nombresFinca) : [];
  const errores = new Set(intentoGuardar ? [...faltantes, ...daesMal].map((f) => f.campo) : []);
  const errorSimulacion = dto && errorSim ? getErrorMessage(errorSim) : null;
  // La DAE incompleta ya se marca en su fila; no se repite como advertencia.
  const advertencias = (armada?.advertencias ?? []).filter((a) => !a.includes('"-"') && !a.includes('no tiene el formato'));

  /**
   * El pedido con lo calculado al día. Si se graba enseguida de cambiar el peso o la aerolínea, el
   * cálculo todavía no llegó y los cargos serían los de antes: se calcula primero. Se repite mientras el
   * pedido cambie: el PCA sale de los otros cargos y necesita una segunda vuelta.
   */
  const pedidoAlDia = async (f: FormCoordinar, pedido: NonNullable<typeof dto>) => {
    if (calculoAlDia || !aplicaSugerencias) return pedido;
    let alDia = pedido;
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      const a = await operacionService.simular(alDia, id);
      f = conSugerencias(f, a);
      setForm((x) => x && conSugerencias(x, a));
      const siguiente = aDto(f) ?? alDia;
      if (JSON.stringify(siguiente) === JSON.stringify(alDia)) break;
      alDia = siguiente;
    }
    return alDia;
  };

  /** Las listas de guías libres ya consultadas quedaron viejas. */
  const refrescarGuias = () =>
    refrescar((k) => Array.isArray(k) && k[0] === 'operacion/opciones' && k[1] === 'guias').catch(() => undefined);

  /** Por qué no se grabó. Si otra persona la anuló mientras tanto, quién y cuándo, con el enlace a lo que tenía. */
  const explicarError = async (e: unknown): Promise<ReactNode> => {
    const a =
      id && isAxiosError(e) && e.response?.status === 404 ? await operacionService.anuladaDe(id).catch(() => null) : null;
    if (!a) return getErrorMessage(e);
    return (
      <>
        {a.anuladoPor ?? 'otra persona'} anuló esta coordinación ({formatDateTime(a.anuladoEn)}) mientras la tenías abierta. Lo que
        escribiste no se grabó.{' '}
        {/* En otra pestaña: aquí sigue lo escrito, por si hay que copiarlo. */}
        <Link href={`/operacion/coordinaciones/anuladas/${a.id}`} target="_blank">
          Ver la coordinación anulada
        </Link>
      </>
    );
  };

  const grabar = async (otra = false, conDaeIncompleta = false) => {
    setIntentoGuardar(true);
    if (!form) return;
    if (faltantes.length > 0) {
      toast.warning(
        faltantes.length === 1
          ? `Para grabar: ${faltantes[0].mensaje}`
          : `Hay ${faltantes.length} datos por completar o corregir. El primero: ${faltantes[0].mensaje}`,
      );
      irACampo(faltantes[0].campo);
      return;
    }
    if (!dto) return;
    if (daesMal.length > 0 && !conDaeIncompleta) {
      setConfirmarDae({ otra });
      return;
    }
    setGuardando(true);
    setErrorGrabar(null);
    try {
      const pedido = await pedidoAlDia(form, dto);
      const r = id ? await operacionService.actualizarCoordinacion(id, pedido) : await operacionService.crearCoordinacion(pedido);
      setTocado(false);
      setConflicto(null);
      setRevisionDae(null);
      setQuitada(null);
      if (claveLocal) borrarBorrador(claveLocal, autor);
      // El detalle no puede mostrar lo de antes: se olvida y lo vuelve a pedir.
      if (id) await refrescar(claveCoordinacion(id), undefined);
      toast.success(`Coordinación N° ${(r as { numero?: number | null }).numero ?? r.id} grabada. Queda abierta hasta el corte.`);
      if (otra) {
        // "Grabar y nueva": otra coordinación del mismo día de vuelo.
        const vacio = formVacio();
        setForm({ ...vacio, cabecera: { ...vacio.cabecera, fechaVuelo: form.cabecera.fechaVuelo } });
        setNombresFinca({});
        setVerMarcas(false);
        setIntentoGuardar(false);
        setAvisoRecuperado(null);
        setAutor(nuevoAutor());
        // Se vuelve a proponer guía aunque se repita la aerolínea.
        guiaPropuestaPara.current = null;
        refrescarGuias();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        enfocarLuego(ID_CAMPO.consignatario);
      } else {
        irA(`/operacion/coordinaciones/${r.id}`);
      }
    } catch (e) {
      const cambio = cambioAjeno(e);
      if (cambio) {
        setConflicto(cambio);
      } else if (guiaOcupada(e)) {
        guiaPropuestaPara.current = null;
        refrescarGuias();
        setForm((f) => f && { ...f, cabecera: { ...f.cabecera, idGuiaMadre: null } });
        setErrorGrabar(
          `${getErrorMessage(e)} ${id ? 'Elige otra guía' : 'Si hay otra libre de la aerolínea, queda propuesta: revísala'} y vuelve a grabar.`,
        );
      } else {
        setErrorGrabar(await explicarError(e));
      }
    } finally {
      setGuardando(false);
    }
  };

  /** Enter al final de la última fila completa: otra finca, como en la grilla del viejo. */
  const alFinalDeFila = (key: string) => {
    const ultima = form?.lineas[form.lineas.length - 1];
    if (!ultima || ultima.key !== key || !lineaCompleta(ultima)) return false;
    // Fuera de un evento React dibuja después: la fila tiene que estar para poner ahí el cursor.
    flushSync(() => agregarLinea());
    return true;
  };

  const bloqueada = !!id && !!coordinacion && (coordinacion.origen === 'ACCESS' || coordinacion.estado !== 'BORRADOR');
  useAtajos({
    grabar: () => {
      if (form && !guardando && !bloqueada) grabar();
    },
    recalcular: armadaUltima ? () => recalcular() : undefined,
    alFaltarElegir: () => toast.warning('Elige una opción de la lista (o borra lo escrito) antes de grabar.'),
  });

  /** Se repartió una finca: si esta guía recibió cajas, se vuelve a cargar (no tenía cambios sin grabar). */
  const alRepartir = async (ids: number[]) => {
    setRepartiendo(false);
    if (!id || !ids.includes(id)) return;
    const c = await recargar();
    if (c) mostrar(c, parametros);
  };

  /** Pone en pantalla lo que está grabado. */
  const mostrar = (c: CoordinacionDetalle, p: ParametrosCoordinacion | undefined) => {
    const cargada = desdeDetalle(c, p);
    setForm(cargada);
    setInicial(cargada);
    setNombresFinca(nombresDe(c));
    setQuitada(null);
  };

  /** Lo escrito deja de ser lo de la pantalla: queda como borrador para recuperar. */
  const apartar = (f: FormCoordinar): Borrador => {
    const b: Borrador = { autor, en: Date.now(), form: f, base: inicial, nombresFinca, verMarcas };
    if (claveLocal) guardarBorrador(claveLocal, b);
    setAutor(nuevoAutor());
    return b;
  };

  /** Otra persona modificó la coordinación: se carga lo último y lo escrito se ofrece para recuperar. */
  const verLoUltimo = async () => {
    if (!id || !form) return;
    setGuardando(true);
    try {
      const c = await operacionService.coordinacion(id);
      const idAerea = c.aerolinea?.id ?? null;
      const p =
        (parametros?.aerolinea?.id ?? null) === idAerea
          ? parametros
          : await operacionService.parametrosCoordinacion(idAerea).catch(() => undefined);
      await recargar(c, { revalidate: false });
      await refrescar(claveCoordinacion(id), c, { revalidate: false });
      setOfrecido(apartar(form));
      mostrar(c, p);
      setTocado(false);
      setIntentoGuardar(false);
      setConflicto(null);
      setErrorGrabar(null);
      setAvisoRecuperado(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setErrorGrabar(await explicarError(e));
    } finally {
      setGuardando(false);
    }
  };

  /** El borrador es de antes de que otra persona grabara la coordinación. */
  const borradorAnterior = !!ofrecido?.base && !!inicial && ofrecido.form.version !== inicial.version;

  const recuperar = () => {
    if (!ofrecido || !form) return;
    const b = ofrecido;
    // Lo que ya se escribió en esta pantalla no se pierde: pasa a ser lo que se ofrece.
    setOfrecido(tocado ? apartar(form) : null);
    if (claveLocal) borrarBorrador(claveLocal, b.autor);
    if (borradorAnterior) {
      const { form: junta, deOtros } = juntarConLoUltimo(b.base!, b.form, inicial!);
      setForm(junta);
      setAvisoRecuperado(
        `Se juntó lo que tenías con lo último que se grabó.${
          deOtros ? ` ${plural(deOtros, 'fila')} de otra persona ${deOtros === 1 ? 'quedó' : 'quedaron'} al final: revisa que no haya repetidas.` : ''
        } Revisa todo antes de grabar.`,
      );
    } else {
      setForm(b.form);
      setAvisoRecuperado(null);
    }
    setNombresFinca((n) => ({ ...n, ...b.nombresFinca }));
    setVerMarcas(b.verMarcas);
    setQuitada(null);
    setTocado(true);
    enfocarLuego(ID_CAMPO.consignatario);
  };

  const descartarOfrecido = () => {
    if (!ofrecido || !claveLocal) return;
    borrarBorrador(claveLocal, ofrecido.autor);
    // Puede quedar otro, de otra pestaña (el de esta pantalla no se ofrece).
    const otro = ultimoBorrador(claveLocal);
    setOfrecido(otro && otro.autor !== autor ? otro : null);
  };

  const volver = id ? `/operacion/coordinaciones/${id}` : '/operacion/coordinaciones';
  const cancelar = () => (tocado ? setSalida(volver) : irA(volver));
  const salirSinGrabar = () => {
    const destino = salida;
    setTocado(false);
    setSalida(null);
    if (claveLocal) borrarBorrador(claveLocal, autor);
    if (destino === ATRAS) salirAtras(volver);
    else if (destino === SESION) logout();
    else if (destino) irA(destino);
  };

  // ---- render ----

  // Con el formulario en pantalla, un error al releer no tapa lo escrito.
  if (id && errorCarga && !form && !anulada && !buscandoAnulada) {
    return (
      <AppPage title="Modificar coordinación" back={<VolverLink href="/operacion/coordinaciones">Coordinaciones</VolverLink>}>
        <Alert severity="error" action={<Button onClick={() => recargar()}>Reintentar</Button>}>
          {noExiste ? 'Esta coordinación ya no existe.' : getErrorMessage(errorCarga, 'No se pudo cargar la coordinación.')}
        </Alert>
      </AppPage>
    );
  }
  if (!form) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 300 }}>
        <CircularProgress />
      </Box>
    );
  }
  if (coordinacion && bloqueada) {
    return (
      <AppPage title="Modificar coordinación">
        <Alert severity="info">
          {coordinacion.origen === 'ACCESS'
            ? 'Esta coordinación viene del sistema viejo: mientras se usen los dos sistemas, se modifica allá.'
            : 'Solo se modifica una coordinación abierta. Si ya se cortó, reábrela desde el detalle (⋯ → Reabrir guía).'}{' '}
          <Link href={`/operacion/coordinaciones/${id}`}>Volver al detalle</Link>
          {coordinacion.origen === 'SISTEMA' && coordinacion.estado === 'CORTADO' && (
            <>
              {' · '}
              <Link href={`/operacion/daes/correccion?q=${coordinacion.numeroGuia ?? ''}`}>Corregir solo la DAE</Link>
            </>
          )}
        </Alert>
      </AppPage>
    );
  }

  const t = armada?.totales;
  // El cálculo falló o hay un número mal escrito: lo que se ve abajo es de antes.
  const desactualizado = numerosMal || !!errorSimulacion;
  const atenuado = desactualizado ? { opacity: 0.45 } : undefined;
  const variasMarcas = tieneVariasMarcas(form);
  const errorPesoCobrable = errorSimulacion && /peso cobrable/i.test(errorSimulacion) ? errorSimulacion : null;

  return (
    <AppPage
      title={id ? `Modificar coordinación N° ${coordinacion?.numero ?? id} · guía ${formatoAwb(coordinacion?.numeroGuia)}` : 'Nueva coordinación'}
      back={
        <Button
          size="small"
          startIcon={<VolverIcon />}
          onClick={cancelar}
          sx={{ color: 'text.secondary', ml: -1, '&:hover': { color: 'text.primary', bgcolor: 'action.hover' } }}
        >
          {id ? 'Volver a la coordinación' : 'Coordinaciones'}
        </Button>
      }
    >
      <Stack spacing={2} sx={{ pb: conflicto || errorGrabar ? 24 : 12 }} {...enterAvanza(alFinalDeFila)}>
        {ofrecido && (
          <Alert
            severity={borradorAnterior ? 'warning' : 'info'}
            action={
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" justifyContent="flex-end">
                <Button size="small" variant="outlined" color="inherit" disabled={guardando} onClick={recuperar}>
                  Recuperar lo que no se grabó ({formatDateTime(new Date(ofrecido.en))})
                </Button>
                <Button size="small" color="inherit" disabled={guardando} onClick={descartarOfrecido}>
                  Descartar
                </Button>
              </Stack>
            }
          >
            {id ? 'Quedaron cambios sin grabar en esta coordinación.' : 'Quedó una coordinación sin grabar.'}
            {borradorAnterior &&
              ' Desde entonces la coordinación cambió (una finca cargó o alguien más grabó): al recuperarlos se juntan con lo último.'}
          </Alert>
        )}
        {avisoRecuperado && (
          <Alert severity="warning" onClose={() => setAvisoRecuperado(null)}>
            {avisoRecuperado}
          </Alert>
        )}
        {!id && (
          <Alert severity="info" variant="outlined">
            Puedes grabar solo la cabecera: las fincas con usuario del portal cargan ahí su detalle (las demás siguen en
            la web del sistema viejo, que solo ve las guías del sistema viejo).
          </Alert>
        )}
        {id && coordinacion && vaConEbf(coordinacion.agencia) && <AvisoEbfPendiente id={id} />}
        <CabeceraCoordinacion
          valor={form.cabecera}
          onChange={cambiarCabecera}
          onConsignatario={alElegirConsignatario}
          errores={errores}
          rutaAerolinea={parametros?.aerolinea?.ruta}
          idActual={id}
        />

        <AvisosCoordinacion
          error={errorSimulacion}
          faltantes={intentoGuardar ? faltantes : []}
          advertencias={advertencias}
          onIr={irACampo}
        />

        <LineasEditor
          lineas={form.lineas}
          parametros={parametros}
          armada={armada}
          onCambiar={cambiarLinea}
          onAgregar={agregarLinea}
          onQuitar={quitarLinea}
          onRepartirPeso={repartirPeso}
          errores={errores}
          daesRegistro={daesRegistro}
          avisosDae={avisosDae}
          idConsignatario={form.cabecera.idConsignatario}
          conMarca={variasMarcas || verMarcas}
          onVariasMarcas={variasMarcas ? undefined : setVerMarcas}
          onRepartirFinca={() => setRepartiendo(true)}
        />

        <LiquidacionEditor
          aerolinea={form.liquidacion}
          onAerolinea={cambiarLiquidacion}
          cliente={form.cliente}
          onCliente={cambiarCliente}
          conCliente={form.conCliente}
          onConCliente={(v) => {
            setTocado(true);
            setForm((f) => f && { ...f, conCliente: v });
          }}
          parametros={parametros}
          resumenAerolinea={armada?.aerolinea}
          resumenCliente={armada?.cliente}
          diferencia={armada?.diferencia}
          pesoBruto={armada?.totales.kgs}
          onSugerir={armadaUltima ? () => recalcular() : undefined}
          editados={form.liqEditados}
          fueraDePeso={desactualizado ? [] : cargosFueraDePeso(form, parametros, armada?.sugerida, inicial)}
          onRecalcularCargos={recalcular}
          desactualizada={desactualizado}
          handlingAuto={form.handlingAuto}
          clienteAuto={form.clienteAuto}
          propuestaCliente={form.clienteAuto ? armadaUltima?.sugeridaCliente?.desde : undefined}
          sugerencias={armada?.sugerenciasCobroCliente}
          onAplicarSugerencias={aplicarSugerencias}
          errorPesoCobrable={errorPesoCobrable}
        />
      </Stack>

      {/* Barra fija a todo el ancho (desde el borde del menú): totales, montos y grabar. */}
      <Paper
        square
        elevation={8}
        sx={{
          position: 'fixed',
          bottom: 0,
          left: 'var(--ancho-menu, 0px)',
          right: 0,
          px: { xs: 2, md: 3 },
          py: 1,
          zIndex: (th) => th.zIndex.appBar,
          borderTop: 1,
          borderColor: 'divider',
        }}
      >
        {simulando && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        {/* Aquí y no en un mensaje pasajero: se tiene que poder leer con calma. */}
        {conflicto && (
          <Alert
            severity="warning"
            sx={{ mb: 1 }}
            action={
              <Button size="small" variant="outlined" color="inherit" disabled={guardando} onClick={verLoUltimo}>
                Ver lo último
              </Button>
            }
          >
            <strong>No se grabó:</strong> {conflicto.por ?? 'otra persona'} modificó esta coordinación
            {conflicto.en ? ` (${formatDateTime(conflicto.en)})` : ''} mientras la tenías abierta. Al ver lo último, lo que escribiste
            queda guardado para recuperarlo.
          </Alert>
        )}
        {errorGrabar && (
          <Alert severity="error" sx={{ mb: 1 }} onClose={() => setErrorGrabar(null)}>
            <strong>No se pudo completar:</strong> {errorGrabar}
          </Alert>
        )}
        <Stack direction="row" spacing={3} alignItems="center" useFlexGap flexWrap="wrap">
          <Typography variant="body2" color="text.secondary" sx={{ ...nums, ...atenuado, flex: 1, minWidth: 220 }}>
            {t ? (
              <>
                <strong>{plural(armada!.guiasHijas.length, 'guía hija', 'guías hijas')}</strong> · {num(t.fulls, 4)} fulls ·{' '}
                {num(t.cajas, 0)} cajas · {num(t.kgs)} kg · {num(t.volumen)} kg vol.
              </>
            ) : desactualizado ? (
              'No se pueden calcular los totales: revisa lo marcado en rojo.'
            ) : (
              'Elige la guía, el consignatario y al menos una finca para ver los totales.'
            )}
          </Typography>
          {desactualizado && t && <Chip size="small" variant="outlined" color="warning" label="sin actualizar" />}
          <Stack direction="row" spacing={3} useFlexGap flexWrap="wrap" sx={atenuado}>
            {form.conCliente ? (
              <>
                <Monto label="Cobro al cliente" valor={usd(armada?.cliente?.total)} />
                <Monto label="Guía madre" valor={usd(armada?.aerolinea.total)} />
                {armada?.diferencia?.total !== null && armada?.diferencia?.total !== undefined && (
                  <Monto
                    label="Ganancia"
                    valor={usd(armada.diferencia.total)}
                    color={armada.diferencia.total < 0 ? 'error.main' : 'success.main'}
                  />
                )}
              </>
            ) : (
              <Monto label="Total guía madre" valor={usd(armada?.aerolinea.total)} />
            )}
          </Stack>
          {intentoGuardar && faltantes.length > 0 && (
            <Chip
              color="warning"
              label={plural(faltantes.length, 'dato por corregir', 'datos por corregir')}
              onClick={() => irACampo(faltantes[0].campo)}
            />
          )}
          <Stack direction="row" spacing={1}>
            <Button variant="text" disabled={guardando} onClick={cancelar} sx={{ color: 'text.secondary' }}>
              Cancelar
            </Button>
            {!id && (
              <Button variant="outlined" disabled={guardando} onClick={() => grabar(true)}>
                Grabar y nueva
              </Button>
            )}
            <Button
              variant="contained"
              startIcon={guardando ? <CircularProgress size={16} color="inherit" /> : <GrabarIcon />}
              disabled={guardando}
              onClick={() => grabar()}
              title="Ctrl+S o Alt+G"
            >
              Grabar
            </Button>
          </Stack>
        </Stack>
      </Paper>

      <Snackbar
        key={quitada?.linea.key}
        open={quitada !== null}
        autoHideDuration={12_000}
        onClose={(_, motivo) => motivo !== 'clickaway' && setQuitada(null)}
        message="Fila quitada"
        action={
          <Button size="small" color="inherit" onClick={deshacerQuitar}>
            Deshacer
          </Button>
        }
        // Encima de la barra de grabar.
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 190, sm: conflicto || errorGrabar ? 168 : 96 } }}
      />

      <AvisosDaeDialog
        // Nunca encima del de DAE incompleta ni mientras se graba.
        abierto={revisionDae === 'abierta' && hayDaePorRevisar && confirmarDae === null && !guardando}
        fechaVuelo={form.cabecera.fechaVuelo}
        filas={daePorRevisar.map(({ key, aviso, idFinca }) => ({
          key,
          finca: aviso.finca || (idFinca !== null && nombresFinca[idFinca]) || '—',
          dae: aviso.dae,
          sugerida: aviso.sugerida,
        }))}
        onReemplazar={reemplazarDaes}
        onDejar={cerrarAvisosDae}
      />

      <DaeIncompletaDialog
        abierto={confirmarDae !== null}
        filas={daesMal}
        onCorregir={() => {
          setConfirmarDae(null);
          // Al cerrarse, el diálogo devuelve el foco adonde estaba: se lleva después.
          const campo = daesMal[0]?.campo;
          if (revisionDae === 'abierta' && hayDaePorRevisar) corregirDespues.current = campo ?? null;
          else if (campo) setTimeout(() => irACampo(campo), 300);
        }}
        onGrabar={() => {
          const otra = !!confirmarDae?.otra;
          setConfirmarDae(null);
          grabar(otra, true);
        }}
      />

      <RepartirFincaDialog
        abierto={repartiendo}
        onCerrar={() => setRepartiendo(false)}
        onListo={alRepartir}
        idConsignatario={form.cabecera.idConsignatario}
        fechaVuelo={form.cabecera.fechaVuelo}
        idActual={id}
        conCambios={tocado}
        parametros={parametros}
      />

      <Dialog open={salida !== null} onClose={() => setSalida(null)} maxWidth="xs" fullWidth>
        <DialogTitle>¿Salir sin grabar?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">Lo que cambiaste en esta coordinación se pierde.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSalida(null)} variant="contained">
            Seguir aquí
          </Button>
          <Button color="error" onClick={salirSinGrabar}>
            Salir sin grabar
          </Button>
        </DialogActions>
      </Dialog>
    </AppPage>
  );
}
