/**
 * Entrega del archivo de respaldo. En iPhone se usa la hoja de compartir del sistema
 * (Guardar en Archivos, iCloud Drive, AirDrop…); en el resto, una descarga normal.
 */
import { buildBackup, backupFileName, markBackupDone } from './export';
import { PREFS_KEY } from '$stores/preferences.svelte';
import { deliverFile, type DeliverOutcome } from '$shared/deliver-file';
import { encryptBackup } from './crypto';

export type ExportOutcome = DeliverOutcome;

export function readPreferences(): unknown {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Crea la copia y la entrega. Con `password`, el archivo va cifrado (AES-256-GCM); la contraseña
 * no se guarda en ningún lado.
 */
export async function exportBackup(options: {
  preferShare: boolean;
  password?: string;
}): Promise<ExportOutcome> {
  const backup = await buildBackup(undefined, {
    appVersion: __APP_VERSION__,
    preferences: readPreferences(),
  });
  const json = options.password
    ? JSON.stringify(
        await encryptBackup(JSON.stringify(backup), options.password, backup.exportedAt),
      )
    : JSON.stringify(backup, null, 2);
  const file = new File([json], backupFileName(undefined, !!options.password), {
    type: 'application/json',
  });
  const outcome = await deliverFile(file, {
    preferShare: options.preferShare,
    title: 'Copia de seguridad de Finanzas',
  });
  if (outcome !== 'cancelled') await markBackupDone();
  return outcome;
}
