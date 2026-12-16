/**
 * Restaurar una copia y borrar todos los datos (Fase 6).
 *
 * Restaurar REEMPLAZA todo (decisión aprobada): en una sola transacción se vacían los almacenes y
 * se escriben los datos de la copia. Si algo falla, IndexedDB deshace la transacción y los datos
 * del teléfono quedan como estaban. Antes de reemplazar se guarda una copia automática de lo
 * actual en una base aparte, para poder deshacer la restauración.
 */
import Dexie, { type Table } from 'dexie';
import {
  db as defaultDb,
  SCHEMA_VERSION,
  STORE_NAMES,
  seedDatabase,
  type FinanzasDB,
  type StoreName,
} from '$data/db';
import { checkIntegrity, type IntegrityReport } from '$data/integrity';
import type { AuditEntry, MetaEntry } from '$domain/types';
import { formatDateCO, todayInBogota } from '$domain/dates/dates';
import { newId, nowTimestamp } from '$shared/ids';
import { buildBackup, type BackupFile } from './export';
import { validateBackup } from './validate';

// ── Copia automática para deshacer ───────────────────────────────────────────

export const UNDO_DB_NAME = 'finanzas-personales-deshacer';

interface UndoSnapshot {
  id: 'last';
  createdAt: string;
  /** La copia completa de los datos que había antes de restaurar, en JSON. */
  json: string;
}

class UndoDB extends Dexie {
  snapshots!: Table<UndoSnapshot, string>;
  constructor(name: string) {
    super(name);
    this.version(1).stores({ snapshots: 'id' });
  }
}

const undoDbs = new Map<string, UndoDB>();
/** Base para deshacer, una por base principal (las pruebas usan bases con otros nombres). */
function undoDbFor(db: FinanzasDB): UndoDB {
  const name = db.name === 'finanzas-personales' ? UNDO_DB_NAME : `${db.name}-deshacer`;
  let u = undoDbs.get(name);
  if (!u) {
    u = new UndoDB(name);
    undoDbs.set(name, u);
  }
  return u;
}

export async function undoInfo(db: FinanzasDB = defaultDb): Promise<{ createdAt: string } | null> {
  try {
    const snap = await undoDbFor(db).snapshots.get('last');
    return snap ? { createdAt: snap.createdAt } : null;
  } catch {
    return null;
  }
}

async function clearUndo(db: FinanzasDB): Promise<void> {
  try {
    await undoDbFor(db).snapshots.clear();
  } catch {
    /* si no se puede abrir la base de deshacer, no hay nada que borrar */
  }
}

// ── Restaurar ────────────────────────────────────────────────────────────────

const RESTORED_STORES = STORE_NAMES.filter((s) => s !== 'meta' && s !== 'auditLog');

export interface RestoreResult {
  counts: Record<StoreName, number>;
  integrity: IntegrityReport;
}

export class RestoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RestoreError';
  }
}

/**
 * Reemplaza todos los datos por los de `backup` (ya validada con `validateBackup`).
 * `keepUndo` guarda antes una copia de lo actual para poder deshacer.
 */
export async function restoreBackup(
  backup: BackupFile,
  db: FinanzasDB = defaultDb,
  options: { keepUndo?: boolean; appVersion?: string; preferences?: unknown } = {},
): Promise<RestoreResult> {
  if (backup.schemaVersion !== SCHEMA_VERSION) {
    throw new RestoreError('La copia no está en el formato actual. Valídala antes de restaurar.');
  }
  if (options.keepUndo !== false) {
    const current = await buildBackup(db, {
      appVersion: options.appVersion ?? 'desconocida',
      ...(options.preferences !== undefined ? { preferences: options.preferences } : {}),
    });
    await undoDbFor(db).snapshots.put({
      id: 'last',
      createdAt: nowTimestamp(),
      json: JSON.stringify(current),
    });
  }

  const now = nowTimestamp();
  await db.transaction(
    'rw',
    STORE_NAMES.map((s) => db.table(s)),
    async () => {
      // Lo propio de este teléfono se conserva: su identificador y su fecha de creación.
      const installId = (await db.meta.get('installId'))?.value ?? newId();
      const createdAt = (await db.meta.get('createdAt'))?.value ?? now;
      for (const store of STORE_NAMES) await db.table(store).clear();
      for (const store of RESTORED_STORES) {
        const rows = backup.data[store];
        if (rows.length) await db.table(store).bulkAdd(rows);
      }
      await db.meta.bulkAdd([
        { key: 'schemaVersion', value: SCHEMA_VERSION },
        { key: 'installId', value: installId },
        { key: 'createdAt', value: createdAt },
        // Lo restaurado ya está respaldado en el archivo que se usó.
        { key: 'lastBackupAt', value: backup.exportedAt },
        { key: 'restoredAt', value: now },
      ] satisfies MetaEntry[]);
      const audit = backup.data.auditLog as AuditEntry[];
      if (audit.length) await db.auditLog.bulkAdd(audit);
      await db.auditLog.add({
        id: newId(),
        at: now,
        action: 'restore',
        entity: 'backup',
        entityId: backup.checksum,
        summary: `Copia del ${formatDateCO(todayInBogota(new Date(backup.exportedAt)))} restaurada`,
      });
    },
  );

  // Verificación después de escribir: mismos conteos y datos consistentes.
  const counts = {} as Record<StoreName, number>;
  for (const store of STORE_NAMES) counts[store] = await db.table(store).count();
  for (const store of RESTORED_STORES) {
    if (counts[store] !== backup.data[store].length) {
      throw new RestoreError(`La restauración no quedó completa (${store}).`);
    }
  }
  return { counts, integrity: await checkIntegrity(db) };
}

/** Vuelve a dejar los datos que había antes de la última restauración. */
export async function undoLastRestore(
  db: FinanzasDB = defaultDb,
  today = todayInBogota(),
): Promise<RestoreResult> {
  const snap = await undoDbFor(db).snapshots.get('last');
  if (!snap) throw new RestoreError('No hay una restauración para deshacer.');
  const checked = await validateBackup(JSON.parse(snap.json), today);
  if (!checked.ok) throw new RestoreError('La copia automática no es válida.');
  const result = await restoreBackup(checked.backup, db, { keepUndo: false });
  await clearUndo(db);
  return result;
}

/**
 * Borra todos los datos del teléfono y deja la app como recién instalada (con las categorías
 * por defecto). También borra la copia automática para deshacer. Las preferencias de
 * apariencia (tema, ocultar valores) se conservan: no son datos financieros.
 */
export async function resetAllData(db: FinanzasDB = defaultDb): Promise<void> {
  await db.transaction(
    'rw',
    STORE_NAMES.map((s) => db.table(s)),
    async () => {
      for (const store of STORE_NAMES) await db.table(store).clear();
      await seedDatabase({ table: (name: string) => db.table(name) });
    },
  );
  await clearUndo(db);
}

/** Para pruebas: borra la base de deshacer asociada. */
export async function deleteUndoDatabase(db: FinanzasDB): Promise<void> {
  const u = undoDbFor(db);
  undoDbs.delete(u.name);
  await u.delete();
}
