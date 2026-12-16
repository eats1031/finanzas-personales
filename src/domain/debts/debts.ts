/**
 * Deudas y préstamos (Fase 3): validación, próximas fechas de pago, progreso y fecha estimada de
 * finalización. El saldo pendiente se reconstruye desde los asientos (saldo negativo = deuda).
 */
import { z } from 'zod/mini';
import type { Account, DebtDetails, DebtType, Frequency } from '../types';
import { isCents, MAX_ABS_CENTS, type Cents } from '../money/money';
import { addDays, addMonths, dateWithDay, isISODate, type ISODate } from '../dates/dates';
import { zodFieldErrors, type Result } from '../validation/errors';

export const DEBT_TYPE_LABELS: Record<DebtType, string> = {
  bank_loan: 'Préstamo bancario',
  personal_loan: 'Préstamo personal',
  third_party: 'Deuda con un tercero',
  financed_purchase: 'Compra financiada',
  other: 'Otra obligación',
};

export type DebtFrequency = Exclude<Frequency, 'custom'>;

export const FREQUENCY_LABELS: Record<DebtFrequency, string> = {
  weekly: 'Semanal',
  biweekly: 'Cada 14 días',
  semimonthly: 'Quincenal',
  monthly: 'Mensual',
  yearly: 'Anual',
};

export interface DebtInput {
  name: string;
  debtType: DebtType;
  creditor: string;
  /** Valor inicial del préstamo o de la deuda. */
  principal: Cents;
  /** Saldo pendiente al empezar a usar la app (positivo = se debe). */
  pending: Cents;
  openingDate: ISODate;
  installment?: Cents;
  frequency: DebtFrequency;
  /** Próxima fecha de pago (sirve de ancla para calcular las siguientes). */
  nextDueDate?: ISODate;
  rateBp?: number;
  estimatedEnd?: ISODate;
  /** Si el dinero del préstamo entró a una cuenta propia: se registra el desembolso. */
  disbursementAccountId?: string;
}

const money = (msg: string) =>
  z.number({ error: msg }).check(z.refine((v) => isCents(v) && v >= 0 && v <= MAX_ABS_CENTS, msg));
const isoDate = z
  .string({ error: 'Elige una fecha válida.' })
  .check(z.refine(isISODate, 'Elige una fecha válida.'));

const schema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Escribe un nombre.'),
      z.maxLength(40, 'Máximo 40 caracteres.'),
    ),
  debtType: z.enum(Object.keys(DEBT_TYPE_LABELS) as [DebtType, ...DebtType[]], {
    error: 'Elige el tipo de deuda.',
  }),
  creditor: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Escribe a quién le debes.'),
      z.maxLength(60, 'Máximo 60 caracteres.'),
    ),
  principal: money('Escribe el valor inicial.'),
  pending: money('Escribe el saldo pendiente (puede ser 0).'),
  openingDate: isoDate,
  installment: z.optional(money('Escribe una cuota válida.')),
  frequency: z.enum(Object.keys(FREQUENCY_LABELS) as [DebtFrequency, ...DebtFrequency[]], {
    error: 'Elige la frecuencia.',
  }),
  nextDueDate: z.optional(isoDate),
  rateBp: z.optional(
    z
      .number()
      .check(
        z.refine(
          (v) => Number.isInteger(v) && v >= 0 && v <= 20_000,
          'La tasa debe estar entre 0 % y 200 %.',
        ),
      ),
  ),
  estimatedEnd: z.optional(isoDate),
  disbursementAccountId: z.optional(z.string()),
});

export function validateDebt(
  input: DebtInput,
  ctx: { existing: readonly Account[]; editingId?: string; today: ISODate },
): Result<DebtInput> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: zodFieldErrors(parsed.error) };
  const v = parsed.data;
  const errors: Record<string, string> = {};
  if (v.principal <= 0) errors.principal = 'El valor inicial debe ser mayor que cero.';
  if (v.openingDate > ctx.today) errors.openingDate = 'La fecha no puede ser futura.';
  if (v.estimatedEnd && v.estimatedEnd < v.openingDate)
    errors.estimatedEnd = 'La fecha de finalización es anterior al inicio.';
  if (v.disbursementAccountId) {
    const account = ctx.existing.find((a) => a.id === v.disbursementAccountId);
    if (
      !account ||
      account.status !== 'active' ||
      account.kind === 'credit_card' ||
      account.kind === 'loan'
    )
      errors.disbursementAccountId = 'Elige una cuenta activa.';
    if (v.pending !== v.principal)
      errors.pending =
        'Para registrar el desembolso, el saldo pendiente debe ser igual al valor inicial.';
  }
  const clash = ctx.existing.some(
    (a) =>
      a.id !== ctx.editingId &&
      a.status === 'active' &&
      a.name.trim().toLocaleLowerCase('es') === v.name.toLocaleLowerCase('es'),
  );
  if (clash) errors.name = 'Ya tienes una cuenta o deuda activa con ese nombre.';
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name: v.name,
      debtType: v.debtType,
      creditor: v.creditor,
      principal: v.principal,
      pending: v.pending,
      openingDate: v.openingDate,
      frequency: v.frequency,
      ...(v.installment ? { installment: v.installment } : {}),
      ...(v.nextDueDate ? { nextDueDate: v.nextDueDate } : {}),
      ...(v.rateBp !== undefined ? { rateBp: v.rateBp } : {}),
      ...(v.estimatedEnd ? { estimatedEnd: v.estimatedEnd } : {}),
      ...(v.disbursementAccountId ? { disbursementAccountId: v.disbursementAccountId } : {}),
    },
  };
}

/** La fecha siguiente a `date` según la frecuencia (quincenal: dos días fijos por mes). */
export function stepDate(date: ISODate, frequency: DebtFrequency, anchorDay: number): ISODate {
  switch (frequency) {
    case 'weekly':
      return addDays(date, 7);
    case 'biweekly':
      return addDays(date, 14);
    case 'monthly':
      return addMonths(date, 1, anchorDay);
    case 'yearly':
      return addMonths(date, 12, anchorDay);
    case 'semimonthly': {
      // Dos fechas por mes: el día ancla (1–15) y quince días después (o fin de mes).
      const first = anchorDay > 15 ? anchorDay - 15 : anchorDay;
      const second = first + 15;
      const y = Number(date.slice(0, 4));
      const m = Number(date.slice(5, 7));
      const candidate = dateWithDay(y, m, second);
      return candidate > date ? candidate : dateWithDay(y, m + 1, first);
    }
  }
}

/** Próxima fecha de pago en o después de `from`, partiendo de la fecha ancla registrada. */
export function nextDueFrom(anchor: ISODate, frequency: DebtFrequency, from: ISODate): ISODate {
  const anchorDay = Number(anchor.slice(8, 10));
  let date = anchor;
  for (let i = 0; date < from && i < 5000; i++) date = stepDate(date, frequency, anchorDay);
  return date;
}

export interface DebtStatus {
  pending: Cents;
  principal: Cents;
  /** Pagado del valor inicial, en porcentaje entero (0–100). */
  progress: number;
  nextDue: ISODate | null;
  /** Fecha estimada de finalización: la registrada, o calculada con la cuota (sin intereses). */
  estimatedEnd: ISODate | null;
  estimatedFromInstallment: boolean;
}

export function debtStatus(details: DebtDetails, balance: Cents, today: ISODate): DebtStatus {
  const pending = Math.max(0, -balance);
  const principal = details.principal;
  const paid = principal - pending;
  const progress =
    principal > 0 ? Math.min(100, Math.max(0, Math.floor((paid * 100) / principal))) : 0;
  const frequency = details.frequency as DebtFrequency;
  const nextDue =
    pending > 0 && details.nextDueDate ? nextDueFrom(details.nextDueDate, frequency, today) : null;

  let estimatedEnd: ISODate | null = details.estimatedEnd ?? null;
  let estimatedFromInstallment = false;
  if (!estimatedEnd && pending > 0 && details.installment && details.installment > 0 && nextDue) {
    const payments = Math.ceil(pending / details.installment);
    let date = nextDue;
    const anchorDay = Number((details.nextDueDate ?? nextDue).slice(8, 10));
    for (let i = 1; i < payments && i < 5000; i++) date = stepDate(date, frequency, anchorDay);
    estimatedEnd = date;
    estimatedFromInstallment = true;
  }
  return { pending, principal, progress, nextDue, estimatedEnd, estimatedFromInstallment };
}
