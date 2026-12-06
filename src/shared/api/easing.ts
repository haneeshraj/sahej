/** Easing: read and write the temporal ease of selected keyframes; Key Clean. */
import type { OpResult } from '../protocol.ts';
import type { Bezier } from '../../core/stagger.ts';

/** Which sides of the selected keys change. */
export type EaseSides = 'both' | 'in' | 'out';

/**
 * What to write:
 * - cubic: a normalised curve, fitted to each segment's duration and change.
 * - influence: influence only; speed becomes 0 (a classic ease), or is kept with keepSpeed.
 * - speed: speed only, keeping each key's influence.
 * - both: speed and influence as given.
 */
export type EaseWrite = 'cubic' | 'influence' | 'speed' | 'both';

export interface EaseValues {
  /** Normalised curve of the segment; null when it has no height or only one key was read. */
  curve: Bezier | null;
  influenceIn: number;
  influenceOut: number;
  /** Units per second (the property's own units). */
  speedIn: number;
  speedOut: number;
}

export interface EaseApplyArgs extends EaseValues {
  write: EaseWrite;
  keepSpeed: boolean;
  sides: EaseSides;
  /**
   * Every selected key gets the chosen side(s), as After Effects' Easy Ease does. Off: with two
   * or more keys only the segments between them change (out of the first, into the last, both
   * sides of keys in between).
   */
  everyKey: boolean;
}

export interface EaseRead {
  /** False when nothing usable is selected (message says what to do). */
  ok: boolean;
  message: string;
  /** "Layer › Property" of the property read. */
  property: string;
  /** Selected keys on that property. */
  keys: number;
  /** Selected keys on all properties. */
  totalKeys: number;
  /** True when the values describe a segment between two keys. */
  segment: boolean;
  values: EaseValues;
  /** Speed units, e.g. "px/s". */
  units: string;
  /** For a segment: its change in value (along the path for positions) and its duration in seconds; 0 otherwise. */
  distance: number;
  duration: number;
}

export type InterpType = 'linear' | 'hold' | 'bezier' | 'auto';

export interface KeyCleanArgs {
  /** 0 = only exact duplicates; up to 10, in pixels for spatial properties, else the property's units. */
  tolerance: number;
}

export interface KeyCleanResult extends OpResult {
  properties: number;
  before: number;
}

export interface EasingApi {
  'easing.read': { args: Record<string, never>; result: EaseRead };
  'easing.apply': { args: EaseApplyArgs; result: OpResult };
  'easing.interp': { args: { type: InterpType; sides: EaseSides }; result: OpResult };
  /** Select the next (1) or previous (-1) set of keys of the same size, then read it. */
  'easing.step': { args: { dir: 1 | -1 }; result: OpResult & { read: EaseRead } };
  'keyClean.apply': { args: KeyCleanArgs; result: KeyCleanResult };
}
