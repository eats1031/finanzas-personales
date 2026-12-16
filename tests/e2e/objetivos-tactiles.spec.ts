/**
 * Fase 7 · objetivos táctiles: en el teléfono, todo lo que se toca mide al menos 44 × 44 px
 * de área táctil (recomendación de Apple; WCAG 2.2 pide 24 px). Se mide el área real con la
 * que responde el elemento (incluida su extensión invisible), no solo lo que se dibuja.
 * Excepciones: enlaces dentro de un párrafo y controles dentro de una etiqueta (la etiqueta
 * completa es el área táctil).
 */
import { expect, test } from '@playwright/test';

test('todo lo que se toca mide al menos 44 px', async ({ page }, info) => {
  test.skip(info.project.name.includes('escritorio'), 'Solo aplica al teléfono.');
  await page.goto('./#/cuentas');
  await expect(page.getByText('Abriendo tus datos…')).toBeHidden();
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  const f = page.getByTestId('account-form');
  await f.getByLabel('Nombre').fill('Banco');
  await f.getByTestId('opening-balance').fill('100000');
  await f.getByTestId('save-account').click();
  await expect(f).toBeHidden();

  const problems: string[] = [];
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
    const small = await page.evaluate(() => {
      const out: string[] = [];
      const els = document.querySelectorAll<HTMLElement>(
        'button, a[href], input, select, summary, [role=tab], [role=radio]',
      );
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (el.closest('dialog:not([open])')) continue;
        if (el.matches('input[type=file]')) continue;
        if (el.matches('a') && el.closest('p')) continue;
        if (el.matches('input, select') && el.closest('label')) continue;
        // Área táctil real: la caja más la extensión invisible (::after) si la hay.
        const after = getComputedStyle(el, '::after');
        let height = r.height;
        if (after.content !== 'none' && after.position === 'absolute') {
          height += -parseFloat(after.top || '0') - parseFloat(after.bottom || '0');
        }
        if (r.width < 44 || height < 44) {
          const name = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30);
          out.push(
            `${el.tagName.toLowerCase()} "${name}" ${Math.round(r.width)}×${Math.round(height)}`,
          );
        }
      }
      return out;
    });
    for (const s of small) problems.push(`${hash || '#/'}: ${s}`);
  }
  expect(problems).toEqual([]);
});
