<script lang="ts">
  import { CircleAlert, CircleCheck, Info, Pencil, TriangleAlert } from '@lucide/svelte';
  import Money from '$ui/components/Money.svelte';
  import ProgressBar from '$ui/components/ProgressBar.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { statusText, statusTone, type BudgetRow } from './budget-view';

  interface Props {
    row: BudgetRow;
    categoryName: (id: string) => string;
    compact?: boolean;
  }
  let { row, categoryName, compact = false }: Props = $props();
  let open = $state(false);

  const icons = { ok: CircleCheck, info: Info, warning: TriangleAlert, error: CircleAlert };
  const tone = $derived(statusTone(row.usage));
  const Icon = $derived(icons[tone]);
</script>

<article class="budget" data-testid="budget-card">
  <button
    type="button"
    class="summary"
    onclick={() => (open = !open)}
    aria-expanded={open}
    disabled={compact}
  >
    <span class="top">
      <span class="name">{row.budget.name}</span>
      <span class="badge {tone}" data-testid="budget-status">
        <Icon size={14} aria-hidden="true" />
        {statusText(row.usage)}
      </span>
    </span>
    <span class="amounts">
      <Money value={row.usage.spent} size="small" />
      <span class="of">
        de <Money value={row.budget.amount} size="small" /> · {row.usage.percent} %
      </span>
    </span>
    <ProgressBar value={row.usage.percent} label="Uso del presupuesto {row.budget.name}" />
    {#if !compact}
      <span class="foot">
        <span>{row.periodText}</span>
        <span>
          {#if row.usage.remaining >= 0}
            Quedan <Money value={row.usage.remaining} size="small" />
          {:else}
            Excedido <Money value={-row.usage.remaining} size="small" />
          {/if}
        </span>
      </span>
    {/if}
  </button>

  {#if open && !compact}
    <div class="details">
      {#if row.usage.byCategory.length}
        <ul>
          {#each row.usage.byCategory as c (c.categoryId)}
            <li><span>{categoryName(c.categoryId)}</span><Money value={c.spent} size="small" /></li>
          {/each}
        </ul>
      {:else}
        <p class="empty">Sin gastos en este período.</p>
      {/if}
      <Button size="sm" variant="ghost" onclick={() => ui.editBudget(row.budget.id)}>
        <Pencil size={16} aria-hidden="true" /> Editar
      </Button>
    </div>
  {/if}
</article>

<style>
  .budget {
    display: flex;
    flex-direction: column;
  }
  .summary {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    text-align: left;
  }
  .summary:disabled {
    cursor: default;
  }
  .top,
  .amounts,
  .foot {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .name {
    font-weight: var(--fw-semibold);
    font-size: var(--fs-secondary);
  }
  .of,
  .foot,
  .foot span {
    display: inline-flex;
    align-items: baseline;
    gap: 4px;
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px var(--space-2);
    border-radius: var(--radius-pill);
    font-size: 12px;
    font-weight: var(--fw-medium);
    white-space: nowrap;
  }
  .badge.ok {
    background: var(--mint-soft);
    color: var(--positive);
  }
  .badge.info {
    background: var(--sky-soft);
    color: var(--info);
  }
  .badge.warning {
    background: var(--warning-soft);
    color: var(--warning);
  }
  .badge.error {
    background: var(--negative-soft);
    color: var(--negative);
  }
  .details {
    margin-top: var(--space-3);
    padding-top: var(--space-3);
    border-top: 1px solid var(--border);
  }
  ul {
    list-style: none;
    margin: 0 0 var(--space-2);
    padding: 0;
  }
  li {
    display: flex;
    justify-content: space-between;
    padding: 4px 0;
    font-size: var(--fs-secondary);
  }
  .empty {
    font-size: var(--fs-caption);
    color: var(--text-2);
    margin-bottom: var(--space-2);
  }
</style>
