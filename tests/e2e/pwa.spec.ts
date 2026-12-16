import { expect, test } from '@playwright/test';

test('el manifest permite instalar la app como PWA independiente', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(new URL(href!, page.url()).toString());
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({
    name: 'Finanzas Personales',
    short_name: 'Finanzas',
    display: 'standalone',
    start_url: '/finanzas-personales/',
    scope: '/finanzas-personales/',
    lang: 'es-CO',
  });
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);

  for (const icon of manifest.icons as { src: string }[]) {
    const r = await request.get(new URL(icon.src, res.url()).toString());
    expect(r.ok(), icon.src).toBe(true);
  }
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect((await request.get(new URL(touch!, page.url()).toString())).ok()).toBe(true);
});

test('funciona sin conexión después de la primera visita', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    'El modo sin conexión de Playwright no intercepta el Service Worker en WebKit.',
  );
  await page.goto('./');
  await expect(page.getByTestId('total-balance')).toBeVisible();
  // Espera a que el Service Worker termine de precargar y controle la página.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 })
    .toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('total-balance')).toBeVisible();
  await expect(page.getByText('Sin conexión: la app sigue funcionando')).toBeVisible();
  await page.getByTestId('tab-cuentas').click();
  await expect(page.getByTestId('page-cuentas')).toBeVisible();
  // Partes que se cargan aparte (Fase 6): también deben abrir sin conexión.
  await page.goto('./#/reportes');
  await expect(page.getByTestId('page-reportes')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Reportes' })).toBeVisible();
  await page.goto('./#/ajustes');
  await page.getByTestId('open-restore').click();
  await expect(page.getByTestId('restore-file')).toBeAttached();
  await context.setOffline(false);
});

test('la app no hace peticiones a dominios de terceros', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (url.hostname !== 'localhost') external.push(url.hostname);
  });
  await page.goto('./');
  await expect(page.getByTestId('total-balance')).toBeVisible();
  await page.getByTestId('tab-movimientos').click();
  await page.goto('./#/ajustes');
  await expect(page.getByTestId('app-version')).toBeVisible();
  expect(external).toEqual([]);
});
