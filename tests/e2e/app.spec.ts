import { expect, test, type Page } from '@playwright/test';

async function openApp(page: Page, hash = '') {
  await page.goto(`./${hash}`);
  await expect(
    page.getByTestId('page-inicio').or(page.locator('main[data-testid^="page-"]')),
  ).toBeVisible();
}

test.describe('arranque', () => {
  test('carga en la ruta de GitHub Pages con el dashboard en cero', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openApp(page);
    await expect(page).toHaveTitle('Finanzas Personales');
    await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible();
    await expect(page.getByTestId('total-balance')).toHaveText(/\$\s0/);
    await expect(page.getByTestId('available')).toHaveText(/\$\s0/);
    // Versión oficial (Fase 8): sin franja de vista previa.
    await expect(page.getByTestId('preview-banner')).toHaveCount(0);
    await expect(page.getByText(/^[A-Z][a-z]+ de \d{4}$/)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test('crea la base de datos local con sus 14 almacenes y categorías iniciales', async ({
    page,
  }) => {
    await openApp(page);
    await expect(page.getByTestId('total-balance')).toBeVisible();
    const info = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('finanzas-personales');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const stores = [...db.objectStoreNames];
      const count = await new Promise<number>((resolve) => {
        const req = db.transaction('categories').objectStore('categories').count();
        req.onsuccess = () => resolve(req.result);
      });
      db.close();
      return { stores: stores.length, categories: count };
    });
    expect(info).toEqual({ stores: 14, categories: 27 });
  });

  test('los datos persisten al cerrar y volver a abrir', async ({ page, context }) => {
    await openApp(page);
    await expect(page.getByTestId('total-balance')).toBeVisible();
    const readInstall = (p: Page) =>
      p.evaluate(
        () =>
          new Promise<unknown>((resolve) => {
            const req = indexedDB.open('finanzas-personales');
            req.onsuccess = () => {
              const g = req.result.transaction('meta').objectStore('meta').get('installId');
              g.onsuccess = () => {
                resolve(g.result?.value);
                req.result.close();
              };
            };
          }),
      );
    const first = await readInstall(page);
    expect(typeof first).toBe('string');
    await page.close();
    const again = await context.newPage();
    await openApp(again);
    await expect(again.getByTestId('total-balance')).toBeVisible();
    expect(await readInstall(again)).toBe(first);
  });
});

test.describe('navegación', () => {
  test('las cuatro pestañas llevan a su pantalla y el botón atrás funciona', async ({ page }) => {
    await openApp(page);
    const tabs = [
      ['movimientos', 'Movimientos'],
      ['cuentas', 'Cuentas'],
      ['planificar', 'Planificar'],
      ['inicio', 'Inicio'],
    ] as const;
    for (const [id, title] of tabs) {
      await page.getByTestId(`tab-${id}`).click();
      await expect(page.getByTestId(`page-${id}`)).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(page.getByTestId(`tab-${id}`)).toHaveAttribute('aria-current', 'page');
    }
    await page.goBack();
    await expect(page.getByTestId('page-planificar')).toBeVisible();
  });

  test('las subsecciones de Cuentas y Planificar se pueden abrir directamente', async ({
    page,
  }) => {
    await openApp(page, '#/cuentas/tarjetas');
    await expect(page.getByRole('tab', { name: 'Tarjetas' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByText('Sin tarjetas de crédito')).toBeVisible();
    await page.getByRole('tab', { name: 'Deudas' }).click();
    await expect(page.getByText('Sin deudas ni préstamos')).toBeVisible();

    await openApp(page, '#/planificar/suscripciones');
    await expect(page.getByText('Sin suscripciones')).toBeVisible();
  });

  test('Reportes y Configuración se abren desde la cabecera del inicio', async ({ page }) => {
    await openApp(page);
    await page.getByRole('link', { name: 'Reportes', exact: true }).click();
    await expect(page.getByTestId('page-reportes')).toBeVisible();
    await page.goBack();
    await page.getByRole('link', { name: 'Configuración' }).click();
    await expect(page.getByTestId('page-ajustes')).toBeVisible();
    await expect(page.getByTestId('app-version')).toHaveText(/^\d+\.\d+\.\d+$/);
  });

  test('una ruta desconocida muestra "no encontrada" sin romper la app', async ({ page }) => {
    await openApp(page, '#/no-existe');
    await expect(page.getByTestId('page-no-encontrada')).toBeVisible();
    await page.getByRole('link', { name: 'Volver al inicio' }).click();
    await expect(page.getByTestId('page-inicio')).toBeVisible();
  });

  test('el botón central abre la hoja de registro y se cierra con Escape', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('add-button').click();
    const sheet = page.getByTestId('quick-add');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('Compra con tarjeta')).toBeVisible();
    await expect(sheet.getByTestId('quick-card_purchase')).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await page.getByTestId('add-button').click();
    await sheet.getByTestId('quick-expense').click();
    const form = page.getByTestId('movement-form');
    await expect(form).toBeVisible();
    // Sin cuentas, el formulario pide crear una primero.
    await expect(form.getByText('Primero crea una cuenta')).toBeVisible();
    await form.getByRole('button', { name: 'Cerrar' }).click();
    await expect(form).toBeHidden();
  });
});

test.describe('preferencias', () => {
  test('el botón de privacidad oculta los valores y se recuerda al recargar', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('privacy-toggle').click();
    await expect(page.getByTestId('total-balance')).toHaveText(/••••/);
    await expect(page.getByTestId('privacy-toggle')).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.getByTestId('total-balance')).toHaveText(/••••/);
    await page.getByTestId('privacy-toggle').click();
    await expect(page.getByTestId('total-balance')).toHaveText(/\$\s0/);
  });

  test('el modo oscuro se aplica y se recuerda al recargar', async ({ page }) => {
    await openApp(page, '#/ajustes');
    await page.getByRole('tab', { name: 'Oscuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('tab', { name: 'Claro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('el modo automático sigue al sistema', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('el aviso de instalación se puede cerrar y no vuelve a salir', async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('install-hint')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar aviso' }).click();
    await expect(page.getByTestId('install-hint')).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('total-balance')).toBeVisible();
    await expect(page.getByTestId('install-hint')).toBeHidden();
  });
});
