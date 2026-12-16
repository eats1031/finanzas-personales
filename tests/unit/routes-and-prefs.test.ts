import { describe, expect, it } from 'vitest';
import { href, parseHash } from '$app/routes';
import { DEFAULT_PREFERENCES, parsePreferences } from '$stores/preferences.svelte';
import { formatBytes } from '$shared/storage';

describe('rutas por hash', () => {
  it.each([
    ['', 'inicio', 'inicio', null],
    ['#/', 'inicio', 'inicio', null],
    ['#/movimientos', 'movimientos', 'movimientos', null],
    ['#/cuentas', 'cuentas', 'cuentas', 'cuentas'],
    ['#/cuentas/tarjetas', 'cuentas', 'cuentas', 'tarjetas'],
    ['#/cuentas/deudas/', 'cuentas', 'cuentas', 'deudas'],
    ['#/planificar', 'planificar', 'planificar', 'presupuestos'],
    ['#/planificar/suscripciones', 'planificar', 'planificar', 'suscripciones'],
    ['#/reportes', 'reportes', null, null],
    ['#/ajustes', 'ajustes', null, 'general'],
    ['#/ajustes/categorias', 'ajustes', null, 'categorias'],
  ])('%s → %s', (hash, name, tab, section) => {
    expect(parseHash(hash)).toMatchObject({ name, tab, section });
  });

  it.each(['#/nada', '#/cuentas/otra', '#/movimientos/123', '#/cuentas/tarjetas/x'])(
    '%s → no encontrada',
    (hash) => {
      expect(parseHash(hash).name).toBe('no-encontrada');
    },
  );

  it('abre el detalle de una cuenta por su identificador', () => {
    const id = '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90';
    expect(parseHash(`#/cuentas/cuenta/${id}`)).toMatchObject({
      name: 'cuenta',
      tab: 'cuentas',
      param: id,
    });
    expect(parseHash('#/cuentas/cuenta').name).toBe('no-encontrada');
    expect(parseHash('#/cuentas/cuenta/<script>').name).toBe('no-encontrada');
    expect(parseHash(`#/cuentas/cuenta/${id}/x`).name).toBe('no-encontrada');
  });

  it('construye enlaces', () => {
    expect(href('/cuentas')).toBe('#/cuentas');
    expect(href('ajustes')).toBe('#/ajustes');
  });
});

describe('preferencias', () => {
  it('usa valores predeterminados si no hay nada guardado o el JSON está dañado', () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences('{no es json')).toEqual(DEFAULT_PREFERENCES);
  });

  it('acepta valores válidos y descarta los inválidos', () => {
    expect(parsePreferences('{"theme":"dark","hideAmounts":true}')).toMatchObject({
      theme: 'dark',
      hideAmounts: true,
    });
    expect(parsePreferences('{"theme":"rosado","hideAmounts":"si"}')).toEqual(DEFAULT_PREFERENCES);
  });
});

describe('formato de tamaño', () => {
  it('muestra bytes legibles', () => {
    expect(formatBytes(null)).toBe('No disponible');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2,0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3,0 MB');
  });
});

describe('preferencia del aviso de la versión oficial (Fase 8)', async () => {
  const { parsePreferences } = await import('$stores/preferences.svelte');
  it('por defecto no se ha mostrado y se lee si estaba guardada', () => {
    expect(parsePreferences(null).officialWelcomeDone).toBe(false);
    expect(parsePreferences('{"officialWelcomeDone":true}').officialWelcomeDone).toBe(true);
    expect(parsePreferences('{"officialWelcomeDone":"sí"}').officialWelcomeDone).toBe(false);
  });
});
