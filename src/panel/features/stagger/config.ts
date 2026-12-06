import type { StaggerArgs } from '../../../shared/api/stagger.ts';
import type { Bezier } from '../../../core/stagger.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';
import { presetStore } from '../../state/presets.ts';

export const CURVES: { id: string; name: string; curve: Bezier }[] = [
  { id: 'linear', name: 'Even', curve: { x1: 0, y1: 0, x2: 1, y2: 1 } },
  { id: 'in', name: 'Ease in', curve: { x1: 0.42, y1: 0, x2: 1, y2: 1 } },
  { id: 'out', name: 'Ease out', curve: { x1: 0, y1: 0, x2: 0.58, y2: 1 } },
  { id: 'inout', name: 'Ease in-out', curve: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 } },
  { id: 'in-strong', name: 'Strong in', curve: { x1: 0.7, y1: 0, x2: 0.84, y2: 0 } },
  { id: 'out-strong', name: 'Strong out', curve: { x1: 0.16, y1: 1, x2: 0.3, y2: 1 } },
  { id: 'inout-strong', name: 'Strong in-out', curve: { x1: 0.83, y1: 0, x2: 0.17, y2: 1 } },
];

export const STAGGER_DEFAULTS: StaggerArgs = {
  method: 'interval',
  type: 'layers',
  keyUnit: 'auto',
  order: 'top',
  direction: 'forward',
  mode: 'in',
  intervalFrames: 2,
  align: 'first',
  groupSize: 1,
  randomize: false,
  seed: 1,
  curve: CURVES[2].curve,
  durationType: 'custom',
  durationFrames: 30,
};

const num = (v: number, lo: number, hi: number, int = false) => {
  const n = Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo;
  return int ? Math.round(n) : n;
};

export function normalizeStagger(stored: unknown): StaggerArgs {
  const c = mergeDefaults(STAGGER_DEFAULTS, stored);
  if (c.method !== 'graph') c.method = 'interval';
  if (c.type !== 'keys') c.type = 'layers';
  if (['auto', 'layer', 'property', 'key'].indexOf(c.keyUnit) < 0) c.keyUnit = 'auto';
  if (c.order !== 'bottom' && c.order !== 'selection') c.order = 'top';
  if (c.direction !== 'backward') c.direction = 'forward';
  if (c.mode !== 'out') c.mode = 'in';
  if (c.align !== 'cti') c.align = 'first';
  if (c.durationType !== 'workArea') c.durationType = 'custom';
  c.intervalFrames = num(c.intervalFrames, 0, 10000);
  c.groupSize = num(c.groupSize, 1, 1000, true);
  c.seed = num(c.seed, 1, 99999, true);
  c.durationFrames = num(c.durationFrames, 0, 100000);
  c.curve = {
    x1: num(c.curve.x1, 0, 1),
    y1: num(c.curve.y1, 0, 1),
    x2: num(c.curve.x2, 0, 1),
    y2: num(c.curve.y2, 0, 1),
  };
  return c;
}

export const staggerConfig = featureState<StaggerArgs>('stagger', normalizeStagger);

/**
 * A preset is a timing recipe: everything but what is being staggered, so loading one never
 * switches between layers and keyframes.
 */
export type StaggerRecipe = Omit<StaggerArgs, 'type' | 'keyUnit'>;

export function recipeOf(c: StaggerArgs): StaggerRecipe {
  const { type: _t, keyUnit: _k, ...rest } = c;
  return rest;
}

const recipe = (patch: Partial<StaggerRecipe>): StaggerRecipe => ({ ...recipeOf(STAGGER_DEFAULTS), ...patch });

export const staggerPresets = presetStore<StaggerRecipe>(
  'stagger',
  [
    { id: 'b-cascade-2', name: 'Cascade', group: '2 frames', data: recipe({ intervalFrames: 2 }) },
    { id: 'b-cascade-5', name: 'Relaxed cascade', group: '5 frames', data: recipe({ intervalFrames: 5 }) },
    { id: 'b-bottom-up', name: 'Bottom up', group: '3 frames', data: recipe({ order: 'bottom', intervalFrames: 3 }) },
    { id: 'b-chain', name: 'Chain', group: 'end to start', data: recipe({ mode: 'out', intervalFrames: 0 }) },
    { id: 'b-chain-overlap', name: 'Overlapping chain', group: '6 frames', data: recipe({ mode: 'out', intervalFrames: 6 }) },
    { id: 'b-pairs', name: 'Pairs', group: '4 frames', data: recipe({ groupSize: 2, intervalFrames: 4 }) },
    { id: 'b-shuffle', name: 'Shuffle', group: '3 frames', data: recipe({ randomize: true, seed: 7, intervalFrames: 3 }) },
    { id: 'b-graph-out', name: 'Ease out spread', group: '1 second', data: recipe({ method: 'graph', curve: CURVES[2].curve, durationFrames: 30 }) },
    { id: 'b-graph-in', name: 'Ease in spread', group: '1 second', data: recipe({ method: 'graph', curve: CURVES[1].curve, durationFrames: 30 }) },
    { id: 'b-graph-wa', name: 'Across work area', group: 'in-out', data: recipe({ method: 'graph', curve: CURVES[3].curve, durationType: 'workArea' }) },
  ],
  (raw) => recipeOf(normalizeStagger({ ...(raw && typeof raw === 'object' ? raw : {}) })),
);
