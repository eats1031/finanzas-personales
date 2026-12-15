import { describe, expect, it } from 'vitest';
import {
  daysInMonth,
  formatDateCO,
  isISODate,
  monthLabel,
  monthRange,
  parseDateCO,
  todayInBogota,
} from '$domain/dates/dates';

describe('fechas en Bogotá', () => {
  it('calcula "hoy" en Bogotá aunque en UTC ya sea el día siguiente', () => {
    // 15 dic 2026 03:30 UTC = 14 dic 2026 22:30 en Bogotá (UTC−5)
    expect(todayInBogota(new Date('2026-12-15T03:30:00Z'))).toBe('2026-12-14');
    expect(todayInBogota(new Date('2026-12-15T05:00:00Z'))).toBe('2026-12-15');
  });

  it('valida fechas ISO, incluidos años bisiestos', () => {
    expect(isISODate('2028-02-29')).toBe(true);
    expect(isISODate('2026-02-29')).toBe(false);
    expect(isISODate('2026-13-01')).toBe(false);
    expect(isISODate('2026-1-01')).toBe(false);
    expect(isISODate(20261214)).toBe(false);
    expect(daysInMonth(2026, 2)).toBe(28);
  });

  it('convierte entre AAAA-MM-DD y DD/MM/AAAA', () => {
    expect(formatDateCO('2026-12-14')).toBe('14/12/2026');
    expect(parseDateCO('14/12/2026')).toBe('2026-12-14');
    expect(parseDateCO('5/1/2027')).toBe('2027-01-05');
    expect(parseDateCO('31/02/2026')).toBeNull();
    expect(parseDateCO('2026-12-14')).toBeNull();
  });

  it('obtiene el rango y el nombre del mes', () => {
    expect(monthRange('2026-02-10')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(monthRange('2026-12-14')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(monthLabel('2026-12-14')).toBe('diciembre de 2026');
  });

  it('rechaza fechas inválidas en las funciones que las requieren', () => {
    expect(() => formatDateCO('2026-02-30')).toThrow(RangeError);
  });
});
