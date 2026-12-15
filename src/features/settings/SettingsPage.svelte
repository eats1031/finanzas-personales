<script lang="ts">
  import { onMount } from 'svelte';
  import { ChevronRight } from '@lucide/svelte';
  import BackupCard from './BackupCard.svelte';
  import { href } from '$app/routes';
  import Card from '$ui/components/Card.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import Button from '$ui/components/Button.svelte';
  import { preferences, type ThemePreference } from '$stores/preferences.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { formatBytes, readStorageInfo, type StorageInfo } from '$shared/storage';
  import { SCHEMA_VERSION } from '$data/db';

  let storage = $state<StorageInfo | null>(null);
  onMount(async () => {
    storage = await readStorageInfo();
  });

  const themeOptions = [
    { value: 'auto', label: 'Automático' },
    { value: 'light', label: 'Claro' },
    { value: 'dark', label: 'Oscuro' },
  ];

  const persistenceText = $derived(
    storage?.persistence === 'persisted'
      ? 'Persistente: el sistema no borrará los datos para liberar espacio.'
      : storage?.persistence === 'best-effort'
        ? 'No persistente: el sistema podría borrar los datos si falta espacio. Haz respaldos.'
        : storage
          ? 'Este navegador no informa si el almacenamiento es persistente.'
          : 'Consultando…',
  );
</script>

<PageHeader title="Configuración" />

<div class="stack">
  <Card title="Apariencia">
    <SegmentedControl
      options={themeOptions}
      value={preferences.theme}
      label="Tema"
      onchange={(v) => preferences.setTheme(v as ThemePreference)}
    />
    <p class="help">Automático sigue el modo claro u oscuro de tu dispositivo.</p>
  </Card>

  <Card title="Privacidad">
    <label class="switch-row">
      <span>
        <span class="row-title">Ocultar valores</span>
        <span class="help">Reemplaza las cifras por •••• en toda la app.</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={preferences.hideAmounts}
        onchange={() => preferences.toggleHideAmounts()}
        data-testid="privacy-switch"
      />
    </label>
  </Card>

  <BackupCard />

  <Card title="Categorías">
    <a class="link-row" href={href('/ajustes/categorias')} data-testid="categories-link">
      <span>
        <span class="row-title">Categorías de ingresos y gastos</span>
        <span class="help">Crea, renombra, clasifica o archiva tus categorías.</span>
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </a>
  </Card>

  <Card title="Moneda y región">
    <dl class="info">
      <div>
        <dt>Moneda</dt>
        <dd>Peso colombiano (COP)</dd>
      </div>
      <div>
        <dt>Formato de valores</dt>
        <dd class="num">$ 1.250.000</dd>
      </div>
      <div>
        <dt>Formato de fecha</dt>
        <dd>DD/MM/AAAA</dd>
      </div>
      <div>
        <dt>Zona horaria</dt>
        <dd>America/Bogota</dd>
      </div>
    </dl>
  </Card>

  <Card title="Almacenamiento en este dispositivo">
    <dl class="info">
      <div>
        <dt>Estado</dt>
        <dd data-testid="persistence">{persistenceText}</dd>
      </div>
      <div>
        <dt>Espacio usado</dt>
        <dd>{formatBytes(storage?.usageBytes ?? null)}</dd>
      </div>
      <div>
        <dt>Modo</dt>
        <dd>{appStatus.standalone ? 'App instalada' : 'Pestaña del navegador'}</dd>
      </div>
    </dl>
    <p class="help">
      Tus datos se guardan solo en este dispositivo (IndexedDB). No se cifran por sí solos ni se
      sincronizan con otros dispositivos.
    </p>
  </Card>

  <Card title="Información de la app">
    <dl class="info">
      <div>
        <dt>Versión</dt>
        <dd data-testid="app-version">{__APP_VERSION__}</dd>
      </div>
      <div>
        <dt>Canal</dt>
        <dd>{__APP_CHANNEL__ === 'preview' ? 'Vista previa' : 'Oficial'}</dd>
      </div>
      <div>
        <dt>Esquema de datos</dt>
        <dd>v{SCHEMA_VERSION}</dd>
      </div>
      <div>
        <dt>Conexión</dt>
        <dd>{appStatus.online ? 'En línea' : 'Sin conexión'}</dd>
      </div>
    </dl>
    {#if appStatus.updateAvailable}
      <div class="update">
        <Button full onclick={() => appStatus.applyUpdate()}>Actualizar a la nueva versión</Button>
      </div>
    {/if}
  </Card>
</div>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .help {
    display: block;
    margin-top: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    cursor: pointer;
  }
  .link-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    color: var(--text);
    text-decoration: none;
  }
  .link-row .help {
    margin-top: 0;
  }
  .link-row > :global(svg) {
    flex: none;
    color: var(--text-2);
  }
  .switch-row .help {
    margin-top: 0;
  }
  .row-title {
    display: block;
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
  }
  input[role='switch'] {
    appearance: none;
    flex: none;
    position: relative;
    width: 51px;
    height: 31px;
    margin: 0;
    border-radius: var(--radius-pill);
    background: var(--border);
    transition: background-color var(--dur-fast) var(--ease);
  }
  input[role='switch']::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 27px;
    height: 27px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
    transition: transform var(--dur-fast) var(--ease);
  }
  input[role='switch']:checked {
    background: var(--positive);
  }
  input[role='switch']:checked::after {
    transform: translateX(20px);
  }
  .info {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .info div {
    display: flex;
    justify-content: space-between;
    gap: var(--space-4);
    font-size: var(--fs-secondary);
  }
  .info dt {
    color: var(--text-2);
    flex: none;
  }
  .info dd {
    margin: 0;
    text-align: right;
  }
  .update {
    margin-top: var(--space-4);
  }
</style>
