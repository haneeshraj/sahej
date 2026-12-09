/**
 * Beat Markers: markers where the beats of the selected audio start, found from the loudness
 * After Effects' Convert Audio to Keyframes measures over the work area.
 */
import type { OpResult } from '../protocol.ts';

export type BeatTarget = 'layer' | 'comp';

export interface BeatsArgs {
  /** 0 to 100: higher finds quieter beats. */
  sensitivity: number;
  /** The shortest time between two beats, in frames. */
  minGap: number;
  /** Markers on the audio layers, or on the composition. */
  target: BeatTarget;
}

export interface BeatsResult extends OpResult {
  beats: number;
}

export interface BeatsApi {
  /** Replaces earlier beat markers in the work area. */
  'beats.find': { args: BeatsArgs; result: BeatsResult };
  /** Removes beat markers in the work area, from the selected layers or the composition. */
  'beats.clear': { args: { target: BeatTarget }; result: OpResult };
}
