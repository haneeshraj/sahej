import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, boxOf, invert, layerMatrix, mul, pathBounds, transformRect, unionOf, type Box } from '../../src/core/xform.ts';
import { planAlign, planDistribute } from '../../src/core/layout.ts';
import { gridPaths, GRID_KINDS } from '../../src/core/grids.ts';

const near = (a: number[], b: number[], eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) <= eps);
const box = (x0: number, y0: number, x1: number, y1: number): Box => ({ min: [x0, y0, 0], max: [x1, y1, 0] });

test('a layer matrix maps anchor-relative points like After Effects', () => {
  // Anchor 50,50; position 500,400; scale 200%; rotation 90 degrees.
  const m = layerMatrix({ anchor: [50, 50, 0], position: [500, 400, 0], scale: [200, 200, 100], rotation: [0, 0, 90], orientation: [0, 0, 0] });
  assert.ok(near(apply(m, [50, 50, 0]), [500, 400, 0]), 'the anchor lands on the position');
  assert.ok(near(apply(m, [60, 50, 0]), [500, 420, 0], 1e-9), '10 px right becomes 20 px down');
  const inv = invert(m)!;
  assert.ok(near(apply(mul(inv, m), [3, 4, 5]), [3, 4, 5], 1e-9), 'inverse undoes it');
  assert.equal(invert([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), null, 'a flat matrix has no inverse');
});

test('boxes: union, transformed rectangles and bezier path bounds', () => {
  assert.deepEqual(unionOf([box(0, 0, 10, 10), box(5, -5, 20, 8)]), box(0, -5, 20, 10));
  assert.deepEqual(boxOf([[1, 2, 0], [-1, 5, 0]]), box(-1, 2, 1, 5));
  const r = transformRect(layerMatrix({ anchor: [0, 0, 0], position: [0, 0, 0], scale: [100, 100, 100], rotation: [0, 0, 90], orientation: [0, 0, 0] }), box(0, 0, 10, 20));
  assert.ok(near(r.min, [-20, 0, 0], 1e-9) && near(r.max, [0, 10, 0], 1e-9), 'rotated 90 degrees');
  // A closed curve bulging past its vertices: the bounds follow the curve, not the points.
  const b = pathBounds([[0, 0], [100, 0]], [[0, 0], [0, 0]], [[0, -50], [0, 50]], true);
  // Control points 0,0 / 0,-50 / 100,0 / 100,0: y peaks at t = 1/3, 3 * (2/3)^2 * (1/3) * 50 = 22.2 px.
  assert.ok(near([b.min[1], b.max[1]], [-200 / 9, 200 / 9], 1e-9), 'curve extremes found: ' + JSON.stringify(b));
});

test('align: edges, centres, as a group, with a key object that stays', () => {
  const boxes = [box(0, 0, 10, 10), box(50, 20, 70, 40)];
  const target = box(0, 0, 100, 100);
  assert.deepEqual(planAlign(boxes, target, { x: 'max', y: null, z: null, group: false }, -1), [[90, 0, 0], [30, 0, 0]]);
  assert.deepEqual(planAlign(boxes, target, { x: 'center', y: 'center', z: null, group: true }, -1), [[15, 30, 0], [15, 30, 0]]);
  assert.deepEqual(planAlign(boxes, boxes[1], { x: 'min', y: null, z: null, group: false }, 1), [[50, 0, 0], [0, 0, 0]]);
});

test('distribute: equal gaps between the outermost two', () => {
  const boxes = [box(0, 0, 10, 10), box(15, 0, 25, 10), box(90, 0, 100, 10)];
  const d = planDistribute(boxes, { axis: 0, mode: 'auto', measure: 'gaps', spacing: 0 });
  assert.deepEqual(d, [0, 30, 0], 'gap 35 on both sides of the middle box');
  const m = planDistribute(boxes, { axis: 0, mode: 'manual', measure: 'gaps', spacing: 5 });
  assert.deepEqual(m, [0, 0, -60], 'fixed 5 px gaps from the first box');
});

test('every guide grid draws inside the frame', () => {
  for (const g of GRID_KINDS) {
    const paths = gridPaths({ kind: g.kind, flipH: false, flipV: true, count: 4 }, 1920, 1080);
    assert.ok(paths.length > 0, g.kind);
    for (const p of paths) for (const v of p.vertices) assert.ok(v[0] >= -1e-6 && v[0] <= 1920 + 1e-6 && v[1] >= -1e-6 && v[1] <= 1080 + 1e-6, g.kind + ' ' + v);
  }
});
