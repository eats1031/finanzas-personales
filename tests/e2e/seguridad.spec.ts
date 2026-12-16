/**
 * Fase 7 · seguridad y privacidad: política de seguridad de contenido sin violaciones, ningún
 * dato financiero en la URL ni en localStorage, y el script del tema permitido por su huella.
 */
import { expect, test } from '@playwright/test';

test('la política de seguridad está activa y nada la viola', async ({ page }) => {
  const violations: string[] = [];
  await page.exposeFunction('reportViolation', (v: string) => violations.push(v));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      (window as unknown as { reportViolation: (v: string) => void }).reportViolation(
        `${e.violatedDirective} ${e.blockedURI}`,
      );
    });
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await expect(page.getByTestId('total-balance')).toBeVisible();

  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).not.toContain("'unsafe-eval'");
  // El script del tema corrió (autorizado por su huella): el modo oscuro ya está aplicado.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  for (const hash of [
    '#/movimientos',
    '#/cuentas',
    '#/planificar/calendario',
    '#/reportes',
    '#/ajustes',
  ]) {
    await page.goto(`./${hash}`);
    await expect(page.locator('main[data-testid^="page-"]')).toBeVisible();
  }
  await page.getByTestId('open-restore').click();
  await expect(page.getByTestId('restore-file')).toBeAttached();
  expect(violations).toEqual([]);
});

test('ningún dato financiero queda en la URL ni en localStorage', async ({ page }) => {
  await page.goto('./#/cuentas');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  const form = page.getByTestId('account-form');
  await form.getByLabel('Nombre').fill('Cuenta Secreta');
  await form.getByTestId('opening-balance').fill('4321000');
  await form.getByTestId('save-account').click();
  await expect(form).toBeHidden();
  await page.getByRole('link', { name: /Cuenta Secreta/ }).click();
  await expect(page.getByTestId('account-balance')).toBeVisible();

  const url = page.url();
  expect(url).not.toMatch(/Secreta|4321|4\.321/);
  expect(url).toMatch(/#\/cuentas\/cuenta\/[0-9a-z-]+$/i);

  const storage = await page.evaluate(() => ({
    local: Object.fromEntries(Object.entries(localStorage)),
    session: Object.fromEntries(Object.entries(sessionStorage)),
  }));
  expect(Object.keys(storage.local).every((k) => k.startsWith('fp:'))).toBe(true);
  expect(JSON.stringify(storage)).not.toMatch(/Secreta|4321/);
});
