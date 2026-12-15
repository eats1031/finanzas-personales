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
