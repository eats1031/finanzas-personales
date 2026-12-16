import { describe, expect, it } from 'vitest';
import {
  computeSummary,
  unbalancedTransactions,
  type LedgerSnapshot,
} from '$domain/ledger/summary';
import { pesos } from '$domain/money/money';
import type { Account, Category, Posting, Transaction } from '$domain/types';

// Datos sintéticos: nunca datos financieros reales.
const TODAY = '2026-12-14';
const T = '2026-12-01T00:00:00.000Z';

const account = (id: string, kind: Account['kind'], opening = 0, isLiquid = true): Account => ({
  id,
  name: id,
  kind,
  openingBalance: opening,
  openingDate: '2026-11-01',
  isLiquid,
  status: 'active',
  order: 0,
  createdAt: T,
  updatedAt: T,
});

const categories: Category[] = [
  { id: 'salario', name: 'Salario', type: 'income', archived: false, order: 0 },
  { id: 'comida', name: 'Alimentación', type: 'expense', archived: false, order: 1 },
  { id: 'intereses', name: 'Intereses', type: 'expense', archived: false, order: 2 },
  { id: 'ajustes', name: 'Ajustes', type: 'neutral', archived: false, order: 3 },
];

let seq = 0;
function tx(
  kind: Transaction['kind'],
  date: string,
  lines: [account: string | null, category: string | null, amount: number][],
  status: Transaction['status'] = 'executed',
): { t: Transaction; p: Posting[] } {
  const id = `tx${++seq}`;
  return {
    t: { id, date, kind, status, description: kind, createdAt: T, updatedAt: T },
    p: lines.map(([a, c, amount], i) => ({
      id: `${id}-${i}`,
      transactionId: id,
      ...(a ? { accountId: a } : {}),
      ...(c ? { categoryId: c } : {}),
      amount,
    })),
  };
}

function snapshot(accounts: Account[], items: { t: Transaction; p: Posting[] }[]): LedgerSnapshot {
  return {
    accounts,
    categories,
    transactions: items.map((i) => i.t),
    postings: items.flatMap((i) => i.p),
  };
}

const base = () => [
  account('banco', 'savings', pesos(1_000_000)),
  account('efectivo', 'cash', pesos(50_000)),
  account('cdt', 'savings', pesos(500_000), false),
  account('visa', 'credit_card'),
  account('prestamo', 'loan', pesos(-2_000_000)),
];

describe('resumen financiero', () => {
  it('sin datos, todo vale cero', () => {
    const s = computeSummary(
      { accounts: [], categories: [], transactions: [], postings: [] },
      TODAY,
    );
    expect(s).toMatchObject({
      totalBalance: 0,
      available: 0,
      monthIncome: 0,
      monthExpense: 0,
      monthSavings: 0,
      cardDebt: 0,
      loanDebt: 0,
      moneyAccountCount: 0,
    });
  });

  it('suma saldos iniciales; el disponible excluye cuentas no líquidas', () => {
    const s = computeSummary(snapshot(base(), []), TODAY);
    expect(s.totalBalance).toBe(pesos(1_550_000));
    expect(s.available).toBe(pesos(1_050_000));
    expect(s.loanDebt).toBe(pesos(2_000_000));
  });

  it('ingreso y gasto afectan saldo y totales del mes', () => {
    const s = computeSummary(
      snapshot(base(), [
        tx('income', '2026-12-05', [
          ['banco', null, pesos(3_000_000)],
          [null, 'salario', pesos(-3_000_000)],
        ]),
        tx('expense', '2026-12-06', [
          ['efectivo', null, pesos(-20_000)],
          [null, 'comida', pesos(20_000)],
        ]),
      ]),
      TODAY,
    );
    expect(s.monthIncome).toBe(pesos(3_000_000));
    expect(s.monthExpense).toBe(pesos(20_000));
    expect(s.monthSavings).toBe(pesos(2_980_000));
    expect(s.totalBalance).toBe(pesos(1_550_000 + 3_000_000 - 20_000));
  });

  it('una transferencia entre cuentas propias no es ingreso ni gasto', () => {
    const s = computeSummary(
      snapshot(base(), [
        tx('transfer', '2026-12-07', [
          ['banco', null, pesos(-100_000)],
          ['efectivo', null, pesos(100_000)],
        ]),
      ]),
      TODAY,
    );
    expect(s.monthIncome).toBe(0);
    expect(s.monthExpense).toBe(0);
    expect(s.totalBalance).toBe(pesos(1_550_000));
  });

  it('compra con tarjeta: un gasto y una deuda; el pago baja deuda sin segundo gasto', () => {
    const s = computeSummary(
      snapshot(base(), [
        tx('card_purchase', '2026-12-08', [
          ['visa', null, pesos(-300_000)],
          [null, 'comida', pesos(300_000)],
        ]),
        tx('card_payment', '2026-12-10', [
          ['banco', null, pesos(-100_000)],
          ['visa', null, pesos(100_000)],
        ]),
      ]),
      TODAY,
    );
    expect(s.monthExpense).toBe(pesos(300_000));
    expect(s.cardDebt).toBe(pesos(200_000));
    expect(s.totalBalance).toBe(pesos(1_450_000));
  });

  it('abono a deuda: el capital baja la deuda y el interés es gasto financiero aparte', () => {
    const s = computeSummary(
      snapshot(base(), [
        tx('debt_payment', '2026-12-11', [
          ['banco', null, pesos(-250_000)],
          ['prestamo', null, pesos(200_000)],
          [null, 'intereses', pesos(50_000)],
        ]),
      ]),
      TODAY,
    );
    expect(s.loanDebt).toBe(pesos(1_800_000));
    expect(s.monthExpense).toBe(pesos(50_000));
  });

  it('patrimonio neto: saldo total menos tarjetas y préstamos; puede ser negativo', () => {
    const s = computeSummary(snapshot(base(), []), TODAY);
    expect(s.netWorth).toBe(pesos(1_550_000 - 2_000_000));
    const conCompra = computeSummary(
      snapshot(base(), [
        tx('card_purchase', '2026-12-11', [
          ['visa', null, pesos(-200_000)],
          [null, 'comida', pesos(200_000)],
        ]),
      ]),
      TODAY,
    );
    expect(conCompra.netWorth).toBe(
      conCompra.totalBalance - conCompra.cardDebt - conCompra.loanDebt,
    );
    expect(conCompra.netWorth).toBe(pesos(1_550_000 - 2_000_000 - 200_000));
  });

  it('lo programado y lo futuro no afectan saldos ni totales', () => {
    const s = computeSummary(
      snapshot(base(), [
        tx('income', '2026-12-20', [
          ['banco', null, pesos(500_000)],
          [null, 'salario', pesos(-500_000)],
        ]),
        tx(
          'expense',
          '2026-12-10',
          [
            ['banco', null, pesos(-70_000)],
            [null, 'comida', pesos(70_000)],
          ],
          'scheduled',
        ),
      ]),
      TODAY,
    );
    expect(s.monthIncome).toBe(0);
    expect(s.monthExpense).toBe(0);
    expect(s.totalBalance).toBe(pesos(1_550_000));
  });

  it('los ajustes cambian el saldo sin contar como ingreso ni gasto', () => {
    const s = computeSummary(
      snapshot(base(), [
        tx('adjustment', '2026-12-12', [
          ['efectivo', null, pesos(-5_000)],
          [null, 'ajustes', pesos(5_000)],
        ]),
      ]),
      TODAY,
    );
    expect(s.monthExpense).toBe(0);
    expect(s.totalBalance).toBe(pesos(1_545_000));
  });

  it('los movimientos de otro mes no cuentan en los totales del mes, pero sí en el saldo', () => {
    const s = computeSummary(
      snapshot(base(), [
        tx('expense', '2026-11-20', [
          ['banco', null, pesos(-10_000)],
          [null, 'comida', pesos(10_000)],
        ]),
      ]),
      TODAY,
    );
    expect(s.monthExpense).toBe(0);
    expect(s.totalBalance).toBe(pesos(1_540_000));
  });

  it('las cuentas archivadas no cuentan', () => {
    const accounts = base().map((a) =>
      a.id === 'efectivo' ? { ...a, status: 'archived' as const } : a,
    );
    expect(computeSummary(snapshot(accounts, []), TODAY).totalBalance).toBe(pesos(1_500_000));
  });

  it('detecta transacciones cuyos asientos no suman cero', () => {
    const ok = tx('transfer', '2026-12-01', [
      ['banco', null, -1],
      ['efectivo', null, 1],
    ]);
    const bad = tx('expense', '2026-12-01', [
      ['banco', null, -100],
      [null, 'comida', 90],
    ]);
    expect(unbalancedTransactions([...ok.p, ...bad.p])).toEqual([bad.t.id]);
  });
});
