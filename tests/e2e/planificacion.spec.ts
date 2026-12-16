/**
 * Fase 4 · ahorro y planificación en el navegador: metas y aportes (casos 11 y 12), movimientos
 * programados (caso 13), "Repetir" desde el formulario y suscripciones. Datos sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';

const money = (text: string) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\$ ', '\\$\\s'));

/** Fecha relativa en formato del campo de fecha (±1 día por zona horaria no afecta estas pruebas). */
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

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
  await form.getByLabel('Fecha del saldo').fill(day(-30));
  await form.getByTestId('save-account').click();
  await expect(form).toBeHidden();
}

test('casos 11 y 12: meta de ahorro con aporte y retiro; lo apartado no es disponible', async ({
  page,
}) => {
  await createAccount(page, 'Bancolombia', '2000000');
  await open(page, '#/planificar/metas');
  await page.getByRole('button', { name: 'Crear meta' }).click();
  const form = page.getByTestId('goal-form');
  await form.getByLabel('Nombre').fill('Viaje a Cartagena');
  await form.getByTestId('goal-target').fill('3000000');
  await form.getByTestId('save-goal').click();
  await expect(form).toBeHidden();

  await page.getByTestId('goal-row').filter({ hasText: 'Viaje a Cartagena' }).click();
  await expect(page.getByTestId('goal-saved')).toHaveText(money('$ 0'));

  await page.getByTestId('goal-deposit').click();
  const c = page.getByTestId('contribution-form');
  await c.getByTestId('contribution-amount').fill('500000');
  await c.getByTestId('save-contribution').click();
  await expect(c).toBeHidden();
  await expect(page.getByTestId('goal-saved')).toHaveText(money('$ 500.000'));
  await expect(page.getByTestId('goal-progress')).toContainText('16 %');
  await expect(page.getByTestId('goal-remaining')).toHaveText(money('$ 2.500.000'));

  await page.getByTestId('goal-withdraw').click();
  await c.getByTestId('contribution-amount').fill('100000');
  await c.getByTestId('save-contribution').click();
  await expect(c).toBeHidden();
  await expect(page.getByTestId('goal-saved')).toHaveText(money('$ 400.000'));
  await expect(page.getByTestId('contribution-row')).toHaveCount(2);

  await open(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 2.000.000'));
  await expect(page.getByTestId('available')).toHaveText(money('$ 1.600.000'));
  await expect(page.getByTestId('dashboard-goals')).toContainText('Viaje a Cartagena');
  await expect(page.getByTestId('dashboard-goals')).toContainText('13 %');
});

test('caso 13: un gasto programado no cambia saldos hasta confirmarlo, y se confirma una vez', async ({
  page,
}) => {
  await createAccount(page, 'Bancolombia', '2000000');
  await open(page, '#/planificar/calendario');
  await page.getByTestId('new-recurrence').click();
  const form = page.getByTestId('recurrence-form');
  await form.getByTestId('recurrence-amount').fill('1000000');
  await form.getByLabel('Categoría').selectOption({ label: 'Vivienda' });
  await form.getByLabel(/Descripción/).fill('Arriendo');
  await form.getByLabel('Primera fecha').fill(day(-3));
  await form.getByTestId('save-recurrence').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('recurrence-row').filter({ hasText: 'Arriendo' })).toBeVisible();

  await open(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 2.000.000'));
  await expect(page.getByTestId('pending-banner')).toContainText('1 movimiento');
  // Sin ingreso programado se miran 30 días: el arriendo vencido y el del próximo mes.
  await expect(page.getByTestId('spendable')).toHaveText(money('$ 0'));

  await page.getByRole('link', { name: 'Revisar' }).click();
  await page.getByTestId('pending-row').getByRole('button', { name: 'Revisar' }).click();
  const confirm = page.getByTestId('occurrence-form');
  await expect(confirm.getByTestId('occurrence-amount')).toHaveValue('1.000.000');
  await confirm.getByTestId('confirm-occurrence').click();
  await expect(confirm).toBeHidden();
  await expect(page.getByTestId('pending-row')).toHaveCount(0);

  await open(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 1.000.000'));
  await expect(page.getByTestId('pending-banner')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 1.000.000'));

  await open(page, '#/movimientos');
  await expect(page.getByTestId('movement-row').filter({ hasText: 'Arriendo' })).toHaveCount(1);
});

test('"Repetir" en el formulario: registra hoy y programa las siguientes', async ({ page }) => {
  await createAccount(page, 'Nequi', '100000');
  await open(page);
  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-income').click();
  const form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill('3000000');
  await form.getByRole('radio', { name: 'Salario', exact: true }).click();
  await form.getByTestId('repeat-select').selectOption('monthly');
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Ingreso registrado y programado.')).toBeVisible();
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 3.100.000'));

  await open(page, '#/planificar/calendario');
  const row = page.getByTestId('recurrence-row').filter({ hasText: 'Salario' });
  await expect(row).toContainText('Cada mes');
  await open(page);
  await expect(page.locator('.spend summary')).toContainText('próximo ingreso (Salario');
});

test('suscripciones: costo mensual y anual, y cancelar', async ({ page }) => {
  await createAccount(page, 'Bancolombia', '500000');
  await open(page, '#/planificar/suscripciones');
  await page.getByTestId('new-subscription').first().click();
  const form = page.getByTestId('subscription-form');
  await form.getByLabel('Nombre').fill('Netflix');
  await form.getByTestId('subscription-amount').fill('45000');
  await form.getByLabel('Próximo cobro').fill(day(5));
  await form.getByTestId('save-subscription').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('subscriptions-monthly')).toHaveText(money('$ 45.000'));
  await expect(page.getByTestId('subscriptions-annual')).toHaveText(money('$ 540.000'));

  await open(page);
  await expect(page.getByTestId('upcoming')).toContainText('Netflix');
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 500.000'));

  await open(page, '#/planificar/suscripciones');
  await page.getByTestId('subscription-row').filter({ hasText: 'Netflix' }).click();
  await page.getByTestId('cancel-subscription').click();
  await expect(page.getByTestId('subscription-row')).toContainText('Cancelada');
  await expect(page.getByTestId('subscriptions-monthly')).toHaveText(money('$ 0'));
});

test('el calendario muestra el mes, los días con eventos y el detalle del día', async ({
  page,
}) => {
  await createAccount(page, 'Bancolombia', '500000');
  await open(page, '#/planificar/calendario');
  const month = page.getByTestId('calendar-month');
  const first = await month.textContent();
  await page.getByTestId('calendar-next').click();
  await expect(month).not.toHaveText(first ?? '');
  await page.getByTestId('calendar-prev').click();
  await expect(month).toHaveText(first ?? '');
  await expect(page.getByTestId('calendar-day')).toBeVisible();
});

test('en el teléfono, las fechas en dos columnas y la pestaña activa caben en pantalla', async ({
  page,
}) => {
  await createAccount(page, 'Bancolombia', '500000');
  await open(page, '#/planificar/suscripciones');
  const bar = page.getByRole('tablist', { name: 'Herramienta de planificación' });
  const active = bar.getByRole('tab', { name: 'Suscripciones' });
  const inside = async () => {
    const [b, a] = await Promise.all([bar.boundingBox(), active.boundingBox()]);
    return !!b && !!a && a.x >= b.x - 1 && a.x + a.width <= b.x + b.width + 1;
  };
  await expect.poll(inside).toBe(true);

  await open(page, '#/planificar/calendario');
  await page.getByTestId('new-recurrence').click();
  const form = page.getByTestId('recurrence-form');
  const end = form.getByLabel(/Hasta/);
  await end.fill('2027-06-30');
  const [f, e] = await Promise.all([form.locator('form').boundingBox(), end.boundingBox()]);
  expect(e!.x + e!.width).toBeLessThanOrEqual(f!.x + f!.width + 1);
});
