/**
 * Presupuestos (Fase 3): mensuales, semanales o de un período personalizado, por una o varias
 * categorías de gasto. Lo gastado se calcula desde los asientos de esas categorías, así que una
 * compra con tarjeta cuenta una sola vez (al comprar) y el pago de la tarjeta no cuenta.
 */
import { z } from 'zod/mini';
import type { Budget, Category, Id, Posting, Transaction } from '../types';
import { isCents, MAX_ABS_CENTS, type Cents } from '../money/money';
import { addMonths, isISODate, monthRange, weekRange, addDays, type ISODate } from '../dates/dates';
import { zodFieldErrors, type Result } from '../validation/errors';

export const BUDGET_PERIOD_LABELS: Record<Budget['period'], string> = {
  monthly: 'Mensual',
  weekly: 'Semanal',
  custom: 'Personalizado',
};

export const ALERT_LEVELS = [50, 75, 90, 100] as const;

export interface BudgetInput {
  name: string;
  period: Budget['period'];
  amount: Cents;
  categoryIds: Id[];
  alertThresholds: number[];
  startDate: ISODate;
  endDate?: ISODate;
}

const schema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Escribe un nombre.'),
      z.maxLength(40, 'Máximo 40 caracteres.'),
    ),
  period: z.enum(['monthly', 'weekly', 'custom'], { error: 'Elige el período.' }),
  amount: z
    .number({ error: 'Escribe el valor del presupuesto.' })
    .check(
      z.refine(
        (v) => isCents(v) && v > 0 && v <= MAX_ABS_CENTS,
        'El presupuesto debe ser mayor que cero.',
      ),
    ),
  categoryIds: z.array(z.string()).check(z.minLength(1, 'Elige al menos una categoría de gasto.')),
  alertThresholds: z.array(z.number()),
  startDate: z
    .string({ error: 'Elige una fecha válida.' })
    .check(z.refine(isISODate, 'Elige una fecha válida.')),
  endDate: z.optional(z.string().check(z.refine(isISODate, 'Elige una fecha válida.'))),
});

export function validateBudget(
  input: BudgetInput,
  ctx: { categories: readonly Category[] },
): Result<BudgetInput> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: zodFieldErrors(parsed.error) };
  const v = parsed.data;
  const errors: Record<string, string> = {};
  const byId = new Map(ctx.categories.map((c) => [c.id, c]));
  if (v.categoryIds.some((id) => byId.get(id)?.type !== 'expense')) {
    errors.categoryIds = 'Solo se pueden elegir categorías de gasto.';
  }
  if (v.period === 'custom') {
    if (!v.endDate) errors.endDate = 'Elige la fecha final.';
    else if (v.endDate < v.startDate) errors.endDate = 'La fecha final es anterior al inicio.';
  }
  const thresholds = [...new Set(v.alertThresholds)].sort((a, b) => a - b);
  if (thresholds.some((t) => !(ALERT_LEVELS as readonly number[]).includes(t))) {
    errors.alertThresholds = 'Alertas válidas: 50, 75, 90 y 100 %.';
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name: v.name,
      period: v.period,
      amount: v.amount,
      categoryIds: [...new Set(v.categoryIds)],
      alertThresholds: thresholds,
      startDate: v.startDate,
      ...(v.period === 'custom' && v.endDate ? { endDate: v.endDate } : {}),
    },
  };
}

/** Período del presupuesto que contiene `today`, desplazado `offset` períodos (−1 = anterior). */
export function budgetRange(
  budget: Pick<Budget, 'period' | 'startDate' | 'endDate'>,
  today: ISODate,
  offset = 0,
): { start: ISODate; end: ISODate } {
  if (budget.period === 'custom') {
    return { start: budget.startDate, end: budget.endDate ?? budget.startDate };
  }
  if (budget.period === 'weekly') {
    const { start } = weekRange(today);
    const shifted = addDays(start, offset * 7);
    return { start: shifted, end: addDays(shifted, 6) };
  }
  return monthRange(addMonths(monthRange(today).start, offset, 1));
}

export interface BudgetUsage {
  spent: Cents;
  remaining: Cents;
  /** Porcentaje usado, entero hacia abajo (puede pasar de 100). */
  percent: number;
  /** Mayor umbral de alerta alcanzado, o null. */
  level: number | null;
  byCategory: { categoryId: Id; spent: Cents }[];
}

/** Mayor umbral alcanzado: gastado × 100 ≥ presupuesto × umbral (solo enteros). */
export function alertLevel(
  spent: Cents,
  amount: Cents,
  thresholds: readonly number[],
): number | null {
  let level: number | null = null;
  for (const t of [...thresholds].sort((a, b) => a - b)) {
    if (spent * 100 >= amount * t) level = t;
  }
  return level;
}

export function budgetUsage(
  budget: Budget,
  data: { transactions: readonly Transaction[]; postings: readonly Posting[] },
  range: { start: ISODate; end: ISODate },
  today: ISODate,
): BudgetUsage {
  const valid = new Set(
    data.transactions
      .filter(
        (t) =>
          t.status === 'executed' &&
          t.date <= today &&
          t.date >= range.start &&
          t.date <= range.end,
      )
      .map((t) => t.id),
  );
  const categories = new Set(budget.categoryIds);
  const per = new Map<Id, number>();
  let spent = 0;
  for (const p of data.postings) {
    if (!p.categoryId || !categories.has(p.categoryId) || !valid.has(p.transactionId)) continue;
    spent += p.amount;
    per.set(p.categoryId, (per.get(p.categoryId) ?? 0) + p.amount);
  }
  return {
    spent,
    remaining: budget.amount - spent,
    percent: budget.amount > 0 ? Math.floor((Math.max(0, spent) * 100) / budget.amount) : 0,
    level: alertLevel(spent, budget.amount, budget.alertThresholds),
    byCategory: [...per]
      .map(([categoryId, s]) => ({ categoryId, spent: s }))
      .sort((a, b) => b.spent - a.spent),
  };
}

export const ALERT_TEXT: Record<number, string> = {
  50: 'Llevas la mitad del presupuesto.',
  75: 'Llevas el 75 % del presupuesto.',
  90: 'Estás cerca del límite.',
  100: 'Superaste el presupuesto.',
};
