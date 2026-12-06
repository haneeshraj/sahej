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
};
