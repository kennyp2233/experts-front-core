'use client';

import { useState } from 'react';
import useSWR from 'swr';
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { CampoFecha, useConfirmarDescarte } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage, toIsoDate } from '@/shared/utils';
import { formatearDae, PATRON_DAE } from '@/features/operacion/components/coordinar/formulario';
import { duplicadaEnOtraFinca } from '@/features/operacion/services/daes.service';
import { portalService } from './portal';

/** Del 1 al último día del mes de esa fecha (las DAE valen un mes calendario). */
const mesDe = (d: Date) => ({
  desde: toIsoDate(new Date(d.getFullYear(), d.getMonth(), 1)),
  hasta: toIsoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
});

/** La guía desde la que se registra: finca, país y vuelo ya se saben. */
export interface DestinoDae {
  idFinca: number;
  finca: string;
  pais: { codigo: string; nombre: string };
  /** AAAA-MM-DD. */
  fechaVuelo: string;
}

interface Props {
  fincas: Array<{ id: number; nombre: string }>;
  /** Con ella no se preguntan finca ni país, y la DAE tiene que valer el día del vuelo. */
  guia?: DestinoDae;
  onRegistrada: (dae: string) => void;
  onCambios?: (hayCambios: boolean) => void;
  onCancelar?: () => void;
}

/** Registrar una DAE: en Mis DAE y, sin salir de la carga, desde una guía. */
export function FormularioDae({ fincas, guia, onRegistrada, onCambios, onCancelar }: Props) {
  const toast = useToast();
  const { data: paises } = useSWR(guia ? null : 'portal/paises', portalService.paises, { revalidateOnFocus: false });
  const [mes] = useState(() => mesDe(guia ? new Date(`${guia.fechaVuelo}T12:00:00`) : new Date()));
  const [form, setForm] = useState(() => ({ idFinca: '' as number | '', pais: '', dae: '', ...mes }));
  const [intentado, setIntentado] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  /** La DAE ya está registrada en otra finca: se guarda igual solo si se confirma. */
  const [repetida, setRepetida] = useState(false);

  const idFinca = guia?.idFinca ?? (form.idFinca === '' && fincas.length === 1 ? fincas[0].id : form.idFinca);
  // Sin país por defecto: elegir uno sin mirar registraría la DAE en el destino equivocado.
  const pais = guia?.pais.codigo ?? form.pais;

  const cambiar = (c: Partial<typeof form>) => {
    const nuevo = { ...form, ...c };
    setForm(nuevo);
    onCambios?.(nuevo.dae !== '' || nuevo.desde !== mes.desde || nuevo.hasta !== mes.hasta);
  };

  const errores = {
    finca: idFinca === '' ? 'Elige la finca.' : null,
    pais: !pais ? 'Elige el país.' : null,
    hasta:
      form.hasta < form.desde
        ? 'Es anterior a «Desde».'
        : guia && (guia.fechaVuelo < form.desde || guia.fechaVuelo > form.hasta)
          ? `Tiene que valer el ${formatDate(guia.fechaVuelo)}, el día del vuelo.`
          : null,
    dae: !PATRON_DAE.test(form.dae) ? 'Formato 055-AAAA-40-XXXXXXXX' : null,
  };

  const guardar = async (confirmarDuplicada: boolean) => {
    setIntentado(true);
    if (idFinca === '' || Object.values(errores).some(Boolean)) return;
    setTrabajando(true);
    try {
      await portalService.registrarDae({
        idFinca,
        pais,
        desde: form.desde,
        hasta: form.hasta,
        dae: form.dae,
        ...(confirmarDuplicada ? { confirmarDuplicada } : {}),
      });
      toast.success('DAE registrada.');
      setRepetida(false);
      setForm((f) => ({ ...f, dae: '' }));
      setIntentado(false);
      onRegistrada(form.dae);
    } catch (err) {
      if (!confirmarDuplicada && duplicadaEnOtraFinca(err)) setRepetida(true);
      else toast.error(getErrorMessage(err, 'No se pudo registrar.'));
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void guardar(false);
        }}
      >
        <Grid container spacing={2}>
          {!guia && fincas.length > 1 && (
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                select
                fullWidth
                required
                label="Finca"
                value={idFinca}
                error={intentado && !!errores.finca}
                helperText={intentado ? errores.finca : undefined}
                onChange={(e) => cambiar({ idFinca: Number(e.target.value) })}
              >
                {fincas.map((f) => (
                  <MenuItem key={f.id} value={f.id}>
                    {f.nombre}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
          )}
          {!guia && (
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                select
                fullWidth
                required
                label="País de destino"
                value={pais}
                error={intentado && !!errores.pais}
                helperText={intentado ? errores.pais : undefined}
                onChange={(e) => cambiar({ pais: e.target.value })}
              >
                {(paises ?? []).map((p) => (
                  <MenuItem key={p.codigo} value={p.codigo}>
                    {p.nombre}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
          )}
          {/* En el diálogo, en el celular, dos fechas no caben lado a lado. */}
          <Grid size={guia ? { xs: 12, sm: 6 } : { xs: 6, sm: 3 }}>
            <CampoFecha
              fullWidth
              label="Desde"
              value={form.desde}
              onChange={(desde) => cambiar({ desde })}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Grid>
          <Grid size={guia ? { xs: 12, sm: 6 } : { xs: 6, sm: 3 }}>
            <CampoFecha
              fullWidth
              label="Hasta"
              value={form.hasta}
              // Con las fechas ya puestas, el error se dice enseguida y no solo al registrar.
              error={!!errores.hasta}
              helperText={errores.hasta}
              onChange={(hasta) => cambiar({ hasta })}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: guia ? 12 : 6 }}>
            <TextField
              fullWidth
              required
              autoFocus={!!guia}
              label="DAE"
              value={form.dae}
              placeholder="055-AAAA-40-XXXXXXXX"
              error={intentado && !!errores.dae}
              helperText={intentado && errores.dae ? errores.dae : ' '}
              onChange={(e) => cambiar({ dae: formatearDae(e.target.value, form.dae) })}
              slotProps={{ htmlInput: { inputMode: 'numeric', spellCheck: false } }}
            />
          </Grid>
        </Grid>
        <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1} justifyContent="flex-end">
          {onCancelar && (
            <Button size="large" sx={{ color: 'text.secondary' }} onClick={onCancelar} disabled={trabajando}>
              Cancelar
            </Button>
          )}
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={trabajando}
            sx={{ width: { xs: '100%', sm: 'auto' } }}
            startIcon={trabajando ? <CircularProgress size={18} color="inherit" /> : undefined}
          >
            Registrar
          </Button>
        </Stack>
      </form>

      <Dialog open={repetida} onClose={() => setRepetida(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Esa DAE ya está registrada</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            {form.dae}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Ya hay una DAE con esos 8 últimos dígitos en el registro. Revisa el número; si es correcto, regístrala igual.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRepetida(false)} disabled={trabajando}>
            Revisar
          </Button>
          <Button variant="contained" onClick={() => guardar(true)} disabled={trabajando}>
            Registrar igual
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/** El mismo formulario dentro de la guía, para no perder lo que ya se escribió en la carga. */
export function RegistrarDaeDialog({
  guia,
  onRegistrada,
  onCerrar,
}: {
  guia: DestinoDae;
  onRegistrada: (dae: string) => void;
  onCerrar: () => void;
}) {
  const [hayCambios, setHayCambios] = useState(false);
  const { intentarCerrar, dialogo } = useConfirmarDescarte({ hayCambios, onCerrar });
  return (
    <>
      <Dialog open onClose={intentarCerrar} maxWidth="xs" fullWidth>
        <DialogTitle>Registrar una DAE</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2.5 }}>
            <strong>{guia.finca}</strong> · destino <strong>{guia.pais.nombre}</strong> · vuelo del{' '}
            <strong>{formatDate(guia.fechaVuelo)}</strong>
          </Typography>
          <FormularioDae
            fincas={[]}
            guia={guia}
            onRegistrada={onRegistrada}
            onCambios={setHayCambios}
            onCancelar={() => intentarCerrar()}
          />
        </DialogContent>
      </Dialog>
      {dialogo}
    </>
  );
}
