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
