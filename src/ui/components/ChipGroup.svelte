<script lang="ts">
  interface Option {
    value: string;
    label: string;
  }

  interface Props {
    id: string;
    options: Option[];
    value: string | undefined;
    onchange: (value: string) => void;
    label: string;
    invalid?: boolean;
    /** Permite tocar de nuevo la opción elegida para quitarla. */
    clearable?: boolean;
  }

  let { id, options, value, onchange, label, invalid = false, clearable = false }: Props = $props();
</script>

<div {id} class="chips" class:invalid role="radiogroup" aria-label={label} aria-invalid={invalid}>
  {#each options as option (option.value)}
    <button
      type="button"
      role="radio"
      aria-checked={option.value === value}
      class:selected={option.value === value}
      onclick={() => onchange(clearable && option.value === value ? '' : option.value)}
    >
      {option.label}
    </button>
  {/each}
</div>

<style>
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  button {
    min-height: 38px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    background: var(--surface);
    color: var(--text);
    font-size: var(--fs-caption);
    font-weight: var(--fw-medium);
    transition:
      background-color var(--dur-fast) var(--ease),
      border-color var(--dur-fast) var(--ease);
  }
  .selected {
    background: var(--mint-soft);
    border-color: var(--positive);
    color: var(--positive);
    font-weight: var(--fw-semibold);
  }
  .invalid button:not(.selected) {
    border-color: color-mix(in srgb, var(--negative) 50%, var(--border));
  }
</style>
