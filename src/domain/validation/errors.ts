/** Errores de validación con un mensaje por campo, listos para mostrar en el formulario. */

export type FieldErrors = Record<string, string>;

export class ValidationError extends Error {
  override name = 'ValidationError';
  constructor(public readonly fields: FieldErrors) {
    super(Object.values(fields)[0] ?? 'Datos inválidos');
  }
}

/** Primer mensaje de Zod por campo (el campo es la primera parte de la ruta). */
export function zodFieldErrors(error: {
  issues: readonly { path: readonly PropertyKey[]; message: string }[];
}): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

export type Result<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };
