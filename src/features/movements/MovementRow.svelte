<script lang="ts">
  import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Scale } from '@lucide/svelte';
  import Money from '$ui/components/Money.svelte';
  import type { MovementItem } from '$domain/movements/view';
  import { formatDateCO } from '$domain/dates/dates';

  interface Props {
    item: MovementItem;
    onselect: (id: string) => void;
    /** Muestra el movimiento desde una cuenta: una transferencia es entrada o salida. */
    perspectiveAccountId?: string;
  }
  let { item, onselect, perspectiveAccountId }: Props = $props();

  const Icon = $derived(
    item.kind === 'income'
      ? ArrowUpRight
      : item.kind === 'expense'
        ? ArrowDownLeft
        : item.kind === 'transfer'
          ? ArrowLeftRight
          : Scale,
  );
  const tone = $derived(item.kind === 'income' ? 'pos' : item.kind === 'expense' ? 'neg' : 'info');
  const subtitle = $derived(
    item.kind === 'transfer'
      ? `${item.accountName} → ${item.toAccountName ?? ''}`
      : item.kind === 'adjustment'
        ? `Ajuste · ${item.accountName}`
        : `${item.categoryName ?? 'Sin categoría'} · ${item.accountName}`,
  );
  const shown = $derived.by(() => {
    if (item.kind !== 'transfer' || !perspectiveAccountId) return item.amount;
    return item.accountId === perspectiveAccountId ? -item.magnitude : item.magnitude;
  });
  const asFlow = $derived(item.kind !== 'transfer' || !!perspectiveAccountId);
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
