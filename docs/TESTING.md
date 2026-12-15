# Pruebas

## Cómo se ejecutan

```bash
npm run test        # unitarias + integración (Vitest, IndexedDB simulada)
npm run test:e2e    # E2E sobre la compilación de producción (Playwright)
npm run verify      # todo, en el mismo orden que la CI
```

Los datos de prueba son siempre sintéticos. Nunca se usan datos financieros reales.

## Fase 1 · resultados (14/12/2026)

| Suite                                                    | Pruebas | Resultado         | Dónde se ejecutó                                                          |
| -------------------------------------------------------- | ------- | ----------------- | ------------------------------------------------------------------------- |
| Unitarias (dinero, fechas, resumen, rutas, preferencias) | 60      | Pasan             | Entorno del asistente, Node 22                                            |
| Integración (IndexedDB)                                  | 8       | Pasan             | Entorno del asistente, fake-indexeddb                                     |
| E2E móvil (perfil iPhone 17 Pro)                         | 27      | Pasan             | Entorno del asistente, Chrome 158                                         |
| E2E escritorio (1280 × 800)                              | 2       | Pasan             | Entorno del asistente, Chrome 158                                         |
| E2E en WebKit (motor de Safari)                          | 27      | Se ejecutan en CI | GitHub Actions (WebKit no se puede descargar en el entorno del asistente) |
| Prueba física en iPhone                                  | —       | **Pendiente**     | La hace el dueño con la lista de abajo                                    |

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
