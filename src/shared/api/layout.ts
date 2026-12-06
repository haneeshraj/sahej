/**
 * Layout & Transform: align, distribute, arrange, anchor points, flip and composition grids.
 * Positions are measured on each layer's visible bounds in composition space at the current time.
 */
import type { OpResult } from '../protocol.ts';
import type { DepthEdge, Edge } from '../../core/layout.ts';
import type { GridSpec } from '../../core/grids.ts';

/** How layer bounds are measured (shared by every layout tool). */
export interface BoundsOptions {
  /** Include stroke widths and other extents (sourceRectAtTime's includeExtents). */
  extents: boolean;
  /** Limit the bounds to the layer's masks. */
  masks: boolean;
  /** Measure text layers without their text animators. */
  ignoreTextAnimators: boolean;
}

/**
 * How a move is written when Position is animated: 'cti' adds or changes a keyframe at the
 * current time (After Effects' own behaviour); 'all' shifts every keyframe by the same amount.
 */
export type KeyMode = 'cti' | 'all';

export type AlignTo = 'comp' | 'selection' | 'first' | 'last';

export interface AlignArgs extends BoundsOptions {
  to: AlignTo;
  x: Edge | null;
  y: Edge | null;
  z: DepthEdge | null;
  /** Comp mode: move the selection as one block. */
  group: boolean;
  keys: KeyMode;
}

export interface DistributeArgs extends BoundsOptions {
  axis: 'x' | 'y';
  mode: 'auto' | 'manual';
  measure: 'gaps' | 'centers';
  spacing: number;
  keys: KeyMode;
}

export interface ArrangeArgs extends BoundsOptions {
  direction: 'rows' | 'columns';
  /** count: fixed items per line; fit: as many as the comp allows; size: as many as `size` allows. */
  layout: 'count' | 'fit' | 'size';
  count: number;
  size: number;
  gap: number;
  lineGap: number;
  cells: 'uniform' | 'own';
  order: 'selection' | 'top';
  place: 'keep' | 'center';
  keys: KeyMode;
  /** Live re-run: undo this tool's previous arrangement of the same layers first. */
  live: boolean;
}

export type AnchorTo = 'each' | 'selection' | 'average' | 'first' | 'last';

export interface AnchorArgs extends BoundsOptions {
  to: AnchorTo;
  /** Fractions of the bounds, [0.5, 0.5] = center (each and selection modes). */
  point: number[];
  /** On: the point sits on the layer's own box, turning with it. Off: on its upright bounds. */
  rotationLock: boolean;
}

export interface FlipArgs extends BoundsOptions {
  axis: 'h' | 'v' | 'both';
  /** Mirror the selection as one block around its center (2 or more layers). */
  group: boolean;
}

export interface GridsArgs {
  grids: GridSpec[];
  /** 0..1 */
  color: number[];
  opacity: number;
  width: number;
  /** Only update grids already in the comp (live editing); never add a new grid layer. */
  updateOnly: boolean;
}

export interface LayoutResult extends OpResult {
  /** Layers skipped (locked, cameras, lights...). */
  skipped: number;
}

export interface LayoutApi {
  'layout.align': { args: AlignArgs; result: LayoutResult };
  'layout.distribute': { args: DistributeArgs; result: LayoutResult };
  'layout.arrange': { args: ArrangeArgs; result: LayoutResult };
  'layout.anchor': { args: AnchorArgs; result: LayoutResult };
  'layout.flip': { args: FlipArgs; result: LayoutResult };
  /** Layer-space points to world space (tests and diagnostics): [layer index, x, y, z]. */
  'layout.toWorld': { args: { points: number[][] }; result: { points: number[][] } };
  'grids.apply': { args: GridsArgs; result: OpResult };
  'grids.remove': { args: Record<string, never>; result: OpResult };
}
