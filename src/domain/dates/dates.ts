/**
 * Fechas de calendario en la zona America/Bogota.
 *
 * Las fechas financieras se guardan como texto ISO `AAAA-MM-DD` (sin hora), en hora de Bogotá.
 * Colombia no usa horario de verano (UTC−5 todo el año). Se muestran como `DD/MM/AAAA`.
 */

export type ISODate = string;

export const TIME_ZONE = 'America/Bogota';

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

export function isISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string') return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  return d <= daysInMonth(y, mo);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parts(date: ISODate): { y: number; m: number; d: number } {
  if (!isISODate(date)) throw new RangeError(`Fecha inválida: ${String(date)}`);
  return { y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)), d: Number(date.slice(8, 10)) };
}

function toISO(y: number, m: number, d: number): ISODate {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Fecha de hoy en Bogotá, sin importar la zona horaria del dispositivo. */
export function todayInBogota(now: Date = new Date()): ISODate {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const p = Object.fromEntries(fmt.formatToParts(now).map((x) => [x.type, x.value]));
  return toISO(Number(p.year), Number(p.month), Number(p.day));
}

/** `2026-12-14` → `14/12/2026`. */
export function formatDateCO(date: ISODate): string {
  const { y, m, d } = parts(date);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

/** `14/12/2026` → `2026-12-14`, o null si no es una fecha válida. */
export function parseDateCO(input: string): ISODate | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input.trim());
  if (!m) return null;
  const iso = toISO(Number(m[3]), Number(m[2]), Number(m[1]));
  return isISODate(iso) ? iso : null;
}

/** Primer y último día del mes que contiene la fecha. */
export function monthRange(date: ISODate): { start: ISODate; end: ISODate } {
  const { y, m } = parts(date);
  return { start: toISO(y, m, 1), end: toISO(y, m, daysInMonth(y, m)) };
}

/** `2026-12-14` → `diciembre de 2026`. */
export function monthLabel(date: ISODate): string {
  const { y, m } = parts(date);
  return `${MONTHS[m - 1]} de ${y}`;
}

/** Compara dos fechas ISO; las cadenas ISO se ordenan igual que las fechas. */
export function compareDates(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isWithin(date: ISODate, start: ISODate, end: ISODate): boolean {
  return date >= start && date <= end;
}

/** Suma (o resta) días a una fecha de calendario. */
export function addDays(date: ISODate, days: number): ISODate {
  const { y, m, d } = parts(date);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return toISO(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

const WEEKDAYS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
] as const;

/** Encabezado de un grupo de movimientos: "Hoy", "Ayer", "Mañana" o "lunes 14 de diciembre de 2026". */
export function dayLabel(date: ISODate, today: ISODate): string {
  if (date === today) return 'Hoy';
  if (date === addDays(today, -1)) return 'Ayer';
  if (date === addDays(today, 1)) return 'Mañana';
  const { y, m, d } = parts(date);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const year = y === Number(today.slice(0, 4)) ? '' : ` de ${y}`;
  return `${weekday} ${d} de ${MONTHS[m - 1]}${year}`;
}

/** Fecha con un día del mes dado, ajustado al último día si el mes es más corto (31 → 28/29/30). */
export function dateWithDay(year: number, month: number, day: number): ISODate {
  // Normaliza mes y año fuera de rango (por ejemplo, mes 13 → enero del año siguiente).
  const y = year + Math.floor((month - 1) / 12);
  const m = ((((month - 1) % 12) + 12) % 12) + 1;
  return toISO(y, m, Math.min(day, daysInMonth(y, m)));
}

/** Suma meses conservando el día "ancla" (31 de enero + 1 mes = 28/29 de febrero). */
export function addMonths(date: ISODate, months: number, anchorDay?: number): ISODate {
  const { y, m, d } = parts(date);
  return dateWithDay(y, m + months, anchorDay ?? d);
}

/** Próxima fecha (en o después de `from`) que cae en el día `day` del mes. */
export function nextDayOfMonth(day: number, from: ISODate): ISODate {
  const { y, m } = parts(from);
  const thisMonth = dateWithDay(y, m, day);
  return thisMonth >= from ? thisMonth : dateWithDay(y, m + 1, day);
}

/** Día de la semana: 0 = domingo … 6 = sábado. */
export function weekday(date: ISODate): number {
  const { y, m, d } = parts(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Semana de lunes a domingo que contiene la fecha. */
export function weekRange(date: ISODate): { start: ISODate; end: ISODate } {
  const offset = (weekday(date) + 6) % 7; // lunes = 0
  const start = addDays(date, -offset);
  return { start, end: addDays(start, 6) };
}

/** Días entre dos fechas (b − a). */
export function daysBetween(a: ISODate, b: ISODate): number {
  const pa = parts(a);
  const pb = parts(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86_400_000);
}

/** `2026-12-14` → `14 dic`. Para listas compactas de vencimientos. */
export function shortDate(date: ISODate): string {
  const { m, d } = parts(date);
  return `${d} ${MONTHS[m - 1]!.slice(0, 3)}`;
}
