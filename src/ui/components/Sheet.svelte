<script lang="ts">
  import type { Snippet } from 'svelte';
  import { X } from '@lucide/svelte';

  interface Props {
    open: boolean;
    title: string;
    onclose: () => void;
    children: Snippet;
    testid?: string;
  }

  let { open, title, onclose, children, testid }: Props = $props();
  let dialog: HTMLDialogElement | undefined = $state();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });

  function onBackdrop(event: MouseEvent) {
    if (event.target === dialog) onclose();
  }
</script>

<!-- <dialog> nativo: atrapa el foco, se cierra con Escape y es accesible por defecto. -->
<dialog
  bind:this={dialog}
  class="sheet"
  aria-label={title}
  data-testid={testid}
  {onclose}
  onclick={onBackdrop}
>
  <div class="panel">
    <div class="grabber" aria-hidden="true"></div>
    <header>
      <h2>{title}</h2>
      <button class="close" type="button" onclick={onclose} aria-label="Cerrar">
        <X size={20} />
      </button>
    </header>
    <div class="content">{@render children()}</div>
  </div>
</dialog>

<style>
  .sheet {
    margin: auto auto 0;
    padding: 0;
    width: 100%;
    max-width: 560px;
    max-height: calc(100dvh - var(--safe-top) - 24px);
    border: 0;
    border-radius: var(--radius-sheet) var(--radius-sheet) 0 0;
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--shadow-float);
  }
  .sheet[open] {
    animation: rise var(--dur-base) var(--ease);
  }
  .sheet::backdrop {
    background: rgba(14, 23, 32, 0.4);
  }
  @media (min-width: 960px) {
    .sheet {
      margin: auto;
      border-radius: var(--radius-sheet);
    }
  }
  @keyframes rise {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
  .panel {
    padding: var(--space-2) var(--gutter) calc(var(--space-6) + var(--safe-bottom));
  }
  .grabber {
    width: 36px;
    height: 5px;
    border-radius: 3px;
    background: var(--border);
    margin: 0 auto var(--space-2);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--space-4);
  }
  h2 {
    font-size: var(--fs-section);
    font-weight: var(--fw-semibold);
  }
  .close {
    display: grid;
    place-items: center;
    width: var(--touch);
    height: var(--touch);
    margin-right: -10px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--text-2);
  }
</style>
