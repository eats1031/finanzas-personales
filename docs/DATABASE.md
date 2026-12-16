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

## Valores usados desde la Fase 2

- `transactions.kind`: `income`, `expense`, `transfer`, `adjustment` (los de tarjetas y deudas
  llegan en la Fase 3).
- `transactions.paymentMethod` (solo gastos): `cash`, `debit`, `transfer`, `pse`, `qr`, `other`.
- `transactions.status`: siempre `executed` en la Fase 2. Una fecha futura no afecta saldos hasta
  ese día; los movimientos `scheduled` llegan con las recurrencias (Fase 4).
- `meta.lastBackupAt`: se actualiza al exportar una copia.

Sin cambios de esquema: la Fase 2 sigue en la **v1**.

## Valores usados desde la Fase 3

- Nuevos `transactions.kind`: `card_purchase`, `card_payment`, `card_interest`, `card_fee`,
  `card_advance`, `debt_payment` y `loan_disbursement`. Cada uno guarda asientos que suman cero:

  | Tipo               | Asientos                                                            |
  | ------------------ | ------------------------------------------------------------------- |
  | Compra con tarjeta | tarjeta −valor · categoría de gasto +valor                          |
  | Intereses / manejo | tarjeta −valor · categoría de gasto +valor                          |
  | Avance             | tarjeta −valor · cuenta +valor                                      |
  | Pago de tarjeta    | cuenta −valor · tarjeta +valor (sin categoría: no es gasto)         |
  | Abono a deuda      | cuenta −(capital+intereses) · deuda +capital · categoría +intereses |
  | Desembolso         | deuda −valor · cuenta +valor (no es ingreso)                        |

- `transactions.extraPayment` (opcional): abono extraordinario.
- `cardDetails`: cupo, día de corte, día límite, últimos 4 dígitos opcionales, tasa en puntos
  básicos y cuota de manejo. La deuda inicial es el saldo inicial negativo de la cuenta tarjeta.
- `debtDetails`: `debtType`, acreedor, valor inicial, cuota, frecuencia, próxima fecha, tasa y
  fecha estimada de fin. El saldo pendiente es el saldo de la cuenta de la deuda (negativo).
- `installmentPlans`: una por compra a más de una cuota, con el calendario de cuotas por corte.
  Se regenera al editar la compra y se borra con ella.
- `budgets`: período (`monthly`, `weekly`, `custom`), valor, categorías y umbrales de alerta.

Sin cambios de esquema: la Fase 3 sigue en la **v1** (los almacenes ya existían desde la Fase 1).

## Valores usados desde la Fase 4

- `recurrences`: plantilla del movimiento (tipo, valor, cuentas, categoría, descripción),
  frecuencia (`weekly`, `biweekly`, `semimonthly`, `monthly`, `yearly`, `custom` con
  `intervalDays`), `startDate`, `endDate` opcional, `nextDate` (la próxima fecha sin confirmar
  ni omitir), `autoConfirm` y `paused` (nuevo campo opcional). Las fechas futuras **no se
  guardan**: se calculan. Por eso lo programado no altera saldos.
- `transactions.recurrenceId` y `transactions.occurrenceDate` (nuevo, opcional): el movimiento
  que confirmó esa fecha del programado.
- `subscriptions`: nombre, programado asociado y estado (`active`, `cancelled`). Cancelar pone
  la fecha final del programado en el día anterior.
- `goals`: nombre, objetivo, fecha límite, cuenta propia opcional, estado (`active`, `paused`,
  `completed`, `cancelled`).
- `goalContributions`: fecha, valor con signo (aporte +, retiro −) y `transactionId` cuando el
  aporte se hizo con una transferencia real.

Sin cambios de esquema: la Fase 4 sigue en la **v1**. Los campos nuevos son opcionales y los
almacenes ya existían; un respaldo de la Fase 3 sigue siendo válido.

## Formato del archivo de respaldo (v1)

```json
{
  "format": "finanzas-personales.respaldo",
  "formatVersion": 1,
  "schemaVersion": 1,
  "appVersion": "0.2.0",
  "exportedAt": "2026-12-15T05:00:00.000Z",
  "timeZone": "America/Bogota",
  "counts": { "accounts": 2, "transactions": 10, "...": 0 },
  "checksum": "sha256-…",
  "data": { "accounts": [], "auditLog": [], "...": [] },
  "preferences": { "theme": "auto", "hideAmounts": false }
}
```

`checksum` es el SHA-256 de `JSON.stringify(data)`, con los almacenes en orden alfabético y los
registros ordenados por id. Permite detectar un archivo dañado o editado (se verifica al
restaurar, Fase 6). Nombre del archivo: `finanzas-respaldo-AAAA-MM-DD.json` (el `.gitignore` y
la CI impiden subirlo al repositorio).

### Copia cifrada (Fase 6)

```json
{
  "format": "finanzas-personales.respaldo-cifrado",
  "formatVersion": 1,
  "exportedAt": "2026-12-16T14:00:00.000Z",
  "kdf": {
    "name": "PBKDF2",
    "hash": "SHA-256",
    "iterations": 600000,
    "salt": "<base64, 16 bytes>"
  },
  "cipher": { "name": "AES-GCM", "iv": "<base64, 12 bytes>" },
  "data": "<base64: la copia normal en JSON, cifrada>"
}
```

Nombre: `finanzas-respaldo-AAAA-MM-DD.cifrado.json`. Solo `exportedAt` va sin cifrar (para
mostrar la fecha antes de pedir la contraseña).

### Restaurar (Fase 6)

- Se restauran todos los almacenes de la copia excepto `meta`: de este teléfono se conservan
  `installId` y `createdAt`; `lastBackupAt` toma la fecha de la copia y se agrega `restoredAt`.
- El historial de cambios (`auditLog`) de la copia se conserva y se le suma una entrada
  `restore`.
- Antes de reemplazar, la copia de lo que había se guarda en una base aparte,
  `finanzas-personales-deshacer` (un solo registro, el último). No se incluye en las
  exportaciones y se borra al deshacer o al borrar todos los datos.
- Copias de una versión de esquema anterior pasan por `src/backup/migrate.ts` (un paso puro por
  versión); hoy no hay pasos porque solo existe la v1.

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

## Fase 5

Sin cambios de esquema ni de datos: los reportes solo leen. Siguen en la **v1**.
