/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// Ruta pública en GitHub Pages: https://eats1031.github.io/finanzas-personales/
const BASE = '/finanzas-personales/';

/**
 * Política de seguridad de contenido (Fase 7). GitHub Pages no permite cabeceras propias, así
 * que va como <meta> en la versión compilada: solo se ejecuta código de la propia app (el único
 * script en línea, el del tema, se autoriza por su huella), no se conecta a ningún otro dominio
 * ni se incrusta en otros sitios por <object>. Los estilos en línea son necesarios para Svelte.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'finanzas-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          (m) => `'sha256-${createHash('sha256').update(m[1]!).digest('base64')}'`,
        );
        const policy = [
          "default-src 'self'",
          `script-src 'self' ${hashes.join(' ')}`,
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self'",
          "connect-src 'self'",
          "worker-src 'self'",
          "manifest-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'none'",
        ].join('; ');
        return html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
        );
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: BASE,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Desde la Fase 8 la app es oficial. `APP_CHANNEL=preview` marca una compilación de prueba
    // (franja "Vista previa") para revisarla sin confundirla con la oficial.
    __APP_CHANNEL__: JSON.stringify(process.env.APP_CHANNEL === 'preview' ? 'preview' : 'official'),
  },
  resolve: {
    alias: {
      $app: fileURLToPath(new URL('./src/app', import.meta.url)),
      $ui: fileURLToPath(new URL('./src/ui', import.meta.url)),
      $features: fileURLToPath(new URL('./src/features', import.meta.url)),
      $domain: fileURLToPath(new URL('./src/domain', import.meta.url)),
      $data: fileURLToPath(new URL('./src/data', import.meta.url)),
      $stores: fileURLToPath(new URL('./src/stores', import.meta.url)),
      $shared: fileURLToPath(new URL('./src/shared', import.meta.url)),
      $backup: fileURLToPath(new URL('./src/backup', import.meta.url)),
    },
  },
  plugins: [
    svelte(),
    contentSecurityPolicy(),
    mode !== 'test' &&
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.svg'],
        manifest: {
          id: BASE,
          name: 'Finanzas Personales',
          short_name: 'Finanzas',
          description: 'Tus finanzas personales, offline y solo en tu dispositivo.',
          lang: 'es-CO',
          dir: 'ltr',
          start_url: BASE,
          scope: BASE,
          // "standalone" es obligatorio: con "minimal-ui" iOS puede tratarla como Safari y borrar datos.
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#F5F8FA',
          theme_color: '#F5F8FA',
          categories: ['finance', 'productivity'],
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            {
              src: 'icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
          navigateFallback: `${BASE}index.html`,
          cleanupOutdatedCaches: true,
        },
        devOptions: { enabled: false },
      }),
  ],
  build: {
    target: 'es2022',
    sourcemap: true,
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
  },
}));
