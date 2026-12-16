<script lang="ts">
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { recurrenceTitle } from '$domain/recurrences/recurrences';
  import { dayLabel } from '$domain/dates/dates';
  import type { PendingConfirmation } from '$features/planning/planning-view';

  let { items }: { items: PendingConfirmation[] } = $props();
</script>

<ul class="list">
  {#each items as p (p.recurrence.id)}
    <li data-testid="pending-row">
      <div class="what">
        <span class="name">{p.subscriptionName ?? recurrenceTitle(p.recurrence)}</span>
        <span class="sub">
          {dayLabel(p.date, appStatus.today)}{p.count > 1 ? ` · y ${p.count - 1} fecha(s) más` : ''}
        </span>
      </div>
      <Money value={p.recurrence.template.amount} size="small" />
      <Button
        size="sm"
        variant="secondary"
        onclick={() => ui.confirmOccurrence(p.recurrence.id, p.date)}
      >
        Revisar
      </Button>
    </li>
  {/each}
</ul>

<style>
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) 0;
  }
  li + li {
    border-top: 1px solid var(--border);
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
</style>
