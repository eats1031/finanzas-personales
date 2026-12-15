# Reglas financieras

Implementación: `src/domain/ledger/summary.ts` (Fase 1). Pruebas: `tests/unit/summary.test.ts`.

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
