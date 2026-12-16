<script lang="ts">
  import type { Snippet } from 'svelte';
  import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from '@lucide/svelte';

  interface Props {
    tone?: 'info' | 'warning' | 'success' | 'error';
    title?: string;
    onDismiss?: () => void;
    children: Snippet;
    testid?: string;
  }

  let { tone = 'info', title, onDismiss, children, testid }: Props = $props();
  const icons = { info: Info, warning: TriangleAlert, success: CircleCheck, error: CircleAlert };
  const Icon = $derived(icons[tone]);
</script>

<div class="banner {tone}" role={tone === 'error' ? 'alert' : 'status'} data-testid={testid}>
  <Icon size={20} aria-hidden="true" />
  <div class="body">
    {#if title}<p class="title">{title}</p>{/if}
    <div class="text">{@render children()}</div>
  </div>
  {#if onDismiss}
    <button class="close" onclick={onDismiss} aria-label="Cerrar aviso"><X size={18} /></button>
  {/if}
</div>

<style>
  .banner {
    display: flex;
    gap: var(--space-3);
    align-items: flex-start;
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-field);
    font-size: var(--fs-caption);
    line-height: 1.45;
  }
  .banner > :global(svg) {
    flex: none;
    margin-top: 1px;
  }
  .body {
    flex: 1;
    min-width: 0;
  }
  .title {
    font-weight: var(--fw-semibold);
    font-size: var(--fs-secondary);
    margin-bottom: 2px;
  }
  .text {
    color: var(--text);
  }
  .info {
    background: var(--sky-soft);
    color: var(--info);
  }
  .warning {
    background: var(--warning-soft);
    color: var(--warning);
  }
  .success {
    background: var(--mint-soft);
    color: var(--positive);
  }
  .error {
    background: var(--negative-soft);
    color: var(--negative);
  }
  .close {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--touch);
    height: var(--touch);
    margin: -12px -14px -12px 0;
    border: 0;
    background: transparent;
    color: inherit;
    border-radius: 50%;
  }
</style>
