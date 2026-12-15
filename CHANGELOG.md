# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).
Versiones `0.x` = vista previa por fases; `1.0.0` = publicación oficial (Fase 8).

## [0.1.0] · Fase 1 · Fundamentos

### Añadido

- Proyecto Svelte 5 + TypeScript estricto + Vite, con ruta base de GitHub Pages.
- Sistema de diseño: paleta menta y celeste aprobada (modo claro y oscuro, contraste WCAG AA),
  tipografía, espaciados, radios, sombras y componentes base (botón, tarjeta, hoja inferior,
  aviso, control segmentado, valor monetario con modo privacidad, mensajes breves).
- Navegación: barra inferior de cuatro pestañas con botón central "Registrar" en el teléfono;
  barra lateral en escritorio. Rutas por hash.
- Dashboard inicial con valores calculados desde la base de datos (en cero mientras no haya
  cuentas), botón de privacidad y estados vacíos que indican en qué fase llega cada función.
- Base de datos IndexedDB (Dexie), esquema v1 con 14 almacenes, metadatos de instalación,
  27 categorías colombianas iniciales, escrituras atómicas con auditoría y solicitud de
  almacenamiento persistente.
- Protección: una versión vieja de la app no abre datos de un esquema más nuevo.
- Dominio: dinero en centavos enteros con formato colombiano, fechas en America/Bogota y
  cálculo del resumen financiero con las reglas de doble partida.
- PWA: manifest, íconos, Service Worker con funcionamiento sin conexión y aviso de nueva versión,
  aviso para instalar desde Safari.
- Configuración: tema, privacidad, estado del almacenamiento, región e información de la app.
- Pruebas: 68 unitarias y de integración (Vitest) y 29 E2E (Playwright).
- CI en GitHub Actions y despliegue de vista previa en GitHub Pages.
- Documentación inicial.

### Cambiado

- Acciones de GitHub actualizadas a sus versiones con Node 24, sin avisos de obsolescencia.
- Los avisos de vista previa y sin conexión ahora son tarjetas dentro del contenido: en el iPhone
  ya no quedan pegados a la barra de estado.
