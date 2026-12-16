# Reglas financieras

Implementación: `src/domain/ledger/summary.ts` (resumen), `src/domain/operations/movements.ts`
(asientos y validación), `src/data/repositories/*` (escrituras atómicas).
Pruebas: `tests/unit/summary.test.ts`, `tests/unit/movements.test.ts`, `tests/integration/core.test.ts`.

## Regla de oro: doble partida

Cada operación es una **transacción** con dos o más **asientos** cuya suma es exactamente cero.
Un asiento afecta una cuenta (dinero o deuda) o una categoría (ingreso, gasto o neutral).

Convención de signos: en cuentas de dinero `+` aumenta el saldo; en tarjetas y préstamos un saldo
negativo es deuda; en categorías, un gasto se registra `+` y un ingreso `−`.

| Operación                            | Asientos (valor X)                                   | Efecto                                             |
| ------------------------------------ | ---------------------------------------------------- | -------------------------------------------------- |
| Ingreso                              | Cuenta +X · Categoría de ingreso −X                  | Suma al ingreso del mes                            |
| Gasto                                | Cuenta −X · Categoría de gasto +X                    | Suma al gasto del mes                              |
| Transferencia                        | Cuenta A −X · Cuenta B +X                            | No es ingreso ni gasto                             |
| Compra con tarjeta                   | Tarjeta −X · Categoría de gasto +X                   | Gasto y deuda a la vez                             |
| Pago de tarjeta                      | Cuenta −X · Tarjeta +X                               | Baja deuda y saldo; **no** crea otro gasto         |
| Abono a deuda (capital C, interés I) | Cuenta −(C+I) · Préstamo +C · Categoría Intereses +I | Capital baja la deuda; interés es gasto financiero |
| Interés o cuota de manejo            | Tarjeta −X · Categoría financiera +X                 | Cargo diferenciado                                 |
| Ajuste de saldo                      | Cuenta ±X · Categoría neutral "Ajustes" ∓X           | Visible y auditable; no es ingreso ni gasto        |
| Aporte a meta                        | Sin asientos (registro en `goalContributions`)       | Aparta dinero sin moverlo ni gastarlo              |

## Reglas obligatorias

1. Una transferencia entre cuentas propias no es ingreso ni gasto.
2. Una compra con tarjeta genera un gasto y una obligación.
3. El pago de la tarjeta disminuye la deuda y el saldo de la cuenta, sin segundo gasto.
4. Un abono a una deuda disminuye el saldo pendiente.
5. Intereses y cargos financieros se registran en categorías propias.
6. Los aportes a metas no duplican dinero ni gastos.
7. Lo programado (`status: scheduled`) y lo futuro (fecha > hoy) no afectan saldos.
8. Editar o eliminar reemplaza los asientos dentro de una transacción atómica; todo se recalcula.
9. Toda escritura deja una entrada en `auditLog` dentro de la misma transacción.
10. Montos en centavos enteros; nunca flotantes.

Reconstrucción:

- Saldo de cuenta = saldo inicial + suma de sus asientos de transacciones ejecutadas con fecha ≤ hoy.
- Deuda de tarjeta = compras + intereses + cargos − pagos (mismo cálculo, con signo invertido).
- Ningún saldo se modifica directamente: se usa un ajuste identificable.

## Reglas de la Fase 2

### Movimientos

- Valor: entero de centavos mayor que cero (en un ajuste, distinto de cero y con signo).
  Máximo 10 billones de pesos.
- Fecha: desde el 01/01/2000 hasta un año después de hoy, y nunca anterior a la fecha del saldo
  inicial de la cuenta. Una fecha futura queda como **programada**: se ve en el historial pero no
  cambia saldos ni totales hasta ese día.
- Ingreso y gasto exigen una categoría activa de su mismo tipo. Si no hay descripción, se usa el
  nombre de la categoría ("Transferencia" o "Ajuste de saldo" en los otros tipos).
- Transferencia: dos cuentas activas distintas. Sin categorías, por eso nunca es ingreso ni gasto.
- El medio de pago solo se guarda en los gastos.
- Las tarjetas y préstamos no se usan en estos formularios (llegan en la Fase 3).
- Editar reemplaza la cabecera y **todos** los asientos en la misma transacción; eliminar borra
  ambos. Duplicar crea un movimiento nuevo con fecha de hoy.

### Ajuste de saldo

El usuario escribe el saldo real; se registra la diferencia (real − saldo en la app) como
transacción `adjustment` contra la categoría neutral "Ajustes de saldo". Si la diferencia es
cero, no se registra nada.

### Cuentas

- Nombre único entre las cuentas activas (sin distinguir mayúsculas).
- La fecha del saldo inicial no puede ser futura ni posterior a un movimiento ya registrado.
- **Archivar** exige saldo en cero y ningún movimiento futuro: una cuenta archivada sale de los
  totales, así que con saldo cambiaría el total sin un movimiento que lo explique.
- **Eliminar** solo se permite sin movimientos; si tiene historial, se archiva.

### Categorías

- Nombre único por tipo entre las activas. Archivar las oculta de los formularios pero el
  historial las conserva. Eliminar solo si no tienen movimientos.
- La categoría neutral "Ajustes de saldo" es del sistema: no se edita, archiva ni elimina.

### Totales del historial

Sobre la lista filtrada: ingresos y gastos ejecutados hasta hoy. Transferencias, ajustes y
movimientos programados no entran en los totales.

## Reglas de la Fase 3

### Tarjetas de crédito

- Una tarjeta es una cuenta de pasivo: su saldo es negativo cuando se debe. La deuda inicial se
  registra como saldo inicial (no es gasto, porque esas compras son anteriores a la app).
- Compra con tarjeta: el gasto cuenta **una sola vez, el día de la compra**, por el total, aunque
  sea a varias cuotas. El pago de la tarjeta mueve dinero de una cuenta a la tarjeta y **no es
  gasto** (caso 20).
- Cuotas: de 1 a 48. Se reparten en partes iguales al centavo; la primera se factura en el corte
  del mismo día de la compra o el siguiente. El plan es informativo y no incluye intereses.
- Intereses y cuota de manejo son gastos cargados a la tarjeta (categorías del sistema
  "Intereses y cargos financieros" y "Cuota de manejo", cambiables).
- Avance en efectivo: sube la deuda y entra a una cuenta; no es ingreso ni gasto.
- Cupo disponible = cupo − deuda (puede ser negativo si se sobregira, y se muestra así).
  Utilización = deuda ÷ cupo, redondeada al entero.
- Corte y pago: si el día no existe en el mes (31 en febrero), se usa el último día del mes.
- Solo se guardan los últimos 4 dígitos, si el usuario quiere. Nunca el número completo ni el CVV.
- Una tarjeta se archiva solo con deuda en cero; se elimina solo si no tiene movimientos.

### Deudas y préstamos

- Una deuda es una cuenta de pasivo. Si ya existía, el saldo pendiente es su saldo inicial (no
  es ingreso). Si es nueva y el dinero entró a una cuenta, se registra un desembolso: la deuda
  sube y la cuenta recibe el dinero, sin contar como ingreso.
- Abono: sale de la cuenta capital + intereses. El capital baja la deuda; los intereses son gasto
  de la categoría elegida (por defecto "Intereses y cargos financieros"). El capital no es gasto.
- Porcentaje pagado = (valor inicial − saldo pendiente) ÷ valor inicial.
- La próxima fecha de pago avanza según la frecuencia (semanal, cada 14 días, quincenal, mensual,
  anual). La fecha estimada de fin, si no se escribe, se calcula con el saldo, la cuota y la próxima fecha (sin
  intereses).

### Presupuestos

- Períodos: mensual (mes calendario), semanal (lunes a domingo) o personalizado (fechas).
- Lo gastado = gastos ejecutados en las categorías del presupuesto dentro del período, **sin
  importar el medio de pago** (incluye compras con tarjeta e intereses). Pagos de tarjeta,
  transferencias y ajustes no cuentan.
- Alertas al 50, 75, 90 y 100 %; el nivel se calcula con enteros (sin errores de redondeo). Con
  90 % o más, el inicio muestra un aviso con texto, no solo con color.
- Una categoría usada en un presupuesto no se puede eliminar (sí archivar).

### Próximos pagos (inicio)

- Cortes y fechas de pago de tarjetas (el pago solo si hay deuda) y cuotas de deudas con próxima
  fecha, dentro de los próximos 30 días. Servicios y suscripciones llegan en la Fase 4.

## Reglas de la Fase 4

### Movimientos programados

- Un programado es una plantilla con frecuencia. Sus fechas futuras se calculan; **no son
  movimientos** y no cambian saldos, ingresos, gastos ni presupuestos.
- Cada fecha que llega queda "Por confirmar". Al confirmarla se crea el movimiento real (con el
  valor real, que puede cambiar) y se avanza a la siguiente fecha. Omitir avanza sin registrar.
  Las fechas se confirman en orden.
- Con "Registrar automáticamente", las fechas vencidas se registran al abrir la app o al cambiar
  el día. Es seguro repetirlo: cada fecha se registra una sola vez (se verifica dentro de la
  misma transacción).
- Confirmar antes de tiempo registra el movimiento con fecha de hoy.
- Frecuencias: semanal, cada 14 días, quincenal (el día de inicio si es ≤ 15 y quince días
  después, o el 15 y el último día del mes), mensual y anual (conservan el día; 31 → último día
  de los meses cortos; 29 de febrero → 28 en años no bisiestos) y cada N días (1–365).
- Editar un programado cambia solo lo que viene; pausarlo detiene las fechas y, al reanudarlo, se
  saltan las que pasaron durante la pausa. Eliminarlo conserva los movimientos ya registrados.
- Eliminar un movimiento que vino de un programado no vuelve a dejar pendiente esa fecha.
- Un abono a deuda programado se registra como capital; si trae intereses, se edita después.
- Una cuenta con programados vigentes no se archiva y una categoría usada en un programado no se
  elimina.

### Suscripciones

- Son programados de gasto con nombre. Cobradas a una cuenta, cada cobro es un gasto; cobradas a
  una tarjeta, cada cobro es una compra con tarjeta (sube la deuda).
- Total mensual = suma de los equivalentes mensuales (anual ÷ 12; semanal × 52 ÷ 12; etc.) de las
  activas. Cancelar detiene los cobros desde hoy; lo ya registrado se conserva.

### Metas de ahorro

- Ahorrado = aportes − retiros. No se puede retirar más de lo ahorrado ni dejar una meta en
  negativo al borrar un aporte.
- Sin cuenta propia, lo ahorrado en metas activas o en pausa se **aparta**: se descuenta del
  dinero disponible (definición de la Fase 0), no del saldo total.
- Con cuenta propia, un aporte puede registrar una transferencia real desde otra cuenta (no es
  ingreso ni gasto). Esa transferencia no se edita desde Movimientos (se borra y se registra de
  nuevo desde la meta) y, si se elimina, también se quita el aporte.
- Avance = ahorrado ÷ objetivo, hacia abajo (no dice 100 % si falta un peso). Ahorro mensual
  necesario = lo que falta ÷ meses hasta la fecha límite (mínimo 1). Fecha estimada = lo que
  falta al ritmo promedio mensual desde el primer aporte.

### "Puedes gastar sin comprometerte"

- Disponible − pagos comprometidos hasta el próximo ingreso programado (ese día incluido). Sin
  ingreso programado, se miran 30 días.
- Compromisos: programados y suscripciones que sacan dinero de cuentas disponibles (también las
  fechas vencidas sin confirmar), el pago de las tarjetas con deuda y las cuotas de las deudas.
  Si ya hay un pago programado para una tarjeta o deuda, no se cuenta dos veces.
- Una compra con tarjeta programada no compromete dinero ese día (se paga con la tarjeta). Una
  transferencia programada compromete dinero solo si va a una cuenta que no es disponible.
- Puede ser negativo: significa que lo comprometido supera el disponible.

## Reglas de la Fase 5 (reportes)

- Solo cuentan los movimientos ejecutados con fecha hasta hoy. Ingresos y gastos salen de los
  asientos de categorías de ingreso y de gasto, igual que en el inicio y el historial:
  transferencias, pagos de tarjeta, capital de deudas, desembolsos y ajustes no son ingresos ni
  gastos. Un abono a deuda cuenta solo por sus intereses.
- Una compra con tarjeta es gasto el día de la compra y se atribuye a la tarjeta (no a la cuenta
  con que después se paga la tarjeta).
- Períodos: mes calendario, año calendario o rango propio. El período anterior tiene la misma
  duración y termina el día antes del inicio.
- Variación = (actual − anterior) ÷ anterior, entera; sin valor anterior no se muestra.
- Tasa de ahorro = (ingresos − gastos) ÷ ingresos, entera; sin ingresos se muestra "—".
- Porcentajes con un decimal. En cada lista suman exactamente 100,0 % (método del mayor
  residuo), por eso un mismo valor puede verse con una décima de diferencia en dos listas
  distintas. La dona muestra las 7 categorías más grandes y el resto en "Otras".
- Gasto diario promedio = gastos ÷ días transcurridos del período; estimado al cierre = promedio
  × días del período. Ambos se redondean a pesos y se presentan como estimación.
- Patrimonio neto en el inicio (1.1.0) = saldo total de las cuentas de dinero activas − deuda de
  tarjetas − deuda de préstamos, hoy. Puede ser negativo.
- Patrimonio neto en reportes = dinero en cuentas (activas o archivadas) − deudas de tarjetas y préstamos, al
  último día de cada mes (u hoy en el mes en curso). Los meses antes de la primera cuenta no se
  muestran.
- Deudas en el período: deuda al día anterior al inicio y al final (u hoy); pagos a tarjetas;
  capital abonado a préstamos; intereses y cargos = categorías "Intereses y cargos financieros" y
  "Cuota de manejo".
- CSV: una fila por movimiento ejecutado del período, separador ";", valores sin miles y con coma
  decimal, fechas DD/MM/AAAA y BOM UTF-8. Un texto que empieza por = + - @ se antepone con un
  apóstrofo para que la hoja de cálculo no lo ejecute como fórmula.

## Reglas de la Fase 6 (copias de seguridad)

- Exportar incluye todos los datos y las preferencias de apariencia. Con contraseña, el archivo
  va cifrado (AES-256-GCM, PBKDF2-SHA-256 con 600 000 iteraciones y sal aleatoria). Mínimo 8
  caracteres; se pide dos veces. **Si se olvida, la copia no se puede abrir.**
- Restaurar **reemplaza** todo lo del teléfono (no combina). Antes se valida todo y se muestra
  lo que trae; nada se escribe hasta confirmar con la casilla "Entiendo…".
- Se rechaza: un archivo que no es de esta app, de una versión más nueva, con huella que no
  coincide (dañado o editado), con registros inválidos o repetidos, movimientos que no suman
  cero o referencias rotas. Los avisos (por ejemplo, un presupuesto con una categoría que ya no
  existe) se muestran pero no bloquean.
- El reemplazo es todo o nada. Después se comprueba que los conteos coincidan con la copia y
  que la verificación de datos pase.
- Restaurar la misma copia varias veces deja exactamente los mismos datos (sin duplicados).
- Antes de restaurar se guarda una copia automática de lo que había; "Deshacer la restauración"
  vuelve a esos datos. Solo se guarda la última.
- Tras restaurar, la fecha de última copia es la de la copia usada.
- Borrar todos los datos exige escribir BORRAR, deja la app como recién instalada (categorías
  por defecto) y elimina también la copia para deshacer. Las preferencias de apariencia se
  conservan.
- Cambiar de teléfono: exportar en el viejo → guardar en iCloud Drive o enviar por AirDrop →
  instalar la app en el nuevo desde Safari → "Restaurar una copia". No hay sincronización
  automática entre dispositivos.

## Redondeo

- Reparto en cuotas: partes iguales; el residuo va a la última cuota (la suma es exacta).
- Tasas: puntos básicos enteros; redondeo al centavo más cercano, las mitades se alejan de cero.

## Definiciones del dashboard (aprobadas en la Fase 0)

| Indicador                      | Definición                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Saldo total                    | Suma de las cuentas de dinero activas                                        |
| Dinero disponible              | Cuentas líquidas menos lo apartado para metas sin cuenta propia              |
| Puedo gastar sin comprometerme | Disponible menos pagos programados hasta el próximo ingreso (Fase 4)         |
| Ingresos / gastos del mes      | Asientos en categorías de ingreso / gasto del mes calendario actual (Bogotá) |
| Ahorro del mes                 | Ingresos − gastos del mes                                                    |
| Deudas                         | Saldo pendiente de tarjetas y de préstamos                                   |
