/**
 * Tipos del modelo de datos (esquema v1). Ver docs/DATABASE.md.
 * Montos en centavos enteros (Cents); fechas `AAAA-MM-DD` en hora de Bogotá; ids UUID.
 */
import type { Cents } from './money/money';
import type { ISODate } from './dates/dates';

export type Id = string;
/** Marca de tiempo ISO completa (UTC), para auditoría: `2026-12-14T22:48:00.000Z`. */
export type Timestamp = string;

export type MoneyAccountKind = 'savings' | 'checking' | 'cash' | 'wallet' | 'other';
export type LiabilityAccountKind = 'credit_card' | 'loan';
export type AccountKind = MoneyAccountKind | LiabilityAccountKind;

export const MONEY_ACCOUNT_KINDS: readonly MoneyAccountKind[] = [
  'savings',
  'checking',
  'cash',
  'wallet',
  'other',
];
export const LIABILITY_ACCOUNT_KINDS: readonly LiabilityAccountKind[] = ['credit_card', 'loan'];

export function isLiability(kind: AccountKind): kind is LiabilityAccountKind {
  return kind === 'credit_card' || kind === 'loan';
}

export interface Account {
  id: Id;
  name: string;
  kind: AccountKind;
  institution?: string;
  /** Saldo al crear la cuenta. En tarjetas y préstamos, negativo = deuda. */
  openingBalance: Cents;
  openingDate: ISODate;
  /** Cuenta de dinero que cuenta como disponible para gastar. */
  isLiquid: boolean;
  status: 'active' | 'archived';
  order: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CardDetails {
  accountId: Id;
  creditLimit: Cents;
  statementDay: number;
  dueDay: number;
  last4?: string;
  rateBp?: number;
  handlingFee?: Cents;
}

export type Frequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'yearly' | 'custom';

export type DebtType =
  'bank_loan' | 'personal_loan' | 'third_party' | 'financed_purchase' | 'other';

export interface DebtDetails {
  accountId: Id;
  debtType: DebtType;
  creditor: string;
  principal: Cents;
  installment: Cents;
  frequency: Frequency;
  nextDueDate?: ISODate;
  rateBp?: number;
  estimatedEnd?: ISODate;
}

/** "neutral": categorías del sistema (ajustes, saldos iniciales) que no son ingreso ni gasto. */
export type CategoryType = 'income' | 'expense' | 'neutral';
export type CategoryNature = 'fixed' | 'variable' | 'occasional';

export interface Category {
  id: Id;
  name: string;
  type: CategoryType;
  parentId?: Id;
  nature?: CategoryNature;
  icon?: string;
  color?: string;
  /** Identificador estable de las categorías creadas por la app. */
  systemKey?: string;
  archived: boolean;
  order: number;
}

export type TransactionKind =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'card_purchase'
  | 'card_payment'
  | 'debt_payment'
  | 'interest'
  | 'fee'
  | 'card_advance'
  | 'loan_disbursement'
  | 'adjustment';

export type TransactionStatus = 'executed' | 'scheduled';

export interface Transaction {
  id: Id;
  date: ISODate;
  kind: TransactionKind;
  status: TransactionStatus;
  description: string;
  notes?: string;
  paymentMethod?: string;
  /** Abono a deuda: true si es un abono extraordinario (fuera de la cuota). */
  extraPayment?: boolean;
  recurrenceId?: Id;
  /** Fase 4: fecha de la ocurrencia programada que este movimiento confirmó. */
  occurrenceDate?: ISODate;
  installmentPlanId?: Id;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** Asiento. Tiene accountId o categoryId, nunca ambos. Los asientos de una transacción suman 0. */
export interface Posting {
  id: Id;
  transactionId: Id;
  accountId?: Id;
  categoryId?: Id;
  amount: Cents;
}

export interface InstallmentPlan {
  id: Id;
  transactionId: Id;
  installments: number;
  schedule: { date: ISODate; amount: Cents }[];
}

export interface Recurrence {
  id: Id;
  template: {
    kind: TransactionKind;
    description: string;
    amount: Cents;
    accountId?: Id;
    toAccountId?: Id;
    categoryId?: Id;
    paymentMethod?: string;
  };
  frequency: Frequency;
  /** Para frecuencia "custom": cada N días. */
  intervalDays?: number;
  startDate: ISODate;
  endDate?: ISODate;
  /** Próxima ocurrencia sin confirmar ni omitir. Avanza al confirmar u omitir. */
  nextDate: ISODate;
  /** Registrar solo cuando llegue la fecha, sin pedir confirmación. */
  autoConfirm: boolean;
  /** Fase 4: pausado = no genera ocurrencias hasta reanudarlo. */
  paused?: boolean;
  createdAt?: Timestamp;
}

export interface Subscription {
  id: Id;
  name: string;
  recurrenceId: Id;
  status: 'active' | 'cancelled';
}

export interface Budget {
  id: Id;
  name: string;
  period: 'monthly' | 'weekly' | 'custom';
  startDate: ISODate;
  endDate?: ISODate;
  categoryIds: Id[];
  amount: Cents;
  alertThresholds: number[];
}

export interface Goal {
  id: Id;
  name: string;
  target: Cents;
  deadline?: ISODate;
  accountId?: Id;
  description?: string;
  status: 'active' | 'completed' | 'paused' | 'cancelled';
}

export interface GoalContribution {
  id: Id;
  goalId: Id;
  date: ISODate;
  amount: Cents;
  transactionId?: Id;
}

export interface AuditEntry {
  id: Id;
  at: Timestamp;
  action: 'create' | 'update' | 'delete' | 'restore';
  entity: string;
  entityId: Id;
  summary: string;
}

export interface MetaEntry {
  key: 'schemaVersion' | 'installId' | 'createdAt' | 'lastBackupAt' | 'restoredAt';
  value: string | number | null;
}
