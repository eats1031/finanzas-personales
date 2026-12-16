/** Datos de vista compartidos por el calendario, los programados y el inicio (Fase 4). */
import type { LedgerData } from '$stores/ledger';
import { accountRows } from '$stores/ledger';
import type { CalendarInput } from '$domain/planning/calendar';
import { dueOccurrences } from '$domain/recurrences/recurrences';
import type { Recurrence } from '$domain/types';
import type { ISODate } from '$domain/dates/dates';

export function calendarInput(data: LedgerData, today: ISODate): CalendarInput {
  return {
    accounts: accountRows(data, today),
    cardDetails: data.cardDetails,
    debtDetails: data.debtDetails,
    recurrences: data.recurrences,
    subscriptions: data.subscriptions,
    goals: data.goals,
  };
}

export interface PendingConfirmation {
  recurrence: Recurrence;
  /** La fecha que toca confirmar u omitir (las demás vencidas vienen después, en orden). */
  date: ISODate;
  /** Cuántas fechas vencidas tiene en total. */
  count: number;
  subscriptionName?: string;
}

/** Programados con fechas vencidas sin confirmar (los de registro automático no cuentan). */
export function pendingConfirmations(data: LedgerData, today: ISODate): PendingConfirmation[] {
  const subs = new Map(data.subscriptions.map((s) => [s.recurrenceId, s.name]));
  const out: PendingConfirmation[] = [];
  for (const recurrence of data.recurrences) {
    if (recurrence.autoConfirm) continue;
    const due = dueOccurrences(recurrence, today);
    if (!due.length) continue;
    const name = subs.get(recurrence.id);
    out.push({
      recurrence,
      date: due[0]!,
      count: due.length,
      ...(name ? { subscriptionName: name } : {}),
    });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
