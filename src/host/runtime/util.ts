/**
 * Small ES3-safe helpers (ExtendScript has no Array#forEach/map/filter/indexOf, no Object.keys).
 * Kept as plain functions: patching built-in prototypes would leak into every other script
 * running in After Effects' shared engine.
 */

export function indexOf<T>(list: T[], item: T): number {
  for (let i = 0; i < list.length; i++) if (list[i] === item) return i;
  return -1;
}

export function contains<T>(list: T[], item: T): boolean {
  return indexOf(list, item) >= 0;
}

export function mapArr<T, U>(list: T[], fn: (item: T, i: number) => U): U[] {
  const out: U[] = [];
  for (let i = 0; i < list.length; i++) out.push(fn(list[i], i));
  return out;
}

export function filterArr<T>(list: T[], fn: (item: T, i: number) => boolean): T[] {
  const out: T[] = [];
  for (let i = 0; i < list.length; i++) if (fn(list[i], i)) out.push(list[i]);
  return out;
}

export function isArray(v: unknown): v is unknown[] {
  return v instanceof Array;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Stable insertion sort (ExtendScript's Array#sort is not guaranteed stable). */
export function sortBy<T>(list: T[], key: (item: T) => number): T[] {
  const out = list.slice(0);
  for (let i = 1; i < out.length; i++) {
    const item = out[i];
    const k = key(item);
    let j = i - 1;
    while (j >= 0 && key(out[j]) > k) {
      out[j + 1] = out[j];
      j--;
    }
    out[j + 1] = item;
  }
  return out;
}

export function plural(n: number, one: string, many?: string): string {
  return n + ' ' + (n === 1 ? one : many || one + 's');
}

/** Trim whitespace (String#trim is ES5). */
export function trim(s: string): string {
  return s.replace(/^\s+|\s+$/g, '');
}
