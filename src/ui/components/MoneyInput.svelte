<script lang="ts">
  import { untrack } from 'svelte';
  import {
    formatCOP,
    formatTypingCOP,
    normalizeDecimalTyping,
    parseCOPInput,
    type Cents,
  } from '$domain/money/money';

  interface Props {
    id: string;
    /** Valor en centavos; null si el campo está vacío o no es válido. */
    value: Cents | null;
    onchange: (value: Cents | null) => void;
    size?: 'large' | 'normal';
    allowNegative?: boolean;
    invalid?: boolean;
    describedBy?: string;
    autofocus?: boolean;
    testid?: string;
  }

  let {
    id,
    value,
    onchange,
    size = 'normal',
    allowNegative = false,
    invalid = false,
    describedBy,
    autofocus = false,
    testid,
  }: Props = $props();

  const initial = (v: Cents | null) =>
    v === null ? '' : formatCOP(v, { symbol: false }).replace('−', '-');

  // Valor inicial capturado a propósito; los cambios externos se sincronizan en el $effect.
  let text = $state(untrack(() => initial(value)));
  let lastEmitted: Cents | null = untrack(() => value);
  let input: HTMLInputElement | undefined = $state();

  // Si el valor cambia desde afuera (por ejemplo, al duplicar), se refleja en el campo.
  $effect(() => {
    if (value !== lastEmitted) {
      text = initial(value);
      lastEmitted = value;
    }
  });

  $effect(() => {
    if (autofocus && input) input.focus({ preventScroll: true });
  });

  function handleInput(event: Event) {
    const typed = event as InputEvent;
    const raw = normalizeDecimalTyping((event.currentTarget as HTMLInputElement).value, {
      inputType: typed.inputType,
      data: typed.data,
    });
    text = formatTypingCOP(raw, allowNegative);
    (event.currentTarget as HTMLInputElement).value = text;
    const parsed = text === '' || text === '-' ? null : parseCOPInput(text);
    lastEmitted = parsed;
    onchange(parsed);
  }
</script>

<div class="money-input {size}" class:invalid>
  <span class="symbol" aria-hidden="true">$</span>
  <input
    bind:this={input}
    {id}
    class="input num"
    type="text"
    inputmode="decimal"
    autocomplete="off"
    enterkeyhint="done"
    placeholder="0"
    value={text}
    oninput={handleInput}
    aria-invalid={invalid}
    aria-describedby={describedBy}
    data-testid={testid}
  />
</div>

<style>
  .money-input {
    position: relative;
  }
  .symbol {
    position: absolute;
    left: var(--space-3);
    top: 50%;
    transform: translateY(-50%);
    color: var(--text-2);
    font-weight: var(--fw-semibold);
    pointer-events: none;
  }
  .money-input .input {
    padding-left: calc(var(--space-3) + 16px);
    font-weight: var(--fw-semibold);
  }
  .large .symbol {
    font-size: var(--fs-section);
  }
  .large .input {
    min-height: 64px;
    padding-left: calc(var(--space-3) + 22px);
    font-size: var(--fs-hero);
    letter-spacing: -0.02em;
  }
</style>
