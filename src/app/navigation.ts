import {
  ArrowLeftRight,
  CalendarRange,
  ChartColumn,
  House,
  Settings,
  Wallet,
} from '@lucide/svelte';
import type { TabId } from './routes';

export interface NavItem {
  id: TabId | 'reportes' | 'ajustes';
  label: string;
  path: string;
  icon: typeof House;
}

/** Pestañas inferiores del teléfono (el botón central "Registrar" va entre la 2 y la 3). */
export const TABS: NavItem[] = [
  { id: 'inicio', label: 'Inicio', path: '/', icon: House },
  { id: 'movimientos', label: 'Movimientos', path: '/movimientos', icon: ArrowLeftRight },
  { id: 'cuentas', label: 'Cuentas', path: '/cuentas', icon: Wallet },
  { id: 'planificar', label: 'Planificar', path: '/planificar', icon: CalendarRange },
];

/** En escritorio, la barra lateral añade Reportes y Configuración. */
export const SIDEBAR_EXTRA: NavItem[] = [
  { id: 'reportes', label: 'Reportes', path: '/reportes', icon: ChartColumn },
  { id: 'ajustes', label: 'Configuración', path: '/ajustes', icon: Settings },
];
