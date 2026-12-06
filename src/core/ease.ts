/**
 * Easing math shared by the host and the panel. ES3-safe.
 *
 * After Effects stores each side of a keyframe as a speed (units per second) and an influence
 * (percent of the segment's duration). A segment from key A to key B is a cubic bezier in
 * (time, value): its handles sit at (influenceOut * T, speedOut * influenceOut * T) after A and
 * (influenceIn * T, speedIn * influenceIn * T) before B. Normalising time by T and value by the
 * change D gives a CSS-style cubic-bezier(x1, y1, x2, y2), so one curve can be applied to
 * segments of any length and size.
 */
import type { Bezier } from './stagger.ts';

export const MIN_INFLUENCE = 0.1;
export const MAX_INFLUENCE = 100;

export interface SideEase {
  speed: number;
  influence: number;
}

export function clampInfluence(v: number): number {
  if (!(v >= MIN_INFLUENCE)) return MIN_INFLUENCE;
  return v > MAX_INFLUENCE ? MAX_INFLUENCE : v;
}

/**
 * The out side (of A) and in side (of B) that draw `c` on a segment of duration T (seconds)
 * and value change D. With D = 0 the curve has no height: speeds are 0 and only the influence
 * (the curve's timing) carries over.
 */
export function cubicToEase(c: Bezier, D: number, T: number): { out: SideEase; in: SideEase } {
  const x1 = Math.max(c.x1, MIN_INFLUENCE / 100);
  const x2 = Math.min(c.x2, 1 - MIN_INFLUENCE / 100);
  const slope = T > 0 ? D / T : 0;
  return {
    out: { speed: (c.y1 / x1) * slope, influence: clampInfluence(x1 * 100) },
    in: { speed: ((1 - c.y2) / (1 - x2)) * slope, influence: clampInfluence((1 - x2) * 100) },
  };
}

/** The normalised curve of a segment, or null when it has no height (D = 0) or no duration. */
export function easeToCubic(out: SideEase, inn: SideEase, D: number, T: number): Bezier | null {
  if (!(T > 0) || D === 0 || !isFinite(D)) return null;
  const x1 = out.influence / 100;
  const x2 = 1 - inn.influence / 100;
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { x1: r(x1), y1: r((out.speed * x1 * T) / D), x2: r(x2), y2: r(1 - (inn.speed * (inn.influence / 100) * T) / D) };
}

type Vec = number[];

function sub(a: Vec, b: Vec): Vec {
  const o: Vec = [];
  for (let i = 0; i < a.length; i++) o.push(a[i] - b[i]);
  return o;
}

function len(a: Vec): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * a[i];
  return Math.sqrt(s);
}

/**
 * Length of a spatial segment: the bezier from p0 with out-tangent t0 to p3 with in-tangent t3
 * (tangents relative to their keys, as After Effects reports them).
 */
export function spatialLength(p0: Vec, t0: Vec, t3: Vec, p3: Vec, steps?: number): number {
  const n = steps || 48;
  const p1: Vec = [];
  const p2: Vec = [];
  for (let i = 0; i < p0.length; i++) {
    p1.push(p0[i] + (t0[i] || 0));
    p2.push(p3[i] + (t3[i] || 0));
  }
  let prev = p0;
  let total = 0;
  for (let s = 1; s <= n; s++) {
    const t = s / n;
    const u = 1 - t;
    const pt: Vec = [];
    for (let i = 0; i < p0.length; i++) pt.push(u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i]);
    total += len(sub(pt, prev));
    prev = pt;
  }
  return total;
}

export interface LibraryCurve {
  id: string;
  name: string;
  group: string;
  curve: Bezier;
}

const c = (x1: number, y1: number, x2: number, y2: number): Bezier => ({ x1: x1, y1: y1, x2: x2, y2: y2 });

/**
 * Sahaj's built-in library: After Effects' own Easy Ease, a few interface curves, and the
 * classic families expressed as cubic beziers (bounce and elastic need extra keyframes, so
 * they are not here).
 */
export const BUILTIN_CURVES: LibraryCurve[] = [
  { id: 'easy', name: 'Easy Ease', group: 'Essentials', curve: c(0.333, 0, 0.667, 1) },
  { id: 'easy-in', name: 'Easy Ease In', group: 'Essentials', curve: c(0.167, 0.167, 0.667, 1) },
  { id: 'easy-out', name: 'Easy Ease Out', group: 'Essentials', curve: c(0.333, 0, 0.833, 0.833) },
  { id: 'smooth', name: 'Smooth', group: 'Essentials', curve: c(0.25, 0.1, 0.25, 1) },
  { id: 'standard', name: 'Standard', group: 'Essentials', curve: c(0.4, 0, 0.2, 1) },
  { id: 'decelerate', name: 'Decelerate', group: 'Essentials', curve: c(0, 0, 0.2, 1) },
  { id: 'accelerate', name: 'Accelerate', group: 'Essentials', curve: c(0.4, 0, 1, 1) },
  { id: 'snap', name: 'Snap', group: 'Essentials', curve: c(0.9, 0, 0.1, 1) },

  { id: 'sine-in', name: 'Sine In', group: 'Sine', curve: c(0.12, 0, 0.39, 0) },
  { id: 'sine-out', name: 'Sine Out', group: 'Sine', curve: c(0.61, 1, 0.88, 1) },
  { id: 'sine-inout', name: 'Sine In-Out', group: 'Sine', curve: c(0.37, 0, 0.63, 1) },
  { id: 'quad-in', name: 'Quad In', group: 'Quad', curve: c(0.11, 0, 0.5, 0) },
  { id: 'quad-out', name: 'Quad Out', group: 'Quad', curve: c(0.5, 1, 0.89, 1) },
  { id: 'quad-inout', name: 'Quad In-Out', group: 'Quad', curve: c(0.45, 0, 0.55, 1) },
  { id: 'cubic-in', name: 'Cubic In', group: 'Cubic', curve: c(0.32, 0, 0.67, 0) },
  { id: 'cubic-out', name: 'Cubic Out', group: 'Cubic', curve: c(0.33, 1, 0.68, 1) },
  { id: 'cubic-inout', name: 'Cubic In-Out', group: 'Cubic', curve: c(0.65, 0, 0.35, 1) },
  { id: 'quart-in', name: 'Quart In', group: 'Quart', curve: c(0.5, 0, 0.75, 0) },
  { id: 'quart-out', name: 'Quart Out', group: 'Quart', curve: c(0.25, 1, 0.5, 1) },
  { id: 'quart-inout', name: 'Quart In-Out', group: 'Quart', curve: c(0.76, 0, 0.24, 1) },
  { id: 'quint-in', name: 'Quint In', group: 'Quint', curve: c(0.64, 0, 0.78, 0) },
  { id: 'quint-out', name: 'Quint Out', group: 'Quint', curve: c(0.22, 1, 0.36, 1) },
  { id: 'quint-inout', name: 'Quint In-Out', group: 'Quint', curve: c(0.83, 0, 0.17, 1) },
  { id: 'expo-in', name: 'Expo In', group: 'Expo', curve: c(0.7, 0, 0.84, 0) },
  { id: 'expo-out', name: 'Expo Out', group: 'Expo', curve: c(0.16, 1, 0.3, 1) },
  { id: 'expo-inout', name: 'Expo In-Out', group: 'Expo', curve: c(0.87, 0, 0.13, 1) },
  { id: 'circ-in', name: 'Circ In', group: 'Circ', curve: c(0.55, 0, 1, 0.45) },
  { id: 'circ-out', name: 'Circ Out', group: 'Circ', curve: c(0, 0.55, 0.45, 1) },
  { id: 'circ-inout', name: 'Circ In-Out', group: 'Circ', curve: c(0.85, 0, 0.15, 1) },
  { id: 'back-in', name: 'Back In', group: 'Back', curve: c(0.36, 0, 0.66, -0.56) },
  { id: 'back-out', name: 'Back Out', group: 'Back', curve: c(0.34, 1.56, 0.64, 1) },
  { id: 'back-inout', name: 'Back In-Out', group: 'Back', curve: c(0.68, -0.6, 0.32, 1.6) },
];

/** Normalised speed (dy/dx) of a curve at progress x, for speed graphs. */
export function speedAt(cv: Bezier, x: number): number {
  // Find t for x by bisection, then dy/dt / dx/dt.
  let lo = 0;
  let hi = 1;
  let t = x;
  const bx = (tt: number) => {
    const u = 1 - tt;
    return 3 * u * u * tt * cv.x1 + 3 * u * tt * tt * cv.x2 + tt * tt * tt;
  };
  for (let i = 0; i < 40; i++) {
    const d = bx(t) - x;
    if (d < 1e-7 && d > -1e-7) break;
    if (d > 0) hi = t;
    else lo = t;
    t = (lo + hi) / 2;
  }
  const u = 1 - t;
  const dx = 3 * u * u * cv.x1 + 6 * u * t * (cv.x2 - cv.x1) + 3 * t * t * (1 - cv.x2);
  const dy = 3 * u * u * cv.y1 + 6 * u * t * (cv.y2 - cv.y1) + 3 * t * t * (1 - cv.y2);
  return dx > 1e-9 ? dy / dx : dy / 1e-9;
}
