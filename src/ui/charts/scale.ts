/** Escalas para los gráficos propios (Fase 5): sin dependencias. */

/** Paso "redondo" (1, 2, 2,5 o 5 × 10ⁿ) que cubre `span` en unos `count` intervalos. */
function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  const nice = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10;
  return nice * power;
}

/**
 * Marcas del eje Y para valores entre `min` y `max` (en centavos). Siempre incluye el cero, así
 * las barras salen de la línea base y una serie con negativos muestra dónde cruza.
 */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  if (lo === hi) return [0, 100_000_00];
  const step = niceStep(hi - lo, count);
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v));
  return ticks;
}

/** Proyección lineal de un valor al rango de píxeles [from, to]. */
export function scaleLinear(domain: [number, number], range: [number, number]) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  return (v: number) => r0 + (v - d0) * k;
}

/** Trazo de una barra con la punta redondeada (4 px) y la base recta. Admite valores negativos. */
export function barPath(x: number, width: number, base: number, top: number, radius = 4): string {
  const h = Math.abs(base - top);
  if (h < 0.5) return '';
  const r = Math.min(radius, width / 2, h);
  const up = top < base;
  const y0 = base;
  const y1 = top;
  const s = up ? 1 : -1; // hacia dónde crece la barra
  return [
    `M${x},${y0}`,
    `V${y1 + s * r}`,
    `Q${x},${y1} ${x + r},${y1}`,
    `H${x + width - r}`,
    `Q${x + width},${y1} ${x + width},${y1 + s * r}`,
    `V${y0}`,
    'Z',
  ].join(' ');
}
