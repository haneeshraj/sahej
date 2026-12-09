/**
 * Vertex Nulls: a null at every point of a path, and the expression that makes each point follow
 * its null. ES3-library safe: compiled into the After Effects host script and unit tested.
 *
 * A shape path lives in the space of the shape groups around it. A group maps its contents into
 * its parent's space with
 *
 *   G = T(position) · R(rotation) · K · S(scale) · T(-anchor),   K = R(-skew axis) · X(-tan skew) · R(skew axis)
 *
 * where R(a) turns by a degrees (clockwise on screen, y down) and X(k) shears x by k·y. Fitted to
 * After Effects' own bounds of skewed, rotated, scaled and nested groups (see the unit tests,
 * which keep those measurements, and the "vn.groups" integration test).
 *
 * The nulls are parented to the layer and sit at the points in layer space. The expression takes
 * each null's world position into the layer with fromWorld(), then undoes the groups (outermost
 * first) to get back into the path's own space, so a point is always under its null.
 */
import { apply, mul, rotZ, scaling, translation, type Mat, type Vec3 } from './xform.ts';

export interface GroupXform {
  anchor: number[];
  position: number[];
  /** Percent, as in the timeline. */
  scale: number[];
  /** Degrees. */
  skew: number;
  /** Degrees. */
  skewAxis: number;
  /** Degrees. */
  rotation: number;
}

function shearX(k: number): Mat {
  return [1, k, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

/** A shape group's contents space to its parent's space. */
export function groupMatrix(g: GroupXform): Mat {
  const skew = mul(mul(rotZ(-g.skewAxis), shearX(-Math.tan((g.skew * Math.PI) / 180))), rotZ(g.skewAxis));
  let m = mul(translation([g.position[0], g.position[1], 0]), rotZ(g.rotation));
  m = mul(m, skew);
  m = mul(m, scaling([g.scale[0] / 100, g.scale[1] / 100, 1]));
  return mul(m, translation([-g.anchor[0], -g.anchor[1], 0]));
}

/** A point of a path into its layer's space. `groups` are the groups around it, innermost first. */
export function toLayerSpace(groups: GroupXform[], p: number[]): Vec3 {
  let q: Vec3 = [p[0], p[1], 0];
  for (let i = 0; i < groups.length; i++) q = apply(groupMatrix(groups[i]), q);
  return q;
}

// ---- expression ---------------------------------------------------------------------------------

/** First line of every Vertex Nulls expression: how Sahaj recognises its own rigs. */
export const RIG_TAG = '// Sahaj Vertex Nulls';

export interface RigExpressionOptions {
  /** One null layer name per point, in point order. */
  nulls: string[];
  /** Number of shape groups around the path (0 for a mask, or a path directly in Contents). */
  groups: number;
}

/** A name written into the expression between double quotes. */
function quote(name: string): string {
  let out = '"';
  for (let i = 0; i < name.length; i++) {
    const c = name.charAt(i);
    if (c === '"' || c === '\\') out += '\\' + c;
    else if (c === '\n') out += '\\n';
    else if (c === '\r') out += '\\r';
    else out += c;
  }
  return out + '"';
}

/**
 * The path expression. Each point gets one line, `try { pts[i] = at(thisComp.layer("Null")); }`,
 * so a missing null leaves its point where the path has it, and the plain layer reference keeps
 * working when the null is renamed (After Effects and Sahaj's Rename both update it).
 */
export function buildRigExpression(o: RigExpressionOptions): string {
  const n = o.nulls.length;
  const lines = [
    RIG_TAG + ' · ' + n + (n === 1 ? ' point follows its null.' : ' points follow their nulls.'),
    '// Move a null and its point follows; the curve handles move with it.',
    '// To remove: Vertex Nulls › Release in Sahaj (keeps the shape), or delete this expression.',
    'var pts = thisProperty.points();',
  ];
  if (o.groups > 0) {
    lines.push(
      '// Undo a shape group: back from its parent\'s space into its contents.',
      'function unGroup(tr, p) {',
      '  var a = tr("ADBE Vector Anchor").value, o = tr("ADBE Vector Position").value, s = tr("ADBE Vector Scale").value;',
      '  var r = tr("ADBE Vector Rotation").value * Math.PI / 180, ax = tr("ADBE Vector Skew Axis").value * Math.PI / 180;',
      '  var k = Math.tan(tr("ADBE Vector Skew").value * Math.PI / 180);',
      '  var x = p[0] - o[0], y = p[1] - o[1], c = Math.cos(r), sn = Math.sin(r), t;',
      '  t = x * c + y * sn; y = y * c - x * sn; x = t;',
      '  c = Math.cos(ax); sn = Math.sin(ax);',
      '  t = x * c - y * sn; y = x * sn + y * c; x = t;',
      '  x = x + k * y;',
      '  t = x * c + y * sn; y = y * c - x * sn; x = t;',
      '  if (s[0] != 0) x = x * 100 / s[0];',
      '  if (s[1] != 0) y = y * 100 / s[1];',
      '  return [x + a[0], y + a[1]];',
      '}',
    );
  }
  lines.push('function at(n) {', '  var p = fromWorld(n.toWorld(n.anchorPoint));');
  if (o.groups > 0) {
    lines.push('  for (var g = ' + o.groups + '; g >= 1; g--) p = unGroup(thisProperty.propertyGroup(2 * g + 1)("ADBE Vector Transform Group"), p);');
  }
  lines.push('  return [p[0], p[1]];', '}');
  for (let i = 0; i < n; i++) lines.push('try { pts[' + i + '] = at(thisComp.layer(' + quote(o.nulls[i]) + ')); } catch (e) {}');
  lines.push('createPath(pts, thisProperty.inTangents(), thisProperty.outTangents(), thisProperty.isClosed());');
  return lines.join('\n');
}

export function isRigExpression(expr: string): boolean {
  return !!expr && expr.indexOf(RIG_TAG) === 0;
}

/**
 * The null names a rig expression refers to, by point index (a point whose line is gone has an
 * empty name). Scanned by hand: ExtendScript's regular expressions hang on some patterns.
 */
export function rigNullNames(expr: string): string[] {
  const out: string[] = [];
  const marker = 'at(thisComp.layer("';
  let from = 0;
  for (;;) {
    const at = expr.indexOf(marker, from);
    if (at < 0) break;
    // The point index: "pts[<i>] = " just before the marker.
    const open = expr.lastIndexOf('pts[', at);
    const close = open >= 0 ? expr.indexOf(']', open) : -1;
    const index = open >= 0 && close > open && close < at ? parseInt(expr.substring(open + 4, close), 10) : out.length;
    let name = '';
    let i = at + marker.length;
    for (; i < expr.length; i++) {
      const c = expr.charAt(i);
      if (c === '\\' && i + 1 < expr.length) {
        const e = expr.charAt(++i);
        name += e === 'n' ? '\n' : e === 'r' ? '\r' : e;
      } else if (c === '"') {
        break;
      } else {
        name += c;
      }
    }
    if (!isNaN(index) && index >= 0) {
      while (out.length < index) out.push('');
      out[index] = name;
    }
    from = i + 1;
  }
  return out;
}

// ---- names --------------------------------------------------------------------------------------

/**
 * Names for a rig's nulls: "<base> · Point 1", "· Point 2"... If any of them is taken in the
 * composition, the whole set moves to "<base> (2) · Point 1"..., so one rig's nulls always read
 * alike and every expression reference is unique.
 */
export function rigNames(base: string, count: number, taken: (name: string) => boolean): string[] {
  for (let attempt = 1; ; attempt++) {
    const stem = attempt === 1 ? base : base + ' (' + attempt + ')';
    const names: string[] = [];
    let free = true;
    for (let i = 0; i < count && free; i++) {
      const name = stem + ' · Point ' + (i + 1);
      if (taken(name)) free = false;
      names.push(name);
    }
    if (free) return names;
  }
}

/** Largest distance between matching points of two point lists (Infinity when the counts differ). */
export function largestMove(a: number[][], b: number[][]): number {
  if (a.length !== b.length) return Infinity;
  let worst = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.sqrt((a[i][0] - b[i][0]) * (a[i][0] - b[i][0]) + (a[i][1] - b[i][1]) * (a[i][1] - b[i][1]));
    if (isNaN(d)) return Infinity;
    if (d > worst) worst = d;
  }
  return worst;
}

/**
 * Frames worth keeping when a shape is baked frame by frame: a frame stays when its shape differs
 * from the frame before or after it, so held stretches keep only their ends.
 */
export function keyFramesToKeep(same: (i: number, j: number) => boolean, count: number): number[] {
  const keep: number[] = [];
  for (let i = 0; i < count; i++) {
    const changesBefore = i > 0 && !same(i - 1, i);
    const changesAfter = i < count - 1 && !same(i, i + 1);
    if (i === 0 || i === count - 1 || changesBefore || changesAfter) keep.push(i);
  }
  return keep;
}
