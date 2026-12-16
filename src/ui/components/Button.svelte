<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    variant?: 'primary' | 'secondary' | 'ghost' | 'destructive';
    size?: 'md' | 'sm';
    full?: boolean;
    children: Snippet;
  }

  let {
    variant = 'primary',
    size = 'md',
    full = false,
    type = 'button',
    children,
    ...rest
  }: Props = $props();
</script>

<button {type} class="btn {variant} {size}" class:full {...rest}>
  {@render children()}
</button>

<style>
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    min-height: var(--touch);
    padding: 0 var(--space-5);
    border: 1px solid transparent;
    border-radius: var(--radius-button);
    font-size: var(--fs-secondary);
    font-weight: var(--fw-semibold);
    line-height: 1;
    transition:
      transform var(--dur-fast) var(--ease),
      background-color var(--dur-fast) var(--ease),
      opacity var(--dur-fast) var(--ease);
    user-select: none;
  }
  .btn:active:not(:disabled) {
    transform: scale(0.97);
  }
  .btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .sm {
    position: relative;
    min-height: 36px;
    padding: 0 var(--space-4);
    font-size: var(--fs-caption);
  }
  /* Se ve de 36 px, pero se puede tocar en 44 px de alto (Fase 7). */
  .sm::after {
    content: '';
    position: absolute;
    inset: -4px 0;
  }
  .full {
    width: 100%;
  }
  .primary {
    background: var(--mint);
    color: var(--on-mint);
  }
  .secondary {
    background: var(--sky-soft);
    color: var(--info);
  }
  .ghost {
    background: transparent;
    color: var(--info);
  }
  .destructive {
    background: var(--negative-soft);
    color: var(--negative);
  }
</style>
