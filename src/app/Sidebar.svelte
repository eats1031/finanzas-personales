<script lang="ts">
  import { Plus } from '@lucide/svelte';
  import { SIDEBAR_EXTRA, TABS } from './navigation';
  import { href, type Route } from './routes';
  import Logo from '$ui/components/Logo.svelte';

  interface Props {
    route: Route;
    onadd: () => void;
  }

  let { route, onadd }: Props = $props();
  const isCurrent = (id: string) => route.tab === id || route.name === id;
</script>

<nav class="sidebar" aria-label="Navegación principal">
  <div class="brand"><Logo size={32} /> <span>Finanzas</span></div>
  <button type="button" class="add" onclick={onadd}>
    <Plus size={20} strokeWidth={2.25} aria-hidden="true" /> Registrar
  </button>
  <ul>
    {#each [...TABS, ...SIDEBAR_EXTRA] as item (item.id)}
      {@const Icon = item.icon}
      <li>
        <a href={href(item.path)} aria-current={isCurrent(item.id) ? 'page' : undefined}>
          <Icon size={20} aria-hidden="true" />
          {item.label}
        </a>
      </li>
    {/each}
  </ul>
</nav>

<style>
  .sidebar {
    display: none;
  }
  @media (min-width: 960px) {
    .sidebar {
      position: fixed;
      inset: 0 auto 0 0;
      width: var(--sidebar-width);
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      padding: var(--space-6) var(--space-4);
      background: var(--surface);
      border-right: 1px solid var(--border);
    }
  }
  .brand {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: 0 var(--space-2);
    font-weight: var(--fw-semibold);
    font-size: var(--fs-body);
  }
  .add {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    min-height: var(--touch);
    border: 0;
    border-radius: var(--radius-button);
    background: var(--mint);
    color: var(--on-mint);
    font-weight: var(--fw-semibold);
    font-size: var(--fs-secondary);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  a {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--touch);
    padding: 0 var(--space-3);
    border-radius: var(--radius-field);
    color: var(--text-2);
    text-decoration: none;
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
  }
  a:hover {
    background: var(--surface-2);
  }
  a[aria-current='page'] {
    background: var(--mint-soft);
    color: var(--positive);
    font-weight: var(--fw-semibold);
  }
</style>
