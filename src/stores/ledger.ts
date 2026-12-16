/**
 * Datos del libro como consulta reactiva: cualquier pantalla que la use se actualiza sola
 * cuando se registra, edita o elimina algo.
 */
import { liveQuery, type Observable } from 'dexie';
import { db as defaultDb, type FinanzasDB } from '$data/db';
import type {
  Account,
  Budget,
  CardDetails,
  Category,
  DebtDetails,
  Goal,
  GoalContribution,
  Id,
  InstallmentPlan,
  Posting,
  Recurrence,
  Subscription,
  Transaction,
} from '$domain/types';
import { accountBalances, computeSummary, type FinancialSummary } from '$domain/ledger/summary';
import { reservedForGoals } from '$domain/goals/goals';
import type { Cents } from '$domain/money/money';
import type { ISODate } from '$domain/dates/dates';

export interface LedgerData {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  postings: Posting[];
  cardDetails: CardDetails[];
  debtDetails: DebtDetails[];
  installmentPlans: InstallmentPlan[];
  budgets: Budget[];
  recurrences: Recurrence[];
  subscriptions: Subscription[];
  goals: Goal[];
  goalContributions: GoalContribution[];
  lastBackupAt: string | null;
}

export function ledgerQuery(db: FinanzasDB = defaultDb): Observable<LedgerData> {
  return liveQuery(async () => {
    const [
      accounts,
      categories,
      transactions,
      postings,
      cardDetails,
      debtDetails,
      installmentPlans,
      budgets,
      recurrences,
      subscriptions,
      goals,
      goalContributions,
      backup,
    ] = await Promise.all([
      db.accounts.orderBy('order').toArray(),
      db.categories.orderBy('order').toArray(),
      db.transactions.toArray(),
      db.postings.toArray(),
      db.cardDetails.toArray(),
      db.debtDetails.toArray(),
      db.installmentPlans.toArray(),
      db.budgets.toArray(),
      db.recurrences.toArray(),
      db.subscriptions.toArray(),
      db.goals.toArray(),
      db.goalContributions.toArray(),
      db.meta.get('lastBackupAt'),
    ]);
    return {
      accounts,
      categories,
      transactions,
      postings,
      cardDetails,
      debtDetails,
      installmentPlans,
      budgets,
      recurrences,
      subscriptions,
      goals,
      goalContributions,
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

/**
 * Primer valor disponible de una consulta viva. Svelte 5 se suscribe a `$store` la primera vez
 * que se lee, y liveQuery responde de forma asíncrona: un formulario que prepara valores por
 * defecto al abrirse debe esperar los datos en lugar de leer `undefined`.
 */
export function firstValue<T>(query: Observable<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    let done = false;
    const subscription = query.subscribe({
      next: (value) => {
        if (done) return;
        done = true;
        resolve(value);
        queueMicrotask(() => subscription.unsubscribe());
      },
      error: (error: unknown) => {
        done = true;
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    });
  });
}

/** Resumen del inicio, descontando del disponible lo apartado en metas sin cuenta propia. */
export function ledgerSummary(data: LedgerData, today: ISODate): FinancialSummary {
  return computeSummary(data, today, reservedForGoals(data.goals, data.goalContributions));
}
