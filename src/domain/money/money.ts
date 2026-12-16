/**
 * Dinero en centavos enteros.
 *
 * Regla: todo monto se guarda y se calcula como un entero de centavos de peso colombiano
 * (`$ 45.320,50` → `4532050`). Nunca se usan decimales de punto flotante para dinero.
 * El formato se construye a mano para que sea idéntico en Safari, Chrome y en las pruebas.
 */

export type Cents = number;

export const CENTS_PER_PESO = 100;
/** Límite práctico: 10 billones de pesos. Muy por debajo de Number.MAX_SAFE_INTEGER. */
export const MAX_ABS_CENTS = 10_000_000_000_000 * CENTS_PER_PESO;

export class MoneyError extends Error {
  override name = 'MoneyError';
}

export function isCents(value: unknown): value is Cents {
  return (
    typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= MAX_ABS_CENTS
  );
}

export function assertCents(value: unknown, label = 'monto'): Cents {
  if (!isCents(value)) {
    throw new MoneyError(`El ${label} debe ser un número entero de centavos válido.`);
  }
  return value;
}

/** Convierte pesos enteros a centavos. */
export function pesos(amount: number): Cents {
  if (!Number.isSafeInteger(amount)) throw new MoneyError('Los pesos deben ser un número entero.');
  return assertCents(amount * CENTS_PER_PESO);
}

export function addCents(...values: Cents[]): Cents {
  return sumCents(values);
}

export function sumCents(values: Iterable<Cents>): Cents {
  let total = 0;
  for (const v of values) total += assertCents(v);
  return assertCents(total, 'total');
}

export function negate(value: Cents): Cents {
  return value === 0 ? 0 : -assertCents(value);
}

/**
 * Reparte un total en `parts` partes enteras. El residuo se suma a la última parte,
 * así la suma de las partes es siempre exactamente el total (cuotas diferidas).
 */
export function splitCents(total: Cents, parts: number): Cents[] {
  assertCents(total, 'total');
  if (!Number.isSafeInteger(parts) || parts < 1) {
    throw new MoneyError('El número de partes debe ser un entero mayor que cero.');
  }
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const base = Math.floor(abs / parts);
  const remainder = abs - base * parts;
  const result = Array.from({ length: parts }, () => base * sign);
  result[parts - 1] = (base + remainder) * sign;
  return result;
}

/**
 * Multiplica un monto por una tasa en puntos básicos (1 % = 100 pb) y redondea
 * al centavo más cercano; las mitades se alejan de cero.
 */
export function applyBasisPoints(amount: Cents, basisPoints: number): Cents {
  assertCents(amount);
  if (!Number.isSafeInteger(basisPoints)) {
    throw new MoneyError('La tasa debe expresarse en puntos básicos enteros.');
  }
  const product = amount * basisPoints;
  if (!Number.isSafeInteger(product)) throw new MoneyError('El cálculo excede el rango seguro.');
  return roundHalfAwayFromZero(product, 10_000);
}

function roundHalfAwayFromZero(numerator: number, denominator: number): number {
  const sign = numerator < 0 ? -1 : 1;
  const abs = Math.abs(numerator);
  const q = Math.floor(abs / denominator);
  const r = abs - q * denominator;
  const rounded = r * 2 >= denominator ? q + 1 : q;
  return rounded === 0 ? 0 : sign * rounded;
}

export interface FormatOptions {
  /** "auto": muestra centavos solo si existen. */
  decimals?: 'auto' | 'always' | 'never';
  /** Antepone "+" a los valores positivos. */
  signPositive?: boolean;
  /** Incluye el símbolo "$". */
  symbol?: boolean;
}

const MINUS = '−'; // signo menos tipográfico (U+2212)
const NBSP = '\u00A0';

function groupThousands(integer: number): string {
  const digits = String(integer);
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    const fromEnd = digits.length - i;
    out += digits.charAt(i);
    if (fromEnd > 1 && fromEnd % 3 === 1) out += '.';
  }
  return out;
}

/** Formato colombiano: `$ 1.250.000` · `$ 45.320,50` · `−$ 80.000`. */
export function formatCOP(value: Cents, options: FormatOptions = {}): string {
  const { decimals = 'auto', signPositive = false, symbol = true } = options;
  assertCents(value);
  const abs = Math.abs(value);
  const whole = Math.floor(abs / CENTS_PER_PESO);
  const cents = abs % CENTS_PER_PESO;

  let body = groupThousands(whole);
  const showCents = decimals === 'always' || (decimals === 'auto' && cents !== 0);
  if (showCents) body += ',' + String(cents).padStart(2, '0');

  const prefix = symbol ? `$${NBSP}` : '';
  const sign = value < 0 ? MINUS : value > 0 && signPositive ? '+' : '';
  return `${sign}${prefix}${body}`;
}

/**
 * Formato corto para ejes y etiquetas de gráficos: "$ 850 mil", "$ 4,5 M", "$ 1.250 M".
 * Redondea a una cifra decimal en millones (si es menor que 100 M) y a enteros en miles.
 */
export function formatCompactCOP(value: Cents): string {
  assertCents(value);
  const pesos = Math.abs(value) / CENTS_PER_PESO;
  const sign = value < 0 ? MINUS : '';
  let body: string;
  if (pesos >= 1_000_000) {
    const millions = pesos / 1_000_000;
    const rounded = millions < 100 ? Math.round(millions * 10) / 10 : Math.round(millions);
    const [int, dec] = String(rounded).split('.');
    body = `${groupThousands(Number(int))}${dec ? `,${dec}` : ''} M`;
  } else if (pesos >= 1_000) {
    const thousands = Math.round(pesos / 1_000);
    body = thousands >= 1_000 ? '1 M' : `${thousands} mil`;
  } else {
    body = groupThousands(Math.round(pesos));
  }
  return `${sign}$${NBSP}${body}`;
}

/**
 * Interpreta lo que el usuario escribe en un campo de valor (formato colombiano).
 * Acepta "1.250.000", "1250000", "$ 1.250.000", "45.320,50", "45320,5".
 * El punto siempre es separador de miles; la coma, separador decimal.
 * Devuelve null si el texto no es un monto válido.
 */
export function parseCOPInput(input: string): Cents | null {
  // \s también cubre el espacio no separable (U+00A0).
  const cleaned = input.replace(/[\s$]/g, '').replace(/^\+/, '');
  if (cleaned === '') return null;
  const negative = cleaned.startsWith('-') || cleaned.startsWith(MINUS);
  const unsigned = negative ? cleaned.slice(1) : cleaned;

  const match = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(unsigned);
  if (!match) return null;
  const wholeDigits = (match[1] ?? '').replace(/\./g, '');
  const fraction = (match[2] ?? '').padEnd(2, '0');
  const whole = Number(wholeDigits);
  const cents = whole * CENTS_PER_PESO + Number(fraction || '0');
  if (!isCents(cents)) return null;
  return negative ? negate(cents) : cents;
}

/**
 * Formatea lo que el usuario va escribiendo en un campo de valor: agrupa los miles con punto
 * y conserva una coma decimal con hasta 2 cifras. "1250000" → "1.250.000"; "45320,5" → "45.320,5".
 */
export function formatTypingCOP(raw: string, allowNegative = false): string {
  const negative = allowNegative && /^\s*[-−]/.test(raw);
  const cleaned = raw.replace(/[^\d,]/g, '');
  const [intPart = '', ...rest] = cleaned.split(',');
  const intDigits = intPart.replace(/^0+(?=\d)/, '').slice(0, 15);
  const grouped = intDigits === '' ? '' : groupThousands(Number(intDigits));
  const hasComma = cleaned.includes(',');
  const decimals = rest.join('').slice(0, 2);
  const body = hasComma ? `${grouped || '0'},${decimals}` : grouped;
  return negative ? `-${body}` : body;
}

/**
 * Algunos iPhone (según la región) muestran "." en el teclado decimal en vez de ",".
 * El punto que el usuario acaba de escribir al final, o el de un valor pegado como "1000.52",
 * se interpreta como coma decimal. Los puntos de miles (seguidos de 3 cifras) no se tocan.
 */
export function normalizeDecimalTyping(
  raw: string,
  event: { inputType?: string; data?: string | null },
): string {
  if (raw.includes(',')) return raw;
  if (event.inputType === 'insertText' && event.data === '.' && raw.endsWith('.')) {
    return `${raw.slice(0, -1)},`;
  }
  if (event.inputType === 'insertFromPaste' && /\.\d{1,2}\s*$/.test(raw)) {
    const i = raw.lastIndexOf('.');
    return `${raw.slice(0, i)},${raw.slice(i + 1)}`;
  }
  return raw;
}
