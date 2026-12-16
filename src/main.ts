import './ui/fonts.css';
import './ui/tokens.css';
import './ui/base.css';

import { mount } from 'svelte';
import App from './app/App.svelte';
import { openDatabase } from '$data/database-service';
import { appStatus } from '$stores/app-status.svelte';
import { requestPersistence } from '$shared/storage';
import { isIOS, isStandalone } from '$shared/platform';
import { setupServiceWorker } from './app/pwa';

appStatus.standalone = isStandalone();
appStatus.ios = isIOS();
window.addEventListener('online', () => (appStatus.online = true));
window.addEventListener('offline', () => (appStatus.online = false));
document.addEventListener('visibilitychange', () => appStatus.refreshToday());
setInterval(() => appStatus.refreshToday(), 60_000);

const target = document.getElementById('app');
if (!target) throw new Error('No se encontró el contenedor #app');
const app = mount(App, { target });

void (async () => {
  appStatus.db = await openDatabase();
  if (appStatus.db.state === 'ready') {
    appStatus.persistence = await requestPersistence();
  }
})();

if (import.meta.env.PROD) setupServiceWorker();

export default app;
