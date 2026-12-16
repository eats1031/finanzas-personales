# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).
Versiones `0.x` = vista previa por fases; `1.0.0` = publicación oficial (Fase 8).

## [1.1.0] · Ajustes del inicio

### Añadido

- **Patrimonio neto** en el inicio: lo que tienes en tus cuentas menos lo que debes en tarjetas y
  préstamos.

### Corregido

- B-23: con nombres largos, "Próximos pagos" y las tarjetas de abajo se salían de la pantalla del
  iPhone. Los nombres de los próximos pagos ahora usan hasta dos líneas en lugar de cortarse.

## [1.0.0] · Fase 8 · Versión oficial

Primera versión oficial. Incluye todo lo de las fases 1 a 7: cuentas y billeteras, ingresos,
gastos y transferencias; tarjetas de crédito con compras a cuotas; deudas y préstamos;
presupuestos; metas de ahorro; movimientos programados y suscripciones; calendario; reportes y
CSV; copias de seguridad cifrables con restauración y migración entre teléfonos; funcionamiento
sin conexión.

### Cambiado

- Canal oficial: sin la franja "Vista previa". Una compilación con `APP_CHANNEL=preview` la
  sigue mostrando, para pruebas locales.
- Solo se publica `main`. Las ramas de fase ya no se despliegan.

### Añadido

- Aviso único al abrir la versión oficial con datos de la vista previa: "Empezar de cero" (con
  la opción de exportar antes) o "Conservar mis datos". Un teléfono sin datos no lo ve.
- Guía de uso (`docs/GUIA_DE_USO.md`) y proceso de publicación, versiones y reversión
  (`docs/DEPLOYMENT.md`).

## [0.7.0] · Fase 7 · Pruebas integrales

### Añadido

- Recorrido de punta a punta con los 20 casos obligatorios en una sola historia, en Chromium y
  WebKit, que además exige cero errores en la consola.
- Pruebas con el reloj fijo: 11:59 p. m. del 31 de diciembre en Bogotá (ya es 1 de enero en
  UTC) y un programado mensual del 31 en febrero.
- Pruebas de rendimiento con 4 años de datos sintéticos (más de 12 000 movimientos).
- Auditorías automáticas: objetivos táctiles de 44 px, pantalla de 320 px sin desbordes, uso
  completo con teclado, política de seguridad sin violaciones y ningún dato en la URL o en
  localStorage.
- Política de seguridad de contenido (CSP) en la versión publicada.

### Cambiado

- Una sola consulta a la base compartida por todas las pantallas (antes, una por componente).
- El historial muestra los movimientos por tandas de 150 con "Mostrar más".

### Corregido

- B-17 a B-22 (ver docs/BUGS.md): historial lento con miles de movimientos, consultas
  duplicadas, "Aún no hay movimientos" mientras cargaba, objetivos táctiles pequeños y saldo
  largo desbordado en pantallas angostas, y un error de consola en Safari por una opción del
  viewport que solo existe en Chrome para Android.

## [0.6.0] · Fase 6 · Copias de seguridad y migración

### Añadido

- Restaurar desde un archivo (Ajustes › Copias de seguridad, o "Restaurar una copia" al abrir la
  app vacía): se valida el archivo, se muestra lo que trae (fecha, versión, cuentas,
  movimientos, rango de fechas, saldo y deudas) y solo se escribe tras confirmar.
- Validación: formato, versión (una copia de una versión más nueva se rechaza), huella SHA-256
  (un archivo editado se rechaza), forma de cada registro, registros repetidos, partida doble y
  referencias entre cuentas, categorías, movimientos, programados, suscripciones y metas.
- La restauración reemplaza todo en una sola transacción: si algo falla, los datos quedan como
  estaban. Después se verifica que los conteos coincidan y que los datos sean consistentes.
- Copia automática previa y "Deshacer la restauración".
- Copias protegidas con contraseña (opcional): AES-256-GCM con clave PBKDF2-SHA-256 de 600 000
  iteraciones, sin librerías. Aviso de que la contraseña no se puede recuperar.
- Borrar todos los datos del teléfono, con confirmación escrita y opción de exportar antes.
- Guía para cambiar de teléfono en Ajustes y en el README.
- Marco de migración de copias de versiones anteriores (hoy solo existe la v1).

### Cambiado

- Reportes y la hoja de restaurar se cargan aparte: el archivo principal pasa de 522 KB a 495 KB.
  Siguen funcionando sin conexión.

### Corregido

- B-16: restaurar fallaba en el navegador ("No se pudo restaurar") porque los datos de la copia
  quedaban envueltos en el estado reactivo de Svelte y IndexedDB no puede guardarlos.

## [0.5.0] · Fase 5 · Estadísticas y reportes

### Añadido

- Pantalla de Reportes con período por mes, por año o por rango de fechas, y comparación con el
  período anterior de la misma duración.
- Resumen: ingresos, gastos, ahorro, tasa de ahorro, gasto diario promedio y gasto estimado al
  cierre del mes en curso.
- Gastos e ingresos por categoría (dona y lista con porcentaje y valor del período anterior).
  Tocar una categoría abre el historial filtrado por ella y por el período.
- Gastos fijos, variables y ocasionales, según la naturaleza de cada categoría.
- Ingresos y gastos por mes (6 meses; 12 en la vista anual) y patrimonio neto al cierre de cada
  mes, con lectura al tocar y una tabla "Ver datos" con todas las cifras.
- Deudas en el período: deuda al inicio y al final, pagos a tarjetas, capital abonado e
  intereses y cargos financieros.
- Gastos por cuenta o tarjeta y los cinco mayores gastos.
- Exportar los movimientos del período a CSV (separador ";", coma decimal, protegido contra
  fórmulas). El archivo se crea en el dispositivo.
- Inicio: la tarjeta "Evolución" muestra ingresos y gastos de los últimos 6 meses.

### Cambiado

- La entrega de archivos (respaldo y CSV) usa una sola función compartida.
- El repositorio rechaza archivos `.csv` (`.gitignore` y verificación de CI).

### Corregido

- El ROADMAP seguía mostrando la Fase 4 como "Pendiente" (el reemplazo del texto no coincidió).

## [0.4.0] · Fase 4 · Ahorro y planificación

### Añadido

- Metas de ahorro con valor objetivo, fecha límite opcional y cuenta propia opcional. Aportes y
  retiros: sin cuenta propia el dinero se aparta (deja de contar como disponible); con cuenta
  propia el aporte puede ser una transferencia real. Avance, lo que falta, ahorro mensual
  necesario, ritmo mensual y fecha estimada. Pausar, marcar como cumplida, cancelar, reactivar.
- Movimientos programados (ingreso, gasto, transferencia, compra con tarjeta, pago de tarjeta y
  abono a deuda) que se repiten cada semana, cada 14 días, quincenal, cada mes, cada año o cada N
  días, con fecha final opcional. Cada fecha se confirma (con el valor real) u omite; el registro
  automático es opcional. Pausar, editar y eliminar sin tocar lo ya registrado.
- "Repetir" en el formulario de movimiento: registra hoy y programa las siguientes.
- Suscripciones: próximo cobro, cuenta o tarjeta, total mensual equivalente y anual, cancelar y
  reactivar.
- Calendario financiero mensual: programados, suscripciones, cortes y pagos de tarjetas, cuotas
  de deudas y fechas límite de metas, con lo registrado cada día.
- Inicio: "Puedes gastar sin comprometerte" (disponible menos lo programado hasta el próximo
  ingreso o, sin ingreso programado, en 30 días), aviso de movimientos por confirmar, próximos
  pagos con suscripciones y programados, y resumen de metas.
- Verificación de integridad: también revisa programados, suscripciones, metas y aportes.

### Corregido

- B-14: en el teléfono, la pestaña activa de Planificar ("Suscripciones") quedaba cortada.
- B-15: los campos de fecha en dos columnas (por ejemplo, un presupuesto personalizado) se
  salían del formulario en pantallas angostas.

## [0.3.0] · Fase 3 · Tarjetas, deudas y presupuestos

### Añadido

- Tarjetas de crédito: nombre, entidad, cupo, deuda actual al empezar, día de corte, día límite
  de pago, últimos 4 dígitos (opcional, nunca el número completo ni el CVV), tasa E.A. y cuota de
  manejo opcionales. Detalle con deuda, cupo disponible, porcentaje de uso, próximo corte, próxima
  fecha de pago, cuotas por facturar e historial.
- Compras con tarjeta a 1–48 cuotas: el gasto se registra completo el día de la compra y la deuda
  de la tarjeta sube por el total; el plan de cuotas muestra la cuota actual, la próxima y lo que
  falta por facturar (estimado, sin intereses).
- Pago de tarjeta desde una cuenta (muestra la deuda actual), intereses y cuota de manejo como
  cargos de la tarjeta, y avance en efectivo (sube la deuda, no cuenta como ingreso).
- Deudas y préstamos: préstamo bancario, personal, deuda con un tercero, compra financiada u
  otra. Valor inicial, saldo pendiente, cuota, frecuencia, próxima fecha, tasa y fecha estimada
  de fin. Si el préstamo es nuevo, puede registrarse el desembolso a una cuenta (no es ingreso).
- Abonos a deudas separando capital e intereses, con marca de abono extraordinario. El detalle
  muestra el porcentaje pagado, capital abonado, intereses pagados e historial.
- Presupuestos mensuales, semanales o personalizados por una o varias categorías de gasto, con
  alertas al 50, 75, 90 y 100 %, navegación por períodos y avisos en el inicio.
- Inicio: próximos cortes y pagos de tarjetas y cuotas de deudas (30 días), resumen de
  presupuestos, aviso de presupuestos cerca del límite o superados y porcentaje de uso del cupo.
- El botón + ofrece compra con tarjeta, pago de tarjeta y abono a deuda.

### Corregido

- B-12: la hoja del botón + seguía diciendo "vista previa de la Fase 1".
- B-13: los formularios que se abrían por primera vez no esperaban los datos y dejaban vacía la
  categoría propuesta (los intereses de un abono pedían elegirla) o mostraban un instante
  "Primero registra…".
- El README y el `package-lock.json` seguían indicando la Fase 1 y la versión 0.1.0.

## [0.2.0] · Fase 2 · Núcleo financiero

### Añadido

- Cuentas y billeteras: ahorros, corriente, efectivo, Nequi, Daviplata, otras billeteras y
  cuentas personalizadas. Saldo inicial con fecha, marca de "dinero disponible", detalle con
  historial, edición, archivo (solo con saldo en cero) y eliminación (solo sin movimientos).
- Registro de ingresos, gastos y transferencias desde el botón +, los accesos rápidos o una
  cuenta: valor con teclado numérico y formato `1.250.000` mientras se escribe, categoría,
  cuenta, medio de pago, fecha, descripción y observaciones. Propone la última cuenta y
  categoría usadas.
- Ajuste de saldo: se escribe el saldo real y la diferencia queda como un movimiento visible que
  no cuenta como ingreso ni gasto.
- Historial: agrupado por día, búsqueda sin tildes, períodos (este mes, mes anterior, 30 días,
  año, todo, personalizado), filtros por tipo, cuenta, categoría y rango de valor, y totales.
- Detalle de movimiento con editar, duplicar y eliminar (con confirmación).
- Categorías personalizables: crear, renombrar, clasificar (fijo, variable, ocasional), archivar
  y eliminar solo si no tienen movimientos.
- Dashboard vivo: saldos, ingresos, gastos y ahorro del mes, deudas y movimientos recientes se
  recalculan solos. Recordatorio de copia de seguridad si hay movimientos y no hay copia de los
  últimos 7 días.
- Exportación básica de la copia de seguridad (JSON con todos los datos, conteos y huella
  SHA-256). En iPhone usa la hoja de compartir para guardarla en Archivos o iCloud Drive.
- "Verificar mis datos": revisa que todos los movimientos estén balanceados y sin referencias rotas.
- Validación con Zod (versión ligera `zod/mini`).

### Corregido

- Ver BUGS.md: B-7 a B-11. Los valores aceptan dos cifras decimales (`1.000,52`) con coma o con
  punto en el teclado.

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
