import { describe, expect, it } from 'vitest';
import {
  MoneyError,
  applyBasisPoints,
  assertCents,
  formatCOP,
  negate,
  parseCOPInput,
  pesos,
  splitCents,
  sumCents,
} from '$domain/money/money';

describe('centavos enteros', () => {
  it('convierte pesos a centavos', () => {
    expect(pesos(1_250_000)).toBe(125_000_000);
    expect(pesos(0)).toBe(0);
  });

  it('rechaza decimales de punto flotante y valores fuera de rango', () => {
    expect(() => assertCents(10.5)).toThrow(MoneyError);
    expect(() => assertCents(Number.NaN)).toThrow(MoneyError);
    expect(() => assertCents(Number.MAX_SAFE_INTEGER)).toThrow(MoneyError);
    expect(() => pesos(0.1)).toThrow(MoneyError);
  });

  it('suma sin errores de precisión (0,10 + 0,20 = 0,30 exacto)', () => {
    expect(sumCents([10, 20])).toBe(30);
    // Con flotantes 0.1 + 0.2 !== 0.3; con centavos el resultado es exacto.
    expect(sumCents(Array.from({ length: 1000 }, () => 10))).toBe(10_000);
  });

  it('niega sin producir -0', () => {
    expect(Object.is(negate(0), 0)).toBe(true);
    expect(negate(500)).toBe(-500);
  });
});

describe('reparto en cuotas', () => {
  it('reparte el residuo en la última cuota y conserva el total', () => {
    const parts = splitCents(100_000_00, 3);
    expect(parts).toEqual([33_333_33, 33_333_33, 33_333_34]);
    expect(sumCents(parts)).toBe(100_000_00);
  });

  it('funciona con montos negativos y con una sola parte', () => {
    expect(splitCents(-10, 3)).toEqual([-3, -3, -4]);
    expect(splitCents(999, 1)).toEqual([999]);
  });

  it('rechaza un número de partes inválido', () => {
    expect(() => splitCents(100, 0)).toThrow(MoneyError);
    expect(() => splitCents(100, 1.5)).toThrow(MoneyError);
  });
});

describe('tasas en puntos básicos', () => {
  it('aplica la tasa y redondea al centavo, mitades lejos de cero', () => {
    // 2,15 % de $ 1.000.000 = $ 21.500
    expect(applyBasisPoints(pesos(1_000_000), 215)).toBe(pesos(21_500));
    // 1 % de 50 centavos = 0,5 → 1 centavo
    expect(applyBasisPoints(50, 100)).toBe(1);
    expect(applyBasisPoints(-50, 100)).toBe(-1);
    expect(applyBasisPoints(49, 100)).toBe(0);
  });
});

describe('formato colombiano', () => {
  it('usa punto de miles y coma decimal', () => {
    expect(formatCOP(pesos(1_250_000))).toBe('$\u00A01.250.000');
    expect(formatCOP(4_532_050)).toBe('$\u00A045.320,50');
    expect(formatCOP(0)).toBe('$\u00A00');
    expect(formatCOP(pesos(999))).toBe('$\u00A0999');
    expect(formatCOP(pesos(1000))).toBe('$\u00A01.000');
  });

  it('muestra signo negativo y, si se pide, positivo', () => {
    expect(formatCOP(pesos(-80_000))).toBe('−$\u00A080.000');
    expect(formatCOP(pesos(80_000), { signPositive: true })).toBe('+$\u00A080.000');
  });

  it('respeta las opciones de decimales y símbolo', () => {
    expect(formatCOP(pesos(5), { decimals: 'always' })).toBe('$\u00A05,00');
    expect(formatCOP(4_532_050, { decimals: 'never' })).toBe('$\u00A045.320');
    expect(formatCOP(pesos(1_000_000_000), { symbol: false })).toBe('1.000.000.000');
  });
});

describe('lectura de valores escritos', () => {
  it.each([
    ['1.250.000', 125_000_000],
    ['1250000', 125_000_000],
    ['$ 1.250.000', 125_000_000],
    ['45.320,50', 4_532_050],
    ['45320,5', 4_532_050],
    ['0', 0],
    ['-80.000', -8_000_000],
  ])('"%s" → %i centavos', (input, expected) => {
    expect(parseCOPInput(input)).toBe(expected);
  });

  it.each(['', 'abc', '1.25', '1,234,567', '12.34.567', '1,234', '--5', '1e6'])(
    'rechaza "%s"',
    (input) => {
      expect(parseCOPInput(input)).toBeNull();
    },
  );
});
