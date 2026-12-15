/**
 * Registro del Service Worker. Con `registerType: 'prompt'` una versión nueva nunca se
 * activa sola: la app muestra "Hay una nueva versión disponible" y el usuario decide.
 */
import { registerSW } from 'virtual:pwa-register';
import { appStatus } from '$stores/app-status.svelte';
import { toasts } from '$stores/toasts.svelte';

export function setupServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      appStatus.updateAvailable = true;
    },
    onOfflineReady() {
      appStatus.offlineReady = true;
      toasts.show('success', 'Lista para usarse sin conexión.');
    },
    onRegisterError(error: unknown) {
      console.error('No se pudo registrar el Service Worker', error);
    },
  });
  appStatus.setUpdateHandler(() => updateSW(true));
}
