<script lang="ts">
  import { Plus, Repeat } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Button from '$ui/components/Button.svelte';
  import Money from '$ui/components/Money.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { ui } from '$stores/ui.svelte';
  import { subscriptionRows, subscriptionTotals } from '$domain/subscriptions/subscriptions';
  import { frequencyText, recurrenceState } from '$domain/recurrences/recurrences';
  import { formatDateCO } from '$domain/dates/dates';

  const ledger = ledgerQuery();
  const rows = $derived(
    $ledger ? subscriptionRows($ledger.subscriptions, $ledger.recurrences) : [],
  );
  const totals = $derived(subscriptionTotals(rows));
  const accountName = (id: string | undefined) =>
    $ledger?.accounts.find((a) => a.id === id)?.name ?? '';
</script>

{#if $ledger}
  {#if !rows.length}
    <Card>
      <EmptyState
        icon={Repeat}
        title="Sin suscripciones"
        text="Netflix, YouTube, iCloud y otras, con su próximo cobro y su costo mensual y anual."
      >
        <Button onclick={() => ui.newSubscription()} data-testid="new-subscription">
          <Plus size={18} aria-hidden="true" /> Agregar suscripción
        </Button>
      </EmptyState>
    </Card>
  {:else}
    <div class="stack">
      <Card tone="mint" testid="subscription-totals">
        <dl class="totals">
          <div>
            <dt>Al mes</dt>
            <dd data-testid="subscriptions-monthly">
              <Money value={totals.monthly} size="large" />
            </dd>
          </div>
          <div>
            <dt>Al año</dt>
            <dd data-testid="subscriptions-annual"><Money value={totals.annual} size="large" /></dd>
          </div>
        </dl>
        <p class="note">
          {totals.count} activa(s). Las que no son mensuales se convierten a su equivalente mensual.
        </p>
      </Card>

      <Card padded={false}>
        <ul class="list">
          {#each rows as row (row.subscription.id)}
            {@const cancelled = row.subscription.status === 'cancelled'}
            {@const state = recurrenceState(row.recurrence)}
            <li>
              <button
                type="button"
                class="sub-row"
                class:muted={cancelled}
                onclick={() => ui.editSubscription(row.subscription.id)}
                data-testid="subscription-row"
              >
                <span class="what">
                  <span class="name">{row.subscription.name}</span>
                  <span class="sub">
                    {#if cancelled}
                      Cancelada
                    {:else if state === 'paused'}
                      En pausa
                    {:else}
                      Próximo cobro {formatDateCO(row.recurrence.nextDate)}
                    {/if}
                    · {frequencyText(row.recurrence)} · {accountName(
                      row.recurrence.template.accountId,
                    )}
                  </span>
                </span>
                <span class="amount">
                  <Money value={row.recurrence.template.amount} size="small" />
                  {#if row.recurrence.frequency !== 'monthly' && !cancelled}
                    <span class="sub"><Money value={row.monthly} size="small" />/mes</span>
                  {/if}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      </Card>

      <Button
        variant="secondary"
        full
        onclick={() => ui.newSubscription()}
        data-testid="new-subscription"
      >
        <Plus size={18} aria-hidden="true" /> Nueva suscripción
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
  .totals {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;
  }
  .totals dt,
  .note {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .totals dd {
    margin: 2px 0 0;
  }
  .note {
    margin-top: var(--space-3);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0 var(--space-4);
  }
  .list li + li {
    border-top: 1px solid var(--border);
  }
  .sub-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 56px;
    padding: var(--space-3) 0;
    border: 0;
    background: none;
    color: var(--text);
    text-align: left;
    font: inherit;
  }
  .sub-row.muted .name {
    color: var(--text-2);
    text-decoration: line-through;
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-weight: var(--fw-medium);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .amount {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex: none;
  }
</style>
