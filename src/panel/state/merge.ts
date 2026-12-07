/**
 * Pure helpers for stored configurations (no panel or host access, so they can be unit tested):
 * merging a stored value over defaults, and counting the settings that differ from them.
 */

/** How many of `keys` differ between a configuration and its defaults (for folded settings). */
export function changedCount<T extends object>(value: T, defaults: T, keys: (keyof T)[]): number {
  let n = 0;
  for (const k of keys) if (JSON.stringify(value[k]) !== JSON.stringify(defaults[k])) n++;
  return n;
}

/** Shallow merge of a stored object over defaults, keeping only keys the defaults know. */
export function mergeDefaults<T extends object>(defaults: T, stored: unknown): T {
  const out = { ...defaults } as Record<string, unknown>;
  if (stored && typeof stored === 'object') {
    for (const k of Object.keys(defaults)) {
      const v = (stored as Record<string, unknown>)[k];
      const d = (defaults as Record<string, unknown>)[k];
      if (v === undefined) continue;
      if (d !== null && typeof d === 'object' && !Array.isArray(d)) out[k] = mergeDefaults(d as object, v);
      else if (typeof v === typeof d) out[k] = v;
    }
  }
  return out as T;
}
