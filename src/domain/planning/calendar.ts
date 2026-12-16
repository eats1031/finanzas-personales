/**
 * Calendario financiero (Fase 4): reúne en un rango de fechas los movimientos programados
 * (incluidas las suscripciones), los cortes y pagos de las tarjetas, las cuotas de las deudas y
 * las fechas límite de las metas. Nada de esto altera saldos: son fechas por venir.
 *
 * También calcula "Puedo gastar sin comprometerme": dinero disponible menos los pagos
 * comprometidos hasta el próximo ingreso programado (definición aprobada en la Fase 0).
 */
import type {
  Account,
  CardDetails,
  DebtDetails,
  Goal,
  Id,
  Recurrence,
  Subscription,
} from '../types';
import { isLiability } from '../types';
import type { Cents } from '../money/money';
import { addDays, addMonths, nextDayOfMonth, type ISODate } from '../dates/dates';
import { cardStatus } from '../cards/cards';
import { debtStatus, stepDate, type DebtFrequency } from '../debts/debts';
import { nextOccurrence, recurrenceTitle } from '../recurrences/recurrences';

export type EventKind =
  'scheduled' | 'subscription' | 'card_statement' | 'card_due' | 'debt_due' | 'goal_deadline';

export interface CalendarEvent {
  date: ISODate;
  kind: EventKind;
  label: string;
  /** Valor esperado. Null cuando es informativo (corte de tarjeta, fecha límite de una meta). */
  amount: Cents | null;
  /** Efecto sobre el dinero disponible: entra, sale o ninguno. */
  flow: 'in' | 'out' | 'none';
  /** Ocurrencia programada con fecha pasada, aún sin confirmar. */
  overdue?: boolean;
  recurrenceId?: Id;
  subscriptionId?: Id;
  accountId?: Id;
  goalId?: Id;
  /** Programado: tipo de movimiento de la plantilla. */
  movementKind?: string;
}

export interface CalendarInput {
  accounts: readonly (Account & { balance: Cents })[];
  cardDetails: readonly CardDetails[];
  debtDetails: readonly DebtDetails[];
  recurrences: readonly Recurrence[];
  subscriptions: readonly Subscription[];
  goals: readonly Goal[];
}

const MAX_STEPS = 1000;

/** Cómo afecta una plantilla al dinero disponible. */
export function templateFlow(
  rec: Recurrence,
  accounts: ReadonlyMap<Id, Account>,
): CalendarEvent['flow'] {
  const t = rec.template;
  const from = t.accountId ? accounts.get(t.accountId) : undefined;
  const to = t.toAccountId ? accounts.get(t.toAccountId) : undefined;
  const liquid = (a: Account | undefined) => !!a && !isLiability(a.kind) && a.isLiquid;
  switch (t.kind) {
    case 'income':
      return liquid(from) ? 'in' : 'none';
    case 'expense':
    case 'card_payment':
    case 'debt_payment':
      return liquid(from) ? 'out' : 'none';
    case 'transfer':
      if (liquid(from) && !liquid(to)) return 'out';
      if (!liquid(from) && liquid(to)) return 'in';
      return 'none';
    default:
      // Compra con tarjeta: sube la deuda de la tarjeta; el dinero sale al pagarla.
      return 'none';
  }
}

export function calendarEvents(
  input: CalendarInput,
  from: ISODate,
  to: ISODate,
  today: ISODate,
): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const accountById = new Map<Id, Account & { balance: Cents }>(
    input.accounts.map((a) => [a.id, a]),
  );
  const subByRecurrence = new Map(
    input.subscriptions.filter((s) => s.status === 'active').map((s) => [s.recurrenceId, s]),
  );

  // Programados y suscripciones: desde nextDate (las vencidas sin confirmar también se muestran).
  for (const rec of input.recurrences) {
    if (rec.paused) continue;
    const sub = subByRecurrence.get(rec.id);
    const flow = templateFlow(rec, accountById);
    let date = rec.nextDate;
    for (let i = 0; i < MAX_STEPS && date <= to && (!rec.endDate || date <= rec.endDate); i++) {
      if (date >= from) {
        events.push({
          date,
          kind: sub ? 'subscription' : 'scheduled',
          label: sub ? sub.name : recurrenceTitle(rec),
          amount: rec.template.amount,
          flow,
          ...(date < today ? { overdue: true } : {}),
          recurrenceId: rec.id,
          ...(sub ? { subscriptionId: sub.id } : {}),
          ...(rec.template.accountId ? { accountId: rec.template.accountId } : {}),
          movementKind: rec.template.kind,
        });
      }
      date = nextOccurrence(rec, date);
    }
  }

  const start = from > today ? from : today;
  for (const card of input.cardDetails) {
    const account = accountById.get(card.accountId);
    if (!account || account.status !== 'active') continue;
    const status = cardStatus(card, account.balance, today);
    for (let d = nextDayOfMonth(card.statementDay, start), i = 0; d <= to && i < 60; i++) {
      events.push({
        date: d,
        kind: 'card_statement',
        label: `Corte ${account.name}`,
        amount: null,
        flow: 'none',
        accountId: account.id,
      });
      d = addMonths(d, 1, card.statementDay);
    }
    // El pago solo se conoce para el próximo vencimiento (la deuda de hoy).
    if (status.debt > 0 && status.nextDue >= from && status.nextDue <= to) {
      events.push({
        date: status.nextDue,
        kind: 'card_due',
        label: `Pago ${account.name}`,
        amount: status.debt,
        flow: 'out',
        accountId: account.id,
      });
    }
  }

  for (const debt of input.debtDetails) {
    const account = accountById.get(debt.accountId);
    if (!account || account.status !== 'active') continue;
    const status = debtStatus(debt, account.balance, today);
    if (!status.nextDue || status.pending <= 0) continue;
    const anchor = Number((debt.nextDueDate ?? status.nextDue).slice(8, 10));
    let pending = status.pending;
    let d = status.nextDue;
    for (let i = 0; d <= to && i < 400 && pending > 0; i++) {
      const amount = debt.installment ? Math.min(debt.installment, pending) : null;
      if (d >= from) {
        events.push({
          date: d,
          kind: 'debt_due',
          label: `Cuota ${account.name}`,
          amount,
          flow: amount ? 'out' : 'none',
          accountId: account.id,
        });
      }
      if (!amount) break;
      pending -= amount;
      d = stepDate(d, debt.frequency as DebtFrequency, anchor);
    }
  }

  for (const goal of input.goals) {
    if (goal.status !== 'active' || !goal.deadline) continue;
    if (goal.deadline < from || goal.deadline > to) continue;
    events.push({
      date: goal.deadline,
      kind: 'goal_deadline',
      label: `Fecha límite: ${goal.name}`,
      amount: null,
      flow: 'none',
      goalId: goal.id,
    });
  }

  return events.sort((a, b) =>
    a.date === b.date ? a.label.localeCompare(b.label, 'es') : a.date < b.date ? -1 : 1,
  );
}

export interface Spendable {
  available: Cents;
  committed: Cents;
  spendable: Cents;
  /** Hasta qué fecha se cuentan los compromisos. */
  until: ISODate;
  /** Próximo ingreso programado, si hay. */
  nextIncome: CalendarEvent | null;
  items: CalendarEvent[];
}

/** Días hacia adelante cuando no hay un ingreso programado. */
export const SPENDABLE_FALLBACK_DAYS = 30;

/**
 * Disponible − pagos comprometidos hasta el próximo ingreso programado (ese día incluido, por
 * prudencia). Sin ingreso programado, se miran los próximos 30 días. Las ocurrencias vencidas
 * sin confirmar cuentan como compromisos. El pago de una tarjeta o la cuota de una deuda no se
 * suman si ya hay un pago programado para esa misma tarjeta o deuda en el período.
 */
export function spendable(available: Cents, input: CalendarInput, today: ISODate): Spendable {
  const horizon = addDays(today, 400);
  const all = calendarEvents(input, '0000-01-01', horizon, today);
  const nextIncome =
    all.find((e) => e.flow === 'in' && !e.overdue && e.date >= today && e.amount) ?? null;
  const until = nextIncome ? nextIncome.date : addDays(today, SPENDABLE_FALLBACK_DAYS);
  const window = all.filter((e) => e.date <= until && (e.overdue || e.date >= today));

  const paidByRecurrence = new Set<Id>();
  for (const e of window) {
    if (!e.recurrenceId || (e.movementKind !== 'card_payment' && e.movementKind !== 'debt_payment'))
      continue;
    const rec = input.recurrences.find((r) => r.id === e.recurrenceId);
    if (rec?.template.toAccountId) paidByRecurrence.add(rec.template.toAccountId);
  }

  const items = window.filter((e) => {
    if (e.flow !== 'out' || !e.amount) return false;
    if ((e.kind === 'card_due' || e.kind === 'debt_due') && e.accountId) {
      return !paidByRecurrence.has(e.accountId);
    }
    return true;
  });
  const committed = items.reduce((s, e) => s + (e.amount ?? 0), 0);
  return {
    available,
    committed,
    spendable: available - committed,
    until,
    nextIncome,
    items,
  };
}
