/**
 * Rutas de la app (enrutamiento por hash: `#/movimientos`).
 * GitHub Pages no reescribe URLs; el hash evita errores 404 al recargar.
 * Las rutas solo contienen nombres de pantalla, nunca montos ni datos personales.
 */

export type TabId = 'inicio' | 'movimientos' | 'cuentas' | 'planificar';

export type RouteName =
  | 'inicio'
  | 'movimientos'
  | 'cuentas'
  | 'planificar'
  | 'reportes'
  | 'ajustes'
  | 'cuenta'
  | 'tarjeta'
  | 'deuda'
  | 'meta'
  | 'no-encontrada';

export interface Route {
  name: RouteName;
  /** Pestaña inferior que queda resaltada. */
  tab: TabId | null;
  /** Subsección dentro de la pantalla (por ejemplo, "tarjetas" en Cuentas). */
  section: string | null;
  /** Identificador de la entidad abierta (por ejemplo, una cuenta). */
  param?: string;
  path: string;
}

const SECTIONS: Partial<Record<RouteName, readonly string[]>> = {
  cuentas: ['cuentas', 'tarjetas', 'deudas'],
  planificar: ['presupuestos', 'metas', 'calendario', 'suscripciones'],
  ajustes: ['general', 'categorias'],
};

const TAB_OF: Record<RouteName, TabId | null> = {
  inicio: 'inicio',
  movimientos: 'movimientos',
  cuentas: 'cuentas',
  planificar: 'planificar',
  reportes: null,
  ajustes: null,
  cuenta: 'cuentas',
  tarjeta: 'cuentas',
  deuda: 'cuentas',
  meta: 'planificar',
  'no-encontrada': null,
};

const ID_RE = /^[0-9a-f-]{8,64}$/i;

const KNOWN = new Set<RouteName>(['movimientos', 'cuentas', 'planificar', 'reportes', 'ajustes']);

/** Convierte el hash de la URL en una ruta. */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/';
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return { name: 'inicio', tab: 'inicio', section: null, path: '/' };

  const [first, second, ...rest] = segments;
  // Detalle: #/cuentas/cuenta/<id>, #/cuentas/tarjeta/<id>, #/cuentas/deuda/<id>
  if (first === 'cuentas' && (second === 'cuenta' || second === 'tarjeta' || second === 'deuda')) {
    const id = rest[0];
    if (rest.length === 1 && id && ID_RE.test(id)) {
      return { name: second, tab: 'cuentas', section: null, path, param: id };
    }
    return { name: 'no-encontrada', tab: null, section: null, path };
  }
  // Detalle de una meta: #/planificar/meta/<id>
  if (first === 'planificar' && second === 'meta') {
    const id = rest[0];
    if (rest.length === 1 && id && ID_RE.test(id)) {
      return { name: 'meta', tab: 'planificar', section: null, path, param: id };
    }
    return { name: 'no-encontrada', tab: null, section: null, path };
  }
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
