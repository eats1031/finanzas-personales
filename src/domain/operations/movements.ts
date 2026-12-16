/**
 * Movimientos: cada uno se convierte en asientos que suman cero (docs/BUSINESS_RULES.md).
 *
 * Fase 2
 *   ingreso             cuenta +X · categoría de ingreso −X
 *   gasto               cuenta −X · categoría de gasto +X
 *   transferencia       origen −X · destino +X                 (no es ingreso ni gasto)
 *   ajuste              cuenta ±X · categoría neutral ∓X        (no es ingreso ni gasto)
 * Fase 3
 *   compra con tarjeta  tarjeta −X · categoría de gasto +X      (gasto + deuda; una sola vez)
 *   intereses / cargo   tarjeta −X · categoría de gasto +X
 *   avance              tarjeta −X · cuenta +X                 (deuda, no es ingreso)
 *   pago de tarjeta     cuenta −X · tarjeta +X                 (baja la deuda; NO es gasto)
 *   abono a deuda       cuenta −(C+I) · préstamo +C · intereses +I
 *   desembolso          préstamo −X · cuenta +X                (deuda, no es ingreso)
 */
import { z } from 'zod/mini';
import type { Account, Category, Id, InstallmentPlan, Posting, Transaction } from '../types';
import { isLiability } from '../types';
import { MAX_ABS_CENTS, negate, type Cents } from '../money/money';
import { isISODate, type ISODate } from '../dates/dates';
import { zodFieldErrors, type FieldErrors, type Result } from '../validation/errors';

export type MovementKind =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'adjustment'
  | 'card_purchase'
  | 'interest'
  | 'fee'
  | 'card_advance'
  | 'card_payment'
  | 'debt_payment'
  | 'loan_disbursement';

export const MOVEMENT_KINDS: readonly MovementKind[] = [
  'income',
  'expense',
  'transfer',
  'adjustment',
  'card_purchase',
  'interest',
  'fee',
  'card_advance',
  'card_payment',
  'debt_payment',
  'loan_disbursement',
];

export const MOVEMENT_KIND_LABELS: Record<MovementKind, string> = {
  income: 'Ingreso',
  expense: 'Gasto',
  transfer: 'Transferencia',
  adjustment: 'Ajuste de saldo',
  card_purchase: 'Compra con tarjeta',
  interest: 'Intereses de tarjeta',
  fee: 'Cargo de tarjeta',
  card_advance: 'Avance',
  card_payment: 'Pago de tarjeta',
  debt_payment: 'Abono a deuda',
  loan_disbursement: 'Desembolso de préstamo',
};

/** Tipos que mueven valor entre dos cuentas (origen → destino) sin ser ingreso ni gasto. */
export const TWO_ACCOUNT_KINDS: ReadonlySet<MovementKind> = new Set([
  'transfer',
  'card_advance',
  'card_payment',
  'debt_payment',
  'loan_disbursement',
]);

/** Tipos que se cargan a una tarjeta con una categoría de gasto. */
export const CARD_CHARGE_KINDS: ReadonlySet<MovementKind> = new Set([
  'card_purchase',
  'interest',
  'fee',
]);

export const PAYMENT_METHODS = {
  cash: 'Efectivo',
  debit: 'Tarjeta débito',
  transfer: 'Transferencia',
  pse: 'PSE',
  qr: 'Código QR',
  other: 'Otro',
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;

export const MAX_INSTALLMENTS = 48;

export interface MovementInput {
  kind: MovementKind;
  date: ISODate;
  /**
   * Positivo. En un ajuste, con signo (+ sube el saldo, − lo baja).
   * En un abono a deuda: el capital (lo que baja la deuda).
   */
  amount: Cents;
  description: string;
  notes?: string;
  /**
   * Cuenta principal: destino (ingreso), origen (gasto, transferencia, pago de tarjeta, abono),
   * la tarjeta (compra, cargo, avance), el préstamo (desembolso) o la cuenta ajustada.
   */
  accountId: Id;
  /** Destino: cuenta (transferencia, avance, desembolso), tarjeta (pago) o préstamo (abono). */
  toAccountId?: Id;
  /** Categoría de ingreso o gasto; en un abono, la categoría de los intereses. */
  categoryId?: Id;
  paymentMethod?: PaymentMethod;
  /** Compra con tarjeta: número de cuotas (1 = una sola cuota). */
  installments?: number;
  /** Abono a deuda: intereses incluidos en el pago, además del capital. */
  interest?: Cents;
  /** Abono a deuda: abono extraordinario (fuera de la cuota). */
  extraPayment?: boolean;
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

const centsSchema = (empty: string) =>
  z.number({ error: empty }).check(
    z.refine(Number.isSafeInteger, 'Escribe un valor válido.'),
    z.refine((v) => Math.abs(v) <= MAX_ABS_CENTS, 'El valor es demasiado grande.'),
  );

const baseSchema = z.object({
  kind: z.enum(MOVEMENT_KINDS as [MovementKind, ...MovementKind[]], {
    error: 'Tipo de movimiento inválido.',
  }),
  date: z
    .string({ error: 'Elige una fecha válida.' })
    .check(z.refine(isISODate, 'Elige una fecha válida.')),
  amount: centsSchema('Escribe el valor.'),
  description: z.string().check(z.trim(), z.maxLength(80, 'Máximo 80 caracteres.')),
  notes: z.optional(z.string().check(z.trim(), z.maxLength(500, 'Máximo 500 caracteres.'))),
  accountId: z.string({ error: 'Elige una cuenta.' }).check(z.minLength(1, 'Elige una cuenta.')),
  toAccountId: z.optional(z.string()),
  categoryId: z.optional(z.string()),
  paymentMethod: z.optional(
    z.enum(Object.keys(PAYMENT_METHODS) as [PaymentMethod, ...PaymentMethod[]]),
  ),
  installments: z.optional(z.number({ error: 'Número de cuotas inválido.' })),
  interest: z.optional(centsSchema('Escribe los intereses.')),
  extraPayment: z.optional(z.boolean()),
});

type Role = 'money' | 'card' | 'loan' | 'any';

/** Qué tipo de cuenta exige cada tipo de movimiento en el origen (`from`) y en el destino (`to`). */
const ROLES: Record<MovementKind, { from: Role; to?: Role }> = {
  income: { from: 'money' },
  expense: { from: 'money' },
  transfer: { from: 'money', to: 'money' },
  adjustment: { from: 'any' },
  card_purchase: { from: 'card' },
  interest: { from: 'card' },
  fee: { from: 'card' },
  card_advance: { from: 'card', to: 'money' },
  card_payment: { from: 'money', to: 'card' },
  debt_payment: { from: 'money', to: 'loan' },
  loan_disbursement: { from: 'loan', to: 'money' },
};

const ROLE_ERRORS: Record<Role, string> = {
  money: 'Elige una cuenta activa.',
  card: 'Elige una tarjeta de crédito activa.',
  loan: 'Elige una deuda activa.',
  any: 'Elige una cuenta activa.',
};

function fits(account: Account | undefined, role: Role): account is Account {
  if (!account || account.status !== 'active') return false;
  if (role === 'any') return true;
  if (role === 'money') return !isLiability(account.kind);
  if (role === 'card') return account.kind === 'credit_card';
  return account.kind === 'loan';
}

/** Cuentas que sirven de origen y de destino para un tipo de movimiento (para formularios). */
export function accountsForKind(
  kind: MovementKind,
  accounts: readonly Account[],
): { from: Account[]; to: Account[] | null } {
  const roles = ROLES[kind];
  return {
    from: accounts.filter((a) => fits(a, roles.from)),
    to: roles.to ? accounts.filter((a) => fits(a, roles.to!)) : null,
  };
}

export function categoryKindOf(kind: MovementKind): 'income' | 'expense' | null {
  if (kind === 'income') return 'income';
  if (kind === 'expense' || CARD_CHARGE_KINDS.has(kind)) return 'expense';
  return null;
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
  const roles = ROLES[v.kind];

  if (v.kind === 'adjustment') {
    if (v.amount === 0) errors.amount = 'El ajuste no cambia el saldo.';
  } else if (v.amount <= 0) {
    errors.amount = 'El valor debe ser mayor que cero.';
  }
  if (v.date < MIN_DATE) errors.date = 'La fecha es demasiado antigua.';
  else if (v.date > maxDate(ctx.today))
    errors.date = 'La fecha no puede ser de más de un año adelante.';

  const from = ctx.accounts.get(v.accountId);
  if (!fits(from, roles.from)) errors.accountId = ROLE_ERRORS[roles.from];
  else if (v.date < from.openingDate)
    errors.date = 'La fecha es anterior a la creación de la cuenta.';

  if (roles.to) {
    const to = v.toAccountId ? ctx.accounts.get(v.toAccountId) : undefined;
    if (!fits(to, roles.to)) {
      errors.toAccountId =
        v.kind === 'transfer' ? 'Elige la cuenta de destino.' : ROLE_ERRORS[roles.to];
    } else if (v.toAccountId === v.accountId) {
      errors.toAccountId = 'El origen y el destino deben ser cuentas distintas.';
    } else if (v.date < to.openingDate) {
      errors.date = 'La fecha es anterior a la creación de la cuenta de destino.';
    }
  }

  let categoryName = '';
  const catKind = categoryKindOf(v.kind);
  const interest = v.kind === 'debt_payment' ? (v.interest ?? 0) : 0;
  if (catKind) {
    const category = v.categoryId ? ctx.categories.get(v.categoryId) : undefined;
    if (!category || category.type !== catKind || category.archived) {
      errors.categoryId = 'Elige una categoría.';
    } else categoryName = category.name;
  }
  if (v.kind === 'debt_payment') {
    if (interest < 0) errors.interest = 'Los intereses no pueden ser negativos.';
    if (interest > 0) {
      const category = v.categoryId ? ctx.categories.get(v.categoryId) : undefined;
      if (!category || category.type !== 'expense' || category.archived) {
        errors.categoryId = 'Elige la categoría de los intereses.';
      }
    }
  }

  let installments = 1;
  if (v.kind === 'card_purchase') {
    installments = v.installments ?? 1;
    if (!Number.isInteger(installments) || installments < 1 || installments > MAX_INSTALLMENTS) {
      errors.installments = `Elige entre 1 y ${MAX_INSTALLMENTS} cuotas.`;
    }
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const fallback = categoryName || MOVEMENT_KIND_LABELS[v.kind];
  const value: MovementInput = {
    kind: v.kind,
    date: v.date,
    amount: v.amount,
    description: v.description || fallback,
    accountId: v.accountId,
    ...(v.notes ? { notes: v.notes } : {}),
    ...(roles.to && v.toAccountId ? { toAccountId: v.toAccountId } : {}),
    ...(catKind && v.categoryId ? { categoryId: v.categoryId } : {}),
    ...(v.kind === 'debt_payment' && interest > 0 && v.categoryId
      ? { categoryId: v.categoryId, interest }
      : {}),
    ...(v.kind === 'debt_payment' && v.extraPayment ? { extraPayment: true } : {}),
    ...(v.kind === 'expense' && v.paymentMethod ? { paymentMethod: v.paymentMethod } : {}),
    ...(v.kind === 'card_purchase' ? { installments } : {}),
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
  const from = { accountId: input.accountId };
  const to = { accountId: input.toAccountId! };
  const cat = { categoryId: input.categoryId! };
  switch (input.kind) {
    case 'income':
      return [line(x, from), line(negate(x), cat)];
    case 'expense':
    case 'card_purchase':
    case 'interest':
    case 'fee':
      return [line(negate(x), from), line(x, cat)];
    case 'transfer':
    case 'card_advance':
    case 'card_payment':
    case 'loan_disbursement':
      return [line(negate(x), from), line(x, to)];
    case 'debt_payment': {
      const interest = input.interest ?? 0;
      const lines = [line(negate(x + interest), from), line(x, to)];
      if (interest > 0) lines.push(line(interest, cat));
      return lines;
    }
    case 'adjustment':
      return [line(x, from), line(negate(x), { categoryId: adjustmentCategoryId })];
  }
}

/** Reconstruye el formulario de un movimiento guardado (para editar o duplicar). */
export function movementFromLedger(
  tx: Transaction,
  postings: readonly Posting[],
  plan?: InstallmentPlan,
): MovementInput {
  if (!isMovementKind(tx.kind)) throw new Error(`Tipo de movimiento desconocido: ${tx.kind}`);
  const kind = tx.kind;
  const accountLines = postings.filter((p) => p.accountId);
  const categoryLine = postings.find((p) => p.categoryId);
  const base = {
    kind,
    date: tx.date,
    description: tx.description,
    ...(tx.notes ? { notes: tx.notes } : {}),
  };

  if (TWO_ACCOUNT_KINDS.has(kind)) {
    const out = accountLines.find((p) => p.amount < 0)!;
    const into = accountLines.find((p) => p.amount > 0)!;
    return {
      ...base,
      amount: into.amount,
      accountId: out.accountId!,
      toAccountId: into.accountId!,
      ...(kind === 'debt_payment' && categoryLine
        ? { interest: categoryLine.amount, categoryId: categoryLine.categoryId! }
        : {}),
      ...(kind === 'debt_payment' && tx.extraPayment ? { extraPayment: true } : {}),
    };
  }
  const main = accountLines[0]!;
  switch (kind) {
    case 'income':
      return {
        ...base,
        amount: main.amount,
        accountId: main.accountId!,
        categoryId: categoryLine?.categoryId,
      };
    case 'adjustment':
      return { ...base, amount: main.amount, accountId: main.accountId! };
    default:
      return {
        ...base,
        amount: -main.amount,
        accountId: main.accountId!,
        categoryId: categoryLine?.categoryId,
        ...(tx.paymentMethod ? { paymentMethod: tx.paymentMethod as PaymentMethod } : {}),
        ...(kind === 'card_purchase' ? { installments: plan?.installments ?? 1 } : {}),
      };
  }
}

export function isMovementKind(kind: Transaction['kind']): kind is MovementKind {
  return (MOVEMENT_KINDS as readonly string[]).includes(kind);
}

/** Compatibilidad: en la Fase 2 solo se editaban estos tipos; desde la Fase 3, todos. */
export const isPhase2Kind = isMovementKind;
