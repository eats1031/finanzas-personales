import { describe, expect, it } from 'vitest';
import { barPath, niceTicks, scaleLinear } from '$ui/charts/scale';

describe('escalas de los gráficos', () => {
  it('marcas redondas que incluyen el cero y cubren el máximo', () => {
    expect(niceTicks(0, 4_800_000_00)).toEqual([0, 2_000_000_00, 4_000_000_00, 6_000_000_00]);
    const neg = niceTicks(-1_200_000_00, 3_000_000_00);
    expect(neg[0]).toBeLessThanOrEqual(-1_200_000_00);
    expect(neg).toContain(0);
    expect(neg[neg.length - 1]).toBeGreaterThanOrEqual(3_000_000_00);
    expect(niceTicks(0, 0)).toEqual([0, 100_000_00]);
  });

  it('proyección lineal y barras con punta redondeada', () => {
    const y = scaleLinear([0, 100], [200, 0]);
    expect(y(0)).toBe(200);
    expect(y(50)).toBe(100);
    expect(barPath(0, 10, 100, 100)).toBe('');
    const up = barPath(0, 10, 100, 40);
    expect(up.startsWith('M0,100 V44')).toBe(true);
    const down = barPath(0, 10, 100, 160);
    expect(down.startsWith('M0,100 V156')).toBe(true);
  });
});
