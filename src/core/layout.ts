/**
 * Align, distribute and arrange as pure planning over boxes (ES3-safe: shared by the host and
 * the unit tests). Each planner returns, for every box, how far it must move in composition
 * space; the host turns those offsets into Position changes.
 */
import { center, sizeOf, unionOf, type Box, type Vec3 } from './xform.ts';

export type Edge = 'min' | 'center' | 'max';
export type DepthEdge = Edge | 'zero';

export interface AlignPlan {
  x: Edge | null;
  y: Edge | null;
  /** 3D only: front ('min', nearest the viewer), center, back ('max') or onto z = 0. */
  z: DepthEdge | null;
  /** Move all boxes as one block (their union is aligned). */
  group: boolean;
}

function edgeDelta(b: Box, target: Box, axis: number, edge: Edge): number {
  if (edge === 'min') return target.min[axis] - b.min[axis];
  if (edge === 'max') return target.max[axis] - b.max[axis];
  return (target.min[axis] + target.max[axis]) / 2 - (b.min[axis] + b.max[axis]) / 2;
}

function oneDelta(b: Box, target: Box, p: AlignPlan): Vec3 {
  const d: Vec3 = [0, 0, 0];
  if (p.x) d[0] = edgeDelta(b, target, 0, p.x);
  if (p.y) d[1] = edgeDelta(b, target, 1, p.y);
  if (p.z === 'zero') d[2] = -(b.min[2] + b.max[2]) / 2;
  else if (p.z) d[2] = edgeDelta(b, target, 2, p.z);
  return d;
}

/** Offsets that align boxes to a target box. `fixed` (a key object) never moves; -1 for none. */
export function planAlign(boxes: Box[], target: Box, p: AlignPlan, fixed: number): Vec3[] {
  const out: Vec3[] = [];
  if (p.group) {
    const d = oneDelta(unionOf(boxes), target, p);
    for (let i = 0; i < boxes.length; i++) out.push(i === fixed ? [0, 0, 0] : [d[0], d[1], d[2]]);
    return out;
  }
  for (let i = 0; i < boxes.length; i++) out.push(i === fixed ? [0, 0, 0] : oneDelta(boxes[i], target, p));
  return out;
}

/** Indices of boxes sorted along an axis by center (stable). */
export function orderAlong(boxes: Box[], axis: number): number[] {
  const idx: number[] = [];
  for (let i = 0; i < boxes.length; i++) idx.push(i);
  // Insertion sort keeps equal centers in their original order.
  for (let i = 1; i < idx.length; i++) {
    const v = idx[i];
    const cv = (boxes[v].min[axis] + boxes[v].max[axis]) / 2;
    let j = i - 1;
    while (j >= 0 && (boxes[idx[j]].min[axis] + boxes[idx[j]].max[axis]) / 2 > cv) {
      idx[j + 1] = idx[j];
      j--;
    }
    idx[j + 1] = v;
  }
  return idx;
}

export interface DistributePlan {
  axis: number;
  /** auto: the outermost two stay and the rest spread evenly; manual: a fixed spacing. */
  mode: 'auto' | 'manual';
  /** gaps: equal space between edges; centers: equal distance between centers. */
  measure: 'gaps' | 'centers';
  /** Manual spacing in pixels (edge to edge, or center to center). */
  spacing: number;
}

/** Offsets along the axis (one number per box). */
export function planDistribute(boxes: Box[], p: DistributePlan): number[] {
  const n = boxes.length;
  const ax = p.axis;
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(0);
  if (n < 2) return out;
  const order = orderAlong(boxes, ax);
  const first = boxes[order[0]];
  const last = boxes[order[n - 1]];
  if (p.measure === 'centers') {
    const c0 = (first.min[ax] + first.max[ax]) / 2;
    const step = p.mode === 'manual' ? p.spacing : ((last.min[ax] + last.max[ax]) / 2 - c0) / (n - 1);
    for (let k = 0; k < n; k++) {
      const b = boxes[order[k]];
      out[order[k]] = c0 + k * step - (b.min[ax] + b.max[ax]) / 2;
    }
    return out;
  }
  let gap = p.spacing;
  if (p.mode === 'auto') {
    let total = 0;
    for (let k = 0; k < n; k++) total += boxes[k].max[ax] - boxes[k].min[ax];
    gap = (last.max[ax] - first.min[ax] - total) / (n - 1);
  }
  let cursor = first.min[ax];
  for (let k = 0; k < n; k++) {
    const b = boxes[order[k]];
    out[order[k]] = cursor - b.min[ax];
    cursor += b.max[ax] - b.min[ax] + gap;
  }
  return out;
}

export interface ArrangePlan {
  /** rows: fill each row left to right, then the next row down; columns: top to bottom. */
  direction: 'rows' | 'columns';
  /** count: a fixed number per line; fit: as many as fit in `limit` pixels. */
  layout: 'count' | 'fit';
  count: number;
  /** Line length for 'fit' (the comp width for rows, its height for columns, or a custom size). */
  limit: number;
  /** Gap between items along a line, and between lines. */
  gap: number;
  lineGap: number;
  /** uniform: every cell is the size of the largest box (boxes centered in it); own: each box its size. */
  cells: 'uniform' | 'own';
  /** Top-left of the grid (composition space). */
  origin: Vec3;
}

export interface ArrangeResult {
  /** Offset per box. */
  deltas: Vec3[];
  /** Size of the whole grid. */
  size: Vec3;
  lines: number;
}

/** Lay boxes out in a grid, in the given order. */
export function planArrange(boxes: Box[], order: number[], p: ArrangePlan): ArrangeResult {
  const along = p.direction === 'rows' ? 0 : 1;
  const across = 1 - along;
  const n = order.length;
  let cellA = 0;
  let cellX = 0;
  for (let i = 0; i < n; i++) {
    const s = sizeOf(boxes[order[i]]);
    if (s[along] > cellA) cellA = s[along];
    if (s[across] > cellX) cellX = s[across];
  }
  const lenOf = (i: number) => (p.cells === 'uniform' ? cellA : sizeOf(boxes[order[i]])[along]);
  // Break the sequence into lines.
  const lines: number[][] = [];
  let line: number[] = [];
  let used = 0;
  const perLine = Math.max(1, Math.floor(p.count) || 1);
  for (let k = 0; k < n; k++) {
    const len = lenOf(k);
    const full = p.layout === 'count' ? line.length >= perLine : line.length > 0 && used + p.gap + len > p.limit + 1e-6;
    if (full) {
      lines.push(line);
      line = [];
      used = 0;
    }
    used += (line.length ? p.gap : 0) + len;
    line.push(k);
  }
  if (line.length) lines.push(line);

  const deltas: Vec3[] = [];
  for (let i = 0; i < boxes.length; i++) deltas.push([0, 0, 0]);
  let cross = p.origin[across];
  let widest = 0;
  for (let l = 0; l < lines.length; l++) {
    let depth = 0;
    for (let j = 0; j < lines[l].length; j++) {
      const s = sizeOf(boxes[order[lines[l][j]]]);
      depth = Math.max(depth, p.cells === 'uniform' ? cellX : s[across]);
    }
    let pos = p.origin[along];
    for (let j = 0; j < lines[l].length; j++) {
      const k = lines[l][j];
      const b = boxes[order[k]];
      const c = center(b);
      const len = lenOf(k);
      const target: Vec3 = [0, 0, 0];
      target[along] = pos + len / 2;
      target[across] = cross + depth / 2;
      const d: Vec3 = [0, 0, 0];
      d[along] = target[along] - c[along];
      d[across] = target[across] - c[across];
      deltas[order[k]] = d;
      pos += len + p.gap;
    }
    widest = Math.max(widest, pos - p.gap - p.origin[along]);
    cross += depth + p.lineGap;
  }
  const size: Vec3 = [0, 0, 0];
  size[along] = widest;
  size[across] = lines.length ? cross - p.lineGap - p.origin[across] : 0;
  return { deltas: deltas, size: size, lines: lines.length };
}
