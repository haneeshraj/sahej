/**
 * Layer transforms and bounding boxes (ES3-safe: shared by the host and the unit tests).
 *
 * Matrices are 4 x 4, row-major arrays of 16 numbers acting on column vectors [x, y, z, 1].
 * After Effects' space: x to the right, y down, z away from the viewer. A layer maps its own
 * (layer) space into its parent's space with
 *
 *   M = T(position) · Orientation · Rx · Ry · Rz · S(scale) · T(-anchor)
 *
 * where Orientation = Rx(o.x) · Ry(o.y) · Rz(o.z) (3D layers; 2D layers only rotate about z).
 * The AE integration test "lay.toworld" checks this against After Effects' own toWorld().
 */

export type Vec3 = number[];
export type Mat = number[];

export interface Xform {
  anchor: Vec3;
  position: Vec3;
  /** Percent, as in the timeline. */
  scale: Vec3;
  /** Degrees about x, y, z (2D layers: [0, 0, rotation]). */
  rotation: Vec3;
  /** Degrees (3D layers only; [0, 0, 0] otherwise). */
  orientation: Vec3;
}

export interface Box {
  min: Vec3;
  max: Vec3;
}

const RAD = Math.PI / 180;

export function identity(): Mat {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function mul(a: Mat, b: Mat): Mat {
  const o: Mat = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[r * 4 + k] * b[k * 4 + c];
      o.push(s);
    }
  }
  return o;
}

export function translation(v: Vec3): Mat {
  return [1, 0, 0, v[0], 0, 1, 0, v[1], 0, 0, 1, v[2] || 0, 0, 0, 0, 1];
}

export function scaling(v: Vec3): Mat {
  return [v[0], 0, 0, 0, 0, v[1], 0, 0, 0, 0, v[2], 0, 0, 0, 0, 1];
}

export function rotX(deg: number): Mat {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
}

export function rotY(deg: number): Mat {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
}

export function rotZ(deg: number): Mat {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

/** A point through the full transform. */
export function apply(m: Mat, p: Vec3): Vec3 {
  const x = p[0];
  const y = p[1];
  const z = p[2] || 0;
  return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
}

/** A direction (or an offset) through the linear part only. */
export function applyLinear(m: Mat, v: Vec3): Vec3 {
  const x = v[0];
  const y = v[1];
  const z = v[2] || 0;
  return [m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z];
}

/** Inverse of an affine matrix, or null when it is singular (a scale of 0). */
export function invert(m: Mat): Mat | null {
  const a = m[0], b = m[1], c = m[2];
  const d = m[4], e = m[5], f = m[6];
  const g = m[8], h = m[9], i = m[10];
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  const k = 1 / det;
  const r = [
    A * k, -(b * i - c * h) * k, (b * f - c * e) * k,
    B * k, (a * i - c * g) * k, -(a * f - c * d) * k,
    C * k, -(a * h - b * g) * k, (a * e - b * d) * k,
  ];
  const tx = m[3], ty = m[7], tz = m[11];
  return [
    r[0], r[1], r[2], -(r[0] * tx + r[1] * ty + r[2] * tz),
    r[3], r[4], r[5], -(r[3] * tx + r[4] * ty + r[5] * tz),
    r[6], r[7], r[8], -(r[6] * tx + r[7] * ty + r[8] * tz),
    0, 0, 0, 1,
  ];
}

/** Rotation part of a layer transform (orientation, then x, y, z rotation). */
export function rotationMatrix(x: Xform): Mat {
  let m = rotX(x.orientation[0]);
  m = mul(m, rotY(x.orientation[1]));
  m = mul(m, rotZ(x.orientation[2]));
  m = mul(m, rotX(x.rotation[0]));
  m = mul(m, rotY(x.rotation[1]));
  return mul(m, rotZ(x.rotation[2]));
}

/** Layer space to parent space. */
export function layerMatrix(x: Xform): Mat {
  let m = mul(translation(x.position), rotationMatrix(x));
  m = mul(m, scaling([x.scale[0] / 100, x.scale[1] / 100, (x.scale[2] === undefined ? 100 : x.scale[2]) / 100]));
  return mul(m, translation([-x.anchor[0], -x.anchor[1], -(x.anchor[2] || 0)]));
}

// ---- boxes --------------------------------------------------------------------------------------

export function emptyBox(): Box {
  return { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
}

export function isEmpty(b: Box): boolean {
  return !(b.min[0] <= b.max[0]);
}

export function addPoint(b: Box, p: Vec3): void {
  for (let i = 0; i < 3; i++) {
    const v = p[i] || 0;
    if (v < b.min[i]) b.min[i] = v;
    if (v > b.max[i]) b.max[i] = v;
  }
}

export function boxOf(points: Vec3[]): Box {
  const b = emptyBox();
  for (let i = 0; i < points.length; i++) addPoint(b, points[i]);
  return b;
}

export function unionOf(boxes: Box[]): Box {
  const b = emptyBox();
  for (let i = 0; i < boxes.length; i++) {
    if (isEmpty(boxes[i])) continue;
    addPoint(b, boxes[i].min);
    addPoint(b, boxes[i].max);
  }
  return b;
}

export function intersect(a: Box, b: Box): Box {
  const o: Box = { min: [0, 0, 0], max: [0, 0, 0] };
  for (let i = 0; i < 3; i++) {
    o.min[i] = Math.max(a.min[i], b.min[i]);
    o.max[i] = Math.min(a.max[i], b.max[i]);
  }
  return o;
}

export function center(b: Box): Vec3 {
  return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
}

export function sizeOf(b: Box): Vec3 {
  return [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
}

/** A point at fractions (0..1) of a box: [0.5, 0.5] is its centre, [0, 0] its top-left. */
export function pointIn(b: Box, fx: number, fy: number): Vec3 {
  return [b.min[0] + (b.max[0] - b.min[0]) * fx, b.min[1] + (b.max[1] - b.min[1]) * fy, (b.min[2] + b.max[2]) / 2];
}

/** The 4 corners of a flat layer-space rectangle. */
export function rectCorners(r: Box): Vec3[] {
  const z = r.min[2] || 0;
  return [
    [r.min[0], r.min[1], z],
    [r.max[0], r.min[1], z],
    [r.max[0], r.max[1], z],
    [r.min[0], r.max[1], z],
  ];
}

/** Axis-aligned bounds of a layer-space rectangle after a transform. */
export function transformRect(m: Mat, r: Box): Box {
  const c = rectCorners(r);
  const b = emptyBox();
  for (let i = 0; i < c.length; i++) addPoint(b, apply(m, c[i]));
  return b;
}

/** [min, max] of a cubic bezier along one axis (p0 and p3 are the ends). */
export function cubicExtent(p0: number, p1: number, p2: number, p3: number): number[] {
  let lo = Math.min(p0, p3);
  let hi = Math.max(p0, p3);
  const a = 3 * (-p0 + 3 * p1 - 3 * p2 + p3);
  const b = 6 * (p0 - 2 * p1 + p2);
  const c = 3 * (p1 - p0);
  const roots: number[] = [];
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) roots.push(-c / b);
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      roots.push((-b + sq) / (2 * a));
      roots.push((-b - sq) / (2 * a));
    }
  }
  for (let i = 0; i < roots.length; i++) {
    const t = roots[i];
    if (!(t > 0 && t < 1)) continue;
    const u = 1 - t;
    const v = u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return [lo, hi];
}

/**
 * Bounds of a closed or open bezier path given as After Effects shape data: vertices with
 * tangents relative to their vertex.
 */
export function pathBounds(vertices: number[][], inTangents: number[][], outTangents: number[][], closed: boolean): Box {
  const b = emptyBox();
  const n = vertices.length;
  if (!n) return b;
  for (let i = 0; i < n; i++) addPoint(b, [vertices[i][0], vertices[i][1], 0]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    const p0 = vertices[i];
    const p3 = vertices[j];
    const o = outTangents[i] || [0, 0];
    const t = inTangents[j] || [0, 0];
    for (let ax = 0; ax < 2; ax++) {
      const e = cubicExtent(p0[ax], p0[ax] + o[ax], p3[ax] + t[ax], p3[ax]);
      if (e[0] < b.min[ax]) b.min[ax] = e[0];
      if (e[1] > b.max[ax]) b.max[ax] = e[1];
    }
  }
  b.min[2] = 0;
  b.max[2] = 0;
  return b;
}

/** Round to 4 decimals so writes do not leave float noise in values and keyframes. */
export function tidy(v: number): number {
  return Math.round(v * 10000) / 10000;
}
