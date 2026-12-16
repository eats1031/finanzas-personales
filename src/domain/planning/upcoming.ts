/**
 * Próximos vencimientos (Fase 3): fechas de corte y de pago de las tarjetas y próximas cuotas
 * de las deudas. El calendario completo, con recurrentes y suscripciones, llega en la Fase 4.
 */
import type { Account, CardDetails, DebtDetails, Id } from '../types';
import type { Cents } from '../money/money';
import { addDays, type ISODate } from '../dates/dates';
import { cardStatus } from '../cards/cards';
import { debtStatus } from '../debts/debts';

export interface UpcomingItem {
  date: ISODate;
  kind: 'card_statement' | 'card_due' | 'debt_due';
  accountId: Id;
  label: string;
  /** Valor esperado: deuda de la tarjeta o cuota de la deuda. Null en un corte (informativo). */
  amount: Cents | null;
}

export function upcomingPayments(
  accounts: readonly (Account & { balance: Cents })[],
  cards: readonly CardDetails[],
  debts: readonly DebtDetails[],
  today: ISODate,
  days = 31,
): UpcomingItem[] {
  const limit = addDays(today, days);
  const cardById = new Map(cards.map((c) => [c.accountId, c]));
  const debtById = new Map(debts.map((d) => [d.accountId, d]));
  const items: UpcomingItem[] = [];

  for (const a of accounts) {
    if (a.status !== 'active') continue;
    const card = cardById.get(a.id);
    if (card) {
      const s = cardStatus(card, a.balance, today);
      items.push({
        date: s.nextStatement,
        kind: 'card_statement',
        accountId: a.id,
        label: `Corte ${a.name}`,
        amount: null,
      });
      if (s.debt > 0) {
        items.push({
          date: s.nextDue,
          kind: 'card_due',
          accountId: a.id,
          label: `Pago ${a.name}`,
          amount: s.debt,
        });
      }
    }
    const debt = debtById.get(a.id);
    if (debt) {
      const s = debtStatus(debt, a.balance, today);
      if (s.nextDue) {
        items.push({
          date: s.nextDue,
          kind: 'debt_due',
          accountId: a.id,
          label: `Cuota ${a.name}`,
          amount: debt.installment ? Math.min(debt.installment, s.pending) : null,
        });
      }
    }
  }
  return items
    .filter((i) => i.date >= today && i.date <= limit)
    .sort((a, b) =>
      a.date === b.date ? a.label.localeCompare(b.label, 'es') : a.date < b.date ? -1 : 1,
    );
}
