/**
 * Almacenamiento persistente del navegador.
 * `navigator.storage.persist()` pide al sistema no borrar los datos cuando falte espacio.
 * No es una garantía absoluta: el respaldo por archivo sigue siendo la protección principal.
 */

export type PersistenceState = 'persisted' | 'best-effort' | 'unsupported';

export interface StorageInfo {
  persistence: PersistenceState;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export async function requestPersistence(nav: Navigator = navigator): Promise<PersistenceState> {
  const storage = nav.storage;
  if (!storage || typeof storage.persist !== 'function') return 'unsupported';
  try {
    if (typeof storage.persisted === 'function' && (await storage.persisted())) return 'persisted';
    return (await storage.persist()) ? 'persisted' : 'best-effort';
  } catch {
    return 'best-effort';
  }
}

export async function readStorageInfo(nav: Navigator = navigator): Promise<StorageInfo> {
  const storage = nav.storage;
  let persistence: PersistenceState = 'unsupported';
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  try {
    if (storage && typeof storage.persisted === 'function') {
      persistence = (await storage.persisted()) ? 'persisted' : 'best-effort';
    }
    if (storage && typeof storage.estimate === 'function') {
      const e = await storage.estimate();
      usageBytes = e.usage ?? null;
      quotaBytes = e.quota ?? null;
    }
  } catch {
    /* información no disponible */
  }
  return { persistence, usageBytes, quotaBytes };
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null) return 'No disponible';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
