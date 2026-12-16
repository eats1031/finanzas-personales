/** Ayudas de presentación para la pantalla de Reportes (Fase 5). */
import type { Breakdown, CategoryLine } from '$domain/reports/reports';
import { shares } from '$domain/reports/reports';
import type { Cents } from '$domain/money/money';

/** Colores categóricos en orden fijo; la octava parte en adelante se agrupa en "Otras". */
export const CHART_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
  'var(--chart-7)',
];
export const OTHER_COLOR = 'var(--chart-other)';

export interface Slice {
  key: string;
  label: string;
  amount: Cents;
  share: number;
  color: string;
  previous: Cents;
  /** Categorías que forman la porción (una, o varias en "Otras"). */
  categoryIds: string[];
}

/**
 * Las 7 categorías más grandes con su color, en orden de tamaño; el resto se suma en "Otras".
 * El color sigue al puesto de la categoría en este período (la lista siempre lo muestra al lado).
 */
export function slices(breakdown: Breakdown, max = 7): Slice[] {
  const lines = breakdown.lines.filter((l) => l.amount > 0);
  const top: CategoryLine[] = lines.slice(0, max);
  const rest = lines.slice(top.length);
  const out: Slice[] = top.map((l, i) => ({
    key: l.categoryId,
    label: l.name,
    amount: l.amount,
    share: l.share,
    color: CHART_COLORS[i] ?? OTHER_COLOR,
    previous: l.previous,
    categoryIds: [l.categoryId],
  }));
  if (rest.length) {
    out.push({
      key: 'otras',
      label: `Otras (${rest.length})`,
      amount: rest.reduce((s, l) => s + l.amount, 0),
      share: 0,
      color: OTHER_COLOR,
      previous: rest.reduce((s, l) => s + l.previous, 0),
      categoryIds: rest.map((l) => l.categoryId),
    });
  }
  // Los porcentajes se recalculan sobre las porciones mostradas para que sumen 100,0 %.
  const pct = shares(out.map((s) => s.amount));
  return out.map((s, i) => ({ ...s, share: pct[i]! }));
}

/** "12 % más que noviembre de 2026" / "igual que…" / null si antes no había datos. */
export function changeText(percent: number | null, label: string): string | null {
  if (percent === null) return null;
  if (percent === 0) return `Igual que ${label}`;
  return `${Math.abs(percent)} % ${percent > 0 ? 'más' : 'menos'} que ${label}`;
}
