import { describe, expect, it } from 'vitest';
import {
  buildPostings,
  maxDate,
  movementFromLedger,
  validateMovement,
  type MovementContext,
  type MovementInput,
} from '$domain/operations/movements';
import { pesos, sumCents, MAX_ABS_CENTS } from '$domain/money/money';
import type { Account, Category, Transaction } from '$domain/types';

const T = '2026-12-01T00:00:00.000Z';
const acc = (id: string, extra: Partial<Account> = {}): Account => ({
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
  ...extra,
});
const cat = (id: string, type: Category['type'], extra: Partial<Category> = {}): Category => ({
  id,
  name: id === 'comida' ? 'Alimentación' : id,
  type,
  archived: false,
  order: 0,
  ...extra,
});

const ctx: MovementContext = {
  accounts: new Map(
    [
      acc('banco'),
      acc('nequi', { kind: 'wallet' }),
      acc('vieja', { status: 'archived' }),
      acc('visa', { kind: 'credit_card' }),
      acc('nueva', { openingDate: '2026-12-10' }),
    ].map((a) => [a.id, a]),
  ),
  categories: new Map(
    [
      cat('salario', 'income'),
      cat('comida', 'expense'),
      cat('archivada', 'expense', { archived: true }),
      cat('ajustes', 'neutral'),
    ].map((c) => [c.id, c]),
  ),
  today: '2026-12-14',
  adjustmentCategoryId: 'ajustes',
};

const expense = (over: Partial<MovementInput> = {}): MovementInput => ({
  kind: 'expense',
  date: '2026-12-14',
  amount: pesos(50_000),
  description: 'Mercado',
  accountId: 'banco',
  categoryId: 'comida',
  ...over,
});

const errorsOf = (input: MovementInput) => {
  const r = validateMovement(input, ctx);
  return r.ok ? {} : r.errors;
};

describe('validación de movimientos', () => {
  it('acepta un gasto válido y conserva el medio de pago', () => {
    const r = validateMovement(expense({ paymentMethod: 'debit' }), ctx);
    expect(r).toMatchObject({ ok: true, value: { amount: pesos(50_000), paymentMethod: 'debit' } });
  });

  it('usa el nombre de la categoría si no hay descripción', () => {
    const r = validateMovement(expense({ description: '   ' }), ctx);
    expect(r.ok && r.value.description).toBe('Alimentación');
    const t = validateMovement(
      {
        kind: 'transfer',
        date: '2026-12-14',
        amount: 100,
        description: '',
        accountId: 'banco',
        toAccountId: 'nequi',
      },
      ctx,
    );
    expect(t.ok && t.value.description).toBe('Transferencia');
  });

  it.each([
    [{ amount: 0 }, 'amount'],
    [{ amount: -500 }, 'amount'],
    [{ amount: 10.5 }, 'amount'],
    [{ amount: MAX_ABS_CENTS + 1 }, 'amount'],
    [{ amount: Number.NaN }, 'amount'],
    [{ date: '2026-02-30' }, 'date'],
    [{ date: '1999-12-31' }, 'date'],
    [{ date: '2028-01-01' }, 'date'],
    [{ accountId: '' }, 'accountId'],
    [{ accountId: 'no-existe' }, 'accountId'],
    [{ accountId: 'vieja' }, 'accountId'],
    [{ accountId: 'visa' }, 'accountId'],
    [{ categoryId: undefined }, 'categoryId'],
    [{ categoryId: 'salario' }, 'categoryId'],
    [{ categoryId: 'archivada' }, 'categoryId'],
    [{ description: 'x'.repeat(81) }, 'description'],
    [{ notes: 'x'.repeat(501) }, 'notes'],
    [{ accountId: 'nueva', date: '2026-12-09' }, 'date'],
  ] as [Partial<MovementInput>, string][])('rechaza %o en el campo %s', (over, field) => {
    expect(errorsOf(expense(over))).toHaveProperty(field);
  });

  it('una transferencia exige dos cuentas distintas y activas', () => {
    const base: MovementInput = {
      kind: 'transfer',
      date: '2026-12-14',
      amount: 100,
      description: '',
      accountId: 'banco',
      toAccountId: 'banco',
    };
    expect(errorsOf(base)).toHaveProperty('toAccountId');
    expect(errorsOf({ ...base, toAccountId: undefined })).toHaveProperty('toAccountId');
    expect(errorsOf({ ...base, toAccountId: 'vieja' })).toHaveProperty('toAccountId');
    expect(errorsOf({ ...base, toAccountId: 'nequi' })).toEqual({});
  });

  it('un ajuste acepta valores negativos pero no cero', () => {
    const adj: MovementInput = {
      kind: 'adjustment',
      date: '2026-12-14',
      amount: -300,
      description: '',
      accountId: 'banco',
    };
    expect(errorsOf(adj)).toEqual({});
    expect(errorsOf({ ...adj, amount: 0 })).toHaveProperty('amount');
  });

  it('descarta campos que no corresponden al tipo', () => {
    const r = validateMovement(
      {
        kind: 'income',
        date: '2026-12-14',
        amount: 100,
        description: '',
        accountId: 'banco',
        categoryId: 'salario',
        paymentMethod: 'cash',
        toAccountId: 'nequi',
      },
      ctx,
    );
    expect(r.ok && r.value).not.toHaveProperty('paymentMethod');
    expect(r.ok && r.value).not.toHaveProperty('toAccountId');
  });

  it('permite fechas futuras hasta un año después de hoy', () => {
    expect(maxDate('2026-12-14')).toBe('2027-12-14');
    expect(maxDate('2028-02-29')).toBe('2029-02-28');
    expect(errorsOf(expense({ date: '2027-12-14' }))).toEqual({});
  });
});

describe('asientos', () => {
  let n = 0;
  const id = () => `p${++n}`;
  const cases: [string, MovementInput, [string | undefined, string | undefined, number][]][] = [
    [
      'ingreso',
      {
        kind: 'income',
        date: '2026-12-14',
        amount: 300,
        description: '',
        accountId: 'banco',
        categoryId: 'salario',
      },
      [
        ['banco', undefined, 300],
        [undefined, 'salario', -300],
      ],
    ],
    [
      'gasto',
      expense({ amount: 120 }),
      [
        ['banco', undefined, -120],
        [undefined, 'comida', 120],
      ],
    ],
    [
      'transferencia',
      {
        kind: 'transfer',
        date: '2026-12-14',
        amount: 80,
        description: '',
        accountId: 'banco',
        toAccountId: 'nequi',
      },
      [
        ['banco', undefined, -80],
        ['nequi', undefined, 80],
      ],
    ],
    [
      'ajuste negativo',
      { kind: 'adjustment', date: '2026-12-14', amount: -15, description: '', accountId: 'nequi' },
      [
        ['nequi', undefined, -15],
        [undefined, 'ajustes', 15],
      ],
    ],
  ];

  it.each(cases)('%s: suman cero y tienen el signo correcto', (_name, input, expected) => {
    const postings = buildPostings(input, 'tx1', 'ajustes', id);
    expect(sumCents(postings.map((p) => p.amount))).toBe(0);
    expect(postings.map((p) => [p.accountId, p.categoryId, p.amount])).toEqual(expected);
    expect(postings.every((p) => p.transactionId === 'tx1' && !(p.accountId && p.categoryId))).toBe(
      true,
    );
  });

  it.each(cases)('%s: se reconstruye el formulario desde lo guardado', (_name, input) => {
    const tx: Transaction = {
      id: 'tx1',
      date: input.date,
      kind: input.kind,
      status: 'executed',
      description: 'd',
      ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
      createdAt: T,
      updatedAt: T,
    };
    const back = movementFromLedger(tx, buildPostings(input, 'tx1', 'ajustes', id));
    expect(back).toMatchObject({
      kind: input.kind,
      amount: input.amount,
      accountId: input.accountId,
      ...(input.toAccountId ? { toAccountId: input.toAccountId } : {}),
      ...(input.categoryId ? { categoryId: input.categoryId } : {}),
    });
  });
});

describe('movimientos de tarjetas y deudas (Fase 3)', () => {
  const ctx3: MovementContext = {
    ...ctx,
    accounts: new Map(
      [
        acc('banco'),
        acc('visa', { kind: 'credit_card' }),
        acc('moto', { kind: 'loan' }),
        acc('visa-vieja', { kind: 'credit_card', status: 'archived' }),
      ].map((a) => [a.id, a]),
    ),
  };
  const base = { date: '2026-12-14', description: '' };
  const v = (input: MovementInput) => validateMovement(input, ctx3);
  const errs = (input: MovementInput) => {
    const r = v(input);
    return r.ok ? {} : r.errors;
  };

  it('compra con tarjeta: exige tarjeta, categoría de gasto y entre 1 y 48 cuotas', () => {
    const ok = v({
      ...base,
      kind: 'card_purchase',
      amount: 300,
      accountId: 'visa',
      categoryId: 'comida',
      installments: 6,
    });
    expect(ok).toMatchObject({ ok: true, value: { installments: 6, description: 'Alimentación' } });
    expect(
      v({ ...base, kind: 'card_purchase', amount: 300, accountId: 'visa', categoryId: 'comida' })
        .ok && true,
    ).toBe(true);
    expect(
      errs({
        ...base,
        kind: 'card_purchase',
        amount: 300,
        accountId: 'banco',
        categoryId: 'comida',
      }),
    ).toHaveProperty('accountId');
    expect(
      errs({
        ...base,
        kind: 'card_purchase',
        amount: 300,
        accountId: 'visa-vieja',
        categoryId: 'comida',
      }),
    ).toHaveProperty('accountId');
    expect(
      errs({
        ...base,
        kind: 'card_purchase',
        amount: 300,
        accountId: 'visa',
        categoryId: 'salario',
      }),
    ).toHaveProperty('categoryId');
    expect(
      errs({
        ...base,
        kind: 'card_purchase',
        amount: 300,
        accountId: 'visa',
        categoryId: 'comida',
        installments: 0,
      }),
    ).toHaveProperty('installments');
    expect(
      errs({
        ...base,
        kind: 'card_purchase',
        amount: 300,
        accountId: 'visa',
        categoryId: 'comida',
        installments: 49,
      }),
    ).toHaveProperty('installments');
    expect(
      errs({
        ...base,
        kind: 'card_purchase',
        amount: 300,
        accountId: 'visa',
        categoryId: 'comida',
        installments: 2.5,
      }),
    ).toHaveProperty('installments');
  });

  it('pago de tarjeta: de una cuenta de dinero a una tarjeta', () => {
    expect(
      errs({ ...base, kind: 'card_payment', amount: 300, accountId: 'banco', toAccountId: 'visa' }),
    ).toEqual({});
    expect(
      errs({ ...base, kind: 'card_payment', amount: 300, accountId: 'banco', toAccountId: 'moto' }),
    ).toHaveProperty('toAccountId');
    expect(
      errs({ ...base, kind: 'card_payment', amount: 300, accountId: 'visa', toAccountId: 'visa' }),
    ).toHaveProperty('accountId');
  });

  it('abono a deuda: capital positivo; los intereses exigen categoría de gasto', () => {
    expect(
      errs({ ...base, kind: 'debt_payment', amount: 500, accountId: 'banco', toAccountId: 'moto' }),
    ).toEqual({});
    expect(
      errs({
        ...base,
        kind: 'debt_payment',
        amount: 500,
        interest: 120,
        accountId: 'banco',
        toAccountId: 'moto',
      }),
    ).toHaveProperty('categoryId');
    expect(
      errs({
        ...base,
        kind: 'debt_payment',
        amount: 500,
        interest: -1,
        accountId: 'banco',
        toAccountId: 'moto',
        categoryId: 'comida',
      }),
    ).toHaveProperty('interest');
    expect(
      errs({
        ...base,
        kind: 'debt_payment',
        amount: 0,
        interest: 100,
        accountId: 'banco',
        toAccountId: 'moto',
        categoryId: 'comida',
      }),
    ).toHaveProperty('amount');
    const r = v({
      ...base,
      kind: 'debt_payment',
      amount: 500,
      interest: 0,
      accountId: 'banco',
      toAccountId: 'moto',
      categoryId: 'comida',
      extraPayment: true,
    });
    expect(r.ok && r.value).toEqual({
      ...base,
      kind: 'debt_payment',
      amount: 500,
      accountId: 'banco',
      toAccountId: 'moto',
      extraPayment: true,
      description: 'Abono a deuda',
    });
  });

  it('el ajuste de saldo acepta tarjetas y deudas', () => {
    expect(errs({ ...base, kind: 'adjustment', amount: -500, accountId: 'visa' })).toEqual({});
  });

  let n = 0;
  const id = () => `q${++n}`;
  const cases: [string, MovementInput, [string | undefined, string | undefined, number][]][] = [
    [
      'compra con tarjeta',
      {
        ...base,
        kind: 'card_purchase',
        amount: 300,
        accountId: 'visa',
        categoryId: 'comida',
        installments: 1,
      },
      [
        ['visa', undefined, -300],
        [undefined, 'comida', 300],
      ],
    ],
    [
      'intereses',
      { ...base, kind: 'interest', amount: 40, accountId: 'visa', categoryId: 'comida' },
      [
        ['visa', undefined, -40],
        [undefined, 'comida', 40],
      ],
    ],
    [
      'avance',
      { ...base, kind: 'card_advance', amount: 200, accountId: 'visa', toAccountId: 'banco' },
      [
        ['visa', undefined, -200],
        ['banco', undefined, 200],
      ],
    ],
    [
      'pago de tarjeta',
      { ...base, kind: 'card_payment', amount: 250, accountId: 'banco', toAccountId: 'visa' },
      [
        ['banco', undefined, -250],
        ['visa', undefined, 250],
      ],
    ],
    [
      'abono con intereses',
      {
        ...base,
        kind: 'debt_payment',
        amount: 500,
        interest: 120,
        accountId: 'banco',
        toAccountId: 'moto',
        categoryId: 'comida',
      },
      [
        ['banco', undefined, -620],
        ['moto', undefined, 500],
        [undefined, 'comida', 120],
      ],
    ],
    [
      'desembolso',
      { ...base, kind: 'loan_disbursement', amount: 9000, accountId: 'moto', toAccountId: 'banco' },
      [
        ['moto', undefined, -9000],
        ['banco', undefined, 9000],
      ],
    ],
  ];

  it.each(cases)('%s: asientos que suman cero', (_n, input, expected) => {
    const postings = buildPostings(input, 'tx', 'ajustes', id);
    expect(sumCents(postings.map((p) => p.amount))).toBe(0);
    expect(postings.map((p) => [p.accountId, p.categoryId, p.amount])).toEqual(expected);
  });

  it.each(cases)('%s: se reconstruye desde lo guardado', (_n, input) => {
    const tx: Transaction = {
      id: 'tx',
      date: input.date,
      kind: input.kind,
      status: 'executed',
      description: 'd',
      createdAt: T,
      updatedAt: T,
    };
    const plan =
      input.kind === 'card_purchase'
        ? { id: 'p', transactionId: 'tx', installments: 1, schedule: [] }
        : undefined;
    const back = movementFromLedger(tx, buildPostings(input, 'tx', 'ajustes', id), plan);
    expect(back).toMatchObject({
      kind: input.kind,
      amount: input.amount,
      accountId: input.accountId,
      ...(input.toAccountId ? { toAccountId: input.toAccountId } : {}),
      ...(input.interest ? { interest: input.interest, categoryId: input.categoryId } : {}),
    });
  });
});
