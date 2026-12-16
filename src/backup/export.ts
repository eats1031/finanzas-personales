/**
 * Exportación (Fase 2): un archivo JSON con TODOS los datos, suficiente para reconstruir el
 * estado de la app. Validación, restauración, migración y cifrado: src/backup (Fase 6).
 *
 * El archivo incluye una huella SHA-256 de los datos para detectar archivos dañados o editados.
 */
import {
  db as defaultDb,
  SCHEMA_VERSION,
  STORE_NAMES,
  type FinanzasDB,
  type StoreName,
} from '$data/db';
import { todayInBogota, TIME_ZONE } from '$domain/dates/dates';
import { nowTimestamp } from '$shared/ids';

export const BACKUP_FORMAT = 'finanzas-personales.respaldo';
export const BACKUP_FORMAT_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  timeZone: string;
  counts: Record<StoreName, number>;
  /** "sha256-<hex>" de `JSON.stringify(data)`. */
  checksum: string;
  data: Record<StoreName, unknown[]>;
  /** Preferencias de apariencia y privacidad (no son datos financieros). */
  preferences?: unknown;
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sortKey(record: unknown): string {
  const r = record as { id?: string; key?: string; accountId?: string };
  return r.id ?? r.key ?? r.accountId ?? '';
}

/** Datos en orden estable (almacenes y registros ordenados) para que la huella sea reproducible. */
export async function readAllData(
  db: FinanzasDB = defaultDb,
): Promise<Record<StoreName, unknown[]>> {
  const data = {} as Record<StoreName, unknown[]>;
  await db.transaction(
    'r',
    STORE_NAMES.map((s) => db.table(s)),
    async () => {
      for (const store of [...STORE_NAMES].sort()) {
        const rows = await db.table(store).toArray();
        data[store] = rows.sort((a, b) =>
          sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0,
        );
      }
    },
  );
  return data;
}

export async function checksumOf(data: Record<StoreName, unknown[]>): Promise<string> {
  return `sha256-${await sha256Hex(JSON.stringify(data))}`;
}

export async function buildBackup(
  db: FinanzasDB = defaultDb,
  options: { appVersion?: string; preferences?: unknown } = {},
): Promise<BackupFile> {
  const data = await readAllData(db);
  const counts = Object.fromEntries(STORE_NAMES.map((s) => [s, data[s].length])) as Record<
    StoreName,
    number
  >;
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appVersion: options.appVersion ?? 'desconocida',
    exportedAt: nowTimestamp(),
    timeZone: TIME_ZONE,
    counts,
    checksum: await checksumOf(data),
    data,
    ...(options.preferences !== undefined ? { preferences: options.preferences } : {}),
  };
}

export function backupFileName(today = todayInBogota(), encrypted = false): string {
  return `finanzas-respaldo-${today}${encrypted ? '.cifrado' : ''}.json`;
}

export async function markBackupDone(
  db: FinanzasDB = defaultDb,
  at = nowTimestamp(),
): Promise<void> {
  await db.meta.put({ key: 'lastBackupAt', value: at });
}
