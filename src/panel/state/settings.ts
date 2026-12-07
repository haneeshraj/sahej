/**
 * User preferences and workspace customization, persisted to settings.json and kept in sync
 * between the main panel and Sahaj Mini.
 */
import { effect, signal } from '@preact/signals';
import { broadcast, onHostEvent } from '../host/cep.ts';
import { readJson, writeJson } from './storage.ts';

export type TimeUnit = 'frames' | 'seconds';
export type LabelMode = 'auto' | 'always' | 'never';
export type Density = 'comfortable' | 'compact';

export interface UserScript {
  id: string;
  name: string;
  /** Absolute path of a .jsx / .jsxbin file. */
  path: string;
  /** Icon name from Sahaj's set. */
  icon: string;
  /** Accent colour for the tile (CSS colour) or '' for the default. */
  color: string;
  /** Run as one undo step (off for scripts that open their own undo groups). */
  undo: boolean;
}

export interface Settings {
  version: 1;
  timeUnit: TimeUnit;
  labels: LabelMode;
  density: Density;
  tooltips: boolean;
  confirmDestructive: boolean;
  /** Tool ids, in the user's order. Also what Sahaj Mini shows. */
  favorites: string[];
  /** Tool ids hidden from the category boards (still reachable through search). */
  hidden: string[];
  /** Custom tool order per category (tool ids). */
  order: { [category: string]: string[] };
  /** Category the panel last showed. */
  lastCategory: string;
  /** What the panel opens on: 'last' (where you left it) or a category id. */
  homepage: string;
  scripts: UserScript[];
  mini: { labels: boolean };
  /** Folded areas the user opened: a page's "More options", a board section's extra tools. */
  expanded: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  timeUnit: 'frames',
  labels: 'auto',
  density: 'comfortable',
  tooltips: true,
  confirmDestructive: true,
  favorites: ['markerMotion.copier', 'markerMotion.grow', 'stagger', 'easing.copy', 'easing.paste', 'layout.anchor.center'],
  hidden: [],
  order: {},
  lastCategory: 'animate',
  homepage: 'last',
  scripts: [],
  mini: { labels: false },
  expanded: [],
};

const FILE = 'settings';
const EVENT = 'dev.sahaj.settings';

function load(): Settings {
  const raw = readJson<Partial<Settings>>(FILE, {});
  return normalize(raw);
}

/** Fill gaps and drop junk so an old or hand-edited file never breaks the panel. */
export function normalize(raw: Partial<Settings> | null | undefined): Settings {
  const s = { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) } as Settings;
  const strings = (v: unknown, def: string[]) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : def);
  s.version = 1;
  s.timeUnit = s.timeUnit === 'seconds' ? 'seconds' : 'frames';
  s.labels = s.labels === 'always' || s.labels === 'never' ? s.labels : 'auto';
  s.density = s.density === 'compact' ? 'compact' : 'comfortable';
  s.tooltips = s.tooltips !== false;
  s.confirmDestructive = s.confirmDestructive !== false;
  s.favorites = strings(s.favorites, DEFAULT_SETTINGS.favorites);
  s.hidden = strings(s.hidden, []);
  s.order = s.order && typeof s.order === 'object' ? s.order : {};
  s.lastCategory = typeof s.lastCategory === 'string' ? s.lastCategory : 'animate';
  s.homepage = typeof s.homepage === 'string' ? s.homepage : 'last';
  s.scripts = Array.isArray(s.scripts)
    ? s.scripts.filter((x) => x && typeof x.path === 'string' && typeof x.name === 'string').map((x) => ({
        id: String(x.id || Math.random().toString(36).slice(2)),
        name: x.name,
        path: x.path,
        icon: typeof x.icon === 'string' ? x.icon : 'script',
        color: typeof x.color === 'string' ? x.color : '',
        undo: x.undo !== false,
      }))
    : [];
  s.mini = { labels: !!(s.mini && s.mini.labels) };
  s.expanded = strings(s.expanded, []);
  return s;
}

export const settings = signal<Settings>(load());

let saving = false;
let pending: number | undefined;

effect(() => {
  const value = settings.value;
  if (saving) return;
  window.clearTimeout(pending);
  pending = window.setTimeout(() => {
    writeJson(FILE, value);
    broadcast(EVENT, { from: instanceId });
  }, 150);
});

const instanceId = Math.random().toString(36).slice(2);

// Another Sahaj panel changed the settings: reload them without echoing back.
onHostEvent(EVENT, (d) => {
  const from = (d as { from?: string } | null)?.from;
  if (from === instanceId) return;
  saving = true;
  settings.value = load();
  saving = false;
});

export function updateSettings(patch: Partial<Settings>): void {
  settings.value = { ...settings.value, ...patch };
}

export function isFavorite(id: string): boolean {
  return settings.value.favorites.indexOf(id) >= 0;
}

/** Whether the user opened a folded area (see Settings.expanded). */
export function isExpanded(id: string): boolean {
  return settings.value.expanded.indexOf(id) >= 0;
}

export function setExpanded(id: string, open: boolean): void {
  const rest = settings.value.expanded.filter((x) => x !== id);
  updateSettings({ expanded: open ? [...rest, id] : rest });
}

export function toggleFavorite(id: string): void {
  const fav = settings.value.favorites;
  updateSettings({ favorites: fav.indexOf(id) >= 0 ? fav.filter((x) => x !== id) : [...fav, id] });
}

export function toggleHidden(id: string): void {
  const h = settings.value.hidden;
  updateSettings({ hidden: h.indexOf(id) >= 0 ? h.filter((x) => x !== id) : [...h, id] });
}
