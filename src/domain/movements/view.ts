/**
 * Vista de movimientos para el historial: una fila por transacción, filtros, búsqueda y totales.
 * Todo se calcula desde los asientos guardados (nada se inventa).
 */
import type { Account, Category, Id, Posting, Transaction } from '../types';
import { TWO_ACCOUNT_KINDS, isMovementKind } from '../operations/movements';
import type { Cents } from '../money/money';
import type { ISODate } from '../dates/dates';
import { addDays, monthRange } from '../dates/dates';

export interface MovementItem {
  id: Id;
  kind: Transaction['kind'];
  date: ISODate;
  description: string;
  notes?: string;
  /** Valor con signo desde tu punto de vista: + entra, − sale, transferencias en positivo. */
  amount: Cents;
  /** Valor absoluto, para filtros por monto. */
  magnitude: Cents;
  accountId: Id;
  accountName: string;
  toAccountId?: Id;
  toAccountName?: string;
  /** Lo que entró al destino (en un abono a deuda: el capital, sin intereses). */
  toAmount?: Cents;
  categoryId?: Id;
  categoryName?: string;
  paymentMethod?: string;
  /** Parte del movimiento que es ingreso (asientos en categorías de ingreso). */
  incomeEffect: Cents;
  /** Parte del movimiento que es gasto (asientos en categorías de gasto): gastos, compras con
   *  tarjeta, intereses y cargos, intereses de un abono. Pagos y transferencias: 0. */
  expenseEffect: Cents;
  /** Abono a deuda: intereses incluidos. */
  interest?: Cents;
  extraPayment?: boolean;
  /** Fecha futura: todavía no afecta los saldos. */
  pending: boolean;
  status: Transaction['status'];
  createdAt: string;
}

export function buildMovementItems(
  data: {
    transactions: readonly Transaction[];
    postings: readonly Posting[];
    accounts: readonly Account[];
    categories: readonly Category[];
  },
  today: ISODate,
): MovementItem[] {
  const accountName = new Map(data.accounts.map((a) => [a.id, a.name]));
  const categoryName = new Map(data.categories.map((c) => [c.id, c.name]));
  const categoryType = new Map(data.categories.map((c) => [c.id, c.type]));
  const byTx = new Map<Id, Posting[]>();
  for (const p of data.postings) {
    const list = byTx.get(p.transactionId);
    if (list) list.push(p);
    else byTx.set(p.transactionId, [p]);
  }

  const items: MovementItem[] = [];
  for (const tx of data.transactions) {
    const lines = byTx.get(tx.id) ?? [];
    const accountLines = lines.filter((p) => p.accountId);
    const category = lines.find((p) => p.categoryId);
    let amount: Cents;
    let accountId: Id;
    let toAccountId: Id | undefined;
    let toAmount: Cents | undefined;

    if (isMovementKind(tx.kind) && TWO_ACCOUNT_KINDS.has(tx.kind)) {
      // Origen → destino. El valor es lo que salió del origen (en un abono: capital + intereses).
      const from = accountLines.find((p) => p.amount < 0);
      const to = accountLines.find((p) => p.amount > 0);
      amount = tx.kind === 'transfer' ? (to?.amount ?? 0) : -(from?.amount ?? 0);
      accountId = from?.accountId ?? '';
      toAccountId = to?.accountId;
      toAmount = to?.amount;
    } else {
      const main = accountLines[0];
      amount = main?.amount ?? 0;
      accountId = main?.accountId ?? '';
    }

    let incomeEffect = 0;
    let expenseEffect = 0;
    for (const p of lines) {
      if (!p.categoryId) continue;
      const type = categoryType.get(p.categoryId);
      if (type === 'income') incomeEffect -= p.amount;
      else if (type === 'expense') expenseEffect += p.amount;
    }

    items.push({
      id: tx.id,
      kind: tx.kind,
      date: tx.date,
      description: tx.description,
      ...(tx.notes ? { notes: tx.notes } : {}),
      amount,
      magnitude: Math.abs(amount),
      accountId,
      accountName: accountName.get(accountId) ?? 'Cuenta eliminada',
      ...(toAccountId
        ? {
            toAccountId,
            toAccountName: accountName.get(toAccountId) ?? 'Cuenta eliminada',
            ...(toAmount !== undefined ? { toAmount } : {}),
          }
        : {}),
      ...(category?.categoryId
        ? { categoryId: category.categoryId, categoryName: categoryName.get(category.categoryId) }
        : {}),
      ...(tx.paymentMethod ? { paymentMethod: tx.paymentMethod } : {}),
      incomeEffect,
      expenseEffect,
      ...(tx.kind === 'debt_payment' && category ? { interest: category.amount } : {}),
      ...(tx.extraPayment ? { extraPayment: true } : {}),
      pending: tx.status !== 'executed' || tx.date > today,
      status: tx.status,
      createdAt: tx.createdAt,
    });
  }
  // Más reciente primero; a igual fecha, el último registrado primero.
  return items.sort((a, b) =>
    a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1,
  );
}

export type PeriodPreset = 'month' | 'previous-month' | 'last-30' | 'year' | 'all' | 'custom';

export const PERIOD_LABELS: Record<PeriodPreset, string> = {
  month: 'Este mes',
  'previous-month': 'Mes anterior',
  'last-30': 'Últimos 30 días',
  year: 'Este año',
  all: 'Todo',
  custom: 'Personalizado',
};

export function periodRange(
  preset: PeriodPreset,
  today: ISODate,
  custom?: { start?: ISODate; end?: ISODate },
): { start: ISODate | null; end: ISODate | null } {
  switch (preset) {
    case 'month':
      return monthRange(today);
    case 'previous-month':
      return monthRange(addDays(monthRange(today).start, -1));
    case 'last-30':
      return { start: addDays(today, -29), end: today };
    case 'year':
      return { start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` };
    case 'all':
      return { start: null, end: null };
    case 'custom':
      return { start: custom?.start || null, end: custom?.end || null };
  }
}

export interface MovementFilter {
  start?: ISODate | null;
  end?: ISODate | null;
  kinds?: readonly Transaction['kind'][];
  accountId?: Id;
  categoryId?: Id;
  min?: Cents | null;
  max?: Cents | null;
  text?: string;
}

/** Minúsculas y sin tildes, para buscar "alimentacion" y encontrar "Alimentación". */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es');
}

export function filterMovements(items: readonly MovementItem[], f: MovementFilter): MovementItem[] {
  const needle = f.text ? normalizeText(f.text.trim()) : '';
  return items.filter((m) => {
    if (f.start && m.date < f.start) return false;
    if (f.end && m.date > f.end) return false;
    if (f.kinds && f.kinds.length && !f.kinds.includes(m.kind)) return false;
    if (f.accountId && m.accountId !== f.accountId && m.toAccountId !== f.accountId) return false;
    if (f.categoryId && m.categoryId !== f.categoryId) return false;
    if (f.min != null && m.magnitude < f.min) return false;
    if (f.max != null && m.magnitude > f.max) return false;
    if (needle) {
      const hay = normalizeText(
        [m.description, m.notes, m.categoryName, m.accountName, m.toAccountName]
          .filter(Boolean)
          .join(' '),
      );
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}

export interface MovementTotals {
  income: Cents;
  expense: Cents;
  net: Cents;
  count: number;
}

/**
 * Totales de una lista ya filtrada, desde los asientos en categorías: una compra con tarjeta es
 * gasto una sola vez; pagos de tarjeta, transferencias, avances, desembolsos y ajustes no son
 * ingreso ni gasto; de un abono a deuda solo los intereses son gasto.
 */
export function totalsOf(items: readonly MovementItem[]): MovementTotals {
  let income = 0;
  let expense = 0;
  for (const m of items) {
    if (m.pending) continue;
    income += m.incomeEffect;
    expense += m.expenseEffect;
  }
  return { income, expense, net: income - expense, count: items.length };
}

/** Agrupa por fecha conservando el orden. */
export function groupByDate(
  items: readonly MovementItem[],
): { date: ISODate; items: MovementItem[] }[] {
  const groups: { date: ISODate; items: MovementItem[] }[] = [];
  for (const m of items) {
    const last = groups.at(-1);
    if (last && last.date === m.date) last.items.push(m);
    else groups.push({ date: m.date, items: [m] });
  }
  return groups;
}
