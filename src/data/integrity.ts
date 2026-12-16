/**
 * Verificación de integridad del libro: asientos que no suman cero, asientos huérfanos y
 * referencias a cuentas o categorías inexistentes. Se usa en pruebas, en Configuración y,
 * desde la Fase 6, después de cada restauración.
 */
import { db as defaultDb, type FinanzasDB } from './db';
import { unbalancedTransactions } from '$domain/ledger/summary';
import type { Id } from '$domain/types';

export interface IntegrityReport {
  ok: boolean;
  transactions: number;
  postings: number;
  unbalanced: Id[];
  orphanPostings: Id[];
  missingAccounts: Id[];
  missingCategories: Id[];
  emptyTransactions: Id[];
}

export async function checkIntegrity(db: FinanzasDB = defaultDb): Promise<IntegrityReport> {
  const [transactions, postings, accounts, categories] = await Promise.all([
    db.transactions.toArray(),
    db.postings.toArray(),
    db.accounts.toArray(),
    db.categories.toArray(),
  ]);
  const txIds = new Set(transactions.map((t) => t.id));
  const accountIds = new Set(accounts.map((a) => a.id));
  const categoryIds = new Set(categories.map((c) => c.id));
  const withPostings = new Set(postings.map((p) => p.transactionId));

  const report: IntegrityReport = {
    ok: true,
    transactions: transactions.length,
    postings: postings.length,
    unbalanced: unbalancedTransactions(postings),
    orphanPostings: postings.filter((p) => !txIds.has(p.transactionId)).map((p) => p.id),
    missingAccounts: postings
      .filter((p) => p.accountId && !accountIds.has(p.accountId))
      .map((p) => p.id),
    missingCategories: postings
      .filter((p) => p.categoryId && !categoryIds.has(p.categoryId))
      .map((p) => p.id),
    emptyTransactions: transactions.filter((t) => !withPostings.has(t.id)).map((t) => t.id),
  };
  report.ok =
    !report.unbalanced.length &&
    !report.orphanPostings.length &&
    !report.missingAccounts.length &&
    !report.missingCategories.length &&
    !report.emptyTransactions.length;
  return report;
}
