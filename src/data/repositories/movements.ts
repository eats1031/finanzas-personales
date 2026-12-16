/**
 * Movimientos: registrar, editar, eliminar y ajustar saldos.
 * Cada operación valida dentro de la misma transacción de IndexedDB en la que escribe:
 * o se guarda la cabecera con todos sus asientos y la auditoría, o no se guarda nada.
 */
import { db as defaultDb, type FinanzasDB } from '../db';
import { writeAtomically } from '../database-service';
import { currentBalance, loadMovementContext } from './context';
import type { Id, InstallmentPlan, Transaction } from '$domain/types';
import { installmentSchedule } from '$domain/cards/cards';
import {
  buildPostings,
  isPhase2Kind,
  movementFromLedger,
  validateMovement,
  MOVEMENT_KIND_LABELS,
  type MovementInput,
  type MovementKind,
} from '$domain/operations/movements';
import { ValidationError } from '$domain/validation/errors';
import { formatCOP, isCents } from '$domain/money/money';
import { todayInBogota, type ISODate } from '$domain/dates/dates';
import { newId, nowTimestamp } from '$shared/ids';

export const MOVEMENT_STORES = [
  'transactions',
  'postings',
  'accounts',
  'categories',
  'installmentPlans',
  'cardDetails',
] as const;
const STORES = [...MOVEMENT_STORES, 'goalContributions'] as const;

/** Plan de cuotas de una compra diferida (más de una cuota). */
async function savePlan(db: FinanzasDB, txId: Id, v: MovementInput): Promise<Id | undefined> {
  await db.installmentPlans.where('transactionId').equals(txId).delete();
  if (v.kind !== 'card_purchase' || (v.installments ?? 1) <= 1) return undefined;
  const card = await db.cardDetails.get(v.accountId);
  if (!card) throw new ValidationError({ accountId: 'Faltan los datos de la tarjeta.' });
  const plan: InstallmentPlan = {
    id: newId(),
    transactionId: txId,
    installments: v.installments!,
    schedule: installmentSchedule(v.date, v.amount, v.installments!, card.statementDay),
  };
  await db.installmentPlans.add(plan);
  return plan.id;
}

/** Aporte o retiro de una meta que se registró con esta transferencia, si lo hay. */
export async function linkedContribution(db: FinanzasDB, transactionId: Id) {
  return db.goalContributions.filter((c) => c.transactionId === transactionId).first();
}

/** Resumen para la auditoría. No debe fallar con datos inválidos: la validación va después. */
function auditSummary(input: MovementInput): string {
  const label = MOVEMENT_KIND_LABELS[input.kind] ?? 'Movimiento';
  const amount = isCents(input.amount) ? formatCOP(input.amount) : 'valor inválido';
  return `${label} ${amount} · ${String(input.date)}`;
}

/**
 * Valida y escribe un movimiento nuevo. Debe llamarse dentro de una transacción de escritura que
 * incluya MOVEMENT_STORES; la usan también los programados y los aportes a metas.
 */
export async function insertMovement(
  db: FinanzasDB,
  id: Id,
  input: MovementInput,
  extra: Pick<Transaction, 'recurrenceId' | 'occurrenceDate'> = {},
): Promise<MovementInput> {
  const ctx = await loadMovementContext(db);
  const result = validateMovement(input, ctx);
  if (!result.ok) throw new ValidationError(result.errors);
  const v = result.value;
  const now = nowTimestamp();
  const tx: Transaction = {
    id,
    date: v.date,
    kind: v.kind,
    status: 'executed',
    description: v.description,
    ...(v.notes ? { notes: v.notes } : {}),
    ...(v.paymentMethod ? { paymentMethod: v.paymentMethod } : {}),
    ...(v.extraPayment ? { extraPayment: true } : {}),
    ...(extra.recurrenceId ? { recurrenceId: extra.recurrenceId } : {}),
    ...(extra.occurrenceDate ? { occurrenceDate: extra.occurrenceDate } : {}),
    createdAt: now,
    updatedAt: now,
  };
  const planId = await savePlan(db, id, v);
  if (planId) tx.installmentPlanId = planId;
  await db.transactions.add(tx);
  await db.postings.bulkAdd(buildPostings(v, id, ctx.adjustmentCategoryId, newId));
  return v;
}

export async function createMovement(
  input: MovementInput,
  db: FinanzasDB = defaultDb,
): Promise<Id> {
  const id = newId();
  await writeAtomically(
    [...MOVEMENT_STORES],
    { action: 'create', entity: 'transaction', entityId: id, summary: auditSummary(input) },
    () => insertMovement(db, id, input),
    db,
  );
  return id;
}

/** Editar reemplaza la cabecera y TODOS los asientos; saldos y estadísticas se recalculan solos. */
export async function updateMovement(
  id: Id,
  input: MovementInput,
  db: FinanzasDB = defaultDb,
): Promise<void> {
  await writeAtomically(
    [...STORES],
    { action: 'update', entity: 'transaction', entityId: id, summary: auditSummary(input) },
    async () => {
      const current = await db.transactions.get(id);
      if (!current) throw new ValidationError({ form: 'El movimiento ya no existe.' });
      if (!isPhase2Kind(current.kind)) {
        throw new ValidationError({ form: 'Este tipo de movimiento no se puede editar aquí.' });
      }
      if (await linkedContribution(db, id)) {
        throw new ValidationError({
          form: 'Es un aporte o retiro de una meta: elimínalo y regístralo de nuevo desde la meta.',
        });
      }
      const ctx = await loadMovementContext(db);
      const result = validateMovement(input, ctx);
      if (!result.ok) throw new ValidationError(result.errors);
      const v = result.value;
      const tx: Transaction = {
        id,
        date: v.date,
        kind: v.kind,
        status: current.status,
        description: v.description,
        ...(v.notes ? { notes: v.notes } : {}),
        ...(v.paymentMethod ? { paymentMethod: v.paymentMethod } : {}),
        ...(v.extraPayment ? { extraPayment: true } : {}),
        ...(current.recurrenceId ? { recurrenceId: current.recurrenceId } : {}),
        ...(current.occurrenceDate ? { occurrenceDate: current.occurrenceDate } : {}),
        createdAt: current.createdAt,
        updatedAt: nowTimestamp(),
      };
      const planId = await savePlan(db, id, v);
      if (planId) tx.installmentPlanId = planId;
      await db.postings.where('transactionId').equals(id).delete();
      await db.transactions.put(tx);
      await db.postings.bulkAdd(buildPostings(v, id, ctx.adjustmentCategoryId, newId));
    },
    db,
  );
}

export async function deleteMovement(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['transactions', 'postings', 'installmentPlans', 'goalContributions'],
    { action: 'delete', entity: 'transaction', entityId: id, summary: 'Movimiento eliminado' },
    async () => {
      const current = await db.transactions.get(id);
      if (!current) throw new ValidationError({ form: 'El movimiento ya no existe.' });
      // Si era la transferencia de un aporte a una meta, el aporte también se va.
      const contribution = await linkedContribution(db, id);
      if (contribution) {
        const all = await db.goalContributions
          .where('goalId')
          .equals(contribution.goalId)
          .toArray();
        const after = all.reduce((s, c) => (c.id === contribution.id ? s : s + c.amount), 0);
        if (after < 0) {
          throw new ValidationError({
            form: 'Es un aporte a una meta con retiros posteriores: elimina primero esos retiros.',
          });
        }
        await db.goalContributions.delete(contribution.id);
      }
      await db.installmentPlans.where('transactionId').equals(id).delete();
      await db.postings.where('transactionId').equals(id).delete();
      await db.transactions.delete(id);
    },
    db,
  );
}

/** Datos de un movimiento guardado para editarlo o duplicarlo. */
export async function loadMovementInput(
  id: Id,
  db: FinanzasDB = defaultDb,
): Promise<MovementInput | null> {
  const tx = await db.transactions.get(id);
  if (!tx || !isPhase2Kind(tx.kind)) return null;
  const postings = await db.postings.where('transactionId').equals(id).toArray();
  const plan = await db.installmentPlans.where('transactionId').equals(id).first();
  return movementFromLedger(tx, postings, plan);
}

/**
 * Ajuste de saldo: el usuario dice cuánto hay realmente en la cuenta y se registra la diferencia
 * como un movimiento identificable (nunca se cambia el saldo a mano).
 */
export async function adjustBalanceTo(
  accountId: Id,
  realBalance: number,
  options: { date?: ISODate; notes?: string } = {},
  db: FinanzasDB = defaultDb,
): Promise<Id> {
  const date = options.date ?? todayInBogota();
  const balance = await currentBalance(db, accountId, date);
  const delta = realBalance - balance;
  if (delta === 0)
    throw new ValidationError({ amount: 'El saldo ya es ese: no hay nada que ajustar.' });
  return createMovement(
    {
      kind: 'adjustment',
      date,
      amount: delta,
      description: 'Ajuste de saldo',
      accountId,
      ...(options.notes ? { notes: options.notes } : {}),
    },
    db,
  );
}

/** Cuenta y categoría del último movimiento de un tipo, para proponerlas en el formulario. */
export async function lastUsedFor(
  kind: MovementKind,
  db: FinanzasDB = defaultDb,
): Promise<{ accountId?: Id; toAccountId?: Id; categoryId?: Id }> {
  const last = await db.transactions
    .where('kind')
    .equals(kind)
    .sortBy('createdAt')
    .then((list) => list.at(-1));
  if (!last) return {};
  const input = movementFromLedger(
    last,
    await db.postings.where('transactionId').equals(last.id).toArray(),
  );
  return {
    accountId: input.accountId,
    ...(input.toAccountId ? { toAccountId: input.toAccountId } : {}),
    ...(input.categoryId ? { categoryId: input.categoryId } : {}),
  };
}
