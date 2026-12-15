/** Estado global de la app: base de datos, almacenamiento, instalación y actualizaciones. */
import type { DbStatus } from '$data/database-service';
import type { PersistenceState } from '$shared/storage';
import { todayInBogota } from '$domain/dates/dates';

class AppStatus {
  db = $state<DbStatus | { state: 'loading' }>({ state: 'loading' });
  persistence = $state<PersistenceState | 'unknown'>('unknown');
  standalone = $state(false);
  ios = $state(false);
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  updateAvailable = $state(false);
  /** Fecha de hoy en Bogotá; se refresca al volver a la app y cada minuto. */
  today = $state(todayInBogota());
  offlineReady = $state(false);
  #applyUpdate: (() => Promise<void>) | null = null;

  refreshToday(): void {
    const now = todayInBogota();
    if (now !== this.today) this.today = now;
  }

  setUpdateHandler(handler: () => Promise<void>): void {
    this.#applyUpdate = handler;
  }

  async applyUpdate(): Promise<void> {
    await this.#applyUpdate?.();
  }
}

export const appStatus = new AppStatus();
