<script lang="ts">
  import { ChevronLeft, ChevronRight, ListChecks, Plus } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Button from '$ui/components/Button.svelte';
  import IconButton from '$ui/components/IconButton.svelte';
  import BudgetCard from './BudgetCard.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { budgetRows } from './budget-view';

  const ledger = ledgerQuery();
  let offset = $state(0);
  const rows = $derived($ledger ? budgetRows($ledger, appStatus.today, offset) : []);
  const names = $derived(new Map(($ledger?.categories ?? []).map((c) => [c.id, c.name])));
  const label = $derived(
    offset === 0
      ? 'Período actual'
      : offset === -1
        ? 'Período anterior'
        : `Hace ${-offset} períodos`,
  );
</script>

{#if $ledger}
  {#if !$ledger.budgets.length}
    <Card>
      <EmptyState
        icon={ListChecks}
        title="Sin presupuestos"
        text="Mensuales, semanales o por un período, para una o varias categorías, con avisos al 50, 75, 90 y 100 %."
      >
        <Button onclick={() => ui.newBudget()}>
          <Plus size={18} aria-hidden="true" /> Crear presupuesto
        </Button>
      </EmptyState>
    </Card>
  {:else}
    <div class="stack">
      <div class="nav" role="group" aria-label="Período de los presupuestos">
        <IconButton label="Período anterior" onclick={() => offset--} data-testid="budget-prev">
          <ChevronLeft size={22} />
        </IconButton>
        <span class="period" data-testid="budget-period">{label}</span>
        <IconButton label="Período siguiente" onclick={() => offset++} disabled={offset >= 0}>
          <ChevronRight size={22} />
        </IconButton>
      </div>
      {#each rows as row (row.budget.id)}
        <Card>
          <BudgetCard {row} categoryName={(id) => names.get(id) ?? 'Categoría eliminada'} />
        </Card>
      {/each}
      <Button variant="secondary" full onclick={() => ui.newBudget()}>
        <Plus size={18} aria-hidden="true" /> Nuevo presupuesto
      </Button>
    </div>
  {/if}
{/if}

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .period {
    font-weight: var(--fw-semibold);
    font-size: var(--fs-secondary);
  }
  .nav :global(button:disabled) {
    opacity: 0.35;
  }
</style>
