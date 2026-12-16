<script lang="ts">
  interface Props {
    /** Porcentaje (puede pasar de 100; la barra se llena hasta el final). */
    value: number;
    label: string;
    /** "usage": más es peor (cupo, presupuesto). "progress": más es mejor (deuda pagada, meta). */
    kind?: 'usage' | 'progress';
  }
  let { value, label, kind = 'usage' }: Props = $props();

  const tone = $derived(
    kind === 'progress' ? 'good' : value >= 100 ? 'bad' : value >= 75 ? 'warn' : 'ok',
  );
  const width = $derived(Math.max(0, Math.min(100, value)));
</script>

<div
  class="bar {tone}"
  role="progressbar"
  aria-label={label}
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(width)}
  aria-valuetext="{Math.round(value)} %"
>
  <span style="width: {width}%"></span>
</div>

<style>
  .bar {
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--surface-2);
    border: 1px solid var(--border);
    overflow: hidden;
  }
  span {
    display: block;
    height: 100%;
    border-radius: inherit;
    transition: width var(--dur-base) var(--ease);
  }
  .ok span {
    background: var(--sky);
  }
  .good span {
    background: var(--mint);
  }
  .warn span {
    background: var(--warning);
  }
  .bad span {
    background: var(--negative);
  }
</style>
