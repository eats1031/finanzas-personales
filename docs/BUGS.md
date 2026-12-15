# Errores y su estado

| Id  | Fase | Descripción                                                                                                                  | Estado                                                                                            |
| --- | ---- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| B-1 | 1    | Dexie 4 abre una base de un esquema más nuevo sin error, así que una app vieja en caché podría escribir sobre datos nuevos.  | Corregido: `openDatabase` compara `meta.schemaVersion` y se niega a abrir. Prueba de integración. |
| B-2 | 1    | El subtítulo del inicio decía "Diciembre De 2026" (CSS `capitalize` afecta todas las palabras).                              | Corregido: solo la primera letra en mayúscula. Prueba E2E.                                        |
| B-4 | 1    | Se subió a la rama un commit con un error de tipos en `playwright.config.ts` (la verificación encadenada no detuvo el push). | Corregido en el commit siguiente; la verificación se ejecuta completa antes de cada push.         |
| B-3 | 1    | Se precargaban fuentes de alfabetos que la app no usa (griego, cirílico, vietnamita), +85 KB.                                | Corregido: solo subconjuntos latinos.                                                             |

## Avisos conocidos (no bloquean)

- `npm audit` reporta 4 vulnerabilidades moderadas en `minimatch`, usada por `workbox-build`
  **solo al compilar**. No llegan al navegador. La corrección automática instala una versión
  anterior incompatible de vite-plugin-pwa; se revisará en la Fase 7.
- WebKit no se puede descargar en el entorno de desarrollo del asistente: allí las E2E corren en
  Chrome. En GitHub Actions corren en Chromium y WebKit.
