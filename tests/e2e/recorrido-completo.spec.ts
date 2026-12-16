/**
 * Fase 7 · recorrido completo: los 20 casos obligatorios en una sola historia, como la viviría
 * una persona en su teléfono, comprobando los saldos exactos en cada paso y que no aparezca
 * ningún error en la consola. Datos sintéticos.
 *
 * Saldos esperados (a mano):
 *   Bancolombia 2.000.000 · Nequi 100.000 · Visa (deuda 0) · Crédito moto (debe 3.000.000)
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const money = (text: string) =>
  new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\$ ', '\\$\\s')}\\s*$`);
const day = (offset: number) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
};

test.setTimeout(150_000);

async function open(page: Page, hash = '') {
  await page.goto(`./${hash}`);
  await expect(page.locator('main[data-testid^="page-"]')).toBeVisible();
  await expect(page.getByText('Abriendo tus datos…')).toBeHidden();
}
const total = (page: Page) => page.getByTestId('total-balance');

async function account(page: Page, name: string, opening: string, type?: string) {
  await open(page, '#/cuentas');
  await page
    .getByRole('button', { name: /Crear cuenta|Nueva cuenta/ })
    .first()
    .click();
  const form = page.getByTestId('account-form');
  if (type) await form.locator('#ac-type').selectOption({ label: type });
  await form.getByLabel('Nombre').fill(name);
  await form.getByTestId('opening-balance').fill(opening);
  await form.getByLabel('Fecha del saldo').fill(day(-40));
  await form.getByTestId('save-account').click();
  await expect(form).toBeHidden();
}

async function quick(
  page: Page,
  kind: string,
  amount: string,
  opts: { category?: string; account?: string; to?: string; description?: string } = {},
) {
  await page.getByTestId('add-button').click();
  await page.getByTestId(`quick-${kind}`).click();
  const form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill(amount);
  if (opts.category) await form.getByRole('radio', { name: opts.category, exact: true }).click();
  if (opts.account) await form.locator('#mv-account').selectOption({ label: opts.account });
  if (opts.to) await form.locator('#mv-to').selectOption({ label: opts.to });
  if (opts.description) await form.getByLabel(/Descripción/).fill(opts.description);
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
}

test('los 20 casos obligatorios de punta a punta', async ({ page, context, browserName }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });

  await account(page, 'Bancolombia', '2000000');
  await account(page, 'Nequi', '100000', 'Nequi');
  await open(page);
  await expect(total(page)).toHaveText(money('$ 2.100.000'));

  // 1. Ingreso
  await quick(page, 'income', '3000000', { category: 'Salario', account: 'Bancolombia' });
  await expect(total(page)).toHaveText(money('$ 5.100.000'));
  // 2. Gasto
  await quick(page, 'expense', '45000', {
    category: 'Alimentación',
    account: 'Nequi',
    description: 'Almuerzo',
  });
  await expect(total(page)).toHaveText(money('$ 5.055.000'));
  // 3. Editar el gasto: 45.000 → 60.000,50
  await page.getByTestId('recent').getByText('Almuerzo', { exact: true }).click();
  await page.getByTestId('movement-detail').getByRole('button', { name: 'Editar' }).click();
  const form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill('60000,50');
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(total(page)).toHaveText(money('$ 5.039.999,50'));
  // 4. Eliminar un movimiento
  await quick(page, 'expense', '10000', {
    category: 'Transporte',
    account: 'Nequi',
    description: 'Error de prueba',
  });
  await expect(total(page)).toHaveText(money('$ 5.029.999,50'));
  await page.getByTestId('recent').getByText('Error de prueba', { exact: true }).click();
  const detail = page.getByTestId('movement-detail');
  await detail.getByTestId('delete-movement').click();
  await detail.getByTestId('delete-movement').click();
  await expect(detail).toBeHidden();
  await expect(total(page)).toHaveText(money('$ 5.039.999,50'));
  // 5. Transferir: el total no cambia
  await quick(page, 'transfer', '200000', { account: 'Bancolombia', to: 'Nequi' });
  await expect(total(page)).toHaveText(money('$ 5.039.999,50'));

  // 6. Compra con tarjeta y 7. pago de la tarjeta
  await open(page, '#/cuentas/tarjetas');
  await page
    .getByRole('button', { name: /Agregar tarjeta/ })
    .first()
    .click();
  const card = page.getByTestId('card-form');
  await card.getByLabel('Nombre').fill('Visa');
  await card.getByTestId('credit-limit').fill('2000000');
  await card.getByTestId('current-debt-input').fill('0');
  await card.getByTestId('save-card').click();
  await expect(card).toBeHidden();
  await page.getByTestId('card-row').click();
  await page.getByTestId('card-purchase').click();
  await form.getByTestId('amount-input').fill('300000');
  await form.getByRole('radio', { name: 'Compras', exact: true }).click();
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('card-debt')).toHaveText(money('$ 300.000'));
  await page.getByTestId('card-pay').click();
  await form.getByTestId('amount-input').fill('300000');
  await form.getByLabel('Desde').selectOption({ label: 'Bancolombia' });
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('card-debt')).toHaveText(money('$ 0'));
  await open(page);
  await expect(total(page)).toHaveText(money('$ 4.739.999,50'));

  // 8. Abono a deuda (capital 200.000 + intereses 50.000)
  await open(page, '#/cuentas/deudas');
  await page
    .getByRole('button', { name: /Agregar deuda/ })
    .first()
    .click();
  const debt = page.getByTestId('debt-form');
  await debt.getByLabel('Nombre').fill('Crédito moto');
  await debt.getByLabel('Acreedor').fill('Banco');
  await debt.getByTestId('debt-principal').fill('3000000');
  await debt.getByTestId('debt-pending-input').fill('3000000');
  await debt.getByTestId('save-debt').click();
  await expect(debt).toBeHidden();
  await page.getByTestId('debt-row').click();
  await page.getByTestId('debt-pay').click();
  await form.getByTestId('amount-input').fill('200000');
  await form.getByTestId('interest-input').fill('50000');
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('debt-pending')).toHaveText(money('$ 2.800.000'));

  // 9. Presupuesto y 10. superarlo
  await open(page, '#/planificar');
  await page.getByRole('button', { name: 'Crear presupuesto' }).first().click();
  const budget = page.getByTestId('budget-form');
  await budget.getByTestId('budget-amount').fill('100000');
  await budget.getByRole('checkbox', { name: 'Alimentación', exact: true }).click();
  await budget.getByLabel('Nombre').fill('Comida');
  await budget.getByTestId('save-budget').click();
  await expect(budget).toBeHidden();
  await expect(page.getByTestId('budget-status')).toHaveText('A la mitad'); // 60.000,50 de 100.000
  await quick(page, 'expense', '50000', { category: 'Alimentación', account: 'Nequi' });
  await expect(page.getByTestId('budget-status')).toHaveText('Superado');

  // 11. Meta y 12. aporte
  await open(page, '#/planificar/metas');
  await page.getByRole('button', { name: 'Crear meta' }).click();
  const goal = page.getByTestId('goal-form');
  await goal.getByLabel('Nombre').fill('Fondo de emergencia');
  await goal.getByTestId('goal-target').fill('1000000');
  await goal.getByTestId('save-goal').click();
  await expect(goal).toBeHidden();
  await page.getByTestId('goal-row').click();
  await page.getByTestId('goal-deposit').click();
  await page.getByTestId('contribution-amount').fill('250000');
  await page.getByTestId('save-contribution').click();
  await expect(page.getByTestId('goal-progress')).toContainText('25 %');

  // 13. Gasto recurrente: programado con fecha de ayer, se confirma una vez
  await open(page, '#/planificar/calendario');
  await page.getByTestId('new-recurrence').click();
  const rec = page.getByTestId('recurrence-form');
  await rec.getByTestId('recurrence-amount').fill('80000');
  await rec.getByLabel('Categoría').selectOption({ label: 'Servicios' });
  await rec.getByLabel(/Descripción/).fill('Internet');
  await rec.getByLabel('Primera fecha').fill(day(-1));
  await rec.getByTestId('save-recurrence').click();
  await expect(rec).toBeHidden();
  await open(page);
  // Disponible: 4.489.999,50 − 50.000 (comida) − 250.000 (meta). Lo programado no cambia saldos.
  await expect(total(page)).toHaveText(money('$ 4.439.999,50'));
  await expect(page.getByTestId('available')).toHaveText(money('$ 4.189.999,50'));
  await open(page, '#/planificar/calendario');
  await page.getByTestId('pending-row').getByRole('button', { name: 'Revisar' }).click();
  await page.getByTestId('confirm-occurrence').click();
  await expect(page.getByTestId('pending-row')).toHaveCount(0);
  await open(page);
  await expect(total(page)).toHaveText(money('$ 4.359.999,50'));

  // 14. Cerrar y abrir (otra pestaña, como reabrir la app) y 15. persistencia
  await page.close();
  page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  await open(page);
  await expect(total(page)).toHaveText(money('$ 4.359.999,50'));
  await page.reload();
  await expect(total(page)).toHaveText(money('$ 4.359.999,50'));

  // 16. Sin conexión (WebKit de Playwright no intercepta el Service Worker sin red)
  if (browserName !== 'webkit') {
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 })
      .toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(total(page)).toHaveText(money('$ 4.359.999,50'));
    await quick(page, 'expense', '1000', {
      category: 'Transporte',
      account: 'Nequi',
      description: 'Sin red',
    });
    await expect(total(page)).toHaveText(money('$ 4.358.999,50'));
    await context.setOffline(false);
  } else {
    await quick(page, 'expense', '1000', {
      category: 'Transporte',
      account: 'Nequi',
      description: 'Sin red',
    });
  }
  await expect(total(page)).toHaveText(money('$ 4.358.999,50'));
  const movementsBefore = await page.evaluate(async () => {
    const req = indexedDB.open('finanzas-personales');
    const dbh: IDBDatabase = await new Promise((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const count = await new Promise<number>((res) => {
      const r = dbh.transaction('transactions').objectStore('transactions').count();
      r.onsuccess = () => res(r.result);
    });
    dbh.close();
    return count;
  });

  // 17. Exportar
  await open(page, '#/ajustes');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-backup').click(),
  ]);
  const file = (await download.path())!;
  expect(JSON.parse(readFileSync(file, 'utf8')).counts.transactions).toBe(movementsBefore);

  // 18. Restaurar (después de borrar todo)
  await page.getByTestId('open-reset').click();
  await page.getByTestId('reset-confirm').fill('BORRAR');
  await page.getByTestId('reset-apply').click();
  await expect(total(page)).toHaveText(money('$ 0'));
  await page.getByTestId('first-run-restore').click();
  const sheet = page.getByTestId('restore-sheet');
  await sheet.getByTestId('restore-file').setInputFiles(file);
  await sheet.getByTestId('restore-understood').check();
  await sheet.getByTestId('restore-apply').click();
  await expect(sheet.getByTestId('restore-done')).toContainText('Copia restaurada');
  await sheet.getByTestId('restore-finish').click();

  // 19. Saldos tras restaurar
  await expect(total(page)).toHaveText(money('$ 4.358.999,50'));
  await expect(page.getByTestId('available')).toHaveText(money('$ 4.108.999,50'));
  await open(page, '#/cuentas/deudas');
  await page.getByTestId('debt-row').click();
  await expect(page.getByTestId('debt-pending')).toHaveText(money('$ 2.800.000'));

  // 20. Sin duplicaciones: mismos movimientos, el pago de tarjeta no es gasto y el programado
  // confirmado aparece una sola vez.
  await open(page, '#/movimientos');
  await page.getByRole('radio', { name: 'Todo', exact: true }).click();
  await expect(page.getByTestId('movement-row')).toHaveCount(movementsBefore);
  await expect(page.getByTestId('movement-row').filter({ hasText: 'Internet' })).toHaveCount(1);
  await open(page, '#/reportes');
  // Gastos del mes: 60.000,50 + 300.000 + 50.000 (intereses) + 50.000 + 80.000 + 1.000.
  await expect(page.getByTestId('report-expense')).toHaveText(money('$ 541.000,50'));
  await open(page, '#/ajustes');
  await page.getByTestId('verify-integrity').click();
  await expect(page.getByText('Datos consistentes')).toBeVisible();

  expect(problems).toEqual([]);
});
