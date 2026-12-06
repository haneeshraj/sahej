/**
 * Marker Motion: repeat selected keyframes at markers (Copier) or repeat them while carrying
 * the value change forward (Grow). Decisions and the reference comparison: docs/SPEC-NOTES.md.
 */
import type { OpResult } from '../protocol.ts';

/** Where the destination markers come from. */
export type MarkerSource = 'layer' | 'comp';
export type MarkerMotionOperation = 'copier' | 'grow';
/**
 * How Grow accumulates.
 * - step: every repetition starts where the previous one ended (value + n x change).
 * - integrate: the reference tool's "Integrated (additive)" output: the running integral of the
 *   repeated animation, so the keys act as a speed pulse. Live output only.
 */
export type GrowMethod = 'step' | 'integrate';
/** keys: write real keyframes. live: an expression that follows the markers as they move. */
export type MarkerMotionOutput = 'keys' | 'live';

export interface BounceSettings {
  enabled: boolean;
  /** 0..100, the reference's "Bounce Amount" (amplitude = amount / 2.5). */
  amount: number;
  /** 0..100, the reference's "Bounce Frequency" (Hz = frequency / 20). */
  frequency: number;
  /** 0..100, the reference's "Bounce Resistance" (decay = resistance / 20). */
  resistance: number;
}

export interface MarkerMotionArgs {
  operation: MarkerMotionOperation;
  source: MarkerSource;
  output: MarkerMotionOutput;
  growMethod: GrowMethod;
  /** Shift every repetition relative to its marker, in frames (negative = earlier). */
  offsetFrames: number;
  /** Keys output: a repetition stops where the next one starts. */
  truncate: boolean;
  /** Keys output: remove other keyframes inside each destination range first. */
  clearRange: boolean;
  /** Live output only. */
  bounce: BounceSettings;
}

export interface MarkerMotionResult extends OpResult {
  properties: number;
  markers: number;
}

export interface MarkerMotionApi {
  'markerMotion.apply': { args: MarkerMotionArgs; result: MarkerMotionResult };
  /** Removes Sahaj Marker Motion expressions from the selected properties (or whole selected layers). */
  'markerMotion.removeLive': { args: Record<string, never>; result: OpResult };
}
