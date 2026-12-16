<script lang="ts">
  import { ChevronRight, Plus, Wallet } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ledgerQuery, accountRows } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { accountTypeLabel } from '$domain/accounts/accounts';
  import { isLiability } from '$domain/types';
  import { sumCents } from '$domain/money/money';
  import { href } from '$app/routes';

  const ledger = ledgerQuery();
  const rows = $derived(
    $ledger ? accountRows($ledger, appStatus.today).filter((a) => !isLiability(a.kind)) : [],
  );
  const active = $derived(rows.filter((a) => a.status === 'active'));
  const archived = $derived(rows.filter((a) => a.status === 'archived'));
  const total = $derived(sumCents(active.map((a) => a.balance)));
  let showArchived = $state(false);
</script>

{#if $ledger}
  {#if !rows.length}
    <Card>
      <EmptyState
        icon={Wallet}
        title="Sin cuentas"
        text="Crea tus cuentas de ahorros, corriente, efectivo, Nequi, Daviplata u otras billeteras."
      >
        <Button onclick={() => ui.newAccount()}>
          <Plus size={18} aria-hidden="true" /> Crear cuenta
        </Button>
      </EmptyState>
    </Card>
  {:else}
    <div class="stack">
      <Card tone="mint">
        <p class="label">Saldo en tus cuentas</p>
        <div data-testid="accounts-total"><Money value={total} size="large" /></div>
      </Card>

      <Card padded={false}>
        <ul class="list">
          {#each active as a (a.id)}
            <li>
              <a class="row" href={href(`/cuentas/cuenta/${a.id}`)} data-testid="account-row">
                <span class="text">
                  <span class="name">{a.name}</span>
                  <span class="sub">
                    {accountTypeLabel(a)}{a.isLiquid ? '' : ' · No disponible'}
                  </span>
                </span>
                <Money value={a.balance} size="small" />
                <ChevronRight size={18} aria-hidden="true" />
              </a>
            </li>
          {/each}
        </ul>
      </Card>

      <Button variant="secondary" full onclick={() => ui.newAccount()}>
        <Plus size={18} aria-hidden="true" /> Nueva cuenta
      </Button>

      {#if archived.length}
        <button type="button" class="toggle" onclick={() => (showArchived = !showArchived)}>
          {showArchived ? 'Ocultar' : 'Ver'} cuentas archivadas ({archived.length})
        </button>
        {#if showArchived}
          <Card padded={false}>
            <ul class="list">
              {#each archived as a (a.id)}
                <li>
                  <a class="row muted" href={href(`/cuentas/cuenta/${a.id}`)}>
                    <span class="text">
                      <span class="name">{a.name}</span>
                      <span class="sub">Archivada · {accountTypeLabel(a)}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </a>
                </li>
              {/each}
            </ul>
          </Card>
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
  .list {
    list-style: none;
    margin: 0;
    padding: 0 var(--space-5);
  }
  .list li + li {
    border-top: 1px solid var(--border);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 64px;
    color: var(--text);
    text-decoration: none;
  }
  .row > :global(svg) {
    color: var(--text-2);
    flex: none;
  }
  .muted {
    opacity: 0.7;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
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
