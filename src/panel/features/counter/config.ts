import type { CounterArgs } from '../../../shared/api/counter.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';
import { presetStore } from '../../state/presets.ts';

export const COUNTER_DEFAULTS: CounterArgs = {
  start: 0,
  end: 100,
  frames: 60,
  decimals: 0,
  thousands: ',',
  decimalMark: '.',
  prefix: '',
  suffix: '',
  easeOut: true,
};

export const THOUSANDS = ['', ',', '.', ' ', "'"];

const LIMIT = 1000000;

function normalizeCounter(stored: unknown): CounterArgs {
  const c = mergeDefaults(COUNTER_DEFAULTS, stored);
  const ok = (v: unknown, lo: number, hi: number) => typeof v === 'number' && v >= lo && v <= hi;
  if (!ok(c.start, -LIMIT, LIMIT)) c.start = COUNTER_DEFAULTS.start;
  if (!ok(c.end, -LIMIT, LIMIT)) c.end = COUNTER_DEFAULTS.end;
  if (!ok(c.frames, 0, 36000)) c.frames = COUNTER_DEFAULTS.frames;
  if (!ok(c.decimals, 0, 6)) c.decimals = COUNTER_DEFAULTS.decimals;
  if (THOUSANDS.indexOf(c.thousands) < 0) c.thousands = COUNTER_DEFAULTS.thousands;
  if (c.decimalMark !== '.' && c.decimalMark !== ',') c.decimalMark = COUNTER_DEFAULTS.decimalMark;
  return c;
}

export const counterConfig = featureState<CounterArgs>('counter', normalizeCounter);

/** A counter preset is a number format. */
export type CounterFormatRecipe = Pick<CounterArgs, 'decimals' | 'thousands' | 'decimalMark' | 'prefix' | 'suffix'>;

export function counterFormat(c: CounterArgs): CounterFormatRecipe {
  return { decimals: c.decimals, thousands: c.thousands, decimalMark: c.decimalMark, prefix: c.prefix, suffix: c.suffix };
}

const format = (patch: Partial<CounterFormatRecipe>): CounterFormatRecipe => ({ ...counterFormat(COUNTER_DEFAULTS), ...patch });

export const counterPresets = presetStore<CounterFormatRecipe>(
  'counter',
  [
    { id: 'b-whole', name: 'Whole number', data: format({}) },
    { id: 'b-dollars', name: 'Dollars', data: format({ prefix: '$', decimals: 2 }) },
    { id: 'b-euros', name: 'Euros', data: format({ thousands: '.', decimalMark: ',', decimals: 2, suffix: ' €' }) },
    { id: 'b-percent', name: 'Percent', data: format({ suffix: '%' }) },
    { id: 'b-one-decimal', name: 'One decimal', data: format({ decimals: 1, thousands: '' }) },
  ],
  (raw) => counterFormat(normalizeCounter(raw)),
);
