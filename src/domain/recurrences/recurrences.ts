/**
 * Movimientos programados (Fase 4). Una recurrencia es una plantilla de movimiento con una
 * frecuencia. Sus ocurrencias futuras se calculan, no se guardan: por eso lo programado no
 * altera saldos. Cada ocurrencia se convierte en un movimiento real solo al confirmarla (o al
 * llegar su fecha, si el usuario eligió el registro automático), y entonces avanza `nextDate`.
 */
import type { Frequency, Recurrence } from '../types';
import type { Cents } from '../money/money';
import { addDays, addMonths, dateWithDay, isISODate, type ISODate } from '../dates/dates';
import {
  maxDate,
  validateMovement,
  MOVEMENT_KIND_LABELS,
  type MovementContext,
  type MovementInput,
  type MovementKind,
  type PaymentMethod,
} from '../operations/movements';
import type { FieldErrors, Result } from '../validation/errors';

export const RECURRING_KINDS = [
  'expense',
  'income',
  'transfer',
  'card_purchase',
  'card_payment',
  'debt_payment',
] as const satisfies readonly MovementKind[];
export type RecurringKind = (typeof RECURRING_KINDS)[number];

export function isRecurringKind(kind: string): kind is RecurringKind {
  return (RECURRING_KINDS as readonly string[]).includes(kind);
}

export const FREQUENCY_TEXT: Record<Frequency, string> = {
  weekly: 'Cada semana',
  biweekly: 'Cada 14 días',
  semimonthly: 'Quincenal (dos veces al mes)',
  monthly: 'Cada mes',
  yearly: 'Cada año',
  custom: 'Cada cierto número de días',
};

export const MAX_INTERVAL_DAYS = 365;
/** Tope de ocurrencias por cálculo: evita bucles con datos dañados. */
const MAX_STEPS = 1000;

type Schedule = Pick<Recurrence, 'frequency' | 'intervalDays' | 'startDate'>;

/** La ocurrencia siguiente a `date` (que debe ser una ocurrencia de la serie). */
export function nextOccurrence(rec: Schedule, date: ISODate): ISODate {
  const anchor = Number(rec.startDate.slice(8, 10));
  switch (rec.frequency) {
    case 'weekly':
      return addDays(date, 7);
    case 'biweekly':
      return addDays(date, 14);
    case 'monthly':
      return addMonths(date, 1, anchor);
    case 'yearly':
      return addMonths(date, 12, anchor);
    case 'custom':
      return addDays(date, Math.max(1, rec.intervalDays ?? 1));
    case 'semimonthly': {
      // Dos fechas por mes: el día ancla (1–15) y quince días después (o fin de mes).
      const first = anchor > 15 ? anchor - 15 : anchor;
      const y = Number(date.slice(0, 4));
      const m = Number(date.slice(5, 7));
      const second = dateWithDay(y, m, first + 15);
      if (second > date) {
        const firstThisMonth = dateWithDay(y, m, first);
        return firstThisMonth > date ? firstThisMonth : second;
      }
      return dateWithDay(y, m + 1, first);
    }
  }
}

/** Ocurrencias pendientes (desde `nextDate`) hasta `to`, respetando la fecha final. */
export function occurrencesUntil(rec: Recurrence, to: ISODate, max = MAX_STEPS): ISODate[] {
  if (rec.paused) return [];
  const out: ISODate[] = [];
  let date = rec.nextDate;
  for (let i = 0; i < max && date <= to && (!rec.endDate || date <= rec.endDate); i++) {
    out.push(date);
    date = nextOccurrence(rec, date);
  }
  return out;
}

/** Ocurrencias con fecha ≤ hoy aún sin confirmar ni omitir. */
export function dueOccurrences(rec: Recurrence, today: ISODate): ISODate[] {
  return occurrencesUntil(rec, today);
}

export function isFinished(rec: Recurrence): boolean {
  return !!rec.endDate && rec.nextDate > rec.endDate;
}

/** Estado legible: activa, pausada o terminada. */
export function recurrenceState(rec: Recurrence): 'active' | 'paused' | 'finished' {
  if (isFinished(rec)) return 'finished';
  return rec.paused ? 'paused' : 'active';
}

/** Cuántas veces ocurre al año (para costos anuales y mensuales equivalentes). */
export function timesPerYear(frequency: Frequency, intervalDays?: number): number {
  switch (frequency) {
    case 'weekly':
      return 52;
    case 'biweekly':
      return 26;
    case 'semimonthly':
      return 24;
    case 'monthly':
      return 12;
    case 'yearly':
      return 1;
    case 'custom':
      return 365 / Math.max(1, intervalDays ?? 1);
  }
}

export function annualCost(amount: Cents, frequency: Frequency, intervalDays?: number): Cents {
  return Math.round(amount * timesPerYear(frequency, intervalDays));
}

/** Equivalente mensual (anual ÷ 12), redondeado al centavo. */
export function monthlyEquivalent(
  amount: Cents,
  frequency: Frequency,
  intervalDays?: number,
): Cents {
  return Math.round((amount * timesPerYear(frequency, intervalDays)) / 12);
}

export interface RecurrenceInput {
  kind: RecurringKind;
  description: string;
  amount: Cents;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  paymentMethod?: PaymentMethod;
  frequency: Frequency;
  intervalDays?: number;
  startDate: ISODate;
  endDate?: ISODate;
  autoConfirm: boolean;
}

/** El movimiento que produce una ocurrencia. */
export function templateMovement(
  t: Recurrence['template'],
  date: ISODate,
  amount: Cents = t.amount,
): MovementInput {
  return {
    kind: t.kind as MovementKind,
    date,
    amount,
    description: t.description,
    accountId: t.accountId ?? '',
    ...(t.toAccountId ? { toAccountId: t.toAccountId } : {}),
    ...(t.categoryId ? { categoryId: t.categoryId } : {}),
    ...(t.paymentMethod ? { paymentMethod: t.paymentMethod as PaymentMethod } : {}),
  };
}

/**
 * Valida una recurrencia. La plantilla se valida con las mismas reglas que un movimiento
 * (cuentas, categorías y valor), usando la fecha de inicio.
 */
export function validateRecurrence(
  input: RecurrenceInput,
  ctx: MovementContext,
): Result<RecurrenceInput> {
  const errors: FieldErrors = {};
  if (!isRecurringKind(input.kind)) errors.kind = 'Este tipo de movimiento no se puede programar.';
  if (!Object.hasOwn(FREQUENCY_TEXT, input.frequency)) errors.frequency = 'Elige la frecuencia.';
  if (input.frequency === 'custom') {
    const n = input.intervalDays;
    if (!Number.isInteger(n) || n! < 1 || n! > MAX_INTERVAL_DAYS) {
      errors.intervalDays = `Escribe un número de días entre 1 y ${MAX_INTERVAL_DAYS}.`;
    }
  }
  if (!isISODate(input.startDate)) errors.startDate = 'Elige una fecha válida.';
  else if (input.startDate > maxDate(ctx.today))
    errors.startDate = 'La fecha no puede ser de más de un año adelante.';
  if (input.endDate !== undefined) {
    if (!isISODate(input.endDate)) errors.endDate = 'Elige una fecha válida.';
    else if (isISODate(input.startDate) && input.endDate < input.startDate)
      errors.endDate = 'La fecha final es anterior al inicio.';
  }
  if (errors.kind) return { ok: false, errors };

  const movement = validateMovement(
    templateMovement(
      {
        kind: input.kind,
        description: input.description,
        amount: input.amount,
        accountId: input.accountId,
        ...(input.toAccountId ? { toAccountId: input.toAccountId } : {}),
        ...(input.categoryId ? { categoryId: input.categoryId } : {}),
        ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
      },
      isISODate(input.startDate) ? input.startDate : ctx.today,
    ),
    // La fecha de inicio puede ser anterior a hoy; solo se validan cuentas y categorías.
    { ...ctx, today: ctx.today > input.startDate ? ctx.today : input.startDate },
  );
  if (!movement.ok) {
    for (const [field, message] of Object.entries(movement.errors)) {
      const key = field === 'date' ? 'startDate' : field;
      errors[key] ??= message;
    }
  }
  if (Object.keys(errors).length || !movement.ok) return { ok: false, errors };

  const m = movement.value;
  return {
    ok: true,
    value: {
      kind: input.kind,
      description: m.description,
      amount: m.amount,
      accountId: m.accountId,
      ...(m.toAccountId ? { toAccountId: m.toAccountId } : {}),
      ...(m.categoryId ? { categoryId: m.categoryId } : {}),
      ...(m.paymentMethod ? { paymentMethod: m.paymentMethod } : {}),
      frequency: input.frequency,
      ...(input.frequency === 'custom' ? { intervalDays: input.intervalDays! } : {}),
      startDate: input.startDate,
      ...(input.endDate ? { endDate: input.endDate } : {}),
      autoConfirm: !!input.autoConfirm,
    },
  };
}

/** Texto corto de la frecuencia: "Cada mes", "Cada 10 días". */
export function frequencyText(rec: Pick<Recurrence, 'frequency' | 'intervalDays'>): string {
  if (rec.frequency === 'custom') {
    const n = rec.intervalDays ?? 1;
    return n === 1 ? 'Cada día' : `Cada ${n} días`;
  }
  return FREQUENCY_TEXT[rec.frequency];
}

export function recurrenceTitle(rec: Recurrence): string {
  return rec.template.description || MOVEMENT_KIND_LABELS[rec.template.kind as MovementKind];
}
