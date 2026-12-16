<script lang="ts">
  import {
    ArrowDownLeft,
    ArrowLeftRight,
    ArrowUpRight,
    Banknote,
    CreditCard,
    HandCoins,
    Landmark,
    Scale,
  } from '@lucide/svelte';
  import Money from '$ui/components/Money.svelte';
  import type { MovementItem } from '$domain/movements/view';
  import { formatDateCO } from '$domain/dates/dates';
  import { TWO_ACCOUNT_KINDS, isMovementKind } from '$domain/operations/movements';

  interface Props {
    item: MovementItem;
    onselect: (id: string) => void;
    /** Muestra el movimiento desde una cuenta: entre dos cuentas, es entrada o salida. */
    perspectiveAccountId?: string;
  }
  let { item, onselect, perspectiveAccountId }: Props = $props();

  const ICONS = {
    income: ArrowUpRight,
    expense: ArrowDownLeft,
    transfer: ArrowLeftRight,
    adjustment: Scale,
    card_purchase: CreditCard,
    interest: CreditCard,
    fee: CreditCard,
    card_advance: Banknote,
    card_payment: Landmark,
    debt_payment: HandCoins,
    loan_disbursement: Banknote,
  } as const;

  const twoAccounts = $derived(isMovementKind(item.kind) && TWO_ACCOUNT_KINDS.has(item.kind));
  const Icon = $derived(ICONS[item.kind as keyof typeof ICONS] ?? Scale);
  const tone = $derived(
    item.kind === 'income' ? 'pos' : item.expenseEffect > 0 && !twoAccounts ? 'neg' : 'info',
  );
  const subtitle = $derived(
    twoAccounts
      ? `${item.accountName} → ${item.toAccountName ?? ''}`
      : item.kind === 'adjustment'
        ? `Ajuste · ${item.accountName}`
        : `${item.categoryName ?? 'Sin categoría'} · ${item.accountName}`,
  );
  const shown = $derived.by(() => {
    if (!twoAccounts || !perspectiveAccountId) return item.amount;
    return item.accountId === perspectiveAccountId
      ? -item.magnitude
      : (item.toAmount ?? item.magnitude);
  });
  const asFlow = $derived(!twoAccounts || !!perspectiveAccountId);
</script>

<button type="button" class="row" onclick={() => onselect(item.id)} data-testid="movement-row">
  <span class="icon {tone}"><Icon size={18} aria-hidden="true" /></span>
  <span class="text">
    <span class="title">{item.description}</span>
    <span class="sub">{subtitle}</span>
  </span>
  <span class="amount">
    <Money value={shown} mode={asFlow ? 'flow' : 'plain'} size="small" />
    {#if item.pending}<span class="pending">Programado · {formatDateCO(item.date)}</span>{/if}
  </span>
</button>

<style>
  .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 60px;
    padding: var(--space-2) 0;
    border: 0;
    background: transparent;
    text-align: left;
    color: var(--text);
  }
  .icon {
    flex: none;
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: 50%;
  }
  .pos {
    background: var(--mint-soft);
    color: var(--positive);
  }
  .neg {
    background: var(--negative-soft);
    color: var(--negative);
  }
  .info {
    background: var(--sky-soft);
    color: var(--info);
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .title,
  .sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title {
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
  }
  .sub {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .amount {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
  }
  .pending {
    font-size: 11px;
    font-weight: var(--fw-medium);
    color: var(--warning);
    background: var(--warning-soft);
    padding: 1px 6px;
    border-radius: var(--radius-pill);
  }
</style>
