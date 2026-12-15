<script lang="ts">
  import { Plus } from '@lucide/svelte';
  import { TABS } from './navigation';
  import { href, type Route } from './routes';

  interface Props {
    route: Route;
    onadd: () => void;
  }

  let { route, onadd }: Props = $props();
  const left = TABS.slice(0, 2);
  const right = TABS.slice(2);
</script>

{#snippet tab(item: (typeof TABS)[number])}
  {@const Icon = item.icon}
  <a
    class="tab"
    href={href(item.path)}
    aria-current={route.tab === item.id ? 'page' : undefined}
    data-testid="tab-{item.id}"
  >
    <Icon size={24} strokeWidth={route.tab === item.id ? 2.25 : 1.75} aria-hidden="true" />
    <span>{item.label}</span>
  </a>
{/snippet}

<nav class="tabbar" aria-label="Navegación principal">
  {#each left as item (item.id)}{@render tab(item)}{/each}
  <div class="center">
    <button
      type="button"
      class="add"
      onclick={onadd}
      aria-label="Registrar movimiento"
      data-testid="add-button"
    >
      <Plus size={28} strokeWidth={2.25} aria-hidden="true" />
    </button>
  </div>
  {#each right as item (item.id)}{@render tab(item)}{/each}
</nav>

<style>
  .tabbar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    align-items: center;
    height: calc(var(--tabbar-height) + var(--safe-bottom));
    padding: 0 max(var(--space-2), var(--safe-left)) var(--safe-bottom)
      max(var(--space-2), var(--safe-right));
    background: color-mix(in srgb, var(--surface) 88%, transparent);
    backdrop-filter: saturate(180%) blur(20px);
    -webkit-backdrop-filter: saturate(180%) blur(20px);
    border-top: 1px solid var(--border);
  }
  .tab {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    height: 100%;
    min-width: var(--touch);
    color: var(--text-2);
    text-decoration: none;
    font-size: 11px;
    font-weight: var(--fw-medium);
  }
  .tab[aria-current='page'] {
    color: var(--positive);
    font-weight: var(--fw-semibold);
  }
  .center {
    display: grid;
    place-items: center;
  }
  .add {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    margin-top: -18px;
    border: 4px solid var(--bg);
    border-radius: 50%;
    background: var(--mint);
    color: var(--on-mint);
    box-shadow: var(--shadow-float);
    transition: transform var(--dur-fast) var(--ease);
  }
  .add:active {
    transform: scale(0.94);
  }
  @media (min-width: 960px) {
    .tabbar {
      display: none;
    }
  }
</style>
