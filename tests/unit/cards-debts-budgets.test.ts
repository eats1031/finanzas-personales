import { describe, expect, it } from 'vitest';
import {
  cardStatus,
  formatBp,
  installmentSchedule,
  parsePercentToBp,
  planProgress,
  validateCard,
  type CardInput,
} from '$domain/cards/cards';
import { debtStatus, nextDueFrom, validateDebt, type DebtInput } from '$domain/debts/debts';
import {
  alertLevel,
  budgetRange,
  budgetUsage,
  validateBudget,
  type BudgetInput,
} from '$domain/budgets/budgets';
import {
  addMonths,
  daysBetween,
  nextDayOfMonth,
  weekRange,
  dateWithDay,
} from '$domain/dates/dates';
import { pesos, sumCents } from '$domain/money/money';
import type { Account, Budget, Category, DebtDetails, Posting, Transaction } from '$domain/types';

const T = '2026-12-01T00:00:00.000Z';

describe('fechas de corte y de pago', () => {
  it('calcula el próximo día del mes, ajustando meses cortos', () => {
    expect(nextDayOfMonth(15, '2026-12-14')).toBe('2026-12-15');
    expect(nextDayOfMonth(15, '2026-12-15')).toBe('2026-12-15');
    expect(nextDayOfMonth(15, '2026-12-16')).toBe('2027-01-15');
    expect(nextDayOfMonth(31, '2027-02-10')).toBe('2027-02-28');
    expect(nextDayOfMonth(30, '2028-02-29')).toBe('2028-02-29');
  });

  it('suma meses conservando el día ancla y normaliza el año', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-02-28', 1, 31)).toBe('2027-03-31');
    expect(addMonths('2026-12-05', 1)).toBe('2027-01-05');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(dateWithDay(2026, 13, 1)).toBe('2027-01-01');
  });

  it('semana de lunes a domingo y días entre fechas', () => {
    expect(weekRange('2026-12-17')).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    expect(weekRange('2026-12-20')).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    expect(daysBetween('2026-12-14', '2027-01-01')).toBe(18);
  });
});

describe('tarjetas', () => {
  const card = (over: Partial<CardInput> = {}): CardInput => ({
    name: 'Visa Bancolombia',
    creditLimit: pesos(5_000_000),
    currentDebt: 0,
    openingDate: '2026-12-01',
    statementDay: 15,
    dueDay: 5,
    ...over,
  });
  const ctx = { existing: [] as Account[], today: '2026-12-14' };

  it('acepta una tarjeta válida', () => {
    expect(validateCard(card({ last4: '4417', rateBp: 2550 }), ctx).ok).toBe(true);
  });

  it.each([
    [{ creditLimit: 0 }, 'creditLimit'],
    [{ currentDebt: -1 }, 'currentDebt'],
    [{ statementDay: 0 }, 'statementDay'],
    [{ dueDay: 32 }, 'dueDay'],
    [{ last4: '4417 1234 5678 9012' }, 'last4'],
    [{ last4: '123' }, 'last4'],
    [{ last4: 'abcd' }, 'last4'],
    [{ rateBp: 25_000 }, 'rateBp'],
    [{ openingDate: '2026-12-20' }, 'openingDate'],
    [{ name: '' }, 'name'],
  ] as [Partial<CardInput>, string][])('rechaza %o', (over, field) => {
    const r = validateCard(card(over), ctx);
    expect(r.ok ? {} : r.errors).toHaveProperty(field);
  });

  it('calcula deuda, cupo disponible, utilización y próximas fechas', () => {
    const s = cardStatus(
      { accountId: 'v', creditLimit: pesos(4_000_000), statementDay: 15, dueDay: 5 },
      -pesos(1_000_000),
      '2026-12-14',
    );
    expect(s).toEqual({
      debt: pesos(1_000_000),
      limit: pesos(4_000_000),
      available: pesos(3_000_000),
      utilization: 25,
      nextStatement: '2026-12-15',
      nextDue: '2027-01-05',
    });
    const over = cardStatus(
      { accountId: 'v', creditLimit: 100, statementDay: 1, dueDay: 1 },
      -150,
      '2026-12-14',
    );
    expect(over.available).toBe(-50);
    expect(over.utilization).toBe(150);
  });

  it('el plan de cuotas suma exacto y se factura desde el primer corte', () => {
    const plan = installmentSchedule('2026-12-14', pesos(1_000_000), 3, 15);
    expect(plan.map((p) => p.date)).toEqual(['2026-12-15', '2027-01-15', '2027-02-15']);
    expect(sumCents(plan.map((p) => p.amount))).toBe(pesos(1_000_000));
    // Compra después del corte: la primera cuota llega al corte del mes siguiente.
    expect(installmentSchedule('2026-12-16', 100, 2, 15).map((p) => p.date)).toEqual([
      '2027-01-15',
      '2027-02-15',
    ]);
    // Corte el 31: se ajusta a febrero y vuelve al 31.
    expect(installmentSchedule('2027-01-31', 300, 3, 31).map((p) => p.date)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
    ]);
  });

  it('muestra el avance de las cuotas', () => {
    const plan = {
      id: 'p',
      transactionId: 't',
      installments: 3,
      schedule: installmentSchedule('2026-11-10', 999, 3, 15),
    };
    expect(planProgress(plan, '2026-12-14')).toEqual({
      installments: 3,
      billed: 1,
      next: { number: 2, date: '2026-12-15', amount: 333 },
      remaining: 666,
    });
  });

  it('convierte tasas de porcentaje a puntos básicos y de vuelta', () => {
    expect(parsePercentToBp('25,5')).toBe(2550);
    expect(parsePercentToBp('1.99')).toBe(199);
    expect(parsePercentToBp('')).toBeNull();
    expect(parsePercentToBp('abc')).toBeNaN();
    expect(formatBp(2550)).toBe('25,5 %');
    expect(formatBp(199)).toBe('1,99 %');
    expect(formatBp(3000)).toBe('30 %');
  });
});

describe('deudas', () => {
  const debt = (over: Partial<DebtInput> = {}): DebtInput => ({
    name: 'Crédito moto',
    debtType: 'bank_loan',
    creditor: 'Banco de Bogotá',
    principal: pesos(12_000_000),
    pending: pesos(9_000_000),
    openingDate: '2026-12-01',
    installment: pesos(500_000),
    frequency: 'monthly',
    nextDueDate: '2026-12-20',
    ...over,
  });
  const ctx = {
    existing: [{ id: 'banco', name: 'Banco', kind: 'savings', status: 'active' }] as Account[],
    today: '2026-12-14',
  };

  it('valida y exige el valor inicial, el acreedor y una cuenta válida para el desembolso', () => {
    expect(validateDebt(debt(), ctx).ok).toBe(true);
    const err = (over: Partial<DebtInput>) => {
      const r = validateDebt(debt(over), ctx);
      return r.ok ? {} : r.errors;
    };
    expect(err({ principal: 0 })).toHaveProperty('principal');
    expect(err({ creditor: ' ' })).toHaveProperty('creditor');
    expect(err({ disbursementAccountId: 'banco' })).toHaveProperty('pending');
    expect(err({ disbursementAccountId: 'otra', pending: pesos(12_000_000) })).toHaveProperty(
      'disbursementAccountId',
    );
    expect(
      validateDebt(debt({ disbursementAccountId: 'banco', pending: pesos(12_000_000) }), ctx).ok,
    ).toBe(true);
  });

  it('calcula la próxima fecha de pago según la frecuencia', () => {
    expect(nextDueFrom('2026-10-20', 'monthly', '2026-12-14')).toBe('2026-12-20');
    expect(nextDueFrom('2026-12-20', 'monthly', '2026-12-21')).toBe('2027-01-20');
    expect(nextDueFrom('2026-12-01', 'weekly', '2026-12-14')).toBe('2026-12-15');
    expect(nextDueFrom('2026-12-15', 'semimonthly', '2026-12-16')).toBe('2026-12-30');
    expect(nextDueFrom('2026-12-15', 'semimonthly', '2026-12-31')).toBe('2027-01-15');
    expect(nextDueFrom('2027-02-15', 'semimonthly', '2027-02-16')).toBe('2027-02-28');
    expect(nextDueFrom('2026-01-31', 'monthly', '2026-02-01')).toBe('2026-02-28');
    expect(nextDueFrom('2026-01-31', 'monthly', '2026-03-01')).toBe('2026-03-31');
  });

  it('progreso y fecha estimada de finalización con la cuota (sin intereses)', () => {
    const details: DebtDetails = {
      accountId: 'd',
      debtType: 'bank_loan',
      creditor: 'Banco',
      principal: pesos(12_000_000),
      installment: pesos(500_000),
      frequency: 'monthly',
      nextDueDate: '2026-12-20',
    };
    const s = debtStatus(details, -pesos(9_000_000), '2026-12-14');
    expect(s.progress).toBe(25);
    expect(s.nextDue).toBe('2026-12-20');
    // 18 cuotas: diciembre 2026 + 17 meses = mayo 2028.
    expect(s.estimatedEnd).toBe('2028-05-20');
    expect(s.estimatedFromInstallment).toBe(true);
    const paid = debtStatus(details, 0, '2026-12-14');
    expect(paid).toMatchObject({ pending: 0, progress: 100, nextDue: null });
  });
});

describe('presupuestos', () => {
  const categories = [
    { id: 'comida', type: 'expense' },
    { id: 'salario', type: 'income' },
  ] as Category[];
  const input = (over: Partial<BudgetInput> = {}): BudgetInput => ({
    name: 'Comida',
    period: 'monthly',
    amount: pesos(1_000_000),
    categoryIds: ['comida'],
    alertThresholds: [100, 50, 75, 90, 90],
    startDate: '2026-12-01',
    ...over,
  });

  it('valida categorías de gasto, umbrales y período personalizado', () => {
    const ok = validateBudget(input(), { categories });
    expect(ok.ok && ok.value.alertThresholds).toEqual([50, 75, 90, 100]);
    const err = (over: Partial<BudgetInput>) => {
      const r = validateBudget(input(over), { categories });
      return r.ok ? {} : r.errors;
    };
    expect(err({ categoryIds: [] })).toHaveProperty('categoryIds');
    expect(err({ categoryIds: ['salario'] })).toHaveProperty('categoryIds');
    expect(err({ amount: 0 })).toHaveProperty('amount');
    expect(err({ alertThresholds: [60] })).toHaveProperty('alertThresholds');
    expect(err({ period: 'custom' })).toHaveProperty('endDate');
    expect(err({ period: 'custom', endDate: '2026-11-30' })).toHaveProperty('endDate');
  });

  it('calcula el período actual y los anteriores', () => {
    const b = { period: 'monthly' as const, startDate: '2026-01-01' };
    expect(budgetRange(b, '2026-12-14')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(budgetRange(b, '2026-12-14', -1)).toEqual({ start: '2026-11-01', end: '2026-11-30' });
    expect(budgetRange(b, '2026-01-31', -2)).toEqual({ start: '2025-11-01', end: '2025-11-30' });
    const w = { period: 'weekly' as const, startDate: '2026-01-01' };
    expect(budgetRange(w, '2026-12-17', -1)).toEqual({ start: '2026-12-07', end: '2026-12-13' });
    const c = { period: 'custom' as const, startDate: '2026-12-10', endDate: '2026-12-24' };
    expect(budgetRange(c, '2026-12-14', -3)).toEqual({ start: '2026-12-10', end: '2026-12-24' });
  });

  it('las alertas se activan en 50, 75, 90 y 100 % con aritmética entera', () => {
    const t = [50, 75, 90, 100];
    expect(alertLevel(499_999, 1_000_000, t)).toBeNull();
    expect(alertLevel(500_000, 1_000_000, t)).toBe(50);
    expect(alertLevel(750_000, 1_000_000, t)).toBe(75);
    expect(alertLevel(899_999, 1_000_000, t)).toBe(75);
    expect(alertLevel(900_000, 1_000_000, t)).toBe(90);
    expect(alertLevel(1_000_000, 1_000_000, t)).toBe(100);
    expect(alertLevel(2_000_000, 1_000_000, [50])).toBe(50);
  });

  it('cuenta las compras con tarjeta una sola vez e ignora el pago de la tarjeta', () => {
    const budget: Budget = {
      id: 'b',
      name: 'Comida',
      period: 'monthly',
      startDate: '2026-12-01',
      categoryIds: ['comida'],
      amount: pesos(100_000),
      alertThresholds: [50, 75, 90, 100],
    };
    const tx = (
      id: string,
      kind: Transaction['kind'],
      date = '2026-12-10',
      status: Transaction['status'] = 'executed',
    ) => ({ id, kind, date, status, description: id, createdAt: T, updatedAt: T }) as Transaction;
    const transactions = [
      tx('gasto', 'expense'),
      tx('compra', 'card_purchase'),
      tx('pago', 'card_payment'),
      tx('futuro', 'expense', '2026-12-20'),
      tx('otro-mes', 'expense', '2026-11-30'),
    ];
    const postings: Posting[] = [
      { id: '1', transactionId: 'gasto', accountId: 'banco', amount: -pesos(30_000) },
      { id: '2', transactionId: 'gasto', categoryId: 'comida', amount: pesos(30_000) },
      { id: '3', transactionId: 'compra', accountId: 'visa', amount: -pesos(80_000) },
      { id: '4', transactionId: 'compra', categoryId: 'comida', amount: pesos(80_000) },
      { id: '5', transactionId: 'pago', accountId: 'banco', amount: -pesos(80_000) },
      { id: '6', transactionId: 'pago', accountId: 'visa', amount: pesos(80_000) },
      { id: '7', transactionId: 'futuro', categoryId: 'comida', amount: pesos(5_000) },
      { id: '8', transactionId: 'otro-mes', categoryId: 'comida', amount: pesos(7_000) },
    ];
    const usage = budgetUsage(
      budget,
      { transactions, postings },
      budgetRange(budget, '2026-12-14'),
      '2026-12-14',
    );
    expect(usage).toMatchObject({
      spent: pesos(110_000),
      remaining: -pesos(10_000),
      percent: 110,
      level: 100,
    });
  });
});

describe('próximos vencimientos', () => {
  it('lista cortes, pagos de tarjeta con deuda y cuotas de deudas en los próximos 31 días', async () => {
    const { upcomingPayments } = await import('$domain/planning/upcoming');
    const base = {
      openingBalance: 0,
      openingDate: '2026-01-01',
      isLiquid: false,
      order: 0,
      createdAt: T,
      updatedAt: T,
    };
    const accounts = [
      {
        ...base,
        id: 'visa',
        name: 'Visa',
        kind: 'credit_card',
        status: 'active',
        balance: -pesos(300_000),
      },
      { ...base, id: 'master', name: 'Master', kind: 'credit_card', status: 'active', balance: 0 },
      {
        ...base,
        id: 'moto',
        name: 'Moto',
        kind: 'loan',
        status: 'active',
        balance: -pesos(200_000),
      },
      { ...base, id: 'vieja', name: 'Vieja', kind: 'credit_card', status: 'archived', balance: -1 },
    ] as (Account & { balance: number })[];
    const cards = [
      { accountId: 'visa', creditLimit: 1, statementDay: 20, dueDay: 5 },
      { accountId: 'master', creditLimit: 1, statementDay: 28, dueDay: 12 },
      { accountId: 'vieja', creditLimit: 1, statementDay: 1, dueDay: 1 },
    ];
    const debts: DebtDetails[] = [
      {
        accountId: 'moto',
        debtType: 'bank_loan',
        creditor: 'B',
        principal: pesos(1_000_000),
        installment: pesos(500_000),
        frequency: 'monthly',
        nextDueDate: '2026-12-18',
      },
    ];
    const list = upcomingPayments(accounts, cards, debts, '2026-12-14');
    expect(list.map((i) => [i.date, i.label, i.amount])).toEqual([
      ['2026-12-18', 'Cuota Moto', pesos(200_000)],
      ['2026-12-20', 'Corte Visa', null],
      ['2026-12-28', 'Corte Master', null],
      ['2027-01-05', 'Pago Visa', pesos(300_000)],
    ]);
  });
});
