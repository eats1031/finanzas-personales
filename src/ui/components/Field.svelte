<script lang="ts">
  import type { Snippet } from 'svelte';
  import { CircleAlert } from '@lucide/svelte';

  interface Props {
    label: string;
    /** id del control, para unir etiqueta, ayuda y error. */
    for: string;
    error?: string | undefined;
    hint?: string;
    optional?: boolean;
    children: Snippet;
  }

  let { label, for: id, error, hint, optional = false, children }: Props = $props();
</script>

<div class="field">
  <label for={id}>
    {label}
    {#if optional}<span class="optional">(opcional)</span>{/if}
  </label>
  {@render children()}
  {#if error}
    <p class="error" id="{id}-error" role="alert">
      <CircleAlert size={14} aria-hidden="true" />{error}
    </p>
  {:else if hint}
    <p class="hint" id="{id}-hint">{hint}</p>
  {/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  label {
    font-size: var(--fs-caption);
    font-weight: var(--fw-medium);
    color: var(--text-2);
  }
  .optional {
    font-weight: var(--fw-regular);
  }
  .error,
  .hint {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: var(--fs-caption);
  }
  .error {
    color: var(--negative);
  }
  .hint {
    color: var(--text-2);
  }
</style>
