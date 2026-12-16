/**
 * Fase 5 · reportes en el navegador. Criterio de cierre: las cifras cuadran con los movimientos.
 * Se registran movimientos por la interfaz y se comparan los reportes con el historial y el inicio.
 */
import { expect, test, type Page } from '@playwright/test';

const money = (text: string) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\$ ', '\\$\\s'));

/** Hoy en Bogotá (YYYY-MM-DD), para fechar movimientos dentro del mes actual. */
const bogotaToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
const monthStart = () => `${bogotaToday().slice(0, 8)}01`;
const prevMonth = () => {
  const [y, m] = bogotaToday().split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 2, 10));
  return d.toISOString().slice(0, 10);
};
const longAgo = () => {
  const [y, m] = bogotaToday().split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 4, 1)).toISOString().slice(0, 10);
};

async function open(page: Page, hash = '') {
  await page.goto(`./${hash}`);
  await expect(page.locator('main[data-testid^="page-"]')).toBeVisible();
  await expect(page.getByText('Abriendo tus datos…')).toBeHidden();
}

async function createAccount(page: Page, name: string, opening: string) {
  await open(page, '#/cuentas');
  await page
    .getByRole('button', { name: /Crear cuenta|Nueva cuenta/ })
    .first()
    .click();
  const form = page.getByTestId('account-form');
  await form.getByLabel('Nombre').fill(name);
  await form.getByTestId('opening-balance').fill(opening);
  await form.getByLabel('Fecha del saldo').fill(longAgo());
  await form.getByTestId('save-account').click();
  await expect(form).toBeHidden();
}

async function add(
  page: Page,
  kind: 'income' | 'expense',
  amount: string,
  category: string,
  date: string,
) {
  await page.getByTestId('add-button').click();
  await page.getByTestId(`quick-${kind}`).click();
  const form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill(amount);
  await form.getByRole('radio', { name: category, exact: true }).click();
  await form.locator('#mv-date').fill(date);
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
}

test('las cifras del reporte cuadran con el historial y el inicio', async ({ page }) => {
  await createAccount(page, 'Bancolombia', '1000000');
  await open(page);
  await add(page, 'income', '4000000', 'Salario', prevMonth());
  await add(page, 'expense', '1000000', 'Vivienda', prevMonth());
  await add(page, 'income', '4500000', 'Salario', monthStart());
  await add(page, 'expense', '1200000', 'Vivienda', monthStart());
  await add(page, 'expense', '300000', 'Alimentación', bogotaToday());
  await add(page, 'expense', '100000,50', 'Transporte', bogotaToday());

  // Inicio: ingresos y gastos del mes.
  await open(page);
  const month = page.getByTestId('card-month');
  await expect(month).toContainText('4.500.000');
  await expect(month).toContainText('1.600.000,50');

  await open(page, '#/reportes');
  await expect(page.getByTestId('report-income')).toHaveText(money('$ 4.500.000'));
  await expect(page.getByTestId('report-expense')).toHaveText(money('$ 1.600.000,50'));
  await expect(page.getByTestId('report-net')).toContainText('2.899.999,50');
  await expect(page.getByTestId('report-rate')).toHaveText('64 %');
  await expect(page.getByTestId('report-summary')).toContainText('13 % más que');

  const lines = page.getByTestId('category-line');
  await expect(lines).toHaveCount(3);
  await expect(lines.first()).toContainText('Vivienda');
  await expect(lines.first()).toContainText('75,0 %');
  await expect(lines.first()).toContainText('antes $');

  // Tocar una categoría abre el historial filtrado con la misma suma.
  await lines.filter({ hasText: 'Alimentación' }).click();
  await expect(page).toHaveURL(/#\/movimientos/);
  await expect(page.getByTestId('movement-row')).toHaveCount(1);
  await expect(page.getByTestId('movement-row')).toContainText('300.000');

  // Mes anterior.
  await open(page, '#/reportes');
  await page.getByTestId('report-prev').click();
  await expect(page.getByTestId('report-income')).toHaveText(money('$ 4.000.000'));
  await expect(page.getByTestId('report-expense')).toHaveText(money('$ 1.000.000'));
  await expect(page.getByTestId('report-next')).toBeEnabled();
  await page.getByTestId('report-next').click();
  await expect(page.getByTestId('report-next')).toBeDisabled();

  // Ingresos por categoría.
  await page.getByTestId('report-categories').getByRole('tab', { name: 'Ingresos' }).click();
  await expect(page.getByTestId('category-line')).toHaveCount(1);
  await expect(page.getByTestId('category-line')).toContainText('100,0 %');

  // La tabla de datos del gráfico tiene las cifras del mes.
  const chart = page.getByTestId('evolution-chart');
  await chart.getByText('Ver datos').click();
  const lastRow = chart.locator('tbody tr').last();
  await expect(lastRow).toContainText('4.500.000');
  await expect(lastRow).toContainText('1.600.000,50');
  await expect(chart.locator('tbody tr')).toHaveCount(6);

  // Patrimonio neto: saldo inicial + ingresos − gastos (1 + 4 − 1 + 4,5 − 1,6000005 M).
  const worth = page.getByTestId('networth-chart');
  await expect(worth).toContainText('6.899.999,50');
  // Solo desde el mes en que se abrió la cuenta (hace 3 meses) hasta hoy.
  await worth.getByText('Ver datos').click();
  await expect(worth.locator('tbody tr')).toHaveCount(4);
});

test('exporta el CSV del período con una fila por movimiento', async ({ page }) => {
  await createAccount(page, 'Nequi', '200000');
  await open(page);
  await add(page, 'expense', '45000', 'Alimentación', bogotaToday());
  await add(page, 'expense', '12000', 'Transporte', bogotaToday());
  await open(page, '#/reportes');
  const download = page.waitForEvent('download');
  await page.getByTestId('export-csv').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^movimientos-\d{4}-\d{2}-01-a-\d{4}-\d{2}-\d{2}\.csv$/);
  const path = await file.path();
  const { readFile } = await import('node:fs/promises');
  const text = await readFile(path, 'utf8');
  const rows = text
    .replace(/^\uFEFF/, '')
    .trim()
    .split('\r\n');
  expect(rows[0]).toBe(
    'Fecha;Tipo;Descripción;Categoría;Cuenta;Cuenta destino;Valor;Ingreso;Gasto;Notas',
  );
  expect(rows).toHaveLength(3);
  expect(text).toContain(';-45000;0;45000;');
});

test('sin movimientos, el reporte lo dice en lugar de mostrar ceros', async ({ page }) => {
  await open(page, '#/reportes');
  await expect(page.getByText('Sin movimientos todavía')).toBeVisible();
});
