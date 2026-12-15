/** Categorías personalizables (Fase 2). */
import { z } from 'zod/mini';
import type { Category, CategoryNature } from '../types';
import { zodFieldErrors, type Result } from '../validation/errors';

export const NATURE_LABELS: Record<CategoryNature, string> = {
  fixed: 'Fijo',
  variable: 'Variable',
  occasional: 'Ocasional',
};

export interface CategoryInput {
  name: string;
  type: 'income' | 'expense';
  nature?: CategoryNature;
}

const schema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Escribe un nombre.'),
      z.maxLength(30, 'Máximo 30 caracteres.'),
    ),
  type: z.enum(['income', 'expense'], { error: 'Elige si es de ingreso o de gasto.' }),
  nature: z.optional(z.enum(['fixed', 'variable', 'occasional'])),
});

export function validateCategory(
  input: CategoryInput,
  ctx: { existing: readonly Category[]; editingId?: string },
): Result<CategoryInput> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: zodFieldErrors(parsed.error) };
  const value = parsed.data;
  const clash = ctx.existing.some(
    (c) =>
      c.id !== ctx.editingId &&
      c.type === value.type &&
      !c.archived &&
      c.name.trim().toLocaleLowerCase('es') === value.name.toLocaleLowerCase('es'),
  );
  if (clash) return { ok: false, errors: { name: 'Ya existe una categoría con ese nombre.' } };
  return { ok: true, value };
}

/** Categorías que se pueden elegir en un formulario, en su orden. */
export function selectableCategories(
  categories: readonly Category[],
  type: 'income' | 'expense',
): Category[] {
  return categories
    .filter((c) => c.type === type && !c.archived)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'es'));
}
