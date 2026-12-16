/**
 * Resumen financiero calculado a partir del libro de asientos.
 *
 * Reglas aplicadas (docs/BUSINESS_RULES.md):
 * - Solo cuentan transacciones ejecutadas con fecha ≤ hoy (lo programado o futuro no altera saldos).
 * - Saldo de cuenta = saldo inicial + suma de sus asientos válidos.
 * - Ingresos/gastos = asientos sobre categorías de ingreso/gasto. Las transferencias, los pagos de
 *   tarjeta y los ajustes no tocan esas categorías, así que no se cuentan como ingreso ni gasto.
 * - En tarjetas y préstamos, un saldo negativo es deuda.
 */
import type { Cents } from '../money/money';
import { assertCents } from '../money/money';
import type { ISODate } from '../dates/dates';
import { monthRange } from '../dates/dates';
import type { Account, Category, Id, Posting, Transaction } from '../types';
import { isLiability } from '../types';

export interface LedgerSnapshot {
  accounts: readonly Account[];
  categories: readonly Category[];
  transactions: readonly Transaction[];
  postings: readonly Posting[];
}

export interface FinancialSummary {
  /** Suma de cuentas de dinero activas. */
  totalBalance: Cents;
  /** Cuentas líquidas menos lo apartado para metas sin cuenta propia. */
  available: Cents;
  monthIncome: Cents;
  monthExpense: Cents;
  /** Ingresos menos gastos del mes (puede ser negativo). */
  monthSavings: Cents;
  /** Deuda actual de tarjetas de crédito (positivo = se debe). */
  cardDebt: Cents;
  /** Deuda actual de préstamos y otras obligaciones (positivo = se debe). */
  loanDebt: Cents;
  /** Patrimonio neto: saldo total de las cuentas de dinero menos tarjetas y préstamos. */
  netWorth: Cents;
  moneyAccountCount: number;
  cardCount: number;
  loanCount: number;
}

export function isEffective(tx: Transaction, today: ISODate): boolean {
  return tx.status === 'executed' && tx.date <= today;
}

/** Saldos de todas las cuentas a la fecha `today`. */
export function accountBalances(snapshot: LedgerSnapshot, today: ISODate): Map<Id, Cents> {
  const effective = new Set(
    snapshot.transactions.filter((t) => isEffective(t, today)).map((t) => t.id),
  );
  const balances = new Map<Id, Cents>();
  for (const a of snapshot.accounts) {
    balances.set(a.id, a.openingDate <= today ? assertCents(a.openingBalance) : 0);
  }
  for (const p of snapshot.postings) {
    if (!p.accountId || !effective.has(p.transactionId)) continue;
    if (!balances.has(p.accountId)) continue;
    balances.set(p.accountId, (balances.get(p.accountId) ?? 0) + assertCents(p.amount));
  }
  return balances;
}

export function computeSummary(
  snapshot: LedgerSnapshot,
  today: ISODate,
  reservedForGoals: Cents = 0,
): FinancialSummary {
  const balances = accountBalances(snapshot, today);
  const active = snapshot.accounts.filter((a) => a.status === 'active');

  let totalBalance = 0;
  let liquid = 0;
  let cardDebt = 0;
  let loanDebt = 0;
  let moneyAccountCount = 0;
  let cardCount = 0;
  let loanCount = 0;

  for (const a of active) {
    const balance = balances.get(a.id) ?? 0;
    if (isLiability(a.kind)) {
      if (a.kind === 'credit_card') {
        cardCount++;
        cardDebt -= balance;
      } else {
        loanCount++;
        loanDebt -= balance;
      }
    } else {
      moneyAccountCount++;
      totalBalance += balance;
      if (a.isLiquid) liquid += balance;
    }
  }

  const { start, end } = monthRange(today);
  const monthTx = new Set(
    snapshot.transactions
      .filter((t) => isEffective(t, today) && t.date >= start && t.date <= end)
      .map((t) => t.id),
  );
  const typeById = new Map(snapshot.categories.map((c) => [c.id, c.type]));

  let monthIncome = 0;
  let monthExpense = 0;
  for (const p of snapshot.postings) {
    if (!p.categoryId || !monthTx.has(p.transactionId)) continue;
    const type = typeById.get(p.categoryId);
    // Ingreso: el asiento de la categoría es negativo (contrapartida del dinero que entra).
    if (type === 'income') monthIncome -= p.amount;
    else if (type === 'expense') monthExpense += p.amount;
  }

  return {
    totalBalance: assertCents(totalBalance),
    available: assertCents(liquid - assertCents(reservedForGoals)),
    monthIncome: assertCents(monthIncome),
    monthExpense: assertCents(monthExpense),
    monthSavings: assertCents(monthIncome - monthExpense),
    cardDebt: assertCents(cardDebt),
    loanDebt: assertCents(loanDebt),
    netWorth: assertCents(totalBalance - cardDebt - loanDebt),
    moneyAccountCount,
    cardCount,
    loanCount,
  };
}

/** Verifica la regla de oro: los asientos de cada transacción suman cero. */
export function unbalancedTransactions(postings: readonly Posting[]): Id[] {
  const sums = new Map<Id, number>();
  for (const p of postings) sums.set(p.transactionId, (sums.get(p.transactionId) ?? 0) + p.amount);
  return [...sums].filter(([, s]) => s !== 0).map(([id]) => id);
}
