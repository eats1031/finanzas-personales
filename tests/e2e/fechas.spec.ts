/**
 * Fase 7 · bordes de fecha con el reloj fijo: la app usa la hora de Bogotá (UTC−5), así que a
 * las 11:59 p. m. del 31 de diciembre ya es 1 de enero en UTC, y aun así el gasto debe quedar en
 * diciembre. También el cambio de mes y un programado mensual del 31.
 */
import { expect, test, type Page } from '@playwright/test';

const money = (text: string) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\$ ', '\\$\\s'));

async function open(page: Page, hash = '') {
  await page.goto(`./${hash}`);
  await expect(page.locator('main[data-testid^="page-"]')).toBeVisible();
  await expect(page.getByText('Abriendo tus datos…')).toBeHidden();
}

async function createAccount(page: Page) {
  await open(page, '#/cuentas');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  const form = page.getByTestId('account-form');
  await form.getByLabel('Nombre').fill('Bancolombia');
  await form.getByTestId('opening-balance').fill('1000000');
  await form.getByLabel('Fecha del saldo').fill('2026-11-01');
  await form.getByTestId('save-account').click();
  await expect(form).toBeHidden();
}

test('a las 11:59 p. m. del 31 de diciembre en Bogotá el gasto queda en diciembre', async ({
  page,
}) => {
  // 2027-01-01T04:59Z = 31/12/2026 23:59 en Bogotá.
  await page.clock.install({ time: new Date('2027-01-01T04:59:00Z') });
  await createAccount(page);
  await open(page);
  await expect(page.getByText('Diciembre de 2026', { exact: true })).toBeVisible();

  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-expense').click();
  const form = page.getByTestId('movement-form');
  await expect(form.locator('#mv-date')).toHaveValue('2026-12-31');
  await form.getByTestId('amount-input').fill('70000');
  await form.getByRole('radio', { name: 'Alimentación', exact: true }).click();
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('card-month')).toContainText('70.000');

  // Pasa la medianoche en Bogotá: 1 de enero de 2027, 00:01.
  await page.clock.setFixedTime(new Date('2027-01-01T05:01:00Z'));
  await page.reload();
  await expect(page.getByText('Enero de 2027', { exact: true })).toBeVisible();
  await expect(page.getByTestId('card-month')).not.toContainText('70.000');
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 930.000'));

  await open(page, '#/reportes');
  await expect(page.getByTestId('report-period')).toHaveText('Enero de 2027');
  await expect(page.getByTestId('report-expense')).toHaveText(money('$ 0'));
  await page.getByTestId('report-prev').click();
  await expect(page.getByTestId('report-period')).toHaveText('Diciembre de 2026');
  await expect(page.getByTestId('report-expense')).toHaveText(money('$ 70.000'));
});

test('un programado mensual del 31 cae el último día de febrero y vuelve al 31', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2027-01-20T15:00:00Z') });
  await createAccount(page);
  await open(page, '#/planificar/calendario');
  await page.getByTestId('new-recurrence').click();
  const form = page.getByTestId('recurrence-form');
  await form.getByTestId('recurrence-amount').fill('50000');
  await form.getByLabel('Categoría').selectOption({ label: 'Servicios' });
  await form.getByLabel(/Descripción/).fill('Plan celular');
  await form.getByLabel('Primera fecha').fill('2027-01-31');
  await form.getByTestId('save-recurrence').click();
  await expect(form).toBeHidden();

  // Febrero de 2027 tiene 28 días.
  await page.getByTestId('calendar-next').click();
  await expect(page.getByTestId('calendar-month')).toHaveText('febrero de 2027');
  await page.locator('[data-date="2027-02-28"]').click();
  await expect(page.getByTestId('calendar-day')).toContainText('Plan celular');
  await page.getByTestId('calendar-next').click();
  await page.locator('[data-date="2027-03-31"]').click();
  await expect(page.getByTestId('calendar-day')).toContainText('Plan celular');

  // Llega el 31 de enero: queda por confirmar y no cambia el saldo.
  await page.clock.setFixedTime(new Date('2027-01-31T15:00:00Z'));
  await open(page);
  await expect(page.getByTestId('pending-banner')).toBeVisible();
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 1.000.000'));
});
