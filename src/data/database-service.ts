/**
 * Apertura de la base de datos con errores traducidos a mensajes claros,
 * y escrituras atómicas con registro de auditoría.
 */
import type { AuditEntry } from '$domain/types';
import { db as defaultDb, SCHEMA_VERSION, type FinanzasDB, type StoreName } from './db';
import { newId, nowTimestamp } from '$shared/ids';

export type DbErrorKind = 'unavailable' | 'version' | 'quota' | 'blocked' | 'unknown';

export type DbStatus =
  | { state: 'ready'; schemaVersion: number }
  | { state: 'error'; kind: DbErrorKind; message: string; detail: string };

const MESSAGES: Record<DbErrorKind, string> = {
  unavailable:
    'Este navegador no permite guardar datos. Si estás en navegación privada, ábrela en una ventana normal o instala la app.',
  version:
    'Los datos guardados son de una versión más nueva de la app. Recarga la página para obtener la última versión.',
  quota:
    'No hay espacio suficiente en el dispositivo para guardar datos. Libera espacio e intenta de nuevo.',
  blocked:
    'La app está abierta en otra pestaña con una versión distinta. Cierra las demás pestañas y recarga.',
  unknown:
    'No se pudo abrir la base de datos local. Recarga la app; tus datos no se han modificado.',
};

export function classifyDbError(error: unknown): DbErrorKind {
  const name = error instanceof Error ? error.name : '';
  // Dexie envuelve el error nativo en `inner` (por ejemplo, OpenFailedError → VersionError).
  const innerError = (error as { inner?: unknown } | null)?.inner;
  const inner = innerError instanceof Error ? innerError.name : '';
  const names = [name, inner];
  if (names.includes('MissingAPIError') || names.includes('InvalidStateError'))
    return 'unavailable';
  if (names.includes('VersionError')) return 'version';
  if (names.includes('QuotaExceededError')) return 'quota';
  if (names.includes('DatabaseClosedError') && /blocked/i.test(String(error))) return 'blocked';
  return 'unknown';
}

export class NewerSchemaError extends Error {
  override name = 'VersionError';
}

export async function openDatabase(database: FinanzasDB = defaultDb): Promise<DbStatus> {
  try {
    await database.open();
    const entry = await database.meta.get('schemaVersion');
    const stored = Number(entry?.value ?? SCHEMA_VERSION);
    // Una versión vieja de la app (en caché) nunca debe escribir sobre datos de un esquema más nuevo.
    if (stored > SCHEMA_VERSION) {
      database.close();
      throw new NewerSchemaError(
        `Esquema guardado v${stored}; esta versión de la app solo conoce hasta v${SCHEMA_VERSION}.`,
      );
    }
    return { state: 'ready', schemaVersion: stored };
  } catch (error) {
    const kind = classifyDbError(error);
    return {
      state: 'error',
      kind,
      message: MESSAGES[kind],
      detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    };
  }
}

/**
 * Ejecuta varias escrituras en una sola transacción de IndexedDB.
 * Si cualquier paso falla, no se guarda nada (todo o nada) y el error se propaga.
 * Cada llamada deja una entrada en el registro de auditoría dentro de la misma transacción.
 */
export async function writeAtomically<T>(
  stores: StoreName[],
  audit: Omit<AuditEntry, 'id' | 'at'>,
  work: () => Promise<T>,
  database: FinanzasDB = defaultDb,
): Promise<T> {
  const tables = [...new Set<StoreName>([...stores, 'auditLog'])].map((s) => database.table(s));
  return database.transaction('rw', tables, async () => {
    const result = await work();
    await database.auditLog.add({ id: newId(), at: nowTimestamp(), ...audit });
    return result;
  });
}

export async function getLastBackupAt(database: FinanzasDB = defaultDb): Promise<string | null> {
  const entry = await database.meta.get('lastBackupAt');
  return typeof entry?.value === 'string' ? entry.value : null;
}
