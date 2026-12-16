# Pruebas

## Cómo se ejecutan

```bash
npm run test        # unitarias + integración (Vitest, IndexedDB simulada)
npm run test:e2e    # E2E sobre la compilación de producción (Playwright)
npm run verify      # todo, en el mismo orden que la CI
```

Los datos de prueba son siempre sintéticos. Nunca se usan datos financieros reales.

## Fase 8 · resultados (16/12/2026)

| Suite                            | Pruebas | Resultado            | Dónde                                  |
| -------------------------------- | ------- | -------------------- | -------------------------------------- |
| Unitarias                        | 212     | Pasan                | Entorno del asistente, Node 22         |
| Integración (IndexedDB simulada) | 67      | Pasan                | Entorno del asistente, fake-indexeddb  |
| E2E móvil (perfil iPhone 17 Pro) | 80      | Pasan                | Entorno del asistente, Chrome 158      |
| E2E escritorio                   | 2       | Pasan                | Entorno del asistente, Chrome 158      |
| E2E en Chromium y WebKit         | 162     | 161 pasan, 1 omitida | GitHub Actions (ejecución 49848071549) |
| Prueba física en iPhone          | —       | Pendiente            | La hace el dueño tras fusionar         |

Desde esta fase, todas las pruebas E2E corren contra la compilación **oficial** (la que se
publica). Nuevas: sin franja de vista previa y canal "Oficial" con versión 1.x; un teléfono
nuevo no ve el aviso de datos de prueba; con datos de la vista previa, "Empezar de cero" los
borra una sola vez y "Conservar mis datos" no vuelve a preguntar.

### Lista de comprobación en tu iPhone (versión oficial)

1. Después de fusionar el Pull Request, espera unos minutos y abre la app instalada: toca
   **Actualizar** cuando aparezca el aviso.
2. Comprueba que ya no aparece la franja "Vista previa" (y que no queda nada difuminado junto a
   la Dynamic Island, B-6).
3. Verás "Bienvenido a la versión oficial": exporta una copia si quieres guardar las pruebas y
   toca **Empezar de cero**.
4. Ajustes › Información de la app: versión 1.0.0, canal Oficial.
5. Empieza con tus datos reales y exporta tu primera copia de seguridad.

## Fase 7 · resultados (16/12/2026)

| Suite                            | Pruebas | Resultado                                     | Dónde                                 |
| -------------------------------- | ------- | --------------------------------------------- | ------------------------------------- |
| Unitarias                        | 211     | Pasan                                         | Entorno del asistente, Node 22        |
| Integración (IndexedDB simulada) | 67      | Pasan                                         | Entorno del asistente, fake-indexeddb |
| E2E móvil (perfil iPhone 17 Pro) | 76      | Pasan                                         | Entorno del asistente, Chrome 158     |
| E2E escritorio                   | 2       | Pasan                                         | Entorno del asistente, Chrome 158     |
| E2E en Chromium y WebKit         | 154     | 153 pasan, 1 omitida (sin conexión en WebKit) | GitHub Actions, ejecución 49833770620 |
| Prueba física en iPhone          | —       | Pendiente                                     | La hace el dueño (lista abajo)        |

### Los 20 casos obligatorios

`tests/e2e/recorrido-completo.spec.ts` los recorre en una sola historia, con saldos exactos
calculados a mano en cada paso y **cero errores en la consola**. Además, cada caso tiene sus
pruebas propias:

| #     | Caso                                         | Pruebas propias                                                           |
| ----- | -------------------------------------------- | ------------------------------------------------------------------------- |
| 1–5   | Ingreso, gasto, editar, eliminar, transferir | `nucleo.spec`, integración `core`                                         |
| 6–7   | Compra y pago de tarjeta                     | `tarjetas-deudas.spec`, integración `cards-debts-budgets`                 |
| 8     | Abono a deuda                                | `tarjetas-deudas.spec`, integración                                       |
| 9–10  | Presupuesto y superarlo                      | `tarjetas-deudas.spec`, integración                                       |
| 11–12 | Meta y aporte                                | `planificacion.spec`, integración `planning`                              |
| 13    | Gasto recurrente                             | `planificacion.spec`, integración `planning`, `fechas.spec`               |
| 14–15 | Cerrar/abrir y persistencia                  | `nucleo.spec`, recorrido (otra pestaña y recarga)                         |
| 16    | Sin conexión                                 | `pwa.spec`, recorrido (solo Chromium; WebKit de Playwright no lo permite) |
| 17–19 | Exportar, restaurar, saldos                  | `respaldos.spec`, integración `backup`                                    |
| 20    | Sin duplicaciones                            | `respaldos.spec`, `reportes.spec`, integración `backup` y `reports`       |

### Rendimiento (4 años, más de 12 000 movimientos)

| Medición                                  | Chrome de escritorio (este entorno)               |
| ----------------------------------------- | ------------------------------------------------- |
| Cálculos de cada pantalla (integración)   | 0–33 ms cada uno                                  |
| Validar la copia de 12 000 movimientos    | 0,3 s                                             |
| Restaurarla                               | 4,4 s                                             |
| Abrir el inicio                           | 0,25 s                                            |
| Historial "Todo" (antes 7,8 s, B-17)      | 0,2 s tras cargar; 1,1 s con el cambio de pestaña |
| "Mostrar más"                             | 0,4 s                                             |
| Reportes del año                          | 0,3 s                                             |
| Guardar un gasto hasta ver el saldo nuevo | 0,2–1,1 s                                         |

En WebKit (motor de Safari) en GitHub Actions, la misma prueba midió: validar 0,3 s, restaurar
4,3 s, abrir el inicio 0,4 s, historial "Todo" 0,8 s, "Mostrar más" 0,5 s, reportes del año
0,6 s y guardar un gasto hasta ver el saldo nuevo 0,2 s. Un iPhone real puede diferir.

### Auditorías

- Objetivos táctiles de al menos 44 px en las nueve pantallas (`objetivos-tactiles.spec`).
- Pantalla de 320 px sin desbordes en las nueve pantallas.
- Registrar un gasto solo con el teclado, con foco visible, y cerrar hojas con Escape.
- Accesibilidad automática (axe, WCAG 2.1 AA) de todas las pantallas y hojas, en claro y oscuro.
- Seguridad: CSP activa sin violaciones; ningún dato financiero en la URL ni en localStorage;
  ninguna petición a otros dominios (`pwa.spec`).
- Fechas: medianoche de fin de año en Bogotá y día 31 en meses cortos (`fechas.spec`).

### Lista de comprobación en tu iPhone (Fase 7)

1. Actualiza la app (aviso "Hay una nueva versión") y confirma que la franja de vista previa ya
   no se ve difuminada junto a la Dynamic Island (B-6).
2. Recorre el día a día: registrar, editar, eliminar, transferir, tarjeta, deuda, presupuesto,
   meta, programado.
3. Toca los botones pequeños (cerrar aviso, "Ver…", períodos del historial, barras de
   Planificar): deben responder sin tener que apuntar con precisión.
4. Si tienes muchos datos de prueba, abre Movimientos › Todo y usa "Mostrar más".
5. Activa el modo avión, cierra y abre la app: debe funcionar igual.
6. Exporta una copia y restáurala.
7. Usa solo datos de prueba hasta la Fase 8.

## Fase 6 · resultados (16/12/2026)

| Suite                            | Pruebas | Resultado                                     | Dónde                                 |
| -------------------------------- | ------- | --------------------------------------------- | ------------------------------------- |
| Unitarias                        | 211     | Pasan                                         | Entorno del asistente, Node 22        |
| Integración (IndexedDB simulada) | 66      | Pasan                                         | Entorno del asistente, fake-indexeddb |
| E2E móvil (perfil iPhone 17 Pro) | 67      | Pasan                                         | Entorno del asistente, Chrome 158     |
| E2E escritorio                   | 2       | Pasan                                         | Entorno del asistente, Chrome 158     |
| E2E en Chromium y WebKit         | 136     | 135 pasan, 1 omitida (sin conexión en WebKit) | GitHub Actions, ejecución 49819126022 |
| Prueba física en iPhone          | —       | Pendiente                                     | La hace el dueño (lista abajo)        |

### Criterio de cierre: exportar, borrar y restaurar sin pérdidas

| #   | Caso                  | Dónde se prueba                                                                                             |
| --- | --------------------- | ----------------------------------------------------------------------------------------------------------- |
| 17  | Exportar              | Integración + E2E (archivo descargado, normal y cifrado)                                                    |
| 18  | Restaurar             | Integración (otro teléfono y el mismo tras borrar) + E2E (desde el inicio vacío y desde Ajustes)            |
| 19  | Saldos tras restaurar | Integración: todos los almacenes idénticos y el resumen igual al original; E2E: saldo igual y tras recargar |
| 20  | Sin duplicaciones     | Integración y E2E: restaurar dos veces la misma copia deja los mismos conteos                               |

También: copia cifrada (contraseña correcta e incorrecta, archivo alterado, sal y vector
distintos en cada copia, parámetros AES-GCM y PBKDF2 600 000), validación (no es JSON, otra
app, huella, versión más nueva, sección faltante, valor no entero, repetidos, partida doble,
referencias), atomicidad (una escritura que falla a la mitad no cambia nada), deshacer,
borrar todo, tildes y comillas intactas, apertura sin conexión de las partes que se cargan
aparte y accesibilidad de exportar protegida, restaurar y borrar.

### Lista de comprobación en tu iPhone (Fase 6)

1. Actualiza la app y registra algunos datos de prueba.
2. Ajustes › Copias de seguridad: exporta una copia normal y otra "Proteger con contraseña".
   Guárdalas en Archivos o iCloud Drive.
3. "Restaurar desde un archivo": elige la copia protegida, prueba una contraseña incorrecta y
   luego la correcta. Revisa la vista previa y restaura.
4. Comprueba saldos y movimientos. Luego "Deshacer la restauración".
5. "Borrar todos los datos": exporta antes, escribe BORRAR y confirma. En el inicio vacío, toca
   "Restaurar una copia" y restaura la copia normal.
6. Si tienes otro iPhone o iPad: instala la app ahí y restaura la copia (migración real).
7. Usa solo datos de prueba: la Fase 6 aún es vista previa.

## Fase 5 · resultados (16/12/2026)

| Suite                            | Pruebas | Resultado                                     | Dónde                                 |
| -------------------------------- | ------- | --------------------------------------------- | ------------------------------------- |
| Unitarias                        | 206     | Pasan                                         | Entorno del asistente, Node 22        |
| Integración (IndexedDB simulada) | 53      | Pasan                                         | Entorno del asistente, fake-indexeddb |
| E2E móvil (perfil iPhone 17 Pro) | 61      | Pasan                                         | Entorno del asistente, Chrome 158     |
| E2E escritorio                   | 2       | Pasan                                         | Entorno del asistente, Chrome 158     |
| E2E en Chromium y WebKit         | 124     | 123 pasan, 1 omitida (sin conexión en WebKit) | GitHub Actions, ejecución 49808921029 |
| Prueba física en iPhone          | —       | Pendiente                                     | La hace el dueño (lista abajo)        |

### Criterio de cierre: las cifras cuadran con los movimientos

- Integración (`tests/integration/reports.test.ts`): un mes con todos los tipos de movimiento
  (ingresos, gastos, compra diferida, intereses, pago de tarjeta, transferencia, abono con
  intereses, ajuste y un gasto futuro). Se comprueba que los totales del reporte = historial
  filtrado = inicio; que por categoría, por naturaleza y por cuenta suman el total de gastos; que
  los porcentajes suman 100,0 %; que 12 meses de la evolución suman lo mismo que el rango de 12
  meses; que el patrimonio de hoy = cuentas − deudas del inicio; que la deuda final = inicial +
  compras y cargos − pagos; y que la columna de gastos del CSV suma el total.
- Unitarias: períodos (cruce de año, febrero, rango y su anterior), mayor residuo, variación,
  ritmo y estimado, formato corto, CSV (números, fórmulas, separadores) y escalas de los gráficos.
- E2E (`tests/e2e/reportes.spec.ts`): movimientos registrados por la interfaz; el reporte
  coincide con el inicio y con el historial al tocar una categoría; mes anterior; tabla de datos
  del gráfico; patrimonio; descarga del CSV con una fila por movimiento; estado vacío.
- Accesibilidad: Reportes con datos en modo claro y oscuro, con la tabla de datos abierta.
- Paleta de los gráficos validada con el script de la guía de visualización: separación para
  daltonismo ≥ 11,8 (claro) y 10,1 (oscuro); los colores claros con contraste menor a 3:1 van
  siempre con nombre, valor y porcentaje en texto.

### Lista de comprobación en tu iPhone (Fase 5)

1. Actualiza la app (aviso "Hay una nueva versión") o ábrela de nuevo.
2. Abre Reportes desde el ícono de la cabecera del Inicio.
3. Compara ingresos y gastos del mes con la tarjeta "Este mes" del Inicio.
4. Toca una categoría: el historial debe mostrar sus movimientos y sumar lo mismo.
5. Cambia a mes anterior, a "Año" y a "Rango". Toca las barras y la línea para ver sus valores.
6. Exporta el CSV y ábrelo en Numbers o Excel: revisa tildes, fechas y valores.
7. Revisa el modo oscuro y la tarjeta "Evolución" del Inicio.
8. Usa solo datos de prueba: la Fase 5 aún es vista previa.

## Fase 4 · resultados (16/12/2026)

| Suite                            | Pruebas | Resultado                                     | Dónde                                 |
| -------------------------------- | ------- | --------------------------------------------- | ------------------------------------- |
| Unitarias                        | 193     | Pasan                                         | Entorno del asistente, Node 22        |
| Integración (IndexedDB simulada) | 48      | Pasan                                         | Entorno del asistente, fake-indexeddb |
| E2E móvil (perfil iPhone 17 Pro) | 56      | Pasan                                         | Entorno del asistente, Chrome 158     |
| E2E escritorio                   | 2       | Pasan                                         | Entorno del asistente, Chrome 158     |
| E2E en Chromium y WebKit         | 114     | 113 pasan, 1 omitida (sin conexión en WebKit) | GitHub Actions, ejecución 49706132230 |
| Prueba física en iPhone          | —       | Pendiente                                     | La hace el dueño (lista abajo)        |

### Casos obligatorios cubiertos en la Fase 4

| #   | Caso                | Dónde se prueba                                                                                                      |
| --- | ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 11  | Crear una meta      | Unitarias (validación) + integración + E2E `planificacion`                                                           |
| 12  | Registrar un aporte | Integración (apartado y transferencia real) + E2E (avance 16 %, retiro, disponible 1.600.000)                        |
| 13  | Gasto recurrente    | Integración (confirmar, omitir, automático sin duplicar, pausar, editar, eliminar) + E2E (por confirmar → registrar) |
| 15  | Persistencia        | E2E: recargar tras confirmar un programado                                                                           |
| 20  | Sin duplicaciones   | Integración: confirmar dos veces la misma fecha y repetir el registro automático no crean movimientos extra          |

Regla de cierre ("lo programado no altera saldos"): integración (el resumen es idéntico antes y
después de crear un programado) y E2E (saldo igual hasta confirmar).

También: frecuencias (meses cortos, bisiestos, quincenal), calendario por mes y por día,
"Puedes gastar" (con y sin ingreso programado, sin contar dos veces el pago de una tarjeta),
suscripciones (tarjeta y cuenta, cancelar y reactivar, totales), cuentas y categorías en uso,
integridad de referencias, respaldo con metas y programados, accesibilidad de las tres pantallas
nuevas en modo claro y oscuro y de sus formularios, y dos correcciones de diseño en el teléfono
(B-14 y B-15) con pruebas que fallan sin la corrección.

### Lista de comprobación en tu iPhone (Fase 4)

1. Actualiza la app (aviso "Hay una nueva versión") o ábrela de nuevo.
2. Planificar › Metas: crea una meta, aporta y retira. En Inicio, el disponible baja por lo
   apartado pero el saldo total no cambia.
3. Planificar › Calendario: programa tu salario (por ejemplo quincenal) y un gasto con fecha de
   ayer. Revisa "Por confirmar", confírmalo y comprueba que el saldo cambia solo entonces.
4. Registra un gasto con "Repetir: cada mes" y revisa que aparezca en Programados.
5. Planificar › Suscripciones: agrega una mensual y una anual; revisa los totales y cancela una.
6. En Inicio, toca "Hasta tu próximo ingreso…" para ver qué se está descontando.
7. Revisa que la pestaña activa de Planificar se vea completa y el modo oscuro.
8. Usa solo datos de prueba: la Fase 4 aún es vista previa.

## Fase 3 · resultados (15/12/2026)

| Suite                            | Pruebas | Resultado                                    | Dónde                                 |
| -------------------------------- | ------- | -------------------------------------------- | ------------------------------------- |
| Unitarias                        | 175     | Pasan                                        | Entorno del asistente, Node 22        |
| Integración (IndexedDB simulada) | 34      | Pasan                                        | Entorno del asistente, fake-indexeddb |
| E2E móvil (perfil iPhone 17 Pro) | 43      | Pasan                                        | Entorno del asistente, Chrome 158     |
| E2E escritorio                   | 2       | Pasan                                        | Entorno del asistente, Chrome 158     |
| E2E en Chromium y WebKit         | 88      | 87 pasan, 1 omitida (sin conexión en WebKit) | GitHub Actions, ejecución 49700131155 |
| Prueba física en iPhone          | —       | Pendiente                                    | La hace el dueño (lista abajo)        |

### Casos obligatorios cubiertos en la Fase 3

| #   | Caso                      | Dónde se prueba                                                                                             |
| --- | ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 6   | Compra con tarjeta        | Integración + E2E `tarjetas-deudas` (a 3 cuotas: deuda, cupo disponible, uso y plan)                        |
| 7   | Pagar la tarjeta          | Integración + E2E (la deuda vuelve a cero y la cuenta baja)                                                 |
| 8   | Abono a deuda             | Integración + E2E (capital 400.000 + intereses 100.000: deuda −400.000, gasto 100.000)                      |
| 9   | Crear presupuesto         | Integración + E2E                                                                                           |
| 10  | Superar presupuesto       | Integración + E2E (efectivo + tarjeta = 115 %, estado "Superado" y aviso en el inicio)                      |
| 20  | Ausencia de duplicaciones | Integración (compra + pago = un solo gasto; conteo de asientos) + E2E (gasto del mes 600.000, no 1.200.000) |

También: compras diferidas (crear, editar, eliminar el plan), intereses, cuota de manejo y
avance, abono extraordinario, desembolso (y desembolso inválido sin escribir nada), ajuste de la
deuda de una tarjeta, archivo de tarjetas, que nunca se guarde un número de tarjeta completo,
categorías usadas en presupuestos, conteos del respaldo con los nuevos datos, próximos pagos y
accesibilidad de los formularios y detalles de tarjetas, deudas y presupuestos.

### Lista de comprobación en tu iPhone (Fase 3)

1. Actualiza la app (aviso "Hay una nueva versión") o ábrela de nuevo.
2. En Cuentas › Tarjetas, crea una tarjeta de prueba con cupo, día de corte y día de pago.
3. Registra una compra a 3 cuotas. Revisa deuda, disponible, uso y el plan de cuotas.
4. Paga la tarjeta desde una cuenta. En Inicio, el gasto del mes debe contar la compra una sola
   vez y el pago no debe sumar como gasto.
5. En Cuentas › Deudas, crea una deuda y registra un abono con intereses. Revisa el saldo
   pendiente y que solo los intereses cuenten como gasto.
6. En Planificar, crea un presupuesto y regístrale gastos hasta pasar el 90 % y el 100 %.
   Revisa el aviso en Inicio.
7. Revisa "Próximos pagos" en Inicio y el modo oscuro.
8. Usa solo datos de prueba: la Fase 3 aún es vista previa.

## Fase 2 · resultados (15/12/2026)

| Suite                            | Pruebas | Resultado                                    | Dónde                                 |
| -------------------------------- | ------- | -------------------------------------------- | ------------------------------------- |
| Unitarias                        | 132     | Pasan                                        | Entorno del asistente, Node 22        |
| Integración (IndexedDB simulada) | 21      | Pasan                                        | Entorno del asistente, fake-indexeddb |
| E2E móvil (perfil iPhone 17 Pro) | 38      | Pasan                                        | Entorno del asistente, Chrome 158     |
| E2E escritorio                   | 2       | Pasan                                        | Entorno del asistente, Chrome 158     |
| E2E en Chromium y WebKit         | 76      | 75 pasan, 1 omitida (sin conexión en WebKit) | GitHub Actions, ejecución 49469113409 |
| Prueba física en iPhone          | —       | Pendiente                                    | La hace el dueño (lista al final)     |

### Casos obligatorios cubiertos en la Fase 2

| #     | Caso                                   | Dónde se prueba                                                                    |
| ----- | -------------------------------------- | ---------------------------------------------------------------------------------- |
| 1     | Registrar un ingreso                   | Integración `core` + E2E `nucleo`                                                  |
| 2     | Registrar un gasto                     | Integración + E2E                                                                  |
| 3     | Editar un gasto                        | Integración + E2E (cambia valor y cuenta; saldos recalculados)                     |
| 4     | Eliminar un movimiento                 | Integración + E2E (con confirmación)                                               |
| 5     | Transferir entre cuentas               | Integración + E2E (el total y los ingresos/gastos no cambian)                      |
| 14–15 | Cerrar, abrir y verificar persistencia | Integración (reabrir la base) + E2E (recargar)                                     |
| 17    | Exportar respaldo                      | Integración (conteos y huella) + E2E (descarga y lectura del archivo)              |
| 20    | Ausencia de duplicaciones              | Integración: conteo exacto de transacciones y asientos, verificación de integridad |

También: dos cifras decimales (`1000,52` con coma o con punto, suma exacta y edición),
valores grandes (999.999.999.999 pesos) y pequeños (1 centavo), fechas futuras,
campos vacíos y datos inválidos (nada se guarda), ajuste de saldo, reglas de archivo y
eliminación, categorías, búsqueda sin tildes, filtros y períodos, duplicar, accesibilidad de los
formularios y cifras grandes sin desbordar las tarjetas.

### Lista de comprobación en tu iPhone (Fase 2)

1. Actualiza la app (aviso "Hay una nueva versión") o ábrela de nuevo.
2. Crea dos cuentas, por ejemplo "Ahorros" y "Nequi", con un saldo inicial.
3. Registra un ingreso, un gasto y una transferencia. Comprueba el teclado numérico y que el
   valor se vea como `1.250.000` mientras escribes.
4. Edita el gasto, duplícalo y elimina la copia. Revisa que los saldos cuadren en Inicio y en
   el detalle de cada cuenta.
5. Busca un movimiento y prueba los filtros.
6. Ajusta el saldo de una cuenta al valor real.
7. En Configuración, exporta la copia: debe abrirse la hoja de compartir y poder "Guardar en
   Archivos".
8. Usa solo datos de prueba: la Fase 2 aún es vista previa.

## Fase 1 · resultados (14/12/2026)

| Suite                                                    | Pruebas | Resultado     | Dónde se ejecutó                       |
| -------------------------------------------------------- | ------- | ------------- | -------------------------------------- |
| Unitarias (dinero, fechas, resumen, rutas, preferencias) | 60      | Pasan         | Entorno del asistente, Node 22         |
| Integración (IndexedDB)                                  | 8       | Pasan         | Entorno del asistente, fake-indexeddb  |
| E2E móvil (perfil iPhone 17 Pro)                         | 27      | Pasan         | Entorno del asistente, Chrome 158      |
| E2E escritorio (1280 × 800)                              | 2       | Pasan         | Entorno del asistente, Chrome 158      |
| E2E en Chromium y WebKit (motor de Safari)               | 56      | Pasan         | GitHub Actions, ejecución 49460400303  |
| Prueba física en iPhone                                  | —       | **Pendiente** | La hace el dueño con la lista de abajo |

Además: lint (ESLint + Prettier), tipos (svelte-check, 0 errores, 0 avisos), compilación y
control `guard:data`.

### Qué cubren

- **Dinero:** centavos enteros, sin errores de flotantes, reparto en cuotas exacto, tasas en
  puntos básicos con redondeo, formato `$ 1.250.000` / `$ 45.320,50` / `−$ 80.000`, lectura de lo
  que escribe el usuario y rechazo de entradas inválidas.
- **Fechas:** "hoy" en Bogotá aunque en UTC sea otro día, años bisiestos, `DD/MM/AAAA`.
- **Reglas financieras:** transferencias no cuentan como ingreso ni gasto; compra con tarjeta =
  gasto + deuda; pago de tarjeta sin segundo gasto; abono con capital e intereses; lo programado
  y lo futuro no afectan saldos; ajustes neutrales; cuentas archivadas; detección de
  transacciones desbalanceadas.
- **Base de datos:** 14 almacenes, metadatos, 27 categorías sembradas una sola vez, escritura
  atómica (todo o nada) con auditoría, errores traducidos, rechazo de esquemas más nuevos.
- **App en el navegador:** arranque en la ruta de GitHub Pages sin errores ni desbordes,
  creación de IndexedDB, persistencia al cerrar y abrir, navegación por pestañas y atrás,
  subsecciones, ruta inexistente, hoja "Registrar" (Escape y cerrar), privacidad y tema
  recordados, modo automático, aviso de instalación, manifest e íconos, **funcionamiento sin
  conexión**, ninguna petición a terceros, barra lateral en escritorio.
- **Accesibilidad:** axe-core (WCAG 2.1 AA) en las 6 pantallas, en modo claro y oscuro: sin fallos
  graves ni críticos.

### Pendiente para fases siguientes

- La actualización automática del dashboard al registrar un movimiento (consulta reactiva) se
  probará de punta a punta en la Fase 2, cuando exista el registro desde la interfaz.
  En la Fase 1 se prueba el cálculo desde la base de datos.

## Lista de comprobación en tu iPhone (Fase 1)

1. Abre la URL de vista previa en Safari. Debe verse el aviso amarillo "Vista previa".
2. Compartir → Agregar a pantalla de inicio. Comprueba el ícono (tres barras verdes oscuras sobre
   menta) y el nombre "Finanzas".
3. Abre la app instalada: sin barra de Safari, el contenido no queda bajo la hora ni bajo la
   barra de inicio.
4. Recorre las cuatro pestañas y el botón central +.
5. Toca el ojo: los valores se ocultan. Cierra la app desde el selector de apps y ábrela: siguen
   ocultos.
6. Activa el modo avión y abre la app: debe funcionar y mostrar "Sin conexión".
7. En Configuración → Almacenamiento, anota el estado (persistente o no).
8. Cambia el iPhone a modo oscuro con el tema en "Automático": la app cambia de colores.
