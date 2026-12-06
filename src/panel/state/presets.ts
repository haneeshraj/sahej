/**
 * Preset management shared by every feature that has reusable configurations:
 * built-in presets (read-only, shipped with Sahaj) plus user presets (save, load, rename,
 * overwrite, delete, import, export). User presets live in presets/<featureId>.json.
 */
import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { readJson, writeJson, pickOpenFile, pickSaveFile, readExternal, writeExternal } from './storage.ts';

export interface Preset<T> {
  id: string;
  name: string;
  data: T;
  builtIn: boolean;
  /** Optional grouping in the menu (e.g. "Smooth", "Snappy"). */
  group?: string;
}

interface PresetFile<T> {
  format: 'sahaj-presets';
  version: 1;
  feature: string;
  items: { id: string; name: string; data: T; updated: string }[];
}

export interface PresetStore<T> {
  feature: string;
  all: ReadonlySignal<Preset<T>[]>;
  user: Signal<Preset<T>[]>;
  /** Id of the preset the current configuration came from, '' when edited/unsaved. */
  current: Signal<string>;
  save(name: string, data: T): Preset<T>;
  overwrite(id: string, data: T): void;
  rename(id: string, name: string): void;
  remove(id: string): void;
  exportTo(): boolean;
  importFrom(): number;
  /** Add presets (from a file or a settings backup); clashing names get a number. */
  importItems(items: unknown[]): number;
  uniqueName(base: string): string;
}

const stores: { [feature: string]: PresetStore<any> } = {};

function newId(): string {
  return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/**
 * Get (or create) the preset store of a feature.
 * @param normalize repairs a stored preset's data (merging it over the feature's defaults)
 */
export function presetStore<T>(feature: string, builtIns: Omit<Preset<T>, 'builtIn'>[], normalize: (raw: unknown) => T): PresetStore<T> {
  if (stores[feature]) return stores[feature] as PresetStore<T>;
  const fileName = 'presets/' + feature;
  const file = readJson<PresetFile<T> | null>(fileName, null);
  const user = signal<Preset<T>[]>(
    file && Array.isArray(file.items)
      ? file.items.filter((x) => x && typeof x.name === 'string').map((x) => ({ id: String(x.id || newId()), name: x.name, data: normalize(x.data), builtIn: false }))
      : [],
  );
  const builtIn: Preset<T>[] = builtIns.map((p) => ({ ...p, builtIn: true }));
  const all = computed(() => [...builtIn, ...user.value]);
  const current = signal('');

  const persist = () => {
    const out: PresetFile<T> = {
      format: 'sahaj-presets',
      version: 1,
      feature,
      items: user.value.map((p) => ({ id: p.id, name: p.name, data: p.data, updated: new Date().toISOString() })),
    };
    writeJson(fileName, out);
  };

  const uniqueName = (base: string) => {
    const names = new Set(all.value.map((p) => p.name.toLowerCase()));
    if (!names.has(base.toLowerCase())) return base;
    for (let i = 2; ; i++) if (!names.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
  };

  const store: PresetStore<T> = {
    feature,
    all,
    user,
    current,
    save(name, data) {
      const p: Preset<T> = { id: newId(), name: uniqueName(name.trim() || 'Preset'), data, builtIn: false };
      user.value = [...user.value, p];
      current.value = p.id;
      persist();
      return p;
    },
    overwrite(id, data) {
      user.value = user.value.map((p) => (p.id === id ? { ...p, data } : p));
      current.value = id;
      persist();
    },
    rename(id, name) {
      const clean = name.trim();
      if (!clean) return;
      user.value = user.value.map((p) => (p.id === id ? { ...p, name: clean } : p));
      persist();
    },
    remove(id) {
      user.value = user.value.filter((p) => p.id !== id);
      if (current.value === id) current.value = '';
      persist();
    },
    exportTo() {
      const path = pickSaveFile('Export ' + feature + ' presets', ['json'], 'sahaj-' + feature.replace(/\W+/g, '-') + '-presets.json');
      if (!path) return false;
      const out: PresetFile<T> = {
        format: 'sahaj-presets',
        version: 1,
        feature,
        items: user.value.map((p) => ({ id: p.id, name: p.name, data: p.data, updated: new Date().toISOString() })),
      };
      return writeExternal(path, JSON.stringify(out, null, 2));
    },
    importFrom() {
      const path = pickOpenFile('Import ' + feature + ' presets', ['json']);
      if (!path) return 0;
      const text = readExternal(path);
      if (!text) return 0;
      let parsed: PresetFile<unknown>;
      try {
        parsed = JSON.parse(text);
      } catch {
        return -1;
      }
      if (!parsed || parsed.format !== 'sahaj-presets' || parsed.feature !== feature || !Array.isArray(parsed.items)) return -1;
      return store.importItems(parsed.items);
    },
    importItems(items) {
      let n = 0;
      for (const x of items as { name?: unknown; data?: unknown }[]) {
        if (!x || typeof x.name !== 'string' || !x.name.trim()) continue;
        user.value = [...user.value, { id: newId(), name: uniqueName(x.name.trim()), data: normalize(x.data), builtIn: false }];
        n++;
      }
      if (n) persist();
      return n;
    },
    uniqueName,
  };
  stores[feature] = store;
  return store;
}

/** Every user preset, by feature (for the settings backup). */
export function exportAllPresets(): { [feature: string]: { name: string; data: unknown }[] } {
  const out: { [feature: string]: { name: string; data: unknown }[] } = {};
  for (const f of Object.keys(stores)) {
    const items = stores[f].user.value.map((p: Preset<unknown>) => ({ name: p.name, data: p.data }));
    if (items.length) out[f] = items;
  }
  return out;
}

/** Add the presets of a settings backup to the matching features. Returns how many were added. */
export function importAllPresets(map: unknown): number {
  if (!map || typeof map !== 'object') return 0;
  let n = 0;
  for (const f of Object.keys(map as object)) {
    const items = (map as { [k: string]: unknown })[f];
    if (stores[f] && Array.isArray(items)) n += stores[f].importItems(items);
  }
  return n;
}
