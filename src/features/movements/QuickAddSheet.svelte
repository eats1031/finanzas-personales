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

  type Ready = 'expense' | 'income' | 'transfer';
  const READY = new Set<string>(['expense', 'income', 'transfer']);

  const OPTIONS = [
    {
      kind: 'expense',
      label: 'Gasto',
      text: 'Una compra o pago desde tus cuentas',
      icon: ArrowDownLeft,
      tone: 'neg',
      phase: 2,
    },
    {
      kind: 'income',
      label: 'Ingreso',
      text: 'Salario, quincena, comisiones u otros',
      icon: ArrowUpRight,
      tone: 'pos',
      phase: 2,
    },
    {
      kind: 'transfer',
      label: 'Transferencia',
      text: 'Entre tus propias cuentas',
      icon: ArrowLeftRight,
      tone: 'info',
      phase: 2,
    },
    {
      kind: 'card_purchase',
      label: 'Compra con tarjeta',
      text: 'A una cuota o diferida',
      icon: CreditCard,
      tone: 'info',
      phase: 3,
    },
    {
      kind: 'card_payment',
      label: 'Pago de tarjeta',
      text: 'Baja la deuda sin crear otro gasto',
      icon: Landmark,
      tone: 'info',
      phase: 3,
    },
    {
      kind: 'debt_payment',
      label: 'Abono a deuda',
      text: 'Cuota o abono extraordinario',
      icon: HandCoins,
      tone: 'info',
      phase: 3,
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
          disabled={!READY.has(option.kind)}
          aria-describedby={READY.has(option.kind) ? undefined : `phase-${option.kind}`}
          onclick={() => ui.newMovement(option.kind as Ready)}
          data-testid="quick-{option.kind}"
        >
          <span class="icon {option.tone}"><Icon size={20} aria-hidden="true" /></span>
          <span class="text">
            <span class="name">{option.label}</span>
            <span class="desc">{option.text}</span>
          </span>
          {#if !READY.has(option.kind)}
            <span class="phase" id="phase-{option.kind}">Fase {option.phase}</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
  <p class="note">
    Esta es la vista previa de la Fase 1: el registro de movimientos se habilita a partir de la Fase
    2.
  </p>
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
  button:disabled {
    cursor: default;
    opacity: 0.6;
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
  .phase {
    font-size: 12px;
    font-weight: var(--fw-medium);
    color: var(--warning);
    background: var(--warning-soft);
    padding: 2px var(--space-2);
    border-radius: var(--radius-pill);
  }
  .note {
    margin-top: var(--space-4);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
</style>
