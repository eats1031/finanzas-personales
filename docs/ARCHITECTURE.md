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

| Validación | Zod, versión ligera `zod/mini` (Fase 2) |

Dependencias previstas y descartadas: date-fns (no hizo falta en la Fase 4; las fechas usan `domain/dates`).

Tamaño: Fase 2, 303 KB de JavaScript (98 KB comprimido); Fase 3, 379 KB (116 KB comprimido);
Fase 4, 462 KB (135 KB comprimido); Fase 5, 495 KB (146 KB comprimido); Fase 6, 495 KB
(147 KB) más dos partes que se cargan al abrirlas: Reportes (22 KB) y Restaurar (9 KB); Fase 7,
496 KB (147 KB). Todo se precarga para usarse sin conexión (hay una prueba que abre ambas sin
red).

## Flujo de una escritura (Fase 2)

1. El formulario arma un `MovementInput` (montos en centavos).
2. El repositorio abre **una** transacción de IndexedDB, carga cuentas y categorías y valida
   (`validateMovement`). Si hay errores, lanza `ValidationError` con un mensaje por campo y no
   escribe nada.
3. Escribe la cabecera, los asientos (`buildPostings`, suman cero) y la entrada de auditoría.
4. Las pantallas leen con `ledgerQuery` (consulta reactiva de Dexie) y se recalculan solas.

Las hojas inferiores (formularios y detalles) se abren desde un estado global (`stores/ui`),
así cualquier pantalla puede abrir "Registrar gasto" o "Editar cuenta".

Desde la Fase 3, un formulario que propone valores al abrirse espera el primer valor de la
consulta viva (`firstValue`), porque Svelte se suscribe al leerla y Dexie responde después.
Tarjetas, deudas y presupuestos tienen su lógica pura en `domain/cards`, `domain/debts`,
`domain/budgets` y `domain/planning` (próximos pagos), sin acceso a la base.

Fase 4: `domain/recurrences` (frecuencias y ocurrencias), `domain/goals`, `domain/subscriptions`
y `domain/planning/calendar` (calendario y "puedes gastar"). Confirmar una fecha programada
valida dentro de la misma transacción que esa fecha siga pendiente y la avanza, así una
ocurrencia nunca se registra dos veces. El registro automático corre al abrir la app y cuando
cambia el día. No se agregó ninguna dependencia: las fechas se calculan con las funciones
propias de `domain/dates` (date-fns no hizo falta).

Fase 5: `domain/reports` calcula todo desde los asientos, con las mismas reglas que el inicio y
el historial (por eso las cifras cuadran). Los gráficos son componentes SVG propios en
`ui/charts` (barras, línea y dona) sin librerías, como se propuso en la Fase 0: cada uno tiene un
resumen para lectores de pantalla y una tabla "Ver datos". Los colores categóricos
(`--chart-1` a `--chart-7`) siguen la paleta de referencia validada para daltonismo en modo
claro y oscuro; los nombres y valores siempre van en texto al lado del color.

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

## Copias de seguridad (Fase 6)

`src/backup/`: `export.ts` (copia y huella), `crypto.ts` (cifrado opcional con Web Crypto),
`validate.ts` (lectura y validación completa, sin escribir), `migrate.ts` (copias de versiones
anteriores), `restore.ts` (reemplazo atómico, deshacer y borrar todo) y `download.ts`
(entrega del archivo). La interfaz está en `features/settings` (`BackupCard`, `RestoreSheet`,
`ResetDataSheet`). Los datos de una copia nunca pasan por el estado reactivo de Svelte con proxy
(`$state.raw`), porque IndexedDB no puede guardar proxies (B-16).

## Rendimiento y seguridad (Fase 7)

- `ledgerQuery()` devuelve una consulta viva **compartida** por base: se lee una vez y se reparte
  el resultado a todas las pantallas; quien se suscribe recibe el último valor al instante y la
  consulta se detiene cuando nadie la escucha.
- `MovementList` dibuja por tandas de 150 ("Mostrar más"); los totales usan la lista completa.
- Con 4 años de datos (12 000 movimientos), los cálculos de cada pantalla toman menos de 40 ms;
  abrir el inicio, unos 0,25 s; ver el historial completo, 0,2 s después de cargar; guardar un
  gasto hasta ver el saldo nuevo, unos 0,2–1,1 s (medido en Chrome de escritorio; en el iPhone
  puede ser más lento).
- Política de seguridad de contenido como `<meta>` (GitHub Pages no permite cabeceras): solo
  scripts propios y el del tema por su huella SHA-256, sin conexiones a otros dominios, sin
  `object`, `base-uri 'self'`, `form-action 'none'`. Los estilos en línea se permiten porque
  Svelte los usa. La genera un plugin de Vite al compilar (`vite.config.ts`).

## Canales (Fase 8)

`__APP_CHANNEL__` vale `official` por defecto; `APP_CHANNEL=preview` al compilar marca una
versión de prueba con la franja "Vista previa". `deploy.yml` publica solo `main` con el canal
oficial. El aviso de bienvenida de la versión oficial usa la preferencia local
`officialWelcomeDone` (no es un dato financiero ni se restaura desde una copia).
