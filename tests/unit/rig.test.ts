import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, layerMatrix } from '../../src/core/xform.ts';
import { toLayerSpace, type GroupXform } from '../../src/core/vertex-nulls.ts';
import {
  buildConnectExpression,
  buildFollowExpression,
  buildOrientExpression,
  followControlOf,
  isConnectExpression,
  isFollowExpression,
  isOrientExpression,
} from '../../src/core/rig-expr.ts';
import { characters, drawnCount, pieceName, splitPieces, type Box2 } from '../../src/core/split-text.ts';

function run(expr: string, globals: { [name: string]: unknown }): any {
  const names = Object.keys(globals);
  const lines = expr.split('\n');
  lines[lines.length - 1] = 'return ' + lines[lines.length - 1];
  return new Function(...names, lines.join('\n'))(...names.map((n) => globals[n]));
}

const near = (a: number[], b: number[], eps = 1e-6) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= eps);

test('connect: a point at each layer, curves parallel to the neighbours, missing layers dropped', () => {
  const at: { [name: string]: number[] } = { A: [0, 0], 'B "2"': [100, 0], C: [100, 100], D: [0, 100] };
  const thisComp = {
    layer: (name: string) => {
      if (!at[name]) throw new Error('no layer ' + name);
      return { anchorPoint: [5, 5], toComp: (p: number[]) => [at[name][0] + p[0] - 5, at[name][1] + p[1] - 5, 0] };
    },
  };
  const fromComp = (p: number[]) => [p[0] - 10, p[1] - 20, 0];
  const createPath = (pts: number[][], ins: number[][], outs: number[][], closed: boolean) => ({ pts, ins, outs, closed });
  const g = { thisComp, fromComp, createPath };

  const straight = buildConnectExpression({ layers: ['A', 'B "2"', 'C'], curved: false, closed: false });
  assert.ok(isConnectExpression(straight));
  const s = run(straight, g);
  assert.deepEqual(s.pts, [[-10, -20], [90, -20], [90, 80]]);
  assert.deepEqual(s.ins, [[-0, -0], [-0, -0], [-0, -0]]);
  assert.equal(s.closed, false);

  const loop = run(buildConnectExpression({ layers: ['A', 'B "2"', 'C', 'D'], curved: true, closed: true }), g);
  assert.equal(loop.closed, true);
  // B's handles run parallel to A -> C, a sixth of its length.
  assert.ok(near(loop.outs[1], [100 / 6, 100 / 6]));
  assert.ok(near(loop.ins[1], [-100 / 6, -100 / 6]));
  // A (first, closed) uses D and B.
  assert.ok(near(loop.outs[0], [100 / 6, -100 / 6]));

  const open = run(buildConnectExpression({ layers: ['A', 'B "2"', 'C'], curved: true, closed: false }), g);
  assert.deepEqual(open.outs[0], [0, 0], 'open ends have no handles');

  const gone = run(buildConnectExpression({ layers: ['A', 'Gone', 'C'], curved: false, closed: false }), g);
  assert.deepEqual(gone.pts, [[-10, -20], [90, 80]]);
  assert.match(straight, /thisComp\.layer\("B \\"2\\""\)/, 'plain layer references, so renames update them');
});

const g = (a: number[], p: number[], s: number[], skew: number, skewAxis: number, rotation: number): GroupXform => ({ anchor: a, position: p, scale: s, skew, skewAxis, rotation });

/** Stand-ins for a shape layer with nested groups around a path, and for the follower. */
function followWorld(groups: GroupXform[], pathPoint: number[], tangent: number[], closed: boolean) {
  const layerM = layerMatrix({ anchor: [40, -10, 0], position: [900, 500, 0], scale: [80, 120, 100], rotation: [0, 0, 33], orientation: [0, 0, 0] });
  const seen: number[] = [];
  const transformOf = (gx: GroupXform) => ({
    anchorPoint: { value: gx.anchor },
    position: { value: gx.position },
    scale: { value: gx.scale },
    skew: { value: gx.skew },
    skewAxis: { value: gx.skewAxis },
    rotation: { value: gx.rotation },
  });
  const path = {
    isClosed: () => closed,
    pointOnPath: (pct: number) => {
      seen.push(pct);
      return pathPoint;
    },
    tangentOnPath: () => tangent,
  };
  const content = (depth: number) => (name: string): any => {
    if (depth < groups.length) {
      if (name !== 'Group ' + (depth + 1)) throw new Error('no group ' + name);
      return { content: content(depth + 1), transform: transformOf(groups[depth]) };
    }
    if (name !== 'Path 1') throw new Error('no path ' + name);
    return { path };
  };
  const pathLayer = {
    content: content(0),
    toComp: (p: number[]) => apply(layerM, [p[0], p[1], p[2] || 0]),
    toWorld: (p: number[]) => apply(layerM, [p[0], p[1], p[2] || 0]),
    mask: () => ({ maskPath: path }),
  };
  const thisComp = {
    layer: (name: string) => {
      if (name !== 'Road') throw new Error('no layer ' + name);
      return pathLayer;
    },
  };
  // The expected point: through the groups (innermost first), then the layer.
  const inner = groups.slice().reverse();
  const expected = apply(layerM, toLayerSpace(inner, pathPoint));
  const ahead = apply(layerM, toLayerSpace(inner, [pathPoint[0] + tangent[0], pathPoint[1] + tangent[1]]));
  return { thisComp, seen, expected, ahead };
}

test('follow path: the point on the path, through every shape group, into the follower\'s space', () => {
  const groups = [g([10, -5], [30, 40], [120, 80], -15, 60, 25), g([0, 10], [12, -8], [130, 70], 10, 45, -35)];
  const opts = { path: { layer: 'Road', groups: ['Group 1', 'Group 2'], path: 'Path 1' }, control: 'Follow Path', threeD: false };
  const w = followWorld(groups, [17, -23], [0.6, 0.8], false);
  const effect = (name: string) => (i: number) => {
    if (name !== 'Follow Path' || i !== 1) throw new Error('no slider ' + name);
    return { value: 130 };
  };
  const expr = buildFollowExpression(opts);
  assert.ok(isFollowExpression(expr) && !isOrientExpression(expr));
  assert.equal(followControlOf(expr), 'Follow Path');

  const flat = run(expr, { thisComp: w.thisComp, effect, hasParent: false });
  assert.ok(near(flat, [w.expected[0], w.expected[1]], 1e-6), `${flat} vs ${w.expected}`);
  assert.equal(w.seen.pop(), 1, 'an open path stops at the end');

  // A parent: the point lands in the parent's space.
  const parent = { fromComp: (p: number[]) => [p[0] - 100, p[1] + 50, 0], fromWorld: (p: number[]) => [p[0] - 1, p[1] - 2, p[2] - 3] };
  const child = run(expr, { thisComp: w.thisComp, effect, hasParent: true, parent });
  assert.ok(near(child, [w.expected[0] - 100, w.expected[1] + 50]));

  // Separated dimensions and 3D.
  assert.ok(Math.abs(run(buildFollowExpression(opts, 1), { thisComp: w.thisComp, effect, hasParent: false }) - w.expected[1]) < 1e-6);
  const deep = run(buildFollowExpression({ ...opts, threeD: true }), { thisComp: w.thisComp, effect, hasParent: true, parent });
  assert.ok(near(deep, [w.expected[0] - 1, w.expected[1] - 2, w.expected[2] - 3]));

  // A closed path wraps around.
  const loop = followWorld(groups, [17, -23], [0.6, 0.8], true);
  run(expr, { thisComp: loop.thisComp, effect, hasParent: false });
  assert.ok(Math.abs(loop.seen.pop()! - 0.3) < 1e-9);
});

test('follow path: orient turns the layer with the path, on top of its own rotation', () => {
  const groups = [g([0, 0], [0, 0], [100, 100], 0, 0, 40)];
  const w = followWorld(groups, [5, 5], [1, 0], false);
  const effect = () => () => ({ value: 50 });
  const expr = buildOrientExpression({ path: { layer: 'Road', groups: ['Group 1'], path: 'Path 1' }, control: 'Follow Path', threeD: false });
  assert.ok(isOrientExpression(expr) && isFollowExpression(expr));
  const angle = run(expr, { thisComp: w.thisComp, effect, hasParent: false, value: 10 });
  const want = (Math.atan2(w.ahead[1] - w.expected[1], w.ahead[0] - w.expected[0]) * 180) / Math.PI + 10;
  assert.ok(Math.abs(angle - want) < 1e-6, `${angle} vs ${want}`);
});

test('follow path along a mask', () => {
  const w = followWorld([], [17, -23], [1, 0], false);
  const expr = buildFollowExpression({ path: { layer: 'Road', mask: 'Mask 1' }, control: 'Follow Path', threeD: false });
  assert.match(expr, /\.mask\("Mask 1"\)\.maskPath/);
  const got = run(expr, { thisComp: w.thisComp, effect: () => () => ({ value: 20 }), hasParent: false });
  assert.ok(near(got, [w.expected[0], w.expected[1]]));
});

// ---- Split Text ------------------------------------------------------------------------------------

/** Ink boxes for a monospaced layout: every character 10 wide, lines 30 apart. */
function layout(lines: string[]): Box2[] {
  const boxes: Box2[] = [];
  lines.forEach((line, row) => {
    characters(line).forEach((c, col) => {
      if (c !== ' ') boxes.push([col * 10, row * 30 - 20, col * 10 + 8, row * 30]);
    });
  });
  return boxes;
}

test('split text: letters, words and lines with their ink boxes', () => {
  const text = 'Hi there\rnew  line';
  const boxes = layout(['Hi there', 'new  line']);
  assert.equal(drawnCount(text), boxes.length);

  const letters = splitPieces(text, boxes, 'letters')!;
  assert.deepEqual(letters.map((p) => p.text).join(''), 'Hitherenewline');
  assert.deepEqual(letters[2].box, [30, -20, 38, 0]);

  const words = splitPieces(text, boxes, 'words')!;
  assert.deepEqual(words.map((p) => p.text), ['Hi', 'there', 'new', 'line']);
  assert.deepEqual(words[1].box, [30, -20, 78, 0]);
  assert.deepEqual(words[3].box, [50, 10, 88, 30]);

  const lines = splitPieces(text, boxes, 'lines')!;
  assert.deepEqual(lines.map((p) => p.text), ['Hi there', 'new  line']);
  assert.deepEqual(lines[1].box, [0, 10, 88, 30]);
});

test('split text: lines a text box wrapped, without a break in the text', () => {
  // "one two three" wrapped after "two ".
  const boxes = layout(['one two', 'three']);
  const lines = splitPieces('one two three', boxes, 'lines')!;
  assert.deepEqual(lines.map((p) => p.text), ['one two', 'three']);
});

test('split text: emoji stay whole, and a glyph count that does not match leaves the layer alone', () => {
  assert.deepEqual(characters('a\ud83d\ude00b'), ['a', '\ud83d\ude00', 'b']);
  assert.equal(drawnCount('a \ud83d\ude00\tb\u2028c\u00a0'), 4);
  assert.equal(splitPieces('office', layout(['office']).slice(1), 'letters'), null);
  assert.equal(pieceName('first\rsecond'), 'first second');
  assert.equal(pieceName('x'.repeat(50)).length, 40);
});
