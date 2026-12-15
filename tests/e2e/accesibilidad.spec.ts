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
