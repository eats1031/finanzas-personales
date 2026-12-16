<script lang="ts">
  import {
    Archive,
    ArchiveRestore,
    ArrowLeft,
    HandCoins,
    Pencil,
    Scale,
    Sparkles,
    Trash2,
  } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import IconButton from '$ui/components/IconButton.svelte';
  import ProgressBar from '$ui/components/ProgressBar.svelte';
  import MovementList from '$features/movements/MovementList.svelte';
  import { ledgerQuery, accountRows } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import {
    DEBT_TYPE_LABELS,
    FREQUENCY_LABELS,
    debtStatus,
    type DebtFrequency,
  } from '$domain/debts/debts';
  import { formatBp } from '$domain/cards/cards';
  import { buildMovementItems, filterMovements } from '$domain/movements/view';
  import { formatDateCO } from '$domain/dates/dates';
  import { sumCents } from '$domain/money/money';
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
  const details = $derived($ledger?.debtDetails.find((d) => d.accountId === id));
  const info = $derived(
    account && details ? debtStatus(details, account.balance, appStatus.today) : undefined,
  );
  const items = $derived(
    $ledger ? filterMovements(buildMovementItems($ledger, appStatus.today), { accountId: id }) : [],
  );
  const payments = $derived(items.filter((i) => i.kind === 'debt_payment' && !i.pending));
  const paidCapital = $derived(sumCents(payments.map((p) => p.toAmount ?? 0)));
  const paidInterest = $derived(sumCents(payments.map((p) => p.interest ?? 0)));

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
    await run(() => deleteAccount(id), 'Deuda eliminada.');
    router.go('/cuentas/deudas');
  }
</script>

<header class="top">
  <IconButton label="Volver a deudas" href={href('/cuentas/deudas')}>
    <ArrowLeft size={22} />
  </IconButton>
</header>

{#if $ledger && (!account || !details)}
  <Card>
    <EmptyState icon={HandCoins} title="Esta deuda no existe" text="Puede que se haya eliminado." />
  </Card>
{:else if account && details && info}
  <div class="stack">
    <div class="head">
      <p class="type">
        {DEBT_TYPE_LABELS[details.debtType]} · {details.creditor}{account.status === 'archived'
          ? ' · Archivada'
          : ''}
      </p>
      <h1>{account.name}</h1>
      <p class="label">Saldo pendiente</p>
      <div data-testid="debt-pending"><Money value={info.pending} size="hero" /></div>
    </div>

    <Card>
      <ProgressBar value={info.progress} label="Deuda pagada" kind="progress" />
      <p class="progress-text" data-testid="debt-progress">
        {info.progress} % pagado del valor inicial
      </p>
      <dl class="grid">
        <div>
          <dt>Valor inicial</dt>
          <dd><Money value={info.principal} size="small" /></dd>
        </div>
        <div>
          <dt>Cuota</dt>
          <dd>
            {#if details.installment}<Money value={details.installment} size="small" />{:else}—{/if}
          </dd>
        </div>
        <div>
          <dt>Frecuencia</dt>
          <dd>{FREQUENCY_LABELS[details.frequency as DebtFrequency]}</dd>
        </div>
        <div>
          <dt>Próximo pago</dt>
          <dd>{info.nextDue ? formatDateCO(info.nextDue) : info.pending === 0 ? 'Pagada' : '—'}</dd>
        </div>
        <div>
          <dt>Finalización{info.estimatedFromInstallment ? ' estimada' : ''}</dt>
          <dd>{info.estimatedEnd ? formatDateCO(info.estimatedEnd) : '—'}</dd>
        </div>
        <div>
          <dt>Tasa E.A.</dt>
          <dd>{details.rateBp !== undefined ? formatBp(details.rateBp) : '—'}</dd>
        </div>
      </dl>
      {#if info.estimatedFromInstallment}
        <p class="note">La fecha estimada usa la cuota sin intereses: es una aproximación.</p>
      {/if}
    </Card>

    {#if account.status === 'active' && info.pending > 0}
      <div class="actions">
        <Button
          onclick={() => ui.newMovement('debt_payment', { toAccountId: id })}
          data-testid="debt-pay"
        >
          <HandCoins size={18} aria-hidden="true" /> Registrar pago
        </Button>
      </div>
    {/if}

    <Card title="Abonos">
      <dl class="grid">
        <div>
          <dt>Pagos registrados</dt>
          <dd>{payments.length}</dd>
        </div>
        <div>
          <dt>Extraordinarios</dt>
          <dd>{payments.filter((p) => p.extraPayment).length}</dd>
        </div>
        <div>
          <dt>Capital abonado</dt>
          <dd><Money value={paidCapital} size="small" /></dd>
        </div>
        <div>
          <dt>Intereses pagados</dt>
          <dd><Money value={paidInterest} size="small" /></dd>
        </div>
      </dl>
    </Card>

    <Card title="Historial">
      {#if items.length}
        <MovementList {items} perspectiveAccountId={id} />
      {:else}
        <EmptyState
          icon={Sparkles}
          title="Sin abonos todavía"
          text="Cada pago o abono extraordinario aparecerá aquí."
        />
      {/if}
    </Card>

    <div class="manage">
      <Button variant="ghost" onclick={() => ui.editDebt(id)}>
        <Pencil size={18} aria-hidden="true" /> Editar deuda
      </Button>
      {#if account.status === 'active'}
        <Button variant="ghost" onclick={() => ui.adjustAccount(id)}>
          <Scale size={18} aria-hidden="true" /> Ajustar saldo pendiente
        </Button>
        <Button variant="ghost" onclick={() => run(() => archiveAccount(id), 'Deuda archivada.')}>
          <Archive size={18} aria-hidden="true" /> Archivar
        </Button>
      {:else}
        <Button
          variant="ghost"
          onclick={() => run(() => unarchiveAccount(id), 'Deuda reactivada.')}
        >
          <ArchiveRestore size={18} aria-hidden="true" /> Reactivar
        </Button>
      {/if}
      {#if account.movementCount === 0}
        <Button variant="destructive" onclick={remove}>
          <Trash2 size={18} aria-hidden="true" />
          {confirmDelete ? 'Toca otra vez para eliminar' : 'Eliminar deuda'}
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
  .type,
  .label {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .progress-text {
    margin-top: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .grid {
    margin: var(--space-4) 0 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3) var(--space-4);
  }
  .grid dt {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .grid dd {
    margin: 2px 0 0;
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
  }
  .note {
    margin-top: var(--space-3);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .actions {
    display: grid;
  }
  .manage {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
