/**
 * Movimientos del núcleo financiero (Fase 2): ingreso, gasto, transferencia y ajuste de saldo.
 *
 * Cada movimiento se convierte en asientos que suman cero (docs/BUSINESS_RULES.md):
 *   ingreso        cuenta +X · categoría de ingreso −X
 *   gasto          cuenta −X · categoría de gasto +X
 *   transferencia  origen −X · destino +X            (sin categorías: no es ingreso ni gasto)
 *   ajuste         cuenta ±X · categoría neutral ∓X  (no es ingreso ni gasto)
 */
import { z } from 'zod/mini';
import type { Account, Category, Id, Posting, Transaction } from '../types';
import { isLiability } from '../types';
import { MAX_ABS_CENTS, negate, type Cents } from '../money/money';
import { isISODate, type ISODate } from '../dates/dates';
import { zodFieldErrors, type FieldErrors, type Result } from '../validation/errors';

export type MovementKind = 'income' | 'expense' | 'transfer' | 'adjustment';

export const MOVEMENT_KIND_LABELS: Record<MovementKind, string> = {
  income: 'Ingreso',
  expense: 'Gasto',
  transfer: 'Transferencia',
  adjustment: 'Ajuste de saldo',
};

export const PAYMENT_METHODS = {
  cash: 'Efectivo',
  debit: 'Tarjeta débito',
  transfer: 'Transferencia',
  pse: 'PSE',
  qr: 'Código QR',
  other: 'Otro',
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;

export interface MovementInput {
  kind: MovementKind;
  date: ISODate;
  /** Positivo. En un ajuste, con signo: + sube el saldo, − lo baja. */
  amount: Cents;
  description: string;
  notes?: string;
  /** Cuenta destino (ingreso), origen (gasto, transferencia) o ajustada (ajuste). */
  accountId: Id;
  /** Cuenta destino de una transferencia. */
  toAccountId?: Id;
  /** Categoría de un ingreso o gasto. */
  categoryId?: Id;
  paymentMethod?: PaymentMethod;
}

export interface MovementContext {
  accounts: ReadonlyMap<Id, Account>;
  categories: ReadonlyMap<Id, Category>;
  today: ISODate;
  /** Id de la categoría neutral "Ajustes de saldo". */
  adjustmentCategoryId: Id;
}

/** Fechas aceptadas: desde el año 2000 hasta un año después de hoy. */
export const MIN_DATE = '2000-01-01';
export function maxDate(today: ISODate): ISODate {
  return `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`.replace('-02-29', '-02-28');
}

const baseSchema = z.object({
  kind: z.enum(['income', 'expense', 'transfer', 'adjustment']),
  date: z
    .string({ error: 'Elige una fecha válida.' })
    .check(z.refine(isISODate, 'Elige una fecha válida.')),
  amount: z.number({ error: 'Escribe el valor.' }).check(
    z.refine(Number.isSafeInteger, 'Escribe un valor válido.'),
    z.refine((v) => Math.abs(v) <= MAX_ABS_CENTS, 'El valor es demasiado grande.'),
  ),
  description: z.string().check(z.trim(), z.maxLength(80, 'Máximo 80 caracteres.')),
  notes: z.optional(z.string().check(z.trim(), z.maxLength(500, 'Máximo 500 caracteres.'))),
  accountId: z.string({ error: 'Elige una cuenta.' }).check(z.minLength(1, 'Elige una cuenta.')),
  toAccountId: z.optional(z.string()),
  categoryId: z.optional(z.string()),
  paymentMethod: z.optional(
    z.enum(Object.keys(PAYMENT_METHODS) as [PaymentMethod, ...PaymentMethod[]]),
  ),
});

function usableAccount(account: Account | undefined): boolean {
  return !!account && account.status === 'active' && !isLiability(account.kind);
}

/** Valida y normaliza un movimiento. Los mensajes están listos para el formulario. */
export function validateMovement(
  input: MovementInput,
  ctx: MovementContext,
): Result<MovementInput> {
  const parsed = baseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: zodFieldErrors(parsed.error) };
  const v = parsed.data;
  const errors: FieldErrors = {};

  if (v.kind === 'adjustment') {
    if (v.amount === 0) errors.amount = 'El ajuste no cambia el saldo.';
  } else if (v.amount <= 0) {
    errors.amount = 'El valor debe ser mayor que cero.';
  }
  if (v.date < MIN_DATE) errors.date = 'La fecha es demasiado antigua.';
  else if (v.date > maxDate(ctx.today))
    errors.date = 'La fecha no puede ser de más de un año adelante.';

  const account = ctx.accounts.get(v.accountId);
  if (!usableAccount(account)) errors.accountId = 'Elige una cuenta activa.';
  else if (account && v.date < account.openingDate)
    errors.date = 'La fecha es anterior a la creación de la cuenta.';

  let categoryName = '';
  if (v.kind === 'income' || v.kind === 'expense') {
    const category = v.categoryId ? ctx.categories.get(v.categoryId) : undefined;
    if (!category || category.type !== v.kind || category.archived) {
      errors.categoryId = 'Elige una categoría.';
    } else categoryName = category.name;
  }

  if (v.kind === 'transfer') {
    const to = v.toAccountId ? ctx.accounts.get(v.toAccountId) : undefined;
    if (!usableAccount(to)) errors.toAccountId = 'Elige la cuenta de destino.';
    else if (v.toAccountId === v.accountId)
      errors.toAccountId = 'El origen y el destino deben ser cuentas distintas.';
    else if (to && v.date < to.openingDate)
      errors.date = 'La fecha es anterior a la creación de la cuenta de destino.';
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const fallback =
    v.kind === 'transfer'
      ? 'Transferencia'
      : v.kind === 'adjustment'
        ? 'Ajuste de saldo'
        : categoryName;
  const value: MovementInput = {
    kind: v.kind,
    date: v.date,
    amount: v.amount,
    description: v.description || fallback,
    accountId: v.accountId,
    ...(v.notes ? { notes: v.notes } : {}),
    ...(v.kind === 'transfer' && v.toAccountId ? { toAccountId: v.toAccountId } : {}),
    ...((v.kind === 'income' || v.kind === 'expense') && v.categoryId
      ? { categoryId: v.categoryId }
      : {}),
    ...(v.kind === 'expense' && v.paymentMethod ? { paymentMethod: v.paymentMethod } : {}),
  };
  return { ok: true, value };
}

/** Asientos de un movimiento ya validado. Siempre suman cero. */
export function buildPostings(
  input: MovementInput,
  transactionId: Id,
  adjustmentCategoryId: Id,
  newId: () => Id,
): Posting[] {
  const line = (amount: Cents, ref: { accountId?: Id; categoryId?: Id }): Posting => ({
    id: newId(),
    transactionId,
    ...ref,
    amount,
  });
  const x = input.amount;
  switch (input.kind) {
    case 'income':
      return [
        line(x, { accountId: input.accountId }),
        line(negate(x), { categoryId: input.categoryId! }),
      ];
    case 'expense':
      return [
        line(negate(x), { accountId: input.accountId }),
        line(x, { categoryId: input.categoryId! }),
      ];
    case 'transfer':
      return [
        line(negate(x), { accountId: input.accountId }),
        line(x, { accountId: input.toAccountId! }),
      ];
    case 'adjustment':
      return [
        line(x, { accountId: input.accountId }),
        line(negate(x), { categoryId: adjustmentCategoryId }),
      ];
  }
}

/** Reconstruye el formulario de un movimiento guardado (para editar o duplicar). */
export function movementFromLedger(tx: Transaction, postings: readonly Posting[]): MovementInput {
  const accountLines = postings.filter((p) => p.accountId);
  const categoryLine = postings.find((p) => p.categoryId);
  const base = {
    date: tx.date,
    description: tx.description,
    ...(tx.notes ? { notes: tx.notes } : {}),
  };
  switch (tx.kind) {
    case 'income': {
      const acc = accountLines[0]!;
      return {
        ...base,
        kind: 'income',
        amount: acc.amount,
        accountId: acc.accountId!,
        categoryId: categoryLine?.categoryId,
      };
    }
    case 'expense': {
      const acc = accountLines[0]!;
      return {
        ...base,
        kind: 'expense',
        amount: -acc.amount,
        accountId: acc.accountId!,
        categoryId: categoryLine?.categoryId,
        ...(tx.paymentMethod ? { paymentMethod: tx.paymentMethod as PaymentMethod } : {}),
      };
    }
    case 'transfer': {
      const from = accountLines.find((p) => p.amount < 0)!;
      const to = accountLines.find((p) => p.amount > 0)!;
      return {
        ...base,
        kind: 'transfer',
        amount: to.amount,
        accountId: from.accountId!,
        toAccountId: to.accountId!,
      };
    }
    case 'adjustment': {
      const acc = accountLines[0]!;
      return { ...base, kind: 'adjustment', amount: acc.amount, accountId: acc.accountId! };
    }
    default:
      throw new Error(`Este tipo de movimiento se gestiona en otra fase: ${tx.kind}`);
  }
}

export function isPhase2Kind(kind: Transaction['kind']): kind is MovementKind {
  return kind === 'income' || kind === 'expense' || kind === 'transfer' || kind === 'adjustment';
}
