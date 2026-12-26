'use client';

import { Fragment, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import {
  Add as AddIcon,
  CallSplit as RepartirIcon,
  Check as MarcadoIcon,
  ContentCopy as DuplicarIcon,
  DeleteOutline as BorrarIcon,
  ErrorOutline as RevisarIcon,
  MoreHoriz as MasIcon,
  Scale as BasculaIcon,
} from '@mui/icons-material';
import { formatDate, formatDateTime, leerNumero } from '@/shared/utils';
import { useProductosFinca } from '../../hooks/useCoordinaciones';
import type { AvisoDaeNoVigente, CoordinacionArmada, Opcion, ParametrosCoordinacion } from '../../types/coordinacion';
import { num, plural } from '../../utils/formato';
import { type CampoNumerico, descuadre, erroresLinea, formatearDae, ID_CAMPO, LineaForm, numero, PATRON_DAE } from './formulario';
import { OpcionAutocomplete } from './OpcionAutocomplete';
import { alFinalDelPrefijo } from './teclado';

/** Columnas que solo se ven con "Caja, tallos, valor, factura y medidas". */
const OCULTAS = new Set<CampoNumerico>(['tallos', 'valor', 'largo', 'ancho', 'alto']);

interface Props {
  lineas: LineaForm[];
  parametros: ParametrosCoordinacion | undefined;
  /** Resultado del servidor: de ahí sale el número de guía hija de cada fila. */
  armada: CoordinacionArmada | undefined;
  onCambiar: (key: string, cambios: Partial<LineaForm>, finca?: Opcion | null) => void;
  onAgregar: (duplicarKey?: string) => void;
  onQuitar: (key: string) => void;
  /** "Ingreso Peso Neto" del sistema viejo: reparte el peso de la báscula entre las filas. */
  onRepartirPeso: (totalKg: number) => string | null;
  /** Ids de los campos que faltan (se marcan en rojo después de intentar grabar). */
  errores: Set<string>;
  /** DAE vigente de cada finca según el registro de DAEs (para mostrarla como propuesta). */
  daesRegistro?: Record<number, { dae: string; hasta: string } | null>;
  /** Líneas cuya DAE no está vigente en la fecha de vuelo, por `key` (aviso del servidor). */
  avisosDae: ReadonlyMap<string, AvisoDaeNoVigente>;
  /** Marca de la guía: la de las filas que no tienen una propia. */
  idConsignatario: number | null;
  /** Se ve la columna "Marca" (hay varias o se pidió). */
  conMarca: boolean;
  /** Muestra u oculta la columna; no llega si alguna fila tiene marca propia (no se puede ocultar). */
  onVariasMarcas?: (ver: boolean) => void;
  onRepartirFinca: () => void;
}

function Numero({
  value,
  onChange,
  auto,
  width = '100%',
  label,
  placeholder,
  id,
  error,
  describe,
}: {
  value: string;
  onChange: (v: string) => void;
  auto?: boolean;
  width?: number | string;
  label: string;
  placeholder?: string;
  id?: string;
  error?: boolean;
  /** Id del texto que explica el error (debajo de la fila). */
  describe?: string;
}) {
  return (
    <TextField
      id={id}
      size="small"
      value={value}
      placeholder={placeholder}
      error={error}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': label, 'aria-describedby': error ? describe : undefined } }}
      sx={{
        width,
        '& input': {
          textAlign: 'right',
          fontVariantNumeric: 'tabular-nums',
          color: auto && value ? 'text.secondary' : undefined,
          fontStyle: auto && value ? 'italic' : undefined,
        },
      }}
    />
  );
}

/** Número de guía hija que le toca a la fila (una guía hija por marca + finca + producto). */
function guiaHijaDe(l: LineaForm, armada: CoordinacionArmada | undefined, idConsignatario: number | null) {
  if (!armada || l.idFinca === null) return undefined;
  const marca = l.idConsignatario ?? idConsignatario;
  return armada.guiasHijas.find(
    (g) => g.idFinca === l.idFinca && g.idConsignatario === marca && g.lineas.some((x) => x.idProducto === l.idProducto),
  );
}

/** Producto de la fila: primero los de la finca, después el resto. */
function Producto({ l, error, onChange }: { l: LineaForm; error: boolean; onChange: (id: number | null) => void }) {
  const deLaFinca = useProductosFinca(l.idFinca);
  return (
    <OpcionAutocomplete
      id={ID_CAMPO.fila(l.key, 'producto')}
      sinEtiqueta
      compacto
      tipo="productos"
      label="Producto"
      error={error}
      value={l.idProducto}
      primero={deLaFinca ? { titulo: 'De la finca', ids: deLaFinca, resto: 'Otros productos' } : undefined}
      onChange={onChange}
    />
  );
}

/** "UTOPIA (web) · 12/10/2026 09:55": quién registró la línea. */
const textoRegistro = (r: NonNullable<LineaForm['registro']>) =>
  [r.usuario ? `${r.usuario}${r.origen === 'E' ? ' (web)' : ''}` : null, formatDateTime(r.fecha, '')].filter(Boolean).join(' · ');

/**
 * Detalle coordinado (la grilla del sistema viejo): una fila por finca +
 * producto, en el orden Fulls → Cajas → Kg → DAE → Nota. Fulls y cajas se
 * calculan entre sí, el peso se propone (en cursiva) y se corrige; una fila con
 * 0 y una nota es una novedad ("no llegó 1.5"). El sistema agrupa las filas en
 * guías hijas (una por marca + finca + producto). La columna "Marca" va al
 * final y solo se ve si la guía tiene más de una.
 */
export function LineasEditor({
  lineas,
  parametros,
  armada,
  onCambiar,
  onAgregar,
  onQuitar,
  onRepartirPeso,
  errores,
  daesRegistro,
  avisosDae,
  idConsignatario,
  conMarca,
  onVariasMarcas,
  onRepartirFinca,
}: Props) {
  // Tipo de caja, tallos, valor, factura y medidas casi siempre son los sugeridos o no se usan.
  const [pideMas, setMas] = useState(false);
  // Con un número mal escrito en esas columnas, se ven aunque no se hayan pedido.
  const errorOculto = lineas.some((l) => erroresLinea(l).some((e) => OCULTAS.has(e.campo)));
  const mas = pideMas || errorOculto;
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [bascula, setBascula] = useState<string | null>(null);
  const [errorBascula, setErrorBascula] = useState<string | null>(null);
  const tot = lineas.reduce(
    (a, l) => ({
      cajas: a.cajas + (numero(l.cajas) ?? 0),
      fulls: a.fulls + (numero(l.fulls) ?? 0),
      kg: a.kg + (numero(l.pesoKg) ?? 0),
      tallos: a.tallos + (numero(l.tallos) ?? 0),
      valor: a.valor + (numero(l.valor) ?? 0),
    }),
    { cajas: 0, fulls: 0, kg: 0, tallos: 0, valor: 0 },
  );
  const fincas = new Set(lineas.map((l) => l.idFinca).filter((x) => x !== null)).size;

  const editarNumero = (l: LineaForm, campo: CampoNumerico) => (v: string) => {
    const auto = { ...l.auto };
    if (campo === 'fulls' || campo === 'cajas' || campo === 'pesoKg' || campo === 'tallos' || campo === 'valor') auto[campo] = false;
    if (campo === 'largo' || campo === 'ancho' || campo === 'alto') auto.medidas = false;
    onCambiar(l.key, { [campo]: v, auto });
  };

  const repartir = () => {
    const { valor: total, error } = leerNumero(bascula);
    if (total === undefined || total <= 0) {
      setErrorBascula(error ?? 'Escribe el peso de la báscula en kg.');
      return;
    }
    const problema = onRepartirPeso(total);
    if (problema) setErrorBascula(problema);
    else setBascula(null);
  };

  // La finca queda a la vista al desplazar la grilla de lado. El fondo va opaco, con el color de la fila encima.
  const fija = (left: number, tinte?: (t: Theme) => string) =>
    ({
      // En el celular ocuparía media pantalla.
      position: { xs: 'static', sm: 'sticky' },
      left,
      zIndex: 1,
      bgcolor: 'background.paper',
      backgroundImage: tinte ? (t: Theme) => `linear-gradient(${tinte(t)}, ${tinte(t)})` : undefined,
    }) as const;
  const columnas = 10 + (mas ? 5 : 0) + (conMarca ? 1 : 0);

  // El tema da 16 px a la primera celda: en 28 no cabrían el número ni el ícono.
  const bordeNumero = { pl: '4px !important' } as const;
  const totalCelda = { pr: '12px !important' } as const;

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }} spacing={1}>
        <Box>
          <Typography variant="subtitle1" fontWeight={600}>
            Detalle coordinado
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Fulls y cajas se calculan entre sí; en cursiva lo sugerido ({parametros?.lineas.cajasPorFull ?? 2} cajas ×{' '}
            {parametros?.lineas.kgPorCaja ?? 22} kg por full). Una fila en 0 con nota es una novedad.
          </Typography>
        </Box>
        <Stack direction="row" alignItems="center" sx={{ flexShrink: 0 }}>
          <FormControlLabel
            control={<Switch size="small" checked={mas} disabled={errorOculto} onChange={(e) => setMas(e.target.checked)} />}
            label={<Typography variant="body2">Caja, tallos, valor, factura y medidas</Typography>}
          />
          <Tooltip title="Más acciones">
            <IconButton size="small" aria-label="Más acciones del detalle" onClick={(e) => setMenu(e.currentTarget)}>
              <MasIcon />
            </IconButton>
          </Tooltip>
          <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
            <MenuItem
              disabled={!onVariasMarcas}
              onClick={() => {
                setMenu(null);
                onVariasMarcas?.(!conMarca);
              }}
            >
              <ListItemIcon>{conMarca && <MarcadoIcon fontSize="small" />}</ListItemIcon>
              <ListItemText
                primary="Varias marcas"
                secondary={onVariasMarcas ? 'Elegir la marca de cada fila' : 'Hay filas con otra marca'}
              />
            </MenuItem>
            <MenuItem
              onClick={() => {
                setMenu(null);
                onRepartirFinca();
              }}
            >
              <ListItemIcon>
                <RepartirIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary="Repartir entre varias guías" secondary="Una finca en varias guías abiertas del cliente" />
            </MenuItem>
          </Menu>
        </Stack>
      </Stack>

      {/* Al volver con Shift+Tab, el campo no queda debajo de # y Finca (16 de margen + 28 + 200, fijas desde `sm`). */}
      <TableContainer sx={{ mx: -2, px: 2, width: 'calc(100% + 32px)', scrollPaddingLeft: { sm: '252px' } }}>
        <Table
          size="small"
          sx={{
            '& td, & th': { px: 0.5, borderBottom: 'none' },
            '& th': { color: 'text.secondary', fontWeight: 600 },
            '& .MuiInputBase-root': { fontSize: 14 },
            '& .MuiOutlinedInput-input': { px: 1 },
            tableLayout: 'fixed',
            // Las columnas fijas más 200 para la finca. Debajo de este ancho se desplaza; a 1366 entra con el menú plegado.
            minWidth: (mas ? 1600 : 1102) + (conMarca ? 220 : 0),
          }}
        >
          {/* Anchos fijos: la finca se lleva el espacio que sobra. */}
          <colgroup>
            <col style={{ width: 28 }} />
            <col />
            <col style={{ width: 150 }} />
            <col style={{ width: 66 }} />
            <col style={{ width: 62 }} />
            <col style={{ width: 70 }} />
            <col style={{ width: 196 }} />
            <col style={{ width: 170 }} />
            {mas && <col style={{ width: 80 }} />}
            {mas && <col style={{ width: 72 }} />}
            {mas && <col style={{ width: 80 }} />}
            {mas && <col style={{ width: 96 }} />}
            {mas && <col style={{ width: 170 }} />}
            <col style={{ width: 88 }} />
            {conMarca && <col style={{ width: 220 }} />}
            <col style={{ width: 72 }} />
          </colgroup>
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...bordeNumero, ...fija(0) }}>#</TableCell>
              <TableCell sx={fija(28)}>Finca</TableCell>
              <TableCell>Producto</TableCell>
              <TableCell align="right">Fulls</TableCell>
              <TableCell align="right">Cajas</TableCell>
              <TableCell align="right">Kg</TableCell>
              <TableCell>DAE</TableCell>
              <TableCell>Nota</TableCell>
              {mas && <TableCell>Tipo caja</TableCell>}
              {mas && <TableCell align="right">Tallos</TableCell>}
              {mas && <TableCell align="right">Valor $</TableCell>}
              {mas && <TableCell>Factura</TableCell>}
              {mas && <TableCell>Medidas cm (L × A × H)</TableCell>}
              <TableCell>Guía hija</TableCell>
              {conMarca && <TableCell>Marca</TableCell>}
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {lineas.map((l, i) => {
              const daeMal = !!l.dae.trim() && !PATRON_DAE.test(l.dae.trim());
              // En cursiva: la propuso el registro de DAEs (como los otros valores sugeridos).
              const registro = l.idFinca ? daesRegistro?.[l.idFinca] : null;
              const daeDelRegistro = l.auto.dae && registro && registro.dae === l.dae ? registro : null;
              // Se buscó y el registro no tiene DAE vigente para la fecha y el destino (el viejo la pintaba de rojo).
              const sinVigente = l.auto.dae && !!l.idFinca && registro === null && !!l.dae.trim();
              // Avisó el servidor: la DAE escrita no cubre la fecha de vuelo.
              const aviso = avisosDae.get(l.key);
              const vencida = sinVigente || !!aviso;
              const gh = guiaHijaDe(l, armada, idConsignatario);
              const novedad = numero(l.cajas) === 0 && !!l.nota.trim();
              // En amarillo, como en el viejo, las que no tienen DAE vigente para el vuelo.
              const tinte = vencida
                ? (t: Theme) => alpha(t.palette.warning.main, 0.18)
                : novedad
                  ? (t: Theme) => t.palette.action.hover
                  : undefined;
              const mal = erroresLinea(l);
              const conError = (campo: CampoNumerico) => mal.some((e) => e.campo === campo);
              const idAviso = `coordinar-${l.key}-aviso`;
              // Se tocó y sus fulls o kilos no son los calculados: discreto, porque hay pesos reales distintos.
              const revisar = mal.length === 0 ? descuadre(l, parametros) : null;
              return (
                <Fragment key={l.key}>
                  <TableRow data-linea={l.key} sx={{ verticalAlign: 'top', bgcolor: tinte }}>
                    <TableCell sx={{ pt: 1.5, ...bordeNumero, ...fija(0, tinte) }}>
                      <Typography variant="caption" color="text.secondary">
                        {i + 1}
                      </Typography>
                      {revisar && !revisar.cambiada && (
                        <Tooltip title={`${revisar.mensaje}. Se respeta lo escrito.`} placement="right">
                          <RevisarIcon
                            titleAccess="No coincide con lo calculado"
                            sx={{ display: 'block', fontSize: 16, color: 'warning.main' }}
                          />
                        </Tooltip>
                      )}
                    </TableCell>
                    <TableCell sx={fija(28, tinte)}>
                      <OpcionAutocomplete
                        id={ID_CAMPO.fila(l.key, 'finca')}
                        sinEtiqueta
                        compacto
                        tipo="fincas"
                        label="Finca"
                        error={errores.has(ID_CAMPO.fila(l.key, 'finca'))}
                        value={l.idFinca}
                        helperText={l.registro ? textoRegistro(l.registro) : undefined}
                        onChange={(id, o) => onCambiar(l.key, { idFinca: id }, o)}
                      />
                    </TableCell>
                    <TableCell>
                      <Producto
                        l={l}
                        error={errores.has(ID_CAMPO.fila(l.key, 'producto'))}
                        onChange={(id) => onCambiar(l.key, { idProducto: id })}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Numero
                        id={ID_CAMPO.fila(l.key, 'fulls')}
                        label="Fulls"
                        value={l.fulls}
                        // Los dos automáticos = grabados y coinciden: ninguno es más propuesto que el otro.
                        auto={l.auto.fulls && !l.auto.cajas}
                        error={conError('fulls')}
                        describe={idAviso}
                        onChange={editarNumero(l, 'fulls')}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Numero
                        id={ID_CAMPO.fila(l.key, 'cajas')}
                        label="Cajas"
                        value={l.cajas}
                        auto={l.auto.cajas && !l.auto.fulls}
                        error={conError('cajas') || errores.has(ID_CAMPO.fila(l.key, 'cajas'))}
                        describe={idAviso}
                        onChange={editarNumero(l, 'cajas')}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Numero
                        id={ID_CAMPO.fila(l.key, 'kg')}
                        label="Kg"
                        value={l.pesoKg}
                        auto={l.auto.pesoKg}
                        error={conError('pesoKg') || errores.has(ID_CAMPO.fila(l.key, 'kg'))}
                        describe={idAviso}
                        onChange={editarNumero(l, 'pesoKg')}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        id={ID_CAMPO.fila(l.key, 'dae')}
                        size="small"
                        value={l.dae}
                        placeholder="055-AAAA-40-XXXXXXXX"
                        onChange={(e) =>
                          onCambiar(l.key, { dae: formatearDae(e.target.value, l.dae), auto: { ...l.auto, dae: false } })
                        }
                        onFocus={(e) => {
                          // Con Tab el navegador selecciona todo después de este aviso.
                          const el = e.target as HTMLInputElement;
                          setTimeout(() => alFinalDelPrefijo(el), 0);
                        }}
                        onKeyDown={(e) => {
                          // F2: la DAE de la fila anterior.
                          if (e.key !== 'F2' || !lineas[i - 1]?.dae.trim()) return;
                          e.preventDefault();
                          onCambiar(l.key, { dae: lineas[i - 1].dae, auto: { ...l.auto, dae: false } });
                        }}
                        error={daeMal || errores.has(ID_CAMPO.fila(l.key, 'dae'))}
                        helperText={
                          daeMal
                            ? 'Formato 055-AAAA-40-XXXXXXXX'
                            : sinVigente
                              ? 'Sin DAE vigente para el vuelo'
                              : aviso
                                ? 'No vigente para el vuelo'
                                : undefined
                        }
                        title={
                          daeDelRegistro
                            ? `Del registro de DAEs de la finca, vigente hasta ${formatDate(daeDelRegistro.hasta)}. Escríbela para cambiarla.`
                            : aviso?.sugerida
                              ? `La vigente de la finca es ${aviso.sugerida}.`
                              : 'F2 copia la DAE de la fila anterior'
                        }
                        slotProps={{
                          htmlInput: { 'aria-label': 'DAE', spellCheck: false, inputMode: 'numeric' },
                          formHelperText: { sx: { mx: 0.5, whiteSpace: 'nowrap', color: vencida && !daeMal ? 'warning.dark' : undefined } },
                        }}
                        fullWidth
                        sx={{
                          '& input': { fontVariantNumeric: 'tabular-nums', fontStyle: daeDelRegistro ? 'italic' : undefined },
                          ...(vencida && !daeMal ? { '& .MuiOutlinedInput-notchedOutline': { borderColor: 'warning.main' } } : {}),
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <Tooltip title={l.nota.length > 22 ? l.nota : ''} placement="top">
                        <TextField
                          size="small"
                          fullWidth
                          value={l.nota}
                          placeholder="no llegó 1.5…"
                          onChange={(e) => onCambiar(l.key, { nota: e.target.value })}
                          slotProps={{ htmlInput: { 'aria-label': 'Nota', maxLength: 120 } }}
                          sx={{ '& input': { fontWeight: novedad ? 600 : undefined } }}
                        />
                      </Tooltip>
                    </TableCell>
                    {mas && (
                      <TableCell>
                        <TextField
                          select
                          size="small"
                          value={l.idTipoCaja ?? ''}
                          onChange={(e) =>
                            onCambiar(l.key, {
                              idTipoCaja: e.target.value === '' ? null : Number(e.target.value),
                              // Si las cajas las escribió él, los fulls se recalculan con el nuevo factor.
                              // (En una grabada que coincide, los dos son automáticos: mandan las cajas.)
                              auto: {
                                ...l.auto,
                                cajas: l.auto.cajas && l.auto.fulls && l.cajas ? false : l.auto.cajas,
                                fulls: l.auto.cajas ? l.auto.fulls : true,
                              },
                            })
                          }
                          fullWidth
                          slotProps={{ htmlInput: { 'aria-label': 'Tipo de caja' } }}
                        >
                          <MenuItem value="">
                            <em>—</em>
                          </MenuItem>
                          {parametros?.tiposCaja.map((t) => (
                            <MenuItem key={t.id} value={t.id}>
                              <Tooltip title={`${t.nombre}: ${t.factorFull} full`} placement="right">
                                <span>{t.codigo ?? t.nombre}</span>
                              </Tooltip>
                            </MenuItem>
                          ))}
                        </TextField>
                      </TableCell>
                    )}
                    {mas && (
                      <TableCell align="right">
                        <Numero
                          id={ID_CAMPO.fila(l.key, 'tallos')}
                          label="Tallos"
                          value={l.tallos}
                          auto={l.auto.tallos}
                          error={conError('tallos')}
                          describe={idAviso}
                          onChange={editarNumero(l, 'tallos')}
                        />
                      </TableCell>
                    )}
                    {mas && (
                      <TableCell align="right">
                        <Numero
                          id={ID_CAMPO.fila(l.key, 'valor')}
                          label="Valor"
                          value={l.valor}
                          auto={l.auto.valor}
                          error={conError('valor')}
                          describe={idAviso}
                          onChange={editarNumero(l, 'valor')}
                        />
                      </TableCell>
                    )}
                    {mas && (
                      <TableCell>
                        <TextField
                          size="small"
                          fullWidth
                          value={l.factura}
                          onChange={(e) => onCambiar(l.key, { factura: e.target.value })}
                          slotProps={{ htmlInput: { 'aria-label': 'Factura', maxLength: 20 } }}
                        />
                      </TableCell>
                    )}
                    {mas && (
                      <TableCell>
                        <Stack direction="row" spacing={0.5}>
                          {(['largo', 'ancho', 'alto'] as const).map((k) => (
                            <Numero
                              key={k}
                              id={ID_CAMPO.fila(l.key, k)}
                              label={k}
                              value={l[k]}
                              auto={l.auto.medidas}
                              error={conError(k)}
                              describe={idAviso}
                              onChange={editarNumero(l, k)}
                              width="33%"
                            />
                          ))}
                        </Stack>
                      </TableCell>
                    )}
                    <TableCell sx={{ pt: 1.25 }}>
                      {gh?.numeroGuiaHija ? (
                        <Typography variant="body2" fontWeight={600} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {gh.numeroGuiaHija}
                        </Typography>
                      ) : gh ? (
                        <Tooltip title="El número de guía hija se asigna al grabar.">
                          <Typography variant="caption" color="text.secondary" fontStyle="italic">
                            al grabar
                          </Typography>
                        </Tooltip>
                      ) : null}
                    </TableCell>
                    {conMarca && (
                      <TableCell>
                        <OpcionAutocomplete
                          sinEtiqueta
                          compacto
                          tipo="consignatarios"
                          label="Marca"
                          value={l.idConsignatario ?? idConsignatario}
                          // La misma de la guía no se guarda como propia: así la sigue si cambia la cabecera.
                          onChange={(id) => onCambiar(l.key, { idConsignatario: id === idConsignatario ? null : id })}
                        />
                      </TableCell>
                    )}
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Duplicar fila">
                        <IconButton size="small" onClick={() => onAgregar(l.key)} aria-label="Duplicar fila">
                          <DuplicarIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Quitar fila">
                        <span>
                          <IconButton size="small" onClick={() => onQuitar(l.key)} disabled={lineas.length === 1} aria-label="Quitar fila">
                            <BorrarIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                  {(mal.length > 0 || revisar?.cambiada) && (
                    <TableRow sx={{ bgcolor: tinte }}>
                      <TableCell colSpan={columnas} sx={{ pt: 0 }}>
                        <Typography
                          id={idAviso}
                          variant="caption"
                          color={mal.length > 0 ? 'error' : 'warning.dark'}
                          sx={{ position: 'sticky', left: 32, display: 'inline-block', ml: 3.5 }}
                        >
                          {mal.length > 0 ? mal.map((e) => `${e.nombre}: ${e.mensaje}`).join(' · ') : `${revisar!.mensaje}: revisa la fila.`}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
            <TableRow sx={{ '& td': { fontWeight: 600, pt: 1 } }}>
              <TableCell />
              <TableCell colSpan={2}>
                <Button id={ID_CAMPO.fincas} startIcon={<AddIcon />} onClick={() => onAgregar()} size="small" sx={{ mr: 2 }}>
                  Agregar finca
                </Button>
                <Typography component="span" variant="body2" fontWeight={600}>
                  Total ({plural(fincas, 'finca')})
                </Typography>
              </TableCell>
              <TableCell align="right" sx={totalCelda}>{num(tot.fulls, 4)}</TableCell>
              <TableCell align="right" sx={totalCelda}>{num(tot.cajas, 0)}</TableCell>
              <TableCell align="right" sx={totalCelda}>{num(tot.kg)}</TableCell>
              <TableCell colSpan={2}>
                <Button size="small" startIcon={<BasculaIcon />} onClick={() => setBascula('')}>
                  Ingreso peso neto
                </Button>
              </TableCell>
              {mas && <TableCell />}
              {mas && <TableCell align="right" sx={totalCelda}>{num(tot.tallos, 0)}</TableCell>}
              {mas && <TableCell align="right" sx={totalCelda}>{num(tot.valor)}</TableCell>}
              {mas && <TableCell />}
              {mas && <TableCell />}
              <TableCell colSpan={conMarca ? 3 : 2}>
                {armada && (
                  <Typography variant="body2" fontWeight={600}>
                    {plural(armada.guiasHijas.length, 'guía hija', 'guías hijas')}
                  </Typography>
                )}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog
        open={bascula !== null}
        onClose={() => setBascula(null)}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: {
            component: 'form',
            onSubmit: (e: React.FormEvent) => {
              e.preventDefault();
              repartir();
            },
          },
        }}
      >
        <DialogTitle>Ingreso peso neto</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            El peso de la báscula se reparte entre las fincas según lo que tiene cada una (o sus cajas), en kilos enteros.
          </Typography>
          <TextField
            autoFocus
            fullWidth
            label="Peso de la báscula (kg)"
            value={bascula ?? ''}
            error={!!leerNumero(bascula).error}
            helperText={leerNumero(bascula).error}
            onChange={(e) => {
              setBascula(e.target.value);
              setErrorBascula(null);
            }}
            slotProps={{ htmlInput: { inputMode: 'decimal' } }}
          />
          {errorBascula && !leerNumero(bascula).error && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {errorBascula}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBascula(null)}>Cancelar</Button>
          <Button type="submit" variant="contained">
            Repartir
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
