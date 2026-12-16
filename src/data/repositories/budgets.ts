/** Presupuestos: crear, editar y eliminar. No mueven dinero: solo comparan lo gastado. */
import { db as defaultDb, type FinanzasDB } from '../db';
import { writeAtomically } from '../database-service';
import type { Budget, Id } from '$domain/types';
import { validateBudget, type BudgetInput } from '$domain/budgets/budgets';
import { ValidationError } from '$domain/validation/errors';
import { newId } from '$shared/ids';

function toBudget(id: Id, v: BudgetInput): Budget {
  return {
    id,
    name: v.name,
    period: v.period,
    startDate: v.startDate,
    ...(v.endDate ? { endDate: v.endDate } : {}),
    categoryIds: v.categoryIds,
    amount: v.amount,
    alertThresholds: v.alertThresholds,
  };
}

export async function createBudget(input: BudgetInput, db: FinanzasDB = defaultDb): Promise<Id> {
  const id = newId();
  await writeAtomically(
    ['budgets', 'categories'],
    {
      action: 'create',
      entity: 'budget',
      entityId: id,
      summary: `Presupuesto creado: ${String(input.name).trim()}`,
    },
    async () => {
      const result = validateBudget(input, { categories: await db.categories.toArray() });
      if (!result.ok) throw new ValidationError(result.errors);
      await db.budgets.add(toBudget(id, result.value));
    },
    db,
  );
  return id;
}

export async function updateBudget(
  id: Id,
  input: BudgetInput,
  db: FinanzasDB = defaultDb,
): Promise<void> {
  await writeAtomically(
    ['budgets', 'categories'],
    {
      action: 'update',
      entity: 'budget',
      entityId: id,
      summary: `Presupuesto editado: ${String(input.name).trim()}`,
    },
    async () => {
      if (!(await db.budgets.get(id)))
        throw new ValidationError({ form: 'El presupuesto ya no existe.' });
      const result = validateBudget(input, { categories: await db.categories.toArray() });
      if (!result.ok) throw new ValidationError(result.errors);
      await db.budgets.put(toBudget(id, result.value));
    },
    db,
  );
}

export async function deleteBudget(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['budgets'],
    { action: 'delete', entity: 'budget', entityId: id, summary: 'Presupuesto eliminado' },
    async () => {
      await db.budgets.delete(id);
    },
    db,
  );
}
