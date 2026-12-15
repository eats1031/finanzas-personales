<script lang="ts">
  import { CircleAlert, CircleCheck, Info, TriangleAlert } from '@lucide/svelte';
  import { toasts } from '$stores/toasts.svelte';

  const icons = { success: CircleCheck, error: CircleAlert, warning: TriangleAlert, info: Info };
</script>

<div class="host" aria-live="polite">
  {#each toasts.items as toast (toast.id)}
    {@const Icon = icons[toast.tone]}
    <div class="toast {toast.tone}" role={toast.tone === 'error' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" />
      <span>{toast.message}</span>
      {#if toast.action}
        <button
          type="button"
          onclick={() => {
            toast.action?.run();
            toasts.dismiss(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      {/if}
    </div>
  {/each}
</div>

<style>
  .host {
    position: fixed;
    left: 0;
    right: 0;
    bottom: calc(var(--tabbar-height) + var(--safe-bottom) + var(--space-3));
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    padding: 0 var(--gutter);
    pointer-events: none;
    z-index: 50;
  }
  @media (min-width: 960px) {
    .host {
      bottom: var(--space-6);
      left: var(--sidebar-width);
    }
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    max-width: 440px;
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-button);
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--shadow-float);
    border: 1px solid var(--border);
    font-size: var(--fs-caption);
    animation: pop var(--dur-base) var(--ease);
  }
  .toast span {
    flex: 1;
  }
  .success :global(svg) {
    color: var(--positive);
  }
  .error :global(svg) {
    color: var(--negative);
  }
  .warning :global(svg) {
    color: var(--warning);
  }
  .info :global(svg) {
    color: var(--info);
  }
  button {
    border: 0;
    background: transparent;
    color: var(--info);
    font-weight: var(--fw-semibold);
    font-size: var(--fs-caption);
    min-height: 36px;
    padding: 0 var(--space-2);
  }
  @keyframes pop {
    from {
      transform: translateY(8px);
      opacity: 0;
    }
  }
</style>
