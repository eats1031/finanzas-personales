<script lang="ts">
  interface Option {
    value: string;
    label: string;
    href?: string;
  }

  interface Props {
    options: Option[];
    value: string;
    label: string;
    onchange?: (value: string) => void;
  }

  let { options, value, label, onchange }: Props = $props();
</script>

<div class="segmented" role="tablist" aria-label={label}>
  {#each options as option (option.value)}
    {#if option.href}
      <a
        role="tab"
        href={option.href}
        aria-selected={option.value === value}
        class:active={option.value === value}
      >
        {option.label}
      </a>
    {:else}
      <button
        role="tab"
        type="button"
        aria-selected={option.value === value}
        class:active={option.value === value}
        onclick={() => onchange?.(option.value)}
      >
        {option.label}
      </button>
    {/if}
  {/each}
</div>

<style>
  .segmented {
    display: flex;
    gap: 2px;
    padding: 3px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: var(--radius-button);
    overflow-x: auto;
    scrollbar-width: none;
  }
  .segmented::-webkit-scrollbar {
    display: none;
  }
  a,
  button {
    flex: 1 0 auto;
    display: grid;
    place-items: center;
    min-height: 36px;
    padding: 0 var(--space-3);
    border: 0;
    border-radius: 11px;
    background: transparent;
    color: var(--text-2);
    font-size: var(--fs-caption);
    font-weight: var(--fw-medium);
    text-decoration: none;
    white-space: nowrap;
    transition: background-color var(--dur-fast) var(--ease);
  }
  .active {
    background: var(--surface);
    color: var(--text);
    font-weight: var(--fw-semibold);
    box-shadow: var(--shadow-sm);
  }
</style>
