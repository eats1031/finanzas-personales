<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    subtitle?: string;
    actions?: Snippet;
  }

  let { title, subtitle, actions }: Props = $props();
</script>

<header class="page-header">
  <div>
    {#if subtitle}<p class="subtitle">{subtitle}</p>{/if}
    <h1>{title}</h1>
  </div>
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
</header>

<style>
  .page-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) 0 var(--space-4);
  }
  h1 {
    font-size: var(--fs-title);
    line-height: var(--lh-tight);
    font-weight: var(--fw-semibold);
    letter-spacing: -0.02em;
  }
  .subtitle {
    font-size: var(--fs-caption);
    color: var(--text-2);
    margin-bottom: 2px;
  }
  .actions {
    display: flex;
    gap: var(--space-1);
  }
</style>
