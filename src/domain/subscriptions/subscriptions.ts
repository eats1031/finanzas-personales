/**
 * Suscripciones (Fase 4): un nombre sobre un movimiento programado de gasto. Si se cobra a una
 * tarjeta, cada cobro es una compra con tarjeta (sube su deuda); si se cobra a una cuenta, es un
 * gasto. Cancelar una suscripción termina su programación desde hoy y no borra los cobros pasados.
 */
import type { Account, Id, Recurrence, Subscription } from '../types';
import type { Cents } from '../money/money';
import { annualCost, monthlyEquivalent, type RecurringKind } from '../recurrences/recurrences';

export function subscriptionKind(account: Account | undefined): RecurringKind {
  return account?.kind === 'credit_card' ? 'card_purchase' : 'expense';
}

export interface SubscriptionRow {
  subscription: Subscription;
  recurrence: Recurrence;
  monthly: Cents;
  annual: Cents;
}

export function subscriptionRows(
  subscriptions: readonly Subscription[],
  recurrences: readonly Recurrence[],
): SubscriptionRow[] {
  const byId = new Map<Id, Recurrence>(recurrences.map((r) => [r.id, r]));
  const rows: SubscriptionRow[] = [];
  for (const s of subscriptions) {
    const r = byId.get(s.recurrenceId);
    if (!r) continue;
    rows.push({
      subscription: s,
      recurrence: r,
      monthly: monthlyEquivalent(r.template.amount, r.frequency, r.intervalDays),
      annual: annualCost(r.template.amount, r.frequency, r.intervalDays),
    });
  }
  return rows.sort((a, b) => {
    if (a.subscription.status !== b.subscription.status)
      return a.subscription.status === 'active' ? -1 : 1;
    return a.recurrence.nextDate < b.recurrence.nextDate ? -1 : 1;
  });
}

/** Totales de las suscripciones activas (no en pausa): costo mensual equivalente y anual. */
export function subscriptionTotals(rows: readonly SubscriptionRow[]): {
  monthly: Cents;
  annual: Cents;
  count: number;
} {
  let monthly = 0;
  let annual = 0;
  let count = 0;
  for (const r of rows) {
    if (r.subscription.status !== 'active' || r.recurrence.paused) continue;
    monthly += r.monthly;
    annual += r.annual;
    count++;
  }
  return { monthly, annual, count };
}
