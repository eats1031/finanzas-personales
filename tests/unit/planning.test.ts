import { describe, expect, it } from 'vitest';
import {
  annualCost,
  dueOccurrences,
  frequencyText,
  monthlyEquivalent,
  nextOccurrence,
  occurrencesUntil,
  recurrenceState,
  validateRecurrence,
  type RecurrenceInput,
} from '$domain/recurrences/recurrences';
import {
  goalProgress,
  reservedForGoals,
  validateContribution,
  validateGoal,
} from '$domain/goals/goals';
import { calendarEvents, spendable, type CalendarInput } from '$domain/planning/calendar';
import { subscriptionRows, subscriptionTotals } from '$domain/subscriptions/subscriptions';
import { pesos } from '$domain/money/money';
import type {
  Account,
  Category,
  Goal,
  GoalContribution,
  Recurrence,
  Subscription,
} from '$domain/types';
import type { MovementContext } from '$domain/operations/movements';

const T = '2026-12-01T00:00:00.000Z';
const TODAY = '2026-12-15';

const account = (id: string, over: Partial<Account> = {}): Account => ({
  id,
  name: id,
  kind: 'savings',
  openingBalance: 0,
  openingDate: '2026-01-01',
  isLiquid: true,
  status: 'active',
  order: 0,
  createdAt: T,
  updatedAt: T,
  ...over,
});
const category = (id: string, type: Category['type']): Category =>
  ({
    id,
    name: id,
    type,
    archived: false,
    order: 0,
  }) as Category;

const rec = (over: Partial<Recurrence> = {}): Recurrence => ({
  id: 'r1',
  template: {
    kind: 'expense',
    description: 'Arriendo',
    amount: pesos(1_200_000),
    accountId: 'ahorros',
    categoryId: 'vivienda',
  },
  frequency: 'monthly',
  startDate: '2026-12-05',
  nextDate: '2026-12-05',
  autoConfirm: false,
  ...over,
});

describe('frecuencias de los programados', () => {
  it('mensual conserva el día ancla en meses cortos', () => {
    const r = rec({ startDate: '2027-01-31', nextDate: '2027-01-31' });
    expect(nextOccurrence(r, '2027-01-31')).toBe('2027-02-28');
    expect(nextOccurrence(r, '2027-02-28')).toBe('2027-03-31');
  });

  it('semanal, cada 14 días, anual y cada N días', () => {
    expect(nextOccurrence(rec({ frequency: 'weekly' }), '2026-12-05')).toBe('2026-12-12');
    expect(nextOccurrence(rec({ frequency: 'biweekly' }), '2026-12-05')).toBe('2026-12-19');
    expect(nextOccurrence(rec({ frequency: 'yearly' }), '2026-12-05')).toBe('2027-12-05');
    expect(nextOccurrence(rec({ frequency: 'custom', intervalDays: 10 }), '2026-12-05')).toBe(
      '2026-12-15',
    );
    const leap = rec({ frequency: 'yearly', startDate: '2028-02-29', nextDate: '2028-02-29' });
    expect(nextOccurrence(leap, '2028-02-29')).toBe('2029-02-28');
  });

  it('quincenal: el 15 y el último día del mes', () => {
    const r = rec({ frequency: 'semimonthly', startDate: '2026-12-15', nextDate: '2026-12-15' });
    expect(occurrencesUntil(r, '2027-03-01')).toEqual([
      '2026-12-15',
      '2026-12-30',
      '2027-01-15',
      '2027-01-30',
      '2027-02-15',
      '2027-02-28',
    ]);
    const r2 = rec({ frequency: 'semimonthly', startDate: '2026-12-30', nextDate: '2026-12-30' });
    expect(occurrencesUntil(r2, '2027-01-31')).toEqual(['2026-12-30', '2027-01-15', '2027-01-30']);
  });

  it('respeta la fecha final, la pausa y calcula las vencidas', () => {
    const r = rec({ endDate: '2027-02-10' });
    expect(occurrencesUntil(r, '2027-12-31')).toEqual(['2026-12-05', '2027-01-05', '2027-02-05']);
    expect(occurrencesUntil(rec({ paused: true }), '2027-12-31')).toEqual([]);
    expect(dueOccurrences(rec(), TODAY)).toEqual(['2026-12-05']);
    expect(dueOccurrences(rec({ nextDate: '2027-01-05' }), TODAY)).toEqual([]);
    expect(recurrenceState(rec({ endDate: '2026-12-01' }))).toBe('finished');
    expect(recurrenceState(rec({ paused: true }))).toBe('paused');
    expect(frequencyText(rec({ frequency: 'custom', intervalDays: 3 }))).toBe('Cada 3 días');
  });

  it('costos mensual equivalente y anual', () => {
    expect(monthlyEquivalent(pesos(30_000), 'monthly')).toBe(pesos(30_000));
    expect(monthlyEquivalent(pesos(120_000), 'yearly')).toBe(pesos(10_000));
    expect(annualCost(pesos(10_000), 'weekly')).toBe(pesos(520_000));
    expect(monthlyEquivalent(pesos(10_000), 'weekly')).toBe(4_333_333);
    expect(annualCost(pesos(1_000), 'semimonthly')).toBe(pesos(24_000));
  });
});

describe('validación de programados', () => {
  const ctx: MovementContext = {
    accounts: new Map([
      ['ahorros', account('ahorros')],
      ['nequi', account('nequi', { kind: 'wallet' })],
      ['visa', account('visa', { kind: 'credit_card', isLiquid: false })],
    ]),
    categories: new Map([
      ['vivienda', category('vivienda', 'expense')],
      ['salario', category('salario', 'income')],
    ]),
    today: TODAY,
    adjustmentCategoryId: 'ajustes',
  };
  const input = (over: Partial<RecurrenceInput> = {}): RecurrenceInput => ({
    kind: 'expense',
    description: '',
    amount: pesos(1_200_000),
    accountId: 'ahorros',
    categoryId: 'vivienda',
    frequency: 'monthly',
    startDate: '2027-01-05',
    autoConfirm: false,
    ...over,
  });

  it('acepta un gasto mensual y usa la categoría como descripción', () => {
    const r = validateRecurrence(input(), ctx);
    expect(r.ok && r.value.description).toBe('vivienda');
  });

  it('rechaza datos inválidos con mensajes por campo', () => {
    const r = validateRecurrence(
      input({
        amount: 0,
        categoryId: 'salario',
        frequency: 'custom',
        intervalDays: 0,
        endDate: '2026-12-01',
      }),
      ctx,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.amount).toBeTruthy();
      expect(r.errors.categoryId).toBeTruthy();
      expect(r.errors.intervalDays).toBeTruthy();
      expect(r.errors.endDate).toBe('La fecha final es anterior al inicio.');
    }
    const far = validateRecurrence(input({ startDate: '2028-06-01' }), ctx);
    expect(!far.ok && far.errors.startDate).toBeTruthy();
    const transfer = validateRecurrence(
      input({ kind: 'transfer', toAccountId: 'ahorros', categoryId: undefined }),
      ctx,
    );
    expect(!transfer.ok && transfer.errors.toAccountId).toBeTruthy();
    const adj = validateRecurrence(input({ kind: 'adjustment' as never }), ctx);
    expect(!adj.ok && adj.errors.kind).toBeTruthy();
  });

  it('permite una fecha de inicio pasada', () => {
    expect(validateRecurrence(input({ startDate: '2026-11-01' }), ctx).ok).toBe(true);
  });
});

describe('metas de ahorro', () => {
  const goal = (over: Partial<Goal> = {}): Goal => ({
    id: 'g1',
    name: 'Viaje',
    target: pesos(3_000_000),
    status: 'active',
    ...over,
  });
  const contribution = (amount: number, date = '2026-10-15', goalId = 'g1'): GoalContribution => ({
    id: `c${amount}${date}`,
    goalId,
    date,
    amount,
  });

  it('caso 11: valida una meta', () => {
    const ctx = { accounts: [account('ahorros')], today: TODAY, creating: true };
    expect(validateGoal({ name: 'Viaje', target: pesos(3_000_000) }, ctx).ok).toBe(true);
    const bad = validateGoal({ name: ' ', target: 0, deadline: '2026-01-01' }, ctx);
    expect(!bad.ok && bad.errors.name && bad.errors.target).toBeTruthy();
    const past = validateGoal({ name: 'X', target: 1, deadline: '2026-01-01' }, ctx);
    expect(!past.ok && past.errors.deadline).toBe('La fecha límite ya pasó.');
    const card = validateGoal(
      { name: 'X', target: 1, accountId: 'visa' },
      { ...ctx, accounts: [account('visa', { kind: 'credit_card' })] },
    );
    expect(!card.ok && card.errors.accountId).toBeTruthy();
  });

  it('caso 12: progreso, lo que falta, ahorro mensual necesario y ritmo', () => {
    const g = goal({ deadline: '2027-06-15' });
    const p = goalProgress(
      g,
      [contribution(pesos(500_000)), contribution(pesos(500_000), '2026-11-15')],
      TODAY,
    );
    expect(p.saved).toBe(pesos(1_000_000));
    expect(p.remaining).toBe(pesos(2_000_000));
    expect(p.percent).toBe(33);
    expect(p.monthsLeft).toBe(6);
    expect(p.monthlyNeeded).toBe(33_333_334);
    expect(p.monthlyPace).toBeGreaterThan(0);
    expect(p.estimatedDate! > TODAY).toBe(true);
    expect(p.reached).toBe(false);
  });

  it('no dice 100 % si falta un peso y marca la meta alcanzada al llegar', () => {
    const g = goal({ target: pesos(100) });
    expect(goalProgress(g, [contribution(pesos(99))], TODAY).percent).toBe(99);
    const done = goalProgress(g, [contribution(pesos(150))], TODAY);
    expect(done.reached && done.percent === 100 && done.remaining === 0).toBe(true);
  });

  it('retiros: no más de lo ahorrado; metas cerradas no se mueven', () => {
    const base = {
      goal: goal(),
      accounts: [account('ahorros')],
      contributions: [contribution(pesos(200_000))],
      today: TODAY,
    };
    const input = {
      goalId: 'g1',
      date: TODAY,
      amount: pesos(300_000),
      type: 'withdrawal' as const,
    };
    const r = validateContribution(input, base);
    expect(!r.ok && r.errors.amount).toBe('No puedes retirar más de lo ahorrado en la meta.');
    expect(validateContribution({ ...input, amount: pesos(200_000) }, base).ok).toBe(true);
    const closed = validateContribution(
      { ...input, type: 'deposit' },
      { ...base, goal: goal({ status: 'completed' }) },
    );
    expect(!closed.ok && closed.errors.form).toBeTruthy();
    const future = validateContribution({ ...input, type: 'deposit', date: '2026-12-31' }, base);
    expect(!future.ok && future.errors.date).toBeTruthy();
    const noAccount = validateContribution(
      { ...input, type: 'deposit', otherAccountId: 'ahorros' },
      base,
    );
    expect(!noAccount.ok && noAccount.errors.otherAccountId).toBeTruthy();
  });

  it('lo apartado en metas sin cuenta propia se descuenta del disponible', () => {
    const goals = [
      goal(),
      goal({ id: 'g2', accountId: 'cdt' }),
      goal({ id: 'g3', status: 'cancelled' }),
      goal({ id: 'g4', status: 'paused' }),
    ];
    const cs = [
      contribution(pesos(100), '2026-10-01', 'g1'),
      contribution(pesos(200), '2026-10-01', 'g2'),
      contribution(pesos(300), '2026-10-01', 'g3'),
      contribution(pesos(400), '2026-10-01', 'g4'),
      contribution(-pesos(50), '2026-11-01', 'g1'),
    ];
    expect(reservedForGoals(goals, cs)).toBe(pesos(450));
  });
});

describe('calendario y "puedo gastar"', () => {
  const rows = [
    { ...account('ahorros'), balance: pesos(2_000_000) },
    { ...account('cdt', { isLiquid: false }), balance: pesos(5_000_000) },
    {
      ...account('visa', { kind: 'credit_card', isLiquid: false, name: 'Visa' }),
      balance: -pesos(300_000),
    },
  ];
  const base = (over: Partial<CalendarInput> = {}): CalendarInput => ({
    accounts: rows,
    cardDetails: [
      { accountId: 'visa', creditLimit: pesos(1_000_000), statementDay: 20, dueDay: 5 },
    ],
    debtDetails: [],
    recurrences: [],
    subscriptions: [],
    goals: [],
    ...over,
  });
  const salary = rec({
    id: 'sal',
    template: {
      kind: 'income',
      description: 'Salario',
      amount: pesos(3_000_000),
      accountId: 'ahorros',
      categoryId: 'salario',
    },
    startDate: '2026-12-30',
    nextDate: '2026-12-30',
  });

  it('reúne programados, suscripciones, cortes, pagos y metas', () => {
    const netflix = rec({
      id: 'nf',
      template: {
        kind: 'card_purchase',
        description: 'Netflix',
        amount: pesos(40_000),
        accountId: 'visa',
      },
      startDate: '2026-12-22',
      nextDate: '2026-12-22',
    });
    const sub: Subscription = { id: 's1', name: 'Netflix', recurrenceId: 'nf', status: 'active' };
    const events = calendarEvents(
      base({
        recurrences: [rec(), salary, netflix],
        subscriptions: [sub],
        goals: [{ id: 'g', name: 'Viaje', target: 1, status: 'active', deadline: '2026-12-31' }],
      }),
      '2026-12-01',
      '2026-12-31',
      TODAY,
    );
    const kinds = events.map((e) => `${e.date}:${e.kind}`);
    expect(kinds).toEqual([
      '2026-12-05:scheduled',
      '2026-12-20:card_statement',
      '2026-12-22:subscription',
      '2026-12-30:scheduled',
      '2026-12-31:goal_deadline',
    ]);
    expect(events[0]!.overdue).toBe(true);
    expect(events[2]!.flow).toBe('none'); // compra con tarjeta: no sale dinero ese día
    // El pago de la tarjeta (5 ene) aparece al mirar enero.
    const jan = calendarEvents(base(), '2027-01-01', '2027-01-31', TODAY);
    expect(jan.find((e) => e.kind === 'card_due')?.amount).toBe(pesos(300_000));
  });

  it('caso 13 y la regla del roadmap: lo programado no cambia el disponible, solo lo compromete', () => {
    const s = spendable(pesos(2_000_000), base({ recurrences: [rec(), salary] }), TODAY);
    expect(s.until).toBe('2026-12-30');
    expect(s.nextIncome?.label).toBe('Salario');
    // Arriendo vencido sin confirmar (1.200.000). El pago de la Visa (5 ene) es después del salario.
    expect(s.committed).toBe(pesos(1_200_000));
    expect(s.spendable).toBe(pesos(800_000));
    expect(s.available).toBe(pesos(2_000_000));
  });

  it('sin ingreso programado mira 30 días; no duplica el pago de tarjeta programado', () => {
    const pay = rec({
      id: 'pay',
      template: {
        kind: 'card_payment',
        description: 'Pago Visa',
        amount: pesos(300_000),
        accountId: 'ahorros',
        toAccountId: 'visa',
      },
      startDate: '2027-01-04',
      nextDate: '2027-01-04',
    });
    const without = spendable(pesos(2_000_000), base(), TODAY);
    expect(without.until).toBe('2027-01-14');
    expect(without.committed).toBe(pesos(300_000));
    const withPay = spendable(pesos(2_000_000), base({ recurrences: [pay] }), TODAY);
    expect(withPay.committed).toBe(pesos(300_000));
    expect(withPay.items.map((i) => i.kind)).toEqual(['scheduled']);
  });

  it('una transferencia a una cuenta no disponible compromete dinero; entre disponibles no', () => {
    const toCdt = rec({
      id: 't',
      template: {
        kind: 'transfer',
        description: 'Ahorro',
        amount: pesos(100_000),
        accountId: 'ahorros',
        toAccountId: 'cdt',
      },
      startDate: '2026-12-20',
      nextDate: '2026-12-20',
    });
    const s = spendable(pesos(2_000_000), base({ recurrences: [toCdt], cardDetails: [] }), TODAY);
    expect(s.committed).toBe(pesos(100_000));
  });
});

describe('suscripciones', () => {
  it('totales mensual y anual de las activas', () => {
    const r1 = rec({
      id: 'a',
      template: {
        kind: 'expense',
        description: 'Spotify',
        amount: pesos(17_000),
        accountId: 'ahorros',
      },
    });
    const r2 = rec({
      id: 'b',
      frequency: 'yearly',
      template: {
        kind: 'expense',
        description: 'iCloud',
        amount: pesos(120_000),
        accountId: 'ahorros',
      },
    });
    const r3 = rec({
      id: 'c',
      template: {
        kind: 'expense',
        description: 'Gym',
        amount: pesos(90_000),
        accountId: 'ahorros',
      },
    });
    const subs: Subscription[] = [
      { id: '1', name: 'Spotify', recurrenceId: 'a', status: 'active' },
      { id: '2', name: 'iCloud', recurrenceId: 'b', status: 'active' },
      { id: '3', name: 'Gym', recurrenceId: 'c', status: 'cancelled' },
    ];
    const totals = subscriptionTotals(subscriptionRows(subs, [r1, r2, r3]));
    expect(totals).toEqual({ monthly: pesos(27_000), annual: pesos(324_000), count: 2 });
  });
});
