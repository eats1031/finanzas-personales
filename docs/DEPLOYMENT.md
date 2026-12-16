# Publicación

## Dónde

`https://eats1031.github.io/finanzas-personales/` (GitHub Pages, publicado con GitHub Actions).
Versión oficial desde la 1.0.0 (Fase 8).

## Configuración única en GitHub (la hace el dueño)

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. **Settings → Environments → github-pages → Deployment branches and tags:** basta con `main`.
   La regla `fase-*` de las fases anteriores ya no se usa y se puede quitar.

## Flujo

- `ci.yml` corre en cada push y Pull Request: control de datos, lint, tipos, pruebas
  unitarias y de integración, build y E2E (Chromium y WebKit).
- `deploy.yml` corre **solo** con un push a `main` (o a mano, y aun así solo desde `main`):
  pruebas, compilación con el canal oficial y publicación.
- Las ramas ya no se publican: GitHub Pages sirve un solo sitio y una rama sobrescribiría la
  app oficial. Además, la misma dirección comparte los datos del teléfono, así que una versión
  de prueba vería tus datos reales.

## Cómo publicar un cambio

1. Rama nueva desde `main` (por ejemplo, `mejora-xyz`).
2. Cambios con sus pruebas y documentación; `npm run verify` en local.
3. Pull Request: la CI debe pasar en Chromium y WebKit.
4. Probar la compilación localmente si hace falta: `npm run build && npm run preview`
   (con `APP_CHANNEL=preview` muestra la franja de vista previa).
5. Fusionar en `main`: se publica sola en unos minutos.
6. Subir la versión en `package.json` y `CHANGELOG.md` (versionado semántico: 1.0.1 arreglos,
   1.1.0 funciones nuevas, 2.0.0 cambios que rompen compatibilidad) y crear la etiqueta y la
   versión en GitHub (**Releases → Draft a new release**, etiqueta `v1.x.y` sobre `main`).

Si una versión publicada tiene un problema: revertir el Pull Request en GitHub (**Revert**) y
fusionar la reversión; se vuelve a publicar la versión anterior.

## Cambios en la base de datos

Un cambio de esquema exige `version(n + 1)` con su `upgrade`, su prueba, el paso
correspondiente en `src/backup/migrate.ts` (para restaurar copias viejas) y subir la versión
mayor o menor. Nunca se edita una versión publicada. Ver `DATABASE.md`.

## Actualizaciones en el iPhone

El Service Worker descarga la versión nueva en segundo plano y la app muestra
"Hay una nueva versión disponible". Al tocar **Actualizar**, recarga con la nueva versión.
Los datos no se tocan al actualizar.

## Instalación

- **iPhone (Safari):** Compartir → Agregar a pantalla de inicio. Usar siempre la app instalada.
- **Escritorio (Chrome o Edge):** ícono de instalar en la barra de direcciones, o menú → Instalar.

Uso, respaldo, restauración y cambio de teléfono: [GUIA_DE_USO.md](GUIA_DE_USO.md).

## Seguridad de la página publicada (Fase 7)

GitHub Pages no permite cabeceras HTTP propias, así que la política de seguridad de contenido
va como `<meta http-equiv="Content-Security-Policy">` en `index.html`. La agrega un plugin de
Vite al compilar, con la huella SHA-256 del único script en línea (el del tema). Si se cambia
ese script, la huella se recalcula sola en la siguiente compilación. `frame-ancestors` no se
puede poner en una `<meta>`; no es crítico porque la app no tiene acciones de un solo toque
que un sitio externo pueda aprovechar.
