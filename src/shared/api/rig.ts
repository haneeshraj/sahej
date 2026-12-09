/**
 * Rig: Connect Layers (a live line through layers), Follow Path (layers that travel along a mask
 * or shape path) and Parent to Null (one null that the selected layers follow).
 */
import type { OpResult } from '../protocol.ts';

export type ConnectMode = 'chain' | 'hub';

export interface ConnectArgs {
  /** chain: through the layers in the order they were picked. hub: from the first to each other. */
  mode: ConnectMode;
  curved: boolean;
  /** Chain only: back from the last layer to the first. */
  closed: boolean;
  /** Stroke width, pixels. */
  width: number;
  /** Stroke color, RGB 0 to 1. */
  color: number[];
  /** Add Trim Paths, to draw the line on. */
  trim: boolean;
}

export interface FollowPathArgs {
  /** Turn each layer with the path. */
  orient: boolean;
}

export type NullPlace = 'center' | 'first';

export interface NullArgs {
  /** At the middle of the selection, or at the first selected layer's anchor point. */
  at: NullPlace;
}

export interface RigResult extends OpResult {
  layers: number;
}

export interface RigApi {
  'connect.create': { args: ConnectArgs; result: RigResult };
  /**
   * The path: a selected Mask Path or shape Path property, else the last layer picked that has a
   * mask or a shape path. Every other selected layer follows it.
   */
  'followPath.create': { args: FollowPathArgs; result: RigResult };
  /** Bakes the selected followers' motion into keyframes and removes the rig. */
  'followPath.release': { args: Record<string, never>; result: RigResult };
  'nullFromSelection.create': { args: NullArgs; result: RigResult };
}
