/**
 * Metas de ahorro (Fase 4). Lo ahorrado en una meta es la suma de sus aportes menos sus retiros.
 *
 * - Meta sin cuenta propia: el dinero se queda en tus cuentas, solo se "aparta". Lo apartado de
 *   las metas activas o en pausa se descuenta del dinero disponible (definición de la Fase 0).
 * - Meta con cuenta propia: un aporte puede ser una transferencia real desde otra cuenta. Esa
 *   cuenta conviene marcarla como "no disponible" para que no cuente en el dinero disponible.
 */
import { z } from 'zod/mini';
import type { Account, Goal, GoalContribution, Id } from '../types';
import { isLiability } from '../types';
import { isCents, MAX_ABS_CENTS, type Cents } from '../money/money';
import { addDays, daysBetween, isISODate, type ISODate } from '../dates/dates';
import { zodFieldErrors, type FieldErrors, type Result } from '../validation/errors';

export const GOAL_STATUS_LABELS: Record<Goal['status'], string> = {
  active: 'Activa',
  paused: 'En pausa',
  completed: 'Cumplida',
  cancelled: 'Cancelada',
};

export interface GoalInput {
  name: string;
  target: Cents;
  deadline?: ISODate;
  accountId?: Id;
  description?: string;
}

const goalSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Escribe un nombre.'),
      z.maxLength(40, 'Máximo 40 caracteres.'),
    ),
  target: z
    .number({ error: 'Escribe el valor objetivo.' })
    .check(
      z.refine(
        (v) => isCents(v) && v > 0 && v <= MAX_ABS_CENTS,
        'El valor objetivo debe ser mayor que cero.',
      ),
    ),
  deadline: z.optional(z.string().check(z.refine(isISODate, 'Elige una fecha válida.'))),
  accountId: z.optional(z.string()),
  description: z.optional(z.string().check(z.trim(), z.maxLength(200, 'Máximo 200 caracteres.'))),
});

export function validateGoal(
  input: GoalInput,
  ctx: { accounts: readonly Account[]; today: ISODate; creating: boolean },
): Result<GoalInput> {
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: zodFieldErrors(parsed.error) };
  const v = parsed.data;
  const errors: FieldErrors = {};
  if (ctx.creating && v.deadline && v.deadline < ctx.today) {
    errors.deadline = 'La fecha límite ya pasó.';
  }
  if (v.accountId) {
    const account = ctx.accounts.find((a) => a.id === v.accountId);
    if (!account || account.status !== 'active' || isLiability(account.kind)) {
      errors.accountId = 'Elige una cuenta de dinero activa.';
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name: v.name,
      target: v.target,
      ...(v.deadline ? { deadline: v.deadline } : {}),
      ...(v.accountId ? { accountId: v.accountId } : {}),
      ...(v.description ? { description: v.description } : {}),
    },
  };
}

export interface ContributionInput {
  goalId: Id;
  date: ISODate;
  /** Siempre positivo; el tipo dice si suma o resta. */
  amount: Cents;
  type: 'deposit' | 'withdrawal';
  /**
   * Solo en metas con cuenta propia: la otra cuenta de la transferencia real
   * (origen en un aporte, destino en un retiro). Sin ella, solo se registra el apartado.
   */
  otherAccountId?: Id;
}

export function savedAmount(goalId: Id, contributions: readonly GoalContribution[]): Cents {
  let total = 0;
  for (const c of contributions) if (c.goalId === goalId) total += c.amount;
  return total;
}

export function validateContribution(
  input: ContributionInput,
  ctx: {
    goal: Goal | undefined;
    accounts: readonly Account[];
    contributions: readonly GoalContribution[];
    today: ISODate;
  },
): Result<ContributionInput> {
  const errors: FieldErrors = {};
  const goal = ctx.goal;
  if (!goal) return { ok: false, errors: { form: 'La meta ya no existe.' } };
  if (goal.status === 'cancelled' || goal.status === 'completed') {
    return { ok: false, errors: { form: 'La meta está cerrada: reactívala para moverla.' } };
  }
  if (!isCents(input.amount) || input.amount <= 0 || input.amount > MAX_ABS_CENTS) {
    errors.amount = 'El valor debe ser mayor que cero.';
  }
  if (!isISODate(input.date)) errors.date = 'Elige una fecha válida.';
  else if (input.date > ctx.today) errors.date = 'La fecha no puede ser futura.';
  if (input.type === 'withdrawal' && !errors.amount) {
    const saved = savedAmount(goal.id, ctx.contributions);
    if (input.amount > saved) errors.amount = 'No puedes retirar más de lo ahorrado en la meta.';
  }
  if (input.otherAccountId) {
    const other = ctx.accounts.find((a) => a.id === input.otherAccountId);
    if (!goal.accountId) errors.otherAccountId = 'Esta meta no tiene cuenta propia.';
    else if (!other || other.status !== 'active' || isLiability(other.kind)) {
      errors.otherAccountId = 'Elige una cuenta de dinero activa.';
    } else if (other.id === goal.accountId) {
      errors.otherAccountId = 'Elige una cuenta distinta a la de la meta.';
    } else if (isISODate(input.date) && input.date < other.openingDate) {
      errors.date = 'La fecha es anterior a la creación de la cuenta.';
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      goalId: input.goalId,
      date: input.date,
      amount: input.amount,
      type: input.type,
      ...(input.otherAccountId ? { otherAccountId: input.otherAccountId } : {}),
    },
  };
}

export interface GoalProgress {
  saved: Cents;
  remaining: Cents;
  /** 0–100, entero hacia abajo (no dice 100 % si falta un peso). */
  percent: number;
  reached: boolean;
  /** Cuánto ahorrar por mes para llegar a tiempo (si hay fecha límite y falta dinero). */
  monthlyNeeded: Cents | null;
  /** Meses que quedan hasta la fecha límite (mínimo 1). */
  monthsLeft: number | null;
  /** Promedio mensual aportado desde el primer aporte. */
  monthlyPace: Cents | null;
  /** Fecha estimada para llegar al ritmo actual. */
  estimatedDate: ISODate | null;
  overdue: boolean;
}

const DAYS_PER_MONTH = 30.4375;

export function goalProgress(
  goal: Goal,
  contributions: readonly GoalContribution[],
  today: ISODate,
): GoalProgress {
  const own = contributions.filter((c) => c.goalId === goal.id);
  const saved = Math.max(
    0,
    own.reduce((s, c) => s + c.amount, 0),
  );
  const remaining = Math.max(0, goal.target - saved);
  const percent = goal.target > 0 ? Math.min(100, Math.floor((saved * 100) / goal.target)) : 0;
  const reached = saved >= goal.target;

  let monthsLeft: number | null = null;
  let monthlyNeeded: Cents | null = null;
  const overdue = !!goal.deadline && goal.deadline < today && !reached;
  if (goal.deadline && !reached) {
    monthsLeft = Math.max(1, Math.ceil(daysBetween(today, goal.deadline) / DAYS_PER_MONTH));
    monthlyNeeded = Math.ceil(remaining / monthsLeft);
  }

  let monthlyPace: Cents | null = null;
  let estimatedDate: ISODate | null = null;
  if (own.length) {
    const first = own.reduce((min, c) => (c.date < min ? c.date : min), own[0]!.date);
    const months = Math.max(1, daysBetween(first, today) / DAYS_PER_MONTH);
    const pace = Math.round(saved / months);
    if (pace > 0) {
      monthlyPace = pace;
      if (!reached) {
        estimatedDate = addDays(today, Math.ceil((remaining / pace) * DAYS_PER_MONTH));
      }
    }
  }
  return {
    saved,
    remaining,
    percent,
    reached,
    monthlyNeeded,
    monthsLeft,
    monthlyPace,
    estimatedDate,
    overdue,
  };
}

/** Lo apartado en metas sin cuenta propia (activas o en pausa): se descuenta del disponible. */
export function reservedForGoals(
  goals: readonly Goal[],
  contributions: readonly GoalContribution[],
): Cents {
  let total = 0;
  for (const g of goals) {
    if (g.accountId || (g.status !== 'active' && g.status !== 'paused')) continue;
    total += Math.max(0, savedAmount(g.id, contributions));
  }
  return total;
}
