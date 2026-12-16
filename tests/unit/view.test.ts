import { describe, expect, it } from 'vitest';
import {
  buildMovementItems,
  filterMovements,
  groupByDate,
  normalizeText,
  periodRange,
  totalsOf,
} from '$domain/movements/view';
import { addDays, dayLabel } from '$domain/dates/dates';
import {
  formatCOP,
  formatTypingCOP,
  normalizeDecimalTyping,
  parseCOPInput,
} from '$domain/money/money';
import type { Account, Category, Posting, Transaction } from '$domain/types';

const T = (n: number) => `2026-12-0${n}T10:00:00.000Z`;
const accounts = [
  { id: 'banco', name: 'Bancolombia' },
  { id: 'nequi', name: 'Nequi' },
] as Account[];
const categories = [
  { id: 'comida', name: 'Alimentación', type: 'expense' },
  { id: 'salario', name: 'Salario', type: 'income' },
  { id: 'ajustes', name: 'Ajustes', type: 'neutral' },
] as Category[];

const txs: Transaction[] = [
  {
    id: 'a',
    kind: 'income',
    date: '2026-12-01',
    status: 'executed',
    description: 'Quincena',
    createdAt: T(1),
    updatedAt: T(1),
  },
  {
    id: 'b',
    kind: 'expense',
    date: '2026-12-05',
    status: 'executed',
    description: 'Mercado del mes',
    notes: 'D1',
    createdAt: T(5),
    updatedAt: T(5),
  },
  {
    id: 'c',
    kind: 'transfer',
    date: '2026-12-05',
    status: 'executed',
    description: 'A Nequi',
    createdAt: T(6),
    updatedAt: T(6),
  },
  {
    id: 'd',
    kind: 'adjustment',
    date: '2026-11-20',
    status: 'executed',
    description: 'Ajuste',
    createdAt: T(2),
    updatedAt: T(2),
  },
  {
    id: 'e',
    kind: 'expense',
    date: '2026-12-20',
    status: 'executed',
    description: 'Arriendo',
    createdAt: T(7),
    updatedAt: T(7),
  },
];
const postings: Posting[] = [
  { id: '1', transactionId: 'a', accountId: 'banco', amount: 200_000 },
  { id: '2', transactionId: 'a', categoryId: 'salario', amount: -200_000 },
  { id: '3', transactionId: 'b', accountId: 'banco', amount: -45_000 },
  { id: '4', transactionId: 'b', categoryId: 'comida', amount: 45_000 },
  { id: '5', transactionId: 'c', accountId: 'banco', amount: -10_000 },
  { id: '6', transactionId: 'c', accountId: 'nequi', amount: 10_000 },
  { id: '7', transactionId: 'd', accountId: 'nequi', amount: -500 },
  { id: '8', transactionId: 'd', categoryId: 'ajustes', amount: 500 },
  { id: '9', transactionId: 'e', accountId: 'banco', amount: -90_000 },
  { id: '10', transactionId: 'e', categoryId: 'comida', amount: 90_000 },
];
const items = buildMovementItems(
  { transactions: txs, postings, accounts, categories },
  '2026-12-14',
);

describe('historial de movimientos', () => {
  it('crea una fila por transacción, más reciente primero', () => {
    expect(items.map((i) => i.id)).toEqual(['e', 'c', 'b', 'a', 'd']);
  });

  it('muestra el valor desde tu punto de vista', () => {
    const by = Object.fromEntries(items.map((i) => [i.id, i]));
    expect(by.a).toMatchObject({
      amount: 200_000,
      accountName: 'Bancolombia',
      categoryName: 'Salario',
    });
    expect(by.b).toMatchObject({ amount: -45_000, categoryName: 'Alimentación' });
    expect(by.c).toMatchObject({
      amount: 10_000,
      accountName: 'Bancolombia',
      toAccountName: 'Nequi',
    });
    expect(by.d).toMatchObject({ amount: -500 });
    expect(by.e?.pending).toBe(true);
    expect(by.a?.pending).toBe(false);
  });

  it('filtra por período, tipo, cuenta (incluido el destino), categoría y monto', () => {
    const ids = (f: Parameters<typeof filterMovements>[1]) =>
      filterMovements(items, f).map((i) => i.id);
    expect(ids({ start: '2026-12-01', end: '2026-12-31' })).toEqual(['e', 'c', 'b', 'a']);
    expect(ids({ kinds: ['expense'] })).toEqual(['e', 'b']);
    expect(ids({ accountId: 'nequi' })).toEqual(['c', 'd']);
    expect(ids({ categoryId: 'comida' })).toEqual(['e', 'b']);
    expect(ids({ min: 10_000, max: 50_000 })).toEqual(['c', 'b']);
  });

  it('busca sin importar mayúsculas ni tildes, también en notas, categoría y cuentas', () => {
    const ids = (text: string) => filterMovements(items, { text }).map((i) => i.id);
    expect(ids('MERCADO')).toEqual(['b']);
    expect(ids('alimentacion')).toEqual(['e', 'b']);
    expect(ids('d1')).toEqual(['b']);
    expect(ids('nequi')).toEqual(['c', 'd']);
    // La ñ también se normaliza a n: buscar "ano" encuentra "año" (aceptable en una búsqueda).
    expect(normalizeText('Ñandú Ácido')).toBe('nandu acido');
  });

  it('los totales excluyen transferencias, ajustes y movimientos futuros', () => {
    expect(totalsOf(items)).toEqual({ income: 200_000, expense: 45_000, net: 155_000, count: 5 });
  });

  it('agrupa por fecha', () => {
    expect(groupByDate(items).map((g) => [g.date, g.items.length])).toEqual([
      ['2026-12-20', 1],
      ['2026-12-05', 2],
      ['2026-12-01', 1],
      ['2026-11-20', 1],
    ]);
  });
});

describe('períodos y fechas', () => {
  it('calcula los rangos predefinidos', () => {
    const today = '2026-03-15';
    expect(periodRange('month', today)).toEqual({ start: '2026-03-01', end: '2026-03-31' });
    expect(periodRange('previous-month', today)).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    });
    expect(periodRange('last-30', today)).toEqual({ start: '2026-02-14', end: '2026-03-15' });
    expect(periodRange('year', today)).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(periodRange('all', today)).toEqual({ start: null, end: null });
    expect(periodRange('custom', today, { start: '2026-01-10' })).toEqual({
      start: '2026-01-10',
      end: null,
    });
    expect(periodRange('previous-month', '2026-01-05')).toEqual({
      start: '2025-12-01',
      end: '2025-12-31',
    });
  });

  it('suma días y nombra los grupos', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(dayLabel('2026-12-14', '2026-12-14')).toBe('Hoy');
    expect(dayLabel('2026-12-13', '2026-12-14')).toBe('Ayer');
    expect(dayLabel('2026-12-15', '2026-12-14')).toBe('Mañana');
    expect(dayLabel('2026-12-07', '2026-12-14')).toBe('lunes 7 de diciembre');
    expect(dayLabel('2025-12-07', '2026-12-14')).toBe('domingo 7 de diciembre de 2025');
  });
});

describe('formato mientras se escribe un valor', () => {
  it.each([
    ['', ''],
    ['1', '1'],
    ['1250000', '1.250.000'],
    ['1.250.000', '1.250.000'],
    ['$ 45320,5', '45.320,5'],
    ['45320,567', '45.320,56'],
    [',5', '0,5'],
    ['0005', '5'],
    ['12a3', '123'],
    ['1,2,3', '1,23'],
  ])('"%s" → "%s"', (raw, expected) => {
    expect(formatTypingCOP(raw)).toBe(expected);
  });

  it('acepta el signo negativo solo si se permite', () => {
    expect(formatTypingCOP('-1000')).toBe('1.000');
    expect(formatTypingCOP('-1000', true)).toBe('-1.000');
  });
});

describe('dos cifras decimales', () => {
  it('escribir "1000,52" cifra por cifra da 1.000,52 y 100052 centavos', () => {
    let text = '';
    for (const ch of '1000,52') text = formatTypingCOP(text + ch);
    expect(text).toBe('1.000,52');
    expect(parseCOPInput(text)).toBe(100_052);
    expect(formatCOP(100_052)).toBe('$\u00A01.000,52');
  });

  it('un punto recién escrito al final se toma como coma decimal (teclado con punto)', () => {
    let text = '';
    for (const ch of '1000.52') {
      const raw = normalizeDecimalTyping(text + ch, { inputType: 'insertText', data: ch });
      text = formatTypingCOP(raw);
    }
    expect(text).toBe('1.000,52');
    expect(parseCOPInput(text)).toBe(100_052);
  });

  it('un valor pegado con punto decimal se respeta; los puntos de miles no se tocan', () => {
    const paste = (v: string) =>
      formatTypingCOP(normalizeDecimalTyping(v, { inputType: 'insertFromPaste' }));
    expect(paste('1000.52')).toBe('1.000,52');
    expect(paste('1000.5')).toBe('1.000,5');
    expect(paste('1.000')).toBe('1.000');
    expect(paste('1.250.000')).toBe('1.250.000');
    expect(paste('1.250.000,75')).toBe('1.250.000,75');
  });

  it('borrar no convierte puntos de miles en decimales', () => {
    const del = (v: string) =>
      formatTypingCOP(normalizeDecimalTyping(v, { inputType: 'deleteContentBackward' }));
    expect(del('1.00')).toBe('100');
    expect(del('1.000,5')).toBe('1.000,5');
  });

  it('una tercera cifra decimal se ignora y un segundo separador también', () => {
    expect(formatTypingCOP('1.000,529')).toBe('1.000,52');
    expect(normalizeDecimalTyping('1.000,5.', { inputType: 'insertText', data: '.' })).toBe(
      '1.000,5.',
    );
    expect(formatTypingCOP('1.000,5.')).toBe('1.000,5');
  });

  it('la suma de valores con centavos es exacta', () => {
    expect(parseCOPInput('1.000,52')! + parseCOPInput('2.000,48')!).toBe(300_100);
    expect(formatCOP(300_100)).toBe('$\u00A03.001');
    expect(formatCOP(10_001)).toBe('$\u00A0100,01');
  });
});

describe('totales sin gastos duplicados (Fase 3)', () => {
  it('compra con tarjeta = gasto; pago de tarjeta = 0; abono = solo intereses', () => {
    const tx = (id: string, kind: Transaction['kind']) =>
      ({
        id,
        kind,
        date: '2026-12-10',
        status: 'executed',
        description: id,
        createdAt: T(1),
        updatedAt: T(1),
      }) as Transaction;
    const data = {
      transactions: [
        tx('compra', 'card_purchase'),
        tx('pago', 'card_payment'),
        tx('abono', 'debt_payment'),
        tx('avance', 'card_advance'),
      ],
      postings: [
        { id: 'a', transactionId: 'compra', accountId: 'visa', amount: -80_000 },
        { id: 'b', transactionId: 'compra', categoryId: 'comida', amount: 80_000 },
        { id: 'c', transactionId: 'pago', accountId: 'banco', amount: -80_000 },
        { id: 'd', transactionId: 'pago', accountId: 'visa', amount: 80_000 },
        { id: 'e', transactionId: 'abono', accountId: 'banco', amount: -62_000 },
        { id: 'f', transactionId: 'abono', accountId: 'moto', amount: 50_000 },
        { id: 'g', transactionId: 'abono', categoryId: 'comida', amount: 12_000 },
        { id: 'h', transactionId: 'avance', accountId: 'visa', amount: -10_000 },
        { id: 'i', transactionId: 'avance', accountId: 'banco', amount: 10_000 },
      ] as Posting[],
      accounts: [
        { id: 'banco', name: 'Banco' },
        { id: 'visa', name: 'Visa' },
        { id: 'moto', name: 'Moto' },
      ] as Account[],
      categories,
    };
    const list = buildMovementItems(data, '2026-12-14');
    expect(totalsOf(list)).toEqual({ income: 0, expense: 92_000, net: -92_000, count: 4 });
    const by = Object.fromEntries(list.map((i) => [i.id, i]));
    expect(by.pago).toMatchObject({
      amount: 80_000,
      accountName: 'Banco',
      toAccountName: 'Visa',
      expenseEffect: 0,
    });
    expect(by.abono).toMatchObject({
      amount: 62_000,
      toAccountName: 'Moto',
      interest: 12_000,
      expenseEffect: 12_000,
    });
    expect(by.compra).toMatchObject({
      amount: -80_000,
      accountName: 'Visa',
      expenseEffect: 80_000,
    });
  });
});
