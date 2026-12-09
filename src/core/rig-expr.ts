/**
 * Live rigs between layers: Connect Layers (a line through layers that follows them) and
 * Follow Path (a layer that travels along a mask or shape path). Both are expressions that
 * name their layers with plain thisComp.layer("Name") references, so a rename in the timeline
 * updates them. ES3-safe: the host imports this.
 */
import { commentText, quote } from './motion-expr.ts';

export const CONNECT_TAG = '// Sahaj Connect';
export const FOLLOW_TAG = '// Sahaj Follow Path';
export const ORIENT_TAG = '// Sahaj Follow Path · orient';

// ---- Connect Layers -------------------------------------------------------------------------------

export interface ConnectOptions {
  /** The layers the line goes through, in order. */
  layers: string[];
  /** Smooth curves through the layers instead of straight segments. */
  curved: boolean;
  /** Back from the last layer to the first. */
  closed: boolean;
}

/**
 * The path expression: one point at each layer's anchor point, in the shape layer's space. A
 * layer that is gone (deleted, or renamed by a script) drops out of the line instead of breaking
 * it. Curves are Catmull-Rom: each point's handles run parallel to the line between its
 * neighbours, a sixth of that length.
 */
export function buildConnectExpression(o: ConnectOptions): string {
  const lines = [
    CONNECT_TAG + ' · ' + (o.curved ? 'a curve' : 'a line') + ' through ' + o.layers.length + ' layers' + (o.closed ? ', closed' : ''),
    '// Follows the layers as they move. Delete this expression, or the layer, to remove it.',
    'var pts = [], L, p;',
  ];
  for (let i = 0; i < o.layers.length; i++) {
    lines.push('try { L = thisComp.layer(' + quote(o.layers[i]) + '); p = fromComp(L.toComp(L.anchorPoint)); pts.push([p[0], p[1]]); } catch (e) {}');
  }
  lines.push(
    'var CURVED = ' + (o.curved ? 'true' : 'false') + ', CLOSED = ' + (o.closed ? 'true' : 'false') + ';',
    'var n = pts.length, ins = [], outs = [];',
    'for (var i = 0; i < n; i++) {',
    '  var a = i - 1, b = i + 1;',
    '  if (CLOSED) { a = (i + n - 1) % n; b = (i + 1) % n; }',
    '  var t = [0, 0];',
    '  if (CURVED && n > 2 && a >= 0 && b < n) t = [(pts[b][0] - pts[a][0]) / 6, (pts[b][1] - pts[a][1]) / 6];',
    '  ins.push([-t[0], -t[1]]);',
    '  outs.push(t);',
    '}',
    'createPath(pts, ins, outs, CLOSED && n > 2);',
  );
  return lines.join('\n');
}

export function isConnectExpression(expr: string): boolean {
  return !!expr && expr.indexOf(CONNECT_TAG) === 0;
}

// ---- Follow Path -----------------------------------------------------------------------------------

/** Where the path is: a mask, or a path inside shape groups. */
export interface PathSource {
  layer: string;
  /** The mask's name, for a mask. */
  mask?: string;
  /** For a shape path: the groups around it, outermost first, and the path item's name. */
  groups?: string[];
  path?: string;
}

export interface FollowOptions {
  path: PathSource;
  /** The Slider Control on the follower that sets how far along the path it is, 0 to 100. */
  control: string;
  /** The follower is a 3D layer (its Position has a z). */
  threeD: boolean;
}

/** How the expression reaches the path property, and the transforms of the groups around it. */
function pathAccess(s: PathSource): { path: string; groups: string[] } {
  const layer = 'thisComp.layer(' + quote(s.layer) + ')';
  if (s.mask !== undefined) return { path: layer + '.mask(' + quote(s.mask) + ').maskPath', groups: [] };
  const names = s.groups || [];
  let chain = layer;
  const groups: string[] = [];
  for (let i = 0; i < names.length; i++) {
    chain += '.content(' + quote(names[i]) + ')';
    groups.push(chain + '.transform');
  }
  // Innermost first: the order the point passes through them on its way out.
  groups.reverse();
  return { path: chain + '.content(' + quote(s.path || '') + ').path', groups: groups };
}

/** Shared start of both Follow Path expressions: the point (and a second one along the path). */
function followPreamble(o: FollowOptions, tag: string, what: string, orient: boolean): string[] {
  const a = pathAccess(o.path);
  const lines = [
    tag + ' · along ' + (o.path.mask !== undefined ? 'mask ' + quote(o.path.mask) : 'path ' + quote(o.path.path || '')) + ' of ' + quote(o.path.layer),
    '// ' + what + ' The "' + commentText(o.control) + '" slider sets how far along (0 to 100). Release with Sahaj (Follow Path › Release).',
    'var L = thisComp.layer(' + quote(o.path.layer) + ');',
    'var P = ' + a.path + ';',
    'var G = [' + a.groups.join(', ') + '];',
  ];
  if (a.groups.length) {
    lines.push(
      '// A shape group\'s transform: from its contents out to its parent\'s space.',
      'function sahajGroup(tr, p) {',
      '  var an = tr.anchorPoint.value, o = tr.position.value, s = tr.scale.value;',
      '  var r = tr.rotation.value * Math.PI / 180, ax = tr.skewAxis.value * Math.PI / 180, k = Math.tan(tr.skew.value * Math.PI / 180);',
      '  var x = (p[0] - an[0]) * s[0] / 100, y = (p[1] - an[1]) * s[1] / 100, c = Math.cos(ax), sn = Math.sin(ax), t;',
      '  t = x * c - y * sn; y = x * sn + y * c; x = t;',
      '  x = x - k * y;',
      '  t = x * c + y * sn; y = y * c - x * sn; x = t;',
      '  c = Math.cos(r); sn = Math.sin(r);',
      '  t = x * c - y * sn; y = x * sn + y * c; x = t;',
      '  return [x + o[0], y + o[1]];',
      '}',
    );
  }
  lines.push(
    'var pct = effect(' + quote(o.control) + ')(1).value / 100;',
    'if (P.isClosed()) pct = pct - Math.floor(pct); else pct = Math.max(0, Math.min(1, pct));',
    'var q = P.pointOnPath(pct);',
  );
  if (orient) lines.push('var d = P.tangentOnPath(pct), q2 = [q[0] + d[0], q[1] + d[1]];');
  if (a.groups.length) {
    lines.push('for (var g = 0; g < G.length; g++) { q = sahajGroup(G[g], q);' + (orient ? ' q2 = sahajGroup(G[g], q2);' : '') + ' }');
  }
  return lines;
}

/** The Position expression (or one of its separated dimensions: `dim` 0, 1 or 2). */
export function buildFollowExpression(o: FollowOptions, dim?: number): string {
  const lines = followPreamble(o, FOLLOW_TAG, 'Moves this layer along the path.', false);
  if (o.threeD) {
    lines.push('var w = L.toWorld([q[0], q[1], 0]);', 'if (hasParent) w = parent.fromWorld(w);');
    lines.push(dim === undefined ? '[w[0], w[1], w[2]];' : 'w[' + dim + '];');
  } else {
    lines.push('var w = L.toComp([q[0], q[1], 0]);', 'if (hasParent) w = parent.fromComp(w);');
    lines.push(dim === undefined ? '[w[0], w[1]];' : 'w[' + dim + '];');
  }
  return lines.join('\n');
}

/** The Rotation expression: the layer turns with the path, on top of its own rotation. */
export function buildOrientExpression(o: FollowOptions): string {
  const lines = followPreamble(o, ORIENT_TAG, 'Turns this layer with the path.', true);
  lines.push(
    'var a = L.toComp([q[0], q[1], 0]), b = L.toComp([q2[0], q2[1], 0]);',
    'if (hasParent) { a = parent.fromComp(a); b = parent.fromComp(b); }',
    'value + Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;',
  );
  return lines.join('\n');
}

/** Position (or a separated dimension) or Rotation, moved by Follow Path. */
export function isFollowExpression(expr: string): boolean {
  return !!expr && expr.indexOf(FOLLOW_TAG) === 0;
}

export function isOrientExpression(expr: string): boolean {
  return !!expr && expr.indexOf(ORIENT_TAG) === 0;
}

/** The name of the slider a Follow Path expression reads. */
export function followControlOf(expr: string): string | null {
  const at = expr.indexOf('var pct = effect("');
  if (at < 0) return null;
  let i = at + 'var pct = effect("'.length;
  let name = '';
  while (i < expr.length && expr.charAt(i) !== '"') {
    if (expr.charAt(i) === '\\' && i + 1 < expr.length) {
      const c = expr.charAt(i + 1);
      name += c === 'n' ? '\n' : c === 'r' ? '\r' : c;
      i += 2;
    } else {
      name += expr.charAt(i);
      i++;
    }
  }
  return name;
}

