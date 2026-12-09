/**
 * Counter: a text layer that shows a number from a Slider Control, formatted (decimals, a
 * thousands separator, a decimal mark, prefix and suffix). The expression carries the same
 * formatting as `formatNumber`, which the unit tests compare it with. ES3-safe.
 */
import { commentText, num, quote } from './motion-expr.ts';

export const COUNTER_TAG = '// Sahaj Counter';

export interface CounterFormat {
  /** Digits after the decimal mark, 0 to 6. */
  decimals: number;
  /** Between groups of three digits: '', ',', '.', ' ' or "'". */
  thousands: string;
  decimalMark: string;
  prefix: string;
  suffix: string;
}

/** The decimal mark that goes with a thousands separator: a comma when the separator is a dot. */
export function markFor(thousands: string): string {
  return thousands === '.' ? ',' : '.';
}

export function formatNumber(v: number, f: CounterFormat): string {
  const d = Math.max(0, Math.min(6, Math.round(f.decimals)));
  let s = Math.abs(v).toFixed(d);
  const neg = v < 0 && Number(s) !== 0;
  const dot = s.indexOf('.');
  let whole = dot >= 0 ? s.substring(0, dot) : s;
  const frac = dot >= 0 ? s.substring(dot + 1) : '';
  let grouped = '';
  while (whole.length > 3) {
    grouped = f.thousands + whole.substring(whole.length - 3) + grouped;
    whole = whole.substring(0, whole.length - 3);
  }
  s = whole + grouped + (frac ? f.decimalMark + frac : '');
  return (neg ? '-' : '') + f.prefix + s + f.suffix;
}

/**
 * The Source Text expression: the slider's value, formatted. A Slider Control keeps about seven
 * significant digits, so 12345.6 comes back as 12345.5996: values within that rounding of one of
 * `exact` (the start and end numbers) show as exactly that number.
 */
export function buildCounterExpression(control: string, f: CounterFormat, exact?: number[]): string {
  const d = Math.max(0, Math.min(6, Math.round(f.decimals)));
  const ends: string[] = [];
  if (exact) for (let i = 0; i < exact.length; i++) if (isFinite(exact[i])) ends.push(num(exact[i]));
  return [
    COUNTER_TAG + ' · reads the "' + commentText(control) + '" slider',
    '// Change the format with Sahaj (Counter) or edit the values below.',
    'var v = effect(' + quote(control) + ')(1).value, EXACT = [' + ends.join(', ') + '];',
    'for (var e = 0; e < EXACT.length; e++) if (Math.abs(v - EXACT[e]) <= Math.abs(EXACT[e]) * 1e-7 + 1e-9) v = EXACT[e];',
    'var D = ' + d + ', SEP = ' + quote(f.thousands) + ', MARK = ' + quote(f.decimalMark) + ', PRE = ' + quote(f.prefix) + ', SUF = ' + quote(f.suffix) + ';',
    'var s = Math.abs(v).toFixed(D), neg = v < 0 && Number(s) != 0;',
    'var dot = s.indexOf("."), i = dot >= 0 ? s.substring(0, dot) : s, frac = dot >= 0 ? s.substring(dot + 1) : "", g = "";',
    'while (i.length > 3) { g = SEP + i.substring(i.length - 3) + g; i = i.substring(0, i.length - 3); }',
    '(neg ? "-" : "") + PRE + i + g + (frac ? MARK + frac : "") + SUF;',
  ].join('\n');
}

export function isCounterExpression(expr: string): boolean {
  return !!expr && expr.indexOf(COUNTER_TAG) === 0;
}
