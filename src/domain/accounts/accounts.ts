/** Cuentas de dinero (Fase 2): validación, tipos visibles y presentación. */
import { z } from 'zod/mini';
import type { Account, MoneyAccountKind } from '../types';
import { MONEY_ACCOUNT_KINDS } from '../types';
import { isCents } from '../money/money';
import { isISODate, type ISODate } from '../dates/dates';
import { zodFieldErrors, type Result } from '../validation/errors';

/** Tipos que el usuario elige. Nequi y Daviplata son billeteras con la entidad ya puesta. */
export interface AccountPreset {
  id: string;
  label: string;
  kind: MoneyAccountKind;
  institution?: string;
  isLiquid: boolean;
}

export const ACCOUNT_PRESETS: readonly AccountPreset[] = [
  { id: 'savings', label: 'Cuenta de ahorros', kind: 'savings', isLiquid: true },
  { id: 'checking', label: 'Cuenta corriente', kind: 'checking', isLiquid: true },
  { id: 'cash', label: 'Efectivo', kind: 'cash', isLiquid: true },
  { id: 'nequi', label: 'Nequi', kind: 'wallet', institution: 'Nequi', isLiquid: true },
  { id: 'daviplata', label: 'Daviplata', kind: 'wallet', institution: 'Daviplata', isLiquid: true },
  { id: 'wallet', label: 'Otra billetera digital', kind: 'wallet', isLiquid: true },
  { id: 'other', label: 'Otra cuenta', kind: 'other', isLiquid: true },
];

export const KIND_LABELS: Record<Account['kind'], string> = {
  savings: 'Ahorros',
  checking: 'Corriente',
  cash: 'Efectivo',
  wallet: 'Billetera digital',
  other: 'Otra',
  credit_card: 'Tarjeta de crédito',
  loan: 'Préstamo',
};

export function accountTypeLabel(account: Pick<Account, 'kind' | 'institution'>): string {
  if (account.kind === 'wallet' && account.institution) return account.institution;
  const base = KIND_LABELS[account.kind];
  return account.institution ? `${base} · ${account.institution}` : base;
}

export interface AccountInput {
  name: string;
  kind: MoneyAccountKind;
  institution?: string;
  openingBalance: number;
  openingDate: ISODate;
  isLiquid: boolean;
}

const schema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Escribe un nombre para la cuenta.'),
      z.maxLength(40, 'Máximo 40 caracteres.'),
    ),
  kind: z.enum(MONEY_ACCOUNT_KINDS as [MoneyAccountKind, ...MoneyAccountKind[]], {
    error: 'Elige un tipo de cuenta.',
  }),
  institution: z.optional(z.string().check(z.trim(), z.maxLength(40, 'Máximo 40 caracteres.'))),
  openingBalance: z
    .number({ error: 'Escribe un saldo inicial válido.' })
    .check(z.refine(isCents, 'Escribe un saldo inicial válido.')),
  openingDate: z
    .string({ error: 'Elige una fecha válida.' })
    .check(z.refine(isISODate, 'Elige una fecha válida.')),
  isLiquid: z.boolean(),
});

export function validateAccount(
  input: AccountInput,
  ctx: { existing: readonly Account[]; editingId?: string; today: ISODate },
): Result<AccountInput> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: zodFieldErrors(parsed.error) };
  const value = { ...parsed.data, institution: parsed.data.institution || undefined };
  const errors: Record<string, string> = {};
  if (value.openingDate > ctx.today)
    errors.openingDate = 'El saldo inicial no puede tener fecha futura.';
  const clash = ctx.existing.some(
    (a) =>
      a.id !== ctx.editingId &&
      a.status === 'active' &&
      a.name.trim().toLocaleLowerCase('es') === value.name.toLocaleLowerCase('es'),
  );
  if (clash) errors.name = 'Ya tienes una cuenta activa con ese nombre.';
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}
