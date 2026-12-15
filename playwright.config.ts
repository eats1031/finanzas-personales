import { defineConfig, devices, type Project } from '@playwright/test';

/**
 * Pruebas E2E sobre la compilación de producción (`vite preview`), con la ruta base real
 * de GitHub Pages. En CI corren en Chromium y WebKit (motor de Safari).
 *
 * Variables opcionales para entornos sin los navegadores de Playwright:
 *   PW_CHROMIUM_EXECUTABLE=/ruta/a/chrome  → usa ese Chrome
 *   PW_SKIP_WEBKIT=1                       → omite WebKit
 */
const PORT = 4173;
const chromiumPath = process.env.PW_CHROMIUM_EXECUTABLE;
const launchOptions = chromiumPath ? { executablePath: chromiumPath } : {};

// Perfil de iPhone más reciente que trae Playwright (pantalla, escala y agente de Safari).
// Es una emulación: no reemplaza la prueba en un iPhone físico.
const { viewport, deviceScaleFactor, isMobile, hasTouch, userAgent } = devices['iPhone 17 Pro'];
const phone = { viewport, deviceScaleFactor, isMobile, hasTouch, userAgent };

const projects: Project[] = [
  {
    name: 'chromium-movil',
    use: { ...phone, browserName: 'chromium' as const, launchOptions },
  },
  {
    name: 'chromium-escritorio',
    use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions },
    testMatch: /escritorio\.spec\.ts/,
  },
];

if (!process.env.PW_SKIP_WEBKIT) {
  projects.push({
    name: 'webkit-movil',
    use: { ...phone, browserName: 'webkit' as const, launchOptions: {} },
  });
}

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/finanzas-personales/`,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
  },
  projects: projects.map((p) => ({
    ...p,
    testIgnore: p.name === 'chromium-escritorio' ? undefined : /escritorio\.spec\.ts/,
  })),
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/finanzas-personales/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
