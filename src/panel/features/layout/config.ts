/** Layout & Transform settings: shared measuring options, per-tool settings and presets. */
import type { AlignTo, AnchorTo, KeyMode } from '../../../shared/api/layout.ts';
import { GRID_KINDS, type GridKind, type GridSpec } from '../../../core/grids.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';
import { presetStore } from '../../state/presets.ts';

const num = (v: number, lo: number, hi: number, int = false) => {
  const n = Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo;
  return int ? Math.round(n) : n;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.indexOf(v as T) >= 0 ? (v as T) : def);

/** How bounds are measured and how moves are keyed: shared by every layout tool. */
export interface LayoutOptions {
  extents: boolean;
  masks: boolean;
  ignoreTextAnimators: boolean;
  keys: KeyMode;
}

export const LAYOUT_OPTIONS_DEFAULTS: LayoutOptions = { extents: true, masks: false, ignoreTextAnimators: false, keys: 'cti' };

export const layoutOptions = featureState<LayoutOptions>('layout.options', (s) => {
  const c = mergeDefaults<LayoutOptions>(LAYOUT_OPTIONS_DEFAULTS, s);
  c.keys = oneOf(c.keys, ['cti', 'all'] as const, 'cti');
  return c;
});

export const alignConfig = featureState<{ to: AlignTo; group: boolean }>('layout.align', (s) => {
  const c = mergeDefaults<{ to: AlignTo; group: boolean }>({ to: 'comp', group: false }, s);
  c.to = oneOf(c.to, ['comp', 'selection', 'first', 'last'] as const, 'comp');
  return c;
});

export interface DistributeConfig {
  mode: 'auto' | 'manual';
  measure: 'gaps' | 'centers';
  spacing: number;
}

export const DISTRIBUTE_DEFAULTS: DistributeConfig = { mode: 'auto', measure: 'gaps', spacing: 20 };

export const distributeConfig = featureState<DistributeConfig>('layout.distribute', (s) => {
  const c = mergeDefaults<DistributeConfig>(DISTRIBUTE_DEFAULTS, s);
  c.mode = oneOf(c.mode, ['auto', 'manual'] as const, 'auto');
  c.measure = oneOf(c.measure, ['gaps', 'centers'] as const, 'gaps');
  c.spacing = num(c.spacing, -10000, 10000);
  return c;
});

export interface ArrangeConfig {
  direction: 'rows' | 'columns';
  layout: 'count' | 'fit' | 'size';
  count: number;
  size: number;
  gap: number;
  lineGap: number;
  cells: 'uniform' | 'own';
  order: 'selection' | 'top';
  place: 'keep' | 'center';
}

export const ARRANGE_DEFAULTS: ArrangeConfig = {
  direction: 'rows',
  layout: 'count',
  count: 4,
  size: 1200,
  gap: 20,
  lineGap: 20,
  cells: 'uniform',
  order: 'selection',
  place: 'keep',
};

export function normalizeArrange(s: unknown): ArrangeConfig {
  const c = mergeDefaults(ARRANGE_DEFAULTS, s);
  c.direction = oneOf(c.direction, ['rows', 'columns'] as const, 'rows');
  c.layout = oneOf(c.layout, ['count', 'fit', 'size'] as const, 'count');
  c.cells = oneOf(c.cells, ['uniform', 'own'] as const, 'uniform');
  c.order = oneOf(c.order, ['selection', 'top'] as const, 'selection');
  c.place = oneOf(c.place, ['keep', 'center'] as const, 'keep');
  c.count = num(c.count, 1, 500, true);
  c.size = num(c.size, 1, 100000);
  c.gap = num(c.gap, -10000, 10000);
  c.lineGap = num(c.lineGap, -10000, 10000);
  return c;
}

export const arrangeConfig = featureState<ArrangeConfig & { auto: boolean }>('layout.arrange', (s) => ({
  ...normalizeArrange(s),
  auto: !!(s && typeof s === 'object' && (s as { auto?: unknown }).auto),
}));

const arr = (patch: Partial<ArrangeConfig>): ArrangeConfig => ({ ...ARRANGE_DEFAULTS, ...patch });

export const arrangePresets = presetStore<ArrangeConfig>(
  'arrange',
  [
    { id: 'b-row', name: 'One row', group: 'centered', data: arr({ count: 500, place: 'center' }) },
    { id: 'b-column', name: 'One column', group: 'centered', data: arr({ direction: 'columns', count: 500, place: 'center' }) },
    { id: 'b-grid-3', name: 'Grid of 3', group: '3 per row', data: arr({ count: 3 }) },
    { id: 'b-grid-4', name: 'Grid of 4', group: '4 per row', data: arr({ count: 4 }) },
    { id: 'b-fit', name: 'Fill the comp width', group: 'fit', data: arr({ layout: 'fit', place: 'center', gap: 40, lineGap: 40 }) },
    { id: 'b-contact', name: 'Contact sheet', group: 'tight', data: arr({ layout: 'fit', gap: 0, lineGap: 0, place: 'center' }) },
    { id: 'b-masonry', name: 'Masonry columns', group: 'own sizes', data: arr({ direction: 'columns', layout: 'fit', cells: 'own', gap: 16, lineGap: 16, place: 'center' }) },
  ],
  normalizeArrange,
);

export interface AnchorConfig {
  to: AnchorTo;
  point: number[];
  rotationLock: boolean;
  masks: boolean;
}

export const ANCHOR_DEFAULTS: AnchorConfig = { to: 'each', point: [0.5, 0.5], rotationLock: true, masks: false };

export const anchorConfig = featureState<AnchorConfig>('layout.anchor', (s) => {
  const c = mergeDefaults<AnchorConfig>(ANCHOR_DEFAULTS, s);
  c.to = oneOf(c.to, ['each', 'selection', 'average', 'first', 'last'] as const, 'each');
  if (!Array.isArray(c.point) || c.point.length !== 2) c.point = [0.5, 0.5];
  c.point = [num(c.point[0], 0, 1), num(c.point[1], 0, 1)];
  return c;
});

export const flipConfig = featureState<{ group: boolean }>('layout.flip', (s) => mergeDefaults({ group: false }, s));

export interface GridsConfig {
  grids: GridSpec[];
  color: string;
  opacity: number;
  width: number;
}

export const GRID_COLORS = ['#ff9933', '#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#ffffff'];

/** How grids look unless a preset or the user says otherwise. */
export const GRID_LOOK_DEFAULTS = { color: GRID_COLORS[0], opacity: 70, width: 2 };

function normalizeSpec(s: unknown): GridSpec | null {
  if (!s || typeof s !== 'object') return null;
  const g = s as Partial<GridSpec>;
  const kind = GRID_KINDS.find((k) => k.kind === g.kind);
  if (!kind) return null;
  return { kind: kind.kind, flipH: !!g.flipH, flipV: !!g.flipV, count: num(Number(g.count), 2, 48, true) };
}

export function normalizeGrids(s: unknown): GridsConfig {
  const c = mergeDefaults<GridsConfig>({ grids: [spec('thirds')], ...GRID_LOOK_DEFAULTS }, s);
  const list = Array.isArray(c.grids) ? c.grids.map(normalizeSpec).filter((g): g is GridSpec => !!g) : [];
  const seen = new Set<GridKind>();
  c.grids = list.filter((g) => (seen.has(g.kind) ? false : (seen.add(g.kind), true)));
  c.color = /^#[0-9a-f]{6}$/i.test(c.color) ? c.color.toLowerCase() : GRID_COLORS[0];
  c.opacity = num(c.opacity, 0, 100);
  c.width = num(c.width, 0.5, 20);
  return c;
}

export function spec(kind: GridKind, patch: Partial<GridSpec> = {}): GridSpec {
  return { kind, flipH: false, flipV: false, count: kind === 'rows' ? 3 : 4, ...patch };
}

export const gridsConfig = featureState<GridsConfig & { live: boolean }>('layout.grids', (s) => ({
  ...normalizeGrids(s),
  live: !(s && typeof s === 'object' && (s as { live?: unknown }).live === false),
}));

const grid = (grids: GridSpec[], patch: Partial<GridsConfig> = {}): GridsConfig => ({ grids, ...GRID_LOOK_DEFAULTS, ...patch });

export const gridPresets = presetStore<GridsConfig>(
  'grids',
  [
    { id: 'b-thirds', name: 'Rule of thirds', data: grid([spec('thirds')]) },
    { id: 'b-golden', name: 'Golden ratio', data: grid([spec('golden'), spec('spiral')]) },
    { id: 'b-dynamic', name: 'Dynamic symmetry', data: grid([spec('diagonals'), spec('triangles')], { color: '#4cc9f0' }) },
    { id: 'b-12col', name: '12 columns', data: grid([spec('columns', { count: 12 })], { color: '#ff4d6d', opacity: 50, width: 1 }) },
    { id: 'b-layout', name: 'Layout grid', data: grid([spec('columns', { count: 6 }), spec('rows', { count: 4 }), spec('safe')], { color: '#06d6a0', opacity: 50, width: 1 }) },
    { id: 'b-center', name: 'Center and safe', data: grid([spec('center'), spec('safe')], { color: '#ffd166', opacity: 60, width: 1 }) },
  ],
  normalizeGrids,
);

export function hexToRgb(hex: string): number[] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
