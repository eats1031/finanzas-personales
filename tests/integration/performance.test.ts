/**
 * Fase 7 · rendimiento con muchos datos: 4 años de uso intenso (más de 12 000 movimientos).
 * Mide los cálculos que hace la app en cada pantalla. Los límites son amplios a propósito:
 * buscan detectar algo cuadrático o muy lento, no medir al milisegundo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FinanzasDB } from '$data/db';
import { openDatabase } from '$data/database-service';
import { validateBackup } from '$backup/validate';
import { deleteUndoDatabase, restoreBackup } from '$backup/restore';
import {
  firstValue,
  ledgerQuery,
  ledgerSummary,
  accountRows,
  type LedgerData,
} from '$stores/ledger';
import { buildMovementItems, filterMovements, totalsOf } from '$domain/movements/view';
import {
  categoryBreakdown,
  monthlySeries,
  netWorthSeries,
  reportPeriod,
  topExpenses,
  totalsFor,
} from '$domain/reports/reports';
import { calendarEvents, spendable } from '$domain/planning/calendar';
import { calendarInput } from '$features/planning/planning-view';
import { todayInBogota, addDays } from '$domain/dates/dates';
import { buildLargeBackup } from '../fixtures/large-backup';

const today = todayInBogota();
let db: FinanzasDB;
let data: LedgerData;
const timings: Record<string, number> = {};

function time<T>(name: string, fn: () => T): T {
  const t0 = performance.now();
  const result = fn();
  timings[name] = Math.round(performance.now() - t0);
  return result;
}

beforeAll(async () => {
  db = new FinanzasDB(`fase7-perf-${crypto.randomUUID()}`);
  await openDatabase(db);
  const backup = await buildLargeBackup({ today, years: 4, perDay: 8 });
  const checked = await validateBackup(JSON.parse(JSON.stringify(backup)), today);
  if (!checked.ok) throw new Error(checked.errors.join(' '));
  const t0 = performance.now();
  await restoreBackup(checked.backup, db, { keepUndo: false });
  timings.restaurar = Math.round(performance.now() - t0);
  const t1 = performance.now();
  data = await firstValue(ledgerQuery(db));
  timings['leer todo'] = Math.round(performance.now() - t1);
}, 120_000);

afterAll(async () => {
  // eslint-disable-next-line no-console -- informe de tiempos en la salida de las pruebas
  console.info('Tiempos (ms):', timings, 'movimientos:', data.transactions.length);
  await deleteUndoDatabase(db);
  await db.delete();
});

describe('rendimiento con más de 12 000 movimientos', () => {
  it('los cálculos de cada pantalla son rápidos y siguen cuadrando', () => {
    expect(data.transactions.length).toBeGreaterThan(12_000);
    const summary = time('inicio: resumen', () => ledgerSummary(data, today));
    time('inicio: cuentas', () => accountRows(data, today));
    const input = calendarInput(data, today);
    time('inicio: puedes gastar', () => spendable(summary.available, input, today));
    time('calendario: mes', () =>
      calendarEvents(input, `${today.slice(0, 8)}01`, addDays(today, 31), today),
    );
    const items = time('movimientos: lista completa', () => buildMovementItems(data, today));
    const month = time('movimientos: filtrar mes', () =>
      filterMovements(items, { start: `${today.slice(0, 8)}01`, end: today, text: 'gasto' }),
    );
    const year = reportPeriod('year', 0, today);
    time('reportes: totales del año', () => totalsFor(data, year.start, year.end, today));
    time('reportes: categorías del año', () => categoryBreakdown(data, year, 'expense', today));
    time('reportes: 12 meses', () => monthlySeries(data, today, 12, today));
    time('reportes: patrimonio 12 meses', () => netWorthSeries(data, today, 12, today));
    time('reportes: mayores gastos', () => topExpenses(data, year, today));

    for (const [name, ms] of Object.entries(timings)) {
      if (name === 'restaurar' || name === 'leer todo') continue;
      expect.soft(ms, name).toBeLessThan(1500);
    }
    // Siguen cuadrando con muchos datos.
    const monthTotals = totalsOf(
      filterMovements(items, { start: `${today.slice(0, 8)}01`, end: today }),
    );
    expect(monthTotals.expense).toBe(summary.monthExpense);
    expect(month.length).toBeGreaterThan(0);
  });
});
