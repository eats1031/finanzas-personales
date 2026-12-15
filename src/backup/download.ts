/**
 * Entrega del archivo de respaldo. En iPhone se usa la hoja de compartir del sistema
 * (Guardar en Archivos, iCloud Drive, AirDrop…); en el resto, una descarga normal.
 */
import { buildBackup, backupFileName, markBackupDone } from './export';
import { PREFS_KEY } from '$stores/preferences.svelte';

export type ExportOutcome = 'shared' | 'downloaded' | 'cancelled';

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
  const name = backupFileName();
  const file = new File([json], name, { type: 'application/json' });

  if (
    options.preferShare &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file], title: 'Copia de seguridad de Finanzas' });
      await markBackupDone();
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Si compartir falla por otra razón, se intenta la descarga normal.
    }
  }

  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  await markBackupDone();
  return 'downloaded';
}
