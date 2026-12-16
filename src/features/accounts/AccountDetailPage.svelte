<script lang="ts">
  import {
    ArrowLeft,
    Archive,
    ArchiveRestore,
    Pencil,
    Plus,
    Receipt,
    Scale,
    Trash2,
  } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import IconButton from '$ui/components/IconButton.svelte';
  import MovementList from '$features/movements/MovementList.svelte';
  import { ledgerQuery, accountRows } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { accountTypeLabel } from '$domain/accounts/accounts';
  import { buildMovementItems, filterMovements } from '$domain/movements/view';
  import { formatDateCO } from '$domain/dates/dates';
  import { archiveAccount, deleteAccount, unarchiveAccount } from '$data/repositories/accounts';
  import { ValidationError } from '$domain/validation/errors';
  import { href } from '$app/routes';
  import { router } from '$app/router.svelte';

  let { id }: { id: string } = $props();
  const ledger = ledgerQuery();
  let confirmDelete = $state(false);

  const account = $derived(
    $ledger ? accountRows($ledger, appStatus.today).find((a) => a.id === id) : undefined,
  );
  const items = $derived(
    $ledger ? filterMovements(buildMovementItems($ledger, appStatus.today), { accountId: id }) : [],
  );

  async function run(action: () => Promise<void>, ok: string) {
    try {
      await action();
      toasts.show('success', ok);
    } catch (error) {
      toasts.show(
        'error',
        error instanceof ValidationError
          ? error.message
          : 'No se pudo completar. Tus datos no cambiaron.',
      );
    }
  }

  async function remove() {
    if (!confirmDelete) {
      confirmDelete = true;
      return;
    }
    await run(() => deleteAccount(id), 'Cuenta eliminada.');
    router.go('/cuentas');
  }
</script>

<header class="top">
  <IconButton label="Volver a cuentas" href={href('/cuentas')}><ArrowLeft size={22} /></IconButton>
</header>

{#if $ledger && !account}
  <Card>
    <EmptyState icon={Receipt} title="Esta cuenta no existe" text="Puede que se haya eliminado." />
  </Card>
{:else if account}
  <div class="stack">
    <div class="head">
      <p class="type">
        {accountTypeLabel(account)}{account.status === 'archived' ? ' · Archivada' : ''}
      </p>
      <h1>{account.name}</h1>
      <div data-testid="account-balance"><Money value={account.balance} size="hero" /></div>
    </div>

    {#if account.status === 'active'}
      <div class="actions">
        <Button variant="secondary" onclick={() => ui.newMovement('expense', id)}>
          <Plus size={18} aria-hidden="true" /> Movimiento
        </Button>
        <Button
          variant="secondary"
          onclick={() => ui.adjustAccount(id)}
          data-testid="adjust-balance"
        >
          <Scale size={18} aria-hidden="true" /> Ajustar saldo
        </Button>
      </div>
    {/if}

    <Card title="Información">
      <dl class="info">
        <div>
          <dt>Tipo</dt>
          <dd>{accountTypeLabel(account)}</dd>
        </div>
        <div>
          <dt>Saldo inicial</dt>
          <dd><Money value={account.openingBalance} size="small" /></dd>
        </div>
        <div>
          <dt>Fecha del saldo inicial</dt>
          <dd>{formatDateCO(account.openingDate)}</dd>
        </div>
        <div>
          <dt>Creada en la app</dt>
          <dd>{formatDateCO(account.createdAt.slice(0, 10))}</dd>
        </div>
        <div>
          <dt>Cuenta como disponible</dt>
          <dd>{account.isLiquid ? 'Sí' : 'No'}</dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>{account.status === 'active' ? 'Activa' : 'Archivada'}</dd>
        </div>
        <div>
          <dt>Movimientos</dt>
          <dd>{items.length}</dd>
        </div>
      </dl>
    </Card>

    <Card title="Historial">
      {#if items.length}
        <MovementList {items} perspectiveAccountId={id} />
      {:else}
        <EmptyState
          icon={Receipt}
          title="Sin movimientos"
          text="Los ingresos, gastos y transferencias de esta cuenta aparecerán aquí."
        />
      {/if}
    </Card>

    <div class="manage">
      <Button variant="ghost" onclick={() => ui.editAccount(id)}>
        <Pencil size={18} aria-hidden="true" /> Editar cuenta
      </Button>
      {#if account.status === 'active'}
        <Button
          variant="ghost"
          onclick={() => run(() => archiveAccount(id), 'Cuenta archivada.')}
          data-testid="archive-account"
        >
          <Archive size={18} aria-hidden="true" /> Archivar
        </Button>
      {:else}
        <Button
          variant="ghost"
          onclick={() => run(() => unarchiveAccount(id), 'Cuenta reactivada.')}
        >
          <ArchiveRestore size={18} aria-hidden="true" /> Reactivar
        </Button>
      {/if}
      {#if account.movementCount === 0}
        <Button variant="destructive" onclick={remove} data-testid="delete-account">
          <Trash2 size={18} aria-hidden="true" />
          {confirmDelete ? 'Toca otra vez para eliminar' : 'Eliminar cuenta'}
        </Button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .top {
    margin: 0 0 var(--space-2) -10px;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .head h1 {
    font-size: var(--fs-title);
    font-weight: var(--fw-semibold);
    letter-spacing: -0.02em;
    line-height: var(--lh-tight);
    margin-bottom: var(--space-2);
  }
  .type {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
  }
  .info {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .info div {
    display: flex;
    justify-content: space-between;
    gap: var(--space-4);
    font-size: var(--fs-secondary);
  }
  dt {
    color: var(--text-2);
  }
  dd {
    margin: 0;
    text-align: right;
  }
  .manage {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
