/**
 * Resumen del dashboard como consulta reactiva: se recalcula solo cuando cambian
 * cuentas, categorías, transacciones o asientos en IndexedDB.
 */
import { liveQuery, type Observable } from 'dexie';
import { db, type FinanzasDB } from '$data/db';
import { computeSummary, type FinancialSummary } from '$domain/ledger/summary';
import { todayInBogota } from '$domain/dates/dates';
import { reservedForGoals } from '$domain/goals/goals';

export async function loadSummary(
  database: FinanzasDB = db,
  today = todayInBogota(),
): Promise<FinancialSummary> {
  const [accounts, categories, transactions, postings, goals, contributions] = await Promise.all([
    database.accounts.toArray(),
    database.categories.toArray(),
    database.transactions.toArray(),
    database.postings.toArray(),
    database.goals.toArray(),
    database.goalContributions.toArray(),
  ]);
  return computeSummary(
    { accounts, categories, transactions, postings },
    today,
    reservedForGoals(goals, contributions),
  );
}

export function summaryQuery(database: FinanzasDB = db): Observable<FinancialSummary> {
  return liveQuery(() => loadSummary(database));
}
