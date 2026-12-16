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
  let container = $state<HTMLDivElement>();

  // En pantallas angostas la barra se desplaza: la opción activa siempre queda a la vista.
  $effect(() => {
    void value;
    const el = container?.querySelector<HTMLElement>('.active');
    if (!container || !el) return;
    const left = el.offsetLeft - container.offsetLeft;
    const right = left + el.offsetWidth;
    if (left < container.scrollLeft) container.scrollLeft = left - 3;
    else if (right > container.scrollLeft + container.clientWidth)
      container.scrollLeft = right - container.clientWidth + 3;
  });
</script>

<div class="segmented" role="tablist" aria-label={label} bind:this={container}>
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
    position: relative;
    flex: 1 0 auto;
    scroll-snap-align: start;
    display: grid;
    place-items: center;
    min-height: 40px;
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
  /* El área táctil llega hasta el borde de la barra: 46 px de alto (Fase 7). */
  a::after,
  button::after {
    content: '';
    position: absolute;
    inset: -3px 0;
  }
  @media (max-width: 420px) {
    a,
    button {
      padding: 0 10px;
    }
  }
  .active {
    background: var(--surface);
    color: var(--text);
    font-weight: var(--fw-semibold);
    box-shadow: var(--shadow-sm);
  }
</style>
