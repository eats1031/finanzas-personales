import type { FinanzasDB } from '../db';
import type { Id } from '$domain/types';
import type { MovementContext } from '$domain/operations/movements';
import { todayInBogota } from '$domain/dates/dates';
import { accountBalances } from '$domain/ledger/summary';

/** Carga lo necesario para validar un movimiento. Úsese dentro de la transacción de escritura. */
export async function loadMovementContext(
  db: FinanzasDB,
  today = todayInBogota(),
): Promise<MovementContext> {
  const [accounts, categories] = await Promise.all([
    db.accounts.toArray(),
    db.categories.toArray(),
  ]);
  const adjustment = categories.find((c) => c.systemKey === 'system.adjustment');
  if (!adjustment) throw new Error('Falta la categoría del sistema "Ajustes de saldo".');
  return {
    accounts: new Map(accounts.map((a) => [a.id, a])),
    categories: new Map(categories.map((c) => [c.id, c])),
    today,
    adjustmentCategoryId: adjustment.id,
  };
}

/** Saldo actual de una cuenta (movimientos ejecutados hasta hoy). */
export async function currentBalance(db: FinanzasDB, accountId: Id, today = todayInBogota()) {
  const [accounts, transactions, postings] = await Promise.all([
    db.accounts.where('id').equals(accountId).toArray(),
    db.transactions.toArray(),
    db.postings.where('accountId').equals(accountId).toArray(),
  ]);
  const balances = accountBalances({ accounts, categories: [], transactions, postings }, today);
  return balances.get(accountId) ?? 0;
}
