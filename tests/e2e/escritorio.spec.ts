import { expect, test } from '@playwright/test';

test('en escritorio hay barra lateral y no barra inferior', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('total-balance')).toBeVisible();
  const sidebar = page.locator('nav.sidebar');
  await expect(sidebar).toBeVisible();
  await expect(page.locator('nav.tabbar')).toBeHidden();
  await sidebar.getByRole('link', { name: 'Reportes' }).click();
  await expect(page.getByTestId('page-reportes')).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Reportes' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await sidebar.getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByTestId('quick-add')).toBeVisible();
});

test('el contenido no se desborda horizontalmente', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('total-balance')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
