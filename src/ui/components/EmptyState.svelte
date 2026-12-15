<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Info } from '@lucide/svelte';

  interface Props {
    icon: typeof Info;
    title: string;
    text?: string;
    /** Fase en la que se habilita esta función (solo en la vista previa). */
    phase?: number;
    children?: Snippet;
  }

  let { icon: Icon, title, text, phase, children }: Props = $props();
</script>

<div class="empty">
  <div class="icon"><Icon size={22} aria-hidden="true" /></div>
  <p class="title">{title}</p>
  {#if text}<p class="text">{text}</p>{/if}
  {#if phase}<span class="phase">Llega en la Fase {phase}</span>{/if}
  {#if children}<div class="extra">{@render children()}</div>{/if}
</div>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-2);
  }
  .icon {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--sky-soft);
    color: var(--info);
  }
  .title {
    font-size: var(--fs-secondary);
    font-weight: var(--fw-semibold);
  }
  .text {
    font-size: var(--fs-caption);
    color: var(--text-2);
    max-width: 32ch;
  }
  .phase {
    font-size: var(--fs-caption);
    font-weight: var(--fw-medium);
    color: var(--warning);
    background: var(--warning-soft);
    padding: 2px var(--space-3);
    border-radius: var(--radius-pill);
  }
  .extra {
    margin-top: var(--space-2);
  }
</style>
