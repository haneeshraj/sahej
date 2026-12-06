/** Stagger: offset layers or keyframes in time, by a fixed interval or along a curve. */
import type { OpResult } from '../protocol.ts';
import type { Bezier, StaggerDirection, StaggerMode, StaggerOrder } from '../../core/stagger.ts';

export type StaggerType = 'layers' | 'keys';
/** What one staggered item is when staggering keyframes. */
export type KeyUnit = 'auto' | 'layer' | 'property' | 'key';
export type StaggerMethod = 'interval' | 'graph';

export interface StaggerArgs {
  method: StaggerMethod;
  type: StaggerType;
  keyUnit: KeyUnit;
  order: StaggerOrder;
  /** Interval method only. */
  direction: StaggerDirection;
  mode: StaggerMode;
  /** Frames between starts (mode 'in') or frames of overlap (mode 'out'); may be fractional. */
  intervalFrames: number;
  /** Where the first item goes: the current time, or where the first item already is. */
  align: 'cti' | 'first';
  /** Items per group (1 = no grouping). Items of a group move together. */
  groupSize: number;
  randomize: boolean;
  seed: number;
  /** Graph method only. */
  curve: Bezier;
  durationType: 'custom' | 'workArea';
  durationFrames: number;
}

export interface StaggerResult extends OpResult {
  /** Number of staggered items (layers or keyframe blocks). */
  items: number;
}

export interface StaggerApi {
  'stagger.apply': { args: StaggerArgs; result: StaggerResult };
}
