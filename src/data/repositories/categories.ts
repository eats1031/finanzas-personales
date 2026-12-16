/** Categorías personalizables: crear, editar, archivar y eliminar las que no se usan. */
import { db as defaultDb, type FinanzasDB } from '../db';
import { writeAtomically } from '../database-service';
import type { Category, Id } from '$domain/types';
import { validateCategory, type CategoryInput } from '$domain/categories/categories';
import { ValidationError } from '$domain/validation/errors';
import { newId } from '$shared/ids';

export async function createCategory(
  input: CategoryInput,
  db: FinanzasDB = defaultDb,
): Promise<Id> {
  const id = newId();
  await writeAtomically(
    ['categories'],
    {
      action: 'create',
      entity: 'category',
      entityId: id,
      summary: `Categoría creada: ${input.name.trim()}`,
    },
    async () => {
      const existing = await db.categories.toArray();
      const result = validateCategory(input, { existing });
      if (!result.ok) throw new ValidationError(result.errors);
      const order = existing.reduce((max, c) => Math.max(max, c.order), -1) + 1;
      await db.categories.add({
        id,
        name: result.value.name,
        type: result.value.type,
        ...(result.value.nature ? { nature: result.value.nature } : {}),
        archived: false,
        order,
      } satisfies Category);
    },
    db,
  );
  return id;
}

export async function updateCategory(
  id: Id,
  input: CategoryInput,
  db: FinanzasDB = defaultDb,
): Promise<void> {
  await writeAtomically(
    ['categories'],
    {
      action: 'update',
      entity: 'category',
      entityId: id,
      summary: `Categoría editada: ${input.name.trim()}`,
    },
    async () => {
      const current = await db.categories.get(id);
      if (!current) throw new ValidationError({ form: 'La categoría ya no existe.' });
      if (current.type === 'neutral')
        throw new ValidationError({ form: 'Esta categoría es del sistema.' });
      if (current.type !== input.type)
        throw new ValidationError({ type: 'No se puede cambiar el tipo.' });
      const existing = await db.categories.toArray();
      const result = validateCategory(input, { existing, editingId: id });
      if (!result.ok) throw new ValidationError(result.errors);
      const updated: Category = { ...current, name: result.value.name };
      if (result.value.nature) updated.nature = result.value.nature;
      else delete updated.nature;
      await db.categories.put(updated);
    },
    db,
  );
}

export async function setCategoryArchived(id: Id, archived: boolean, db: FinanzasDB = defaultDb) {
  await writeAtomically(
    ['categories'],
    {
      action: 'update',
      entity: 'category',
      entityId: id,
      summary: archived ? 'Categoría archivada' : 'Categoría reactivada',
    },
    async () => {
      const current = await db.categories.get(id);
      if (!current) throw new ValidationError({ form: 'La categoría ya no existe.' });
      if (current.type === 'neutral')
        throw new ValidationError({ form: 'Esta categoría es del sistema.' });
      if (!archived) {
        const clash = (await db.categories.toArray()).some(
          (c) =>
            c.id !== id &&
            c.type === current.type &&
            !c.archived &&
            c.name.toLocaleLowerCase('es') === current.name.toLocaleLowerCase('es'),
        );
        if (clash)
          throw new ValidationError({ form: 'Ya hay una categoría activa con ese nombre.' });
      }
      await db.categories.update(id, { archived });
    },
    db,
  );
}

/** Solo se eliminan categorías sin movimientos; las usadas se archivan para conservar el historial. */
export async function deleteCategory(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['categories', 'postings', 'budgets', 'recurrences'],
    { action: 'delete', entity: 'category', entityId: id, summary: 'Categoría eliminada' },
    async () => {
      const current = await db.categories.get(id);
      if (!current) return;
      if (current.type === 'neutral')
        throw new ValidationError({ form: 'Esta categoría es del sistema.' });
      const used = await db.postings.where('categoryId').equals(id).count();
      if (used > 0) {
        throw new ValidationError({
          form: 'Esta categoría tiene movimientos: no se puede eliminar. Puedes archivarla.',
        });
      }
      const inBudget = (await db.budgets.toArray()).some((b) => b.categoryIds.includes(id));
      if (inBudget) {
        throw new ValidationError({
          form: 'Esta categoría está en un presupuesto: quítala del presupuesto o archívala.',
        });
      }
      const inRecurrence = (await db.recurrences.toArray()).some(
        (r) => r.template.categoryId === id,
      );
      if (inRecurrence) {
        throw new ValidationError({
          form: 'Esta categoría está en un movimiento programado o una suscripción: cámbiala allí o archívala.',
        });
      }
      await db.categories.delete(id);
    },
    db,
  );
}
