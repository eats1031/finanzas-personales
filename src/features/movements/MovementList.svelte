<script lang="ts">
  import MovementRow from './MovementRow.svelte';
  import { groupByDate, type MovementItem } from '$domain/movements/view';
  import { dayLabel } from '$domain/dates/dates';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';

  interface Props {
    items: MovementItem[];
    perspectiveAccountId?: string;
    grouped?: boolean;
  }
  let { items, perspectiveAccountId, grouped = true }: Props = $props();
  const groups = $derived(grouped ? groupByDate(items) : [{ date: '', items }]);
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
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li {
    border-top: 1px solid var(--border);
  }
</style>
