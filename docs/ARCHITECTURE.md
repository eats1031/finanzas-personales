# Arquitectura

## Resumen

PWA 100 % estática. GitHub Pages solo entrega archivos; todo el cálculo y el almacenamiento
ocurren en el dispositivo. No hay backend, cuentas de usuario ni servicios de terceros.

## Capas

Las dependencias van en un solo sentido, de la interfaz hacia los datos:

```text
Interfaz (Svelte)            src/app, src/features, src/ui
   ↓ lee estado / pide operaciones
Estado reactivo              src/stores      (liveQuery de Dexie, preferencias)
   ↓
Dominio financiero           src/domain      (TypeScript puro: sin DOM ni IndexedDB)
   ↓
Persistencia                 src/data        (Dexie, esquema, migraciones, escrituras atómicas)
   ↓
IndexedDB del dispositivo
```

Piezas de apoyo:

- **Service Worker** (vite-plugin-pwa / Workbox): precarga la app para usarla sin conexión.
  `registerType: 'prompt'`: una versión nueva nunca se activa sola; el usuario la acepta.
- **localStorage**: solo preferencias sencillas (tema, ocultar valores, aviso de instalación).
- **Copias de seguridad** (Fases 2 y 6): archivo JSON que el usuario guarda en Archivos o iCloud.

## Carpetas

| Carpeta             | Contenido                                                               |
| ------------------- | ----------------------------------------------------------------------- |
| `src/app`           | Arranque, `App.svelte`, rutas, navegación, Service Worker               |
| `src/ui`            | Tokens de diseño, estilos base y componentes reutilizables              |
| `src/features`      | Una carpeta por módulo (dashboard, movements, accounts, planning…)      |
| `src/domain`        | Dinero, fechas, tipos del modelo y cálculos del libro contable          |
| `src/data`          | Base de datos, categorías iniciales y servicio de apertura/escritura    |
| `src/stores`        | Estado reactivo de la app                                               |
| `src/shared`        | Utilidades de plataforma: ids, almacenamiento, detección de instalación |
| `tests/unit`        | Pruebas del dominio y utilidades                                        |
| `tests/integration` | Dominio + IndexedDB simulada (fake-indexeddb)                           |
| `tests/e2e`         | Navegador real sobre la compilación de producción                       |

`features/accounts` y `features/planning` son pantallas contenedoras (con selector segmentado)
de los módulos Cuentas/Tarjetas/Deudas y Presupuestos/Metas/Calendario/Suscripciones.

## Tecnologías

| Pieza         | Elección                                                                             |
| ------------- | ------------------------------------------------------------------------------------ |
| Lenguaje      | TypeScript estricto                                                                  |
| Interfaz      | Svelte 5 (runes)                                                                     |
| Compilación   | Vite                                                                                 |
| Base de datos | Dexie 4 sobre IndexedDB                                                              |
| PWA           | vite-plugin-pwa (Workbox)                                                            |
| Íconos        | Lucide                                                                               |
| Tipografía    | SF Pro (sistema) en Apple; Inter autoalojada (solo subconjuntos latinos) en el resto |
| Pruebas       | Vitest, fake-indexeddb, Playwright, axe-core                                         |

Dependencias que se añadirán cuando su fase las necesite (no antes): Zod (validación de
formularios y respaldos, Fase 2) y date-fns (recurrencias, Fase 4).

## Decisiones

- **Rutas por hash** (`#/cuentas/tarjetas`): GitHub Pages no reescribe URLs. Las rutas nunca
  contienen montos ni datos personales.
- **Dinero en centavos enteros**: sin errores de punto flotante. Formato construido a mano
  para que sea idéntico en todos los navegadores.
- **Doble partida**: cada operación es una transacción con asientos que suman cero. Ver
  `BUSINESS_RULES.md`.
- **Fechas como texto `AAAA-MM-DD`** en hora de Bogotá (UTC−5 todo el año).
- **Sin medidas fijas de un modelo de iPhone**: diseño fluido de 360 a 440 puntos, áreas
  seguras (`env(safe-area-inset-*)`, `viewport-fit=cover`) y `100dvh`.
- **Errores de base de datos** traducidos a mensajes en español con pantalla de reintento.
- **Esquema más nuevo** detectado al abrir: una app vieja en caché no escribe sobre él.
