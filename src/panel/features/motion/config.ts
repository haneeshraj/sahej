import type { LoopArgs, OvershootArgs, WiggleArgs } from '../../../shared/api/motion.ts';
import type { OvershootKind } from '../../../core/overshoot.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';
import { presetStore } from '../../state/presets.ts';

const num = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && v >= lo && v <= hi;

export const LOOP_DEFAULTS: LoopArgs = { type: 'cycle', side: 'out' };

export const loopConfig = featureState<LoopArgs>('loop', (stored) => {
  const c = mergeDefaults(LOOP_DEFAULTS, stored);
  if (['cycle', 'pingpong', 'offset', 'continue'].indexOf(c.type) < 0) c.type = LOOP_DEFAULTS.type;
  if (['out', 'in', 'both'].indexOf(c.side) < 0) c.side = LOOP_DEFAULTS.side;
  return c;
});

export const WIGGLE_DEFAULTS: WiggleArgs = {
  frequency: 2,
  amount: 20,
  seed: 1,
  loop: 0,
  axes: 'all',
  // Sliders on the layer, so the wiggle can be changed or animated (fade it in) without Sahaj.
  sliders: true,
};

function normalizeWiggle(stored: unknown): WiggleArgs {
  const c = mergeDefaults(WIGGLE_DEFAULTS, stored);
  if (!num(c.frequency, 0, 100)) c.frequency = WIGGLE_DEFAULTS.frequency;
  if (!num(c.amount, -100000, 100000)) c.amount = WIGGLE_DEFAULTS.amount;
  if (!num(c.seed, 0, 100000)) c.seed = WIGGLE_DEFAULTS.seed;
  if (!num(c.loop, 0, 3600)) c.loop = WIGGLE_DEFAULTS.loop;
  if (['all', 'x', 'y'].indexOf(c.axes) < 0) c.axes = WIGGLE_DEFAULTS.axes;
  return c;
}

export const wiggleConfig = featureState<WiggleArgs>('wiggle', normalizeWiggle);

/** What a wiggle preset keeps: the feel, not the seed or where the sliders go. */
export type WiggleRecipe = Pick<WiggleArgs, 'frequency' | 'amount' | 'loop' | 'axes'>;

export function wiggleRecipe(c: WiggleArgs): WiggleRecipe {
  return { frequency: c.frequency, amount: c.amount, loop: c.loop, axes: c.axes };
}

const wiggle = (frequency: number, amount: number): WiggleRecipe => ({ ...wiggleRecipe(WIGGLE_DEFAULTS), frequency, amount });

export const wigglePresets = presetStore<WiggleRecipe>(
  'wiggle',
  [
    { id: 'b-handheld', name: 'Handheld', data: wiggle(1.5, 8) },
    { id: 'b-float', name: 'Float', data: wiggle(0.5, 25) },
    { id: 'b-shake', name: 'Shake', data: wiggle(8, 30) },
    { id: 'b-jitter', name: 'Jitter', data: wiggle(15, 3) },
  ],
  (raw) => wiggleRecipe(normalizeWiggle(raw)),
);

/** Overshoot settings in the panel's units: amount in percent. */
export const OVERSHOOT_DEFAULTS: { [K in OvershootKind]: OvershootArgs } = {
  inertia: { kind: 'inertia', amount: 100, frequency: 3, decay: 6, output: 'keys' },
  bounce: { kind: 'bounce', amount: 50, frequency: 2, decay: 6, output: 'keys' },
};

function normalizeOvershootArgs(kind: OvershootKind, stored: unknown): OvershootArgs {
  const d = OVERSHOOT_DEFAULTS[kind];
  const c = mergeDefaults(d, stored);
  c.kind = kind;
  if (!num(c.amount, 0, kind === 'bounce' ? 95 : 300)) c.amount = d.amount;
  if (!num(c.frequency, 0.1, 30)) c.frequency = d.frequency;
  if (!num(c.decay, 0.1, 50)) c.decay = d.decay;
  if (c.output !== 'keys' && c.output !== 'live') c.output = d.output;
  return c;
}

export const inertiaConfig = featureState<OvershootArgs>('inertia', (stored) => normalizeOvershootArgs('inertia', stored));
export const bounceConfig = featureState<OvershootArgs>('bounce', (stored) => normalizeOvershootArgs('bounce', stored));

/** What an overshoot preset keeps: the feel, not the output. */
export type OvershootRecipe = Pick<OvershootArgs, 'amount' | 'frequency' | 'decay'>;

export function overshootRecipe(c: OvershootArgs): OvershootRecipe {
  return { amount: c.amount, frequency: c.frequency, decay: c.decay };
}

function overshootPresets(kind: OvershootKind, builtIns: { id: string; name: string; amount: number; frequency: number; decay?: number }[]) {
  return presetStore<OvershootRecipe>(
    kind,
    builtIns.map((b) => ({ id: b.id, name: b.name, data: { amount: b.amount, frequency: b.frequency, decay: b.decay === undefined ? OVERSHOOT_DEFAULTS[kind].decay : b.decay } })),
    (raw) => overshootRecipe(normalizeOvershootArgs(kind, raw)),
  );
}

export const inertiaPresets = overshootPresets('inertia', [
  { id: 'b-subtle', name: 'Subtle', amount: 60, frequency: 3, decay: 8 },
  { id: 'b-springy', name: 'Springy', amount: 120, frequency: 4, decay: 4 },
  { id: 'b-jelly', name: 'Jelly', amount: 150, frequency: 6, decay: 3 },
  { id: 'b-heavy', name: 'Heavy', amount: 100, frequency: 1.5, decay: 4 },
]);

export const bouncePresets = overshootPresets('bounce', [
  { id: 'b-rubber', name: 'Rubber ball', amount: 60, frequency: 2 },
  { id: 'b-soft', name: 'Soft landing', amount: 30, frequency: 3 },
  { id: 'b-super', name: 'Super ball', amount: 80, frequency: 1.5 },
  { id: 'b-thud', name: 'Thud', amount: 15, frequency: 4 },
]);
