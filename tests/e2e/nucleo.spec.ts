/**
 * Fase 2 · núcleo financiero en el navegador. Casos obligatorios 1–5, 14–15 y 17 (exportar),
 * más validaciones, filtros, ajustes y categorías. Los datos son sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** "$ 1.000" → regex que admite el espacio no separable del formato colombiano. */
const money = (text: string) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\$ ', '\\$\\s'));

async function open(page: Page, hash = '') {
  await page.goto(`./${hash}`);
  await expect(page.locator('main[data-testid^="page-"]')).toBeVisible();
  await expect(page.getByText('Abriendo tus datos…')).toBeHidden();
}

async function createAccount(page: Page, opts: { type?: string; name: string; opening: string }) {
  await open(page, '#/cuentas');
  const create = page.getByRole('button', { name: /Crear cuenta|Nueva cuenta/ }).first();
  await create.click();
  const form = page.getByTestId('account-form');
  await expect(form).toBeVisible();
  if (opts.type) await form.getByLabel('Tipo').selectOption({ label: opts.type });
  await form.getByLabel('Nombre').fill(opts.name);
  await form.getByTestId('opening-balance').fill(opts.opening);
  await form.getByTestId('save-account').click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('link', { name: new RegExp(opts.name) })).toBeVisible();
}

async function addMovement(
  page: Page,
  opts: {
    kind: 'expense' | 'income' | 'transfer';
    amount: string;
    category?: string;
    account?: string;
    to?: string;
    description?: string;
  },
) {
  await page.getByTestId('add-button').click();
  await page.getByTestId(`quick-${opts.kind}`).click();
  const form = page.getByTestId('movement-form');
  await expect(form.getByTestId('amount-input')).toBeVisible();
  await form.getByTestId('amount-input').fill(opts.amount);
  if (opts.category) await form.getByRole('radio', { name: opts.category, exact: true }).click();
  if (opts.kind === 'transfer') {
    if (opts.account) await form.getByLabel('Desde').selectOption({ label: opts.account });
    if (opts.to) await form.getByLabel('Hacia').selectOption({ label: opts.to });
  } else if (opts.account) {
    await form.locator('#mv-account').selectOption({ label: opts.account });
  }
  if (opts.description) await form.getByLabel(/Descripción/).fill(opts.description);
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
}

const total = (page: Page) => page.getByTestId('total-balance');

test('crear la primera cuenta actualiza el inicio sin recargar', async ({ page }) => {
  await open(page);
  await page.getByTestId('create-first-account').click();
  const form = page.getByTestId('account-form');
  await form.getByLabel('Nombre').fill('Bancolombia');
  await form.getByTestId('opening-balance').fill('1000000');
  await expect(form.getByTestId('opening-balance')).toHaveValue('1.000.000');
  await form.getByTestId('save-account').click();
  await expect(total(page)).toHaveText(money('$ 1.000.000'));
  await expect(page.getByText('Cuenta creada.')).toBeVisible();
});

test('casos 1–5, 14 y 15: registrar, editar, eliminar y transferir con saldos exactos', async ({
  page,
}) => {
  await createAccount(page, { name: 'Bancolombia', opening: '1000000' });
  await createAccount(page, { type: 'Efectivo', name: 'Billetera', opening: '50000' });
  await open(page);
  await expect(total(page)).toHaveText(money('$ 1.050.000'));

  // 1. Ingreso
  await addMovement(page, {
    kind: 'income',
    amount: '3000000',
    category: 'Salario',
    account: 'Bancolombia',
  });
  await expect(total(page)).toHaveText(money('$ 4.050.000'));
  // 2. Gasto
  await addMovement(page, {
    kind: 'expense',
    amount: '50000',
    category: 'Alimentación',
    account: 'Billetera',
    description: 'Mercado',
  });
  await expect(total(page)).toHaveText(money('$ 4.000.000'));
  await expect(page.getByTestId('card-month')).toContainText(money('−$ 50.000'));
  await expect(page.getByTestId('recent').getByTestId('movement-row')).toHaveCount(2);

  // 3. Editar el gasto
  await page.getByTestId('recent').getByText('Mercado', { exact: true }).click();
  const detail = page.getByTestId('movement-detail');
  await detail.getByRole('button', { name: 'Editar' }).click();
  const form = page.getByTestId('movement-form');
  await expect(form.getByTestId('amount-input')).toHaveValue('50.000');
  await form.getByTestId('amount-input').fill('80000');
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(total(page)).toHaveText(money('$ 3.970.000'));

  // 4. Eliminar el ingreso (con confirmación)
  await page.getByTestId('recent').getByText('Salario', { exact: true }).click();
  await detail.getByTestId('delete-movement').click();
  await expect(detail.getByText('Toca otra vez para eliminar')).toBeVisible();
  await detail.getByTestId('delete-movement').click();
  await expect(detail).toBeHidden();
  await expect(total(page)).toHaveText(money('$ 970.000'));

  // 5. Transferir: el total no cambia
  await addMovement(page, {
    kind: 'transfer',
    amount: '100000',
    account: 'Bancolombia',
    to: 'Billetera',
  });
  await expect(total(page)).toHaveText(money('$ 970.000'));
  await expect(page.getByTestId('card-month')).toContainText(money('$ 0'));

  // Saldos por cuenta
  await page.getByTestId('tab-cuentas').click();
  await page.getByRole('link', { name: /Bancolombia/ }).click();
  await expect(page.getByTestId('account-balance')).toHaveText(money('$ 900.000'));
  await page.getByRole('link', { name: 'Volver a cuentas' }).click();
  await page.getByRole('link', { name: /Billetera/ }).click();
  await expect(page.getByTestId('account-balance')).toHaveText(money('$ 70.000'));

  // 14–15. Cerrar y abrir: todo persiste
  await page.reload();
  await expect(page.getByTestId('account-balance')).toHaveText(money('$ 70.000'));
  await open(page);
  await expect(total(page)).toHaveText(money('$ 970.000'));
});

test('validaciones claras y nada se guarda con datos inválidos', async ({ page }) => {
  await createAccount(page, { name: 'Nequi', type: 'Nequi', opening: '0' });
  await open(page);
  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-expense').click();
  const form = page.getByTestId('movement-form');
  await form.getByTestId('save-movement').click();
  await expect(form.getByText('Escribe el valor.')).toBeVisible();
  await form.getByTestId('amount-input').fill('abc');
  await expect(form.getByTestId('amount-input')).toHaveValue('');
  await form.getByTestId('amount-input').fill('12000');
  await form.getByTestId('save-movement').click();
  await expect(form.getByText('Elige una categoría.')).toBeVisible();
  await form.getByRole('tab', { name: 'Transferencia' }).click();
  await expect(
    form.getByText('Necesitas al menos dos cuentas activas para transferir.'),
  ).toBeVisible();
  await expect(form.getByTestId('save-movement')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('recent').getByTestId('movement-row')).toHaveCount(0);
});

test('búsqueda, períodos y filtros del historial', async ({ page }) => {
  await createAccount(page, { name: 'Bancolombia', opening: '500000' });
  await open(page);
  await addMovement(page, {
    kind: 'expense',
    amount: '45000',
    category: 'Alimentación',
    description: 'Mercado D1',
  });
  await addMovement(page, {
    kind: 'expense',
    amount: '12000',
    category: 'Transporte',
    description: 'Taxi',
  });
  await addMovement(page, { kind: 'income', amount: '200000', category: 'Comisiones' });
  await page.getByTestId('tab-movimientos').click();
  const rows = page.getByTestId('movement-list').getByTestId('movement-row');
  await expect(rows).toHaveCount(3);
  await expect(page.getByTestId('net')).toHaveText(money('+$ 143.000'));

  await page.getByTestId('search').fill('mercado');
  await expect(rows).toHaveCount(1);
  await page.getByTestId('search').fill('alimentacion');
  await expect(rows).toHaveCount(1);
  await page.getByTestId('search').fill('');

  await page.getByTestId('filters-toggle').click();
  await page.getByTestId('filters').getByLabel('Tipo').selectOption({ label: 'Gasto' });
  await expect(rows).toHaveCount(2);
  await page.getByTestId('filters').locator('#f-min').fill('20000');
  await expect(rows).toHaveCount(1);
  await page.getByRole('button', { name: 'Limpiar' }).click();
  await expect(rows).toHaveCount(3);

  await page.getByRole('radio', { name: 'Mes anterior' }).click();
  await expect(page.getByText('Sin resultados')).toBeVisible();
});

test('duplicar un movimiento crea uno nuevo con fecha de hoy', async ({ page }) => {
  await createAccount(page, { name: 'Bancolombia', opening: '100000' });
  await open(page);
  await addMovement(page, {
    kind: 'expense',
    amount: '9900',
    category: 'Suscripciones',
    description: 'Música',
  });
  await page.getByTestId('recent').getByText('Música').click();
  await page.getByTestId('movement-detail').getByRole('button', { name: 'Duplicar' }).click();
  await expect(page.getByTestId('movement-form').getByTestId('amount-input')).toHaveValue('9.900');
  await page.getByTestId('save-movement').click();
  await expect(page.getByTestId('recent').getByTestId('movement-row')).toHaveCount(2);
  await expect(total(page)).toHaveText(money('$ 80.200'));
});

test('ajustar el saldo deja un ajuste visible que no es gasto', async ({ page }) => {
  await createAccount(page, { name: 'Efectivo casa', type: 'Efectivo', opening: '60000' });
  await page.getByRole('link', { name: /Efectivo casa/ }).click();
  await page.getByTestId('adjust-balance').click();
  await page.getByTestId('real-balance').fill('52500');
  await expect(page.getByTestId('adjust-form')).toContainText(money('−$ 7.500'));
  await page.getByTestId('save-adjustment').click();
  await expect(page.getByTestId('account-balance')).toHaveText(money('$ 52.500'));
  await expect(page.getByText('Ajuste de saldo').first()).toBeVisible();
  await open(page);
  await expect(page.getByTestId('card-month')).not.toContainText('7.500');
});

test('categorías personalizadas se crean y se usan en el formulario', async ({ page }) => {
  await createAccount(page, { name: 'Bancolombia', opening: '0' });
  await open(page, '#/ajustes');
  await page.getByTestId('categories-link').click();
  await page.getByRole('button', { name: /Nueva categoría de gasto/ }).click();
  const form = page.getByTestId('category-form');
  await form.getByLabel('Nombre').fill('Mascotas');
  await form.getByRole('radio', { name: 'Variable' }).click();
  await form.getByTestId('save-category').click();
  await expect(page.getByTestId('category-list')).toContainText('Mascotas');
  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-expense').click();
  await expect(
    page.getByTestId('movement-form').getByRole('radio', { name: 'Mascotas' }),
  ).toBeVisible();
});

test('caso 17: exportar la copia de seguridad descarga todos los datos', async ({ page }) => {
  // Fuerza la descarga normal (sin hoja de compartir) para poder leer el archivo.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
  await createAccount(page, { name: 'Bancolombia', opening: '250000' });
  await open(page);
  await addMovement(page, { kind: 'income', amount: '1000', category: 'Rendimientos' });
  await expect(page.getByTestId('backup-reminder')).toBeVisible();

  await open(page, '#/ajustes');
  await expect(page.getByTestId('last-backup')).toHaveText('Nunca has hecho una copia.');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-backup').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^finanzas-respaldo-\d{4}-\d{2}-\d{2}\.json$/);
  const file = JSON.parse(readFileSync((await download.path())!, 'utf8'));
  expect(file).toMatchObject({
    format: 'finanzas-personales.respaldo',
    formatVersion: 1,
    schemaVersion: 1,
  });
  expect(file.counts).toMatchObject({ accounts: 1, transactions: 1, postings: 2, categories: 27 });
  expect(file.checksum).toMatch(/^sha256-[0-9a-f]{64}$/);
  await expect(page.getByTestId('last-backup')).toHaveText(/^\d{2}\/\d{2}\/\d{4}$/);

  await page.getByTestId('verify-integrity').click();
  await expect(page.getByText('Datos consistentes')).toBeVisible();

  await open(page);
  await expect(page.getByTestId('backup-reminder')).toBeHidden();
});

test('las cifras grandes caben en sus tarjetas en el teléfono', async ({ page }) => {
  await createAccount(page, { name: 'Bancolombia', opening: '0' });
  await open(page);
  await addMovement(page, { kind: 'income', amount: '987654321', category: 'Salario' });
  await addMovement(page, { kind: 'expense', amount: '123456789', category: 'Vivienda' });
  for (const hash of ['', '#/movimientos']) {
    await open(page, hash);
    const overflowing = await page.evaluate(
      () =>
        [...document.querySelectorAll('.card')].filter((card) => {
          const box = card.getBoundingClientRect();
          return [...card.querySelectorAll('.money')].some(
            (m) => m.getBoundingClientRect().right > box.right + 0.5,
          );
        }).length,
    );
    expect(overflowing, `tarjetas desbordadas en ${hash || '#/'}`).toBe(0);
  }
});

test('los valores aceptan dos cifras decimales, con coma o con punto', async ({ page }) => {
  await createAccount(page, { name: 'Bancolombia', opening: '0' });
  await open(page);

  // Con coma, tecla por tecla.
  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-income').click();
  const form = page.getByTestId('movement-form');
  const amount = form.getByTestId('amount-input');
  await amount.click();
  await page.keyboard.type('1000,52');
  await expect(amount).toHaveValue('1.000,52');
  await form.getByRole('radio', { name: 'Rendimientos', exact: true }).click();
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(total(page)).toHaveText(money('$ 1.000,52'));

  // Con punto (teclado de una región con punto decimal).
  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-income').click();
  await amount.click();
  await page.keyboard.type('2000.48');
  await expect(amount).toHaveValue('2.000,48');
  await form.getByRole('radio', { name: 'Rendimientos', exact: true }).click();
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  // 1.000,52 + 2.000,48 = 3.001,00 exacto
  await expect(total(page)).toHaveText(money('$ 3.001'));

  // El historial y la edición conservan los centavos.
  await expect(page.getByTestId('recent')).toContainText(money('+$ 2.000,48'));
  await page.getByTestId('recent').getByTestId('movement-row').last().click();
  await page.getByTestId('movement-detail').getByRole('button', { name: 'Editar' }).click();
  await expect(amount).toHaveValue('1.000,52');
  await amount.fill('1000,5');
  await form.getByTestId('save-movement').click();
  await expect(total(page)).toHaveText(money('$ 3.000,98'));
});
