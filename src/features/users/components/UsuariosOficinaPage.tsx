'use client';

import { useState } from 'react';
import useSWR from 'swr';
import * as yup from 'yup';
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  AdminPanelSettings as RolIcon,
  ContentCopy as CopiarIcon,
  Key as ClaveIcon,
  Person as ActivarIcon,
  PersonOff as DesactivarIcon,
} from '@mui/icons-material';
import { useUser } from '@/features/auth';
import { roleLabel } from '@/features/dashboard/roles';
import { AppPage, DataTable, type DataTableColumn } from '@/shared/components/ui';
import { useToast } from '@/shared/providers';
import { formatDate, getErrorMessage } from '@/shared/utils';
import { usersService, type ClaveTemporal, type RolOficina, type UsuarioOficina } from '../services/users.service';

const ROLES: RolOficina[] = ['USER', 'ADMIN'];

const esquema = yup.object({
  nombre: yup.string().trim().required('Escribe el nombre.').min(2, 'Escribe el nombre.').max(100, 'Máximo 100 caracteres.'),
  email: yup.string().trim().required('Escribe el correo.').email('El correo no es válido.'),
  role: yup.string().oneOf(ROLES).required(),
  usuario: yup
    .string()
    .trim()
    .matches(/^[a-zA-Z0-9_.]{3,30}$/, { message: 'De 3 a 30 letras, números, punto o guion bajo.', excludeEmptyString: true }),
});

const VACIO = { nombre: '', email: '', role: 'USER' as RolOficina, usuario: '' };
type Campo = keyof typeof VACIO;

/** Alta de usuarios de oficina. La clave temporal se muestra una sola vez. */
export function UsuariosOficinaPage() {
  const { user } = useUser();
  const toast = useToast();
  const esAdmin = user?.role === 'ADMIN';
  const { data, error, isLoading, mutate } = useSWR(esAdmin ? 'users/oficina' : null, usersService.listar);
  const [form, setForm] = useState<typeof VACIO | null>(null);
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [clave, setClave] = useState<ClaveTemporal | null>(null);
  const [confirmar, setConfirmar] = useState<{ titulo: string; texto: string; accion: () => Promise<void> } | null>(null);

  if (user && !esAdmin) {
    return (
      <AppPage title="Usuarios de oficina">
        <Alert severity="info">Solo un administrador puede ver y crear usuarios de oficina.</Alert>
      </AppPage>
    );
  }

  const abrir = () => {
    setForm(VACIO);
    setErrores({});
    setErrorForm(null);
  };
  const cambiar = (campo: Campo, v: string) => setForm((f) => (f ? { ...f, [campo]: v } : f));

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    try {
      await esquema.validate(form, { abortEarly: false });
    } catch (err) {
      if (err instanceof yup.ValidationError) setErrores(Object.fromEntries(err.inner.map((x) => [x.path, x.message])));
      return;
    }
    setErrores({});
    setErrorForm(null);
    setTrabajando(true);
    try {
      setClave(
        await usersService.crear({
          nombre: form.nombre.trim(),
          email: form.email.trim(),
          role: form.role,
          usuario: form.usuario.trim() || undefined,
        }),
      );
      setForm(null);
      mutate();
    } catch (err) {
      setErrorForm(getErrorMessage(err, 'No se pudo crear el usuario.'));
    } finally {
      setTrabajando(false);
    }
  };

  const ejecutar = async () => {
    if (!confirmar) return;
    setTrabajando(true);
    try {
      await confirmar.accion();
      mutate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setTrabajando(false);
      setConfirmar(null);
    }
  };

  const columnas: DataTableColumn<UsuarioOficina>[] = [
    { key: 'usuario', label: 'Usuario', pinned: true, mobile: 'title', value: (u) => u.username },
    { key: 'nombre', label: 'Nombre', mobile: 'subtitle', value: (u) => `${u.firstName} ${u.lastName}`.trim() },
    { key: 'email', label: 'Correo', value: (u) => u.email },
    { key: 'rol', label: 'Rol', value: (u) => roleLabel(u.role) },
    {
      key: 'estado',
      label: 'Estado',
      value: (u) => (u.isActive ? 'Activo' : 'Sin acceso'),
      render: (u) => (
        <Chip size="small" variant="outlined" color={u.isActive ? 'success' : 'default'} label={u.isActive ? 'Activo' : 'Sin acceso'} />
      ),
    },
    { key: 'creado', label: 'Creado', value: (u) => formatDate(u.createdAt), defaultHidden: true },
  ];

  const pedirClave = (u: UsuarioOficina) =>
    setConfirmar({
      titulo: `Restablecer la clave de ${u.username}`,
      texto: 'La clave actual deja de servir y se muestra una nueva una sola vez.',
      accion: async () => setClave(await usersService.restablecerClave(u.id)),
    });
  const pedirEstado = (u: UsuarioOficina) =>
    setConfirmar({
      titulo: u.isActive ? `Quitar el acceso a ${u.username}` : `Dar acceso a ${u.username}`,
      texto: u.isActive ? 'No podrá entrar hasta que se le vuelva a dar acceso.' : 'Podrá entrar de nuevo con su clave.',
      accion: async () => {
        await usersService.activarDesactivar(u.id);
        toast.success('Usuario actualizado.');
      },
    });
  const pedirRol = (u: UsuarioOficina) => {
    const nuevo: RolOficina = u.role === 'ADMIN' ? 'USER' : 'ADMIN';
    setConfirmar({
      titulo: `Cambiar el rol de ${u.username}`,
      texto: `Pasará de ${roleLabel(u.role)} a ${roleLabel(nuevo)}.`,
      accion: async () => {
        await usersService.cambiarRol(u.id, nuevo);
        toast.success('Rol cambiado.');
      },
    });
  };

  const campo = (c: Campo) => ({
    value: form?.[c] ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => cambiar(c, e.target.value),
    error: !!errores[c],
    helperText: errores[c],
  });
  const portal = typeof window !== 'undefined' ? `${window.location.origin}/auth` : '';

  return (
    <AppPage
      title="Usuarios de oficina"
      subtitle="Quién entra al portal desde la oficina. Las fincas y los clientes se administran en sus propias pantallas."
      actions={
        <Button variant="contained" startIcon={<AddIcon />} onClick={abrir}>
          Nuevo usuario
        </Button>
      }
    >
      <DataTable
        id="admin-usuarios"
        columns={columnas}
        rows={data ?? []}
        getRowId={(u) => u.id}
        loading={isLoading}
        error={error}
        onRetry={() => mutate()}
        onRefresh={() => mutate()}
        searchable
        searchPlaceholder="Usuario, nombre o correo"
        emptyMessage="No hay usuarios."
        dense
        actions={[
          { label: 'Restablecer clave', icon: <ClaveIcon fontSize="small" />, onClick: pedirClave },
          { label: 'Cambiar rol', icon: <RolIcon fontSize="small" />, onClick: pedirRol },
          { label: 'Quitar acceso', icon: <DesactivarIcon fontSize="small" />, onClick: pedirEstado, color: 'error', hidden: (u) => !u.isActive },
          { label: 'Dar acceso', icon: <ActivarIcon fontSize="small" />, onClick: pedirEstado, hidden: (u) => u.isActive },
        ]}
      />

      <Dialog open={form !== null} onClose={() => setForm(null)} fullWidth maxWidth="sm">
        <form noValidate onSubmit={crear}>
          <DialogTitle>Nuevo usuario de oficina</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField label="Nombre" autoFocus {...campo('nombre')} />
              <TextField label="Correo" type="email" {...campo('email')} />
              <TextField select label="Rol" {...campo('role')}>
                {ROLES.map((r) => (
                  <MenuItem key={r} value={r}>
                    {roleLabel(r)}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Usuario (opcional)"
                {...campo('usuario')}
                helperText={errores.usuario ?? 'Con este entra. Si se deja vacío, sale del correo.'}
              />
              {errorForm && <Alert severity="error">{errorForm}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setForm(null)}>Cancelar</Button>
            <Button
              type="submit"
              variant="contained"
              disabled={trabajando}
              startIcon={trabajando ? <CircularProgress size={16} color="inherit" /> : undefined}
            >
              Crear y ver la clave
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={confirmar !== null} onClose={() => setConfirmar(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{confirmar?.titulo}</DialogTitle>
        <DialogContent>
          <DialogContentText>{confirmar?.texto}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmar(null)}>Cancelar</Button>
          <Button variant="contained" onClick={ejecutar} disabled={trabajando}>
            Confirmar
          </Button>
        </DialogActions>
      </Dialog>

      {/* Sin cierre al hacer clic fuera: la clave no se vuelve a mostrar. */}
      <Dialog open={clave !== null} maxWidth="xs" fullWidth>
        <DialogTitle>Clave temporal de {clave?.usuario}</DialogTitle>
        <DialogContent>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ my: 1 }}>
            <Typography variant="h5" sx={{ fontFamily: 'monospace', letterSpacing: 2 }}>
              {clave?.clave}
            </Typography>
            <Tooltip title="Copiar usuario y clave">
              <IconButton
                aria-label="Copiar usuario y clave"
                onClick={async () => {
                  await navigator.clipboard.writeText(`Usuario: ${clave?.usuario}\nClave: ${clave?.clave}\nEntrar en: ${portal}`);
                  toast.success('Copiado.');
                }}
              >
                <CopiarIcon />
              </IconButton>
            </Tooltip>
          </Stack>
          <Alert severity="warning">
            Entrégala ahora: no se vuelve a mostrar. La persona puede cambiarla en «Mi perfil».
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button variant="contained" onClick={() => setClave(null)}>
            Listo
          </Button>
        </DialogActions>
      </Dialog>
    </AppPage>
  );
}
