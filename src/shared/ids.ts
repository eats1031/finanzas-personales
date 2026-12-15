import type { Id, Timestamp } from '$domain/types';

/** Identificador único (UUID v4) generado por el navegador. */
export function newId(): Id {
  return crypto.randomUUID();
}

export function nowTimestamp(now: Date = new Date()): Timestamp {
  return now.toISOString();
}
