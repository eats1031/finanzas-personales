/**
 * Resumen del dashboard como consulta reactiva: se recalcula solo cuando cambian
 * cuentas, categorías, transacciones o asientos en IndexedDB.
 */
import { liveQuery, type Observable } from 'dexie';
import { db, type FinanzasDB } from '$data/db';
import { computeSummary, type FinancialSummary } from '$domain/ledger/summary';
import { todayInBogota } from '$domain/dates/dates';

export async function loadSummary(
  database: FinanzasDB = db,
  today = todayInBogota(),
): Promise<FinancialSummary> {
  const [accounts, categories, transactions, postings] = await Promise.all([
    database.accounts.toArray(),
    database.categories.toArray(),
    database.transactions.toArray(),
    database.postings.toArray(),
  ]);
  return computeSummary({ accounts, categories, transactions, postings }, today);
}

export function summaryQuery(database: FinanzasDB = db): Observable<FinancialSummary> {
  return liveQuery(() => loadSummary(database));
}
