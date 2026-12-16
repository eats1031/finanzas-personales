/** Datos de presentación de los presupuestos, compartidos por la lista y el inicio. */
import type { LedgerData } from '$stores/ledger';
import type { Budget } from '$domain/types';
import { budgetRange, budgetUsage, type BudgetUsage } from '$domain/budgets/budgets';
import { formatDateCO, monthLabel, type ISODate } from '$domain/dates/dates';

export interface BudgetRow {
  budget: Budget;
  range: { start: ISODate; end: ISODate };
  usage: BudgetUsage;
  periodText: string;
}

export function periodText(budget: Budget, range: { start: ISODate; end: ISODate }): string {
  if (budget.period === 'monthly') {
    const label = monthLabel(range.start);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  return `${formatDateCO(range.start)} – ${formatDateCO(range.end)}`;
}

export function budgetRows(data: LedgerData, today: ISODate, offset = 0): BudgetRow[] {
  return data.budgets
    .map((budget) => {
      const range = budgetRange(budget, today, offset);
      return {
        budget,
        range,
        usage: budgetUsage(budget, data, range, today),
        periodText: periodText(budget, range),
      };
    })
    .sort(
      (a, b) =>
        b.usage.percent - a.usage.percent || a.budget.name.localeCompare(b.budget.name, 'es'),
    );
}

/** Texto del estado del presupuesto; nunca depende solo del color. */
export function statusText(usage: BudgetUsage): string {
  if (usage.remaining < 0) return 'Superado';
  if (usage.remaining === 0) return 'Llegaste al límite';
  if (usage.level === 90) return 'Cerca del límite';
  if (usage.level === 75) return 'Al 75 %';
  if (usage.level === 50) return 'A la mitad';
  return 'Dentro del presupuesto';
}

export function statusTone(usage: BudgetUsage): 'ok' | 'info' | 'warning' | 'error' {
  if (usage.remaining < 0 || (usage.remaining === 0 && usage.level === 100)) return 'error';
  if (usage.level === 90 || usage.level === 75) return 'warning';
  if (usage.level === 50) return 'info';
  return 'ok';
}
