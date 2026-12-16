<script lang="ts">
  /**
   * Dona de partes de un total (por ejemplo, gastos por categoría). Las partes van separadas por
   * 2 px del color de fondo. Siempre se acompaña de una lista con nombre, valor y porcentaje:
   * la dona da la forma, la lista da las cifras.
   */
  interface Segment {
    label: string;
    value: number;
    color: string;
  }
  interface Props {
    segments: Segment[];
    size?: number;
    thickness?: number;
    summary: string;
    centerLabel?: string;
    centerValue?: string;
  }
  let { segments, size = 168, thickness = 22, summary, centerLabel, centerValue }: Props = $props();

  const r = $derived((size - thickness) / 2);
  const circumference = $derived(2 * Math.PI * r);
  const total = $derived(segments.reduce((s, g) => s + Math.max(0, g.value), 0));
  const GAP = 2;
  const arcs = $derived.by(() => {
    let offset = 0;
    const shown = segments.filter((g) => g.value > 0);
    return shown.map((g) => {
      const length = total ? (g.value / total) * circumference : 0;
      const visible = shown.length > 1 ? Math.max(0, length - GAP) : length;
      const arc = {
        color: g.color,
        dash: `${visible} ${circumference - visible}`,
        offset: -offset,
      };
      offset += length;
      return arc;
    });
  });
</script>

<div class="donut" style:width="{size}px" style:height="{size}px">
  <svg viewBox="0 0 {size} {size}" width={size} height={size} role="img" aria-label={summary}>
    <circle
      cx={size / 2}
      cy={size / 2}
      {r}
      fill="none"
      stroke="var(--surface-2)"
      stroke-width={thickness}
    />
    <g transform="rotate(-90 {size / 2} {size / 2})">
      {#each arcs as a, i (i)}
        <circle
          cx={size / 2}
          cy={size / 2}
          {r}
          fill="none"
          stroke={a.color}
          stroke-width={thickness}
          stroke-dasharray={a.dash}
          stroke-dashoffset={a.offset}
        />
      {/each}
    </g>
  </svg>
  {#if centerValue}
    <div class="center" aria-hidden="true">
      {#if centerLabel}<span class="label">{centerLabel}</span>{/if}
      <span class="value">{centerValue}</span>
    </div>
  {/if}
</div>

<style>
  .donut {
    position: relative;
    flex: none;
  }
  svg {
    display: block;
  }
  .center {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 0 28px;
  }
  .label {
    font-size: 12px;
    color: var(--text-2);
  }
  .value {
    font-size: var(--fs-secondary);
    font-weight: var(--fw-semibold);
    color: var(--text);
    line-height: 1.2;
  }
</style>
