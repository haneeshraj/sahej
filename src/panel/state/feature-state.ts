/**
 * Last-used configuration of each feature page, so a page reopens the way it was left.
 * Stored in state.json as { [featureId]: config }.
 */
import { signal, type Signal } from '@preact/signals';
import { readJson, writeJson } from './storage.ts';
import { broadcast, onHostEvent } from '../host/cep.ts';

const FILE = 'state';
const EVENT = 'dev.sahaj.state';
const instance = Math.random().toString(36).slice(2);
const all: { [id: string]: unknown } = readJson<{ [id: string]: unknown }>(FILE, {});
const signals: { [id: string]: Signal<unknown> } = {};
const normalizers: { [id: string]: (stored: unknown) => unknown } = {};
let timer: number | undefined;
let applying = false;

function persist(): void {
  if (applying) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    writeJson(FILE, all);
    broadcast(EVENT, { from: instance });
  }, 300);
}

/**
 * Keep both Sahaj panels on the same settings: when the other one saves, reload the file.
 * (Sahaj Mini runs tools with whatever the main panel's pages were last set to.)
 */
export function syncFeatureState(): void {
  onHostEvent(EVENT, (d) => {
    if ((d as { from?: string } | null)?.from === instance) return;
    const fresh = readJson<{ [id: string]: unknown }>(FILE, {});
    applying = true;
    try {
      for (const id of Object.keys(fresh)) {
        all[id] = fresh[id];
        if (signals[id]) signals[id].value = normalizers[id](fresh[id]);
      }
    } finally {
      applying = false;
    }
  });
}

/**
 * A signal holding a feature's configuration. `normalize` merges the stored value over the
 * defaults and repairs anything invalid, so an old file can never break a page.
 */
export function featureState<T>(id: string, normalize: (stored: unknown) => T): Signal<T> {
  if (!signals[id]) {
    const s = signal<T>(normalize(all[id]));
    let first = true;
    s.subscribe((v) => {
      if (first) {
        first = false;
        return;
      }
      all[id] = v;
      persist();
    });
    signals[id] = s as Signal<unknown>;
    normalizers[id] = normalize;
  }
  return signals[id] as Signal<T>;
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
