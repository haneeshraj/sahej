// Expected results of the After Effects cases (tests/ae/cases/*.jsx), keyed by case name.
// Each checker gets the case's returned object and node:assert/strict.

const FD = 1 / 30;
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

function samplesAre(got, expected, assert, label) {
  assert.equal(got.length, expected.length);
  for (let i = 0; i < expected.length; i++) assert.ok(near(got[i], expected[i], 2e-3), `${label} sample ${i}: ${JSON.stringify(got)} != ${JSON.stringify(expected)}`);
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
};
