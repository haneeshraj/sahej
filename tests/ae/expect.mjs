// Expected results of the After Effects cases (tests/ae/cases/*.jsx), keyed by case name.
// Each checker gets the case's returned object and node:assert/strict.

import { overshootAt, overshootKeys } from '../../src/core/overshoot.ts';
import { settleAmount } from '../../src/core/textify.ts';
import { KICKS, QUIET } from './make-wav.mjs';

const FD = 1 / 30;

/** After Effects' 1D temporal Bezier between two keys, as a function of time. */
function bezierBetween(a, b) {
  const dt = b.t - a.t;
  const p = [
    [a.t, a.v],
    [a.t + (a.influence / 100) * dt, a.v + a.speed * (a.influence / 100) * dt],
    [b.t - (b.influence / 100) * dt, b.v - b.speed * (b.influence / 100) * dt],
    [b.t, b.v],
  ];
  const at = (u, k) => (1 - u) ** 3 * p[0][k] + 3 * u * (1 - u) ** 2 * p[1][k] + 3 * u * u * (1 - u) * p[2][k] + u ** 3 * p[3][k];
  return (t) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid, 0) < t) lo = mid;
      else hi = mid;
    }
    return at((lo + hi) / 2, 1);
  };
}
const near = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps;

/** Parse a host response string and require success. */
function ok(raw, assert) {
  const r = JSON.parse(raw);
  assert.equal(r.ok, true, 'host call failed: ' + raw);
  return r.data;
}

function err(raw, assert, code) {
  const r = JSON.parse(raw);
  assert.equal(r.ok, false, 'expected an error: ' + raw);
  assert.equal(r.error.code, code, raw);
  return r.error;
}

/** Compare [time, value] pairs with keys from dumpKeys. */
function keysAre(keys, expected, assert) {
  const got = keys.map((k) => [k.t, k.v]);
  assert.equal(keys.length, expected.length, 'key count; got ' + JSON.stringify(got));
  for (let i = 0; i < expected.length; i++) {
    const [t, v] = expected[i];
    assert.ok(near(keys[i].t, t), `key ${i + 1} time ${keys[i].t} != ${t}; got ${JSON.stringify(got)}`);
    const gv = keys[i].v;
    if (Array.isArray(v)) v.forEach((x, d) => assert.ok(near(gv[d], x), `key ${i + 1} value ${JSON.stringify(gv)} != ${JSON.stringify(v)}`));
    else assert.ok(near(gv, v), `key ${i + 1} value ${gv} != ${v}; got ${JSON.stringify(got)}`);
  }
}

/** Layer in-points by name. */
function startsAre(layers, expected, assert) {
  for (const name of Object.keys(expected)) {
    const l = layers.find((x) => x.name === name);
    assert.ok(l, 'no layer ' + name);
    assert.ok(near(l.t, expected[name]), `${name} starts at ${l.t}, expected ${expected[name]}; all: ${JSON.stringify(layers)}`);
  }
}

const closeVec = (a, b, eps = 0.02) => b.every((v, i) => Math.abs((a[i] || 0) - v) <= eps);

function cornersAre(got, want, assert, label, eps = 0.02) {
  assert.equal(got.length, want.length, label + ' corner count');
  for (let i = 0; i < want.length; i++) assert.ok(closeVec(got[i], want[i], eps), `${label} corner ${i}: ${JSON.stringify(got[i])} != ${JSON.stringify(want[i])}`);
}

/** Path vertices, point by point. */
function vertsAre(got, want, assert, label, eps = 0.01) {
  assert.equal(got.length, want.length, label + ': point count ' + JSON.stringify(got));
  for (let i = 0; i < want.length; i++) assert.ok(closeVec(got[i], want[i].slice(0, 2), eps), `${label}: point ${i + 1} at ${JSON.stringify(got[i])}, expected ${JSON.stringify(want[i])}`);
}

const DOT = ' \u00b7 ';

const cx = (b) => (b.x0 + b.x1) / 2;
const cy = (b) => (b.y0 + b.y1) / 2;
const cornersBox = (c) => ({ x0: Math.min(...c.map((p) => p[0])), x1: Math.max(...c.map((p) => p[0])), y0: Math.min(...c.map((p) => p[1])), y1: Math.max(...c.map((p) => p[1])) });

function sameY(a, b, assert, label) {
  assert.ok(near(a.y0, b.y0, 0.02) && near(a.y1, b.y1, 0.02), label + ' moved vertically: ' + JSON.stringify([a, b]));
}

function samplesAre(got, expected, assert, label) {
  assert.equal(got.length, expected.length);
  for (let i = 0; i < expected.length; i++) assert.ok(near(got[i], expected[i], 2e-3), `${label} sample ${i}: ${JSON.stringify(got)} != ${JSON.stringify(expected)}`);
}

/** Colors match on their first three channels. */
function rgbIs(got, exp, msg, assert, eps = 2e-3) {
  assert.ok(Array.isArray(got), `${msg}: no color (${JSON.stringify(got)})`);
  for (let i = 0; i < 3; i++) assert.ok(near(got[i], exp[i], eps), `${msg}: ${JSON.stringify(got)} != ${JSON.stringify(exp)}`);
}

const hasColor = (list, c) => list.some((x) => [0, 1, 2].every((i) => near(x[i], c[i], 2e-3)));

/**
 * Where "HHHHH" is drawn when each piece starts `dist` px lower (Textify In with Position [0, dist]):
 * the highest and the lowest piece set the box. With an out point, Textify Out sends them back.
 */
function textifyRect(rest, t, { n = 5, stagger, speed, bounce, dist = 200, outPoint = null }) {
  const offs = [];
  for (let i = 0; i < n; i++) {
    let a = settleAmount(t - i * stagger, speed, bounce);
    if (outPoint !== null) a += settleAmount(outPoint - FD - (n - 1 - i) * stagger - t, speed, bounce);
    offs.push((dist * a) / 100);
  }
  return [rest[0], rest[1] + Math.min(...offs), rest[2], rest[3] + Math.max(...offs)];
}

export const EXPECT = {
  'mm.copier.layer'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.count, 6);
    keysAre(r.keys, [[0, 100], [FD, 120], [2, 100], [2 + FD, 120], [4, 100], [4 + FD, 120], [6, 100], [6 + FD, 120]], assert);
  },
  'mm.grow.comp'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.count, 10);
    // The spec's table: marker 1 100->120, marker 2 120->140 ... marker 5 180->200.
    keysAre(r.keys, [[0, 100], [FD, 120], [1, 100], [1 + FD, 120], [2, 120], [2 + FD, 140], [3, 140], [3 + FD, 160], [4, 160], [4 + FD, 180], [5, 180], [5 + FD, 200]], assert);
  },
  'mm.copier.ease'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.count, 2, 'the marker on the source keys is skipped');
    keysAre(r.keys, [[0, 0], [10 * FD, 100], [3, 0], [3 + 10 * FD, 100]], assert);
    assert.deepEqual(r.keys[2].outEase, r.keys[0].outEase, 'out ease of the first key');
    assert.deepEqual(r.keys[3].inEase, r.keys[1].inEase, 'in ease of the last key');
    assert.equal(r.keys[2].outEase[0][1], 75);
    assert.equal(r.keys[3].inEase[0][1], 90);
  },
  'mm.grow.position.truncate'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.count, 4);
    keysAre(r.keys, [[0, [100, 100]], [0.5, [200, 150]], [1, [300, 100]], [2, [100, 100]], [2.5, [300, 100]], [3, [400, 150]], [3.5, [500, 100]]], assert);
  },
  'mm.clear'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.count, 2);
    keysAre(r.keys, [[0, 100], [FD, 120], [5, 100], [5 + FD, 120]], assert);
  },
  'mm.live.copier'(r, assert) {
    ok(r.res, assert);
    assert.equal(r.err, '', 'expression error');
    samplesAre(r.samples, [120, 100, 120, 120, 100, 120, 120], assert, 'copier');
    samplesAre(r.again, [120, 100, 120, 120, 100, 120, 120], assert, 'copier (second read)');
  },
  'mm.live.grow'(r, assert) {
    ok(r.res, assert);
    assert.equal(r.err, '', 'expression error');
    samplesAre(r.samples, [120, 100, 120, 120, 140, 140, 160], assert, 'grow');
  },
  'mm.live.integrate'(r, assert) {
    ok(r.res, assert);
    assert.equal(r.err, '', 'expression error');
    samplesAre(r.samples, [120, 120 + 100 * FD, 120 + 220 * FD, 120 + 340 * FD, 120 + 3680 * FD, 120 + 3800 * FD], assert, 'integrate');
  },
  'mm.live.replace'(r, assert) {
    ok(r.res2, assert);
    samplesAre(r.copier, [120, 100, 120], assert, 'copier after integrate');
    const rm = ok(r.removed, assert);
    assert.equal(rm.count, 1);
    assert.equal(r.exprAfter, '');
  },
  'mm.errors'(r, assert) {
    err(r.noMarkers, assert, 'NOT_FOUND');
    err(r.noCompMarkers, assert, 'NOT_FOUND');
    err(r.noSel, assert, 'NO_SELECTION');
  },
  // Stagger ------------------------------------------------------------------------------------
  'sg.layers.interval'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.items, 4);
    assert.equal(d.count, 3);
    startsAre(r.layers, { L1: 0, L2: 3 * FD, L3: 6 * FD, L4: 9 * FD }, assert);
  },
  'sg.layers.bottom.groups'(r, assert) {
    ok(r.res, assert);
    startsAre(r.layers, { L1: 5 * FD, L2: 5 * FD, L3: 0, L4: 0 }, assert);
  },
  'sg.layers.chain'(r, assert) {
    ok(r.res, assert);
    startsAre(r.layers, { L1: 0, L2: 0.8, L3: 1.6, L4: 2.4 }, assert);
  },
  'sg.layers.cti.backward'(r, assert) {
    ok(r.res, assert);
    startsAre(r.layers, { L1: 2, L2: 2 - 10 * FD, L3: 2 - 20 * FD }, assert);
  },
  'sg.layers.graph'(r, assert) {
    ok(r.res, assert);
    startsAre(r.layers, { L1: 0, L2: 10 * FD, L3: 20 * FD, L4: 30 * FD, L5: 40 * FD }, assert);
  },
  'sg.layers.workarea'(r, assert) {
    ok(r.res, assert);
    startsAre(r.layers, { L1: 1, L2: 2, L3: 3, L4: 4 }, assert);
  },
  'sg.layers.picked'(r, assert) {
    ok(r.res, assert);
    startsAre(r.layers, { L3: 0, L1: 4 * FD, L2: 8 * FD }, assert);
  },
  'sg.layers.random'(r, assert) {
    ok(r.res, assert);
    assert.deepEqual(r.second, r.first, 'same seed, same order');
    const frames = r.first.map((l) => Math.round(l.t / FD)).sort((a, b) => a - b);
    assert.deepEqual(frames, [0, 2, 4, 6, 8, 10]);
  },
  'sg.keys.layers'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.items, 3);
    keysAre(r.k1, [[0, 0], [10 * FD, 100]], assert);
    keysAre(r.k2, [[4 * FD, 0], [14 * FD, 100]], assert);
    keysAre(r.k3, [[8 * FD, 0], [18 * FD, 100]], assert);
    assert.ok(near(r.k2[1].inEase[0][1], 80), 'ease kept: ' + JSON.stringify(r.k2[1]));
    assert.deepEqual(r.sel, [2, 2, 2], 'moved keys stay selected');
    startsAre(r.layers, { K1: 0, K2: 0, K3: 0 }, assert);
  },
  'sg.keys.each'(r, assert) {
    ok(r.res, assert);
    keysAre(r.keys, [[0, 0], [3 * FD, 10], [6 * FD, 20], [9 * FD, 30]], assert);
  },
  'sg.keys.collision'(r, assert) {
    err(r.res, assert, 'INVALID_SELECTION');
    keysAre(r.keys, [[0, 0], [FD, 10], [5 * FD, 50]], assert);
  },
  'sg.errors'(r, assert) {
    err(r.one, assert, 'NO_SELECTION');
    err(r.keys, assert, 'NO_SELECTION');
  },
  // Easing and Key Clean ----------------------------------------------------------------------
  'ez.cubic.1d'(r, assert) {
    ok(r.res, assert);
    assert.ok(near(r.k1.outI, 42) && near(r.k1.outS, 0), 'k1 out ' + JSON.stringify(r.k1));
    assert.ok(near(r.k2.inI, 42) && near(r.k2.inS, 0), 'k2 in ' + JSON.stringify(r.k2));
    assert.ok(near(r.mid, 50, 0.01), 'mid ' + r.mid);
    const rd = ok(r.read, assert);
    assert.equal(rd.segment, true);
    const c = rd.values.curve;
    assert.ok(c && near(c.x1, 0.42) && near(c.y1, 0) && near(c.x2, 0.58) && near(c.y2, 1), 'read curve ' + JSON.stringify(c));
  },
  'ez.cubic.back'(r, assert) {
    ok(r.res, assert);
    assert.ok(near(r.k1.outS, (1.56 / 0.34) * 100, 0.01) && near(r.k1.outI, 34), 'k1 ' + JSON.stringify(r.k1));
    assert.ok(near(r.k2.inS, 0) && near(r.k2.inI, 36), 'k2 ' + JSON.stringify(r.k2));
    assert.ok(r.peak > 105, 'overshoots: peak ' + r.peak);
  },
  'ez.cubic.spatial'(r, assert) {
    ok(r.res, assert);
    assert.equal(r.k1.n, 1);
    assert.ok(near(r.k1.outS, 200, 0.05) && near(r.k1.outI, 50), 'k1 ' + JSON.stringify(r.k1));
    assert.ok(near(r.k2.inS, 200, 0.05) && near(r.k2.inI, 50), 'k2 ' + JSON.stringify(r.k2));
  },
  'ez.influence'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.count, 3);
    assert.ok(near(r.k1.outI, 60) && near(r.k1.outS, 0), 'k1 ' + JSON.stringify(r.k1));
    assert.ok(near(r.k2.inI, 75) && near(r.k2.outI, 60) && near(r.k2.inS, 0), 'k2 ' + JSON.stringify(r.k2));
    assert.ok(near(r.k3.inI, 75), 'k3 ' + JSON.stringify(r.k3));
  },
  'ez.in.everykey'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.count, 2);
    assert.equal(r.k1.outType, 6612, 'k1 untouched');
    assert.equal(r.k2.inType, 6613);
    assert.equal(r.k2.outType, 6612, 'k2 out side untouched');
    assert.ok(near(r.k2.inI, 33.333, 0.01) && near(r.k3.inI, 33.333, 0.01));
  },
  'ez.interp'(r, assert) {
    ok(r.res, assert);
    assert.equal(r.hold.outType, 6614, 'hold out');
    assert.equal(r.hold.inType, 6613, 'hold leaves the in side');
    assert.equal(r.lin.inType, 6612);
    assert.equal(r.lin.outType, 6612);
  },
  'ez.step'(r, assert) {
    const d = ok(r.res, assert);
    assert.deepEqual(r.after, [2, 3]);
    assert.equal(d.read.segment, true);
    ok(r.back, assert);
    assert.deepEqual(r.afterBack, [1, 2]);
    err(r.end, assert, 'NOT_FOUND');
  },
  'kc.line'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.count, 29);
    assert.equal(r.n, 2);
    assert.ok(near(r.mid, 150, 0.01));
  },
  'kc.sine'(r, assert) {
    const e = ok(r.exact, assert);
    // Only the key at the zero crossing lies exactly on the line between its neighbours.
    assert.equal(e.count, 1, 'exact removes only the inflection key');
    assert.equal(r.n0, 60);
    const d = ok(r.res, assert);
    assert.ok(d.count > 10 && r.n < 50, 'removed ' + d.count + ', left ' + r.n);
    assert.ok(r.worst <= 2.0001, 'worst deviation ' + r.worst);
  },
  'kc.hold'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.count, 1);
    assert.equal(r.n, 3);
    assert.ok(near(r.t2, 1), 'hold key kept');
  },
  'lay.toworld'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.points.length, r.expr.length);
    d.points.forEach((p, i) => assert.ok(closeVec(p, r.expr[i], 0.01), `point ${i}: Sahaj ${JSON.stringify(p)} vs After Effects ${JSON.stringify(r.expr[i])}`));
  },
  'lay.align.comp'(r, assert) {
    ok(r.res, assert);
    for (const n of ['A', 'B', 'C']) {
      assert.ok(near(r.after[n].x0, 0, 0.02), n + ' left edge ' + r.after[n].x0);
      assert.ok(near(r.after[n].x1 - r.after[n].x0, r.before[n].x1 - r.before[n].x0, 0.02), n + ' width changed');
      sameY(r.after[n], r.before[n], assert, n);
    }
  },
  'lay.align.group'(r, assert) {
    ok(r.res, assert);
    const right = Math.max(...['A', 'B', 'C'].map((n) => r.after[n].x1));
    const top = Math.min(...['A', 'B', 'C'].map((n) => r.after[n].y0));
    const bottom = Math.max(...['A', 'B', 'C'].map((n) => r.after[n].y1));
    assert.ok(near(right, r.W, 0.02), 'group right edge ' + right);
    assert.ok(near((top + bottom) / 2, r.H / 2, 0.02), 'group vertical centre');
    const dx = r.after.A.x0 - r.before.A.x0;
    const dy = r.after.A.y0 - r.before.A.y0;
    for (const n of ['B', 'C']) {
      assert.ok(near(r.after[n].x0 - r.before[n].x0, dx, 0.02) && near(r.after[n].y0 - r.before[n].y0, dy, 0.02), n + ' moved differently from A');
    }
  },
  'lay.align.selection'(r, assert) {
    ok(r.res, assert);
    ok(r.res2, assert);
    const names = ['A', 'B', 'C'];
    const mid = (Math.min(...names.map((n) => r.before[n].y0)) + Math.max(...names.map((n) => r.before[n].y1))) / 2;
    for (const n of names) {
      assert.ok(near(cy(r.mid[n]), mid, 0.02), n + ' vertical centre ' + cy(r.mid[n]) + ' != ' + mid);
      assert.ok(near(r.mid[n].x0, r.before[n].x0, 0.02), n + ' moved horizontally');
    }
    assert.deepEqual(r.after.B, r.mid.B, 'the key object (picked first) stays');
    for (const n of ['A', 'C']) assert.ok(near(r.after[n].y0, r.mid.B.y0, 0.02), n + ' top ' + r.after[n].y0 + ' != ' + r.mid.B.y0);
  },
  'lay.align.keys'(r, assert) {
    ok(r.r1, assert);
    ok(r.r2, assert);
    keysAre(r.ka, [[0, [200, 300]], [0.5, [100, 300]], [1, [600, 300]]], assert);
    // Every key shifts by the same amount (After Effects' value at 0.5 s is 400 to within 0.01 px).
    assert.equal(r.kb.length, 2);
    assert.ok(near(r.kb[0].v[0], -100, 0.01) && near(r.kb[1].v[0] - r.kb[0].v[0], 400, 1e-6), 'shifted keys ' + JSON.stringify(r.kb.map((k) => k.v)));
  },
  'lay.align.parented'(r, assert) {
    ok(r.r1, assert);
    ok(r.r2, assert);
    assert.ok(near(r.childOnly.K.x0, 0, 0.02), 'child left edge ' + r.childOnly.K.x0);
    sameY(r.childOnly.K, r.before.K, assert, 'K');
    assert.deepEqual(r.childOnly.P, r.before.P, 'the parent stays');
    assert.ok(near(r.both.P.x1, r.W, 0.02), 'parent right edge ' + r.both.P.x1);
    assert.ok(near(r.both.K.x1, r.W, 0.02), 'child right edge ' + r.both.K.x1 + ' (moved twice?)');
  },
  'lay.align.3d'(r, assert) {
    ok(r.res, assert);
    ok(r.res2, assert);
    assert.ok(near(r.front[0][2], -300) && near(r.front[1][2], -300), 'front z ' + JSON.stringify(r.front));
    assert.ok(near(r.front[2][0], 1300) && near(r.front[2][1], 500), '2D layer untouched');
    assert.ok(near(r.zero[0][2], 0) && near(r.zero[1][2], 0), 'z = 0: ' + JSON.stringify(r.zero));
  },
  'lay.distribute'(r, assert) {
    ok(r.res, assert);
    ok(r.res2, assert);
    ok(r.res3, assert);
    const lefts = ['D1', 'D2', 'D3', 'D4'].map((n) => r.gaps[n].x0);
    [50, 525, 1100, 1525].forEach((x, i) => assert.ok(near(lefts[i], x, 0.02), 'equal gaps: ' + JSON.stringify(lefts)));
    const centres = ['D1', 'D2', 'D3', 'D4'].map((n) => cx(r.centers[n]));
    [100, 400, 700, 1000].forEach((x, i) => assert.ok(near(centres[i], x, 0.02), 'centres 300 apart: ' + JSON.stringify(centres)));
    const tops = ['D1', 'D2', 'D3', 'D4'].map((n) => r.vertical[n].y0);
    [250, 360, 470, 580].forEach((y, i) => assert.ok(near(tops[i], y, 0.02), '10 px vertical gaps: ' + JSON.stringify(tops)));
  },
  'lay.arrange'(r, assert) {
    ok(r.res, assert);
    const names = ['G1', 'G2', 'G3', 'G4', 'G5'];
    const ox = Math.min(...names.map((n) => r.before[n].x0));
    const oy = Math.min(...names.map((n) => r.before[n].y0));
    const want = [[80, 50], [250, 50], [420, 50], [80, 170], [250, 170]];
    names.forEach((n, i) => {
      const c = [cx(r.after[n]), cy(r.after[n])];
      assert.ok(near(c[0], ox + want[i][0], 0.02) && near(c[1], oy + want[i][1], 0.02), n + ' centre ' + JSON.stringify(c) + ' != ' + JSON.stringify([ox + want[i][0], oy + want[i][1]]));
    });
  },
  'lay.arrange.live'(r, assert) {
    ok(r.r1, assert);
    ok(r.r2, assert);
    ok(r.r3, assert);
    for (const n of ['G1', 'G2', 'G3', 'G4', 'G5']) {
      for (const k of ['x0', 'y0', 'x1', 'y1']) assert.ok(near(r.live[n][k], r.once[n][k], 0.02), n + ' live ' + JSON.stringify(r.live[n]) + ' != once ' + JSON.stringify(r.once[n]));
    }
    const names = ['G1', 'G2', 'G3', 'G4', 'G5'];
    const left = Math.min(...names.map((n) => r.once[n].x0));
    const right = Math.max(...names.map((n) => r.once[n].x1));
    assert.ok(near((left + right) / 2, r.W / 2, 0.02), 'grid centred in the comp');
  },
  'lay.anchor.center'(r, assert) {
    ok(r.res, assert);
    assert.ok(closeVec(r.anchor, [100, 50], 0.001), 'anchor ' + JSON.stringify(r.anchor));
    cornersAre(r.after, r.before, assert, 'A');
  },
  'lay.anchor.rotlock'(r, assert) {
    ok(r.r1, assert);
    ok(r.r2, assert);
    assert.ok(closeVec(r.a1, [0, 0], 0.001), 'rotation lock: the layer\'s own top-left ' + JSON.stringify(r.a1));
    assert.ok(closeVec(r.a2world, [r.aabb.x0, r.aabb.y0], 0.02), 'upright bounds top-left ' + JSON.stringify(r.a2world) + ' vs ' + JSON.stringify(r.aabb));
    cornersAre(r.after.R1, r.before.R1, assert, 'R1');
    cornersAre(r.after.R2, r.before.R2, assert, 'R2');
  },
  'lay.anchor.animated'(r, assert) {
    ok(r.res, assert);
    assert.equal(r.keys, 2);
    assert.ok(closeVec(r.anchor, [0, 0], 0.001), 'anchor ' + JSON.stringify(r.anchor));
    cornersAre(r.after[0], r.before[0], assert, 't=0');
    cornersAre(r.after[1], r.before[1], assert, 't=1');
  },
  'lay.anchor.first'(r, assert) {
    ok(r.res, assert);
    assert.deepEqual(r.qAnchor, r.qAnchorBefore, 'the first picked layer keeps its anchor');
    assert.ok(closeVec(r.p, r.q, 0.02) && closeVec(r.r, r.q, 0.02), 'anchors meet: ' + JSON.stringify([r.p, r.q, r.r]));
    cornersAre(r.after.P, r.before.P, assert, 'P');
    cornersAre(r.after.R, r.before.R, assert, 'R');
  },
  'lay.anchor.masks'(r, assert) {
    ok(r.r1, assert);
    ok(r.r2, assert);
    assert.ok(closeVec(r.m, [150, 100], 0.001), 'mask centre ' + JSON.stringify(r.m));
    assert.ok(closeVec(r.n, [100, 100], 0.001), 'without masks ' + JSON.stringify(r.n));
  },
  'lay.flip'(r, assert) {
    ok(r.res, assert);
    const c = cx(cornersBox(r.before));
    cornersAre(r.after, r.before.map((p) => [2 * c - p[0], p[1]]), assert, 'mirrored');
    assert.ok(near(r.rot, -30), 'rotation ' + r.rot);
    assert.ok(near(r.scale[0], -120) && near(r.scale[1], 90), 'scale ' + JSON.stringify(r.scale));
  },
  'lay.flip.3d'(r, assert) {
    ok(r.r1, assert);
    ok(r.r2, assert);
    const fx = cx(cornersBox(r.before.F3));
    cornersAre(r.after.F3, r.before.F3.map((p) => [2 * fx - p[0], p[1], p[2]]), assert, 'F3 mirrored');
    const gy = cy(cornersBox(r.before.G3));
    cornersAre(r.after.G3, r.before.G3.map((p) => [p[0], 2 * gy - p[1], p[2]]), assert, 'G3 mirrored');
  },
  'lay.flip.group'(r, assert) {
    ok(r.res, assert);
    const c = (Math.min(r.before.A.x0, r.before.B.x0) + Math.max(r.before.A.x1, r.before.B.x1)) / 2;
    for (const n of ['A', 'B']) {
      assert.ok(near(r.after[n].x0, 2 * c - r.before[n].x1, 0.02) && near(r.after[n].x1, 2 * c - r.before[n].x0, 0.02), n + ' mirrored about the group: ' + JSON.stringify([r.before[n], r.after[n]]));
      sameY(r.after[n], r.before[n], assert, n);
    }
    assert.ok(near(r.sa[0], -100) && near(r.sb[0], -100) && near(r.rb, -10));
  },
  'lay.flip.keys'(r, assert) {
    ok(r.res, assert);
    keysAre(r.keys, [[0, 0], [1, -90], [2, -180]], assert);
    assert.deepEqual(r.keys[0].outEase, [[-50, 40]], 'out speed mirrored');
    assert.deepEqual(r.keys[1].inEase, [[-30, 60]], 'in speed mirrored');
    assert.equal(r.keys[1].inType, 6613);
    assert.equal(r.keys[1].outType, 6612, 'a linear side stays linear');
    assert.equal(r.keys[2].inType, 6612);
    assert.ok(near(r.scale[0], 100) && near(r.scale[1], -100), 'scale ' + JSON.stringify(r.scale));
  },
  grids(r, assert) {
    assert.equal(ok(r.r0, assert).count, 0, 'live update without a grid adds nothing');
    assert.deepEqual(r.none, []);
    ok(r.r1, assert);
    assert.equal(r.first.length, 1);
    assert.deepEqual(r.first[0], { index: 1, guide: true, locked: true, groups: 3 });
    assert.equal(r.sel, true, 'the user selection is kept');
    ok(r.r2, assert);
    assert.equal(r.second.length, 1);
    assert.equal(r.second[0].groups, 1);
    assert.equal(ok(r.r3, assert).count, 1);
    assert.deepEqual(r.gone, []);
    assert.equal(r.n, 1);
  },
  'lay.errors'(r, assert) {
    err(r.e1, assert, 'NO_SELECTION');
    err(r.e2, assert, 'NO_SELECTION');
    err(r.e3, assert, 'INVALID_ARGS');
    err(r.e4, assert, 'NO_SELECTION');
  },
  'col.apply.shape'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 1);
    rgbIs(r.a1.f, [1, 0, 0], 'auto colors the fill', assert);
    rgbIs(r.a1.s, [0, 0, 0], 'auto leaves the stroke', assert);
    rgbIs(r.a2.f, [1, 0, 0], 'stroke target leaves the fill', assert);
    rgbIs(r.a2.s, [0, 1, 0], 'stroke target', assert);
    assert.equal(ok(r.r3, assert).count, 2);
    rgbIs(r.a3.f, [0, 0, 1], 'both: fill', assert);
    rgbIs(r.a3.s, [0, 0, 1], 'both: stroke', assert);
    ok(r.r4, assert);
    rgbIs(r.o, [1, 1, 0], 'auto on a stroke-only shape colors the stroke', assert);
    ok(r.r5, assert);
    assert.equal(r.kKeys.length, 3, 'a key added at the playhead: ' + JSON.stringify(r.kKeys));
    assert.ok(near(r.kKeys[1].t, 1));
    rgbIs(r.kKeys[1].v, [1, 0, 0], 'new key', assert);
  },
  'col.apply.text'(r, assert) {
    ok(r.r1, assert);
    rgbIs(r.a1.fill, [1, 0, 0], 'text fill', assert);
    assert.equal(r.a1.stroke, null, 'no stroke added by a fill');
    ok(r.r2, assert);
    rgbIs(r.a2.fill, [1, 0, 0], 'stroke leaves the fill', assert);
    rgbIs(r.a2.stroke, [0, 0, 1], 'text stroke', assert);
    ok(r.r3, assert);
    rgbIs(r.keys[0], [0, 1, 0], 'Source Text key 1', assert);
    rgbIs(r.keys[1], [0, 1, 0], 'Source Text key 2', assert);
    assert.deepEqual(r.texts, ['Hello', 'Bye'], 'the words stay');
    assert.equal(r.anim, null, 'a plain color adds no animator');
  },
  'col.apply.solid'(r, assert) {
    const d = ok(r.r1, assert);
    assert.equal(d.count, 2, 'the null is skipped');
    rgbIs(r.a, [1, 0.5, 0], 'fill effect A', assert);
    rgbIs(r.b, [1, 0.5, 0], 'fill effect B', assert);
    rgbIs(r.src, [0.2, 0.5, 0.8], 'the solid itself is untouched', assert);
    assert.equal(r.nfx, 0, 'no effect on the null');
    assert.equal(r.selProps, 0, 'added effects are not left selected');
    assert.deepEqual(r.sel, ['A', 'B', 'N'], 'the layer selection stays');
  },
  'col.link'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 3);
    rgbIs(r.before.s, [0, 1, 0], 'shape follows the swatch', assert);
    rgbIs(r.before.stroke, [0, 0, 0], 'stroke untouched', assert);
    rgbIs(r.before.a, [0, 1, 0], 'solid follows the swatch', assert);
    assert.ok(r.before.t && r.before.t.linked && r.before.t.selectors === 1, 'text animator: ' + JSON.stringify(r.before.t));
    rgbIs(r.before.t.v, [0, 1, 0], 'text follows the swatch', assert);
    assert.ok(/comp\("Sahaj Palettes"\)\.layer\("P:p1"\)\.effect\("S:s2"\)/.test(r.before.expr), r.before.expr);
    assert.equal(r.before.err, '', 'expression runs');
    assert.equal(ok(r.r2, assert).count, 1);
    rgbIs(r.after.s, [1, 1, 0], 'shape updates with the palette', assert);
    rgbIs(r.after.t.v, [1, 1, 0], 'text updates with the palette', assert);
    rgbIs(r.after.a, [1, 1, 0], 'solid updates with the palette', assert);
    assert.deepEqual([r.info.layers, r.info.name, r.info.fx, r.info.fx1, r.info.folder], [1, 'P:p1', 3, 'S:s1', 'Sahaj']);
    rgbIs(r.info.textDoc.fill, [1, 1, 1], 'the text keeps its own fill under the animator', assert);
    assert.equal(ok(r.r3, assert).count, 0, 'nothing to update');
    assert.equal(ok(r.r4, assert).count, 0, 'palette not in the project');
    assert.equal(ok(r.r5, assert).count, 1, 'new swatch');
    assert.equal(r.fxAfter, 4);
  },
  'col.unlink'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 2);
    assert.equal(ok(r.r2, assert).count, 0);
    rgbIs(r.s, [0, 0, 1], 'shape keeps the color', assert);
    assert.equal(r.sExpr, '');
    assert.equal(r.t.linked, false);
    rgbIs(r.t.v, [0, 0, 1], 'text keeps the color', assert);
  },
  'col.props'(r, assert) {
    assert.ok(r.n1 >= 1);
    assert.equal(ok(r.r1, assert).count, 1, 'only the selected fill');
    rgbIs(r.a1.f2, [1, 0, 0], 'selected fill', assert);
    rgbIs(r.a1.f1, [0.5, 0.5, 0.5], 'other fill', assert);
    rgbIs(r.a1.s1, [0, 0, 0], 'stroke 1', assert);
    rgbIs(r.a1.s2, [0, 0, 0], 'stroke 2', assert);
    assert.equal(ok(r.r2, assert).count, 2, 'a selected group colors what is inside');
    rgbIs(r.a2.f1, [0, 0, 1], 'group 1 fill', assert);
    rgbIs(r.a2.s1, [0, 0, 1], 'group 1 stroke', assert);
    rgbIs(r.a2.f2, [1, 0, 0], 'group 2 fill', assert);
    rgbIs(r.a2.s2, [0, 0, 0], 'group 2 stroke', assert);
  },
  'col.extract'(r, assert) {
    const all = ok(r.r1, assert).colors;
    assert.equal(all.length, 4, 'four visible colors: ' + JSON.stringify(all));
    for (const c of [[1, 0, 0], [0, 0, 1], [1, 1, 1], [0.2, 0.5, 0.8]]) assert.ok(hasColor(all, c), JSON.stringify(c) + ' in ' + JSON.stringify(all));
    assert.ok(!hasColor(all, [0, 1, 0]), 'a hidden fill is not extracted');
    const sel = ok(r.r2, assert).colors;
    assert.equal(sel.length, 2, JSON.stringify(sel));
  },
  'col.replace'(r, assert) {
    const d = JSON.parse(r.r1);
    assert.equal(d.ok, true, r.r1);
    assert.equal(d.data.count, 5, r.r1);
    assert.ok(d.warnings && d.warnings.length === 1, 'linked color warning: ' + r.r1);
    rgbIs(r.s, [0, 1, 0], 'fill', assert);
    rgbIs(r.stroke, [0, 0, 0], 'stroke untouched', assert);
    rgbIs(r.k[0], [0, 1, 0], 'matching key', assert);
    rgbIs(r.k[1], [0, 0, 1], 'other key', assert);
    rgbIs(r.t.fill, [0, 1, 0], 'text', assert);
    rgbIs(r.a, [0, 1, 0], 'solid', assert);
    assert.equal(r.lExpr, true, 'link kept');
    rgbIs(r.l, [1, 0, 0], 'linked color still follows its palette', assert);
    rgbIs(r.n, [0, 1, 0], 'within tolerance', assert);
    rgbIs(r.f, [0.8, 0, 0], 'outside tolerance', assert);
  },
  'col.adjust'(r, assert) {
    const d = JSON.parse(r.r1);
    assert.equal(d.ok, true, r.r1);
    assert.equal(d.data.count, 3, r.r1);
    assert.ok(d.warnings && d.warnings.length === 1, 'linked color warning: ' + r.r1);
    rgbIs(r.a1.s, [0, 1, 0], 'hue +120', assert);
    rgbIs(r.a1.k[0], [0, 1, 0], 'key 1', assert);
    rgbIs(r.a1.k[1], [1, 0, 0], 'key 2 (blue + 120)', assert);
    rgbIs(r.a1.t.fill, [0, 1, 0], 'text', assert);
    rgbIs(r.a1.l, [1, 0, 0], 'linked color untouched', assert);
    ok(r.r2, assert);
    rgbIs(r.s2, [0, 0.5, 0], 'brightness -50%', assert);
  },
  'col.swap'(r, assert) {
    ok(r.r1, assert);
    rgbIs(r.a1.a, [0, 0, 1], 'A', assert);
    rgbIs(r.a1.b, [1, 0, 0], 'B', assert);
    err(r.e1, assert, 'INVALID_SELECTION');
    err(r.e2, assert, 'INVALID_SELECTION');
    ok(r.r2, assert);
    rgbIs(r.c, [0.5, 0.5, 0.5], 'C takes the plain color', assert);
    assert.equal(r.cExpr, false);
    rgbIs(r.d, [1, 0, 0], 'D takes the link', assert);
    assert.equal(r.dExpr, true);
  },
  'col.randomize'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 8);
    const pal = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    r.out.forEach((c, i) => assert.ok(hasColor(pal, c), `R${i} ${JSON.stringify(c)} is from the palette`));
    for (let i = 1; i < r.out.length; i++) assert.ok(!hasColor([r.out[i - 1]], r.out[i]), 'neighbours differ: ' + JSON.stringify(r.out));
    assert.ok(new Set(r.out.map((c) => c.slice(0, 3).join())).size > 1);
    ok(r.r2, assert);
    assert.equal(r.linked, 8);
  },
  'col.cycle'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 2);
    rgbIs(r.a1[0], [0, 1, 0], 'A red -> green', assert);
    rgbIs(r.a1[1], [1, 0, 0], 'B blue -> red (wraps)', assert);
    ok(r.r2, assert);
    rgbIs(r.a2[0], [1, 0, 0], 'A back', assert);
    rgbIs(r.a2[1], [0, 0, 1], 'B back', assert);
    err(r.e1, assert, 'NOT_FOUND');
  },
  'col.retarget'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 3);
    rgbIs(r.a1[0], [1, 0x88 / 255, 0], 'by order: 1st', assert);
    rgbIs(r.a1[1], [1, 0xee / 255, 0], 'by order: 2nd', assert);
    rgbIs(r.a1[2], [0x66 / 255, 0x33 / 255, 0], 'by order: 3rd', assert);
    assert.equal(ok(r.r2, assert).count, 3);
    rgbIs(r.a2[0], [1, 0, 0], 'nearest: orange -> red', assert);
    rgbIs(r.a2[1], [0, 1, 0], 'nearest: yellow -> green', assert);
    rgbIs(r.a2[2], [1, 0, 0], 'nearest: brown -> red', assert);
    assert.equal(ok(r.r3, assert).count, 0, 'already on that palette');
  },
  'col.select'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 2);
    assert.deepEqual(r.sel1, ['A', 'B']);
    assert.equal(ok(r.r2, assert).count, 3);
    assert.deepEqual(r.sel2, ['A', 'B', 'C']);
    assert.equal(ok(r.r3, assert).count, 0);
  },
  'col.errors'(r, assert) {
    err(r.e1, assert, 'NO_SELECTION');
    err(r.e2, assert, 'INVALID_ARGS');
    err(r.e3, assert, 'NOT_FOUND');
    err(r.e4, assert, 'INVALID_ARGS');
    err(r.e5, assert, 'NO_SELECTION');
    assert.equal(r.palettes, false, 'failed calls leave no palette comp');
  },
  'prj.sort'(r, assert) {
    const dry = ok(r.dry, assert);
    assert.equal(dry.moved, 5, 'dry run counts: ' + r.dry);
    assert.equal(dry.created, 0, 'a dry run makes no folders');
    assert.equal(r.afterDry, 'Stuff', 'a dry run moves nothing');
    const r1 = ok(r.r1, assert);
    assert.equal(r1.moved, 5, r.r1);
    assert.equal(r1.created, 5, 'Comps, Missing, Assets, Images, Old: ' + r.r1);
    assert.deepEqual(r.where, { comp: 'Comps', c2: 'Comps', keep: 'Stuff', ph: 'Missing', solid: 'Solids', img: 'Assets/Images', spare: 'Assets/Images', empty: 'Old', stuff: '' });
    assert.deepEqual(r.labels, { comp: 15, img: 5, ph: 1 });
    const r2 = ok(r.r2, assert);
    assert.equal(r2.moved + r2.created + r2.removed, 0, 'second run changes nothing: ' + r.r2);
    assert.equal(ok(r.r3, assert).removed, 2, 'unused: the spare image and the placeholder: ' + r.r3);
  },
  'prj.rename'(r, assert) {
    const dry = ok(r.dry, assert);
    assert.deepEqual(dry.preview, [{ from: 'Alpha', to: 'Alpha-01' }, { from: 'Beta', to: 'Beta-02' }, { from: 'Gamma', to: 'Gamma-03' }], 'numbered in pick order');
    assert.deepEqual(r.namesDry, ['Ref', 'Gamma', 'Beta', 'Alpha'], 'a dry run renames nothing');
    assert.equal(ok(r.r1, assert).count, 3);
    assert.deepEqual(r.names1, ['Ref', 'Gamma-03', 'Beta-02', 'Alpha-01']);
    assert.ok(r.expr.indexOf('thisComp.layer("Beta-02")') >= 0, 'expression follows the rename: ' + r.expr);
    assert.equal(r.exprError, '');
    ok(r.r2, assert);
    assert.deepEqual(r.names2, ['Ref', 'Gamma_3', 'Beta_2', 'Alpha_1'], 'regex with a group');
    ok(r.r3, assert);
    assert.deepEqual(r.names3, ['Ref', 'GAMMA_3 3', 'BETA_2 2', 'ALPHA_1 1'], '[upper] and [index#<]');
    ok(r.r4, assert);
    assert.equal(r.names4[3], '$1 cost_1 1', 'a literal replacement keeps "$1"');
    assert.equal(ok(r.r5, assert).count, 1);
    assert.equal(r.shot, 'Shot v2', 'project items, [index=2]');
    assert.equal(r.exprItems, `comp('Shot v2').duration + comp("PRJ rename").layer("Ref").index`, 'a renamed composition is followed (quote style kept)');
    assert.ok(ok(r.r6, assert).summary.indexOf('Updated 1 expression') >= 0, r.r6);
    assert.equal(r.exprCross, `comp('Shot v2').duration + comp("PRJ rename").layer("Control").index`, 'a layer renamed in another composition is followed');
    assert.equal(r.holderLocked, true, 'a locked layer is relocked');
  },
  'prj.reverse'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 4);
    assert.deepEqual(r.names1, ['L1', 'L5', 'L2', 'L3', 'L4', 'L6'], 'selected layers swap places; L5 and L3 stay');
    assert.deepEqual(r.sel1, ['L1', 'L2', 'L4', 'L6'], 'selection kept');
    err(r.e1, assert, 'NO_SELECTION');
  },
  'prj.grab'(r, assert) {
    assert.deepEqual(r.before, ['C', 'B', 'A'], 'all three layers selected before grabbing');
    const d = JSON.parse(r.r1);
    assert.equal(d.ok, true, r.r1);
    assert.equal(d.data.count, 5, 'A: 2, B: 2, C: position only: ' + r.r1);
    assert.ok(d.warnings && d.warnings.length === 1, 'missing effect on C: ' + r.r1);
    assert.deepEqual(r.s1, { bPos: true, cPos: true, bFill: true, aPos: true });
    assert.equal(ok(r.r2, assert).count, 1, r.r2);
    assert.equal(r.s2.bScale, true);
    assert.equal(r.s2.cScale, false);
  },
  'prj.trash'(r, assert) {
    const dry = ok(r.dry, assert);
    assert.equal(dry.effects, 1, 'the disabled blur: ' + r.dry);
    assert.equal(dry.expressions, 1, 'the linked opacity: ' + r.dry);
    assert.equal(r.fxDry, 2, 'a dry run removes nothing');
    ok(r.r1, assert);
    assert.equal(r.s1.fx, 1);
    assert.equal(r.s1.fx1, 'ADBE Fill');
    assert.equal(r.s1.opExpr, '');
    assert.ok(near(r.s1.op, 50), 'baked opacity: ' + r.s1.op);
    assert.equal(r.s1.rotExpr, 'time * 10', 'unlinked expression kept');
    const r2 = ok(r.r2, assert);
    assert.equal(r2.effects, 1);
    assert.equal(r2.expressions, 2);
    assert.equal(r.s2.fx, 0);
    assert.ok(near(r.s2.rot, 20), 'rotation baked at 2 s: ' + r.s2.rot);
    assert.equal(r.s2.rotExpr, '');
    assert.ok(near(r.s2.scale[0], 50) && near(r.s2.scale[1], 50), 'scale baked: ' + r.s2.scale);
    err(r.e1, assert, 'INVALID_ARGS');
  },
  'prj.settings'(r, assert) {
    ok(r.r1, assert);
    assert.deepEqual([r.s1.w, r.s1.h, r.s1.fps, r.s1.dur], [1080, 1080, 25, 5]);
    assert.ok(near(r.s1.a[0], 540) && near(r.s1.a[1], 540), 'centered content moved by half the width change: ' + r.s1.a);
    assert.ok(near(r.s1.bk[0][0], -320) && near(r.s1.bk[1][0], -220) && near(r.s1.bk[0][1], 100), 'keys moved too: ' + JSON.stringify(r.s1.bk));
    assert.deepEqual(r.s1.child, r.s1.childBefore, 'parented layers follow their parent');
    assert.ok(r.s1.wa[1] <= 5 + 1e-3, 'work area inside the new duration: ' + r.s1.wa);
    ok(r.r2, assert);
    assert.deepEqual(r.s2, { name: 'New One', w: 1280, h: 720, fps: 24, dur: 3 });
    err(r.e1, assert, 'INVALID_ARGS');
    assert.equal(ok(r.info, assert).name, 'New One');
  },
  'prj.crop'(r, assert) {
    ok(r.r, assert);
    assert.deepEqual([r.w, r.h], [520, 420], 'union of A and B plus 10 px');
    assert.ok(near(r.a[0], 110) && near(r.a[1], 110), 'A: ' + r.a);
    assert.ok(near(r.b[0], 410) && near(r.b[1], 310), 'B: ' + r.b);
    assert.ok(near(r.c[0], 770) && near(r.c[1], 350), 'unselected layers move with the frame: ' + r.c);
  },
  'prj.decompose'(r, assert) {
    assert.equal(ok(r.r, assert).count, 2, r.r);
    assert.deepEqual(r.names, ['Inner (decomposed)', 'Y', 'X']);
    assert.equal(r.innerLeft, 0, 'the unused composition was removed');
    assert.ok(near(r.nul.pos[0], 500) && near(r.nul.pos[1], 400), 'null at the precomp position: ' + r.nul.pos);
    assert.ok(near(r.nul.scale[0], 200), 'null scale: ' + r.nul.scale);
    assert.ok(near(r.nul.anchor[0], 200) && near(r.nul.anchor[1], 150), 'null anchor = precomp anchor: ' + r.nul.anchor);
    assert.equal(r.xParent, 'Inner (decomposed)');
    assert.equal(r.yParent, 'X', 'parenting inside the precomp kept');
    assert.deepEqual(r.times, { xStart: 2, xIn: 2, xOut: 7, yStart: 3, yIn: 3, yOut: 7 });
    assert.ok(near(r.xWorld[0], 300, 0.05) && near(r.xWorld[1], 300, 0.05), 'X lands where the precomp showed it: ' + r.xWorld);
    assert.ok(near(r.yWorld[0], 500, 0.05) && near(r.yWorld[1], 400, 0.05), 'Y too: ' + r.yWorld);
    assert.ok(near(r.xOpacity, 50), 'precomp opacity carried by expression: ' + r.xOpacity);
    assert.equal(r.xFx, 1);
    assert.equal(r.yFx, 1);
  },
  'prj.copy'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 3, r.r1);
    assert.deepEqual(r.s1.made, [true, true, true]);
    assert.equal(r.s1.leafCopies, 1, 'a composition used twice is copied once');
    assert.equal(r.s1.mcSrc, 'Mid_copy');
    assert.deepEqual(r.s1.midcSrcs, ['Leaf_copy', 'Leaf_copy']);
    assert.equal(r.s1.expr, 'comp("Leaf_copy").layer("Dot").transform.opacity');
    assert.equal(r.s1.origExpr, 'comp("Leaf").layer("Dot").transform.opacity', 'the original is untouched');
    assert.equal(r.s1.folder, 'Copies');
    assert.equal(r.s1.origSrc, 'Mid');
    assert.equal(ok(r.r2, assert).count, 2, r.r2);
    assert.deepEqual(r.s2, { src: 'Mid v2', leaf: true });
  },
  'prj.workarea'(r, assert) {
    ok(r.r1, assert);
    assert.deepEqual(r.w1, [1, 6], 'layers');
    ok(r.r2, assert);
    assert.ok(near(r.w2[0], 2.5) && near(r.w2[1], 5 + FD), 'keys: ' + r.w2);
    ok(r.r3, assert);
    assert.ok(near(r.w3[0], 2.5) && near(r.w3[1], 2.5 + FD), 'selected keys: ' + r.w3);
    ok(r.r4, assert);
    assert.deepEqual(r.w4, [0, 10]);
    err(r.e1, assert, 'NOT_FOUND');
  },
  'prj.trimcomp'(r, assert) {
    ok(r.r, assert);
    assert.ok(near(r.dur, 4), 'duration: ' + r.dur);
    assert.deepEqual(r.wa, [0, 4]);
    assert.deepEqual(r.keys, [1, 3], 'keys moved with the layer');
    assert.equal(r.aStart, -2);
    assert.equal(r.markers, 1, 'the marker before the cut is removed');
    assert.ok(near(r.marker1, 1.5), 'marker moved: ' + r.marker1);
    assert.deepEqual(r.plBefore, [1, 1, 11]);
    assert.deepEqual(r.pl, [3, 3, 7], 'the precomp layer outside keeps showing the same frames');
    // Remap 0 s -> 0, 10 s -> 10 over [2, 6] cut: the kept frames (now 0-4) still play from 2 s to 6 s.
    assert.deepEqual(r.trBefore, [0, 10]);
    assert.equal(r.trKeys, 2, 'keys where the remap crosses the cut');
    assert.deepEqual(r.trTimes, [2, 6], 'time remap keys at the crossings: ' + r.trTimes);
    assert.deepEqual(r.tr, [0, 4], 'time remap values: ' + r.tr);
    const d = JSON.parse(r.r);
    assert.ok(d.warnings && d.warnings.length === 1, 'only the marker warning: ' + r.r);
  },
  'prj.trimcomp.layers'(r, assert) {
    ok(r.r, assert);
    assert.ok(near(r.dur, 16), 'from -1 s to 15 s: ' + r.dur);
    assert.equal(r.a, 0);
    assert.equal(r.b, 6);
    assert.ok(near(r.marker, 3), 'marker: ' + r.marker);
  },
  'prj.trimlayers'(r, assert) {
    assert.equal(ok(r.r1, assert).count, 1, r.r1);
    assert.ok(near(r.s1[0], 2) && near(r.s1[1], 6 + FD), 'A trimmed to its keys: ' + r.s1);
    assert.deepEqual([r.s1[2], r.s1[3]], [0, 10], 'B (no keys) unchanged');
    assert.equal(ok(r.r2, assert).count, 2, r.r2);
    assert.ok(near(r.s2[0], 2) && near(r.s2[1], 4), 'out point only: ' + r.s2);
    assert.ok(near(r.s2[2], 0) && near(r.s2[3], 4), 'B: ' + r.s2);
    err(r.e1, assert, 'INVALID_ARGS');
  },
  'prj.step'(r, assert) {
    ok(r.r1, assert);
    assert.ok(near(r.t1, 1 + 5 * FD), 'playhead: ' + r.t1);
    assert.equal(r.t2, 0, 'clamped at the start');
    assert.ok(near(r.w3[0], 1.5) && near(r.w3[1], 3), 'start handle: ' + r.w3);
    assert.ok(near(r.w4[0], 1.5) && near(r.w4[1], 4), 'end handle: ' + r.w4);
    assert.ok(near(r.w5[0], 7.5) && near(r.w5[1], 10), 'whole work area, stopped at the end: ' + r.w5);
    assert.ok(near(r.w6[0], 7.5) && near(r.w6[1], 7.5 + FD), 'at least one frame: ' + r.w6);
  },
  'prj.focus'(r, assert) {
    const l1 = ok(r.l1, assert);
    assert.equal(l1.data, '');
    assert.equal(l1.comp.name, 'PRJ focus');
    assert.equal(l1.comp.hideShy, false);
    assert.deepEqual(l1.layers.map((l) => [l.name, l.kind, l.selected, l.locked]), [['Cam', 'camera', false, false], ['C', 'av', false, true], ['B', 'av', false, false], ['A', 'av', true, false]]);
    assert.equal(ok(r.r1, assert).count, 3);
    assert.deepEqual(r.s1, { b: [false, true], c: [false, true, true], cam: [true, true], a: [true, false], hide: true, sel: ['B', 'A'] });
    assert.equal(ok(r.l2, assert).data, r.data, 'focus data saved in the project');
    const d2 = JSON.parse(r.r2);
    assert.equal(d2.ok, true, r.r2);
    assert.equal(d2.data.count, 1);
    assert.ok(d2.warnings && d2.warnings.length === 1, 'missing layer warning: ' + r.r2);
    assert.deepEqual(r.s2, { aLabel: 3, aLocked: true });
    ok(r.r3, assert);
    assert.equal(ok(r.l3, assert).data, '', 'focus data cleared');
    assert.equal(r.hide3, false);
  },
  'prj.errors'(r, assert) {
    for (const k of ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e11']) err(r[k], assert, 'NO_SELECTION');
    err(r.e8, assert, 'INVALID_ARGS');
    err(r.e9, assert, 'INVALID_ARGS');
    err(r.e10, assert, 'NOT_FOUND');
  },
  // ---- Vertex Nulls ----
  'vn.basic'(r, assert) {
    const d = ok(r.res, assert);
    assert.deepEqual([d.paths, d.nulls, d.count], [1, 4, 4]);
    vertsAre(r.after, r.before, assert, 'no jump');
    assert.deepEqual(
      r.layers.map((l) => l.name),
      [1, 2, 3, 4].map((k) => 'Blob' + DOT + 'Point ' + k).concat('Blob'),
    );
    r.layers.slice(0, 4).forEach((l, i) => {
      assert.ok(l.isNull && l.parent === 'Blob' && l.selected && !l.threeD, JSON.stringify(l));
      assert.ok(near(l.inPoint, 1) && near(l.outPoint, 8), 'in/out ' + JSON.stringify(l));
      assert.ok(closeVec(l.pos, r.before[i], 1e-3), `null ${i + 1} at ${JSON.stringify(l.pos)}, its point at ${JSON.stringify(r.before[i])}`);
      assert.ok(closeVec(l.anchor, [15, 15]), 'anchor ' + JSON.stringify(l.anchor));
      assert.equal(l.w, 30);
    });
    assert.equal(r.layers[4].selected, false, 'the shape layer is deselected');
    assert.ok(r.expr.indexOf('// Sahaj Vertex Nulls') === 0, r.expr);
    vertsAre(r.moved, [r.before[0], [300, 200], r.before[2], r.before[3]], assert, 'moved');
    assert.equal(r.solids, 1, 'one shared solid');
  },
  'vn.groups'(r, assert) {
    const d = ok(r.res, assert);
    assert.deepEqual([d.paths, d.nulls], [1, 5]);
    vertsAre(r.after, r.before, assert, 'no jump');
    r.reach.forEach((q, k) => assert.ok(closeVec(q, [3000, 2500], 0.01), `point ${k + 1} drawn at ${JSON.stringify(q)}, its null at [3000, 2500]`));
  },
  'vn.mask3d'(r, assert) {
    const d = ok(r.res, assert);
    assert.deepEqual([d.paths, d.nulls], [1, 4]);
    vertsAre(r.after, r.before, assert, 'no jump');
    assert.ok(r.threeD.every(Boolean), 'the nulls of a 3D layer are 3D');
    r.worldNull.forEach((w, i) => assert.ok(closeVec(w, r.worldPoint[i], 0.01), `null ${i + 1} at ${JSON.stringify(w)} in the world, its point at ${JSON.stringify(r.worldPoint[i])}`));
    vertsAre(r.moved, [r.before[0], r.before[1], [320, 280], r.before[3]], assert, 'moved');
  },
  'vn.skips'(r, assert) {
    err(r.e1, assert, 'NO_SELECTION');
    assert.match(err(r.e2, assert, 'UNSUPPORTED').message, /Bezier/);
    assert.match(err(r.e3, assert, 'NOT_FOUND').message, /own expression/);
    assert.equal(ok(r.ok1, assert).nulls, 3);
    assert.match(err(r.e4, assert, 'NOT_FOUND').message, /already follows/);
    err(r.e5, assert, 'NOT_FOUND');
    err(r.e6, assert, 'NOT_FOUND');
    const w = JSON.parse(r.w1);
    assert.equal(w.ok, true, r.w1);
    assert.equal(w.data.nulls, 3);
    assert.ok(w.warnings && w.warnings.some((x) => /parametric/.test(x) && /Convert To Bezier Path/.test(x)), r.w1);
  },
  'vn.names'(r, assert) {
    const d = ok(r.res, assert);
    assert.deepEqual([d.paths, d.nulls], [2, 6]);
    assert.deepEqual(r.names, [
      ...[1, 2, 3].map((k) => 'Blob' + DOT + 'Path 1 (2)' + DOT + 'Point ' + k),
      ...[1, 2, 3].map((k) => 'Blob' + DOT + 'Path 2' + DOT + 'Point ' + k),
    ]);
    ok(r.rn, assert);
    assert.ok(r.renamed, 'the expression names the renamed null');
    assert.ok(closeVec(r.tip, [500, 400], 0.01), 'renamed null still moves its point: ' + JSON.stringify(r.tip));
  },
  'vn.select'(r, assert) {
    const d = ok(r.res, assert);
    assert.deepEqual([d.paths, d.nulls], [1, 3]);
    assert.deepEqual(r.names, [1, 2, 3].map((k) => 'Blob' + DOT + 'Point ' + k));
    assert.equal(r.left, '', 'the unselected group is left alone');
    assert.ok(r.right.indexOf('// Sahaj Vertex Nulls') === 0, r.right);
  },
  'vn.release.static'(r, assert) {
    ok(r.c, assert);
    const d = ok(r.res, assert);
    assert.deepEqual([d.paths, d.nulls], [1, 4]);
    assert.match(d.summary, /shape stays/);
    vertsAre(r.got, r.want, assert, 'shape kept');
    assert.equal(r.expr, '');
    assert.equal(r.keys, 0);
    assert.deepEqual(r.layers, ['Blob']);
    assert.equal(r.solids, 0, 'the unused null solid is removed');
    assert.equal(r.locked, true, 'the layer stays locked');
  },
  'vn.release.anim'(r, assert) {
    ok(r.c, assert);
    const d = ok(r.res, assert);
    assert.match(d.summary, /baked/);
    assert.equal(d.nulls, 4);
    assert.equal(r.expr, '');
    assert.deepEqual(r.layers, ['Blob']);
    assert.ok(r.keys >= 3 && r.keys <= 60, 'keys ' + r.keys);
    r.want.forEach((w, i) => vertsAre(r.got[i], w, assert, 'at ' + r.times[i] + ' s'));
  },
  'vn.release.parent'(r, assert) {
    ok(r.c, assert);
    const res = JSON.parse(r.res);
    assert.equal(res.ok, true, r.res);
    assert.equal(res.data.nulls, 3);
    assert.ok(res.warnings && res.warnings.some((w) => w.indexOf('Blob' + DOT + 'Point 2') >= 0), r.res);
    assert.deepEqual(r.layers, ['Rider', 'Blob' + DOT + 'Point 2', 'Blob']);
    assert.equal(r.riderParent, 'Blob' + DOT + 'Point 2');
    assert.equal(r.solids, 1, 'the kept null still uses its solid');
  },
  'vn.keyed'(r, assert) {
    const c = JSON.parse(r.c);
    assert.equal(c.ok, true, r.c);
    assert.ok(c.warnings && c.warnings.some((w) => /keyframes/.test(w)), r.c);
    ok(r.res, assert);
    assert.equal(r.expr, '');
    assert.equal(r.keys, 2);
    assert.deepEqual(r.keyTimes, [0, 1]);
    r.keyVerts.forEach((kv, i) => vertsAre(kv, r.nullPos, assert, 'key ' + (i + 1)));
    vertsAre(r.tangents, [[0, 0], [20, 0], [0, 20], [-20, 0]], assert, 'key 2 handles');
  },
  // ---- Loop, Wiggle, Overshoot ----
  'mo.loop'(r, assert) {
    err(r.e1, assert, 'NO_SELECTION');
    assert.equal(ok(r.res, assert).properties, 2);
    r.cycle.pos.forEach((p) => assert.ok(closeVec(p, [200, 100], 0.01), 'cycle position ' + JSON.stringify(r.cycle.pos)));
    r.cycle.rot.forEach((v) => assert.ok(near(v, 22.5, 0.01), 'cycle rotation ' + JSON.stringify(r.cycle.rot)));
    assert.equal(ok(r.res2, assert).properties, 1);
    assert.ok(near(r.pong[0], 67.5, 0.01) && near(r.pong[1], 67.5, 0.01), 'ping-pong ' + JSON.stringify(r.pong));
    assert.ok(r.posStill.indexOf('// Sahaj Loop · cycle') === 0, r.posStill);
    assert.equal(ok(r.rm, assert).properties, 2);
    assert.deepEqual(r.after, ['', '']);
    err(r.e2, assert, 'NOT_FOUND');
  },
  'mo.wiggle'(r, assert) {
    assert.equal(ok(r.res, assert).properties, 1);
    let moved = 0;
    for (const p of r.all) {
      assert.ok(Math.abs(p[0] - 500) <= 50.01 && Math.abs(p[1] - 400) <= 50.01, 'within the amount: ' + JSON.stringify(p));
      if (Math.abs(p[0] - 500) > 1) moved++;
    }
    assert.ok(moved > 5, 'it wiggles');
    ok(r.yOnly, assert);
    assert.ok(r.ys.every((p) => near(p[0], 500, 1e-6)), 'x stays');
    assert.ok(r.ys.some((p) => Math.abs(p[1] - 400) > 1), 'y wiggles');
    ok(r.looped, assert);
    r.loopA.forEach((p, i) => assert.ok(closeVec(p, r.loopB[i], 0.01), `repeats every 2 s: ${JSON.stringify(r.loopA)} vs ${JSON.stringify(r.loopB)}`));
    assert.ok(closeVec(r.loopA[3], r.loopA[0], 0.1), 'the end meets the start: ' + JSON.stringify(r.loopA));
    ok(r.withSliders, assert);
    assert.equal(ok(r.rotSliders, assert).properties, 1, 'only the selected Rotation wiggles');
    assert.deepEqual(r.sliderNames, ['Position Wiggle Frequency', 'Position Wiggle Amount', 'Rotation Wiggle Frequency', 'Rotation Wiggle Amount']);
    assert.equal(r.posAmount, 50, 'wiggling Rotation leaves the Position amount');
    r.still.forEach((p) => assert.ok(closeVec(p, [500, 400], 1e-3), 'amount 0 stands still: ' + JSON.stringify(r.still)));
    ok(r.rm, assert);
    assert.equal(r.left, 0, 'its sliders go with it');
    assert.equal(r.expr, '');
    assert.equal(ok(r.sep, assert).properties, 2);
    assert.deepEqual(r.sepExpr, [true, true]);
  },
  'mo.overshoot.live'(r, assert) {
    assert.equal(ok(r.inertia, assert).properties, 1);
    assert.equal(ok(r.bounce, assert).properties, 1);
    assert.deepEqual(r.err, ['', '']);
    const io = { kind: 'inertia', amount: 1, frequency: 3, decay: 6 };
    const bo = { kind: 'bounce', amount: 0.5, frequency: 2, decay: 6 };
    r.ts.forEach((t, i) => {
      const base = t < 1 ? 200 + 600 * t : 800;
      const wi = t < 1 ? base : base + overshootAt(io, 600, t - 1);
      const wb = t < 1 ? base : base + overshootAt(bo, 600, t - 1);
      assert.ok(near(r.ia[i][0], wi, 0.05) && near(r.ia[i][1], 500, 1e-3), `inertia at ${t}: ${r.ia[i]} vs ${wi}`);
      assert.ok(near(r.ba[i][0], wb, 0.05) && near(r.ba[i][1], 500, 1e-3), `bounce at ${t}: ${r.ba[i]} vs ${wb}`);
    });
    assert.equal(ok(r.rm, assert).properties, 1);
    assert.deepEqual(r.left, [true, false], 'only Bounce removed');
  },
  'mo.overshoot.keys'(r, assert) {
    const io = { kind: 'inertia', amount: 1, frequency: 3, decay: 6 };
    const bo = { kind: 'bounce', amount: 0.5, frequency: 2, decay: 6 };
    // The keys After Effects holds are the ones the overshoot plan asks for.
    const plan = (o, speed) => overshootKeys(o, speed, 9, FD);
    const check = (keys, o, speed, base, dirSign, label) => {
      const want = plan(o, speed);
      assert.equal(keys.length, 1 + want.length, `${label}: key count ${keys.length}, planned ${want.length + 1}`);
      want.forEach((k, j) => {
        const got = keys[1 + j];
        const v = Array.isArray(got.v) ? got.v[0] : got.v;
        assert.ok(near(got.t, 1 + k.t, 1e-3), `${label} key ${j + 2} at ${got.t}, planned ${1 + k.t}`);
        assert.ok(near(v, base + dirSign * k.offset, 1e-3), `${label} key ${j + 2} value ${v}, planned ${base + dirSign * k.offset}`);
      });
    };
    const d1 = ok(r.inertia, assert);
    assert.ok(d1.keys > 3, 'inertia keys ' + d1.keys);
    check(r.rotKeys, io, 180, 180, 1, 'inertia');
    const d2 = ok(r.bounce, assert);
    assert.ok(d2.keys > 3, 'bounce keys ' + d2.keys);
    check(r.posKeys, bo, 600, 800, 1, 'bounce');
    // After Effects draws between the keys the way the plan's Bezier model says (signed speeds).
    const curveIs = (keys, samples, dim, label) => {
      let worst = 0;
      r.ts.forEach((t, i) => {
        if (t < 1) return;
        const k = keys.findIndex((x, n) => n + 1 < keys.length && t >= x.t && t <= keys[n + 1].t);
        if (k < 0) return;
        const a = keys[k];
        const b = keys[k + 1];
        const va = Array.isArray(a.v) ? a.v[dim] : a.v;
        const vb = Array.isArray(b.v) ? b.v[dim] : b.v;
        const sign = vb >= va ? 1 : -1;
        const spatial = Array.isArray(a.v);
        const sa = spatial ? sign * Math.abs(a.outEase[0][0]) : a.outEase[0][0];
        const sb = spatial ? sign * Math.abs(b.inEase[0][0]) : b.inEase[0][0];
        const want = bezierBetween({ t: a.t, v: va, speed: sa, influence: a.outEase[0][1] }, { t: b.t, v: vb, speed: sb, influence: b.inEase[0][1] })(t);
        const got = Array.isArray(samples[i]) ? samples[i][dim] : samples[i];
        worst = Math.max(worst, Math.abs(got - want));
      });
      assert.ok(worst < 0.05, `${label}: After Effects strays ${worst} from the Bezier model`);
    };
    curveIs(r.rotKeys, r.rot, 0, 'inertia');
    curveIs(r.posKeys, r.pos, 0, 'bounce');
    assert.ok(r.pos.every((p) => near(p[1], 500, 0.01)), 'the bounce stays on its line');
    // And the keys draw the overshoot: close to the live curve (keys sit on whole frames).
    let worstI = 0;
    let worstB = 0;
    r.ts.forEach((t, i) => {
      if (t < 1) return;
      worstI = Math.max(worstI, Math.abs(r.rot[i] - (180 + overshootAt(io, 180, t - 1))));
      worstB = Math.max(worstB, Math.abs(r.pos[i][0] - (800 + overshootAt(bo, 600, t - 1))));
    });
    assert.ok(worstI < 0.12 * Math.abs(plan(io, 180)[1].offset), 'inertia keys stray ' + worstI);
    assert.ok(worstB < 0.12 * Math.abs(plan(bo, 600)[1].offset), 'bounce keys stray ' + worstB);
    assert.match(err(r.again, assert, 'NOT_FOUND').message, /carries on/);
    assert.match(err(r.eased, assert, 'NOT_FOUND').message, /arrives at rest/);
  },
  // ---- Beat Markers ----
  'bt.find'(r, assert) {
    err(r.e1, assert, 'NO_SELECTION');
    const kickFrames = KICKS.map((t) => Math.round(t / FD));
    const framesOf = (list) => list.filter((m) => m[1] === 'Beat').map((m) => Math.round(m[0] / FD));
    const low = framesOf(r.lowMarkers);
    assert.equal(ok(r.low, assert).beats, low.length);
    assert.equal(low.length, KICKS.length, 'one marker per kick: ' + JSON.stringify(r.lowMarkers));
    low.forEach((f, i) => assert.ok(Math.abs(f - kickFrames[i]) <= 1, `beat ${i + 1} at frame ${f}, kick at ${kickFrames[i]}`));
    assert.ok(r.lowMarkers.some((m) => m[1] === 'Keep me'), 'other markers stay');
    const high = framesOf(r.highMarkers);
    assert.ok(high.some((f) => Math.abs(f - Math.round(QUIET / FD)) <= 1), 'the quiet hit at high sensitivity: ' + JSON.stringify(high));
    assert.ok(high.length >= KICKS.length + 1, 'replaced, not added: ' + JSON.stringify(r.highMarkers));
    assert.equal(new Set(high).size, high.length, 'no doubles');
    assert.equal(framesOf(r.compMarkers).length, KICKS.length);
    assert.deepEqual(r.after.layers, ['Music', 'Other'], 'the measuring null is gone');
    assert.deepEqual(r.after.items, r.items, 'no solids left behind');
    assert.deepEqual(r.after.audio, [true, true], 'audio switches as they were');
    assert.deepEqual(r.after.selected, [false, true]);
    assert.equal(ok(r.clear, assert).count, high.length);
    assert.deepEqual(r.cleared.map((m) => m[1]), ['Keep me']);
    assert.equal(ok(r.clearComp, assert).count, KICKS.length);
  },
  // ---- Counter ----
  'ct.counter'(r, assert) {
    assert.match(ok(r.made, assert).summary, /Added a counter/);
    assert.deepEqual([r.text[0], r.text[1], r.text[3]], ['$0.0', '$0.0', '$12,345.6']);
    assert.ok(r.text[2] === '$12,345.6', 'counted by 2 s: ' + r.text[2]);
    assert.equal(r.keys.length, 2);
    assert.ok(near(r.keys[0].t, 1) && near(r.keys[1].t, 2), JSON.stringify(r.keys));
    assert.ok(r.keys[0].v === 0 && near(r.keys[1].v, 12345.6, 0.001), 'slider keys ' + JSON.stringify(r.keys));
    assert.deepEqual(r.keys[1].inEase[0], [0, 75], 'slows into the end');
    ok(r.upd, assert);
    assert.equal(r.sliders, 1, 'one slider, reused');
    assert.deepEqual(r.text2, ['100 pts', r.text2[1], '-2.500 pts']);
    assert.ok(r.keys2.length === 2 && near(r.keys2[0].t, 2) && near(r.keys2[1].t, 2.5), JSON.stringify(r.keys2));
    const rep = JSON.parse(r.replaced);
    assert.equal(rep.ok, true, r.replaced);
    assert.ok(rep.warnings.some((w) => /Replaced the expression/.test(w)) && rep.warnings.some((w) => /1,000,000/.test(w)), r.replaced);
    assert.equal(r.big, '1000000');
  },
  // ---- Split Text, Split Shapes ----
  'sp.text'(r, assert) {
    const d = ok(r.letters, assert);
    assert.deepEqual([d.layers, d.created], [1, 10]);
    const letters = r.pieces.filter((p) => p.text && p.text.length === 1);
    assert.deepEqual(letters.map((p) => p.text).join(''), 'HelloWorld');
    letters.forEach((p, i) => {
      assert.ok(closeVec(p.ink, r.letterWant[i], 0.5), `${p.text} drawn at ${JSON.stringify(p.ink)}, was at ${JSON.stringify(r.letterWant[i])}`);
      assert.ok(closeVec(p.anchor, p.inkLocal, 0.01), `${p.text} anchor ${JSON.stringify(p.anchor)} at its middle ${JSON.stringify(p.inkLocal)}`);
      assert.ok(p.enabled && p.name === p.text);
    });
    const title = r.pieces.find((p) => p.name === 'Title');
    assert.ok(title && !title.enabled, 'the original is hidden');
    assert.deepEqual(ok(r.words, assert).created, 2);
    const words = r.pieces.filter((p) => p.text === 'Hello' || p.text === 'World');
    assert.equal(words.length, 2);
    words.forEach((p, i) => assert.ok(closeVec(p.ink, r.wordWant[i], 0.5), `${p.text} drawn at ${JSON.stringify(p.ink)}, was at ${JSON.stringify(r.wordWant[i])}`));
    assert.ok(!r.pieces.some((p) => p.name === 'Title2'), 'the original is deleted');
    assert.ok(words.every((p) => p.selected), 'the new layers are selected');
  },
  'sp.lines'(r, assert) {
    const d = ok(r.res, assert);
    assert.equal(d.layers, 2);
    const lines = r.pieces.filter((p) => p.text && p.name !== 'Two' && p.name !== 'Box');
    const two = lines.filter((p) => p.text === 'First line' || p.text === 'Second');
    assert.equal(two.length, 2, JSON.stringify(lines.map((p) => p.text)));
    const boxLines = lines.filter((p) => two.indexOf(p) < 0);
    assert.ok(boxLines.length >= 2, 'the box wrapped into lines: ' + JSON.stringify(boxLines.map((p) => p.text)));
    assert.equal(boxLines.map((p) => p.text).join(' '), 'alpha beta gamma delta epsilon');
    // Each line's ink is where its characters were.
    const centerOf = (rects, from, to, origin) => {
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = from; i < to; i++) {
        b[0] = Math.min(b[0], rects[i][0]);
        b[1] = Math.min(b[1], rects[i][1]);
        b[2] = Math.max(b[2], rects[i][2]);
        b[3] = Math.max(b[3], rects[i][3]);
      }
      return [(b[0] + b[2]) / 2 + origin[0], (b[1] + b[3]) / 2 + origin[1]];
    };
    const walk = (pieces, rects, origin) => {
      let g = 0;
      for (const p of pieces) {
        const n = p.text.replace(/\s/g, '').length;
        const want = centerOf(rects, g, g + n, origin);
        assert.ok(closeVec(p.ink, want, 0.5), `"${p.text}" drawn at ${JSON.stringify(p.ink)}, was at ${JSON.stringify(want)}`);
        g += n;
      }
      assert.equal(g, rects.length);
    };
    walk(two.sort((a, b) => (a.text === 'First line' ? -1 : 1)), r.twoRects, r.origins.Two);
    walk(boxLines, r.boxRects, r.origins.Box);
    err(r.e1, assert, 'NO_SELECTION');
  },
  'sp.explode'(r, assert) {
    const d = ok(r.res, assert);
    assert.deepEqual([d.layers, d.created], [1, 3]);
    r.got.forEach((g, i) => {
      assert.equal(g.groups, 1, g.name + ' keeps one group');
      g.box.forEach((v, k) => assert.ok(near(v, r.want[i][k], 0.05), `${g.name} at ${JSON.stringify(g.box)}, was at ${JSON.stringify(r.want[i])}`));
      assert.ok(closeVec(g.anchor, g.center, 0.01), `${g.name} anchor at its middle`);
    });
    assert.ok(r.got[0].index < r.got[1].index && r.got[1].index < r.got[2].index, 'in group order from the top');
    assert.equal(r.original, false, 'the original is hidden');
    err(r.e1, assert, 'NOT_FOUND');
  },
  // ---- Connect, Follow Path, Null ----
  'rg.connect'(r, assert) {
    ok(r.chain, assert);
    vertsAre(r.line, [[900, 200], [300, 300], [700, 800]], assert, 'through B, A, C in the order picked');
    const at = r.order.indexOf('Connection');
    assert.ok(at > r.order.indexOf('A') && at > r.order.indexOf('B') && at > r.order.indexOf('C'), 'below the layers: ' + JSON.stringify(r.order));
    assert.deepEqual(r.contents, ['ADBE Vector Shape - Group', 'ADBE Vector Filter - Trim', 'ADBE Vector Graphic - Stroke']);
    assert.ok(near(r.style[0], 6) && closeVec(r.style[1], [0, 1, 0]), JSON.stringify(r.style));
    vertsAre(r.moved, [[900, 200], [350, 420], [700, 800]], assert, 'follows A');
    ok(r.curve, assert);
    assert.equal(r.curveShape.closed, true);
    // A's handles run parallel to C -> B (its neighbours in the closed loop), a sixth of the length.
    const want = [(900 - 700) / 6, (200 - 800) / 6];
    assert.ok(closeVec(r.curveShape.outT[0], want, 0.01), JSON.stringify(r.curveShape));
    ok(r.hub, assert);
    assert.equal(r.spokes, 2);
    vertsAre(r.hubLines[0], [[350, 420], [900, 200]], assert, 'spoke to B');
    vertsAre(r.hubLines[1], [[350, 420], [700, 800]], assert, 'spoke to C');
    assert.match(err(r.e1, assert, 'INVALID_ARGS').message, /Two layers are called "A"/);
  },
  'rg.follow'(r, assert) {
    assert.equal(ok(r.res, assert).layers, 2);
    assert.ok(closeVec(r.at.car[0], r.ends[0], 0.01), `Car starts at ${JSON.stringify(r.at.car[0])}, the path at ${JSON.stringify(r.ends[0])}`);
    assert.ok(closeVec(r.at.car[1], r.ends[1], 0.01), `Car ends at ${JSON.stringify(r.at.car[1])}, the path at ${JSON.stringify(r.ends[1])}`);
    assert.ok(closeVec(r.at.bus[0], r.ends[0], 0.01) && closeVec(r.at.bus[1], r.ends[1], 0.01), 'Bus (parented, separated) too: ' + JSON.stringify(r.at.bus));
    assert.ok(closeVec(r.at.mid[0], r.at.mid[1], 0.01), 'both at the same place mid-way');
    assert.equal(r.keys.length, 2);
    assert.ok(near(r.keys[0].t, 1) && r.keys[0].v === 0 && r.keys[1].v === 100 && near(r.keys[1].t, 5 - FD), JSON.stringify(r.keys));
    assert.ok(r.exprs.car.indexOf('// Sahaj Follow Path') === 0 && r.exprs.busX && r.exprs.busY, JSON.stringify(r.exprs));
    assert.ok(r.exprs.rot.indexOf('// Sahaj Follow Path · orient') === 0, r.exprs.rot);
    assert.ok(near(r.rotStart, r.dir[0] + 10 + 15 + 5, 0.01), `turned to ${r.rotStart}, the path heads ${r.dir[0]} + 25 + own 5`);
    ok(r.rel, assert);
    r.samples.forEach((p, i) => assert.ok(closeVec(r.afterRel.samples[i], p, 0.01), `released motion at ${i}: ${JSON.stringify(r.afterRel.samples[i])} vs ${JSON.stringify(p)}`));
    assert.deepEqual([r.afterRel.expr, r.afterRel.rotExpr, r.afterRel.effects], ['', '', 0]);
    assert.ok(r.afterRel.keys > 2, 'keys ' + r.afterRel.keys);
    err(r.e1, assert, 'NO_SELECTION');
    err(r.e2, assert, 'NO_SELECTION');
  },
  'rg.null'(r, assert) {
    ok(r.res, assert);
    assert.ok(closeVec(r.made.pos, [600, 450], 0.01), 'at the middle of the selection: ' + JSON.stringify(r.made.pos));
    assert.deepEqual(r.made.parents, ['Control', 'Control']);
    r.before.forEach((b, i) => assert.ok(closeVec(r.made.after[i], b, 0.01), 'nothing moves'));
    assert.equal(r.made.index, 1, 'above the selection');
    assert.deepEqual(r.made.inOut, [Math.min(r.spans[0][0], r.spans[1][0]), Math.max(r.spans[0][1], r.spans[1][1])]);
    assert.ok(r.made.selected && r.made.isNull);
    ok(r.res2, assert);
    assert.equal(r.shared.parent, 'Rig', 'under their shared parent');
    assert.deepEqual(r.shared.kids, ['Control 2', 'Control 2']);
    r.before2.forEach((b, i) => assert.ok(closeVec(r.shared.after[i], b, 0.01), 'nothing moves'));
    assert.ok(closeVec(r.shared.at, r.before2[0], 0.01), 'at the first picked layer');
    err(r.e1, assert, 'NO_SELECTION');
  },
  // ---- Textify ----
  'tx.apply'(r, assert) {
    assert.equal(ok(r.res, assert).summary, 'Textified 1 text layer: in with Y Position, out the same way.');
    assert.deepEqual(r.anims.map((a) => a.name), ['Textify In', 'Textify Out']);
    r.anims.forEach((a, i) => {
      const side = i === 0 ? 'In' : 'Out';
      assert.deepEqual(a.values['ADBE Text Position 3D'], [0, 200, 0]);
      assert.deepEqual(a.values['ADBE Text Scale 3D'], [100, 100, 100], 'nothing else added');
      assert.equal(a.sels.length, 1);
      const s = a.sels[0];
      assert.deepEqual([s.name, s.match, s.basedOn, s.error], [side, 'ADBE Text Expressible Selector', 2, ''], JSON.stringify(s));
      assert.ok(s.expr.startsWith('// Sahaj Textify ' + side) && s.expr.includes('one character at a time, left to right'), s.expr);
    });
    assert.deepEqual(r.effects, [
      ['Textify Stagger', 'ADBE Slider Control', 3],
      ['Textify Speed', 'ADBE Slider Control', 8],
      ['Textify Bounce', 'ADBE Slider Control', 0],
    ]);
    assert.equal(r.grouping, 1, 'each character turns around itself');
    assert.equal(r.perChar, false);
    r.times.forEach((t, i) => {
      const want = textifyRect(r.rest, t, { stagger: 0.1, speed: 8, bounce: 0, outPoint: 10 });
      assert.ok(closeVec(r.rects[i], want, 0.05), `at ${t} s drawn at ${JSON.stringify(r.rects[i])}, want ${JSON.stringify(want)}`);
    });
  },
  'tx.bounce'(r, assert) {
    ok(r.res, assert);
    assert.deepEqual(r.anims.map((a) => a.name), ['Textify In'], 'no Out animator');
    r.times.forEach((t, i) => {
      const want = textifyRect(r.rest, t, { stagger: 0.2, speed: 8, bounce: 2 });
      assert.ok(closeVec(r.rects[i], want, 0.05), `at ${t} s drawn at ${JSON.stringify(r.rects[i])}, want ${JSON.stringify(want)}`);
    });
    assert.ok(r.rects[0][1] < r.rest[1] - 20, 'the first piece swings past where it rests: ' + JSON.stringify([r.rects[0], r.rest]));
  },
  'tx.reapply'(r, assert) {
    assert.equal(ok(r.first, assert).summary, 'Textified 1 text layer: in with Scale and Opacity, out the same way.');
    assert.deepEqual(r.firstAnims.map((a) => a.name), ['Mine', 'Textify In', 'Textify Out']);
    assert.equal(r.firstAnims[0].sels.length, 0, "the user's own animator is untouched");
    const fin = r.firstAnims[1];
    assert.deepEqual([fin.values['ADBE Text Scale 3D'], fin.values['ADBE Text Opacity']], [[0, 0, 100], 0]);
    assert.ok(fin.sels[0].expr.includes('seedRandom(i, true);'), fin.sels[0].expr);
    assert.equal(fin.sels[0].error, '');
    assert.equal(ok(r.second, assert).summary, 'Re-textified 1 text layer: in with Opacity.');
    assert.deepEqual(r.anims.map((a) => a.name), ['Mine', 'Textify In']);
    const s = r.anims[1].sels[0];
    assert.deepEqual([s.basedOn, s.error], [3, '']);
    assert.ok(s.expr.includes('one word at a time, from the middle out') && s.expr.includes('Math.floor(Math.abs(i - (n + 1) / 2))'), s.expr);
    assert.deepEqual(r.anims[1].values['ADBE Text Scale 3D'], [100, 100, 100], 'the old Scale went with the old animator');
    assert.deepEqual(r.effects, [
      ['Keep', 'ADBE Slider Control', 0],
      ['Textify Stagger', 'ADBE Slider Control', 5],
      ['Textify Speed', 'ADBE Slider Control', 12],
      ['Textify Bounce', 'ADBE Slider Control', 0],
    ]);
    assert.equal(r.grouping, 2, 'each word turns around itself');
  },
  'tx.remove'(r, assert) {
    ok(r.applied, assert);
    assert.equal(ok(r.removed, assert).summary, 'Removed Textify from 1 text layer.');
    assert.deepEqual(r.after.anims.map((a) => a.name), ['Mine']);
    assert.deepEqual(r.after.effects.map((e) => e[0]), ['Keep', 'Textify Speed'], 'a slider another expression reads stays');
    err(r.again, assert, 'NOT_FOUND');
  },
  'tx.props'(r, assert) {
    const res = JSON.parse(r.res);
    assert.equal(res.ok, true, r.res);
    assert.ok(res.warnings.some((w) => /per-character 3D/.test(w)), r.res);
    assert.equal(r.perChar, true);
    assert.equal(r.grouping, 4, 'the whole layer turns around one point');
    const [a, b] = r.anims;
    assert.deepEqual([a.name, b.name], ['Textify In', 'Textify Out']);
    // Scale is set to [20, 20, 100]. When X Rotation then switches per-character 3D on, After
    // Effects turns a uniform scale uniform in Z too; a flat letter looks the same either way.
    const scale = a.values['ADBE Text Scale 3D'];
    assert.ok(scale[0] === 20 && scale[1] === 20 && (scale[2] === 20 || scale[2] === 100), JSON.stringify(scale));
    assert.deepEqual({ ...a.values, 'ADBE Text Scale 3D': null }, {
      'ADBE Text Opacity': 10,
      'ADBE Text Scale 3D': null,
      'ADBE Text Position 3D': [5, 60, 0],
      'ADBE Text Rotation': 45,
      'ADBE Text Rotation X': 30,
      'ADBE Text Rotation Y': -30,
      'ADBE Text Blur': [12, 12],
      'ADBE Text Tracking Amount': 25,
      'ADBE Text Skew': 15,
      'ADBE Text Skew Axis': 40,
      'ADBE Text Anchor Point 3D': [3, -40, 0],
      'ADBE Text Line Spacing': [0, 20],
      'ADBE Text Character Offset': 7,
      'ADBE Text Character Replace': 95,
      'ADBE Text Fill Color': [1, 0.5, 0.25, 1],
    });
    assert.deepEqual([b.values['ADBE Text Blur'], b.values['ADBE Text Opacity'], b.values['ADBE Text Position 3D']], [[50, 50], 100, [0, 0, 0]], 'Out has only its own Blur');
    for (const x of [a, b]) {
      assert.deepEqual([x.sels[0].basedOn, x.sels[0].error], [4, ''], JSON.stringify(x.sels[0]));
      assert.ok(x.sels[0].expr.includes('one line at a time, bottom to top') && x.sels[0].expr.includes('var rank = n - i, last = n - 1;'), x.sels[0].expr);
    }
  },
  'tx.select'(r, assert) {
    err(r.none, assert, 'NO_SELECTION');
    err(r.solidOnly, assert, 'INVALID_SELECTION');
    const m = JSON.parse(r.mixed);
    assert.ok(m.ok && m.warnings.some((w) => /1 selected layer is not text/.test(w)), r.mixed);
    err(r.empty, assert, 'INVALID_ARGS');
    err(r.extraNull, assert, 'INVALID_SELECTION');
    err(r.badKind, assert, 'INVALID_ARGS');
  },
  'tx.rgb'(r, assert) {
    assert.match(ok(r.res, assert).summary, /^Split 1 layer into red, green and blue copies/);
    assert.deepEqual(r.names, ['Logo RGB Split', 'Logo Blue', 'Logo Green', 'Logo Red', 'Logo']);
    assert.equal(r.original, false, 'the original is hidden');
    assert.equal(r.nullLayer, true);
    assert.deepEqual(
      r.info.map((c) => [c.name, c.enabled, c.blend]),
      [['Logo Blue', true, 'add'], ['Logo Green', true, 'add'], ['Logo Red', true, 'normal']],
    );
    // Set Channels: the other two colours Full Off (10), alpha untouched.
    assert.deepEqual(
      r.info.map((c) => [c.channels[0], c.channels[1].map((v) => v === 10)]),
      [['RGB Split Blue', [true, true, false, false]], ['RGB Split Green', [true, false, true, false]], ['RGB Split Red', [false, true, true, false]]],
    );
    assert.deepEqual(r.controls, [['Split', 'ADBE Slider Control', 8], ['Jitter', 'ADBE Slider Control', 0]]);
    const xy = (list) => list.map((p) => (Array.isArray(p) ? p.slice(0, 2) : p));
    assert.deepEqual(xy(r.at8), [[608, 400], [600, 400], [592, 400]]);
    assert.deepEqual(xy(r.at20), [[620, 400], [600, 400], [580, 400]]);
    r.jitter.flat().forEach((p) => assert.ok(Array.isArray(p), 'jitter: ' + p));
    assert.notDeepEqual(xy(r.jitter[0]), xy(r.at20), 'Jitter moves them');
    assert.deepEqual(r.texts, ['Yes', 'Yes', 'Yes'], 'the copies show the original text');
  },
  'tx.mirror'(r, assert) {
    assert.equal(ok(r.refl, assert).summary, 'Added a reflection under 1 layer.');
    assert.equal(ok(r.shad, assert).summary, 'Added a shadow under 1 layer.');
    const at = r.names.indexOf('Title');
    assert.deepEqual(r.names.slice(at, at + 3), ['Title', 'Title Shadow', 'Title Reflection']);
    assert.deepEqual(r.parents, ['Title', 'Title']);
    // Each copy's bottom edge meets the text's; its top reaches down a text height (reflection) or 0.4 of one (shadow).
    for (let k = 0; k < 2; k++) {
      assert.ok(closeVec(r.reflEdges[k], r.title[k], 0.05), `reflection bottom ${JSON.stringify(r.reflEdges[k])} != ${JSON.stringify(r.title[k])}`);
      assert.ok(closeVec(r.shadEdges[k], r.title[k], 0.05), `shadow bottom ${JSON.stringify(r.shadEdges[k])} != ${JSON.stringify(r.title[k])}`);
      assert.ok(closeVec(r.reflEdges[k + 2], r.below[k], 0.05), `reflection top ${JSON.stringify(r.reflEdges[k + 2])} != ${JSON.stringify(r.below[k])}`);
      assert.ok(closeVec(r.shadEdges[k + 2], r.below[k + 2], 0.05), `shadow top ${JSON.stringify(r.shadEdges[k + 2])} != ${JSON.stringify(r.below[k + 2])}`);
    }
    assert.deepEqual(r.scales.map((s) => s.slice(0, 2)), [[100, -100], [100, -40]]);
    assert.deepEqual(r.opacity, [30, 35]);
    const f = Math.round(r.h * 0.45);
    assert.deepEqual(r.mask, ['Reflection fade', [f, f]]);
    assert.deepEqual(r.shadowFx.map((e) => [e[0], e[1]]), [['Shadow color', 'ADBE Fill'], ['Shadow softness', 'ADBE Gaussian Blur 2']]);
    assert.deepEqual(r.shadowFill, [0, 0, 0, 1]);
    assert.equal(r.shadowBlur, Math.max(4, Math.round(r.h * 0.12)));
    assert.deepEqual(r.texts, ['Glass', 'Glass'], 'the copies show the original text');
    assert.deepEqual(r.faded, [15, 17.5], 'and fade with it');
    ok(r.card, assert);
    assert.equal(r.cardShadow, 'Card');
  },
  'tx.clip'(r, assert) {
    ok(r.textified, assert);
    assert.equal(ok(r.res, assert).summary, 'Put 1 layer in a box of its own size: whatever moves outside it is hidden.');
    assert.equal(r.box, 'Slide Box');
    r.before.forEach((p, i) => assert.ok(closeVec(r.after[i], p, 0.02), `corner ${i} at ${JSON.stringify(r.after[i])}, was ${JSON.stringify(p)}`));
    const xs = r.before.map((p) => p[0]);
    const ys = r.before.map((p) => p[1]);
    const x0 = Math.floor(Math.min(...xs));
    const y0 = Math.floor(Math.min(...ys));
    const w = Math.ceil(Math.max(...xs)) - x0;
    const h = Math.ceil(Math.max(...ys)) - y0;
    assert.deepEqual(r.size, [w, h]);
    assert.deepEqual(r.anchor.slice(0, 2), [w / 2, h / 2]);
    assert.deepEqual(r.position.slice(0, 2), [x0 + w / 2, y0 + h / 2]);
    assert.equal(r.innerAnims, 2, 'Textify went into the box with the text');
    const e = err(r.skipped, assert, 'INVALID_SELECTION');
    assert.ok(/Kid has a parent/.test(e.message) && /Deep is 3D/.test(e.message), e.message);
  },
};
