/**
 * Entrega del archivo de respaldo. En iPhone se usa la hoja de compartir del sistema
 * (Guardar en Archivos, iCloud Drive, AirDrop…); en el resto, una descarga normal.
 */
import { buildBackup, backupFileName, markBackupDone } from './export';
import { PREFS_KEY } from '$stores/preferences.svelte';
import { deliverFile, type DeliverOutcome } from '$shared/deliver-file';

export type ExportOutcome = DeliverOutcome;

function readPreferences(): unknown {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

export async function exportBackup(options: { preferShare: boolean }): Promise<ExportOutcome> {
  const backup = await buildBackup(undefined, {
    appVersion: __APP_VERSION__,
    preferences: readPreferences(),
  });
  const json = JSON.stringify(backup, null, 2);
  const file = new File([json], backupFileName(), { type: 'application/json' });
  const outcome = await deliverFile(file, {
    preferShare: options.preferShare,
    title: 'Copia de seguridad de Finanzas',
  });
  if (outcome !== 'cancelled') await markBackupDone();
  return outcome;
}
