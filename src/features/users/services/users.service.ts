import api from '@/shared/services/api';

export type RolOficina = 'USER' | 'ADMIN';

export interface UsuarioOficina {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  role: RolOficina;
  isActive: boolean;
  createdAt: string;
}

/** Solo llega al crear o restablecer: no se vuelve a poder consultar. */
export interface ClaveTemporal {
  id: string;
  usuario: string;
  clave: string;
}

export interface NuevoUsuarioOficina {
  nombre: string;
  email: string;
  role: RolOficina;
  usuario?: string;
}

export const usersService = {
  listar: async (): Promise<UsuarioOficina[]> => (await api.get('/users')).data,
  crear: async (d: NuevoUsuarioOficina): Promise<ClaveTemporal> => (await api.post('/users', d)).data,
  cambiarRol: async (id: string, role: RolOficina) => (await api.patch(`/users/${id}/role`, { role })).data,
  activarDesactivar: async (id: string) => (await api.patch(`/users/${id}/toggle-status`)).data,
  restablecerClave: async (id: string): Promise<ClaveTemporal> => (await api.post(`/users/${id}/clave`)).data,
};
