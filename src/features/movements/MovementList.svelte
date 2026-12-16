<script lang="ts">
  import MovementRow from './MovementRow.svelte';
  import { groupByDate, type MovementItem } from '$domain/movements/view';
  import { dayLabel } from '$domain/dates/dates';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { untrack } from 'svelte';

  interface Props {
    items: MovementItem[];
    perspectiveAccountId?: string;
    grouped?: boolean;
  }
  let { items, perspectiveAccountId, grouped = true }: Props = $props();

  /**
   * Se muestran por tandas (Fase 7): con miles de movimientos, dibujarlos todos de una vez
   * bloqueaba la pantalla varios segundos. Los totales siempre usan la lista completa.
   */
  const PAGE = 150;
  let limit = $state(PAGE);
  // Una lista nueva (otro período, otro filtro) vuelve a empezar desde la primera tanda.
  $effect(() => {
    void items;
    untrack(() => (limit = PAGE));
  });
  const visible = $derived(items.length > limit ? items.slice(0, limit) : items);
  const remaining = $derived(items.length - visible.length);
  const groups = $derived(grouped ? groupByDate(visible) : [{ date: '', items: visible }]);
</script>

<div class="list" data-testid="movement-list">
  {#each groups as group (group.date)}
    <section>
      {#if grouped}<h3 class="day">{dayLabel(group.date, appStatus.today)}</h3>{/if}
      <ul>
        {#each group.items as item (item.id)}
          <li>
            <MovementRow {item} {perspectiveAccountId} onselect={(id) => ui.showMovement(id)} />
          </li>
        {/each}
      </ul>
    </section>
  {/each}
  {#if remaining > 0}
    <button type="button" class="more" onclick={() => (limit += PAGE * 2)} data-testid="show-more">
      Mostrar {Math.min(remaining, PAGE * 2)} más
      <span>({remaining} sin mostrar)</span>
    </button>
  {/if}
</div>

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .day {
    font-size: var(--fs-caption);
    font-weight: var(--fw-semibold);
    color: var(--text-2);
    margin-bottom: var(--space-1);
  }
  .day::first-letter {
    text-transform: uppercase;
  }
  .more {
    min-height: var(--touch);
    border: 1px solid var(--border);
    border-radius: var(--radius-button);
    background: var(--surface-2);
    color: var(--info);
    font: inherit;
    font-weight: var(--fw-semibold);
  }
  .more span {
    color: var(--text-2);
    font-weight: var(--fw-regular);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li {
    border-top: 1px solid var(--border);
  }
</style>
