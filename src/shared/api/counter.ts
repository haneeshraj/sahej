/**
 * Counter: a text layer that counts from one number to another, driven by a Slider Control
 * ("Counter") and formatted by a Source Text expression.
 */
import type { OpResult } from '../protocol.ts';

export interface CounterArgs {
  start: number;
  end: number;
  /** How long the count takes, in frames, from the current time. */
  frames: number;
  /** Digits after the decimal mark, 0 to 6. */
  decimals: number;
  /** Between groups of three digits: '', ',', '.', ' ' or "'". */
  thousands: string;
  /** '.' or ','. */
  decimalMark: string;
  prefix: string;
  suffix: string;
  /** Slow down into the last number. */
  easeOut: boolean;
}

export interface CounterResult extends OpResult {
  /** Text layers that count. */
  layers: number;
}

export interface CounterApi {
  /** Makes the selected text layers count (or updates their count), or adds a new one. */
  'counter.apply': { args: CounterArgs; result: CounterResult };
}
