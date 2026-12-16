/**
 * Fase 3 sobre IndexedDB (simulada): casos obligatorios 6–10 y 20 de la especificación.
 * Regla central: una compra con tarjeta es gasto una sola vez; pagar la tarjeta no es otro gasto.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { FinanzasDB } from '$data/db';
import { openDatabase } from '$data/database-service';
import { loadSummary } from '$stores/dashboard';
import { createAccount, archiveAccount } from '$data/repositories/accounts';
import { createCard, updateCard } from '$data/repositories/cards';
import { createDebt } from '$data/repositories/debts';
import { createBudget, deleteBudget } from '$data/repositories/budgets';
import { deleteCategory } from '$data/repositories/categories';
import {
  adjustBalanceTo,
  createMovement,
  deleteMovement,
  loadMovementInput,
  updateMovement,
} from '$data/repositories/movements';
import { checkIntegrity } from '$data/integrity';
import { buildBackup } from '$backup/export';
import { accountBalances } from '$domain/ledger/summary';
import { budgetRange, budgetUsage } from '$domain/budgets/budgets';
import { cardStatus } from '$domain/cards/cards';
import { debtStatus } from '$domain/debts/debts';
import { buildMovementItems, totalsOf } from '$domain/movements/view';
import { ValidationError } from '$domain/validation/errors';
import { pesos, sumCents } from '$domain/money/money';
import { todayInBogota } from '$domain/dates/dates';

const opened: FinanzasDB[] = [];
afterEach(async () => {
  while (opened.length) await opened.pop()?.delete();
});

const today = todayInBogota();
const monthStart = `${today.slice(0, 8)}01`;

async function setup() {
  const db = new FinanzasDB(`fase3-${crypto.randomUUID()}`);
  opened.push(db);
  await openDatabase(db);
  const banco = await createAccount(
    {
      name: 'Bancolombia',
      kind: 'savings',
      openingBalance: pesos(3_000_000),
      openingDate: monthStart,
      isLiquid: true,
    },
    db,
  );
  const visa = await createCard(
    {
      name: 'Visa',
      institution: 'Bancolombia',
      creditLimit: pesos(5_000_000),
      currentDebt: 0,
      openingDate: monthStart,
      statementDay: 15,
      dueDay: 5,
      last4: '4417',
    },
    db,
  );
  const cats = await db.categories.toArray();
  const cat = (key: string) => cats.find((c) => c.systemKey === key)!.id;
  return {
    db,
    banco,
    visa,
    comida: cat('expense.food'),
    intereses: cat('expense.interest'),
    manejo: cat('expense.card_fee'),
  };
}

async function balances(db: FinanzasDB) {
  return accountBalances(
    {
      accounts: await db.accounts.toArray(),
      categories: [],
      transactions: await db.transactions.toArray(),
      postings: await db.postings.toArray(),
    },
    today,
  );
}

const reject = async (p: Promise<unknown>, field: string) => {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(ValidationError);
  expect((e as ValidationError).fields).toHaveProperty(field);
};

describe('tarjetas de crédito', () => {
  it('6–7: la compra es gasto y deuda; el pago baja la deuda sin un segundo gasto', async () => {
    const { db, banco, visa, comida } = await setup();
    // 6. Compra con tarjeta
    await createMovement(
      {
        kind: 'card_purchase',
        date: today,
        amount: pesos(400_000),
        description: 'Mercado',
        accountId: visa,
        categoryId: comida,
        installments: 1,
      },
      db,
    );
    let s = await loadSummary(db);
    expect(s.monthExpense).toBe(pesos(400_000));
    expect(s.cardDebt).toBe(pesos(400_000));
    expect(s.totalBalance).toBe(pesos(3_000_000)); // el dinero de las cuentas no cambia al comprar

    // 7. Pago de la tarjeta
    await createMovement(
      {
        kind: 'card_payment',
        date: today,
        amount: pesos(400_000),
        description: '',
        accountId: banco,
        toAccountId: visa,
      },
      db,
    );
    s = await loadSummary(db);
    expect(s.monthExpense).toBe(pesos(400_000)); // sigue siendo un solo gasto
    expect(s.cardDebt).toBe(0);
    expect(s.totalBalance).toBe(pesos(2_600_000));

    // 20. Sin duplicaciones, también en el historial
    const items = buildMovementItems(
      {
        transactions: await db.transactions.toArray(),
        postings: await db.postings.toArray(),
        accounts: await db.accounts.toArray(),
        categories: await db.categories.toArray(),
      },
      today,
    );
    expect(totalsOf(items)).toMatchObject({ expense: pesos(400_000), income: 0 });
    expect((await checkIntegrity(db)).ok).toBe(true);
  });

  it('compra diferida: crea el plan de cuotas, lo actualiza al editar y lo borra al eliminar', async () => {
    const { db, visa, comida } = await setup();
    const id = await createMovement(
      {
        kind: 'card_purchase',
        date: today,
        amount: pesos(1_200_000),
        description: 'Celular',
        accountId: visa,
        categoryId: comida,
        installments: 12,
      },
      db,
    );
    const plan = await db.installmentPlans.where('transactionId').equals(id).first();
    expect(plan?.installments).toBe(12);
    expect(sumCents(plan!.schedule.map((s) => s.amount))).toBe(pesos(1_200_000));
    expect((await db.transactions.get(id))?.installmentPlanId).toBe(plan?.id);
    // La deuda completa nace con la compra (las cuotas solo reparten el pago).
    expect((await loadSummary(db)).cardDebt).toBe(pesos(1_200_000));

    const input = await loadMovementInput(id, db);
    expect(input?.installments).toBe(12);
    await updateMovement(id, { ...input!, installments: 6 }, db);
    expect(
      (await db.installmentPlans.where('transactionId').equals(id).toArray()).map(
        (p) => p.installments,
      ),
    ).toEqual([6]);
    await updateMovement(id, { ...input!, installments: 1 }, db);
    expect(await db.installmentPlans.count()).toBe(0);
    expect((await db.transactions.get(id))?.installmentPlanId).toBeUndefined();

    await updateMovement(id, { ...input!, installments: 3 }, db);
    await deleteMovement(id, db);
    expect(await db.installmentPlans.count()).toBe(0);
    expect((await loadSummary(db)).cardDebt).toBe(0);
  });

  it('intereses y cuota de manejo son gastos que suben la deuda; el avance no es ingreso', async () => {
    const { db, banco, visa, intereses, manejo } = await setup();
    await createMovement(
      {
        kind: 'interest',
        date: today,
        amount: pesos(35_000),
        description: '',
        accountId: visa,
        categoryId: intereses,
      },
      db,
    );
    await createMovement(
      {
        kind: 'fee',
        date: today,
        amount: pesos(28_900),
        description: '',
        accountId: visa,
        categoryId: manejo,
      },
      db,
    );
    await createMovement(
      {
        kind: 'card_advance',
        date: today,
        amount: pesos(200_000),
        description: '',
        accountId: visa,
        toAccountId: banco,
      },
      db,
    );
    const s = await loadSummary(db);
    expect(s.cardDebt).toBe(pesos(263_900));
    expect(s.monthExpense).toBe(pesos(63_900));
    expect(s.monthIncome).toBe(0);
    expect(s.totalBalance).toBe(pesos(3_200_000));
    const visaAccount = await db.accounts.get(visa);
    const details = await db.cardDetails.get(visa);
    const status = cardStatus(details!, (await balances(db)).get(visa)!, today);
    expect(status).toMatchObject({
      debt: pesos(263_900),
      available: pesos(4_736_100),
      utilization: 5,
    });
    expect(visaAccount?.isLiquid).toBe(false);
  });

  it('se crea con deuda inicial y se archiva solo con la deuda en cero', async () => {
    const { db, banco } = await setup();
    const master = await createCard(
      {
        name: 'Mastercard',
        creditLimit: pesos(2_000_000),
        currentDebt: pesos(150_000),
        openingDate: monthStart,
        statementDay: 28,
        dueDay: 12,
      },
      db,
    );
    expect((await loadSummary(db)).cardDebt).toBe(pesos(150_000));
    await reject(archiveAccount(master, db), 'form');
    await createMovement(
      {
        kind: 'card_payment',
        date: today,
        amount: pesos(150_000),
        description: '',
        accountId: banco,
        toAccountId: master,
      },
      db,
    );
    await archiveAccount(master, db);
    expect((await loadSummary(db)).cardCount).toBe(1);
  });

  it('nunca guarda el número completo de la tarjeta', async () => {
    const { db } = await setup();
    await reject(
      createCard(
        {
          name: 'Otra',
          creditLimit: 100,
          currentDebt: 0,
          openingDate: monthStart,
          statementDay: 1,
          dueDay: 10,
          last4: '4111111111111111',
        },
        db,
      ),
      'last4',
    );
    const visa = (await db.accounts.toArray()).find((a) => a.kind === 'credit_card')!;
    await reject(
      updateCard(
        visa.id,
        {
          name: 'Visa',
          creditLimit: 100,
          currentDebt: 0,
          openingDate: monthStart,
          statementDay: 1,
          dueDay: 10,
          last4: '123',
        },
        db,
      ),
      'last4',
    );
    const stored = await db.cardDetails.toArray();
    expect(stored.map((c) => c.last4)).toEqual(['4417']);
    // Ningún número con la longitud de una tarjeta (13 a 19 cifras) en lo guardado.
    expect(JSON.stringify(stored)).not.toMatch(/\d{13,}/);
  });

  it('el ajuste de una tarjeta corrige la deuda sin contar como gasto', async () => {
    const { db, visa, comida } = await setup();
    await createMovement(
      {
        kind: 'card_purchase',
        date: today,
        amount: pesos(100_000),
        description: '',
        accountId: visa,
        categoryId: comida,
        installments: 1,
      },
      db,
    );
    // El extracto dice que la deuda real es 103.500 → saldo real −103.500.
    await adjustBalanceTo(visa, -pesos(103_500), {}, db);
    const s = await loadSummary(db);
    expect(s.cardDebt).toBe(pesos(103_500));
    expect(s.monthExpense).toBe(pesos(100_000));
  });
});

describe('deudas y préstamos', () => {
  it('8: el abono baja la deuda en el capital y solo los intereses son gasto', async () => {
    const { db, banco, intereses } = await setup();
    const moto = await createDebt(
      {
        name: 'Crédito moto',
        debtType: 'bank_loan',
        creditor: 'Banco de Bogotá',
        principal: pesos(12_000_000),
        pending: pesos(9_000_000),
        openingDate: monthStart,
        installment: pesos(500_000),
        frequency: 'monthly',
        nextDueDate: today,
      },
      db,
    );
    let s = await loadSummary(db);
    expect(s.loanDebt).toBe(pesos(9_000_000));
    expect(s.totalBalance).toBe(pesos(3_000_000));

    await createMovement(
      {
        kind: 'debt_payment',
        date: today,
        amount: pesos(400_000),
        interest: pesos(100_000),
        categoryId: intereses,
        description: '',
        accountId: banco,
        toAccountId: moto,
      },
      db,
    );
    s = await loadSummary(db);
    expect(s.loanDebt).toBe(pesos(8_600_000));
    expect(s.monthExpense).toBe(pesos(100_000));
    expect(s.totalBalance).toBe(pesos(2_500_000));

    // Abono extraordinario
    await createMovement(
      {
        kind: 'debt_payment',
        date: today,
        amount: pesos(600_000),
        extraPayment: true,
        description: '',
        accountId: banco,
        toAccountId: moto,
      },
      db,
    );
    s = await loadSummary(db);
    expect(s.loanDebt).toBe(pesos(8_000_000));
    expect(s.monthExpense).toBe(pesos(100_000));
    const details = await db.debtDetails.get(moto);
    const status = debtStatus(details!, (await balances(db)).get(moto)!, today);
    expect(status.progress).toBe(33);
    expect(
      (await db.transactions.where('kind').equals('debt_payment').toArray()).filter(
        (t) => t.extraPayment,
      ),
    ).toHaveLength(1);
  });

  it('el desembolso a una cuenta crea la deuda y suma a la cuenta sin ser ingreso', async () => {
    const { db, banco } = await setup();
    await createDebt(
      {
        name: 'Libre inversión',
        debtType: 'bank_loan',
        creditor: 'Davivienda',
        principal: pesos(5_000_000),
        pending: pesos(5_000_000),
        openingDate: today,
        frequency: 'monthly',
        disbursementAccountId: banco,
      },
      db,
    );
    const s = await loadSummary(db);
    expect(s.loanDebt).toBe(pesos(5_000_000));
    expect(s.totalBalance).toBe(pesos(8_000_000));
    expect(s.monthIncome).toBe(0);
    expect((await checkIntegrity(db)).ok).toBe(true);
  });

  it('un desembolso inválido no deja nada a medias', async () => {
    const { db } = await setup();
    await reject(
      createDebt(
        {
          name: 'X',
          debtType: 'personal_loan',
          creditor: 'Ana',
          principal: pesos(100),
          pending: pesos(100),
          openingDate: today,
          frequency: 'monthly',
          disbursementAccountId: 'no-existe',
        },
        db,
      ),
      'disbursementAccountId',
    );
    expect(await db.accounts.where('kind').equals('loan').count()).toBe(0);
    expect(await db.debtDetails.count()).toBe(0);
  });
});

describe('presupuestos', () => {
  it('9–10: crear y superar un presupuesto con compras con tarjeta, sin contar el pago', async () => {
    const { db, banco, visa, comida } = await setup();
    const id = await createBudget(
      {
        name: 'Comida',
        period: 'monthly',
        amount: pesos(500_000),
        categoryIds: [comida],
        alertThresholds: [50, 75, 90, 100],
        startDate: monthStart,
      },
      db,
    );
    const usage = async () => {
      const budget = (await db.budgets.get(id))!;
      return budgetUsage(
        budget,
        { transactions: await db.transactions.toArray(), postings: await db.postings.toArray() },
        budgetRange(budget, today),
        today,
      );
    };
    await createMovement(
      {
        kind: 'expense',
        date: today,
        amount: pesos(300_000),
        description: '',
        accountId: banco,
        categoryId: comida,
      },
      db,
    );
    expect(await usage()).toMatchObject({ spent: pesos(300_000), percent: 60, level: 50 });
    await createMovement(
      {
        kind: 'card_purchase',
        date: today,
        amount: pesos(250_000),
        description: '',
        accountId: visa,
        categoryId: comida,
        installments: 3,
      },
      db,
    );
    expect(await usage()).toMatchObject({
      spent: pesos(550_000),
      percent: 110,
      level: 100,
      remaining: -pesos(50_000),
    });
    await createMovement(
      {
        kind: 'card_payment',
        date: today,
        amount: pesos(250_000),
        description: '',
        accountId: banco,
        toAccountId: visa,
      },
      db,
    );
    expect((await usage()).spent).toBe(pesos(550_000));
  });

  it('una categoría usada por un presupuesto no se puede eliminar', async () => {
    const { db } = await setup();
    const { createCategory } = await import('$data/repositories/categories');
    const gym = await createCategory({ name: 'Gimnasio', type: 'expense' }, db);
    const b = await createBudget(
      {
        name: 'Deporte',
        period: 'weekly',
        amount: pesos(50_000),
        categoryIds: [gym],
        alertThresholds: [90],
        startDate: monthStart,
      },
      db,
    );
    await reject(deleteCategory(gym, db), 'form');
    await deleteBudget(b, db);
    await deleteCategory(gym, db);
  });
});

describe('copia de seguridad (Fase 3)', () => {
  it('incluye tarjetas, deudas, planes de cuotas y presupuestos', async () => {
    const { db, visa, comida } = await setup();
    await createMovement(
      {
        kind: 'card_purchase',
        date: today,
        amount: pesos(90_000),
        description: '',
        accountId: visa,
        categoryId: comida,
        installments: 3,
      },
      db,
    );
    await createDebt(
      {
        name: 'Préstamo',
        debtType: 'personal_loan',
        creditor: 'Ana',
        principal: pesos(1_000_000),
        pending: pesos(800_000),
        openingDate: monthStart,
        frequency: 'monthly',
      },
      db,
    );
    await createBudget(
      {
        name: 'Comida',
        period: 'monthly',
        amount: pesos(100_000),
        categoryIds: [comida],
        alertThresholds: [100],
        startDate: monthStart,
      },
      db,
    );
    const backup = await buildBackup(db);
    expect(backup.counts).toMatchObject({
      cardDetails: 1,
      debtDetails: 1,
      installmentPlans: 1,
      budgets: 1,
      accounts: 3,
    });
  });
});

describe('firstValue (formularios que esperan los datos vivos)', () => {
  it('entrega el primer valor de la consulta viva y deja de escuchar', async () => {
    const { ledgerQuery, firstValue } = await import('$stores/ledger');
    const { db } = await setup();
    const data = await firstValue(ledgerQuery(db));
    expect(data.categories.some((c) => c.systemKey === 'expense.interest')).toBe(true);
  });
});
