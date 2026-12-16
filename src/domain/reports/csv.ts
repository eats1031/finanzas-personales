/**
 * Exportación de los movimientos de un período a CSV (Fase 5), para abrir en Excel, Numbers o
 * Google Sheets. Formato pensado para Colombia: separador ";", decimales con coma, sin separador
 * de miles y fechas DD/MM/AAAA. El archivo se genera en el dispositivo y lo guarda el usuario;
 * la app no lo sube a ningún lado.
 */
import type { MovementItem } from '../movements/view';
import { MOVEMENT_KIND_LABELS, isMovementKind } from '../operations/movements';
import { formatDateCO } from '../dates/dates';
import type { Cents } from '../money/money';

const HEADER = [
  'Fecha',
  'Tipo',
  'Descripción',
  'Categoría',
  'Cuenta',
  'Cuenta destino',
  'Valor',
  'Ingreso',
  'Gasto',
  'Notas',
];

/** "1250000,5" → valor sin miles y con coma decimal; negativo con "-". */
export function csvNumber(cents: Cents): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const pesos = Math.floor(abs / 100);
  const c = abs % 100;
  return c ? `${sign}${pesos},${String(c).padStart(2, '0')}` : `${sign}${pesos}`;
}

/**
 * Texto seguro para CSV: comillas si hace falta y, si empieza como una fórmula (= + - @ o
 * tabulador), un apóstrofo delante para que la hoja de cálculo no la ejecute.
 */
export function csvText(value: string | undefined): string {
  let v = (value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(v)) v = `'${v}`;
  return /[";]/.test(v) || v !== v.trim() ? `"${v.replace(/"/g, '""')}"` : v;
}

export function movementsCsv(items: readonly MovementItem[]): string {
  const rows = [HEADER.join(';')];
  const ordered = [...items].sort((a, b) =>
    a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date < b.date ? -1 : 1,
  );
  for (const m of ordered) {
    rows.push(
      [
        formatDateCO(m.date),
        csvText(isMovementKind(m.kind) ? MOVEMENT_KIND_LABELS[m.kind] : m.kind),
        csvText(m.description),
        csvText(m.categoryName),
        csvText(m.accountName),
        csvText(m.toAccountName),
        csvNumber(m.amount),
        csvNumber(m.incomeEffect),
        csvNumber(m.expenseEffect),
        csvText(m.notes),
      ].join(';'),
    );
  }
  // BOM: Excel en Windows reconoce así las tildes.
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

export function csvFileName(start: string, end: string): string {
  return `movimientos-${start}-a-${end}.csv`;
}
