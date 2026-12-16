/**
 * Fase 5 · criterio de cierre: las cifras de los reportes cuadran con los movimientos.
 * Se arma un mes con todos los tipos de movimiento y se compara cada reporte contra el historial
 * (las mismas sumas que ve el usuario en Movimientos) y contra el inicio.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { FinanzasDB } from '$data/db';
import { openDatabase } from '$data/database-service';
import { loadSummary } from '$stores/dashboard';
import { createAccount } from '$data/repositories/accounts';
import { createCard } from '$data/repositories/cards';
import { createDebt } from '$data/repositories/debts';
import { createMovement } from '$data/repositories/movements';
import { buildMovementItems, filterMovements, totalsOf } from '$domain/movements/view';
import {
  categoryBreakdown,
  expenseByAccount,
  monthlySeries,
  natureBreakdown,
  netWorthSeries,
  reportPeriod,
  topExpenses,
  totalsFor,
  debtActivity,
} from '$domain/reports/reports';
import { movementsCsv } from '$domain/reports/csv';
import { pesos } from '$domain/money/money';
import { addDays, addMonths, todayInBogota } from '$domain/dates/dates';

const opened: FinanzasDB[] = [];
afterEach(async () => {
  while (opened.length) await opened.pop()?.delete();
});

const today = todayInBogota();
const monthStart = `${today.slice(0, 8)}01`;
const lastMonth = addMonths(monthStart, -1, 1);

async function scenario() {
  const db = new FinanzasDB(`fase5-${crypto.randomUUID()}`);
  opened.push(db);
  await openDatabase(db);
  const opening = addMonths(monthStart, -3, 1);
  const banco = await createAccount(
    {
      name: 'Bancolombia',
      kind: 'savings',
      openingBalance: pesos(5_000_000),
      openingDate: opening,
      isLiquid: true,
    },
    db,
  );
  const nequi = await createAccount(
    {
      name: 'Nequi',
      kind: 'wallet',
      openingBalance: pesos(200_000),
      openingDate: opening,
      isLiquid: true,
    },
    db,
  );
  const visa = await createCard(
    {
      name: 'Visa',
      creditLimit: pesos(3_000_000),
      currentDebt: pesos(100_000),
      openingDate: opening,
      statementDay: 20,
      dueDay: 5,
    },
    db,
  );
  const moto = await createDebt(
    {
      name: 'Crédito moto',
      debtType: 'bank_loan',
      creditor: 'Banco',
      principal: pesos(8_000_000),
      pending: pesos(6_000_000),
      openingDate: opening,
      frequency: 'monthly',
    },
    db,
  );
  const cats = await db.categories.toArray();
  const cat = (key: string) => cats.find((c) => c.systemKey === key)!.id;
  const custom = await db.categories.add({
    id: 'mascotas',
    name: 'Mascotas',
    type: 'expense',
    archived: false,
    order: 99,
  });

  const mv = (input: Parameters<typeof createMovement>[0]) => createMovement(input, db);
  // Mes anterior
  await mv({
    kind: 'income',
    date: lastMonth,
    amount: pesos(4_000_000),
    description: 'Salario',
    accountId: banco,
    categoryId: cat('income.salary'),
  });
  await mv({
    kind: 'expense',
    date: lastMonth,
    amount: pesos(1_000_000),
    description: 'Arriendo',
    accountId: banco,
    categoryId: cat('expense.housing'),
  });
  // Mes actual (todos con fecha ≤ hoy)
  await mv({
    kind: 'income',
    date: monthStart,
    amount: pesos(4_500_000),
    description: 'Salario',
    accountId: banco,
    categoryId: cat('income.salary'),
  });
  await mv({
    kind: 'income',
    date: monthStart,
    amount: pesos(300_000),
    description: 'Bono',
    accountId: nequi,
    categoryId: cat('income.bonus'),
  });
  await mv({
    kind: 'expense',
    date: monthStart,
    amount: pesos(1_200_000),
    description: 'Arriendo',
    accountId: banco,
    categoryId: cat('expense.housing'),
  });
  await mv({
    kind: 'expense',
    date: today,
    amount: 1_234_567, // $ 12.345,67
    description: 'Mercado',
    accountId: nequi,
    categoryId: cat('expense.food'),
  });
  await mv({
    kind: 'expense',
    date: today,
    amount: pesos(80_000),
    description: 'Veterinario',
    accountId: nequi,
    categoryId: custom,
  });
  await mv({
    kind: 'card_purchase',
    date: monthStart,
    amount: pesos(600_000),
    description: 'Zapatos',
    accountId: visa,
    categoryId: cat('expense.shopping'),
    installments: 3,
  });
  await mv({
    kind: 'interest',
    date: monthStart,
    amount: pesos(25_000),
    description: 'Intereses Visa',
    accountId: visa,
    categoryId: cat('expense.interest'),
  });
  await mv({
    kind: 'card_payment',
    date: today,
    amount: pesos(500_000),
    description: 'Pago Visa',
    accountId: banco,
    toAccountId: visa,
  });
  await mv({
    kind: 'transfer',
    date: today,
    amount: pesos(100_000),
    description: 'A Nequi',
    accountId: banco,
    toAccountId: nequi,
  });
  await mv({
    kind: 'debt_payment',
    date: today,
    amount: pesos(400_000),
    interest: pesos(90_000),
    description: 'Cuota moto',
    accountId: banco,
    toAccountId: moto,
    categoryId: cat('expense.interest'),
  });
  await mv({
    kind: 'adjustment',
    date: today,
    amount: pesos(-3_000),
    description: 'Ajuste',
    accountId: nequi,
  });
  // Futuro: no cuenta todavía
  await mv({
    kind: 'expense',
    date: addDays(today, 3),
    amount: pesos(999_999),
    description: 'Futuro',
    accountId: banco,
    categoryId: cat('expense.food'),
  });

  const data = {
    accounts: await db.accounts.toArray(),
    categories: await db.categories.toArray(),
    transactions: await db.transactions.toArray(),
    postings: await db.postings.toArray(),
  };
  return { db, data, banco, nequi, visa };
}

describe('las cifras de los reportes cuadran con los movimientos', () => {
  it('totales del mes = historial filtrado = inicio', async () => {
    const { db, data } = await scenario();
    const period = reportPeriod('month', 0, today);
    const totals = totalsFor(data, period.start, period.end, today);
    const items = filterMovements(buildMovementItems(data, today), {
      start: period.start,
      end: period.end,
    });
    const history = totalsOf(items);
    expect(totals.income).toBe(history.income);
    expect(totals.expense).toBe(history.expense);
    const summary = await loadSummary(db, today);
    expect(totals.income).toBe(summary.monthIncome);
    expect(totals.expense).toBe(summary.monthExpense);

    // Valores esperados a mano: ingresos 4.800.000; gastos 1.200.000 + 12.345,67 + 80.000 +
    // 600.000 + 25.000 + 90.000 (intereses del abono). El pago de tarjeta, la transferencia, el
    // capital, el ajuste y el gasto futuro no cuentan.
    expect(totals.income).toBe(pesos(4_800_000));
    expect(totals.expense).toBe(pesos(2_007_345) + 67);
    expect(totals.net).toBe(totals.income - totals.expense);
    expect(totals.savingsRate).toBe(58);
  });

  it('por categoría, por naturaleza y por cuenta suman el total de gastos', async () => {
    const { data, banco, nequi, visa } = await scenario();
    const period = reportPeriod('month', 0, today);
    const totals = totalsFor(data, period.start, period.end, today);
    const expense = categoryBreakdown(data, period, 'expense', today);
    expect(expense.total).toBe(totals.expense);
    expect(expense.lines.reduce((s, l) => s + l.amount, 0)).toBe(totals.expense);
    expect(expense.lines.reduce((s, l) => s + l.share, 0)).toBe(1000);
    expect(expense.lines[0]!.name).toBe('Vivienda');
    expect(expense.lines[0]!.previous).toBe(pesos(1_000_000));
    expect(expense.lines.find((l) => l.name === 'Intereses y cargos financieros')!.amount).toBe(
      pesos(115_000),
    );

    const natures = natureBreakdown(expense);
    expect(natures.reduce((s, n) => s + n.amount, 0)).toBe(totals.expense);
    expect(natures.find((n) => n.key === 'none')!.amount).toBe(pesos(80_000)); // Mascotas
    expect(natures.reduce((s, n) => s + n.share, 0)).toBe(1000);

    const income = categoryBreakdown(data, period, 'income', today);
    expect(income.total).toBe(totals.income);

    const byAccount = expenseByAccount(data, period, today);
    expect(byAccount.reduce((s, a) => s + a.amount, 0)).toBe(totals.expense);
    const of = (id: string) => byAccount.find((a) => a.accountId === id)?.amount;
    expect(of(visa)).toBe(pesos(625_000)); // compra + intereses, no el pago
    expect(of(banco)).toBe(pesos(1_290_000)); // arriendo + intereses del abono
    expect(of(nequi)).toBe(pesos(92_345) + 67);
  });

  it('la evolución mensual suma lo mismo que el año y el patrimonio cuadra con el inicio', async () => {
    const { db, data } = await scenario();
    const series = monthlySeries(data, today, 12, today);
    expect(series).toHaveLength(12);
    const last2 = series.slice(-2);
    expect(last2[0]!.income).toBe(pesos(4_000_000));
    expect(last2[0]!.expense).toBe(pesos(1_000_000));
    const yearStart = addMonths(monthStart, -11, 1);
    const twelve = totalsFor(data, yearStart, today, today);
    expect(series.reduce((s, p) => s + p.income, 0)).toBe(twelve.income);
    expect(series.reduce((s, p) => s + p.expense, 0)).toBe(twelve.expense);

    const worth = netWorthSeries(data, today, 12, today);
    const summary = await loadSummary(db, today);
    const now = worth[worth.length - 1]!;
    expect(now.date).toBe(today);
    expect(now.assets).toBe(summary.totalBalance);
    expect(now.debts).toBe(summary.cardDebt + summary.loanDebt);
    expect(now.netWorth).toBe(summary.totalBalance - summary.cardDebt - summary.loanDebt);
    // Los meses antes de abrir la primera cuenta no se dibujan.
    expect(worth).toHaveLength(4);
    expect(worth[0]!.date.slice(0, 7)).toBe(addMonths(monthStart, -3, 1).slice(0, 7));
  });

  it('los mayores gastos y el CSV salen de los mismos movimientos', async () => {
    const { data } = await scenario();
    const period = reportPeriod('month', 0, today);
    const top = topExpenses(data, period, today, 3);
    // El abono cuenta por sus intereses (90.000), más que el veterinario (80.000).
    expect(top.map((t) => t.description)).toEqual(['Arriendo', 'Zapatos', 'Cuota moto']);
    expect(top[2]!.amount).toBe(pesos(90_000));
    expect(top.some((t) => t.description === 'Pago Visa')).toBe(false);

    const items = filterMovements(buildMovementItems(data, today), {
      start: period.start,
      end: period.end,
    }).filter((m) => !m.pending);
    const csv = movementsCsv(items);
    const rows = csv.trim().split('\r\n').slice(1);
    expect(rows).toHaveLength(items.length);
    const expenseColumn = rows.reduce(
      (s, r) => s + Math.round(Number(r.split(';')[8]!.replace(',', '.')) * 100),
      0,
    );
    expect(expenseColumn).toBe(totalsFor(data, period.start, period.end, today).expense);
    expect(csv).not.toContain('Futuro');
  });

  it('actividad de deudas: pagos, capital e intereses del período cuadran con los saldos', async () => {
    const { db, data } = await scenario();
    const period = reportPeriod('month', 0, today);
    const d = debtActivity(data, period, today);
    const summary = await loadSummary(db, today);
    expect(d.cardEnd).toBe(summary.cardDebt);
    expect(d.loanEnd).toBe(summary.loanDebt);
    expect(d.cardStart).toBe(pesos(100_000));
    expect(d.loanStart).toBe(pesos(6_000_000));
    expect(d.cardPayments).toBe(pesos(500_000));
    expect(d.capitalPaid).toBe(pesos(400_000));
    expect(d.financialCharges).toBe(pesos(115_000));
    // Deuda final = inicial + compras y cargos − pagos.
    expect(d.cardEnd).toBe(d.cardStart + pesos(625_000) - d.cardPayments);
    expect(d.loanEnd).toBe(d.loanStart - d.capitalPaid);
  });
});
