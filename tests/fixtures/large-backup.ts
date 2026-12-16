/**
 * Copia de seguridad sintética y grande (Fase 7), para pruebas de rendimiento. Todos los datos
 * son inventados y deterministas (misma semilla → mismo archivo). Los movimientos se arman con
 * las mismas funciones de la app, así cumplen la partida doble y las referencias.
 */
import { buildPostings, type MovementInput } from '$domain/operations/movements';
import { defaultCategories } from '$data/seed/default-categories';
import { SCHEMA_VERSION, STORE_NAMES, type StoreName } from '$data/db';
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, checksumOf, type BackupFile } from '$backup/export';
import { addDays, addMonths, type ISODate } from '$domain/dates/dates';
import type { Account, Category, Posting, Transaction } from '$domain/types';

/** Generador pseudoaleatorio pequeño y reproducible (mulberry32). */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface LargeOptions {
  today: ISODate;
  years: number;
  /** Gastos por día (en promedio). */
  perDay: number;
  seed?: number;
}

export async function buildLargeBackup(o: LargeOptions): Promise<BackupFile> {
  const rnd = random(o.seed ?? 42);
  let counter = 0;
  const id = () => `id-${(++counter).toString(36).padStart(8, '0')}`;
  const T = '2020-01-01T00:00:00.000Z';
  const start = addMonths(`${o.today.slice(0, 8)}01`, -12 * o.years, 1);

  const categories: Category[] = defaultCategories().map((c) => ({ ...c, id: id() }));
  const cat = (key: string) => categories.find((c) => c.systemKey === key)!.id;
  const adjustment = cat('system.adjustment');
  const expenseCats = [
    'expense.food',
    'expense.transport',
    'expense.entertainment',
    'expense.shopping',
    'expense.health',
    'expense.utilities',
  ].map(cat);

  const account = (
    name: string,
    kind: Account['kind'],
    opening: number,
    order: number,
  ): Account => ({
    id: id(),
    name,
    kind,
    openingBalance: opening,
    openingDate: start,
    isLiquid: kind !== 'credit_card' && kind !== 'loan',
    status: 'active',
    order,
    createdAt: T,
    updatedAt: T,
  });
  const banco = account('Banco Prueba', 'savings', 5_000_000_00, 0);
  const billetera = account('Billetera Prueba', 'wallet', 300_000_00, 1);
  const efectivo = account('Efectivo', 'cash', 200_000_00, 2);
  const tarjeta = account('Tarjeta Prueba', 'credit_card', 0, 3);
  const prestamo = account('Préstamo Prueba', 'loan', -20_000_000_00, 4);
  const accounts = [banco, billetera, efectivo, tarjeta, prestamo];

  const transactions: Transaction[] = [];
  const postings: Posting[] = [];
  const add = (input: MovementInput) => {
    const txId = id();
    transactions.push({
      id: txId,
      date: input.date,
      kind: input.kind,
      status: 'executed',
      description: input.description,
      createdAt: T,
      updatedAt: T,
    });
    postings.push(...buildPostings(input, txId, adjustment, id));
  };
  const amount = (min: number, max: number) =>
    Math.round((min + rnd() * (max - min)) / 100) * 10_000;

  for (let d = start; d <= o.today; d = addDays(d, 1)) {
    const day = Number(d.slice(8, 10));
    if (day === 15 || day === 30) {
      add({
        kind: 'income',
        date: d,
        amount: 2_400_000_00,
        description: 'Salario',
        accountId: banco.id,
        categoryId: cat('income.salary'),
      });
    }
    if (day === 5) {
      add({
        kind: 'expense',
        date: d,
        amount: 1_350_000_00,
        description: 'Arriendo',
        accountId: banco.id,
        categoryId: cat('expense.housing'),
      });
      add({
        kind: 'debt_payment',
        date: d,
        amount: 400_000_00,
        interest: 180_000_00,
        description: 'Cuota préstamo',
        accountId: banco.id,
        toAccountId: prestamo.id,
        categoryId: cat('expense.interest'),
      });
      add({
        kind: 'transfer',
        date: d,
        amount: 300_000_00,
        description: 'Recarga',
        accountId: banco.id,
        toAccountId: billetera.id,
      });
    }
    if (day === 20) {
      add({
        kind: 'card_payment',
        date: d,
        amount: 900_000_00,
        description: 'Pago tarjeta',
        accountId: banco.id,
        toAccountId: tarjeta.id,
      });
    }
    const n = Math.round(o.perDay * (0.5 + rnd()));
    for (let i = 0; i < n; i++) {
      const r = rnd();
      const categoryId = expenseCats[Math.floor(rnd() * expenseCats.length)]!;
      if (r < 0.15) {
        add({
          kind: 'card_purchase',
          date: d,
          amount: amount(20_000, 250_000),
          description: 'Compra',
          accountId: tarjeta.id,
          categoryId,
          installments: 1,
        });
      } else {
        const from = r < 0.6 ? billetera : r < 0.8 ? efectivo : banco;
        add({
          kind: 'expense',
          date: d,
          amount: amount(3_000, 60_000),
          description: 'Gasto',
          accountId: from.id,
          categoryId,
        });
      }
    }
  }

  const empty = Object.fromEntries(STORE_NAMES.map((s) => [s, [] as unknown[]])) as Record<
    StoreName,
    unknown[]
  >;
  const data: Record<StoreName, unknown[]> = {
    ...empty,
    accounts,
    categories,
    transactions,
    postings,
    cardDetails: [
      { accountId: tarjeta.id, creditLimit: 5_000_000_00, statementDay: 15, dueDay: 5 },
    ],
    debtDetails: [
      {
        accountId: prestamo.id,
        debtType: 'bank_loan',
        creditor: 'Banco Prueba',
        principal: 30_000_000_00,
        installment: 580_000_00,
        frequency: 'monthly',
        nextDueDate: addMonths(`${o.today.slice(0, 8)}05`, 1, 5),
      },
    ],
    meta: [{ key: 'schemaVersion', value: SCHEMA_VERSION }],
  };
  // Orden estable, como lo exporta la app (para que la huella coincida).
  const sorted = {} as Record<StoreName, unknown[]>;
  const key = (r: unknown) => {
    const x = r as { id?: string; key?: string; accountId?: string };
    return x.id ?? x.key ?? x.accountId ?? '';
  };
  for (const s of [...STORE_NAMES].sort()) {
    sorted[s] = [...data[s]].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  }
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appVersion: 'generador-de-pruebas',
    exportedAt: `${o.today}T12:00:00.000Z`,
    timeZone: 'America/Bogota',
    counts: Object.fromEntries(STORE_NAMES.map((s) => [s, sorted[s].length])) as Record<
      StoreName,
      number
    >,
    checksum: await checksumOf(sorted),
    data: sorted,
  };
}
