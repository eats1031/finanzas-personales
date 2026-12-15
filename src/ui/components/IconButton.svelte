<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    label: string;
    href?: string;
    pressed?: boolean;
    children: Snippet;
  }

  let { label, href, pressed, children, ...rest }: Props = $props();
</script>

{#if href}
  <a class="icon-btn" {href} aria-label={label} title={label}>{@render children()}</a>
{:else}
  <button
    type="button"
    class="icon-btn"
    aria-label={label}
    title={label}
    aria-pressed={pressed}
    {...rest}
  >
    {@render children()}
  </button>
{/if}

<style>
  .icon-btn {
    display: grid;
    place-items: center;
    width: var(--touch);
    height: var(--touch);
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--text);
    transition: background-color var(--dur-fast) var(--ease);
  }
  .icon-btn:hover {
    background: var(--surface-2);
  }
  .icon-btn:active {
    background: var(--border);
  }
</style>
