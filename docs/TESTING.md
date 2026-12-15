# Pruebas

## Cómo se ejecutan

```bash
npm run test        # unitarias + integración (Vitest, IndexedDB simulada)
npm run test:e2e    # E2E sobre la compilación de producción (Playwright)
npm run verify      # todo, en el mismo orden que la CI
```

Los datos de prueba son siempre sintéticos. Nunca se usan datos financieros reales.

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
