# Errores y su estado

| Id   | Fase | Descripción                                                                                                                                                                                      | Estado                                                                                                                                                             |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B-1  | 1    | Dexie 4 abre una base de un esquema más nuevo sin error, así que una app vieja en caché podría escribir sobre datos nuevos.                                                                      | Corregido: `openDatabase` compara `meta.schemaVersion` y se niega a abrir. Prueba de integración.                                                                  |
| B-2  | 1    | El subtítulo del inicio decía "Diciembre De 2026" (CSS `capitalize` afecta todas las palabras).                                                                                                  | Corregido: solo la primera letra en mayúscula. Prueba E2E.                                                                                                         |
| B-10 | 2    | Zod completo hacía crecer el JavaScript de 211 KB a 370 KB.                                                                                                                                      | Corregido: se usa `zod/mini` (303 KB, 98 KB comprimido).                                                                                                           |
| B-9  | 2    | En el teléfono, los tres totales en fila (ingresos, gastos, ahorro) se salían de la tarjeta con cifras de millones.                                                                              | Corregido: una fila por cifra en pantallas angostas. Prueba E2E que mide el desbordamiento.                                                                        |
| B-8  | 2    | Los formularios se reiniciaban mientras se escribía (el saldo inicial volvía a 0): el efecto que los prepara leía y escribía su propio contador.                                                 | Corregido: el efecto solo depende de qué hoja se abrió (`untrack`). Cubierto por las E2E de formularios.                                                           |
| B-7  | 2    | Con un valor inválido (no entero o demasiado grande), el registro de auditoría fallaba antes de validar y el usuario veía un error genérico.                                                     | Corregido: el resumen de auditoría no falla y la validación muestra "El valor es demasiado grande". Prueba de integración.                                         |
| B-6  | 1    | En el iPhone (app instalada), la franja amarilla de vista previa quedaba pegada a la barra de estado y se veía difuminada junto a la Dynamic Island. Reportado por el dueño en su prueba física. | Corregido: los avisos de vista previa y sin conexión pasan a ser tarjetas dentro del contenido, separadas del borde superior. Pendiente de confirmar en el iPhone. |
| B-5  | 1    | Las ejecuciones en verde mostraban avisos "Node.js 20 is deprecated" por usar versiones viejas de las acciones de GitHub (Pages y artefactos).                                                   | Corregido: checkout v7, setup-node v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5, upload-artifact v7 (todas con Node 24).                      |
| B-4  | 1    | Se subió a la rama un commit con un error de tipos en `playwright.config.ts` (la verificación encadenada no detuvo el push).                                                                     | Corregido en el commit siguiente; la verificación se ejecuta completa antes de cada push.                                                                          |
| B-3  | 1    | Se precargaban fuentes de alfabetos que la app no usa (griego, cirílico, vietnamita), +85 KB.                                                                                                    | Corregido: solo subconjuntos latinos.                                                                                                                              |

## Avisos conocidos (no bloquean)

- El historial de Actions conserva 4 despliegues y 1 CI en rojo del 14/12/2026, previos a la
  configuración: los despliegues fallaron porque GitHub Pages aún no estaba activado
  ("Get Pages site failed"), y la CI por el error B-4. Todas las ejecuciones posteriores pasan.
- En WebKit, la prueba "funciona sin conexión" se omite a propósito (1 omitida de 56): el modo sin
  conexión de Playwright no pasa por el Service Worker en ese motor. En Chromium sí se prueba.

- `npm audit` reporta 4 vulnerabilidades moderadas en `minimatch`, usada por `workbox-build`
  **solo al compilar**. No llegan al navegador. La corrección automática instala una versión
  anterior incompatible de vite-plugin-pwa; se revisará en la Fase 7.
- WebKit no se puede descargar en el entorno de desarrollo del asistente: allí las E2E corren en
  Chrome. En GitHub Actions corren en Chromium y WebKit.
