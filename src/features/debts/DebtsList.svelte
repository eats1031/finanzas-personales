<script lang="ts">
  import { ChevronRight, HandCoins, Plus } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import ProgressBar from '$ui/components/ProgressBar.svelte';
  import { ledgerQuery, accountRows } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { DEBT_TYPE_LABELS, debtStatus } from '$domain/debts/debts';
  import { shortDate } from '$domain/dates/dates';
  import { sumCents } from '$domain/money/money';
  import { href } from '$app/routes';

  const ledger = ledgerQuery();
  const debts = $derived.by(() => {
    if (!$ledger) return [];
    const details = new Map($ledger.debtDetails.map((d) => [d.accountId, d]));
    return accountRows($ledger, appStatus.today)
      .filter((a) => a.kind === 'loan')
      .flatMap((a) => {
        const d = details.get(a.id);
        return d ? [{ ...a, details: d, info: debtStatus(d, a.balance, appStatus.today) }] : [];
      });
  });
  const active = $derived(debts.filter((d) => d.status === 'active'));
  const archived = $derived(debts.filter((d) => d.status === 'archived'));
  const total = $derived(sumCents(active.map((d) => d.info.pending)));
  let showArchived = $state(false);
</script>

{#if $ledger}
  {#if !debts.length}
    <Card>
      <EmptyState
        icon={HandCoins}
        title="Sin deudas ni préstamos"
        text="Préstamos bancarios o personales, deudas con terceros y compras financiadas, con su saldo y sus abonos."
      >
        <Button onclick={() => ui.newDebt()}>
          <Plus size={18} aria-hidden="true" /> Agregar deuda
        </Button>
      </EmptyState>
    </Card>
  {:else}
    <div class="stack">
      <Card tone="sky">
        <p class="label">Total pendiente</p>
        <div data-testid="debts-total"><Money value={total} size="large" /></div>
      </Card>
      {#each active as d (d.id)}
        <a class="link" href={href(`/cuentas/deuda/${d.id}`)} data-testid="debt-row">
          <Card>
            <div class="head">
              <span>
                <span class="name">{d.name}</span>
                <span class="sub">
                  {DEBT_TYPE_LABELS[d.details.debtType]} · {d.details.creditor}
                </span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </div>
            <div class="row">
              <span>Pendiente</span><Money value={d.info.pending} size="small" />
            </div>
            <ProgressBar value={d.info.progress} label="Pagado de {d.name}" kind="progress" />
            <div class="row small">
              <span>{d.info.progress} % pagado</span>
              <span>
                {d.info.nextDue
                  ? `Próximo pago ${shortDate(d.info.nextDue)}`
                  : d.info.pending === 0
                    ? 'Pagada'
                    : 'Sin fecha de pago'}
              </span>
            </div>
          </Card>
        </a>
      {/each}
      <Button variant="secondary" full onclick={() => ui.newDebt()}>
        <Plus size={18} aria-hidden="true" /> Nueva deuda
      </Button>
      {#if archived.length}
        <button type="button" class="toggle" onclick={() => (showArchived = !showArchived)}>
          {showArchived ? 'Ocultar' : 'Ver'} deudas archivadas ({archived.length})
        </button>
        {#if showArchived}
          {#each archived as d (d.id)}
            <a class="link muted" href={href(`/cuentas/deuda/${d.id}`)}>
              <Card><span class="name">{d.name}</span> · Archivada</Card>
            </a>
          {/each}
        {/if}
      {/if}
    </div>
  {/if}
{/if}

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .label {
    font-size: var(--fs-caption);
    color: var(--text-2);
    font-weight: var(--fw-medium);
  }
  .link {
    color: var(--text);
    text-decoration: none;
  }
  .muted {
    opacity: 0.7;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: var(--space-2);
  }
  .head > span {
    display: flex;
    flex-direction: column;
  }
  .head :global(svg) {
    color: var(--text-2);
  }
  .name {
    font-weight: var(--fw-semibold);
    font-size: var(--fs-secondary);
  }
  .sub {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: var(--space-3);
    margin: var(--space-2) 0;
    font-size: var(--fs-secondary);
  }
  .small {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .toggle {
    align-self: center;
    min-height: var(--touch);
    border: 0;
    background: transparent;
    color: var(--info);
    font-size: var(--fs-secondary);
  }
</style>
