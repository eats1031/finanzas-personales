<script lang="ts">
  import { frequencyText, recurrenceTitle } from '$domain/recurrences/recurrences';
  import { untrack } from 'svelte';
  import { Copy, Pencil, Trash2 } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { buildMovementItems } from '$domain/movements/view';
  import {
    MOVEMENT_KIND_LABELS,
    PAYMENT_METHODS,
    isPhase2Kind,
    isMovementKind,
    TWO_ACCOUNT_KINDS,
  } from '$domain/operations/movements';
  import { formatDateCO } from '$domain/dates/dates';
  import { planProgress } from '$domain/cards/cards';
  import { deleteMovement } from '$data/repositories/movements';
  import { ValidationError } from '$domain/validation/errors';

  const ledger = ledgerQuery();
  let confirming = $state(false);
  let busy = $state(false);

  const item = $derived.by(() => {
    if (!ui.detail || !$ledger) return null;
    const tx = $ledger.transactions.find((t) => t.id === ui.detail);
    if (!tx) return null;
    return buildMovementItems({ ...$ledger, transactions: [tx] }, appStatus.today)[0] ?? null;
  });
  const twoAccounts = $derived(
    !!item && isMovementKind(item.kind) && TWO_ACCOUNT_KINDS.has(item.kind),
  );
  const plan = $derived(
    item ? $ledger?.installmentPlans.find((p) => p.transactionId === item.id) : undefined,
  );

  const tx = $derived(item ? $ledger?.transactions.find((t) => t.id === item.id) : undefined);
  const recurrence = $derived(
    tx?.recurrenceId ? $ledger?.recurrences.find((r) => r.id === tx.recurrenceId) : undefined,
  );
  const contribution = $derived(
    item ? $ledger?.goalContributions.find((c) => c.transactionId === item.id) : undefined,
  );
  const goalName = $derived(
    contribution ? $ledger?.goals.find((g) => g.id === contribution.goalId)?.name : undefined,
  );

  $effect(() => {
    if (ui.detail) untrack(() => (confirming = false));
  });

  async function remove() {
    if (!item || busy) return;
    if (!confirming) {
      confirming = true;
      return;
    }
    busy = true;
    try {
      await deleteMovement(item.id);
      toasts.show('success', 'Movimiento eliminado.');
      ui.detail = null;
    } catch (error) {
      toasts.show(
        'error',
        error instanceof ValidationError
          ? error.message
          : 'No se pudo eliminar. Tus datos no cambiaron.',
      );
    } finally {
      busy = false;
    }
  }
</script>

<Sheet
  open={ui.detail !== null && item !== null}
  title={item
    ? (MOVEMENT_KIND_LABELS[item.kind as keyof typeof MOVEMENT_KIND_LABELS] ?? 'Movimiento')
    : ''}
  onclose={() => (ui.detail = null)}
  testid="movement-detail"
>
  {#if item}
    <div class="hero">
      <Money value={item.amount} mode={twoAccounts ? 'plain' : 'flow'} size="large" />
      <p class="desc">{item.description}</p>
    </div>
    <dl class="info">
      <div>
        <dt>Fecha</dt>
        <dd>{formatDateCO(item.date)}{item.pending ? ' · Programado' : ''}</dd>
      </div>
      {#if twoAccounts}
        <div>
          <dt>Desde</dt>
          <dd>{item.accountName}</dd>
        </div>
        <div>
          <dt>Hacia</dt>
          <dd>{item.toAccountName}</dd>
        </div>
      {:else}
        <div>
          <dt>Cuenta</dt>
          <dd>{item.accountName}</dd>
        </div>
      {/if}
      {#if item.categoryName && item.kind !== 'adjustment'}
        <div>
          <dt>Categoría</dt>
          <dd>{item.categoryName}</dd>
        </div>
      {/if}
      {#if item.kind === 'debt_payment'}
        <div>
          <dt>Capital</dt>
          <dd><Money value={item.toAmount ?? 0} size="small" /></dd>
        </div>
        <div>
          <dt>Intereses</dt>
          <dd><Money value={item.interest ?? 0} size="small" /></dd>
        </div>
        <div>
          <dt>Tipo de pago</dt>
          <dd>{item.extraPayment ? 'Abono extraordinario' : 'Cuota'}</dd>
        </div>
      {/if}
      {#if plan}
        <div>
          <dt>Cuotas</dt>
          <dd>{planProgress(plan, appStatus.today).billed} de {plan.installments} facturadas</dd>
        </div>
      {/if}
      {#if item.paymentMethod}
        <div>
          <dt>Medio de pago</dt>
          <dd>
            {PAYMENT_METHODS[item.paymentMethod as keyof typeof PAYMENT_METHODS] ??
              item.paymentMethod}
          </dd>
        </div>
      {/if}
      {#if recurrence}
        <div>
          <dt>Programado</dt>
          <dd>{recurrenceTitle(recurrence)} · {frequencyText(recurrence)}</dd>
        </div>
      {/if}
      {#if goalName}
        <div>
          <dt>Meta de ahorro</dt>
          <dd>{contribution!.amount > 0 ? 'Aporte a' : 'Retiro de'} {goalName}</dd>
        </div>
      {/if}
      {#if item.notes}<div class="notes">
          <dt>Observaciones</dt>
          <dd>{item.notes}</dd>
        </div>{/if}
    </dl>

    {#if isPhase2Kind(item.kind)}
      <div class="actions">
        {#if !goalName}
          <Button variant="secondary" onclick={() => ui.editMovement(item.id)}>
            <Pencil size={18} aria-hidden="true" /> Editar
          </Button>
        {/if}
        {#if item.kind !== 'adjustment' && item.kind !== 'loan_disbursement'}
          <Button variant="secondary" onclick={() => ui.duplicateMovement(item.id)}>
            <Copy size={18} aria-hidden="true" /> Duplicar
          </Button>
        {/if}
        <Button
          variant="destructive"
          onclick={remove}
          disabled={busy}
          data-testid="delete-movement"
        >
          <Trash2 size={18} aria-hidden="true" />
          {confirming ? 'Toca otra vez para eliminar' : 'Eliminar'}
        </Button>
      </div>
      {#if confirming}
        <p class="warn">
          Se eliminará este movimiento y se recalcularán los saldos.{goalName
            ? ' También se quitará de la meta.'
            : ''}{recurrence ? ' La fecha programada no vuelve a quedar pendiente.' : ''}
        </p>
      {/if}
    {/if}
  {/if}
</Sheet>

<style>
  .hero {
    text-align: center;
    padding: var(--space-2) 0 var(--space-5);
  }
  .desc {
    margin-top: var(--space-1);
    color: var(--text-2);
    font-size: var(--fs-secondary);
  }
  .info {
    margin: 0 0 var(--space-5);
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
  .info .notes {
    flex-direction: column;
    gap: 2px;
  }
  .notes dd {
    text-align: left;
    white-space: pre-wrap;
  }
  dt {
    color: var(--text-2);
  }
  dd {
    margin: 0;
    text-align: right;
  }
  .actions {
    display: grid;
    gap: var(--space-2);
  }
  .warn {
    margin-top: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--negative);
    text-align: center;
  }
</style>
