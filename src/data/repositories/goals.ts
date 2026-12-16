/**
 * Metas de ahorro y sus aportes (Fase 4). Un aporte o retiro con "otra cuenta" en una meta con
 * cuenta propia registra además la transferencia real, en la misma transacción.
 */
import { db as defaultDb, type FinanzasDB } from '../db';
import { writeAtomically } from '../database-service';
import { insertMovement, MOVEMENT_STORES } from './movements';
import type { Goal, GoalContribution, Id } from '$domain/types';
import {
  validateContribution,
  validateGoal,
  type ContributionInput,
  type GoalInput,
} from '$domain/goals/goals';
import { ValidationError } from '$domain/validation/errors';
import { formatCOP, isCents } from '$domain/money/money';
import { todayInBogota, type ISODate } from '$domain/dates/dates';
import { newId } from '$shared/ids';

const GOAL_STORES = ['goals', 'accounts'] as const;

function name(input: GoalInput): string {
  return String(input.name ?? '').trim();
}

export async function createGoal(
  input: GoalInput,
  db: FinanzasDB = defaultDb,
  today: ISODate = todayInBogota(),
): Promise<Id> {
  const id = newId();
  await writeAtomically(
    [...GOAL_STORES],
    { action: 'create', entity: 'goal', entityId: id, summary: `Meta creada: ${name(input)}` },
    async () => {
      const result = validateGoal(input, {
        accounts: await db.accounts.toArray(),
        today,
        creating: true,
      });
      if (!result.ok) throw new ValidationError(result.errors);
      const goal: Goal = { id, ...result.value, status: 'active' };
      await db.goals.add(goal);
    },
    db,
  );
  return id;
}

export async function updateGoal(
  id: Id,
  input: GoalInput,
  db: FinanzasDB = defaultDb,
  today: ISODate = todayInBogota(),
): Promise<void> {
  await writeAtomically(
    [...GOAL_STORES, 'goalContributions'],
    { action: 'update', entity: 'goal', entityId: id, summary: `Meta editada: ${name(input)}` },
    async () => {
      const current = await db.goals.get(id);
      if (!current) throw new ValidationError({ form: 'La meta ya no existe.' });
      const result = validateGoal(input, {
        accounts: await db.accounts.toArray(),
        today,
        creating: false,
      });
      if (!result.ok) throw new ValidationError(result.errors);
      // Quitar o cambiar la cuenta propia dejaría transferencias de aportes sin su cuenta.
      const linked = await db.goalContributions
        .where('goalId')
        .equals(id)
        .filter((c) => !!c.transactionId)
        .count();
      if (linked && result.value.accountId !== current.accountId) {
        throw new ValidationError({
          accountId: 'La meta ya tiene aportes con transferencia: no se puede cambiar su cuenta.',
        });
      }
      await db.goals.put({ id, ...result.value, status: current.status });
    },
    db,
  );
}

export async function setGoalStatus(
  id: Id,
  status: Goal['status'],
  db: FinanzasDB = defaultDb,
): Promise<void> {
  const labels: Record<Goal['status'], string> = {
    active: 'Meta reactivada',
    paused: 'Meta en pausa',
    completed: 'Meta cumplida',
    cancelled: 'Meta cancelada',
  };
  await writeAtomically(
    ['goals'],
    { action: 'update', entity: 'goal', entityId: id, summary: labels[status] },
    async () => {
      const current = await db.goals.get(id);
      if (!current) throw new ValidationError({ form: 'La meta ya no existe.' });
      await db.goals.put({ ...current, status });
    },
    db,
  );
}

/**
 * Eliminar una meta borra sus aportes. Las transferencias reales que se hicieron con ellos se
 * conservan como movimientos normales: el dinero sí se movió.
 */
export async function deleteGoal(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['goals', 'goalContributions'],
    { action: 'delete', entity: 'goal', entityId: id, summary: 'Meta eliminada' },
    async () => {
      if (!(await db.goals.get(id))) throw new ValidationError({ form: 'La meta ya no existe.' });
      await db.goalContributions.where('goalId').equals(id).delete();
      await db.goals.delete(id);
    },
    db,
  );
}

export async function addContribution(
  input: ContributionInput,
  db: FinanzasDB = defaultDb,
  today: ISODate = todayInBogota(),
): Promise<Id> {
  const id = newId();
  const amount = isCents(input.amount) ? formatCOP(input.amount) : 'valor inválido';
  await writeAtomically(
    [...MOVEMENT_STORES, 'goals', 'goalContributions'],
    {
      action: 'create',
      entity: 'goalContribution',
      entityId: id,
      summary: `${input.type === 'withdrawal' ? 'Retiro de' : 'Aporte a'} meta ${amount}`,
    },
    async () => {
      const goal = await db.goals.get(input.goalId);
      const result = validateContribution(input, {
        goal,
        accounts: await db.accounts.toArray(),
        contributions: await db.goalContributions.where('goalId').equals(input.goalId).toArray(),
        today,
      });
      if (!result.ok) throw new ValidationError(result.errors);
      const v = result.value;
      const contribution: GoalContribution = {
        id,
        goalId: v.goalId,
        date: v.date,
        amount: v.type === 'withdrawal' ? -v.amount : v.amount,
      };
      if (v.otherAccountId && goal?.accountId) {
        const txId = newId();
        const deposit = v.type === 'deposit';
        await insertMovement(db, txId, {
          kind: 'transfer',
          date: v.date,
          amount: v.amount,
          description: `${deposit ? 'Aporte a' : 'Retiro de'} ${goal.name}`,
          accountId: deposit ? v.otherAccountId : goal.accountId,
          toAccountId: deposit ? goal.accountId : v.otherAccountId,
        });
        contribution.transactionId = txId;
      }
      await db.goalContributions.add(contribution);
    },
    db,
  );
  return id;
}

/** Elimina un aporte o retiro y, si la tuvo, su transferencia. */
export async function deleteContribution(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['goalContributions', 'transactions', 'postings', 'installmentPlans', 'goals'],
    { action: 'delete', entity: 'goalContribution', entityId: id, summary: 'Aporte eliminado' },
    async () => {
      const current = await db.goalContributions.get(id);
      if (!current) throw new ValidationError({ form: 'El aporte ya no existe.' });
      if (current.amount > 0) {
        // Quitar un aporte no puede dejar la meta en negativo (habría retiros sin respaldo).
        const all = await db.goalContributions.where('goalId').equals(current.goalId).toArray();
        const after = all.reduce((s, c) => (c.id === id ? s : s + c.amount), 0);
        if (after < 0) {
          throw new ValidationError({
            form: 'Hay retiros que dependen de este aporte: elimínalos primero.',
          });
        }
      }
      if (current.transactionId) {
        await db.postings.where('transactionId').equals(current.transactionId).delete();
        await db.transactions.delete(current.transactionId);
      }
      await db.goalContributions.delete(id);
    },
    db,
  );
}
