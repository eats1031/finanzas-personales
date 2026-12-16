/**
 * Fase 6 · copias de seguridad en el navegador: exportar, borrar y restaurar sin pérdidas
 * (casos 17, 18, 19 y 20), copia cifrada, archivo alterado y deshacer la restauración.
 */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const money = (text: string) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\$ ', '\\$\\s'));

test.beforeEach(async ({ page }) => {
  // Fuerza la descarga normal (sin hoja de compartir) para poder leer el archivo.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
});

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

async function add(page: Page, kind: 'income' | 'expense', amount: string, category: string) {
  await page.getByTestId('add-button').click();
  await page.getByTestId(`quick-${kind}`).click();
  const form = page.getByTestId('movement-form');
  await form.getByTestId('amount-input').fill(amount);
  await form.getByRole('radio', { name: category, exact: true }).click();
  await form.getByTestId('save-movement').click();
  await expect(form).toBeHidden();
}

/** Exporta desde Ajustes y devuelve la ruta del archivo descargado. */
async function exportFile(page: Page, password?: string): Promise<string> {
  await open(page, '#/ajustes');
  if (password) {
    await page.getByTestId('protect-backup').check();
    await page.getByTestId('backup-password').fill(password);
    await page.getByTestId('backup-password2').fill(password);
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-backup').click(),
  ]);
  return (await download.path())!;
}

async function eraseAll(page: Page) {
  await open(page, '#/ajustes');
  await page.getByTestId('open-reset').click();
  const sheet = page.getByTestId('reset-sheet');
  await expect(sheet.getByTestId('reset-apply')).toBeDisabled();
  await sheet.getByTestId('reset-confirm').fill('borrar');
  await sheet.getByTestId('reset-apply').click();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId('create-first-account')).toBeVisible();
}

async function phoneWithData(page: Page) {
  await createAccount(page, 'Bancolombia', '2000000');
  await open(page);
  await add(page, 'income', '3500000', 'Salario');
  await add(page, 'expense', '1200000', 'Vivienda');
  await add(page, 'expense', '45678,90', 'Alimentación');
  await open(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 4.254.321,10'));
}

test('casos 17–20: exportar, borrar todo y restaurar deja los mismos datos y saldos', async ({
  page,
}) => {
  await phoneWithData(page);
  const file = await exportFile(page); // caso 17
  await eraseAll(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 0'));

  // Teléfono "nuevo": restaurar desde el inicio.
  await page.getByTestId('first-run-restore').click();
  const sheet = page.getByTestId('restore-sheet');
  await sheet.getByTestId('restore-file').setInputFiles(file);
  await expect(sheet.getByTestId('restore-valid')).toBeVisible();
  const preview = sheet.getByTestId('restore-preview');
  await expect(preview).toContainText(/Movimientos\s*3/);
  await expect(preview).toContainText('4.254.321,10');
  await expect(sheet.getByTestId('restore-apply')).toBeDisabled();
  await sheet.getByTestId('restore-understood').check();
  await sheet.getByTestId('restore-apply').click(); // caso 18
  await expect(sheet.getByTestId('restore-done')).toContainText('Copia restaurada');
  await sheet.getByTestId('restore-finish').click();

  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 4.254.321,10')); // caso 19
  await page.reload();
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 4.254.321,10'));

  // Caso 20: restaurar la misma copia otra vez no duplica movimientos.
  await open(page, '#/ajustes');
  await page.getByTestId('open-restore').click();
  await sheet.getByTestId('restore-file').setInputFiles(file);
  await sheet.getByTestId('restore-understood').check();
  await sheet.getByTestId('restore-apply').click();
  await sheet.getByTestId('restore-finish').click();
  await open(page, '#/movimientos');
  await expect(page.getByTestId('movement-row')).toHaveCount(3);

  await open(page, '#/ajustes');
  await page.getByTestId('verify-integrity').click();
  await expect(page.getByText('Datos consistentes')).toBeVisible();
});

test('copia protegida con contraseña: no se abre con otra contraseña', async ({ page }) => {
  await phoneWithData(page);
  const path = await exportFile(page, 'mi-clave-larga');
  const text = readFileSync(path, 'utf8');
  expect(text).toContain('finanzas-personales.respaldo-cifrado');
  expect(text).not.toContain('Bancolombia');

  await eraseAll(page);
  await page.getByTestId('first-run-restore').click();
  const sheet = page.getByTestId('restore-sheet');
  await sheet.getByTestId('restore-file').setInputFiles(path);
  await sheet.getByTestId('restore-password').fill('otra-clave-123');
  await sheet.getByTestId('restore-unlock').click();
  await expect(sheet.getByTestId('restore-errors')).toContainText('contraseña no es correcta');
  await sheet.getByTestId('restore-password').fill('mi-clave-larga');
  await sheet.getByTestId('restore-unlock').click();
  await expect(sheet.getByTestId('restore-valid')).toBeVisible();
  await sheet.getByTestId('restore-understood').check();
  await sheet.getByTestId('restore-apply').click();
  await sheet.getByTestId('restore-finish').click();
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 4.254.321,10'));
});

test('contraseñas cortas o distintas no exportan', async ({ page }) => {
  await open(page, '#/ajustes');
  await page.getByTestId('protect-backup').check();
  await page.getByTestId('backup-password').fill('corta');
  await page.getByTestId('backup-password2').fill('corta');
  await page.getByTestId('export-backup').click();
  await expect(page.getByText('Usa al menos 8 caracteres.')).toBeVisible();
  await page.getByTestId('backup-password').fill('suficiente-1');
  await page.getByTestId('backup-password2').fill('suficiente-2');
  await page.getByTestId('export-backup').click();
  await expect(page.getByText('Las contraseñas no coinciden.')).toBeVisible();
});

test('un archivo alterado se rechaza y los datos no cambian', async ({ page }) => {
  await phoneWithData(page);
  const original = await exportFile(page);
  const backup = JSON.parse(readFileSync(original, 'utf8'));
  backup.data.accounts[0].openingBalance = 999_999_999_00;
  const dir = mkdtempSync(join(tmpdir(), 'respaldo-'));
  const edited = join(dir, 'editado.json');
  writeFileSync(edited, JSON.stringify(backup));
  const notBackup = join(dir, 'otro.json');
  writeFileSync(notBackup, '{"hola": 1}');

  await open(page, '#/ajustes');
  await page.getByTestId('open-restore').click();
  const sheet = page.getByTestId('restore-sheet');
  await sheet.getByTestId('restore-file').setInputFiles(notBackup);
  await expect(sheet.getByTestId('restore-errors')).toContainText('no es una copia');
  await sheet.getByTestId('restore-file').setInputFiles(edited);
  await expect(sheet.getByTestId('restore-errors')).toContainText('huella');
  await expect(sheet.getByTestId('restore-apply')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await open(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 4.254.321,10'));
});

test('deshacer una restauración devuelve los datos anteriores', async ({ page }) => {
  // Copia A: una cuenta con 100.000.
  await createAccount(page, 'Nequi', '100000');
  const fileA = await exportFile(page);
  // Datos actuales distintos.
  await eraseAll(page);
  await createAccount(page, 'Davivienda', '777000');
  await open(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 777.000'));

  await open(page, '#/ajustes');
  await page.getByTestId('open-restore').click();
  const sheet = page.getByTestId('restore-sheet');
  await sheet.getByTestId('restore-file').setInputFiles(fileA);
  await expect(sheet).toContainText('Hoy tienes 1 cuenta(s)');
  await sheet.getByTestId('restore-understood').check();
  await sheet.getByTestId('restore-apply').click();
  await sheet.getByTestId('restore-finish').click();
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 100.000'));

  await open(page, '#/ajustes');
  await expect(page.getByTestId('undo-banner')).toBeVisible();
  await page.getByTestId('undo-restore').click();
  await page.getByTestId('undo-restore').click();
  await expect(page.getByTestId('undo-banner')).toBeHidden();
  await open(page);
  await expect(page.getByTestId('total-balance')).toHaveText(money('$ 777.000'));
});
