import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, invert, layerMatrix, mul, translation, type Mat } from '../../src/core/xform.ts';
import {
  buildRigExpression,
  isRigExpression,
  keyFramesToKeep,
  largestMove,
  rigNames,
  rigNullNames,
  toLayerSpace,
  type GroupXform,
} from '../../src/core/vertex-nulls.ts';

const close = (a: number[], b: number[], eps = 1e-6) => Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps;
const g = (a: number[], p: number[], s: number[], skew: number, skewAxis: number, rotation: number): GroupXform => ({ anchor: a, position: p, scale: s, skew, skewAxis, rotation });

// Measured in After Effects 2025: a five-point polygon in groups with these transforms (outermost
// first), and sourceRectAtTime() of the result as [left, top, width, height].
const POLY = [[0, 0], [100, -20], [140, 60], [40, 110], [-30, 50]];
const MEASURED: { groups: GroupXform[]; rect: number[] }[] = [
  { groups: [g([0, 0], [0, 0], [100, 100], 20, 0, 0)], rect: [-48.1985092163086, -20, 166.360298156738, 130] },
  { groups: [g([0, 0], [0, 0], [100, 100], 20, 30, 0)], rect: [-38.9207725524902, -14.0528192520142, 140.477588653564, 145.028939247131] },
  { groups: [g([0, 0], [0, 0], [100, 100], 0, 0, 30)], rect: [-50.9807624816895, 0, 147.583301544189, 121.961524963379] },
  { groups: [g([10, -5], [30, 40], [120, 80], -15, 60, 25)], rect: [-36.3932456970215, 39.843620300293, 221.161128997803, 88.453483581543] },
  {
    groups: [g([5, 5], [-20, 15], [90, 110], 0, 0, 20), g([0, 10], [12, -8], [130, 70], 10, 45, -35)],
    rect: [-38.960334777832, -48.9593200683594, 187.324516296387, 121.259399414062],
  },
];

test('shape group transforms match the bounds After Effects measured', () => {
  for (const m of MEASURED) {
    const inner = m.groups.slice().reverse();
    const pts = POLY.map((p) => toLayerSpace(inner, p));
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const got = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    got.forEach((v, i) => assert.ok(Math.abs(v - m.rect[i]) < 1e-4, `rect ${JSON.stringify(got)} vs ${JSON.stringify(m.rect)}`));
  }
});

/**
 * Run a rig expression the way After Effects would, with stand-ins for the layer (its matrix),
 * the groups around the path and the nulls (parented to the layer, anchor at their box centre).
 */
function evaluate(expr: string, o: { vertices: number[][]; groups: GroupXform[]; layer: Mat; nulls: { [name: string]: number[] } }) {
  const zeros = () => o.vertices.map(() => [0, 0]);
  const transform = (gx: GroupXform) => (name: string) => {
    const v: { [m: string]: unknown } = {
      'ADBE Vector Anchor': gx.anchor,
      'ADBE Vector Position': gx.position,
      'ADBE Vector Scale': gx.scale,
      'ADBE Vector Skew': gx.skew,
      'ADBE Vector Skew Axis': gx.skewAxis,
      'ADBE Vector Rotation': gx.rotation,
    };
    if (!(name in v)) throw new Error('no property ' + name);
    return { value: v[name] };
  };
  const thisProperty = {
    points: () => o.vertices.map((p) => p.slice()),
    inTangents: zeros,
    outTangents: zeros,
    isClosed: () => true,
    propertyGroup: (k: number) => {
      const i = (k - 3) / 2;
      if (k % 2 !== 1 || !o.groups[i]) throw new Error('no group at ' + k);
      return (name: string) => {
        if (name !== 'ADBE Vector Transform Group') throw new Error('no ' + name);
        return transform(o.groups[i]);
      };
    },
  };
  const ANCHOR = [10, 10];
  const thisComp = {
    layer: (name: string) => {
      const pos = o.nulls[name];
      if (!pos) throw new Error('no layer ' + name);
      const world = mul(o.layer, translation([pos[0] - ANCHOR[0], pos[1] - ANCHOR[1], 0]));
      return { anchorPoint: ANCHOR, toWorld: (p: number[]) => apply(world, [p[0], p[1], 0]) };
    },
  };
  const toLayer = invert(o.layer)!;
  const fromWorld = (p: number[]) => apply(toLayer, p);
  const createPath = (pts: number[][], inT: number[][], outT: number[][], closed: boolean) => ({ pts, inT, outT, closed });
  const lines = expr.split('\n');
  lines[lines.length - 1] = 'return ' + lines[lines.length - 1];
  return new Function('thisProperty', 'thisComp', 'fromWorld', 'createPath', lines.join('\n'))(thisProperty, thisComp, fromWorld, createPath);
}

test('the rig expression puts every point under its null, through the groups around the path', () => {
  const layer = layerMatrix({ anchor: [40, -10, 0], position: [900, 500, 0], scale: [80, 120, 100], rotation: [0, 0, 33], orientation: [0, 0, 0] });
  const cases: GroupXform[][] = [
    [],
    [g([10, -5], [30, 40], [120, 80], -15, 60, 25)],
    [g([0, 10], [12, -8], [130, 70], 10, 45, -35), g([5, 5], [-20, 15], [90, 110], 0, 0, 20)],
  ];
  for (const groups of cases) {
    const names = POLY.map((_, i) => 'Blob · Point ' + (i + 1));
    const expr = buildRigExpression({ nulls: names, groups: groups.length });
    const nulls: { [n: string]: number[] } = {};
    POLY.forEach((p, i) => (nulls[names[i]] = toLayerSpace(groups, p)));

    const rest = evaluate(expr, { vertices: POLY, groups, layer, nulls });
    rest.pts.forEach((p: number[], i: number) => assert.ok(close(p, POLY[i]), `groups ${groups.length}: point ${i} jumped to ${p}`));
    assert.equal(rest.closed, true);

    // Move the third null: its point follows, the others stay.
    const moved = { ...nulls, [names[2]]: [nulls[names[2]][0] + 37, nulls[names[2]][1] - 21] };
    const after = evaluate(expr, { vertices: POLY, groups, layer, nulls: moved });
    assert.ok(close(toLayerSpace(groups, after.pts[2]), moved[names[2]]), `groups ${groups.length}: the point is under its null`);
    after.pts.forEach((p: number[], i: number) => i === 2 || assert.ok(close(p, POLY[i]), `point ${i} moved`));

    // A missing null leaves its point where the path has it.
    const gone = { ...nulls };
    delete gone[names[0]];
    const missing = evaluate(expr, { vertices: POLY, groups, layer, nulls: gone });
    assert.ok(close(missing.pts[0], POLY[0]), 'missing null keeps the original point');
  }
});

test('rig expressions are recognised and their null names read back exactly', () => {
  const names = ['Blob · Point 1', 'Say "hi" · Point 2', 'back\\slash · Point 3', "It's · Point 4"];
  const expr = buildRigExpression({ nulls: names, groups: 1 });
  assert.equal(isRigExpression(expr), true);
  assert.equal(isRigExpression('// Sahaj Marker Motion\nvalue'), false);
  assert.equal(isRigExpression(''), false);
  assert.deepEqual(rigNullNames(expr), names);
  assert.match(expr, /thisComp\.layer\("Blob · Point 1"\)/, 'plain layer references, so renames update them');
  assert.ok(expr.indexOf('?') < 0, 'no conditional operator (ExtendScript reads chains of them left to right)');
});

test('null names are unique for the whole rig', () => {
  assert.deepEqual(rigNames('Blob', 3, () => false), ['Blob · Point 1', 'Blob · Point 2', 'Blob · Point 3']);
  const taken = new Set(['Blob · Point 2', 'Blob (2) · Point 1']);
  assert.deepEqual(rigNames('Blob', 2, (n) => taken.has(n)), ['Blob (3) · Point 1', 'Blob (3) · Point 2']);
});

test('baking keeps changing frames and the ends of held stretches', () => {
  const v = ['a', 'a', 'a', 'b', 'c', 'c', 'c'];
  assert.deepEqual(keyFramesToKeep((i, j) => v[i] === v[j], v.length), [0, 2, 3, 4, 6]);
  assert.deepEqual(keyFramesToKeep(() => true, 1), [0]);
  assert.equal(largestMove([[0, 0], [3, 4]], [[0, 0], [0, 0]]), 5);
  assert.equal(largestMove([[0, 0]], []), Infinity);
});
