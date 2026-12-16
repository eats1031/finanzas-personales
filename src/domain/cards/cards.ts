/**
 * Tarjetas de crédito (Fase 3): validación, cupo, utilización, fechas de corte y de pago,
 * y el plan de cuotas de las compras diferidas.
 *
 * La deuda de una tarjeta es su saldo con signo invertido: compras, avances, intereses y cargos la
 * suben; los pagos la bajan. Se reconstruye siempre desde los asientos.
 * Los intereses NO se calculan aquí: cada banco usa sus reglas, así que se registran con el valor
 * del extracto. El plan de cuotas reparte el capital y se muestra como estimado.
 */
import { z } from 'zod/mini';
import type { Account, CardDetails, InstallmentPlan } from '../types';
import { isCents, MAX_ABS_CENTS, splitCents, type Cents } from '../money/money';
import { addMonths, isISODate, nextDayOfMonth, type ISODate } from '../dates/dates';
import { zodFieldErrors, type Result } from '../validation/errors';

export interface CardInput {
  name: string;
  institution?: string;
  creditLimit: Cents;
  /** Deuda actual al empezar a usar la app (positivo = se debe). */
  currentDebt: Cents;
  openingDate: ISODate;
  statementDay: number;
  dueDay: number;
  last4?: string;
  /** Tasa de interés efectiva anual en puntos básicos (25,5 % → 2550). Solo informativa. */
  rateBp?: number;
  /** Cuota de manejo mensual. Solo informativa: se registra como cargo con el extracto. */
  handlingFee?: Cents;
}

const day = (label: string) =>
  z
    .number({ error: `Elige el día de ${label}.` })
    .check(
      z.refine((v) => Number.isInteger(v) && v >= 1 && v <= 31, `El día de ${label} va de 1 a 31.`),
    );

const schema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Escribe un nombre para la tarjeta.'),
      z.maxLength(40, 'Máximo 40 caracteres.'),
    ),
  institution: z.optional(z.string().check(z.trim(), z.maxLength(40, 'Máximo 40 caracteres.'))),
  creditLimit: z
    .number({ error: 'Escribe el cupo total.' })
    .check(z.refine((v) => isCents(v) && v > 0, 'El cupo debe ser mayor que cero.')),
  currentDebt: z
    .number({ error: 'Escribe la deuda actual (puede ser 0).' })
    .check(z.refine((v) => isCents(v) && v >= 0, 'La deuda no puede ser negativa.')),
  openingDate: z
    .string({ error: 'Elige una fecha válida.' })
    .check(z.refine(isISODate, 'Elige una fecha válida.')),
  statementDay: day('corte'),
  dueDay: day('pago'),
  // Solo los últimos 4 dígitos: nunca el número completo ni el CVV.
  last4: z.optional(
    z.string().check(
      z.trim(),
      z.refine((v) => v === '' || /^\d{4}$/.test(v), 'Escribe solo los últimos 4 dígitos.'),
    ),
  ),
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
  handlingFee: z.optional(
    z
      .number()
      .check(z.refine((v) => isCents(v) && v >= 0 && v <= MAX_ABS_CENTS, 'Valor inválido.')),
  ),
});

export function validateCard(
  input: CardInput,
  ctx: { existing: readonly Account[]; editingId?: string; today: ISODate },
): Result<CardInput> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: zodFieldErrors(parsed.error) };
  const v = parsed.data;
  const errors: Record<string, string> = {};
  if (v.openingDate > ctx.today) errors.openingDate = 'La fecha no puede ser futura.';
  const clash = ctx.existing.some(
    (a) =>
      a.id !== ctx.editingId &&
      a.status === 'active' &&
      a.name.trim().toLocaleLowerCase('es') === v.name.toLocaleLowerCase('es'),
  );
  if (clash) errors.name = 'Ya tienes una cuenta o tarjeta activa con ese nombre.';
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name: v.name,
      ...(v.institution ? { institution: v.institution } : {}),
      creditLimit: v.creditLimit,
      currentDebt: v.currentDebt,
      openingDate: v.openingDate,
      statementDay: v.statementDay,
      dueDay: v.dueDay,
      ...(v.last4 ? { last4: v.last4 } : {}),
      ...(v.rateBp !== undefined ? { rateBp: v.rateBp } : {}),
      ...(v.handlingFee ? { handlingFee: v.handlingFee } : {}),
    },
  };
}

export interface CardStatus {
  /** Deuda actual (positivo = se debe). */
  debt: Cents;
  limit: Cents;
  /** Cupo disponible. Puede ser negativo si la deuda supera el cupo. */
  available: Cents;
  /** Porcentaje de utilización, entero (puede pasar de 100). */
  utilization: number;
  nextStatement: ISODate;
  nextDue: ISODate;
}

export function cardStatus(details: CardDetails, balance: Cents, today: ISODate): CardStatus {
  const debt = -balance;
  return {
    debt,
    limit: details.creditLimit,
    available: details.creditLimit - debt,
    utilization:
      details.creditLimit > 0 ? Math.max(0, Math.round((debt * 100) / details.creditLimit)) : 0,
    nextStatement: nextDayOfMonth(details.statementDay, today),
    nextDue: nextDayOfMonth(details.dueDay, today),
  };
}

/**
 * Plan de cuotas de una compra diferida: el capital se reparte en cuotas iguales (el residuo en
 * la última) y cada cuota se factura en un corte, empezando por el primer corte en o después de
 * la fecha de compra. No incluye intereses.
 */
export function installmentSchedule(
  purchaseDate: ISODate,
  total: Cents,
  installments: number,
  statementDay: number,
): { date: ISODate; amount: Cents }[] {
  const first = nextDayOfMonth(statementDay, purchaseDate);
  return splitCents(total, installments).map((amount, i) => ({
    date: addMonths(first, i, statementDay),
    amount,
  }));
}

export interface PlanProgress {
  installments: number;
  /** Cuotas cuyo corte ya pasó (hasta hoy). */
  billed: number;
  next: { number: number; date: ISODate; amount: Cents } | null;
  /** Capital que falta por facturar. */
  remaining: Cents;
}

export function planProgress(plan: InstallmentPlan, today: ISODate): PlanProgress {
  let billed = 0;
  let remaining = 0;
  let next: PlanProgress['next'] = null;
  plan.schedule.forEach((item, i) => {
    if (item.date <= today) billed++;
    else {
      remaining += item.amount;
      if (!next) next = { number: i + 1, date: item.date, amount: item.amount };
    }
  });
  return { installments: plan.installments, billed, next, remaining };
}

/** Porcentaje "25,5" → 2550 puntos básicos; acepta coma o punto y hasta 2 decimales. */
export function parsePercentToBp(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return Number.NaN;
  return Math.round(Number(t) * 100);
}

/** 2550 → "25,5 %". */
export function formatBp(bp: number): string {
  const whole = Math.floor(bp / 100);
  const frac = bp % 100;
  const fracText = frac === 0 ? '' : `,${String(frac).padStart(2, '0').replace(/0$/, '')}`;
  return `${whole}${fracText} %`;
}
