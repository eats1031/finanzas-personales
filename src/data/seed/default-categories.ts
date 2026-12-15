/**
 * Categorías iniciales para Colombia. Son personalizables: se pueden renombrar,
 * archivar o complementar desde Configuración (Fase 2).
 */
import type { Category, CategoryNature, CategoryType } from '$domain/types';
import { newId } from '$shared/ids';

type Seed = [systemKey: string, name: string, type: CategoryType, nature?: CategoryNature];

const SEEDS: Seed[] = [
  // Ingresos
  ['income.salary', 'Salario', 'income'],
  ['income.biweekly', 'Pago quincenal', 'income'],
  ['income.bonus', 'Bonificaciones', 'income'],
  ['income.transport_allowance', 'Auxilio de transporte', 'income'],
  ['income.overtime', 'Horas extras', 'income'],
  ['income.commissions', 'Comisiones', 'income'],
  ['income.service_bonus', 'Prima de servicios', 'income'],
  ['income.severance', 'Cesantías', 'income'],
  ['income.severance_interest', 'Intereses de cesantías', 'income'],
  ['income.vacation', 'Vacaciones', 'income'],
  ['income.returns', 'Rendimientos', 'income'],
  ['income.other', 'Otros ingresos', 'income'],
  // Gastos
  ['expense.housing', 'Vivienda', 'expense', 'fixed'],
  ['expense.utilities', 'Servicios', 'expense', 'fixed'],
  ['expense.food', 'Alimentación', 'expense', 'variable'],
  ['expense.transport', 'Transporte', 'expense', 'variable'],
  ['expense.health', 'Salud', 'expense', 'variable'],
  ['expense.education', 'Educación', 'expense', 'fixed'],
  ['expense.entertainment', 'Entretenimiento', 'expense', 'variable'],
  ['expense.shopping', 'Compras', 'expense', 'variable'],
  ['expense.subscriptions', 'Suscripciones', 'expense', 'fixed'],
  ['expense.health_deduction', 'Descuento de salud', 'expense', 'fixed'],
  ['expense.pension_deduction', 'Descuento de pensión', 'expense', 'fixed'],
  ['expense.interest', 'Intereses y cargos financieros', 'expense', 'variable'],
  ['expense.card_fee', 'Cuota de manejo', 'expense', 'fixed'],
  ['expense.other', 'Otros gastos', 'expense', 'occasional'],
  // Sistema (no son ingreso ni gasto)
  ['system.adjustment', 'Ajustes de saldo', 'neutral'],
];

export function defaultCategories(): Category[] {
  return SEEDS.map(([systemKey, name, type, nature], order) => ({
    id: newId(),
    systemKey,
    name,
    type,
    ...(nature ? { nature } : {}),
    archived: false,
    order,
  }));
}

export const DEFAULT_CATEGORY_COUNT = SEEDS.length;
