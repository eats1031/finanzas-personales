<script lang="ts">
  /**
   * Columnas agrupadas (por ejemplo, ingresos y gastos por mes). SVG propio, sin dependencias.
   * Tocar o pasar el puntero sobre un mes muestra sus valores arriba; la tabla "Ver datos" tiene
   * todas las cifras para lectores de pantalla y para quien no distinga los colores.
   */
  import { formatCOP, formatCompactCOP } from '$domain/money/money';
  import { barPath, niceTicks, scaleLinear } from './scale';

  interface Point {
    label: string;
    title: string;
    values: number[];
  }
  interface Series {
    name: string;
    color: string;
  }
  interface Props {
    points: Point[];
    series: Series[];
    height?: number;
    /** Resumen para lectores de pantalla. */
    summary: string;
    /** Índice inicial resaltado (por defecto, el último). */
    initial?: number;
    testid?: string;
    /** Fila adicional en la lectura y la tabla (por ejemplo, el neto). */
    extra?: { name: string; value: (p: Point) => number };
  }
  let { points, series, height = 190, summary, initial, testid, extra }: Props = $props();

  let width = $state(320);
  let picked = $state<number | null>(null);
  const active = $derived(
    Math.min(points.length - 1, Math.max(0, picked ?? initial ?? points.length - 1)),
  );

  const AXIS = 54;
  const TOP = 8;
  const BOTTOM = 22;
  const ticks = $derived(
    niceTicks(
      Math.min(0, ...points.flatMap((p) => p.values)),
      Math.max(0, ...points.flatMap((p) => p.values)),
      3,
    ),
  );
  const y = $derived(scaleLinear([ticks[0]!, ticks[ticks.length - 1]!], [height - BOTTOM, TOP]));
  const plotW = $derived(Math.max(60, width - AXIS));
  const slot = $derived(plotW / Math.max(1, points.length));
  const barW = $derived(
    Math.max(3, Math.min(24, (slot - 10 - 2 * (series.length - 1)) / series.length)),
  );
  const groupW = $derived(barW * series.length + 2 * (series.length - 1));
  /** Con muchos meses en poco espacio, se rotulan uno sí y uno no. */
  const labelEvery = $derived(slot < 26 ? 2 : 1);
  const current = $derived(points[active]);
</script>

<figure class="chart" data-testid={testid}>
  {#if current}
    <div class="readout" aria-live="polite">
      <span class="when">{current.title}</span>
      {#each series as s, i (s.name)}
        <span class="item">
          <i style:background={s.color} aria-hidden="true"></i>
          {s.name}
          <strong>{formatCOP(current.values[i] ?? 0)}</strong>
        </span>
      {/each}
      {#if extra}
        <span class="item">{extra.name} <strong>{formatCOP(extra.value(current))}</strong></span>
      {/if}
    </div>
  {/if}

  <div class="plot" bind:clientWidth={width}>
    <svg
      viewBox="0 0 {width} {height}"
      {height}
      role="img"
      aria-label={summary}
      onpointerleave={() => (picked = null)}
    >
      {#each ticks as t (t)}
        <line class="grid" class:zero={t === 0} x1={AXIS} x2={width} y1={y(t)} y2={y(t)} />
        <text class="tick" x={AXIS - 6} y={y(t)} dy="0.32em" text-anchor="end">
          {formatCompactCOP(t).replace(/^\$\s/, '')}
        </text>
      {/each}
      {#each points as p, i (p.title)}
        {@const x0 = AXIS + i * slot + (slot - groupW) / 2}
        {#if i === active}
          <rect
            class="highlight"
            x={AXIS + i * slot + 2}
            y={TOP}
            width={slot - 4}
            height={height - BOTTOM - TOP}
            rx="8"
          />
        {/if}
        {#each series as s, j (s.name)}
          <path d={barPath(x0 + j * (barW + 2), barW, y(0), y(p.values[j] ?? 0))} fill={s.color} />
        {/each}
        {#if i % labelEvery === (points.length - 1) % labelEvery}
          <text
            class="tick x"
            class:on={i === active}
            x={AXIS + i * slot + slot / 2}
            y={height - 6}
            text-anchor="middle"
          >
            {p.label}
          </text>
        {/if}
        <rect
          class="hit"
          x={AXIS + i * slot}
          y="0"
          width={slot}
          {height}
          role="presentation"
          onpointerenter={() => (picked = i)}
          onpointerdown={() => (picked = i)}
        />
      {/each}
    </svg>
  </div>

  <div class="legend" aria-hidden="true">
    {#each series as s (s.name)}
      <span><i style:background={s.color}></i>{s.name}</span>
    {/each}
  </div>

  <details class="data">
    <summary>Ver datos</summary>
    <table>
      <thead>
        <tr>
          <th scope="col">Período</th>
          {#each series as s (s.name)}<th scope="col">{s.name}</th>{/each}
          {#if extra}<th scope="col">{extra.name}</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each points as p (p.title)}
          <tr>
            <th scope="row">{p.title}</th>
            {#each series as s, j (s.name)}<td>{formatCOP(p.values[j] ?? 0)}</td>{/each}
            {#if extra}<td>{formatCOP(extra.value(p))}</td>{/if}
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
    align-items: baseline;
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
  .item strong {
    color: var(--text);
    font-weight: var(--fw-semibold);
  }
  i {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 3px;
    margin-right: 4px;
    vertical-align: -1px;
  }
  .plot {
    width: 100%;
    touch-action: pan-y;
  }
  svg {
    display: block;
    width: 100%;
    overflow: visible;
  }
  .grid {
    stroke: var(--chart-grid);
    stroke-width: 1;
  }
  .grid.zero {
    stroke: var(--border);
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
  .highlight {
    fill: var(--surface-2);
  }
  .hit {
    fill: transparent;
    cursor: pointer;
  }
  .legend {
    display: flex;
    gap: var(--space-4);
    margin-top: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--text-2);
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
