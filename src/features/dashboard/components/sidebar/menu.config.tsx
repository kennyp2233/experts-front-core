'use client';

import {
  HomeOutlined as HomeIcon,
  FlightTakeoffOutlined as CoordinacionesIcon,
  Hub as EbfCoordinacionesIcon,
  Inventory2Outlined as AwbsIcon,
  DescriptionOutlined as DaesIcon,
  FactCheckOutlined as FitoIcon,
  CompareArrows as SyncIcon,
  PersonOutline as ProfileIcon,
  StorageOutlined as MaestrosIcon,
  ConfirmationNumberOutlined as AdministracionGuiasIcon,
  ReceiptLongOutlined as IngresoGuiasIcon,
  RuleOutlined as ValidacionIcon,
  AgricultureOutlined as UsuariosFincasIcon,
  BadgeOutlined as DaesOficinaIcon,
  RequestQuoteOutlined as EstadoCuentaIcon,
  QueryStatsOutlined as VentasIcon,
  SupervisedUserCircleOutlined as UsuariosClientesIcon,
  PowerSettingsNewOutlined as CorteIcon,
  CloudSyncOutlined as PendientesEbfIcon,
  FolderCopyOutlined as DocumentosFechasIcon,
  EditNoteOutlined as CorreccionDaeIcon,
  AccountBalanceOutlined as AduanaIcon,
  PlaylistAddCheckOutlined as GuiasPorFincaIcon,
  ManageAccountsOutlined as UsuariosOficinaIcon,
} from '@mui/icons-material';
import type { MenuSection } from './types';

/**
 * Menú lateral. Las secciones cuyos ítems quedan todos ocultos por rol no se
 * pintan (ver `filterMenuSections`).
 *
 * "Operación" es el sistema nuevo (reemplazo del sistema viejo de Access);
 * "EBF" es el portal externo (sus coordinaciones son otra cosa: las del agente
 * EBF, no las propias). Los `roles` de cada ítem son además el permiso de su
 * pantalla (ver `../../permisos`).
 */
export const MENU_SECTIONS: MenuSection[] = [
  {
    items: [{ label: 'Inicio', icon: <HomeIcon />, href: '/dashboard' }],
  },
  {
    title: 'Operación',
    items: [
      // Como el menú del sistema viejo: las guías nacen en el ingreso, antes de coordinar.
      { label: 'Ingreso de guías', icon: <IngresoGuiasIcon />, href: '/operacion/guias/ingresos', roles: ['ADMIN', 'USER'] },
      {
        label: 'Administración de guías',
        icon: <AdministracionGuiasIcon />,
        href: '/operacion/guias/administracion',
        roles: ['ADMIN', 'USER'],
      },
      { label: 'Coordinaciones', icon: <CoordinacionesIcon />, href: '/operacion/coordinaciones', roles: ['ADMIN', 'USER'] },
      // Impresión en lote y programación por rango de fechas (frmPINRepGen del viejo).
      { label: 'Documentos por fechas', icon: <DocumentosFechasIcon />, href: '/operacion/documentos', roles: ['ADMIN', 'USER'] },
      // Como "Administración de DAEs" / F4 del viejo (las fincas registran las suyas en su portal).
      { label: 'DAEs', icon: <DaesOficinaIcon />, href: '/operacion/daes', roles: ['ADMIN', 'USER'] },
      { label: 'Corrección de DAE', icon: <CorreccionDaeIcon />, href: '/operacion/daes/correccion', roles: ['ADMIN', 'USER'] },
      // Solo archivos descargables: el portal no transmite a la aduana.
      { label: 'Declaración aduana', icon: <AduanaIcon />, href: '/operacion/aduana', roles: ['ADMIN', 'USER'] },
    ],
  },
  {
    // Lo que se le cobra al cliente: valores del cliente + handling (el viejo los sacaba incompletos).
    title: 'Cobro',
    items: [
      { label: 'Estado de cuenta', icon: <EstadoCuentaIcon />, href: '/operacion/cuentas/estado-cuenta', roles: ['ADMIN', 'USER'] },
      { label: 'Ventas y liquidación', icon: <VentasIcon />, href: '/operacion/cuentas/ventas', roles: ['ADMIN', 'USER'] },
      { label: 'Guías por finca', icon: <GuiasPorFincaIcon />, href: '/operacion/cuentas/guias-por-finca', roles: ['ADMIN', 'USER'] },
    ],
  },
  {
    title: 'Portales',
    items: [
      // Como "WEB Usuarios" del viejo: las fincas entran al portal con estos usuarios.
      { label: 'Usuarios de fincas', icon: <UsuariosFincasIcon />, href: '/operacion/usuarios-fincas', roles: ['ADMIN'] },
      { label: 'Usuarios de clientes', icon: <UsuariosClientesIcon />, href: '/operacion/usuarios-clientes', roles: ['ADMIN'] },
    ],
  },
  {
    title: 'Agrocalidad',
    items: [
      { label: 'Certificados FITO', icon: <FitoIcon />, href: '/admin/fito', roles: ['ADMIN'] },
    ],
  },
  {
    title: 'EBF',
    items: [
      // Lo que falta para que EBF tenga lo mismo que las coordinaciones (ADR 0004)
      { label: 'Pendientes EBF', icon: <PendientesEbfIcon />, href: '/operacion/ebf', roles: ['ADMIN', 'USER'] },
      { label: 'Coordinaciones en EBF', icon: <EbfCoordinacionesIcon />, href: '/ebf/coordinaciones' },
      { label: 'AWBs en EBF', icon: <AwbsIcon />, href: '/ebf/customer/awbs' },
      { label: 'DAEs en EBF', icon: <DaesIcon />, href: '/ebf/daes' },
      { label: 'Sincronización EBF', icon: <SyncIcon />, href: '/sync/ebf-access' },
    ],
  },
  {
    title: 'Sistema',
    items: [
      { label: 'Datos maestros', icon: <MaestrosIcon />, href: '/maestros', roles: ['ADMIN', 'USER'] },
      { label: 'Usuarios de oficina', icon: <UsuariosOficinaIcon />, href: '/admin/usuarios', roles: ['ADMIN'] },
      { label: 'Corte definitivo', icon: <CorteIcon />, href: '/operacion/corte-definitivo', roles: ['ADMIN'] },
      { label: 'Validación', icon: <ValidacionIcon />, href: '/operacion/validacion', roles: ['ADMIN'] },
    ],
  },
  {
    title: 'Cuenta',
    items: [{ label: 'Mi perfil', icon: <ProfileIcon />, href: '/profile' }],
  },
];
