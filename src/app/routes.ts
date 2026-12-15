/**
 * Rutas de la app (enrutamiento por hash: `#/movimientos`).
 * GitHub Pages no reescribe URLs; el hash evita errores 404 al recargar.
 * Las rutas solo contienen nombres de pantalla, nunca montos ni datos personales.
 */

export type TabId = 'inicio' | 'movimientos' | 'cuentas' | 'planificar';

export type RouteName =
  'inicio' | 'movimientos' | 'cuentas' | 'planificar' | 'reportes' | 'ajustes' | 'no-encontrada';

export interface Route {
  name: RouteName;
  /** Pestaña inferior que queda resaltada. */
  tab: TabId | null;
  /** Subsección dentro de la pantalla (por ejemplo, "tarjetas" en Cuentas). */
  section: string | null;
  path: string;
}

const SECTIONS: Partial<Record<RouteName, readonly string[]>> = {
  cuentas: ['cuentas', 'tarjetas', 'deudas'],
  planificar: ['presupuestos', 'metas', 'calendario', 'suscripciones'],
};

const TAB_OF: Record<RouteName, TabId | null> = {
  inicio: 'inicio',
  movimientos: 'movimientos',
  cuentas: 'cuentas',
  planificar: 'planificar',
  reportes: null,
  ajustes: null,
  'no-encontrada': null,
};

const KNOWN = new Set<RouteName>(['movimientos', 'cuentas', 'planificar', 'reportes', 'ajustes']);

/** Convierte el hash de la URL en una ruta. */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/';
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return { name: 'inicio', tab: 'inicio', section: null, path: '/' };

  const [first, second, ...rest] = segments;
  if (!first || !KNOWN.has(first as RouteName) || rest.length > 0) {
    return { name: 'no-encontrada', tab: null, section: null, path };
  }
  const name = first as RouteName;
  const allowed = SECTIONS[name];
  if (second !== undefined && !(allowed?.includes(second) ?? false)) {
    return { name: 'no-encontrada', tab: null, section: null, path };
  }
  const section = second ?? allowed?.[0] ?? null;
  return { name, tab: TAB_OF[name], section, path };
}

export function href(path: string): string {
  return `#${path.startsWith('/') ? path : `/${path}`}`;
}
