/**
 * Fase 3 · tarjetas, deudas y presupuestos en el navegador. Casos obligatorios 6–10 y 20
 * (sin gastos duplicados). Los datos son sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';

/** "$ 1.000" → regex que admite el espacio no separable del formato colombiano. */
const money = (text: string) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\$ ', '\\$\\s'));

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
  await form.getByTestId('save-account').click();
  await expect(form).toBeHidden();
}

async function createCard(page: Page, name: string, limit: string, debt = '0') {
  await open(page, '#/cuentas/tarjetas');
  await page
    .getByRole('button', { name: /Agregar tarjeta|Nueva tarjeta/ })
    .first()
    .click();
  const form = page.getByTestId('card-form');
  await form.getByLabel('Nombre').fill(name);
  await form.getByTestId('credit-limit').fill(limit);
  await form.getByTestId('current-debt-input').fill(debt);
  await form.getByTestId('save-card').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('card-row').filter({ hasText: name })).toBeVisible();
}

const monthExpense = (page: Page) =>
  page.getByTestId('card-month').locator('div').filter({ hasText: 'Gastos' }).locator('dd');

test('casos 6, 7 y 20: compra diferida con tarjeta y pago sin gasto duplicado', async ({
  page,
}) => {
  await createAccount(page, 'Bancolombia', '2000000');
  await createCard(page, 'Visa Oro', '3000000');

  await page.getByTestId('card-row').filter({ hasText: 'Visa Oro' }).click();
  await expect(page.getByTestId('card-debt')).toHaveText(money('$ 0'));

  // Caso 6: compra a 3 cuotas.
  await page.getByTestId('card-purchase').click();
  const form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill('600000');
  await form.getByRole('radio', { name: 'Alimentación', exact: true }).click();
  await form.getByLabel('Cuotas').selectOption('3');
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();

  await expect(page.getByTestId('card-debt')).toHaveText(money('$ 600.000'));
  await expect(page.getByTestId('card-available')).toHaveText(money('$ 2.400.000'));
  await expect(page.getByTestId('card-utilization')).toHaveText('20 %');
  await expect(page.getByTestId('installment-plans')).toContainText('de 3');

  // Caso 7: pagar la tarjeta desde la cuenta. Muestra la deuda actual como ayuda.
  await page.getByTestId('card-pay').click();
  await expect(form.getByTestId('current-debt')).toContainText('600.000');
  await form.getByTestId('amount-input').fill('600000');
  await form.getByLabel('Desde').selectOption({ label: 'Bancolombia' });
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('card-debt')).toHaveText(money('$ 0'));

  // Caso 20: el gasto se cuenta una sola vez (en la compra), el pago no es gasto.
  await open(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 1.400.000'));
  await expect(monthExpense(page)).toContainText('600.000');
  await expect(monthExpense(page)).not.toContainText('1.200.000');

  // Persistencia tras recargar.
  await page.reload();
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 1.400.000'));
});

test('caso 8: abono a deuda separa capital e intereses', async ({ page }) => {
  await createAccount(page, 'Nequi', '1000000');
  await open(page, '#/cuentas/deudas');
  await page
    .getByRole('button', { name: /Agregar deuda|Nueva deuda/ })
    .first()
    .click();
  const debtForm = page.getByTestId('debt-form');
  await debtForm.getByLabel('Nombre').fill('Préstamo moto');
  await debtForm.getByLabel('Acreedor').fill('Banco de prueba');
  await debtForm.getByTestId('debt-principal').fill('5000000');
  await debtForm.getByTestId('debt-pending-input').fill('5000000');
  await debtForm.getByTestId('save-debt').click();
  await expect(debtForm).toBeHidden();

  await page.getByTestId('debt-row').filter({ hasText: 'Préstamo moto' }).click();
  await expect(page.getByTestId('debt-pending')).toHaveText(money('$ 5.000.000'));

  await page.getByTestId('debt-pay').click();
  const form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill('400000');
  await form.getByTestId('interest-input').fill('100000');
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();

  await expect(page.getByTestId('debt-pending')).toHaveText(money('$ 4.600.000'));
  await expect(page.getByTestId('debt-progress')).toContainText('8 %');

  await open(page);
  // Salen 500.000 de la cuenta; solo los intereses (100.000) son gasto.
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 500.000'));
  await expect(monthExpense(page)).toContainText('100.000');
  await expect(monthExpense(page)).not.toContainText('500.000');
});

test('casos 9 y 10: presupuesto con alerta al superarse, contando compras con tarjeta', async ({
  page,
}) => {
  await createAccount(page, 'Bancolombia', '1000000');
  await createCard(page, 'Mastercard', '2000000');

  await open(page, '#/planificar');
  await page.getByRole('button', { name: 'Crear presupuesto' }).first().click();
  const bForm = page.getByTestId('budget-form');
  await bForm.getByTestId('budget-amount').fill('200000');
  await bForm.getByRole('checkbox', { name: 'Alimentación', exact: true }).click();
  await bForm.getByLabel('Nombre').fill('Comida');
  await bForm.getByTestId('save-budget').click();
  await expect(bForm).toBeHidden();
  await expect(page.getByTestId('budget-status')).toHaveText('Dentro del presupuesto');

  // 150.000 en efectivo de la cuenta: 75 %.
  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-expense').click();
  let form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill('150000');
  await form.getByRole('radio', { name: 'Alimentación', exact: true }).click();
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('budget-status')).toHaveText('Al 75 %');

  // 80.000 con tarjeta: el presupuesto la cuenta y queda superado.
  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-card_purchase').click();
  form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill('80000');
  await form.getByRole('radio', { name: 'Alimentación', exact: true }).click();
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId('budget-status')).toHaveText('Superado');
  await expect(page.getByTestId('budget-card')).toContainText('115 %');

  await open(page);
  const alert = page.getByTestId('budget-alert');
  await expect(alert).toContainText('Comida');
  await expect(alert).toContainText('Superado');
  await expect(page.getByTestId('dashboard-budgets')).toContainText('Comida');
});

test('la tarjeta con deuda aparece en próximos pagos del inicio', async ({ page }) => {
  await createCard(page, 'Visa Clásica', '1000000', '250000');
  await open(page);
  const upcoming = page.getByTestId('upcoming');
  await expect(upcoming).toContainText('Visa Clásica');
  await expect(page.getByTestId('card-debts')).toContainText('25 % del cupo');
});
