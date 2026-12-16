/**
 * 1.0.1 · ajustes del inicio pedidos tras usar la versión oficial en el iPhone:
 * patrimonio neto visible y tarjetas que no se salen de la pantalla con nombres largos.
 * Los datos son sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';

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

async function createCard(page: Page, name: string, limit: string, debt: string) {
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
}

async function createDebt(page: Page, name: string, pending: string) {
  await open(page, '#/cuentas/deudas');
  await page
    .getByRole('button', { name: /Agregar deuda|Nueva deuda/ })
    .first()
    .click();
  const form = page.getByTestId('debt-form');
  await form.getByLabel('Nombre').fill(name);
  await form.getByLabel('Acreedor').fill('Banco de prueba');
  await form.getByTestId('debt-principal').fill(pending);
  await form.getByTestId('debt-pending-input').fill(pending);
  await form.getByTestId('save-debt').click();
  await expect(form).toBeHidden();
}

test('el inicio muestra el patrimonio neto: lo que tienes menos tarjetas y préstamos', async ({
  page,
}) => {
  await open(page);
  await expect(page.getByTestId('net-worth')).toHaveCount(0);

  await createAccount(page, 'Ahorros', '3000000');
  await createCard(page, 'Visa', '5000000', '1200000');
  await createDebt(page, 'Crédito moto', '500000');
  await open(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 3.000.000'));
  await expect(page.getByTestId('net-worth')).toHaveText(money('$ 1.300.000'));

  // Con más deudas que dinero, el patrimonio es negativo y se muestra así.
  await createDebt(page, 'Crédito estudio', '2000000,50');
  await open(page);
  await expect(page.getByTestId('net-worth')).toHaveText(/−\s?\$\s700\.000,50/);
});

for (const width of [402, 320]) {
  test(`con nombres largos y valores en millones nada se sale del inicio (${width} px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 874 });
    await createAccount(page, 'Cuenta de ahorros Bancolombia', '12345678,90');
    await createCard(page, 'Visa Davivienda Platinum Signature 9142', '9000000', '2290185');
    await createCard(page, 'Mastercard Nu Bank Gold Internacional', '6000000', '1425384,74');
    await createDebt(page, 'Cuota Crédito Moto Yamaha con un nombre largo', '9876543,21');
    await open(page);
    await expect(page.getByTestId('upcoming-list')).toBeVisible();
    await page.waitForTimeout(300);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Todas las tarjetas del inicio tienen el mismo ancho y caben en la pantalla.
    const rights = await page
      .locator('main section.card')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().right)));
    expect(rights.length).toBeGreaterThan(3);
    expect(Math.max(...rights)).toBeLessThanOrEqual(width);
    expect(new Set(rights).size).toBe(1);

    // Las demás pantallas, con los mismos nombres largos.
    const wide: string[] = [];
    for (const hash of [
      '#/movimientos',
      '#/cuentas',
      '#/cuentas/tarjetas',
      '#/cuentas/deudas',
      '#/planificar',
      '#/planificar/calendario',
      '#/reportes',
    ]) {
      await open(page, hash);
      await page.waitForTimeout(300);
      const w = await page.evaluate(() => document.documentElement.scrollWidth);
      if (w > width) wide.push(`${hash}: ${w}px`);
    }
    expect(wide).toEqual([]);
  });
}
