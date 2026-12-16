/**
 * Base de datos local (IndexedDB vía Dexie).
 *
 * Esquema v1: 14 almacenes. Cambiar índices o la forma de los datos exige una nueva
 * `version(n)` con su función `upgrade` en src/data/migrations y su prueba. Nunca se edita
 * una versión ya publicada. Ver docs/DATABASE.md.
 */
import Dexie, { type EntityTable, type Table } from 'dexie';
import type {
  Account,
  AuditEntry,
  Budget,
  CardDetails,
  Category,
  DebtDetails,
  Goal,
  GoalContribution,
  InstallmentPlan,
  MetaEntry,
  Posting,
  Recurrence,
  Subscription,
  Transaction,
} from '$domain/types';
import { defaultCategories } from './seed/default-categories';
import { newId, nowTimestamp } from '$shared/ids';

export const DB_NAME = 'finanzas-personales';
export const SCHEMA_VERSION = 1;

export const SCHEMA_V1 = {
  meta: 'key',
  accounts: 'id, kind, status, order',
  cardDetails: 'accountId',
  debtDetails: 'accountId',
  categories: 'id, type, parentId, systemKey, archived, order',
  transactions: 'id, date, kind, status, recurrenceId, installmentPlanId, [status+date]',
  postings: 'id, transactionId, accountId, categoryId',
  installmentPlans: 'id, transactionId',
  recurrences: 'id, nextDate',
  subscriptions: 'id, recurrenceId, status',
  budgets: 'id, period, startDate',
  goals: 'id, status',
  goalContributions: 'id, goalId, date',
  auditLog: 'id, at, entity, entityId',
} as const;

export type StoreName = keyof typeof SCHEMA_V1;
export const STORE_NAMES = Object.keys(SCHEMA_V1) as StoreName[];

export class FinanzasDB extends Dexie {
  meta!: Table<MetaEntry, MetaEntry['key']>;
  accounts!: EntityTable<Account, 'id'>;
  cardDetails!: Table<CardDetails, string>;
  debtDetails!: Table<DebtDetails, string>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  postings!: EntityTable<Posting, 'id'>;
  installmentPlans!: EntityTable<InstallmentPlan, 'id'>;
  recurrences!: EntityTable<Recurrence, 'id'>;
  subscriptions!: EntityTable<Subscription, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  goals!: EntityTable<Goal, 'id'>;
  goalContributions!: EntityTable<GoalContribution, 'id'>;
  auditLog!: EntityTable<AuditEntry, 'id'>;

  constructor(name: string = DB_NAME) {
    super(name);
    this.version(SCHEMA_VERSION).stores(SCHEMA_V1);

    // Solo se ejecuta la primera vez que se crea la base de datos en el dispositivo.
    this.on('populate', (tx) => seedDatabase(tx));
  }
}

/** Datos iniciales: información interna y las categorías por defecto. */
export async function seedDatabase(tx: {
  table: (name: string) => Table<unknown, unknown>;
}): Promise<void> {
  const now = nowTimestamp();
  await tx.table('meta').bulkAdd([
    { key: 'schemaVersion', value: SCHEMA_VERSION },
    { key: 'installId', value: newId() },
    { key: 'createdAt', value: now },
    { key: 'lastBackupAt', value: null },
  ] satisfies MetaEntry[]);
  await tx.table('categories').bulkAdd(defaultCategories());
}

export const db = new FinanzasDB();
