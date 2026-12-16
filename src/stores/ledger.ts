/**
 * Datos del libro como consulta reactiva: cualquier pantalla que la use se actualiza sola
 * cuando se registra, edita o elimina algo.
 */
import { liveQuery, type Observable } from 'dexie';
import { db as defaultDb, type FinanzasDB } from '$data/db';
import type { Account, Category, Id, Posting, Transaction } from '$domain/types';
import { accountBalances } from '$domain/ledger/summary';
import type { Cents } from '$domain/money/money';
import type { ISODate } from '$domain/dates/dates';

export interface LedgerData {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  postings: Posting[];
  lastBackupAt: string | null;
}

export function ledgerQuery(db: FinanzasDB = defaultDb): Observable<LedgerData> {
  return liveQuery(async () => {
    const [accounts, categories, transactions, postings, backup] = await Promise.all([
      db.accounts.orderBy('order').toArray(),
      db.categories.orderBy('order').toArray(),
      db.transactions.toArray(),
      db.postings.toArray(),
      db.meta.get('lastBackupAt'),
    ]);
    return {
      accounts,
      categories,
      transactions,
      postings,
      lastBackupAt: typeof backup?.value === 'string' ? backup.value : null,
    };
  });
}

export interface AccountRow extends Account {
  balance: Cents;
  movementCount: number;
}

export function accountRows(data: LedgerData, today: ISODate): AccountRow[] {
  const balances = accountBalances(data, today);
  const counts = new Map<Id, number>();
  for (const p of data.postings) {
    if (p.accountId) counts.set(p.accountId, (counts.get(p.accountId) ?? 0) + 1);
  }
  return data.accounts.map((a) => ({
    ...a,
    balance: balances.get(a.id) ?? 0,
    movementCount: counts.get(a.id) ?? 0,
  }));
}
