/**
 * Fase 7 · rendimiento en el navegador con 4 años de datos sintéticos (más de 12 000
 * movimientos): restaurar, abrir el inicio, ver todo el historial, abrir reportes y registrar un
 * gasto. Los límites son amplios (las máquinas de CI son lentas); buscan detectar bloqueos.
 */
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { buildLargeBackup } from '../fixtures/large-backup';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());

test.describe.configure({ mode: 'serial' });
test.setTimeout(180_000);

async function timed(label: string, fn: () => Promise<void>, times: Record<string, number>) {
  const t0 = Date.now();
  await fn();
  times[label] = Date.now() - t0;
}

async function open(page: Page, hash = '') {
  await page.goto(`./${hash}`);
  await expect(page.getByText('Abriendo tus datos…')).toBeHidden({ timeout: 30_000 });
  await expect(page.locator('main[data-testid^="page-"]')).toBeVisible();
}

test('la app sigue fluida con más de 12 000 movimientos', async ({ page }, info) => {
  const backup = await buildLargeBackup({ today, years: 4, perDay: 8 });
  const dir = mkdtempSync(join(tmpdir(), 'grande-'));
  const file = join(dir, 'grande.json');
  writeFileSync(file, JSON.stringify(backup));
  const times: Record<string, number> = {};

  await open(page);
  await page.getByTestId('first-run-restore').click();
  const sheet = page.getByTestId('restore-sheet');
  await timed(
    'validar copia',
    async () => {
      await sheet.getByTestId('restore-file').setInputFiles(file);
      await expect(sheet.getByTestId('restore-valid')).toBeVisible({ timeout: 60_000 });
    },
    times,
  );
  await sheet.getByTestId('restore-understood').check();
  await timed(
    'restaurar',
    async () => {
      await sheet.getByTestId('restore-apply').click();
      await expect(sheet.getByTestId('restore-done')).toBeVisible({ timeout: 90_000 });
    },
    times,
  );
  await expect(sheet.getByTestId('restore-done')).toContainText('Copia restaurada');
  await sheet.getByTestId('restore-finish').click();

  await timed(
    'abrir el inicio',
    async () => {
      await page.reload();
      await expect(page.getByTestId('total-balance')).not.toHaveText(/^\$\s0$/, {
        timeout: 30_000,
      });
      await expect(page.getByTestId('dashboard-evolution')).toBeVisible();
    },
    times,
  );

  await timed(
    'historial: todo',
    async () => {
      await page.getByTestId('tab-movimientos').click();
      await page.getByRole('radio', { name: 'Todo', exact: true }).click();
      await expect(page.getByTestId('movement-row')).toHaveCount(150, { timeout: 30_000 });
    },
    times,
  );

  await timed(
    'historial: mostrar más',
    async () => {
      await page.getByTestId('show-more').click();
      await expect(page.getByTestId('movement-row')).toHaveCount(450, { timeout: 30_000 });
    },
    times,
  );

  await timed(
    'reportes: año',
    async () => {
      await open(page, '#/reportes');
      await page.getByRole('tab', { name: 'Año' }).click();
      await expect(page.getByTestId('category-line').first()).toBeVisible({ timeout: 30_000 });
    },
    times,
  );

  await open(page);
  const before = await page.getByTestId('total-balance').textContent();
  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-expense').click();
  const form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill('12345');
  await form.getByRole('radio', { name: 'Alimentación', exact: true }).click();
  await timed(
    'guardar un gasto hasta ver el saldo nuevo',
    async () => {
      await form.getByTestId('save-movement').click();
      // Se mide cuadro a cuadro (las esperas normales de Playwright sondean cada vez más lento).
      await page.waitForFunction(
        (b) => document.querySelector('[data-testid=total-balance]')?.textContent !== b,
        before,
        { polling: 'raf', timeout: 30_000 },
      );
    },
    times,
  );

  // eslint-disable-next-line no-console -- informe de tiempos en la salida de las pruebas
  console.info(`Tiempos en ${info.project.name} (ms):`, times);
  const limits: Record<string, number> = {
    'validar copia': 20_000,
    restaurar: 45_000,
    'abrir el inicio': 6_000,
    'historial: todo': 6_000,
    'historial: mostrar más': 4_000,
    'reportes: año': 6_000,
    'guardar un gasto hasta ver el saldo nuevo': 5_000,
  };
  for (const [label, limit] of Object.entries(limits)) {
    expect.soft(times[label], label).toBeLessThan(limit);
  }
});
