/**
 * Fase 4 · integración con IndexedDB simulada: programados (caso 13), suscripciones, metas y
 * aportes (casos 11 y 12). Regla del roadmap: lo programado no altera saldos.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { FinanzasDB } from '$data/db';
import { openDatabase } from '$data/database-service';
import { loadSummary } from '$stores/dashboard';
import { archiveAccount, createAccount } from '$data/repositories/accounts';
import { createCard } from '$data/repositories/cards';
import { deleteCategory } from '$data/repositories/categories';
import { deleteMovement, updateMovement, loadMovementInput } from '$data/repositories/movements';
import {
  confirmOccurrence,
  createRecurrence,
  createSubscription,
  deleteRecurrence,
  processAutoRecurrences,
  setRecurrencePaused,
  setSubscriptionCancelled,
  skipOccurrence,
  updateRecurrence,
} from '$data/repositories/recurrences';
import {
  addContribution,
  createGoal,
  deleteContribution,
  deleteGoal,
  setGoalStatus,
  updateGoal,
} from '$data/repositories/goals';
import { checkIntegrity } from '$data/integrity';
import { buildBackup } from '$backup/export';
import { accountBalances } from '$domain/ledger/summary';
import { dueOccurrences, type RecurrenceInput } from '$domain/recurrences/recurrences';
import { ValidationError } from '$domain/validation/errors';
import { pesos } from '$domain/money/money';
import { addDays, todayInBogota } from '$domain/dates/dates';

const opened: FinanzasDB[] = [];
afterEach(async () => {
  while (opened.length) await opened.pop()?.delete();
});

const today = todayInBogota();
const longAgo = addDays(today, -120);

async function setup() {
  const db = new FinanzasDB(`fase4-${crypto.randomUUID()}`);
  opened.push(db);
  await openDatabase(db);
  const banco = await createAccount(
    {
      name: 'Bancolombia',
      kind: 'savings',
      openingBalance: pesos(3_000_000),
      openingDate: longAgo,
      isLiquid: true,
    },
    db,
  );
  const cdt = await createAccount(
    {
      name: 'Ahorro viaje',
      kind: 'savings',
      openingBalance: 0,
      openingDate: longAgo,
      isLiquid: false,
    },
    db,
  );
  const visa = await createCard(
    {
      name: 'Visa',
      creditLimit: pesos(2_000_000),
      currentDebt: 0,
      openingDate: longAgo,
      statementDay: 15,
      dueDay: 5,
    },
    db,
  );
  const categories = await db.categories.toArray();
  const cat = (key: string) => categories.find((c) => c.systemKey === key)!.id;
  return {
    db,
    banco,
    cdt,
    visa,
    vivienda: cat('expense.housing'),
    salario: cat('income.salary'),
    suscripciones: cat('expense.subscriptions'),
  };
}

async function balances(db: FinanzasDB) {
  const [accounts, categories, transactions, postings] = await Promise.all([
    db.accounts.toArray(),
    db.categories.toArray(),
    db.transactions.toArray(),
    db.postings.toArray(),
  ]);
  return accountBalances({ accounts, categories, transactions, postings }, today);
}

function rent(s: Awaited<ReturnType<typeof setup>>, over: Partial<RecurrenceInput> = {}) {
  return {
    kind: 'expense',
    description: 'Arriendo',
    amount: pesos(1_000_000),
    accountId: s.banco,
    categoryId: s.vivienda,
    frequency: 'monthly',
    startDate: addDays(today, 5),
    autoConfirm: false,
    ...over,
  } satisfies RecurrenceInput;
}

async function expectValidation(promise: Promise<unknown>, field: string) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ValidationError);
  expect((error as ValidationError).fields[field]).toBeTruthy();
}

describe('programados (caso 13)', () => {
  it('crear un programado futuro no altera saldos ni crea movimientos', async () => {
    const s = await setup();
    const before = await loadSummary(s.db, today);
    const id = await createRecurrence(rent(s), s.db);
    expect(await s.db.transactions.count()).toBe(0);
    const after = await loadSummary(s.db, today);
    expect(after).toEqual(before);
    expect((await s.db.recurrences.get(id))!.nextDate).toBe(addDays(today, 5));
  });

  it('confirmar crea un movimiento una sola vez y avanza la fecha; omitir no crea nada', async () => {
    const s = await setup();
    const start = addDays(today, -40);
    const id = await createRecurrence(rent(s, { startDate: start }), s.db);
    const rec = (await s.db.recurrences.get(id))!;
    const due = dueOccurrences(rec, today);
    expect(due.length).toBe(2);

    const txId = await confirmOccurrence(id, due[0]!, {}, s.db, today);
    const tx = (await s.db.transactions.get(txId))!;
    expect(tx).toMatchObject({ recurrenceId: id, occurrenceDate: due[0], date: due[0] });
    expect((await balances(s.db)).get(s.banco)).toBe(pesos(2_000_000));

    // Reintento o segunda pestaña: la misma fecha no se registra dos veces.
    await expectValidation(confirmOccurrence(id, due[0]!, {}, s.db, today), 'form');
    expect(await s.db.transactions.count()).toBe(1);

    await skipOccurrence(id, due[1]!, s.db);
    expect(await s.db.transactions.count()).toBe(1);
    const next = (await s.db.recurrences.get(id))!.nextDate;
    expect(next > today).toBe(true);
    expect((await balances(s.db)).get(s.banco)).toBe(pesos(2_000_000));
    expect((await checkIntegrity(s.db)).ok).toBe(true);
  });

  it('confirmar con otro valor (un servicio que llegó más alto)', async () => {
    const s = await setup();
    const id = await createRecurrence(rent(s, { startDate: addDays(today, -1) }), s.db);
    await confirmOccurrence(id, addDays(today, -1), { amount: pesos(1_050_000) }, s.db, today);
    expect((await balances(s.db)).get(s.banco)).toBe(pesos(1_950_000));
  });

  it('confirmar por adelantado registra con fecha de hoy', async () => {
    const s = await setup();
    const id = await createRecurrence(rent(s), s.db);
    const txId = await confirmOccurrence(id, addDays(today, 5), {}, s.db, today);
    expect((await s.db.transactions.get(txId))!.date).toBe(today);
  });

  it('registro automático: crea las vencidas y no duplica al repetirse', async () => {
    const s = await setup();
    await createRecurrence(
      rent(s, {
        frequency: 'weekly',
        startDate: addDays(today, -20),
        amount: pesos(50_000),
        autoConfirm: true,
      }),
      s.db,
    );
    await createRecurrence(rent(s, { startDate: addDays(today, -3) }), s.db); // pide confirmar
    const first = await processAutoRecurrences(s.db, today);
    expect(first).toEqual({ created: 3, failed: [] });
    const second = await processAutoRecurrences(s.db, today);
    expect(second.created).toBe(0);
    expect(await s.db.transactions.count()).toBe(3);
    expect((await balances(s.db)).get(s.banco)).toBe(pesos(2_850_000));
  });

  it('pausar y reanudar salta las fechas que pasaron durante la pausa', async () => {
    const s = await setup();
    const id = await createRecurrence(rent(s, { startDate: addDays(today, -40) }), s.db);
    await setRecurrencePaused(id, true, s.db, today);
    expect(dueOccurrences((await s.db.recurrences.get(id))!, today)).toEqual([]);
    await setRecurrencePaused(id, false, s.db, today);
    const rec = (await s.db.recurrences.get(id))!;
    expect(rec.paused).toBeUndefined();
    expect(rec.nextDate >= today).toBe(true);
  });

  it('editar no cambia lo ya confirmado; eliminar conserva los movimientos', async () => {
    const s = await setup();
    const id = await createRecurrence(rent(s, { startDate: addDays(today, -1) }), s.db);
    const txId = await confirmOccurrence(id, addDays(today, -1), {}, s.db, today);
    await updateRecurrence(
      id,
      rent(s, { startDate: addDays(today, -1), amount: pesos(1_100_000) }),
      s.db,
    );
    const rec = (await s.db.recurrences.get(id))!;
    expect(rec.template.amount).toBe(pesos(1_100_000));
    expect(rec.nextDate > addDays(today, -1)).toBe(true);
    expect((await balances(s.db)).get(s.banco)).toBe(pesos(2_000_000));

    await deleteRecurrence(id, s.db);
    expect(await s.db.recurrences.count()).toBe(0);
    const tx = (await s.db.transactions.get(txId))!;
    expect(tx.recurrenceId).toBeUndefined();
    expect((await balances(s.db)).get(s.banco)).toBe(pesos(2_000_000));
    expect((await checkIntegrity(s.db)).ok).toBe(true);
  });

  it('validaciones y cuentas o categorías en uso', async () => {
    const s = await setup();
    await expectValidation(createRecurrence(rent(s, { amount: 0 }), s.db), 'amount');
    await expectValidation(
      createRecurrence(rent(s, { kind: 'transfer', toAccountId: s.banco }), s.db),
      'toAccountId',
    );
    expect(await s.db.recurrences.count()).toBe(0);

    const empty = await createAccount(
      { name: 'Nequi', kind: 'wallet', openingBalance: 0, openingDate: longAgo, isLiquid: true },
      s.db,
    );
    const id = await createRecurrence(rent(s, { accountId: empty }), s.db);
    await expectValidation(archiveAccount(empty, s.db), 'form');
    await expectValidation(deleteCategory(s.vivienda, s.db), 'form');
    await setRecurrencePaused(id, true, s.db, today);
    await archiveAccount(empty, s.db);
    expect((await s.db.accounts.get(empty))!.status).toBe('archived');
  });
});

describe('suscripciones', () => {
  it('cobrada a la tarjeta: cada cobro es compra con tarjeta; cancelar detiene los cobros', async () => {
    const s = await setup();
    const id = await createSubscription(
      {
        name: 'Netflix',
        amount: pesos(45_000),
        accountId: s.visa,
        categoryId: s.suscripciones,
        frequency: 'monthly',
        startDate: addDays(today, -2),
        autoConfirm: false,
      },
      s.db,
    );
    const sub = (await s.db.subscriptions.get(id))!;
    const rec = (await s.db.recurrences.get(sub.recurrenceId))!;
    expect(rec.template.kind).toBe('card_purchase');

    await confirmOccurrence(rec.id, addDays(today, -2), {}, s.db, today);
    expect((await balances(s.db)).get(s.visa)).toBe(-pesos(45_000));
    const summary = await loadSummary(s.db, today);
    expect(summary.cardDebt).toBe(pesos(45_000));

    await setSubscriptionCancelled(id, true, s.db, today);
    const cancelled = (await s.db.recurrences.get(rec.id))!;
    expect(dueOccurrences(cancelled, addDays(today, 400))).toEqual([]);
    expect((await s.db.subscriptions.get(id))!.status).toBe('cancelled');

    await setSubscriptionCancelled(id, false, s.db, today);
    const again = (await s.db.recurrences.get(rec.id))!;
    expect(again.endDate).toBeUndefined();
    expect(again.nextDate >= today).toBe(true);
  });

  it('nombre obligatorio y nada se guarda si es inválida', async () => {
    const s = await setup();
    await expectValidation(
      createSubscription(
        {
          name: '',
          amount: pesos(10_000),
          accountId: s.banco,
          categoryId: s.suscripciones,
          frequency: 'monthly',
          startDate: today,
          autoConfirm: false,
        },
        s.db,
      ),
      'name',
    );
    expect(await s.db.recurrences.count()).toBe(0);
    expect(await s.db.subscriptions.count()).toBe(0);
  });
});

describe('metas de ahorro (casos 11 y 12)', () => {
  it('meta sin cuenta propia: el aporte aparta dinero sin moverlo', async () => {
    const s = await setup();
    const goalId = await createGoal({ name: 'Moto', target: pesos(1_000_000) }, s.db, today);
    const before = await loadSummary(s.db, today);
    await addContribution(
      { goalId, date: today, amount: pesos(300_000), type: 'deposit' },
      s.db,
      today,
    );
    const after = await loadSummary(s.db, today);
    expect(after.totalBalance).toBe(before.totalBalance);
    expect(after.available).toBe(before.available - pesos(300_000));
    expect(await s.db.transactions.count()).toBe(0);

    await expectValidation(
      addContribution(
        { goalId, date: today, amount: pesos(400_000), type: 'withdrawal' },
        s.db,
        today,
      ),
      'amount',
    );
    await addContribution(
      { goalId, date: today, amount: pesos(100_000), type: 'withdrawal' },
      s.db,
      today,
    );
    expect((await loadSummary(s.db, today)).available).toBe(before.available - pesos(200_000));

    await setGoalStatus(goalId, 'cancelled', s.db);
    expect((await loadSummary(s.db, today)).available).toBe(before.available);
    await expectValidation(
      addContribution({ goalId, date: today, amount: pesos(1), type: 'deposit' }, s.db, today),
      'form',
    );
  });

  it('meta con cuenta propia: el aporte es una transferencia real y se borra con él', async () => {
    const s = await setup();
    const goalId = await createGoal(
      { name: 'Viaje', target: pesos(2_000_000), accountId: s.cdt, deadline: addDays(today, 180) },
      s.db,
      today,
    );
    const cId = await addContribution(
      { goalId, date: today, amount: pesos(500_000), type: 'deposit', otherAccountId: s.banco },
      s.db,
      today,
    );
    let b = await balances(s.db);
    expect(b.get(s.banco)).toBe(pesos(2_500_000));
    expect(b.get(s.cdt)).toBe(pesos(500_000));
    const contribution = (await s.db.goalContributions.get(cId))!;
    expect(contribution.transactionId).toBeTruthy();
    const summary = await loadSummary(s.db, today);
    expect(summary.monthIncome).toBe(0);
    expect(summary.monthExpense).toBe(0);
    expect(summary.totalBalance).toBe(pesos(3_000_000));

    // Editar la transferencia desde Movimientos no se permite (descuadraría la meta).
    const input = (await loadMovementInput(contribution.transactionId!, s.db))!;
    await expectValidation(
      updateMovement(contribution.transactionId!, { ...input, amount: pesos(1) }, s.db),
      'form',
    );
    // Cambiar la cuenta de la meta tampoco.
    await expectValidation(
      updateGoal(goalId, { name: 'Viaje', target: pesos(2_000_000) }, s.db, today),
      'accountId',
    );

    await deleteContribution(cId, s.db);
    b = await balances(s.db);
    expect(b.get(s.banco)).toBe(pesos(3_000_000));
    expect(b.get(s.cdt)).toBe(0);
    expect(await s.db.transactions.count()).toBe(0);

    // Borrar la transferencia desde Movimientos también borra el aporte.
    const c2 = await addContribution(
      { goalId, date: today, amount: pesos(200_000), type: 'deposit', otherAccountId: s.banco },
      s.db,
      today,
    );
    await deleteMovement((await s.db.goalContributions.get(c2))!.transactionId!, s.db);
    expect(await s.db.goalContributions.count()).toBe(0);
    expect((await checkIntegrity(s.db)).ok).toBe(true);
  });

  it('validaciones de meta y borrado', async () => {
    const s = await setup();
    await expectValidation(createGoal({ name: '', target: 0 }, s.db, today), 'name');
    await expectValidation(
      createGoal({ name: 'Moto', target: pesos(1), accountId: s.visa }, s.db, today),
      'accountId',
    );
    const goalId = await createGoal({ name: 'Moto', target: pesos(1_000) }, s.db, today);
    await addContribution(
      { goalId, date: today, amount: pesos(500), type: 'deposit' },
      s.db,
      today,
    );
    await deleteGoal(goalId, s.db);
    expect(await s.db.goals.count()).toBe(0);
    expect(await s.db.goalContributions.count()).toBe(0);
  });

  it('la cuenta de una meta activa no se archiva; el respaldo incluye metas y programados', async () => {
    const s = await setup();
    await createGoal({ name: 'Viaje', target: pesos(1_000), accountId: s.cdt }, s.db, today);
    await expectValidation(archiveAccount(s.cdt, s.db), 'form');
    await createRecurrence(rent(s), s.db);
    const backup = await buildBackup(s.db);
    expect(backup.counts.goals).toBe(1);
    expect(backup.counts.recurrences).toBe(1);
  });
});
