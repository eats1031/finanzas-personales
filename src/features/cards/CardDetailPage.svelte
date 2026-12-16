<script lang="ts">
  import {
    Archive,
    ArchiveRestore,
    ArrowLeft,
    Banknote,
    CreditCard,
    Landmark,
    Pencil,
    Receipt,
    Scale,
    ShoppingBag,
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
  import { cardStatus, formatBp, planProgress } from '$domain/cards/cards';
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
  const details = $derived($ledger?.cardDetails.find((d) => d.accountId === id));
  const info = $derived(
    account && details ? cardStatus(details, account.balance, appStatus.today) : undefined,
  );
  const items = $derived(
    $ledger ? filterMovements(buildMovementItems($ledger, appStatus.today), { accountId: id }) : [],
  );

  /** Compras diferidas de esta tarjeta con su avance. */
  const plans = $derived.by(() => {
    if (!$ledger) return [];
    const txById = new Map($ledger.transactions.map((t) => [t.id, t]));
    const cardTx = new Set(items.map((i) => i.id));
    return $ledger.installmentPlans
      .filter((p) => cardTx.has(p.transactionId))
      .map((p) => ({
        plan: p,
        tx: txById.get(p.transactionId),
        progress: planProgress(p, appStatus.today),
      }))
      .filter((p) => p.progress.next !== null)
      .sort((a, b) => (a.progress.next!.date < b.progress.next!.date ? -1 : 1));
  });
  /** Cuotas que se facturan en el próximo corte (estimado, sin intereses). */
  const nextStatementInstallments = $derived(
    info
      ? sumCents(
          plans.flatMap((p) =>
            p.plan.schedule.filter((s) => s.date === info.nextStatement).map((s) => s.amount),
          ),
        )
      : 0,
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
    await run(() => deleteAccount(id), 'Tarjeta eliminada.');
    router.go('/cuentas/tarjetas');
  }
</script>

<header class="top">
  <IconButton label="Volver a tarjetas" href={href('/cuentas/tarjetas')}>
    <ArrowLeft size={22} />
  </IconButton>
</header>

{#if $ledger && (!account || !details)}
  <Card>
    <EmptyState
      icon={CreditCard}
      title="Esta tarjeta no existe"
      text="Puede que se haya eliminado."
    />
  </Card>
{:else if account && details && info}
  <div class="stack">
    <div class="head">
      <p class="type">
        Tarjeta de crédito{account.institution ? ` · ${account.institution}` : ''}{details.last4
          ? ` · ·· ${details.last4}`
          : ''}{account.status === 'archived' ? ' · Archivada' : ''}
      </p>
      <h1>{account.name}</h1>
      <p class="label">Deuda actual</p>
      <div data-testid="card-debt"><Money value={info.debt} size="hero" /></div>
    </div>

    <Card>
      <ProgressBar value={info.utilization} label="Uso del cupo" />
      <dl class="grid">
        <div>
          <dt>Cupo total</dt>
          <dd><Money value={info.limit} size="small" /></dd>
        </div>
        <div>
          <dt>Utilizado</dt>
          <dd><Money value={info.debt} size="small" /></dd>
        </div>
        <div>
          <dt>Disponible</dt>
          <dd data-testid="card-available"><Money value={info.available} size="small" /></dd>
        </div>
        <div>
          <dt>Utilización</dt>
          <dd data-testid="card-utilization">{info.utilization} %</dd>
        </div>
        <div>
          <dt>Próximo corte</dt>
          <dd>{formatDateCO(info.nextStatement)}</dd>
        </div>
        <div>
          <dt>Próxima fecha de pago</dt>
          <dd>{formatDateCO(info.nextDue)}</dd>
        </div>
      </dl>
      {#if nextStatementInstallments > 0}
        <p class="note">
          Cuotas que se facturan en el próximo corte: <Money
            value={nextStatementInstallments}
            size="small"
          />
          (estimado, sin intereses).
        </p>
      {/if}
    </Card>

    {#if account.status === 'active'}
      <div class="actions">
        <Button
          variant="secondary"
          onclick={() => ui.newMovement('card_purchase', id)}
          data-testid="card-purchase"
        >
          <ShoppingBag size={18} aria-hidden="true" /> Compra
        </Button>
        <Button
          variant="secondary"
          onclick={() => ui.newMovement('card_payment', { toAccountId: id })}
          data-testid="card-pay"
        >
          <Landmark size={18} aria-hidden="true" /> Pagar
        </Button>
        <Button
          variant="secondary"
          onclick={() => ui.newMovement('interest', id)}
          data-testid="card-charge"
        >
          <Receipt size={18} aria-hidden="true" /> Cargo
        </Button>
        <Button variant="secondary" onclick={() => ui.newMovement('card_advance', id)}>
          <Banknote size={18} aria-hidden="true" /> Avance
        </Button>
      </div>
    {/if}

    {#if plans.length}
      <Card title="Compras diferidas" testid="installment-plans">
        <ul class="plans">
          {#each plans as p (p.plan.id)}
            <li>
              <div class="plan-head">
                <span class="plan-name">{p.tx?.description ?? 'Compra'}</span>
                <span class="plan-count">
                  Cuota {p.progress.next?.number} de {p.plan.installments}
                </span>
              </div>
              <ProgressBar
                value={(p.progress.billed * 100) / p.plan.installments}
                label="Cuotas facturadas"
                kind="progress"
              />
              <div class="plan-foot">
                <span>
                  Próxima: <Money value={p.progress.next?.amount ?? 0} size="small" /> · {formatDateCO(
                    p.progress.next!.date,
                  )}
                </span>
                <span>Por facturar: <Money value={p.progress.remaining} size="small" /></span>
              </div>
            </li>
          {/each}
        </ul>
      </Card>
    {/if}

    <Card title="Historial de compras y pagos">
      {#if items.length}
        <MovementList {items} perspectiveAccountId={id} />
      {:else}
        <EmptyState
          icon={Receipt}
          title="Sin movimientos"
          text="Las compras, pagos, intereses y cargos aparecerán aquí."
        />
      {/if}
    </Card>

    <Card title="Información">
      <dl class="info">
        <div>
          <dt>Día de corte</dt>
          <dd>{details.statementDay}</dd>
        </div>
        <div>
          <dt>Día límite de pago</dt>
          <dd>{details.dueDay}</dd>
        </div>
        <div>
          <dt>Tasa E.A.</dt>
          <dd>{details.rateBp !== undefined ? formatBp(details.rateBp) : 'No registrada'}</dd>
        </div>
        <div>
          <dt>Cuota de manejo</dt>
          <dd>
            {#if details.handlingFee}<Money value={details.handlingFee} size="small" />{:else}No
              registrada{/if}
          </dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>{account.status === 'active' ? 'Activa' : 'Archivada'}</dd>
        </div>
      </dl>
    </Card>

    <div class="manage">
      <Button variant="ghost" onclick={() => ui.editCard(id)}>
        <Pencil size={18} aria-hidden="true" /> Editar tarjeta
      </Button>
      {#if account.status === 'active'}
        <Button variant="ghost" onclick={() => ui.adjustAccount(id)}>
          <Scale size={18} aria-hidden="true" /> Ajustar deuda al extracto
        </Button>
        <Button variant="ghost" onclick={() => run(() => archiveAccount(id), 'Tarjeta archivada.')}>
          <Archive size={18} aria-hidden="true" /> Archivar
        </Button>
      {:else}
        <Button
          variant="ghost"
          onclick={() => run(() => unarchiveAccount(id), 'Tarjeta reactivada.')}
        >
          <ArchiveRestore size={18} aria-hidden="true" /> Reactivar
        </Button>
      {/if}
      {#if account.movementCount === 0}
        <Button variant="destructive" onclick={remove}>
          <Trash2 size={18} aria-hidden="true" />
          {confirmDelete ? 'Toca otra vez para eliminar' : 'Eliminar tarjeta'}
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
  .grid {
    margin: var(--space-4) 0 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3) var(--space-4);
  }
  .grid dt,
  .info dt {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .grid dd {
    margin: 2px 0 0;
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
  }
  .note {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: baseline;
    margin-top: var(--space-3);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
  }
  .plans {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .plan-head,
  .plan-foot {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: 6px;
  }
  .plan-foot {
    margin: 6px 0 0;
    font-size: var(--fs-caption);
    color: var(--text-2);
    flex-wrap: wrap;
  }
  .plan-foot span {
    display: inline-flex;
    gap: 4px;
    align-items: baseline;
  }
  .plan-name {
    font-weight: var(--fw-medium);
    font-size: var(--fs-secondary);
  }
  .plan-count {
    font-size: var(--fs-caption);
    color: var(--text-2);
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
  .info dd {
    margin: 0;
    text-align: right;
  }
  .manage {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
