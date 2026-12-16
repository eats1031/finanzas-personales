import { describe, expect, it } from 'vitest';
import {
  change,
  expensePace,
  formatShare,
  reportPeriod,
  shares,
  shortMonth,
} from '$domain/reports/reports';
import { csvNumber, csvText, movementsCsv } from '$domain/reports/csv';
import type { MovementItem } from '$domain/movements/view';

const TODAY = '2026-12-16';

describe('períodos del reporte', () => {
  it('mes actual, anterior y el siguiente cruzando de año', () => {
    const p = reportPeriod('month', 0, TODAY);
    expect(p).toMatchObject({ start: '2026-12-01', end: '2026-12-31', label: 'diciembre de 2026' });
    expect(p.previous).toMatchObject({ start: '2026-11-01', end: '2026-11-30' });
    const jan = reportPeriod('month', 1, TODAY);
    expect(jan.start).toBe('2027-01-01');
    expect(jan.previous.end).toBe('2026-12-31');
    const feb = reportPeriod('month', -10, '2027-12-31');
    expect(feb).toMatchObject({ start: '2027-02-01', end: '2027-02-28' });
  });

  it('año y personalizado comparan con un período de la misma longitud', () => {
    expect(reportPeriod('year', -1, TODAY)).toMatchObject({
      start: '2025-01-01',
      end: '2025-12-31',
      previous: { start: '2024-01-01', end: '2024-12-31' },
    });
    const c = reportPeriod('custom', 0, TODAY, { start: '2026-12-01', end: '2026-12-10' });
    expect(c.previous).toMatchObject({ start: '2026-11-21', end: '2026-11-30' });
    expect(c.label).toBe('01/12/2026 – 10/12/2026');
    // Rango invertido: se usa hoy.
    const bad = reportPeriod('custom', 0, TODAY, { start: '2026-12-10', end: '2026-12-01' });
    expect(bad).toMatchObject({ start: TODAY, end: TODAY });
  });

  it('meses cortos', () => {
    expect(shortMonth('2026-09-01')).toBe('sep');
    expect(shortMonth('2027-01-01', true)).toBe('ene 27');
  });
});

describe('porcentajes', () => {
  it('suman exactamente 100,0 % con el mayor residuo', () => {
    const s = shares([1, 1, 1]);
    expect(s.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(s).toEqual([334, 333, 333]);
    expect(shares([0, 0])).toEqual([0, 0]);
    expect(shares([5, -3, 5])).toEqual([500, 0, 500]);
    const many = shares([123_456, 7, 99_999, 1, 50_000_00]);
    expect(many.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(formatShare(153)).toBe('15,3 %');
    expect(formatShare(1000)).toBe('100,0 %');
  });

  it('variación frente al período anterior', () => {
    expect(change(150, 100)).toBe(50);
    expect(change(50, 100)).toBe(-50);
    expect(change(10, 0)).toBeNull();
    expect(change(-50, -100)).toBe(50);
  });
});

describe('ritmo de gasto', () => {
  it('promedio diario y proyección del mes en curso', () => {
    const p = reportPeriod('month', 0, TODAY);
    const pace = expensePace(p, 1_600_000, TODAY)!;
    expect(pace).toEqual({
      elapsedDays: 16,
      totalDays: 31,
      dailyAverage: 100_000,
      projected: 3_100_000,
    });
  });
  it('un período cerrado no proyecta; uno futuro no tiene ritmo', () => {
    const nov = reportPeriod('month', -1, TODAY);
    expect(expensePace(nov, 3_000_000, TODAY)).toMatchObject({ elapsedDays: 30, projected: null });
    expect(expensePace(reportPeriod('month', 1, TODAY), 0, TODAY)).toBeNull();
  });
});

describe('CSV', () => {
  it('números sin miles y con coma decimal', () => {
    expect(csvNumber(125_000_050)).toBe('1250000,50');
    expect(csvNumber(-5)).toBe('-0,05');
    expect(csvNumber(100)).toBe('1');
  });

  it('protege contra fórmulas y escapa separadores', () => {
    expect(csvText('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvText('+57 300')).toBe("'+57 300");
    expect(csvText('Pan; leche')).toBe('"Pan; leche"');
    expect(csvText('línea\nnueva')).toBe('línea nueva');
    expect(csvText(undefined)).toBe('');
  });

  it('una fila por movimiento, en orden, con BOM y encabezado', () => {
    const item = (over: Partial<MovementItem>): MovementItem =>
      ({
        id: 'x',
        kind: 'expense',
        date: '2026-12-02',
        description: 'Mercado',
        amount: -5_000_000,
        magnitude: 5_000_000,
        accountId: 'a',
        accountName: 'Nequi',
        categoryName: 'Alimentación',
        incomeEffect: 0,
        expenseEffect: 5_000_000,
        pending: false,
        status: 'executed',
        createdAt: '2026-12-02T10:00:00.000Z',
        ...over,
      }) as MovementItem;
    const csv = movementsCsv([
      item({ id: 'b', date: '2026-12-03', description: 'Arriendo', categoryName: 'Vivienda' }),
      item({}),
    ]);
    expect(csv.startsWith('\uFEFFFecha;Tipo;Descripción')).toBe(true);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe('02/12/2026;Gasto;Mercado;Alimentación;Nequi;;-50000;0;50000;');
    expect(lines[2]!.startsWith('03/12/2026;Gasto;Arriendo')).toBe(true);
  });
});

describe('formato corto de valores para gráficos', async () => {
  const { formatCompactCOP, pesos } = await import('$domain/money/money');
  it('mil y millones con coma decimal', () => {
    expect(formatCompactCOP(pesos(850_000))).toBe('$ 850 mil');
    expect(formatCompactCOP(pesos(4_550_000))).toBe('$ 4,6 M');
    expect(formatCompactCOP(pesos(4_000_000))).toBe('$ 4 M');
    expect(formatCompactCOP(pesos(1_250_000_000))).toBe('$ 1.250 M');
    expect(formatCompactCOP(-pesos(999_600))).toBe('−$ 1 M');
    expect(formatCompactCOP(pesos(950))).toBe('$ 950');
    expect(formatCompactCOP(0)).toBe('$ 0');
  });
});
