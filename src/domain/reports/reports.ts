/**
 * Estadísticas y reportes (Fase 5). Todo se calcula desde los asientos, con las mismas reglas
 * que el inicio y el historial: solo movimientos ejecutados con fecha ≤ hoy; ingresos y gastos
 * salen de los asientos de categorías de ingreso y de gasto (transferencias, pagos de tarjeta,
 * capital de deudas y ajustes no cuentan). Así las cifras cuadran con los movimientos.
 */
import type { Account, Category, CategoryNature, Id, Posting, Transaction } from '../types';
import { isLiability } from '../types';
import type { Cents } from '../money/money';
import {
  addDays,
  addMonths,
  daysBetween,
  monthLabel,
  monthRange,
  formatDateCO,
  type ISODate,
} from '../dates/dates';
import { accountBalances, isEffective, type LedgerSnapshot } from '../ledger/summary';

export type PeriodKind = 'month' | 'year' | 'custom';

export interface Period {
  kind: PeriodKind;
  start: ISODate;
  end: ISODate;
  label: string;
  /** Período anterior de la misma longitud, para comparar. */
  previous: { start: ISODate; end: ISODate; label: string };
}

function yearRange(year: number) {
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

/**
 * Período del reporte. `offset` mueve meses o años hacia atrás (−1) o adelante (+1) desde hoy.
 * El personalizado usa `custom` y lo compara con los días inmediatamente anteriores.
 */
export function reportPeriod(
  kind: PeriodKind,
  offset: number,
  today: ISODate,
  custom?: { start: ISODate; end: ISODate },
): Period {
  if (kind === 'month') {
    const anchor = addMonths(`${today.slice(0, 8)}01`, offset, 1);
    const prev = addMonths(anchor, -1, 1);
    return {
      kind,
      ...monthRange(anchor),
      label: monthLabel(anchor),
      previous: { ...monthRange(prev), label: monthLabel(prev) },
    };
  }
  if (kind === 'year') {
    const year = Number(today.slice(0, 4)) + offset;
    return {
      kind,
      ...yearRange(year),
      label: String(year),
      previous: { ...yearRange(year - 1), label: String(year - 1) },
    };
  }
  const start = custom && custom.start <= custom.end ? custom.start : today;
  const end = custom && custom.start <= custom.end ? custom.end : today;
  const days = daysBetween(start, end) + 1;
  const pEnd = addDays(start, -1);
  const pStart = addDays(pEnd, -(days - 1));
  return {
    kind,
    start,
    end,
    label: `${formatDateCO(start)} – ${formatDateCO(end)}`,
    previous: {
      start: pStart,
      end: pEnd,
      label: `${formatDateCO(pStart)} – ${formatDateCO(pEnd)}`,
    },
  };
}

/** Movimientos que cuentan en un rango: ejecutados, dentro del rango y con fecha ≤ hoy. */
function effectiveIn(
  transactions: readonly Transaction[],
  start: ISODate,
  end: ISODate,
  today: ISODate,
): Map<Id, Transaction> {
  const out = new Map<Id, Transaction>();
  for (const t of transactions) {
    if (isEffective(t, today) && t.date >= start && t.date <= end) out.set(t.id, t);
  }
  return out;
}

export interface Totals {
  income: Cents;
  expense: Cents;
  /** Ingresos − gastos. */
  net: Cents;
  /** Porcentaje del ingreso que se ahorró (neto ÷ ingreso), entero; null sin ingresos. */
  savingsRate: number | null;
}

export interface CategoryLine {
  categoryId: Id;
  name: string;
  amount: Cents;
  /** Porcentaje del total, en décimas (153 = 15,3 %). Los de una lista suman exactamente 1000. */
  share: number;
  previous: Cents;
  nature?: CategoryNature;
}

export interface Breakdown {
  total: Cents;
  lines: CategoryLine[];
}

/** Suma de ingresos y gastos por categoría en un rango (asientos de categoría). */
function categorySums(
  snapshot: LedgerSnapshot,
  start: ISODate,
  end: ISODate,
  today: ISODate,
): { income: Map<Id, Cents>; expense: Map<Id, Cents> } {
  const txs = effectiveIn(snapshot.transactions, start, end, today);
  const typeById = new Map(snapshot.categories.map((c) => [c.id, c.type]));
  const income = new Map<Id, Cents>();
  const expense = new Map<Id, Cents>();
  for (const p of snapshot.postings) {
    if (!p.categoryId || !txs.has(p.transactionId)) continue;
    const type = typeById.get(p.categoryId);
    if (type === 'income') income.set(p.categoryId, (income.get(p.categoryId) ?? 0) - p.amount);
    else if (type === 'expense')
      expense.set(p.categoryId, (expense.get(p.categoryId) ?? 0) + p.amount);
  }
  return { income, expense };
}

const sum = (m: Map<Id, Cents>) => [...m.values()].reduce((s, v) => s + v, 0);

export function totalsFor(
  snapshot: LedgerSnapshot,
  start: ISODate,
  end: ISODate,
  today: ISODate,
): Totals {
  const { income, expense } = categorySums(snapshot, start, end, today);
  const inc = sum(income);
  const exp = sum(expense);
  const net = inc - exp;
  return {
    income: inc,
    expense: exp,
    net,
    savingsRate: inc > 0 ? Math.round((net * 100) / inc) : null,
  };
}

/**
 * Reparte 1000 décimas de porcentaje entre los valores con el método del mayor residuo, para que
 * la lista sume exactamente 100,0 %. Valores negativos o cero reciben 0.
 */
export function shares(values: readonly Cents[]): number[] {
  const positive = values.map((v) => Math.max(0, v));
  const total = positive.reduce((s, v) => s + v, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = positive.map((v) => (v * 1000) / total);
  const base = raw.map(Math.floor);
  let left = 1000 - base.reduce((s, v) => s + v, 0);
  const order = raw
    .map((r, i) => ({ i, rest: r - Math.floor(r) }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    if (positive[i]! > 0) {
      base[i]!++;
      left--;
    }
  }
  return base;
}

export function formatShare(share: number): string {
  return `${Math.floor(share / 10)},${share % 10} %`;
}

/** Ingresos o gastos por categoría en el período, con el período anterior para comparar. */
export function categoryBreakdown(
  snapshot: LedgerSnapshot,
  period: Period,
  type: 'income' | 'expense',
  today: ISODate,
): Breakdown {
  const now = categorySums(snapshot, period.start, period.end, today)[type];
  const before = categorySums(snapshot, period.previous.start, period.previous.end, today)[type];
  const byId = new Map<Id, Category>(snapshot.categories.map((c) => [c.id, c]));
  const ids = [...now.keys()].filter((id) => (now.get(id) ?? 0) !== 0);
  ids.sort(
    (a, b) =>
      (now.get(b) ?? 0) - (now.get(a) ?? 0) ||
      (byId.get(a)?.name ?? '').localeCompare(byId.get(b)?.name ?? '', 'es'),
  );
  const amounts = ids.map((id) => now.get(id) ?? 0);
  const pct = shares(amounts);
  return {
    total: amounts.reduce((s, v) => s + v, 0),
    lines: ids.map((id, i) => {
      const c = byId.get(id);
      return {
        categoryId: id,
        name: c?.name ?? 'Categoría eliminada',
        amount: amounts[i]!,
        share: pct[i]!,
        previous: before.get(id) ?? 0,
        ...(c?.nature ? { nature: c.nature } : {}),
      };
    }),
  };
}

export const NATURE_LABELS: Record<CategoryNature | 'none', string> = {
  fixed: 'Fijos',
  variable: 'Variables',
  occasional: 'Ocasionales',
  none: 'Sin clasificar',
};

/** Gastos agrupados por naturaleza de la categoría (fijos, variables, ocasionales). */
export function natureBreakdown(
  expense: Breakdown,
): { key: CategoryNature | 'none'; label: string; amount: Cents; share: number }[] {
  const keys: (CategoryNature | 'none')[] = ['fixed', 'variable', 'occasional', 'none'];
  const amounts = keys.map((k) =>
    expense.lines.filter((l) => (l.nature ?? 'none') === k).reduce((s, l) => s + l.amount, 0),
  );
  const pct = shares(amounts);
  return keys
    .map((key, i) => ({ key, label: NATURE_LABELS[key], amount: amounts[i]!, share: pct[i]! }))
    .filter((r) => r.amount !== 0);
}

export interface AccountLine {
  accountId: Id;
  name: string;
  kind: Account['kind'];
  amount: Cents;
  share: number;
}

/**
 * Gastos del período según la cuenta o tarjeta con que se pagaron. Un gasto con tarjeta se
 * atribuye a la tarjeta (la compra), no a la cuenta con que después se pagó la tarjeta.
 */
export function expenseByAccount(
  snapshot: LedgerSnapshot,
  period: Period,
  today: ISODate,
): AccountLine[] {
  const txs = effectiveIn(snapshot.transactions, period.start, period.end, today);
  const typeById = new Map(snapshot.categories.map((c) => [c.id, c.type]));
  const byTx = new Map<Id, Posting[]>();
  for (const p of snapshot.postings) {
    if (!txs.has(p.transactionId)) continue;
    const list = byTx.get(p.transactionId);
    if (list) list.push(p);
    else byTx.set(p.transactionId, [p]);
  }
  const totals = new Map<Id, Cents>();
  for (const lines of byTx.values()) {
    const expense = lines
      .filter((p) => p.categoryId && typeById.get(p.categoryId) === 'expense')
      .reduce((s, p) => s + p.amount, 0);
    if (!expense) continue;
    // La cuenta que pagó: el asiento de cuenta que sale (negativo).
    const payer = lines.find((p) => p.accountId && p.amount < 0)?.accountId;
    if (!payer) continue;
    totals.set(payer, (totals.get(payer) ?? 0) + expense);
  }
  const accounts = new Map(snapshot.accounts.map((a) => [a.id, a]));
  const ids = [...totals.keys()].sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0));
  const pct = shares(ids.map((id) => totals.get(id) ?? 0));
  return ids.map((id, i) => ({
    accountId: id,
    name: accounts.get(id)?.name ?? 'Cuenta eliminada',
    kind: accounts.get(id)?.kind ?? 'other',
    amount: totals.get(id) ?? 0,
    share: pct[i]!,
  }));
}

export interface MonthPoint {
  /** Primer día del mes. */
  month: ISODate;
  label: string;
  income: Cents;
  expense: Cents;
  net: Cents;
}

const SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function shortMonth(month: ISODate, withYear = false): string {
  const label = SHORT[Number(month.slice(5, 7)) - 1]!;
  return withYear ? `${label} ${month.slice(2, 4)}` : label;
}

/** Ingresos y gastos de los `count` meses que terminan en el mes de `endMonth`. */
export function monthlySeries(
  snapshot: LedgerSnapshot,
  endMonth: ISODate,
  count: number,
  today: ISODate,
): MonthPoint[] {
  const last = `${endMonth.slice(0, 8)}01`;
  const points: MonthPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const month = addMonths(last, -i, 1);
    const { start, end } = monthRange(month);
    const t = totalsFor(snapshot, start, end, today);
    points.push({
      month,
      label: shortMonth(month),
      income: t.income,
      expense: t.expense,
      net: t.net,
    });
  }
  return points;
}

export interface NetWorthPoint {
  /** Fecha de corte (último día del mes, u hoy para el mes en curso). */
  date: ISODate;
  label: string;
  assets: Cents;
  debts: Cents;
  /** Activos − deudas. */
  netWorth: Cents;
}

/**
 * Patrimonio neto al cierre de cada mes: dinero en cuentas menos deudas de tarjetas y préstamos.
 * Incluye cuentas archivadas (su saldo en esa fecha era real). Los meses futuros no se calculan.
 */
export function netWorthSeries(
  snapshot: LedgerSnapshot,
  endMonth: ISODate,
  count: number,
  today: ISODate,
): NetWorthPoint[] {
  const last = `${endMonth.slice(0, 8)}01`;
  const points: NetWorthPoint[] = [];
  // Antes de la primera cuenta no hay historia: esos meses no se dibujan.
  const first = snapshot.accounts.reduce<ISODate | null>(
    (min, a) => (min === null || a.openingDate < min ? a.openingDate : min),
    null,
  );
  for (let i = count - 1; i >= 0; i--) {
    const month = addMonths(last, -i, 1);
    if (month > today || !first || monthRange(month).end < first) continue;
    const monthEnd = monthRange(month).end;
    const cut = monthEnd < today ? monthEnd : today;
    const balances = accountBalances(snapshot, cut);
    let assets = 0;
    let debts = 0;
    for (const a of snapshot.accounts) {
      if (a.openingDate > cut) continue;
      const b = balances.get(a.id) ?? 0;
      if (isLiability(a.kind)) debts -= b;
      else assets += b;
    }
    points.push({ date: cut, label: shortMonth(month), assets, debts, netWorth: assets - debts });
  }
  return points;
}

export interface TopExpense {
  transactionId: Id;
  date: ISODate;
  description: string;
  categoryName: string;
  amount: Cents;
}

/** Los gastos más grandes del período (por su efecto de gasto: intereses de un abono, etc.). */
export function topExpenses(
  snapshot: LedgerSnapshot,
  period: Period,
  today: ISODate,
  limit = 5,
): TopExpense[] {
  const txs = effectiveIn(snapshot.transactions, period.start, period.end, today);
  const cats = new Map(snapshot.categories.map((c) => [c.id, c]));
  const byTx = new Map<Id, { amount: Cents; categoryId?: Id }>();
  for (const p of snapshot.postings) {
    if (!p.categoryId || !txs.has(p.transactionId)) continue;
    if (cats.get(p.categoryId)?.type !== 'expense') continue;
    const cur = byTx.get(p.transactionId) ?? { amount: 0, categoryId: p.categoryId };
    cur.amount += p.amount;
    byTx.set(p.transactionId, cur);
  }
  return [...byTx.entries()]
    .filter(([, v]) => v.amount > 0)
    .map(([id, v]) => {
      const tx = txs.get(id)!;
      return {
        transactionId: id,
        date: tx.date,
        description: tx.description,
        categoryName: (v.categoryId && cats.get(v.categoryId)?.name) || 'Sin categoría',
        amount: v.amount,
      };
    })
    .sort((a, b) => b.amount - a.amount || (a.date < b.date ? 1 : -1))
    .slice(0, limit);
}

export interface Pace {
  /** Días del período ya transcurridos (hasta hoy). */
  elapsedDays: number;
  totalDays: number;
  /** Gasto promedio por día transcurrido. */
  dailyAverage: Cents;
  /** Gasto estimado al cierre si sigue el mismo ritmo; null si el período ya terminó. */
  projected: Cents | null;
}

export function expensePace(period: Period, expense: Cents, today: ISODate): Pace | null {
  if (period.start > today) return null;
  const totalDays = daysBetween(period.start, period.end) + 1;
  const last = period.end < today ? period.end : today;
  const elapsedDays = daysBetween(period.start, last) + 1;
  // Son estimaciones: se redondean a pesos enteros.
  const toPesos = (v: number) => Math.round(v / 100) * 100;
  const dailyAverage = toPesos(expense / elapsedDays);
  const running = period.end >= today;
  return {
    elapsedDays,
    totalDays,
    dailyAverage,
    projected: running ? toPesos((expense * totalDays) / elapsedDays) : null,
  };
}

/** Variación porcentual entera frente al período anterior; null si antes era cero. */
export function change(now: Cents, before: Cents): number | null {
  if (before === 0) return null;
  return Math.round(((now - before) * 100) / Math.abs(before));
}

export interface DebtActivity {
  /** Deuda (positivo = se debe) al empezar y al terminar el período (o hoy). */
  cardStart: Cents;
  cardEnd: Cents;
  loanStart: Cents;
  loanEnd: Cents;
  /** Pagado a tarjetas en el período. */
  cardPayments: Cents;
  /** Capital abonado a préstamos y deudas en el período. */
  capitalPaid: Cents;
  /** Intereses y cargos financieros pagados (categorías de intereses y cuota de manejo). */
  financialCharges: Cents;
}

export function debtActivity(
  snapshot: LedgerSnapshot,
  period: Period,
  today: ISODate,
): DebtActivity {
  const startCut = addDays(period.start, -1);
  const endCut = period.end < today ? period.end : today;
  const debtAt = (cut: ISODate) => {
    const balances = accountBalances(snapshot, cut);
    let card = 0;
    let loan = 0;
    for (const a of snapshot.accounts) {
      if (!isLiability(a.kind) || a.openingDate > cut) continue;
      const b = balances.get(a.id) ?? 0;
      if (a.kind === 'credit_card') card -= b;
      else loan -= b;
    }
    return { card, loan };
  };
  const start = debtAt(startCut);
  const end = period.start > today ? start : debtAt(endCut);

  const txs = effectiveIn(snapshot.transactions, period.start, period.end, today);
  const accounts = new Map(snapshot.accounts.map((a) => [a.id, a]));
  const charges = new Set(
    snapshot.categories
      .filter((c) => c.systemKey === 'expense.interest' || c.systemKey === 'expense.card_fee')
      .map((c) => c.id),
  );
  let cardPayments = 0;
  let capitalPaid = 0;
  let financialCharges = 0;
  for (const p of snapshot.postings) {
    const tx = txs.get(p.transactionId);
    if (!tx) continue;
    if (p.categoryId && charges.has(p.categoryId)) financialCharges += p.amount;
    if (!p.accountId || p.amount <= 0) continue;
    const kind = accounts.get(p.accountId)?.kind;
    if (tx.kind === 'card_payment' && kind === 'credit_card') cardPayments += p.amount;
    if (tx.kind === 'debt_payment' && kind && isLiability(kind) && kind !== 'credit_card')
      capitalPaid += p.amount;
  }
  return {
    cardStart: start.card,
    cardEnd: end.card,
    loanStart: start.loan,
    loanEnd: end.loan,
    cardPayments,
    capitalPaid,
    financialCharges,
  };
}
