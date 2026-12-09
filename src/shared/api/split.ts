/**
 * Split: one layer into many, each staying exactly where it was. Split Text makes a text layer
 * per letter, word or line; Split Shapes (split.shapes) makes a shape layer per top-level shape group.
 */
import type { OpResult } from '../protocol.ts';
import type { SplitBy } from '../../core/split-text.ts';

export type SplitAnchor = 'center' | 'keep';
export type SplitOriginal = 'hide' | 'delete';

export interface SplitTextArgs {
  by: SplitBy;
  /** Each new layer's anchor point at the middle of what it shows, or where the original had it. */
  anchor: SplitAnchor;
  original: SplitOriginal;
}

export interface ExplodeArgs {
  anchor: SplitAnchor;
  original: SplitOriginal;
}

export interface SplitResult extends OpResult {
  /** Layers split. */
  layers: number;
  /** Layers made. */
  created: number;
}

export interface SplitApi {
  'split.text': { args: SplitTextArgs; result: SplitResult };
  'split.shapes': { args: ExplodeArgs; result: SplitResult };
}
