<script lang="ts">
  import {
    ArrowDownLeft,
    ArrowLeftRight,
    ArrowUpRight,
    CreditCard,
    HandCoins,
    Landmark,
  } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import { ui } from '$stores/ui.svelte';

  import type { CreatableKind } from '$stores/ui.svelte';

  const OPTIONS = [
    {
      kind: 'expense',
      label: 'Gasto',
      text: 'Una compra o pago desde tus cuentas',
      icon: ArrowDownLeft,
      tone: 'neg',
    },
    {
      kind: 'income',
      label: 'Ingreso',
      text: 'Salario, quincena, comisiones u otros',
      icon: ArrowUpRight,
      tone: 'pos',
    },
    {
      kind: 'transfer',
      label: 'Transferencia',
      text: 'Entre tus propias cuentas',
      icon: ArrowLeftRight,
      tone: 'info',
    },
    {
      kind: 'card_purchase',
      label: 'Compra con tarjeta',
      text: 'A una cuota o diferida',
      icon: CreditCard,
      tone: 'info',
    },
    {
      kind: 'card_payment',
      label: 'Pago de tarjeta',
      text: 'Baja la deuda sin crear otro gasto',
      icon: Landmark,
      tone: 'info',
    },
    {
      kind: 'debt_payment',
      label: 'Abono a deuda',
      text: 'Cuota o abono extraordinario de una deuda',
      icon: HandCoins,
      tone: 'info',
    },
  ] as const;
</script>

<Sheet
  open={ui.quickAdd}
  onclose={() => (ui.quickAdd = false)}
  title="Registrar"
  testid="quick-add"
>
  <ul class="options">
    {#each OPTIONS as option (option.kind)}
      {@const Icon = option.icon}
      <li>
        <button
          type="button"
          onclick={() => ui.newMovement(option.kind as CreatableKind)}
          data-testid="quick-{option.kind}"
        >
          <span class="icon {option.tone}"><Icon size={20} aria-hidden="true" /></span>
          <span class="text">
            <span class="name">{option.label}</span>
            <span class="desc">{option.text}</span>
          </span>
        </button>
      </li>
    {/each}
  </ul>
</Sheet>

<style>
  .options {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 60px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-button);
    background: var(--surface);
    text-align: left;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    flex: none;
    border-radius: 50%;
  }
  .neg {
    background: var(--negative-soft);
    color: var(--negative);
  }
  .pos {
    background: var(--mint-soft);
    color: var(--positive);
  }
  .info {
    background: var(--sky-soft);
    color: var(--info);
  }
  .text {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-size: var(--fs-secondary);
    font-weight: var(--fw-semibold);
  }
  .desc {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
</style>
