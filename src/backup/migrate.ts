/**
 * Migración de copias antiguas al formato actual (Fase 6).
 *
 * Cada cambio futuro del esquema (v1 → v2…) agrega aquí un paso puro que transforma los datos
 * de una versión a la siguiente, con su prueba. Hoy solo existe la v1, así que no hay pasos:
 * una copia v1 se usa tal cual. Una copia más nueva que la app se rechaza antes de llegar aquí.
 */
import { SCHEMA_VERSION } from '$data/db';
import type { BackupFile } from './export';

type Step = (data: BackupFile['data']) => BackupFile['data'];

/** STEPS[n] convierte datos de la versión n a la n + 1. */
const STEPS: Record<number, Step> = {};

export function migrateBackup(backup: BackupFile): BackupFile {
  let data = backup.data;
  for (let v = backup.schemaVersion; v < SCHEMA_VERSION; v++) {
    const step = STEPS[v];
    if (!step) throw new Error(`No hay migración de la versión ${v} a la ${v + 1}.`);
    data = step(data);
  }
  return { ...backup, schemaVersion: SCHEMA_VERSION, data };
}
