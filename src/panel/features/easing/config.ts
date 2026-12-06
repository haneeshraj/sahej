import type { EaseRead, EaseSides, EaseValues } from '../../../shared/api/easing.ts';
import type { Bezier } from '../../../core/stagger.ts';
import { BUILTIN_CURVES } from '../../../core/ease.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';
import { presetStore } from '../../state/presets.ts';
import { signal } from '@preact/signals';

export type EaseTab = 'curve' | 'influence' | 'speed';
export type PasteMode = 'cubic' | 'influence' | 'speed' | 'both';

export interface EasingConfig {
  tab: EaseTab;
  curve: Bezier;
  influenceIn: number;
  influenceOut: number;
  linkInfluence: boolean;
  keepSpeed: boolean;
  speedIn: number;
  speedOut: number;
  sides: EaseSides;
  /** Load the selection's ease into the editor whenever the selection changes. */
  follow: boolean;
  pasteMode: PasteMode;
}

export const EASING_DEFAULTS: EasingConfig = {
  tab: 'curve',
  curve: { x1: 0.333, y1: 0, x2: 0.667, y2: 1 },
  influenceIn: 33.333,
  influenceOut: 33.333,
  linkInfluence: true,
  keepSpeed: false,
  speedIn: 0,
  speedOut: 0,
  sides: 'both',
  follow: true,
  pasteMode: 'cubic',
};

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);

export function normalizeCurve(raw: unknown): Bezier {
  const c = mergeDefaults(EASING_DEFAULTS.curve, raw);
  return { x1: clamp(c.x1, 0, 1), y1: clamp(c.y1, -2, 3), x2: clamp(c.x2, 0, 1), y2: clamp(c.y2, -2, 3) };
}

export const easingConfig = featureState<EasingConfig>('easing', (stored) => {
  const c = mergeDefaults(EASING_DEFAULTS, stored);
  if (c.tab !== 'influence' && c.tab !== 'speed') c.tab = 'curve';
  if (c.sides !== 'in' && c.sides !== 'out') c.sides = 'both';
  if (['cubic', 'influence', 'speed', 'both'].indexOf(c.pasteMode) < 0) c.pasteMode = 'cubic';
  c.curve = normalizeCurve(c.curve);
  c.influenceIn = clamp(c.influenceIn, 0.1, 100);
  c.influenceOut = clamp(c.influenceOut, 0.1, 100);
  c.speedIn = clamp(c.speedIn, -1e6, 1e6);
  c.speedOut = clamp(c.speedOut, -1e6, 1e6);
  return c;
});

/** Copied ease (Copy Ease / Paste Ease). Kept with the feature state so Sahaj Mini shares it. */
export interface EaseClip {
  values: EaseValues;
  property: string;
  segment: boolean;
}

export const easeClipboard = featureState<EaseClip | null>('easing.clipboard', (stored) => {
  const s = stored as EaseClip | null;
  if (!s || typeof s !== 'object' || !s.values) return null;
  return {
    property: String(s.property || ''),
    segment: !!s.segment,
    values: {
      curve: s.values.curve ? normalizeCurve(s.values.curve) : null,
      influenceIn: clamp(s.values.influenceIn, 0.1, 100),
      influenceOut: clamp(s.values.influenceOut, 0.1, 100),
      speedIn: clamp(s.values.speedIn, -1e6, 1e6),
      speedOut: clamp(s.values.speedOut, -1e6, 1e6),
    },
  };
});

/** Last read of the selection's ease (shown on the Easing page). */
export const lastRead = signal<EaseRead | null>(null);

/** The easing library: built-in curves plus the user's own (presets of a Bezier). */
export const easeLibrary = presetStore<Bezier>(
  'easing',
  BUILTIN_CURVES.map((b) => ({ id: 'b-' + b.id, name: b.name, group: b.group, data: b.curve })),
  normalizeCurve,
);

/** The curve the Influence tab describes (speed 0 at both ends). */
export function influenceCurve(c: EasingConfig): Bezier {
  return { x1: c.influenceOut / 100, y1: 0, x2: 1 - c.influenceIn / 100, y2: 1 };
}

export function cssCurve(b: Bezier): string {
  const f = (v: number) => String(Math.round(v * 1000) / 1000);
  return `cubic-bezier(${f(b.x1)}, ${f(b.y1)}, ${f(b.x2)}, ${f(b.y2)})`;
}
