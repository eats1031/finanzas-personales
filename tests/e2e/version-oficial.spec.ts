/**
 * Fase 8 · versión oficial: sin franja de vista previa, canal "Oficial" y versión 1.x, y el
 * aviso único para quien trae datos de prueba de la vista previa en el mismo teléfono.
 */
import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, hash = '') {
  await page.goto(`./${hash}`);
  await expect(page.locator('main[data-testid^="page-"]')).toBeVisible();
  await expect(page.getByText('Abriendo tus datos…')).toBeHidden();
}

/** Deja el teléfono como lo dejó la vista previa: con datos y sin haber visto el aviso. */
async function previewPhone(page: Page) {
  await open(page, '#/cuentas');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  const form = page.getByTestId('account-form');
  await form.getByLabel('Nombre').fill('Cuenta de prueba');
  await form.getByTestId('opening-balance').fill('123000');
  await form.getByTestId('save-account').click();
  await expect(form).toBeHidden();
  await page.evaluate(() => {
    const raw = localStorage.getItem('fp:prefs:v1');
    const prefs = raw ? JSON.parse(raw) : {};
    delete prefs.officialWelcomeDone;
    localStorage.setItem('fp:prefs:v1', JSON.stringify(prefs));
  });
}

test('la versión oficial no muestra la franja de vista previa', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('preview-banner')).toHaveCount(0);
  await expect(page.getByText(/Vista previa/)).toHaveCount(0);
  await open(page, '#/ajustes');
  await expect(page.getByTestId('app-version')).toHaveText(/^1\.\d+\.\d+$/);
  await expect(page.getByText('Oficial', { exact: true })).toBeVisible();
});

test('un teléfono nuevo no ve el aviso de datos de prueba', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('official-welcome')).toHaveCount(0);
  await page.getByTestId('create-first-account').click();
  const form = page.getByTestId('account-form');
  await form.getByLabel('Nombre').fill('Mi cuenta');
  await form.getByTestId('opening-balance').fill('1000');
  await form.getByTestId('save-account').click();
  await expect(form).toBeHidden();
  await page.reload();
  await expect(page.getByTestId('total-balance')).toBeVisible();
  await expect(page.getByTestId('official-welcome')).toHaveCount(0);
});

test('con datos de la vista previa, "Empezar de cero" los borra una sola vez', async ({ page }) => {
  await previewPhone(page);
  await open(page);
  const welcome = page.getByTestId('official-welcome');
  await expect(welcome).toBeVisible();
  await welcome.getByTestId('official-start-fresh').click();
  await page.getByTestId('reset-confirm').fill('BORRAR');
  await page.getByTestId('reset-apply').click();
  await expect(page.getByTestId('create-first-account')).toBeVisible();
  await expect(page.getByTestId('official-welcome')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('official-welcome')).toHaveCount(0);
});

test('"Conservar mis datos" guarda los datos y no vuelve a preguntar', async ({ page }) => {
  await previewPhone(page);
  await open(page);
  await page.getByTestId('official-keep').click();
  await expect(page.getByTestId('official-welcome')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('total-balance')).toContainText('123.000');
  await expect(page.getByTestId('official-welcome')).toHaveCount(0);
});
