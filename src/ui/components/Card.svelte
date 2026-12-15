<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    title?: string;
    tone?: 'default' | 'mint' | 'sky';
    padded?: boolean;
    action?: Snippet;
    children: Snippet;
    testid?: string;
  }

  let { title, tone = 'default', padded = true, action, children, testid }: Props = $props();
</script>

<section class="card {tone}" class:padded data-testid={testid} aria-label={title}>
  {#if title || action}
    <header>
      {#if title}<h2>{title}</h2>{/if}
      {#if action}<div class="action">{@render action()}</div>{/if}
    </header>
  {/if}
  {@render children()}
</section>

<style>
  .card {
    background: var(--surface);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow-sm);
    border: 1px solid var(--border);
  }
  :global([data-theme='light']) .card {
    border-color: transparent;
  }
  .padded {
    padding: var(--space-5);
  }
  .mint {
    background: var(--mint-soft);
  }
  .sky {
    background: var(--sky-soft);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: var(--space-3);
  }
  h2 {
    font-size: var(--fs-secondary);
    font-weight: var(--fw-semibold);
    color: var(--text);
  }
</style>
