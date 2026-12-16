<script lang="ts">
  import { ChevronRight, CreditCard, Plus } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import ProgressBar from '$ui/components/ProgressBar.svelte';
  import { ledgerQuery, accountRows } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { cardStatus } from '$domain/cards/cards';
  import { shortDate } from '$domain/dates/dates';
  import { sumCents } from '$domain/money/money';
  import { href } from '$app/routes';

  const ledger = ledgerQuery();

  /** Tarjetas con sus datos propios y su estado (deuda, cupo, fechas). */
  const cards = $derived.by(() => {
    if (!$ledger) return [];
    const details = new Map($ledger.cardDetails.map((d) => [d.accountId, d]));
    return accountRows($ledger, appStatus.today)
      .filter((a) => a.kind === 'credit_card')
      .flatMap((a) => {
        const d = details.get(a.id);
        return d ? [{ ...a, details: d, info: cardStatus(d, a.balance, appStatus.today) }] : [];
      });
  });
  const active = $derived(cards.filter((c) => c.status === 'active'));
  const archived = $derived(cards.filter((c) => c.status === 'archived'));
  const totalDebt = $derived(sumCents(active.map((c) => c.info.debt)));
  let showArchived = $state(false);
</script>

{#if $ledger}
  {#if !cards.length}
    <Card>
      <EmptyState
        icon={CreditCard}
        title="Sin tarjetas de crédito"
        text="Registra el cupo, la deuda actual y los días de corte y de pago. Luego anota compras, pagos y cargos."
      >
        <Button onclick={() => ui.newCard()}>
          <Plus size={18} aria-hidden="true" /> Agregar tarjeta
        </Button>
      </EmptyState>
    </Card>
  {:else}
    <div class="stack">
      <Card tone="sky">
        <p class="label">Deuda en tarjetas</p>
        <div data-testid="cards-total"><Money value={totalDebt} size="large" /></div>
      </Card>

      {#each active as c (c.id)}
        <a class="card-link" href={href(`/cuentas/tarjeta/${c.id}`)} data-testid="card-row">
          <Card>
            <div class="head">
              <span class="name">{c.name}{c.details.last4 ? ` ·· ${c.details.last4}` : ''}</span>
              <ChevronRight size={18} aria-hidden="true" />
            </div>
            <div class="row">
              <span>Deuda</span>
              <Money value={c.info.debt} size="small" />
            </div>
            <ProgressBar value={c.info.utilization} label="Uso del cupo de {c.name}" />
            <div class="row small">
              <span>Disponible <Money value={c.info.available} size="small" /></span>
              <span>{c.info.utilization} % usado</span>
            </div>
            <div class="row small">
              <span>Corte {shortDate(c.info.nextStatement)}</span>
              <span>Pago {shortDate(c.info.nextDue)}</span>
            </div>
          </Card>
        </a>
      {/each}

      <Button variant="secondary" full onclick={() => ui.newCard()}>
        <Plus size={18} aria-hidden="true" /> Nueva tarjeta
      </Button>

      {#if archived.length}
        <button type="button" class="toggle" onclick={() => (showArchived = !showArchived)}>
          {showArchived ? 'Ocultar' : 'Ver'} tarjetas archivadas ({archived.length})
        </button>
        {#if showArchived}
          {#each archived as c (c.id)}
            <a class="card-link muted" href={href(`/cuentas/tarjeta/${c.id}`)}>
              <Card><span class="name">{c.name}</span> · Archivada</Card>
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
  .card-link {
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
  .head :global(svg) {
    color: var(--text-2);
  }
  .name {
    font-weight: var(--fw-semibold);
    font-size: var(--fs-secondary);
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: var(--space-3);
    margin: var(--space-2) 0;
    font-size: var(--fs-secondary);
  }
  .row span {
    display: inline-flex;
    gap: 4px;
    align-items: baseline;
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
