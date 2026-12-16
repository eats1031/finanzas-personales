/**
 * Validación de una copia de seguridad antes de restaurarla (Fase 6).
 *
 * Revisa, en este orden: que sea un archivo de esta app, su versión, la huella SHA-256 (detecta
 * archivos dañados o editados), la forma de cada registro, la partida doble (cada movimiento suma
 * cero) y que las referencias existan (cuentas, categorías, movimientos, metas, programados).
 * Cualquier error bloquea la restauración: nunca se escribe una copia a medias.
 */
import { z } from 'zod/mini';
import { SCHEMA_VERSION, STORE_NAMES, type StoreName } from '$data/db';
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, checksumOf, type BackupFile } from './export';
import { isEncryptedBackup, type EncryptedBackup } from './crypto';
import { migrateBackup } from './migrate';
import { computeSummary, type FinancialSummary } from '$domain/ledger/summary';
import type {
  Account,
  Category,
  Goal,
  GoalContribution,
  Posting,
  Recurrence,
  Transaction,
} from '$domain/types';
import type { ISODate } from '$domain/dates/dates';

/** Un archivo más grande que esto no es una copia razonable de esta app. */
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

export type ParsedFile =
  | { kind: 'plain'; backup: unknown }
  | { kind: 'encrypted'; envelope: EncryptedBackup }
  | { kind: 'invalid'; message: string };

/** Lee el texto del archivo y dice si es una copia normal, cifrada o algo que no sirve. */
export function parseBackupText(text: string): ParsedFile {
  if (text.length > MAX_BACKUP_BYTES) {
    return { kind: 'invalid', message: 'El archivo es demasiado grande para ser una copia.' };
  }
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { kind: 'invalid', message: 'El archivo no es una copia de seguridad (no es JSON).' };
  }
  if (isEncryptedBackup(value)) return { kind: 'encrypted', envelope: value };
  const format = (value as { format?: unknown } | null)?.format;
  if (format !== BACKUP_FORMAT) {
    return {
      kind: 'invalid',
      message: 'Este archivo no es una copia de seguridad de Finanzas Personales.',
    };
  }
  return { kind: 'plain', backup: value };
}

// ── Forma de los registros ───────────────────────────────────────────────────

const id = z.string().check(z.minLength(1), z.maxLength(128));
const cents = z.number().check(z.refine((v) => Number.isSafeInteger(v), 'valor no entero'));
const isoDate = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/));
const text = z.string().check(z.maxLength(2000));
const opt = <T extends z.core.SomeType>(s: T) => z.optional(s);

const SCHEMAS: Partial<Record<StoreName, z.core.$ZodType>> = {
  accounts: z.looseObject({
    id,
    name: text,
    kind: z.enum(['savings', 'checking', 'cash', 'wallet', 'other', 'credit_card', 'loan']),
    openingBalance: cents,
    openingDate: isoDate,
    isLiquid: z.boolean(),
    status: z.enum(['active', 'archived']),
  }),
  cardDetails: z.looseObject({
    accountId: id,
    creditLimit: cents,
    statementDay: z.number(),
    dueDay: z.number(),
  }),
  debtDetails: z.looseObject({ accountId: id, principal: cents }),
  categories: z.looseObject({
    id,
    name: text,
    type: z.enum(['income', 'expense', 'neutral']),
    archived: z.boolean(),
  }),
  transactions: z.looseObject({
    id,
    date: isoDate,
    kind: z.enum([
      'income',
      'expense',
      'transfer',
      'card_purchase',
      'card_payment',
      'debt_payment',
      'interest',
      'fee',
      'card_advance',
      'loan_disbursement',
      'adjustment',
    ]),
    status: z.enum(['executed', 'scheduled']),
    description: text,
  }),
  postings: z.looseObject({
    id,
    transactionId: id,
    accountId: opt(id),
    categoryId: opt(id),
    amount: cents,
  }),
  installmentPlans: z.looseObject({ id, transactionId: id, installments: z.number() }),
  recurrences: z.looseObject({
    id,
    template: z.looseObject({
      kind: z.string(),
      amount: cents,
      accountId: opt(id),
      toAccountId: opt(id),
      categoryId: opt(id),
    }),
    frequency: z.enum(['weekly', 'biweekly', 'semimonthly', 'monthly', 'yearly', 'custom']),
    startDate: isoDate,
    nextDate: isoDate,
    autoConfirm: z.boolean(),
  }),
  subscriptions: z.looseObject({
    id,
    name: text,
    recurrenceId: id,
    status: z.enum(['active', 'cancelled']),
  }),
  budgets: z.looseObject({ id, amount: cents, categoryIds: z.array(id) }),
  goals: z.looseObject({
    id,
    name: text,
    target: cents,
    accountId: opt(id),
    status: z.enum(['active', 'completed', 'paused', 'cancelled']),
  }),
  goalContributions: z.looseObject({
    id,
    goalId: id,
    date: isoDate,
    amount: cents,
    transactionId: opt(id),
  }),
  auditLog: z.looseObject({ id, at: z.string() }),
  meta: z.looseObject({ key: z.string() }),
};

export interface BackupPreview {
  exportedAt: string;
  appVersion: string;
  schemaVersion: number;
  counts: Record<StoreName, number>;
  firstDate: ISODate | null;
  lastDate: ISODate | null;
  /** Resumen financiero calculado con los datos de la copia (para confirmar que es la correcta). */
  summary: FinancialSummary;
}

export type ValidationResult =
  | { ok: true; backup: BackupFile; preview: BackupPreview; warnings: string[] }
  | { ok: false; errors: string[] };

const LABELS: Record<StoreName, string> = {
  meta: 'información interna',
  accounts: 'cuentas',
  cardDetails: 'datos de tarjetas',
  debtDetails: 'datos de deudas',
  categories: 'categorías',
  transactions: 'movimientos',
  postings: 'asientos',
  installmentPlans: 'planes de cuotas',
  recurrences: 'programados',
  subscriptions: 'suscripciones',
  budgets: 'presupuestos',
  goals: 'metas',
  goalContributions: 'aportes a metas',
  auditLog: 'historial de cambios',
};

/** Hasta cuántos problemas se listan (el resto se resume). */
const MAX_LISTED = 8;

export async function validateBackup(raw: unknown, today: ISODate): Promise<ValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const file = raw as Partial<BackupFile> | null;

  if (!file || typeof file !== 'object' || file.format !== BACKUP_FORMAT) {
    return {
      ok: false,
      errors: ['Este archivo no es una copia de seguridad de Finanzas Personales.'],
    };
  }
  if (typeof file.formatVersion !== 'number' || file.formatVersion > BACKUP_FORMAT_VERSION) {
    return {
      ok: false,
      errors: [
        'La copia es de una versión más nueva de la app. Actualiza la app e inténtalo de nuevo.',
      ],
    };
  }
  if (typeof file.schemaVersion !== 'number' || file.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [
        'La copia usa un formato de datos más nuevo. Actualiza la app e inténtalo de nuevo.',
      ],
    };
  }
  if (!file.data || typeof file.data !== 'object') {
    return { ok: false, errors: ['La copia no tiene datos.'] };
  }
  for (const store of STORE_NAMES) {
    if (!Array.isArray((file.data as Record<string, unknown>)[store])) {
      return { ok: false, errors: [`Falta la sección de ${LABELS[store]} en la copia.`] };
    }
  }

  // Huella: cualquier cambio en los datos después de exportar la invalida.
  if (typeof file.checksum !== 'string' || (await checksumOf(file.data)) !== file.checksum) {
    return {
      ok: false,
      errors: [
        'La huella de la copia no coincide: el archivo está dañado o fue modificado después de exportarlo.',
      ],
    };
  }

  const backup = migrateBackup(file as BackupFile);
  const data = backup.data;

  for (const store of STORE_NAMES) {
    const schema = SCHEMAS[store];
    if (!schema) continue;
    const rows = data[store];
    const seen = new Set<string>();
    rows.forEach((row, i) => {
      const result = z.safeParse(schema, row);
      if (!result.success) {
        errors.push(`Un registro de ${LABELS[store]} (n.º ${i + 1}) tiene datos inválidos.`);
        return;
      }
      const key = String(
        (row as { id?: string; key?: string; accountId?: string }).id ??
          (row as { key?: string }).key ??
          (row as { accountId?: string }).accountId,
      );
      if (seen.has(key)) errors.push(`Hay ${LABELS[store]} repetidos en la copia.`);
      seen.add(key);
    });
  }
  if (errors.length) return { ok: false, errors: summarize(errors) };

  const accounts = data.accounts as Account[];
  const categories = data.categories as Category[];
  const transactions = data.transactions as Transaction[];
  const postings = data.postings as Posting[];
  const accountIds = new Set(accounts.map((a) => a.id));
  const categoryIds = new Set(categories.map((c) => c.id));
  const txIds = new Set(transactions.map((t) => t.id));

  const sums = new Map<string, number>();
  for (const p of postings) {
    if (!txIds.has(p.transactionId)) errors.push('Hay asientos de movimientos que no existen.');
    if (p.accountId && !accountIds.has(p.accountId))
      errors.push('Hay movimientos con cuentas que no existen en la copia.');
    if (p.categoryId && !categoryIds.has(p.categoryId))
      errors.push('Hay movimientos con categorías que no existen en la copia.');
    sums.set(p.transactionId, (sums.get(p.transactionId) ?? 0) + p.amount);
  }
  for (const t of transactions) {
    const total = sums.get(t.id);
    if (total === undefined) errors.push('Hay movimientos sin asientos.');
    else if (total !== 0) errors.push('Hay movimientos que no suman cero (partida doble).');
  }
  for (const d of [
    ...(data.cardDetails as { accountId: string }[]),
    ...(data.debtDetails as { accountId: string }[]),
  ]) {
    if (!accountIds.has(d.accountId)) errors.push('Hay datos de tarjetas o deudas sin su cuenta.');
  }
  const recurrenceIds = new Set((data.recurrences as Recurrence[]).map((r) => r.id));
  for (const r of data.recurrences as Recurrence[]) {
    const t = r.template;
    if (
      (t.accountId && !accountIds.has(t.accountId)) ||
      (t.toAccountId && !accountIds.has(t.toAccountId))
    )
      errors.push('Hay programados con cuentas que no existen.');
    if (t.categoryId && !categoryIds.has(t.categoryId))
      errors.push('Hay programados con categorías que no existen.');
  }
  for (const s of data.subscriptions as { recurrenceId: string }[]) {
    if (!recurrenceIds.has(s.recurrenceId)) errors.push('Hay suscripciones sin su programado.');
  }
  const goalIds = new Set((data.goals as Goal[]).map((g) => g.id));
  for (const g of data.goals as Goal[]) {
    if (g.accountId && !accountIds.has(g.accountId))
      errors.push('Hay metas con cuentas que no existen.');
  }
  for (const c of data.goalContributions as GoalContribution[]) {
    if (!goalIds.has(c.goalId)) errors.push('Hay aportes de metas que no existen.');
    if (c.transactionId && !txIds.has(c.transactionId))
      errors.push('Hay aportes con transferencias que no existen.');
  }
  for (const b of data.budgets as { categoryIds: string[] }[]) {
    if (b.categoryIds.some((cid) => !categoryIds.has(cid)))
      warnings.push(
        'Un presupuesto usa una categoría que ya no existe; se ignorará esa categoría.',
      );
  }
  for (const p of data.installmentPlans as { transactionId: string }[]) {
    if (!txIds.has(p.transactionId))
      warnings.push('Hay un plan de cuotas sin su compra; no afecta saldos.');
  }
  if (errors.length) return { ok: false, errors: summarize(errors) };

  if (backup.timeZone && backup.timeZone !== 'America/Bogota') {
    warnings.push(`La copia se hizo con la zona horaria ${backup.timeZone}.`);
  }
  if (!accounts.length && !transactions.length) {
    warnings.push('La copia no tiene cuentas ni movimientos: restaurarla deja la app vacía.');
  }

  const dates = transactions.map((t) => t.date).sort();
  const counts = Object.fromEntries(STORE_NAMES.map((s) => [s, data[s].length])) as Record<
    StoreName,
    number
  >;
  return {
    ok: true,
    backup,
    warnings: summarize(warnings),
    preview: {
      exportedAt: backup.exportedAt,
      appVersion: backup.appVersion,
      schemaVersion: backup.schemaVersion,
      counts,
      firstDate: dates[0] ?? null,
      lastDate: dates[dates.length - 1] ?? null,
      summary: computeSummary({ accounts, categories, transactions, postings }, today),
    },
  };
}

/** Quita repetidos y limita la lista para que el mensaje sea legible. */
function summarize(list: string[]): string[] {
  const unique = [...new Set(list)];
  if (unique.length <= MAX_LISTED) return unique;
  return [...unique.slice(0, MAX_LISTED), `Y ${unique.length - MAX_LISTED} problema(s) más.`];
}
