/**
 * Motion: Loop, Wiggle and Overshoot (Inertia and Bounce). Each puts a live expression on the
 * selected properties (Overshoot can write keyframes instead) and removes only its own.
 * Decisions: docs/SPEC-NOTES.md.
 */
import type { OpResult } from '../protocol.ts';
import type { LoopSide, LoopType, WiggleAxes } from '../../core/motion-expr.ts';
import type { OvershootKind } from '../../core/overshoot.ts';

export interface LoopArgs {
  type: LoopType;
  /** After the last keyframe, before the first, or both. */
  side: LoopSide;
}

export interface WiggleArgs {
  /** Wiggles per second. */
  frequency: number;
  /** How far it moves, in the property's own units. */
  amount: number;
  seed: number;
  /** Repeat seamlessly every this many seconds; 0 never repeats. */
  loop: number;
  axes: WiggleAxes;
  /** Put Frequency and Amount sliders on the layer, so they can be changed or animated there. */
  sliders: boolean;
}

export type OvershootOutput = 'keys' | 'live';

export interface OvershootArgs {
  kind: OvershootKind;
  /** Inertia: how far it carries on, percent of the arriving speed. Bounce: elasticity, percent. */
  amount: number;
  /** Inertia: swings per second. Bounce: bounces per second at the start. */
  frequency: number;
  /** Inertia: how quickly the swings die down. */
  decay: number;
  output: OvershootOutput;
}

export interface MotionResult extends OpResult {
  properties: number;
}

export interface OvershootResult extends MotionResult {
  /** Keyframes written (keys output). */
  keys: number;
}

export interface MotionApi {
  /**
   * Loops the properties with selected keyframes, else the selected properties, else every
   * property of the selected layers that has two or more keyframes.
   */
  'loop.apply': { args: LoopArgs; result: MotionResult };
  'loop.remove': { args: Record<string, never>; result: MotionResult };
  /** Wiggles the selected properties, else the Position of the selected layers. */
  'wiggle.apply': { args: WiggleArgs; result: MotionResult };
  /** Removes Sahaj wiggles from the selected properties or layers, and the sliders they used. */
  'wiggle.remove': { args: Record<string, never>; result: MotionResult };
  /**
   * Keys output: overshoot keyframes after each selected keyframe where the motion stops (or,
   * with only properties or layers selected, after every such keyframe). Live output: an
   * expression on the same properties.
   */
  'overshoot.apply': { args: OvershootArgs; result: OvershootResult };
  'overshoot.remove': { args: { kind: OvershootKind }; result: MotionResult };
}
