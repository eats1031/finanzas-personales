/**
 * Núcleo financiero sobre IndexedDB (simulada): los casos obligatorios 1–5, 14–15 y 20 de la
 * especificación, más validaciones, reglas de archivo y la exportación básica.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { FinanzasDB, STORE_NAMES } from '$data/db';
import { openDatabase } from '$data/database-service';
import { loadSummary } from '$stores/dashboard';
import {
  archiveAccount,
  createAccount,
  deleteAccount,
  unarchiveAccount,
  updateAccount,
} from '$data/repositories/accounts';
import {
  adjustBalanceTo,
  createMovement,
  deleteMovement,
  lastUsedFor,
  loadMovementInput,
  updateMovement,
} from '$data/repositories/movements';
import {
  createCategory,
  deleteCategory,
  setCategoryArchived,
  updateCategory,
} from '$data/repositories/categories';
import { checkIntegrity } from '$data/integrity';
import { buildBackup, checksumOf } from '$backup/export';
import { ValidationError } from '$domain/validation/errors';
import { pesos, MAX_ABS_CENTS } from '$domain/money/money';
import { todayInBogota, addDays } from '$domain/dates/dates';
import { accountBalances } from '$domain/ledger/summary';
import type { MovementInput } from '$domain/operations/movements';

const opened: FinanzasDB[] = [];
async function freshDb() {
  const db = new FinanzasDB(`nucleo-${crypto.randomUUID()}`);
  opened.push(db);
  await openDatabase(db);
  return db;
}
afterEach(async () => {
  while (opened.length) await opened.pop()?.delete();
});

const today = todayInBogota();
const monthStart = `${today.slice(0, 8)}01`;

async function setup() {
  const db = await freshDb();
  const banco = await createAccount(
    {
      name: 'Bancolombia',
      kind: 'savings',
      openingBalance: pesos(1_000_000),
      openingDate: monthStart,
      isLiquid: true,
    },
    db,
  );
  const efectivo = await createAccount(
    {
      name: 'Efectivo',
      kind: 'cash',
      openingBalance: pesos(50_000),
      openingDate: monthStart,
      isLiquid: true,
    },
    db,
  );
  const cats = await db.categories.toArray();
  const id = (key: string) => cats.find((c) => c.systemKey === key)!.id;
  return { db, banco, efectivo, salario: id('income.salary'), comida: id('expense.food') };
}

const expectValidation = async (p: Promise<unknown>, field: string) => {
  const error = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ValidationError);
  expect((error as ValidationError).fields).toHaveProperty(field);
};

describe('núcleo financiero', () => {
  it('1–5: ingreso, gasto, editar, eliminar y transferir mantienen saldos exactos', async () => {
    const { db, banco, efectivo, salario, comida } = await setup();
    expect((await loadSummary(db)).totalBalance).toBe(pesos(1_050_000));

    // 1. Ingreso
    const ingreso = await createMovement(
      {
        kind: 'income',
        date: today,
        amount: pesos(3_000_000),
        description: '',
        accountId: banco,
        categoryId: salario,
      },
      db,
    );
    let s = await loadSummary(db);
    expect(s.totalBalance).toBe(pesos(4_050_000));
    expect(s.monthIncome).toBe(pesos(3_000_000));

    // 2. Gasto
    const gasto = await createMovement(
      {
        kind: 'expense',
        date: today,
        amount: pesos(50_000),
        description: 'Mercado',
        accountId: efectivo,
        categoryId: comida,
        paymentMethod: 'cash',
      },
      db,
    );
    s = await loadSummary(db);
    expect(s.totalBalance).toBe(pesos(4_000_000));
    expect(s.monthExpense).toBe(pesos(50_000));

    // 3. Editar el gasto: cambia valor y cuenta
    const edited = {
      ...(await loadMovementInput(gasto, db))!,
      amount: pesos(80_000),
      accountId: banco,
    };
    await updateMovement(gasto, edited, db);
    s = await loadSummary(db);
    expect(s.monthExpense).toBe(pesos(80_000));
    expect(s.totalBalance).toBe(pesos(3_970_000));
    const balances = accountBalances(
      {
        accounts: await db.accounts.toArray(),
        categories: [],
        transactions: await db.transactions.toArray(),
        postings: await db.postings.toArray(),
      },
      today,
    );
    expect(balances.get(efectivo)).toBe(pesos(50_000));
    expect(balances.get(banco)).toBe(pesos(3_920_000));
    expect(await db.postings.where('transactionId').equals(gasto).count()).toBe(2);

    // 4. Eliminar el ingreso
    await deleteMovement(ingreso, db);
    s = await loadSummary(db);
    expect(s.monthIncome).toBe(0);
    expect(s.totalBalance).toBe(pesos(970_000));
    expect(await db.postings.where('transactionId').equals(ingreso).count()).toBe(0);

    // 5. Transferencia: no cambia el total ni los ingresos/gastos
    await createMovement(
      {
        kind: 'transfer',
        date: today,
        amount: pesos(100_000),
        description: '',
        accountId: banco,
        toAccountId: efectivo,
      },
      db,
    );
    s = await loadSummary(db);
    expect(s.totalBalance).toBe(pesos(970_000));
    expect(s.monthIncome).toBe(0);
    expect(s.monthExpense).toBe(pesos(80_000));

    // 20. Sin duplicaciones y con auditoría de cada cambio
    expect(await db.transactions.count()).toBe(2);
    expect(await db.postings.count()).toBe(4);
    expect((await checkIntegrity(db)).ok).toBe(true);
    const audit = await db.auditLog.where('entity').equals('transaction').toArray();
    expect(audit.map((a) => a.action).sort()).toEqual([
      'create',
      'create',
      'create',
      'delete',
      'update',
    ]);
  });

  it('14–15: los datos persisten al cerrar y volver a abrir la base', async () => {
    const { db, banco, salario } = await setup();
    await createMovement(
      {
        kind: 'income',
        date: today,
        amount: pesos(10),
        description: 'x',
        accountId: banco,
        categoryId: salario,
      },
      db,
    );
    db.close();
    const again = new FinanzasDB(db.name);
    opened.push(again);
    await openDatabase(again);
    expect((await loadSummary(again)).totalBalance).toBe(pesos(1_050_010));
  });

  it('un movimiento con fecha futura no afecta el saldo hasta su fecha', async () => {
    const { db, banco, salario } = await setup();
    await createMovement(
      {
        kind: 'income',
        date: addDays(today, 3),
        amount: pesos(500_000),
        description: '',
        accountId: banco,
        categoryId: salario,
      },
      db,
    );
    expect((await loadSummary(db)).totalBalance).toBe(pesos(1_050_000));
    expect((await loadSummary(db, addDays(today, 3))).totalBalance).toBe(pesos(1_550_000));
  });

  it('acepta valores grandes y pequeños sin perder precisión', async () => {
    const { db, banco, salario, comida } = await setup();
    await createMovement(
      {
        kind: 'income',
        date: today,
        amount: 1,
        description: 'Un centavo',
        accountId: banco,
        categoryId: salario,
      },
      db,
    );
    await createMovement(
      {
        kind: 'income',
        date: today,
        amount: pesos(999_999_999_999),
        description: 'Grande',
        accountId: banco,
        categoryId: salario,
      },
      db,
    );
    await createMovement(
      {
        kind: 'expense',
        date: today,
        amount: 10,
        description: 'Diez centavos',
        accountId: banco,
        categoryId: comida,
      },
      db,
    );
    const s = await loadSummary(db);
    expect(s.totalBalance).toBe(pesos(1_050_000) + 1 + pesos(999_999_999_999) - 10);
    await expectValidation(
      createMovement(
        {
          kind: 'income',
          date: today,
          amount: MAX_ABS_CENTS + 1,
          description: '',
          accountId: banco,
          categoryId: salario,
        },
        db,
      ),
      'amount',
    );
  });

  it('datos inválidos no guardan nada', async () => {
    const { db, banco, comida } = await setup();
    const bad: MovementInput[] = [
      {
        kind: 'expense',
        date: today,
        amount: 0,
        description: '',
        accountId: banco,
        categoryId: comida,
      },
      { kind: 'expense', date: today, amount: 100, description: '', accountId: banco },
      {
        kind: 'expense',
        date: 'mañana',
        amount: 100,
        description: '',
        accountId: banco,
        categoryId: comida,
      },
      {
        kind: 'transfer',
        date: today,
        amount: 100,
        description: '',
        accountId: banco,
        toAccountId: banco,
      },
    ];
    for (const input of bad) {
      await expect(createMovement(input, db)).rejects.toBeInstanceOf(ValidationError);
    }
    expect(await db.transactions.count()).toBe(0);
    expect(await db.postings.count()).toBe(0);
    expect(await db.auditLog.where('entity').equals('transaction').count()).toBe(0);
  });

  it('el ajuste de saldo registra la diferencia como un movimiento identificable', async () => {
    const { db, efectivo } = await setup();
    await adjustBalanceTo(efectivo, pesos(42_500), {}, db);
    const s = await loadSummary(db);
    expect(s.totalBalance).toBe(pesos(1_042_500));
    expect(s.monthExpense).toBe(0);
    const adj = await db.transactions.where('kind').equals('adjustment').toArray();
    expect(adj).toHaveLength(1);
    expect(adj[0]?.description).toBe('Ajuste de saldo');
    await expectValidation(adjustBalanceTo(efectivo, pesos(42_500), {}, db), 'amount');
  });

  it('propone la última cuenta y categoría usadas', async () => {
    const { db, efectivo, comida } = await setup();
    expect(await lastUsedFor('expense', db)).toEqual({});
    await createMovement(
      {
        kind: 'expense',
        date: today,
        amount: 100,
        description: '',
        accountId: efectivo,
        categoryId: comida,
      },
      db,
    );
    expect(await lastUsedFor('expense', db)).toEqual({ accountId: efectivo, categoryId: comida });
  });
});

describe('reglas de cuentas', () => {
  it('no se archiva con saldo; se archiva en cero y sale de los totales', async () => {
    const { db, efectivo, banco } = await setup();
    await expectValidation(archiveAccount(efectivo, db), 'form');
    await createMovement(
      {
        kind: 'transfer',
        date: today,
        amount: pesos(50_000),
        description: '',
        accountId: efectivo,
        toAccountId: banco,
      },
      db,
    );
    await archiveAccount(efectivo, db);
    const s = await loadSummary(db);
    expect(s.moneyAccountCount).toBe(1);
    expect(s.totalBalance).toBe(pesos(1_050_000));
    // Una cuenta archivada no admite movimientos nuevos.
    await expectValidation(
      createMovement(
        {
          kind: 'transfer',
          date: today,
          amount: 1,
          description: '',
          accountId: banco,
          toAccountId: efectivo,
        },
        db,
      ),
      'toAccountId',
    );
    await unarchiveAccount(efectivo, db);
    expect((await db.accounts.get(efectivo))?.status).toBe('active');
  });

  it('solo se elimina una cuenta sin movimientos', async () => {
    const { db, banco, efectivo, comida } = await setup();
    await createMovement(
      {
        kind: 'expense',
        date: today,
        amount: 100,
        description: '',
        accountId: banco,
        categoryId: comida,
      },
      db,
    );
    await expectValidation(deleteAccount(banco, db), 'form');
    await deleteAccount(efectivo, db);
    expect(await db.accounts.get(efectivo)).toBeUndefined();
  });

  it('no permite nombres repetidos ni mover el saldo inicial después de sus movimientos', async () => {
    const { db, banco, comida } = await setup();
    await expectValidation(
      createAccount(
        {
          name: 'bancolombia',
          kind: 'savings',
          openingBalance: 0,
          openingDate: today,
          isLiquid: true,
        },
        db,
      ),
      'name',
    );
    await createMovement(
      {
        kind: 'expense',
        date: monthStart,
        amount: 100,
        description: '',
        accountId: banco,
        categoryId: comida,
      },
      db,
    );
    const acc = (await db.accounts.get(banco))!;
    if (today !== monthStart) {
      await expectValidation(
        updateAccount(
          banco,
          {
            name: acc.name,
            kind: 'savings',
            openingBalance: acc.openingBalance,
            openingDate: today,
            isLiquid: true,
          },
          db,
        ),
        'openingDate',
      );
    }
    await updateAccount(
      banco,
      {
        name: 'Bancolombia nómina',
        kind: 'savings',
        institution: 'Bancolombia',
        openingBalance: pesos(2_000_000),
        openingDate: monthStart,
        isLiquid: true,
      },
      db,
    );
    const s = await loadSummary(db);
    expect(s.totalBalance).toBe(pesos(2_050_000) - 100);
  });
});

describe('reglas de categorías', () => {
  it('crear, renombrar, archivar y eliminar solo si no se usa', async () => {
    const { db, banco } = await setup();
    const gym = await createCategory({ name: 'Gimnasio', type: 'expense', nature: 'fixed' }, db);
    await updateCategory(gym, { name: 'Deporte', type: 'expense', nature: 'fixed' }, db);
    expect((await db.categories.get(gym))?.name).toBe('Deporte');
    await createMovement(
      {
        kind: 'expense',
        date: today,
        amount: 100,
        description: '',
        accountId: banco,
        categoryId: gym,
      },
      db,
    );
    await expectValidation(deleteCategory(gym, db), 'form');
    await setCategoryArchived(gym, true, db);
    // Archivada: ya no se puede elegir, pero el historial la conserva.
    await expectValidation(
      createMovement(
        {
          kind: 'expense',
          date: today,
          amount: 100,
          description: '',
          accountId: banco,
          categoryId: gym,
        },
        db,
      ),
      'categoryId',
    );
    expect(await db.postings.where('categoryId').equals(gym).count()).toBe(1);
    const unused = await createCategory({ name: 'Mascotas', type: 'expense' }, db);
    await deleteCategory(unused, db);
    expect(await db.categories.get(unused)).toBeUndefined();
  });

  it('la categoría de ajustes es del sistema y no se puede tocar', async () => {
    const { db } = await setup();
    const adj = (await db.categories.toArray()).find((c) => c.systemKey === 'system.adjustment')!;
    await expectValidation(deleteCategory(adj.id, db), 'form');
    await expectValidation(setCategoryArchived(adj.id, true, db), 'form');
  });
});

describe('exportación básica', () => {
  it('incluye todos los almacenes, conteos, versión y una huella verificable', async () => {
    const { db, banco, salario } = await setup();
    await createMovement(
      {
        kind: 'income',
        date: today,
        amount: pesos(1),
        description: '',
        accountId: banco,
        categoryId: salario,
      },
      db,
    );
    const backup = await buildBackup(db, { appVersion: '0.2.0' });
    expect(backup).toMatchObject({
      format: 'finanzas-personales.respaldo',
      formatVersion: 1,
      schemaVersion: 1,
      appVersion: '0.2.0',
    });
    expect(Object.keys(backup.data).sort()).toEqual([...STORE_NAMES].sort());
    expect(backup.counts).toMatchObject({
      accounts: 2,
      transactions: 1,
      postings: 2,
      categories: 27,
    });
    expect(backup.checksum).toBe(await checksumOf(backup.data));
    // Un JSON idéntico vuelve a dar la misma huella; uno alterado no.
    const roundTrip = JSON.parse(JSON.stringify(backup));
    expect(await checksumOf(roundTrip.data)).toBe(backup.checksum);
    roundTrip.data.postings[0].amount += 1;
    expect(await checksumOf(roundTrip.data)).not.toBe(backup.checksum);
  });
});
