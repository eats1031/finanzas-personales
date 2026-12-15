# Base de datos

IndexedDB, base `finanzas-personales`, gestionada con Dexie. **Esquema v1.**

Convenciones:

- Montos: enteros en **centavos** (`$ 45.320,50` → `4532050`).
- Fechas: texto `AAAA-MM-DD` en hora de Bogotá. Marcas de auditoría: ISO UTC completo.
- Identificadores: UUID v4 (`crypto.randomUUID()`).
- Tasas: enteros en puntos básicos (2,15 % → `215`).

## Almacenes (v1)

| Almacén             | Clave / índices                                                          | Contenido                                                  |
| ------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `meta`              | `key`                                                                    | `schemaVersion`, `installId`, `createdAt`, `lastBackupAt`  |
| `accounts`          | `id`, kind, status, order                                                | Cuentas de dinero y de deuda                               |
| `cardDetails`       | `accountId`                                                              | Cupo, día de corte y de pago, últimos 4 dígitos opcionales |
| `debtDetails`       | `accountId`                                                              | Acreedor, capital, cuota, frecuencia                       |
| `categories`        | `id`, type, parentId, systemKey, archived, order                         | Categorías de ingreso, gasto y sistema                     |
| `transactions`      | `id`, date, kind, status, recurrenceId, installmentPlanId, [status+date] | Cabecera de cada operación                                 |
| `postings`          | `id`, transactionId, accountId, categoryId                               | Asientos (suman cero por transacción)                      |
| `installmentPlans`  | `id`, transactionId                                                      | Compras diferidas a cuotas                                 |
| `recurrences`       | `id`, nextDate                                                           | Reglas de recurrencia                                      |
| `subscriptions`     | `id`, recurrenceId, status                                               | Suscripciones                                              |
| `budgets`           | `id`, period, startDate                                                  | Presupuestos                                               |
| `goals`             | `id`, status                                                             | Metas de ahorro                                            |
| `goalContributions` | `id`, goalId, date                                                       | Aportes y retiros de metas                                 |
| `auditLog`          | `id`, at, entity, entityId                                               | Registro de cambios                                        |

Los tipos completos están en `src/domain/types.ts`.

### Tipos de cuenta

`savings`, `checking`, `cash`, `wallet` (Nequi, Daviplata…), `other` = dinero ·
`credit_card`, `loan` = deuda (saldo negativo = se debe).

### Tipos de categoría

`income`, `expense` y `neutral`. Las neutrales (por ejemplo, "Ajustes de saldo") cambian saldos
sin contar como ingreso ni gasto.

## Datos iniciales

Al crear la base por primera vez (evento `populate`) se registran los metadatos y
27 categorías: 12 de ingreso (Salario, Pago quincenal, Bonificaciones, Auxilio de transporte,
Horas extras, Comisiones, Prima de servicios, Cesantías, Intereses de cesantías, Vacaciones,
Rendimientos, Otros ingresos), 14 de gasto y 1 neutral. Todas personalizables desde la Fase 2.

## Datos que nunca se guardan

Credenciales bancarias, números completos de tarjeta, CVV. De una tarjeta solo se admiten los
últimos cuatro dígitos, de forma opcional.

## Versiones y migraciones

- Nunca se modifica una versión publicada. Un cambio crea `version(n + 1)` con su `upgrade`
  en `src/data/migrations/` y su prueba.
- Al abrir, si `meta.schemaVersion` es mayor que la versión que conoce la app, la app
  **no** usa la base y pide recargar (protección contra una versión vieja en caché).

| Versión | Fase | Cambio          |
| ------- | ---- | --------------- |
| 1       | 1    | Esquema inicial |
