import { describe, expect, it } from 'vitest';
import { accountTypeLabel, validateAccount, type AccountInput } from '$domain/accounts/accounts';
import { selectableCategories, validateCategory } from '$domain/categories/categories';
import type { Account, Category } from '$domain/types';
import { pesos } from '$domain/money/money';

const existing = [
  { id: 'a1', name: 'Bancolombia', status: 'active' },
  { id: 'a2', name: 'Vieja', status: 'archived' },
] as Account[];
const input = (over: Partial<AccountInput> = {}): AccountInput => ({
  name: 'Nequi',
  kind: 'wallet',
  institution: 'Nequi',
  openingBalance: pesos(150_000),
  openingDate: '2026-12-01',
  isLiquid: true,
  ...over,
});
const ctx = { existing, today: '2026-12-14' };

describe('cuentas', () => {
  it('acepta una cuenta válida y recorta espacios', () => {
    expect(validateAccount(input({ name: '  Nequi  ' }), ctx)).toMatchObject({
      ok: true,
      value: { name: 'Nequi' },
    });
  });

  it.each([
    [{ name: '' }, 'name'],
    [{ name: 'x'.repeat(41) }, 'name'],
    [{ name: 'bancolombia' }, 'name'],
    [{ kind: 'credit_card' as never }, 'kind'],
    [{ openingBalance: 1.5 }, 'openingBalance'],
    [{ openingDate: '2026-12-15' }, 'openingDate'],
    [{ openingDate: 'ayer' }, 'openingDate'],
  ] as [Partial<AccountInput>, string][])('rechaza %o', (over, field) => {
    const r = validateAccount(input(over), ctx);
    expect(r.ok ? {} : r.errors).toHaveProperty(field);
  });

  it('permite reutilizar el nombre de una cuenta archivada y conservar el propio al editar', () => {
    expect(validateAccount(input({ name: 'Vieja' }), ctx).ok).toBe(true);
    expect(validateAccount(input({ name: 'Bancolombia' }), { ...ctx, editingId: 'a1' }).ok).toBe(
      true,
    );
  });

  it('acepta saldos iniciales negativos (sobregiro) y en cero', () => {
    expect(validateAccount(input({ openingBalance: -pesos(20_000) }), ctx).ok).toBe(true);
    expect(validateAccount(input({ openingBalance: 0 }), ctx).ok).toBe(true);
  });

  it('nombra el tipo de cuenta', () => {
    expect(accountTypeLabel({ kind: 'wallet', institution: 'Daviplata' })).toBe('Daviplata');
    expect(accountTypeLabel({ kind: 'savings', institution: 'Davivienda' })).toBe(
      'Ahorros · Davivienda',
    );
    expect(accountTypeLabel({ kind: 'cash' })).toBe('Efectivo');
  });
});

describe('categorías', () => {
  const cats = [
    { id: 'c1', name: 'Comida', type: 'expense', archived: false, order: 2 },
    { id: 'c2', name: 'Arriendo', type: 'expense', archived: false, order: 1 },
    { id: 'c3', name: 'Viejo', type: 'expense', archived: true, order: 0 },
    { id: 'c4', name: 'Comida', type: 'income', archived: false, order: 0 },
  ] as Category[];

  it('no permite nombres repetidos dentro del mismo tipo', () => {
    expect(validateCategory({ name: 'comida', type: 'expense' }, { existing: cats }).ok).toBe(
      false,
    );
    expect(validateCategory({ name: 'Viejo', type: 'expense' }, { existing: cats }).ok).toBe(true);
    expect(
      validateCategory({ name: 'Comida', type: 'expense' }, { existing: cats, editingId: 'c1' }).ok,
    ).toBe(true);
    expect(validateCategory({ name: '', type: 'expense' }, { existing: cats }).ok).toBe(false);
  });

  it('lista solo las activas del tipo pedido, en orden', () => {
    expect(selectableCategories(cats, 'expense').map((c) => c.id)).toEqual(['c2', 'c1']);
  });
});
