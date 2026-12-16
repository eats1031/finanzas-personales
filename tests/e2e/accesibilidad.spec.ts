import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = [
  '',
  '#/movimientos',
  '#/cuentas',
  '#/planificar',
  '#/planificar/metas',
  '#/planificar/calendario',
  '#/planificar/suscripciones',
  '#/reportes',
  '#/ajustes',
];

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

test('metas, programados y suscripciones (formularios y detalle) sin fallos graves', async ({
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
  await page.getByTestId('account-form').getByLabel('Nombre').fill('Bancolombia');
  await page.getByTestId('opening-balance').fill('1000000');
  await page
    .getByTestId('account-form')
    .getByLabel('Fecha del saldo')
    .fill(new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10));
  await page.getByTestId('save-account').click();
  await expect(page.getByTestId('account-form')).toBeHidden();

  await page.goto('./#/planificar/metas');
  await page.getByRole('button', { name: 'Crear meta' }).click();
  const goal = page.getByTestId('goal-form');
  await expect(goal).toBeVisible();
  expect(await check()).toEqual([]);
  await goal.getByLabel('Nombre').fill('Moto');
  await goal.getByTestId('goal-target').fill('2000000');
  await goal.getByTestId('save-goal').click();
  await expect(goal).toBeHidden();
  await page.getByTestId('goal-row').click();
  await page.getByTestId('goal-deposit').click();
  await expect(page.getByTestId('contribution-form')).toBeVisible();
  expect(await check()).toEqual([]);
  await page.getByTestId('contribution-amount').fill('100000');
  await page.getByTestId('save-contribution').click();
  await expect(page.getByTestId('contribution-form')).toBeHidden();
  expect(await check()).toEqual([]);

  await page.goto('./#/planificar/calendario');
  await page.getByTestId('new-recurrence').click();
  const rec = page.getByTestId('recurrence-form');
  await expect(rec.getByTestId('recurrence-amount')).toBeVisible();
  expect(await check()).toEqual([]);
  await rec.getByTestId('recurrence-amount').fill('50000');
  await rec.getByLabel('Categoría').selectOption({ label: 'Servicios' });
  await rec
    .getByLabel('Primera fecha')
    .fill(new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10));
  await rec.getByTestId('save-recurrence').click();
  await expect(rec).toBeHidden();
  await expect(page.getByTestId('pending-row')).toBeVisible();
  expect(await check()).toEqual([]);
  await page.getByTestId('pending-row').getByRole('button', { name: 'Revisar' }).click();
  await expect(page.getByTestId('occurrence-form')).toBeVisible();
  expect(await check()).toEqual([]);
  await page.keyboard.press('Escape');

  await page.goto('./#/planificar/suscripciones');
  await page.getByTestId('new-subscription').first().click();
  await expect(page.getByTestId('subscription-form').getByLabel('Nombre')).toBeVisible();
  expect(await check()).toEqual([]);

  await page.goto('./');
  await expect(page.getByTestId('pending-banner')).toBeVisible();
  expect(await check()).toEqual([]);
});

for (const theme of ['light', 'dark'] as const) {
  test(`reportes con datos sin fallos graves (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.goto('./#/cuentas');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.getByTestId('account-form').getByLabel('Nombre').fill('Bancolombia');
    await page.getByTestId('opening-balance').fill('1000000');
    await page.getByTestId('save-account').click();
    await expect(page.getByTestId('account-form')).toBeHidden();
    for (const [kind, amount, category] of [
      ['income', '3000000', 'Salario'],
      ['expense', '900000', 'Vivienda'],
      ['expense', '250000', 'Alimentación'],
      ['expense', '80000', 'Otros gastos'],
    ] as const) {
      await page.getByTestId('add-button').click();
      await page.getByTestId(`quick-${kind}`).click();
      const form = page.getByTestId('movement-form');
      await form.getByTestId('amount-input').fill(amount);
      await form.getByRole('radio', { name: category, exact: true }).click();
      await form.getByTestId('save-movement').click();
      await expect(form).toBeHidden();
    }
    await page.goto('./#/reportes');
    await expect(page.getByTestId('category-line').first()).toBeVisible();
    await page.getByTestId('evolution-chart').getByText('Ver datos').click();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    const serious = results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
    expect(serious).toEqual([]);
  });
}

test('copias de seguridad: exportar protegida, restaurar y borrar sin fallos graves', async ({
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
  await page.goto('./#/ajustes');
  await page.getByTestId('protect-backup').check();
  await expect(page.getByTestId('backup-password')).toBeVisible();
  expect(await check()).toEqual([]);
  await page.getByTestId('open-restore').click();
  await expect(page.getByTestId('restore-file')).toBeAttached();
  expect(await check()).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByTestId('open-reset').click();
  await expect(page.getByTestId('reset-confirm')).toBeVisible();
  expect(await check()).toEqual([]);
});

test('se puede registrar un gasto solo con el teclado y el foco se ve', async ({ page }) => {
  await page.goto('./#/cuentas');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByTestId('account-form').getByLabel('Nombre').fill('Banco');
  await page.getByTestId('opening-balance').fill('100000');
  await page.getByTestId('save-account').click();
  await expect(page.getByTestId('account-form')).toBeHidden();
  await page.goto('./');
  await expect(page.getByTestId('total-balance')).toBeVisible();

  // Llegar al botón + con Tab y abrirlo con Enter.
  const add = page.getByTestId('add-button');
  for (let i = 0; i < 40 && !(await add.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(add).toBeFocused();
  const outline = await add.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe('none');
  await page.keyboard.press('Enter');
  const quick = page.getByTestId('quick-expense');
  await expect(quick).toBeVisible();
  await quick.focus();
  await page.keyboard.press('Enter');
  const form = page.getByTestId('movement-form');
  await expect(form.getByTestId('amount-input')).toBeFocused();
  await page.keyboard.type('25000');
  // Categoría con el teclado.
  await form.getByRole('radio', { name: 'Alimentación', exact: true }).focus();
  await page.keyboard.press('Space');
  await form.getByTestId('save-movement').focus();
  await page.keyboard.press('Enter');
  await expect(form).toBeHidden();
  await expect(page.getByTestId('total-balance')).toContainText('75.000');

  // Escape cierra una hoja y el foco vuelve a la app.
  await add.focus();
  await page.keyboard.press('Enter');
  await expect(quick).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(quick).toBeHidden();
});

test('en una pantalla de 320 px (o con zoom) nada se sale de lado', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/cuentas');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByTestId('account-form').getByLabel('Nombre').fill('Cuenta con un nombre largo');
  await page.getByTestId('opening-balance').fill('987654321,99');
  await page.getByTestId('save-account').click();
  await expect(page.getByTestId('account-form')).toBeHidden();
  const wide: string[] = [];
  for (const hash of [
    '',
    '#/movimientos',
    '#/cuentas',
    '#/planificar',
    '#/planificar/metas',
    '#/planificar/calendario',
    '#/planificar/suscripciones',
    '#/reportes',
    '#/ajustes',
  ]) {
    await page.goto(`./${hash}`);
    await expect(page.locator('main[data-testid^="page-"]')).toBeVisible();
    await page.waitForTimeout(300);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    if (width > 321) wide.push(`${hash || '#/'}: ${width}px`);
  }
  expect(wide).toEqual([]);
});
