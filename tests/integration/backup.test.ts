/**
 * Fase 6 · copias de seguridad. Criterio de cierre: exportar, borrar y restaurar sin pérdidas.
 * Casos obligatorios 17 (exportar), 18 (restaurar), 19 (saldos tras restaurar) y
 * 20 (sin duplicaciones), más cifrado, validación, deshacer y atomicidad.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { FinanzasDB, STORE_NAMES } from '$data/db';
import { openDatabase } from '$data/database-service';
import { loadSummary } from '$stores/dashboard';
import { createAccount } from '$data/repositories/accounts';
import { createCard } from '$data/repositories/cards';
import { createMovement } from '$data/repositories/movements';
import { createRecurrence, createSubscription } from '$data/repositories/recurrences';
import { addContribution, createGoal } from '$data/repositories/goals';
import { createBudget } from '$data/repositories/budgets';
import { buildBackup, checksumOf, readAllData, type BackupFile } from '$backup/export';
import { parseBackupText, validateBackup } from '$backup/validate';
import { decryptBackup, encryptBackup, WrongPasswordError } from '$backup/crypto';
import {
  deleteUndoDatabase,
  resetAllData,
  restoreBackup,
  undoInfo,
  undoLastRestore,
} from '$backup/restore';
import { migrateBackup } from '$backup/migrate';
import { pesos } from '$domain/money/money';
import { addDays, todayInBogota } from '$domain/dates/dates';

const opened: FinanzasDB[] = [];
afterEach(async () => {
  while (opened.length) {
    const db = opened.pop()!;
    await deleteUndoDatabase(db);
    await db.delete();
  }
});

const today = todayInBogota();
const opening = addDays(today, -60);

async function freshDb() {
  const db = new FinanzasDB(`fase6-${crypto.randomUUID()}`);
  opened.push(db);
  await openDatabase(db);
  return db;
}

/** Un teléfono con datos de todos los módulos. */
async function phoneWithData() {
  const db = await freshDb();
  const cats = await db.categories.toArray();
  const cat = (key: string) => cats.find((c) => c.systemKey === key)!.id;
  const banco = await createAccount(
    {
      name: 'Bancolombia',
      kind: 'savings',
      openingBalance: pesos(3_000_000),
      openingDate: opening,
      isLiquid: true,
    },
    db,
  );
  const ahorro = await createAccount(
    { name: 'Ahorro', kind: 'savings', openingBalance: 0, openingDate: opening, isLiquid: false },
    db,
  );
  const visa = await createCard(
    {
      name: 'Visa',
      creditLimit: pesos(2_000_000),
      currentDebt: pesos(150_000),
      openingDate: opening,
      statementDay: 15,
      dueDay: 5,
    },
    db,
  );
  await createMovement(
    {
      kind: 'income',
      date: today,
      amount: pesos(4_000_000),
      description: 'Salario',
      accountId: banco,
      categoryId: cat('income.salary'),
    },
    db,
  );
  await createMovement(
    {
      kind: 'expense',
      date: today,
      amount: 1_234_567,
      description: 'Mercado',
      accountId: banco,
      categoryId: cat('expense.food'),
      notes: 'Con "comillas"; y tildes: ñandú',
    },
    db,
  );
  await createMovement(
    {
      kind: 'card_purchase',
      date: today,
      amount: pesos(600_000),
      description: 'Zapatos',
      accountId: visa,
      categoryId: cat('expense.shopping'),
      installments: 3,
    },
    db,
  );
  await createMovement(
    {
      kind: 'card_payment',
      date: today,
      amount: pesos(150_000),
      description: 'Pago',
      accountId: banco,
      toAccountId: visa,
    },
    db,
  );
  await createRecurrence(
    {
      kind: 'expense',
      description: 'Arriendo',
      amount: pesos(1_000_000),
      accountId: banco,
      categoryId: cat('expense.housing'),
      frequency: 'monthly',
      startDate: addDays(today, 3),
      autoConfirm: false,
    },
    db,
  );
  await createSubscription(
    {
      name: 'Netflix',
      amount: pesos(45_000),
      accountId: visa,
      categoryId: cat('expense.subscriptions'),
      frequency: 'monthly',
      startDate: addDays(today, 5),
      autoConfirm: false,
    },
    db,
  );
  const goal = await createGoal(
    { name: 'Viaje', target: pesos(2_000_000), accountId: ahorro },
    db,
    today,
  );
  await addContribution(
    { goalId: goal, date: today, amount: pesos(300_000), type: 'deposit', otherAccountId: banco },
    db,
    today,
  );
  await createBudget(
    {
      name: 'Comida',
      period: 'monthly',
      amount: pesos(800_000),
      categoryIds: [cat('expense.food')],
      alertThresholds: [50, 75, 90, 100],
      startDate: `${today.slice(0, 8)}01`,
    },
    db,
  );
  return { db, banco, visa };
}

/** Datos comparables: todo menos la información interna y el historial de cambios. */
async function financialData(db: FinanzasDB) {
  const data = await readAllData(db);
  const { meta: _m, auditLog: _a, ...rest } = data;
  void _m;
  void _a;
  return rest;
}

async function exportText(db: FinanzasDB) {
  return JSON.stringify(await buildBackup(db, { appVersion: 'prueba' }), null, 2);
}

describe('exportar, borrar y restaurar sin pérdidas (casos 17, 18 y 19)', () => {
  it('la copia restaurada en otro teléfono deja exactamente los mismos datos y saldos', async () => {
    const old = await phoneWithData();
    const text = await exportText(old.db); // caso 17
    const before = await financialData(old.db);
    const summaryBefore = await loadSummary(old.db, today);

    // Teléfono nuevo, recién instalado.
    const phone = await freshDb();
    const parsed = parseBackupText(text);
    expect(parsed.kind).toBe('plain');
    const checked = await validateBackup((parsed as { backup: unknown }).backup, today);
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.preview.counts.transactions).toBe(before.transactions.length);
    expect(checked.preview.summary).toEqual(summaryBefore);

    const result = await restoreBackup(checked.backup, phone); // caso 18
    expect(result.integrity.ok).toBe(true);
    expect(await financialData(phone)).toEqual(before);
    expect(await loadSummary(phone, today)).toEqual(summaryBefore); // caso 19
    // Las tildes y comillas de las notas llegan intactas.
    const notes = (await phone.transactions.toArray()).map((t) => t.notes).filter(Boolean);
    expect(notes).toEqual(['Con "comillas"; y tildes: ñandú']);
    // Queda marcada como respaldada en la fecha de la copia.
    expect((await phone.meta.get('lastBackupAt'))?.value).toBe(checked.backup.exportedAt);
  });

  it('exportar → borrar todo → restaurar en el mismo teléfono', async () => {
    const { db } = await phoneWithData();
    const text = await exportText(db);
    const before = await financialData(db);
    const installId = (await db.meta.get('installId'))?.value;

    await resetAllData(db);
    expect(await db.transactions.count()).toBe(0);
    expect(await db.accounts.count()).toBe(0);
    expect(await db.categories.count()).toBeGreaterThan(20); // categorías por defecto
    expect(await undoInfo(db)).toBeNull();

    const checked = await validateBackup(JSON.parse(text), today);
    if (!checked.ok) throw new Error(checked.errors.join(' '));
    await restoreBackup(checked.backup, db);
    expect(await financialData(db)).toEqual(before);
    expect((await db.meta.get('installId'))?.value).not.toBe(installId); // el reset creó uno nuevo
    expect((await db.auditLog.toArray()).filter((e) => e.action === 'restore')).toHaveLength(1);
  });

  it('caso 20: restaurar dos veces la misma copia no duplica nada', async () => {
    const { db } = await phoneWithData();
    const text = await exportText(db);
    const checked = await validateBackup(JSON.parse(text), today);
    if (!checked.ok) throw new Error();
    await restoreBackup(checked.backup, db);
    await restoreBackup(checked.backup, db);
    for (const store of STORE_NAMES) {
      if (store === 'meta' || store === 'auditLog') continue;
      expect(await db.table(store).count()).toBe(checked.backup.data[store].length);
    }
  });

  it('deshacer la restauración devuelve los datos que había antes', async () => {
    const a = await phoneWithData();
    const backupOfA = await validateBackup(JSON.parse(await exportText(a.db)), today);
    const b = await freshDb();
    await createAccount(
      {
        name: 'Nequi',
        kind: 'wallet',
        openingBalance: pesos(50_000),
        openingDate: opening,
        isLiquid: true,
      },
      b,
    );
    const beforeB = await financialData(b);
    if (!backupOfA.ok) throw new Error();
    await restoreBackup(backupOfA.backup, b);
    expect(await undoInfo(b)).not.toBeNull();
    await undoLastRestore(b, today);
    expect(await financialData(b)).toEqual(beforeB);
    expect(await undoInfo(b)).toBeNull();
  });
});

describe('copias cifradas', () => {
  it('se abren solo con la contraseña correcta y quedan idénticas', async () => {
    const { db } = await phoneWithData();
    const backup = await buildBackup(db, { appVersion: 'prueba' });
    const json = JSON.stringify(backup);
    const envelope = await encryptBackup(json, 'clave-segura-123', backup.exportedAt, 100_000);
    const text = JSON.stringify(envelope);
    expect(text).not.toContain('Bancolombia');
    expect(text).not.toContain('Mercado');
    const parsed = parseBackupText(text);
    expect(parsed.kind).toBe('encrypted');
    if (parsed.kind !== 'encrypted') return;
    await expect(decryptBackup(parsed.envelope, 'otra-clave-999')).rejects.toBeInstanceOf(
      WrongPasswordError,
    );
    const plain = await decryptBackup(parsed.envelope, 'clave-segura-123');
    expect(plain).toBe(json);
    expect((await validateBackup(JSON.parse(plain), today)).ok).toBe(true);
  });

  it('rechaza contraseñas cortas y archivos cifrados alterados', async () => {
    await expect(encryptBackup('{}', 'corta', 'x', 100_000)).rejects.toThrow('8 caracteres');
    const envelope = await encryptBackup('{"a":1}', 'clave-segura-123', 'x', 100_000);
    const bytes = atob(envelope.data);
    const flipped = String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1);
    await expect(
      decryptBackup({ ...envelope, data: btoa(flipped) }, 'clave-segura-123'),
    ).rejects.toBeInstanceOf(WrongPasswordError);
  });
});

describe('validación: nunca se restaura una copia dañada', () => {
  async function backupOf() {
    const { db } = await phoneWithData();
    return JSON.parse(await exportText(db)) as BackupFile;
  }
  const errorsOf = async (b: unknown) => {
    const r = await validateBackup(b, today);
    return r.ok ? [] : r.errors;
  };
  /** Cambia los datos y recalcula la huella, para probar las validaciones de fondo. */
  async function tampered(b: BackupFile, change: (d: BackupFile['data']) => void) {
    const copy = structuredClone(b);
    change(copy.data);
    copy.checksum = await checksumOf(copy.data);
    return copy;
  }

  it('archivos que no son copias', () => {
    expect(parseBackupText('hola').kind).toBe('invalid');
    expect(parseBackupText('{"format":"otra-app"}').kind).toBe('invalid');
    expect(parseBackupText('\uFEFF{"format":"finanzas-personales.respaldo"}').kind).toBe('plain');
  });

  it('huella que no coincide (archivo editado a mano)', async () => {
    const b = await backupOf();
    (b.data.accounts[0] as { name: string }).name = 'Editada';
    expect((await errorsOf(b))[0]).toContain('huella');
  });

  it('versiones más nuevas que la app', async () => {
    const b = await backupOf();
    expect((await errorsOf({ ...b, formatVersion: 99 }))[0]).toContain('más nueva');
    expect((await errorsOf({ ...b, schemaVersion: 99 }))[0]).toContain('más nuevo');
  });

  it('secciones faltantes, registros inválidos y repetidos', async () => {
    const b = await backupOf();
    const { goals: _g, ...rest } = b.data;
    void _g;
    expect((await errorsOf({ ...b, data: rest }))[0]).toContain('metas');
    const bad = await tampered(b, (d) => ((d.postings[0] as { amount: unknown }).amount = 1.5));
    expect((await errorsOf(bad))[0]).toContain('asientos');
    const dup = await tampered(b, (d) => d.accounts.push(d.accounts[0]));
    expect(await errorsOf(dup)).toContain('Hay cuentas repetidos en la copia.');
  });

  it('partida doble y referencias', async () => {
    const b = await backupOf();
    const unbalanced = await tampered(b, (d) => {
      (d.postings[0] as { amount: number }).amount += 1;
    });
    expect(await errorsOf(unbalanced)).toContain(
      'Hay movimientos que no suman cero (partida doble).',
    );
    const orphan = await tampered(b, (d) => {
      d.accounts.splice(0, d.accounts.length);
      d.cardDetails.splice(0);
    });
    expect((await errorsOf(orphan)).some((e) => e.includes('cuentas que no existen'))).toBe(true);
  });

  it('la migración de una copia de la versión actual no cambia nada', async () => {
    const b = await backupOf();
    expect(migrateBackup(b).data).toBe(b.data);
  });
});

describe('atomicidad', () => {
  it('si la escritura falla a la mitad, el teléfono queda como estaba', async () => {
    const { db } = await phoneWithData();
    const before = await financialData(db);
    const other = await phoneWithData();
    const broken = await buildBackup(other.db);
    // Un movimiento repetido hace fallar la escritura (sin pasar por la validación).
    broken.data.transactions.push(broken.data.transactions[0]);
    await expect(restoreBackup(broken, db, { keepUndo: false })).rejects.toThrow();
    expect(await financialData(db)).toEqual(before);
  });
});
