import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['', '#/movimientos', '#/cuentas', '#/planificar', '#/reportes', '#/ajustes'];

for (const theme of ['light', 'dark'] as const) {
  for (const hash of PAGES) {
    test(`sin fallos de accesibilidad graves · ${theme} · ${hash || '#/'}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.goto(`./${hash}`);
      await expect(page.locator('main[data-testid^="page-"]')).toBeVisible();
      await expect(page.getByText('Abriendo tus datos…')).toBeHidden();
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      const serious = results.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
      expect(serious).toEqual([]);
    });
  }
}

test('formularios de cuenta y de movimiento sin fallos de accesibilidad graves', async ({
  page,
}) => {
  const check = async () => {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    return results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/cuentas');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByTestId('account-form')).toBeVisible();
  expect(await check()).toEqual([]);
  await page.getByTestId('account-form').getByLabel('Nombre').fill('Bancolombia');
  await page.getByTestId('save-account').click();
  await expect(page.getByTestId('account-form')).toBeHidden();

  await page.getByTestId('add-button').click();
  await page.getByTestId('quick-expense').click();
  await expect(page.getByTestId('amount-input')).toBeVisible();
  await page.getByTestId('save-movement').click();
  await expect(page.getByText('Escribe el valor.')).toBeVisible();
  expect(await check()).toEqual([]);
});

test('tarjetas, deudas y presupuestos (formularios y detalle) sin fallos graves', async ({
  page,
}) => {
  const check = async () => {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    return results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/cuentas/tarjetas');
  await page.getByRole('button', { name: 'Agregar tarjeta' }).click();
  const card = page.getByTestId('card-form');
  await expect(card).toBeVisible();
  expect(await check()).toEqual([]);
  await card.getByLabel('Nombre').fill('Visa');
  await card.getByTestId('credit-limit').fill('1000000');
  await card.getByTestId('current-debt-input').fill('300000');
  await card.getByTestId('save-card').click();
  await expect(card).toBeHidden();
  await page.getByTestId('card-row').click();
  await expect(page.getByTestId('card-debt')).toBeVisible();
  expect(await check()).toEqual([]);

  await page.goto('./#/cuentas/deudas');
  await page.getByRole('button', { name: 'Agregar deuda' }).click();
  const debt = page.getByTestId('debt-form');
  await expect(debt).toBeVisible();
  expect(await check()).toEqual([]);
  await debt.getByLabel('Nombre').fill('Préstamo');
  await debt.getByLabel('Acreedor').fill('Banco');
  await debt.getByTestId('debt-principal').fill('2000000');
  await debt.getByTestId('debt-pending-input').fill('1500000');
  await debt.getByTestId('save-debt').click();
  await expect(debt).toBeHidden();
  await page.getByTestId('debt-row').click();
  await expect(page.getByTestId('debt-pending')).toBeVisible();
  expect(await check()).toEqual([]);

  await page.goto('./#/planificar');
  await page.getByRole('button', { name: 'Crear presupuesto' }).click();
  const budget = page.getByTestId('budget-form');
  await expect(budget).toBeVisible();
  expect(await check()).toEqual([]);
  await budget.getByTestId('budget-amount').fill('100000');
  await budget.getByRole('checkbox', { name: 'Alimentación', exact: true }).click();
  await budget.getByLabel('Nombre').fill('Comida');
  await budget.getByTestId('save-budget').click();
  await expect(budget).toBeHidden();
  await expect(page.getByTestId('budget-card')).toBeVisible();
  expect(await check()).toEqual([]);

  await page.goto('./');
  await expect(page.getByTestId('upcoming')).toContainText('Visa');
  expect(await check()).toEqual([]);
});
