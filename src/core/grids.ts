/**
 * Composition guide grids as paths (ES3-safe: drawn by the host as a guide shape layer and by the
 * panel as a preview). Coordinates are composition pixels; tangents are relative to their
 * vertex, as in After Effects shapes.
 */

export type GridKind = 'thirds' | 'golden' | 'spiral' | 'diagonals' | 'triangles' | 'v' | 'center' | 'columns' | 'rows' | 'safe';

export interface GridSpec {
  kind: GridKind;
  flipH: boolean;
  flipV: boolean;
  /** Columns or rows (columns / rows grids). */
  count: number;
}

export interface GridPath {
  vertices: number[][];
  inTangents: number[][];
  outTangents: number[][];
  closed: boolean;
}

export interface GridInfo {
  kind: GridKind;
  name: string;
  /** Whether Flip changes it, and whether it takes a count. */
  flips: boolean;
  counted: boolean;
}

export const GRID_KINDS: GridInfo[] = [
  { kind: 'thirds', name: 'Rule of thirds', flips: false, counted: false },
  { kind: 'golden', name: 'Golden ratio', flips: false, counted: false },
  { kind: 'spiral', name: 'Golden spiral', flips: true, counted: false },
  { kind: 'diagonals', name: 'Diagonals', flips: false, counted: false },
  { kind: 'triangles', name: 'Golden triangles', flips: true, counted: false },
  { kind: 'v', name: 'V arrangement', flips: true, counted: false },
  { kind: 'center', name: 'Center cross', flips: false, counted: false },
  { kind: 'columns', name: 'Columns', flips: false, counted: true },
  { kind: 'rows', name: 'Rows', flips: false, counted: true },
  { kind: 'safe', name: 'Safe margins', flips: false, counted: false },
];

export function gridInfo(kind: GridKind): GridInfo {
  for (let i = 0; i < GRID_KINDS.length; i++) if (GRID_KINDS[i].kind === kind) return GRID_KINDS[i];
  return GRID_KINDS[0];
}

const PHI = (1 + Math.sqrt(5)) / 2;
/** Handle length of a quarter circle drawn as one cubic bezier. */
const KAPPA = 0.5522847498;

function line(x0: number, y0: number, x1: number, y1: number): GridPath {
  return { vertices: [[x0, y0], [x1, y1]], inTangents: [[0, 0], [0, 0]], outTangents: [[0, 0], [0, 0]], closed: false };
}

function rect(x0: number, y0: number, x1: number, y1: number): GridPath {
  return {
    vertices: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
    inTangents: [[0, 0], [0, 0], [0, 0], [0, 0]],
    outTangents: [[0, 0], [0, 0], [0, 0], [0, 0]],
    closed: true,
  };
}

/** Foot of the perpendicular from p onto the line a-b. */
function foot(p: number[], a: number[], b: number[]): number[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  return [a[0] + t * dx, a[1] + t * dy];
}

/**
 * Golden spiral in a unit golden rectangle (PHI x 1), squares cut left, top, right, bottom in
 * turn, then stretched to the frame.
 */
function spiral(W: number, H: number, steps: number): GridPath {
  let x = 0;
  let y = 0;
  let w = PHI;
  let h = 1;
  const v: number[][] = [];
  const ins: number[][] = [];
  const outs: number[][] = [];
  let prevEnd: number[] | null = null;
  for (let i = 0; i < steps; i++) {
    const d = i % 4;
    const s = Math.min(w, h);
    let a: number[];
    let b: number[];
    let c: number[];
    if (d === 0) {
      c = [x + s, y + s];
      a = [x, y + s];
      b = [x + s, y];
      x += s;
      w -= s;
    } else if (d === 1) {
      c = [x, y + s];
      a = [x, y];
      b = [x + s, y + s];
      y += s;
      h -= s;
    } else if (d === 2) {
      c = [x + w - s, y];
      a = [x + w, y];
      b = [x + w - s, y + s];
      w -= s;
    } else {
      c = [x + s, y + h - s];
      a = [x + s, y + h];
      b = [x, y + h - s];
      h -= s;
    }
    const cp1 = [a[0] + KAPPA * (b[0] - c[0]), a[1] + KAPPA * (b[1] - c[1])];
    const cp2 = [b[0] + KAPPA * (a[0] - c[0]), b[1] + KAPPA * (a[1] - c[1])];
    if (!prevEnd) {
      v.push(a);
      ins.push([0, 0]);
      outs.push([0, 0]);
    }
    outs[outs.length - 1] = [cp1[0] - a[0], cp1[1] - a[1]];
    v.push(b);
    ins.push([cp2[0] - b[0], cp2[1] - b[1]]);
    outs.push([0, 0]);
    prevEnd = b;
  }
  const sx = W / PHI;
  const sy = H;
  const sc = (p: number[]) => [p[0] * sx, p[1] * sy];
  const out: GridPath = { vertices: [], inTangents: [], outTangents: [], closed: false };
  for (let i = 0; i < v.length; i++) {
    out.vertices.push(sc(v[i]));
    out.inTangents.push(sc(ins[i]));
    out.outTangents.push(sc(outs[i]));
  }
  return out;
}

function mirror(paths: GridPath[], W: number, H: number, fh: boolean, fv: boolean): GridPath[] {
  if (!fh && !fv) return paths;
  const mp = (p: number[]) => [fh ? W - p[0] : p[0], fv ? H - p[1] : p[1]];
  const mv = (p: number[]) => [fh ? -p[0] : p[0], fv ? -p[1] : p[1]];
  const out: GridPath[] = [];
  for (let i = 0; i < paths.length; i++) {
    const g = paths[i];
    const o: GridPath = { vertices: [], inTangents: [], outTangents: [], closed: g.closed };
    for (let j = 0; j < g.vertices.length; j++) {
      o.vertices.push(mp(g.vertices[j]));
      o.inTangents.push(mv(g.inTangents[j]));
      o.outTangents.push(mv(g.outTangents[j]));
    }
    out.push(o);
  }
  return out;
}

/** The paths of one grid over a W x H frame. */
export function gridPaths(g: GridSpec, W: number, H: number): GridPath[] {
  const p: GridPath[] = [];
  const k = g.kind;
  if (k === 'thirds' || k === 'golden') {
    const f = k === 'thirds' ? 1 / 3 : 1 - 1 / PHI;
    p.push(line(W * f, 0, W * f, H), line(W * (1 - f), 0, W * (1 - f), H));
    p.push(line(0, H * f, W, H * f), line(0, H * (1 - f), W, H * (1 - f)));
  } else if (k === 'spiral') {
    p.push(spiral(W, H, 12));
  } else if (k === 'diagonals') {
    p.push(line(0, 0, W, H), line(W, 0, 0, H));
  } else if (k === 'triangles') {
    const a = [0, H];
    const b = [W, 0];
    const f1 = foot([0, 0], a, b);
    const f2 = foot([W, H], a, b);
    p.push(line(a[0], a[1], b[0], b[1]), line(0, 0, f1[0], f1[1]), line(W, H, f2[0], f2[1]));
  } else if (k === 'v') {
    p.push(line(0, 0, W / 2, H), line(W, 0, W / 2, H));
  } else if (k === 'center') {
    p.push(line(W / 2, 0, W / 2, H), line(0, H / 2, W, H / 2));
  } else if (k === 'columns' || k === 'rows') {
    const n = Math.max(2, Math.min(48, Math.round(g.count) || 2));
    for (let i = 1; i < n; i++) {
      if (k === 'columns') p.push(line((W * i) / n, 0, (W * i) / n, H));
      else p.push(line(0, (H * i) / n, W, (H * i) / n));
    }
  } else if (k === 'safe') {
    p.push(rect(W * 0.05, H * 0.05, W * 0.95, H * 0.95), rect(W * 0.1, H * 0.1, W * 0.9, H * 0.9));
  }
  return gridInfo(k).flips ? mirror(p, W, H, g.flipH, g.flipV) : p;
}

/** SVG path data for a preview (the panel draws grids with this). */
export function svgPath(g: GridPath): string {
  const f = (v: number) => String(Math.round(v * 100) / 100);
  const v = g.vertices;
  if (!v.length) return '';
  let d = 'M' + f(v[0][0]) + ' ' + f(v[0][1]);
  const n = v.length;
  const segs = g.closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    const o = g.outTangents[i];
    const t = g.inTangents[j];
    d += 'C' + f(v[i][0] + o[0]) + ' ' + f(v[i][1] + o[1]) + ' ' + f(v[j][0] + t[0]) + ' ' + f(v[j][1] + t[1]) + ' ' + f(v[j][0]) + ' ' + f(v[j][1]);
  }
  return g.closed ? d + 'Z' : d;
}
