/**
 * Stagger planning: the order items go in and where each one should start. An item is a layer
 * or a block of keyframes. Pure and ES3-safe (plain loops, no ES5 array methods): After Effects
 * runs it in the host, and the panel runs the same code for its live preview.
 */

export type StaggerOrder = 'top' | 'bottom' | 'selection';
export type StaggerMode = 'in' | 'out';
export type StaggerDirection = 'forward' | 'backward';

export interface StaggerItem {
  /** Seconds, composition time. */
  start: number;
  end: number;
  /** Position in timeline order (layer index, property order, key time), 0-based. */
  natural: number;
  /** Position in the order the user selected things, 0-based. */
  picked: number;
}

/** A timing curve through (0,0) and (1,1), like CSS cubic-bezier(). */
export interface Bezier {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const LINEAR: Bezier = { x1: 0, y1: 0, x2: 1, y2: 1 };

/** Seeded pseudo-random numbers in [0, 1). An LCG whose arithmetic stays exact in doubles. */
export function random(seed: number): () => number {
  let s = Math.floor(Math.abs(seed)) % 4294967296;
  return function () {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Item indices in sequence order: timeline order (top), its reverse (bottom) or the order the
 * user picked them. Ties keep their input order.
 */
export function sequence(items: StaggerItem[], order: StaggerOrder): number[] {
  const idx: number[] = [];
  for (let i = 0; i < items.length; i++) idx.push(i);
  const key = (i: number) => (order === 'selection' ? items[i].picked : items[i].natural);
  // Insertion sort: stable, and selections are small.
  for (let i = 1; i < idx.length; i++) {
    const v = idx[i];
    let j = i - 1;
    while (j >= 0 && key(idx[j]) > key(v)) {
      idx[j + 1] = idx[j];
      j--;
    }
    idx[j + 1] = v;
  }
  if (order === 'bottom') idx.reverse();
  return idx;
}

/** Fisher-Yates shuffle with a seed, so the same seed gives the same order again. */
export function shuffle(seq: number[], seed: number): number[] {
  const out = seq.slice(0);
  const rnd = random(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
}

function bez(p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
}

/** The curve's y at x (x clamped to 0..1). Control x values must lie in 0..1. */
export function bezierY(c: Bezier, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 40; i++) {
    const d = bez(c.x1, c.x2, t) - x;
    if (d < 1e-7 && d > -1e-7) break;
    if (d > 0) hi = t;
    else lo = t;
    t = (lo + hi) / 2;
  }
  return bez(c.y1, c.y2, t);
}

export interface PlanOptions {
  /** Sequence position -> group number is floor(position / groupSize). */
  groupSize: number;
  /** Where the first group starts. */
  base: number;
  /** Starts are rounded to this grid (the frame duration); 0 = no rounding. */
  frame: number;
}

export interface IntervalOptions extends PlanOptions {
  mode: StaggerMode;
  direction: StaggerDirection;
  /** Mode 'in': seconds between group starts. Mode 'out': seconds each group overlaps the last. */
  interval: number;
}

export interface GraphOptions extends PlanOptions {
  /** Seconds from the first group's start to the last group's start. */
  span: number;
  curve: Bezier;
}

function snap(t: number, frame: number): number {
  return frame > 0 ? Math.round(t / frame) * frame : t;
}

function groupCount(n: number, size: number): number {
  return Math.ceil(n / Math.max(1, size));
}

/** Group number of each sequence position. */
export function groupsOf(n: number, groupSize: number): number[] {
  const out: number[] = [];
  const size = Math.max(1, Math.floor(groupSize));
  for (let p = 0; p < n; p++) out.push(Math.floor(p / size));
  return out;
}

/**
 * New start time of every item (indexed like `items`) for an interval stagger.
 * - Mode 'in': group g starts `g * interval` after the base (before it when backward).
 * - Mode 'out': groups chain: each starts where the previous group ends, minus the overlap
 *   (backward: each ends where the previous one starts, plus the overlap).
 */
export function planInterval(items: StaggerItem[], seq: number[], o: IntervalOptions): number[] {
  const starts: number[] = [];
  for (let i = 0; i < items.length; i++) starts.push(items[i].start);
  const groups = groupsOf(seq.length, o.groupSize);
  const sign = o.direction === 'backward' ? -1 : 1;
  if (o.mode === 'in') {
    for (let p = 0; p < seq.length; p++) starts[seq[p]] = snap(o.base + sign * groups[p] * o.interval, o.frame);
    return starts;
  }
  // Chain: walk group by group.
  let cursor = o.base;
  let p = 0;
  while (p < seq.length) {
    const g = groups[p];
    let edge = sign > 0 ? -Infinity : Infinity;
    while (p < seq.length && groups[p] === g) {
      const it = items[seq[p]];
      const len = Math.max(0, it.end - it.start);
      let s: number;
      if (sign > 0 || g === 0) s = snap(cursor, o.frame);
      else s = snap(cursor - len, o.frame);
      starts[seq[p]] = s;
      if (sign > 0) edge = Math.max(edge, s + len);
      else edge = Math.min(edge, s);
      p++;
    }
    cursor = sign > 0 ? edge - o.interval : edge + o.interval;
  }
  return starts;
}

/** New start of every item for a graph stagger: group g of G starts at base + span * curve(g / (G - 1)). */
export function planGraph(items: StaggerItem[], seq: number[], o: GraphOptions): number[] {
  const starts: number[] = [];
  for (let i = 0; i < items.length; i++) starts.push(items[i].start);
  const groups = groupsOf(seq.length, o.groupSize);
  const count = groupCount(seq.length, o.groupSize);
  for (let p = 0; p < seq.length; p++) {
    const f = count > 1 ? groups[p] / (count - 1) : 0;
    starts[seq[p]] = snap(o.base + o.span * bezierY(o.curve, f), o.frame);
  }
  return starts;
}
