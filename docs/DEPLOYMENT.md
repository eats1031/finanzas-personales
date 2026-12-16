# Publicación

## Dónde

`https://eats1031.github.io/finanzas-personales/` (GitHub Pages, publicado con GitHub Actions).

## Configuración única en GitHub (la hace el dueño)

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. **Settings → Environments → github-pages → Deployment branches and tags:** añadir las reglas
   `main` y `fase-*`, para que se publique la vista previa de cada fase.

## Flujo

- `ci.yml` corre en cada push y Pull Request: control de datos, lint, tipos, pruebas, build y E2E
  (Chromium y WebKit).
- `deploy.yml` corre en cada push a `main` o a una rama `fase-*`: compila y publica.
  GitHub Pages sirve un solo sitio: queda publicada la **última** rama desplegada.
- Hasta la Fase 8 la app muestra el aviso "Vista previa".

## Actualizaciones en el iPhone

El Service Worker descarga la versión nueva en segundo plano y la app muestra
"Hay una nueva versión disponible". Al tocar **Actualizar**, recarga con la nueva versión.
Los datos no se tocan al actualizar.

## Instalación

- **iPhone (Safari):** Compartir → Agregar a pantalla de inicio. Usar siempre la app instalada.
- **Escritorio (Chrome o Edge):** ícono de instalar en la barra de direcciones, o menú → Instalar.

Las instrucciones completas de respaldo y restauración llegan con la Fase 6.

## Seguridad de la página publicada (Fase 7)

GitHub Pages no permite cabeceras HTTP propias, así que la política de seguridad de contenido
va como `<meta http-equiv="Content-Security-Policy">` en `index.html`. La agrega un plugin de
Vite al compilar, con la huella SHA-256 del único script en línea (el del tema). Si se cambia
ese script, la huella se recalcula sola en la siguiente compilación. `frame-ancestors` no se
puede poner en una `<meta>`; no es crítico porque la app no tiene acciones de un solo toque
que un sitio externo pueda aprovechar.
