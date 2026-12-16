<script lang="ts">
  /**
   * Línea de una sola serie (por ejemplo, el patrimonio neto al cierre de cada mes), con su
   * lavado al 10 % y la línea del cero. Tocar o pasar el puntero muestra el valor de ese punto.
   */
  import { formatCOP, formatCompactCOP } from '$domain/money/money';
  import { niceTicks, scaleLinear } from './scale';

  interface Point {
    label: string;
    title: string;
    value: number;
  }
  interface Props {
    points: Point[];
    name: string;
    color?: string;
    height?: number;
    summary: string;
    testid?: string;
    /** Columnas extra en la tabla de datos. */
    columns?: { name: string; value: (i: number) => number }[];
  }
  let {
    points,
    name,
    color = 'var(--chart-1)',
    height = 180,
    summary,
    testid,
    columns = [],
  }: Props = $props();

  let width = $state(320);
  let picked = $state<number | null>(null);
  const active = $derived(Math.min(points.length - 1, Math.max(0, picked ?? points.length - 1)));

  const AXIS = 54;
  const TOP = 10;
  const BOTTOM = 22;
  const PAD = 10;
  const values = $derived(points.map((p) => p.value));
  const ticks = $derived(niceTicks(Math.min(...values, 0), Math.max(...values, 0), 3));
  const y = $derived(scaleLinear([ticks[0]!, ticks[ticks.length - 1]!], [height - BOTTOM, TOP]));
  const step = $derived(points.length > 1 ? (width - AXIS - 2 * PAD) / (points.length - 1) : 0);
  const x = (i: number) => AXIS + PAD + (points.length > 1 ? i * step : (width - AXIS) / 2 - PAD);
  const line = $derived(points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' '));
  const area = $derived(
    points.length ? `${line} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z` : '',
  );
  const labelEvery = $derived(step < 26 ? 2 : 1);
  const current = $derived(points[active]);

  function pick(event: PointerEvent) {
    if (!points.length) return;
    const svg = event.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width;
    const i = step ? Math.round((px - AXIS - PAD) / step) : 0;
    picked = Math.min(points.length - 1, Math.max(0, i));
  }
</script>

<figure class="chart" data-testid={testid}>
  {#if current}
    <div class="readout" aria-live="polite">
      <span class="when">{current.title}</span>
      <span>{name} <strong>{formatCOP(current.value)}</strong></span>
    </div>
  {/if}
  <div class="plot" bind:clientWidth={width}>
    <svg
      viewBox="0 0 {width} {height}"
      {height}
      role="img"
      aria-label={summary}
      onpointermove={pick}
      onpointerdown={pick}
      onpointerleave={() => (picked = null)}
    >
      {#each ticks as t (t)}
        <line class="grid" class:zero={t === 0} x1={AXIS} x2={width} y1={y(t)} y2={y(t)} />
        <text class="tick" x={AXIS - 6} y={y(t)} dy="0.32em" text-anchor="end">
          {formatCompactCOP(t).replace(/^\$\s/, '')}
        </text>
      {/each}
      {#if points.length > 1}
        <path d={area} fill={color} opacity="0.1" />
        <path
          d={line}
          fill="none"
          stroke={color}
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
      {/if}
      {#if current}
        <line class="cross" x1={x(active)} x2={x(active)} y1={TOP} y2={height - BOTTOM} />
        <circle cx={x(active)} cy={y(current.value)} r="6" fill="var(--surface)" />
        <circle cx={x(active)} cy={y(current.value)} r="4.5" fill={color} />
      {/if}
      {#each points as p, i (p.title)}
        {#if i % labelEvery === (points.length - 1) % labelEvery}
          <text class="tick x" class:on={i === active} x={x(i)} y={height - 6} text-anchor="middle">
            {p.label}
          </text>
        {/if}
      {/each}
    </svg>
  </div>
  <details class="data">
    <summary>Ver datos</summary>
    <table>
      <thead>
        <tr>
          <th scope="col">Fecha</th>
          {#each columns as c (c.name)}<th scope="col">{c.name}</th>{/each}
          <th scope="col">{name}</th>
        </tr>
      </thead>
      <tbody>
        {#each points as p, i (p.title)}
          <tr>
            <th scope="row">{p.title}</th>
            {#each columns as c (c.name)}<td>{formatCOP(c.value(i))}</td>{/each}
            <td>{formatCOP(p.value)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </details>
</figure>

<style>
  .chart {
    margin: 0;
  }
  .readout {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
    min-height: 40px;
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .when {
    width: 100%;
    font-weight: var(--fw-semibold);
    color: var(--text);
  }
  strong {
    color: var(--text);
    font-weight: var(--fw-semibold);
  }
  .plot {
    width: 100%;
    touch-action: pan-y;
  }
  svg {
    display: block;
    width: 100%;
    overflow: visible;
    cursor: crosshair;
  }
  .grid {
    stroke: var(--chart-grid);
  }
  .grid.zero {
    stroke: var(--border);
  }
  .cross {
    stroke: var(--border);
    stroke-width: 1;
  }
  .tick {
    font-size: 11px;
    fill: var(--text-2);
    font-variant-numeric: tabular-nums;
  }
  .tick.x.on {
    fill: var(--text);
    font-weight: var(--fw-semibold);
  }
  .data {
    margin-top: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .data summary {
    cursor: pointer;
    padding: var(--space-1) 0;
    min-height: 32px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: var(--space-2);
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: 4px 0;
    text-align: right;
    border-bottom: 1px solid var(--border);
    color: var(--text);
    font-weight: var(--fw-regular);
  }
  th:first-child {
    text-align: left;
  }
  thead th {
    color: var(--text-2);
    font-weight: var(--fw-medium);
  }
</style>
