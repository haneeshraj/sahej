/**
 * Color: the palette library (saved palettes), the palette being worked on, and each tool's
 * settings.
 *
 * A palette has a stable id: linked colors in a project refer to it, so editing the palette
 * recolors them. Built-in palettes are templates (loading one starts a fresh palette with its own
 * id); a saved palette keeps its id, so reopening it later and changing a swatch still updates
 * the layers linked to it.
 */
import { effect, signal } from '@preact/signals';
import type { ColorTarget, Palette, PaletteSwatch } from '../../../shared/api/color.ts';
import { HARMONIES, hexToRgb, rgbToHex, type Harmony } from '../../../core/color.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';
import { presetStore, type Preset } from '../../state/presets.ts';

const ID = /^[A-Za-z0-9_-]+$/;

const num = (v: number, lo: number, hi: number, int = false) => {
  const n = Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo;
  return int ? Math.round(n) : n;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.indexOf(v as T) >= 0 ? (v as T) : def);

export function newId(prefix: string): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export const MAX_SWATCHES = 500;

/** Repair a swatch list: valid colors, unique ids, sensible names. */
export function cleanSwatches(list: unknown): PaletteSwatch[] {
  const out: PaletteSwatch[] = [];
  const seen = new Set<string>();
  for (const raw of Array.isArray(list) ? list : []) {
    const s = (raw || {}) as Partial<PaletteSwatch>;
    const rgb = hexToRgb(String(s.color || ''));
    if (!rgb) continue;
    let id = ID.test(String(s.id || '')) ? String(s.id) : newId('s');
    while (seen.has(id)) id = newId('s');
    seen.add(id);
    const name = String(s.name || '').trim().slice(0, 60) || 'Color ' + (out.length + 1);
    out.push({ id, name, color: rgbToHex(rgb) });
    if (out.length >= MAX_SWATCHES) break;
  }
  return out;
}

/** What a saved palette stores: its colors, and the id that linked colors refer to. */
export interface PaletteData {
  paletteId: string;
  swatches: PaletteSwatch[];
}

export function normalizePaletteData(raw: unknown): PaletteData {
  const r = (raw || {}) as Partial<PaletteData>;
  return { paletteId: ID.test(String(r.paletteId || '')) ? String(r.paletteId) : '', swatches: cleanSwatches(r.swatches) };
}

function builtIn(id: string, name: string, colors: [string, string][], group: string): Omit<Preset<PaletteData>, 'builtIn'> {
  return { id, name, group, data: { paletteId: '', swatches: colors.map(([n, c], i) => ({ id: 's' + (i + 1), name: n, color: c })) } };
}

export const BUILT_IN_PALETTES = [
  builtIn('pal-studio', 'Studio', [['Ink', '#14141f'], ['Paper', '#f4f1ea'], ['Signal', '#ff4d3d'], ['Sky', '#3d8bff'], ['Sun', '#ffc93c']], 'Brand'),
  builtIn('pal-sunset', 'Sunset', [['Night', '#0b1d51'], ['Violet', '#725ac1'], ['Coral', '#f45b69'], ['Peach', '#ffb88c'], ['Sand', '#ffe6a7']], 'Warm'),
  builtIn('pal-earth', 'Earth', [['Bark', '#3d2c2e'], ['Clay', '#8c5e58'], ['Ochre', '#c9a227'], ['Wheat', '#e9d8a6'], ['Sage', '#94a89a']], 'Warm'),
  builtIn('pal-ocean', 'Ocean', [['Deep', '#03045e'], ['Sea', '#0077b6'], ['Lagoon', '#00b4d8'], ['Foam', '#90e0ef'], ['Mist', '#caf0f8']], 'Cool'),
  builtIn('pal-forest', 'Forest', [['Pine', '#1b4332'], ['Moss', '#2d6a4f'], ['Leaf', '#52b788'], ['Mint', '#b7e4c7'], ['Cloud', '#f1faee']], 'Cool'),
  builtIn('pal-candy', 'Candy', [['Pink', '#ff5d8f'], ['Blush', '#ff97b7'], ['Lemon', '#ffd166'], ['Jade', '#06d6a0'], ['Marine', '#118ab2']], 'Bright'),
  builtIn('pal-neon', 'Neon Night', [['Void', '#0d0221'], ['Magenta', '#ff2a6d'], ['Cyan', '#05d9e8'], ['Ice', '#d1f7ff'], ['Volt', '#f9c80e']], 'Bright'),
  builtIn('pal-grays', 'Grays', [['Black', '#000000'], ['Charcoal', '#333333'], ['Gray', '#808080'], ['Silver', '#cccccc'], ['White', '#ffffff']], 'Neutral'),
];

export const paletteStore = presetStore<PaletteData>('palettes', BUILT_IN_PALETTES, normalizePaletteData);

/** The palette on the Palette page; `preset` is the saved palette it came from, if any. */
export interface WorkingPalette extends Palette {
  preset: string;
}

function fromBuiltIn(p: Omit<Preset<PaletteData>, 'builtIn'>): WorkingPalette {
  return { id: newId('p'), name: p.name, swatches: cleanSwatches(p.data.swatches), preset: p.id };
}

export const paletteState = featureState<WorkingPalette>('color.palette', (s) => {
  const r = (s || null) as Partial<WorkingPalette> | null;
  if (!r || !Array.isArray(r.swatches)) return fromBuiltIn(BUILT_IN_PALETTES[0]);
  return {
    id: ID.test(String(r.id || '')) ? String(r.id) : newId('p'),
    name: String(r.name || 'Palette').slice(0, 60),
    swatches: cleanSwatches(r.swatches),
    preset: String(r.preset || ''),
  };
});

// Reopen showing the saved palette the working one came from.
if (paletteStore.all.value.some((p) => p.id === paletteState.value.preset)) paletteStore.current.value = paletteState.value.preset;
effect(() => {
  const cur = paletteStore.current.value;
  const w = paletteState.peek();
  if (cur && cur !== w.preset) paletteState.value = { ...w, preset: cur };
});

/** PresetBar: a palette counts as unchanged while its colors are (its id is not a setting). */
export function sameSwatches(a: PaletteData, b: PaletteData): boolean {
  return JSON.stringify(a.swatches) === JSON.stringify(b.swatches);
}

/** Load a palette from the library (built-ins start a fresh palette with their colors). */
export function onPaletteLoad(data: PaletteData): void {
  const p = paletteStore.all.value.find((x) => x.id === paletteStore.current.value);
  if (p && p.builtIn) {
    paletteState.value = fromBuiltIn(p);
    return;
  }
  const id = data.paletteId || (p && ID.test(p.id) ? p.id : newId('p'));
  paletteState.value = { id, name: p ? p.name : 'Palette', swatches: cleanSwatches(data.swatches), preset: p ? p.id : '' };
}

/**
 * "Save as new": the saved palette keeps the working palette's id (so colors linked so far
 * follow it), unless another saved palette already has that id; then the copy gets its own.
 */
export function preparePaletteSave(v: PaletteData): PaletteData {
  const taken = paletteStore.user.value.some((p) => p.data.paletteId === v.paletteId);
  if (v.paletteId && !taken) return v;
  const id = newId('p');
  paletteState.value = { ...paletteState.value, id };
  return { ...v, paletteId: id };
}

/** Start a new, unsaved palette (from extracted colors, a harmony, a file). */
export function startPalette(name: string, colors: { name?: string; color: string }[]): void {
  paletteStore.current.value = '';
  paletteState.value = {
    id: newId('p'),
    name,
    swatches: cleanSwatches(colors.map((c, i) => ({ id: 's' + (i + 1), name: c.name || 'Color ' + (i + 1), color: c.color }))),
    preset: '',
  };
}

/** The working palette as the host gets it (named as in the library). */
export function hostPalette(): Palette {
  const w = paletteState.value;
  const p = paletteStore.all.value.find((x) => x.id === paletteStore.current.value);
  return { id: w.id, name: p && !p.builtIn ? p.name : w.name, swatches: w.swatches };
}

/** Palettes found in the open project (refreshed by the Palette page). */
export const projectPalettes = signal<Palette[]>([]);

export interface ColorSettings {
  /** Apply links (live) rather than plain values. */
  link: boolean;
  target: ColorTarget;
}

export const TARGETS: { value: ColorTarget; label: string; tip: string }[] = [
  { value: 'auto', label: 'Auto', tip: 'Fills, or strokes on shapes without fills; text fill; a Fill effect on other layers' },
  { value: 'fill', label: 'Fill', tip: 'Fills of shapes and text' },
  { value: 'stroke', label: 'Stroke', tip: 'Strokes of shapes and text' },
  { value: 'both', label: 'Both', tip: 'Fills and strokes' },
];

export const COLOR_SETTINGS_DEFAULTS: ColorSettings = { link: true, target: 'auto' };

export const colorSettings = featureState<ColorSettings>('color.settings', (s) => {
  const c = mergeDefaults<ColorSettings>(COLOR_SETTINGS_DEFAULTS, s);
  c.link = c.link !== false;
  c.target = oneOf(c.target, ['auto', 'fill', 'stroke', 'both'] as const, 'auto');
  return c;
});

export type Scope = 'selection' | 'comp' | 'project';

export const SCOPES: { value: Scope; label: string; tip: string }[] = [
  { value: 'selection', label: 'Selection', tip: 'The selected layers' },
  { value: 'comp', label: 'Comp', tip: 'Every layer in the active composition' },
  { value: 'project', label: 'Project', tip: 'Every composition in the project' },
];

export interface ReplaceConfig {
  from: string;
  to: string;
  /** Percent of OKLab distance (0 = exact; about 2 = a just-visible difference). */
  tolerance: number;
  scope: Scope;
}

export const REPLACE_DEFAULTS: ReplaceConfig = { from: '#ff4d3d', to: '#3d8bff', tolerance: 2, scope: 'comp' };

export const replaceConfig = featureState<ReplaceConfig>('color.replace', (s) => {
  const c = mergeDefaults<ReplaceConfig>(REPLACE_DEFAULTS, s);
  c.from = hexToRgb(c.from) ? rgbToHex(hexToRgb(c.from) as number[]) : '#ff4d3d';
  c.to = hexToRgb(c.to) ? rgbToHex(hexToRgb(c.to) as number[]) : '#3d8bff';
  c.tolerance = num(c.tolerance, 0, 30);
  c.scope = oneOf(c.scope, ['selection', 'comp', 'project'] as const, 'comp');
  return c;
});

export interface AdjustConfig {
  hue: number;
  saturation: number;
  brightness: number;
}

export const adjustConfig = featureState<AdjustConfig>('color.adjust', (s) => {
  const c = mergeDefaults<AdjustConfig>({ hue: 0, saturation: 0, brightness: 0 }, s);
  c.hue = num(c.hue, -180, 180);
  c.saturation = num(c.saturation, -100, 100);
  c.brightness = num(c.brightness, -100, 100);
  return c;
});

export interface HarmonyConfig {
  kind: Harmony;
  base: string;
  count: number;
}

export const harmonyConfig = featureState<HarmonyConfig>('color.harmony', (s) => {
  const c = mergeDefaults<HarmonyConfig>({ kind: 'analogous', base: '#3d8bff', count: 5 }, s);
  c.kind = oneOf(
    c.kind,
    HARMONIES.map((h) => h.id),
    'analogous',
  );
  c.base = hexToRgb(c.base) ? rgbToHex(hexToRgb(c.base) as number[]) : '#3d8bff';
  c.count = num(c.count, 2, 12, true);
  return c;
});

/** Harmonies whose size the user chooses (the others have a fixed number of colors). */
export const COUNTED_HARMONIES: Harmony[] = ['analogous', 'shades', 'tints', 'complementary'];

export interface SwitchConfig {
  match: 'order' | 'nearest';
  scope: Scope;
}

export const switchConfig = featureState<SwitchConfig>('color.switch', (s) => {
  const c = mergeDefaults<SwitchConfig>({ match: 'order', scope: 'comp' }, s);
  c.match = oneOf(c.match, ['order', 'nearest'] as const, 'order');
  c.scope = oneOf(c.scope, ['selection', 'comp', 'project'] as const, 'comp');
  return c;
});

export const extractConfig = featureState<{ tolerance: number }>('color.extract', (s) => {
  const c = mergeDefaults<{ tolerance: number }>({ tolerance: 3 }, s);
  c.tolerance = num(c.tolerance, 0, 30);
  return c;
});
