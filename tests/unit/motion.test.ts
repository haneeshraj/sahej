import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLoopExpression,
  buildWiggleExpression,
  commentText,
  effectNames,
  isLoopExpression,
  isWiggleExpression,
  num,
  quote,
} from '../../src/core/motion-expr.ts';
import { buildCounterExpression, formatNumber, isCounterExpression, markFor, type CounterFormat } from '../../src/core/counter.ts';
import {
  buildOvershootExpression,
  isOvershootExpression,
  normalizeOvershoot,
  overshootAt,
  overshootKeys,
  overshootKindOf,
  overshootSpeed,
  settleTime,
  type OvershootKey,
  type OvershootOptions,
} from '../../src/core/overshoot.ts';
import { findBeats } from '../../src/core/beats.ts';

/** Run an expression body with stand-ins for After Effects' globals; returns its last value. */
function run(expr: string, globals: { [name: string]: unknown }): any {
  const names = Object.keys(globals);
  const lines = expr.split('\n');
  lines[lines.length - 1] = 'return ' + lines[lines.length - 1];
  return new Function(...names, lines.join('\n'))(...names.map((n) => globals[n]));
}

const vec = {
  add: (a: any, b: any) => (Array.isArray(a) ? a.map((v: number, i: number) => v + b[i]) : a + b),
  sub: (a: any, b: any) => (Array.isArray(a) ? a.map((v: number, i: number) => v - b[i]) : a - b),
  mul: (a: any, k: number) => (Array.isArray(a) ? a.map((v: number) => v * k) : a * k),
  length: (a: number[]) => Math.sqrt(a.reduce((s, v) => s + v * v, 0)),
};

test('loop expressions: the right call for each side, recognised again', () => {
  const out = buildLoopExpression({ type: 'pingpong', side: 'out' });
  assert.ok(isLoopExpression(out));
  assert.match(out, /^loopOut\("pingpong"\);$/m);
  assert.match(buildLoopExpression({ type: 'cycle', side: 'in' }), /^loopIn\("cycle"\);$/m);
  const both = buildLoopExpression({ type: 'offset', side: 'both' });
  const at = (time: number) =>
    run(both, { numKeys: 2, time, key: () => ({ time: 1 }), loopIn: (t: string) => 'in:' + t, loopOut: (t: string) => 'out:' + t });
  assert.equal(at(0.5), 'in:offset');
  assert.equal(at(1.5), 'out:offset');
  assert.equal(isLoopExpression('// Sahaj Wiggle\nwiggle(1,1)'), false);
});

test('wiggle: plain numbers or slider names, seamless loops, one axis only', () => {
  const calls: number[][] = [];
  const g = {
    value: [100, 200],
    time: 2.5,
    seedRandom: () => {},
    linear: (t: number, t0: number, t1: number, a: number[], b: number[]) => a.map((v, i) => v + ((b[i] - v) * (t - t0)) / (t1 - t0)),
    wiggle: (f: number, a: number, _o?: number, _m?: number, t?: number) => {
      calls.push([f, a, t === undefined ? -1 : t]);
      return t === undefined ? [101, 202] : [100 + t, 200 + t];
    },
    effect: (name: string) => (i: number) => ({ value: (name === 'Wiggle Speed' ? 4 : 30) + i - 1 }),
  };
  const plain = buildWiggleExpression({ frequency: 2, amount: 50, seed: 3, loop: 0, axes: 'all' });
  assert.ok(isWiggleExpression(plain));
  assert.deepEqual(run(plain, g), [101, 202]);
  assert.deepEqual(calls.pop(), [2, 50, -1]);

  // Seamless: blends the wiggle at t and at t - L, so the value at L equals the value at 0.
  const looped = buildWiggleExpression({ frequency: 2, amount: 50, seed: 3, loop: 2, axes: 'all' });
  const at = (time: number) => run(looped, { ...g, time });
  assert.deepEqual(at(0), at(2));
  assert.deepEqual(at(0.5), at(4.5));
  const end = at(1.999999);
  assert.ok(Math.abs(end[0] - at(0)[0]) < 1e-4 && Math.abs(end[1] - at(0)[1]) < 1e-4, 'the end meets the start');

  const yOnly = buildWiggleExpression({ frequency: 2, amount: 50, seed: 3, loop: 0, axes: 'y' });
  assert.deepEqual(run(yOnly, g), [100, 202]);
  const xOnly = buildWiggleExpression({ frequency: 2, amount: 50, seed: 3, loop: 0, axes: 'x' });
  assert.deepEqual(run(xOnly, g), [101, 200]);

  const sliders = buildWiggleExpression({ frequency: 2, amount: 50, seed: 3, loop: 0, axes: 'all', frequencyControl: 'Wiggle Speed', amountControl: 'Wiggle "Amount"' });
  run(sliders, g);
  assert.deepEqual(calls.pop(), [4, 30, -1]);
  assert.deepEqual(effectNames(sliders), ['Wiggle Speed', 'Wiggle "Amount"']);
});

test('expression text helpers', () => {
  assert.equal(num(1 / 3), '0.333333');
  assert.equal(num(2), '2');
  assert.equal(quote('a "b" \\ c\nd'), '"a \\"b\\" \\\\ c\\nd"');
  assert.equal(commentText('two\r\nlines "here"'), "two lines 'here'");
  assert.deepEqual(effectNames('effect("A")(1) + effect("B")(1) + effect("A")(2)'), ['A', 'B']);
});

test('counter: formatting matches the expression for every option', () => {
  const formats: CounterFormat[] = [
    { decimals: 0, thousands: ',', decimalMark: '.', prefix: '', suffix: '' },
    { decimals: 2, thousands: '.', decimalMark: ',', prefix: '€', suffix: '' },
    { decimals: 1, thousands: ' ', decimalMark: '.', prefix: '', suffix: ' km' },
    { decimals: 3, thousands: '', decimalMark: '.', prefix: '+', suffix: '%' },
    { decimals: 0, thousands: "'", decimalMark: '.', prefix: '"', suffix: '\\' },
  ];
  assert.equal(formatNumber(1234567.891, formats[0]), '1,234,568');
  assert.equal(formatNumber(1234567.891, formats[1]), '€1.234.567,89');
  assert.equal(formatNumber(-999.95, formats[2]), '-1 000.0 km');
  assert.equal(formatNumber(-0.0001, formats[3]), '+0.000%', 'no minus on a value that rounds to zero');
  assert.equal(formatNumber(12, formats[3]), '+12.000%');
  // A Slider Control rounds to single precision: the start and end still show exactly.
  const two = { decimals: 2, thousands: ',', decimalMark: '.', prefix: '', suffix: '' };
  const snapped = buildCounterExpression('Counter', two, [0, 999999.99]);
  assert.equal(run(snapped, { effect: () => () => ({ value: Math.fround(999999.99) }) }), '999,999.99');
  assert.equal(run(buildCounterExpression('Counter', two), { effect: () => () => ({ value: Math.fround(999999.99) }) }), '1,000,000.00', 'what it would show unsnapped');
  assert.equal(markFor('.'), ',');
  assert.equal(markFor(','), '.');
  for (const f of formats) {
    const expr = buildCounterExpression('Counter "1"', f);
    assert.ok(isCounterExpression(expr));
    for (const v of [0, 7, -7.25, 999, 1000, 65536.5, -1234567.891, 0.0004]) {
      const got = run(expr, { effect: (name: string) => (i: number) => (name === 'Counter "1"' && i === 1 ? { value: v } : null) });
      assert.equal(got, formatNumber(v, f), `value ${v}`);
    }
  }
});

const INERTIA: OvershootOptions = { kind: 'inertia', amount: 1, frequency: 3, decay: 6 };
const BOUNCE: OvershootOptions = { kind: 'bounce', amount: 0.5, frequency: 2, decay: 6 };

test('overshoot: inertia carries on at the arriving speed and dies down', () => {
  assert.equal(overshootAt(INERTIA, 300, 0), 0);
  assert.ok(Math.abs(overshootSpeed(INERTIA, 300, 0) - 300) < 1e-9, 'leaves at the speed it arrived with');
  assert.ok(overshootAt(INERTIA, 300, 0.05) > 0, 'first carries on past the keyframe');
  assert.ok(overshootAt(INERTIA, 300, 0.25) < 0, 'then swings back');
  assert.equal(overshootAt(INERTIA, 300, settleTime(INERTIA) + 0.01), 0);
  // The speed is the slope of the offset.
  for (const t of [0.02, 0.1, 0.33]) {
    const h = 1e-6;
    const slope = (overshootAt(INERTIA, 300, t + h) - overshootAt(INERTIA, 300, t - h)) / (2 * h);
    assert.ok(Math.abs(slope - overshootSpeed(INERTIA, 300, t)) < 1e-3);
  }
});

test('overshoot: bounce comes back off the keyframe, each bounce lower and shorter', () => {
  const s = 400;
  assert.ok(Math.abs(overshootSpeed(BOUNCE, s, 0) + 200) < 1e-9, 'leaves back the way it came at half the speed');
  // First bounce: 0.5 s long, highest at 0.25 s: (200)^2 / (2 g), g = 2 * 200 * 2.
  assert.ok(Math.abs(overshootAt(BOUNCE, s, 0.25) + 25) < 1e-9);
  assert.ok(Math.abs(overshootAt(BOUNCE, s, 0.5)) < 1e-9, 'lands at 0.5 s');
  // Second: 0.25 s long, a quarter of the height.
  assert.ok(Math.abs(overshootAt(BOUNCE, s, 0.625) + 6.25) < 1e-9);
  for (let t = 0; t < 2; t += 0.01) assert.ok(overshootAt(BOUNCE, s, t) <= 1e-9, 'never past the keyframe');
  assert.equal(overshootAt({ ...BOUNCE, amount: 0 }, s, 0.1), 0, 'no elasticity, no bounce');
});

/** After Effects' 1D temporal Bezier between two keys, as a function of time. */
function bezierBetween(a: { t: number; v: number; speed: number; influence: number }, b: { t: number; v: number; speed: number; influence: number }) {
  const dt = b.t - a.t;
  const p = [
    [a.t, a.v],
    [a.t + (a.influence / 100) * dt, a.v + a.speed * (a.influence / 100) * dt],
    [b.t - (b.influence / 100) * dt, b.v - b.speed * (b.influence / 100) * dt],
    [b.t, b.v],
  ];
  const at = (u: number, k: number) => (1 - u) ** 3 * p[0][k] + 3 * u * (1 - u) ** 2 * p[1][k] + 3 * u * u * (1 - u) * p[2][k] + u ** 3 * p[3][k];
  return (t: number) => {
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

/** The curve the baked keys draw (offsets only, the keyframe itself at 0). */
function drawn(keys: OvershootKey[]) {
  return (t: number) => {
    for (let i = 0; i + 1 < keys.length; i++) {
      if (t >= keys[i].t && t <= keys[i + 1].t) {
        return bezierBetween(
          { t: keys[i].t, v: keys[i].offset, speed: keys[i].outSpeed, influence: keys[i].outInfluence },
          { t: keys[i + 1].t, v: keys[i + 1].offset, speed: keys[i + 1].inSpeed, influence: keys[i + 1].inInfluence },
        )(t);
      }
    }
    return 0;
  };
}

test('overshoot keys draw the same curve as the expression', () => {
  for (const o of [INERTIA, BOUNCE, { kind: 'inertia', amount: 1.6, frequency: 2, decay: 3 } as OvershootOptions, { kind: 'bounce', amount: 0.7, frequency: 3, decay: 0 } as OvershootOptions]) {
    const speed = 500;
    const keys = overshootKeys(o, speed, Infinity, 0);
    assert.equal(keys[0].t, 0);
    assert.ok(keys.length > 3, o.kind + ' has turning points');
    const curve = drawn(keys);
    const peak = Math.max(...keys.map((k) => Math.abs(k.offset)));
    let worst = 0;
    for (let t = 0; t < keys[keys.length - 1].t; t += 0.002) worst = Math.max(worst, Math.abs(curve(t) - overshootAt(o, speed, t)));
    assert.ok(worst < 0.02 * peak, `${o.kind} ${JSON.stringify(o)}: off by ${worst} of ${peak}`);
  }
});

test('overshoot keys land on frames, stop before the next key, and settle at rest', () => {
  const fd = 1 / 30;
  const keys = overshootKeys(BOUNCE, 400, Infinity, fd);
  for (const k of keys) assert.ok(Math.abs(k.t / fd - Math.round(k.t / fd)) < 1e-9, 'on a frame: ' + k.t);
  for (let i = 1; i < keys.length; i++) assert.ok(keys[i].t > keys[i - 1].t);
  assert.equal(keys[keys.length - 1].offset, 0);
  assert.equal(keys[keys.length - 1].outSpeed, 0);
  // Bounces shorter than two frames are left out.
  assert.ok(keys.length < overshootKeys(BOUNCE, 400, Infinity, 0).length);

  const cut = overshootKeys(INERTIA, 400, 0.3, fd);
  assert.ok(cut[cut.length - 1].t < 0.3);
  assert.equal(cut[cut.length - 1].outSpeed, 0);
  assert.equal(overshootKeys(INERTIA, 0, Infinity, fd).length, 1, 'nothing after a keyframe it arrives at at rest');
});

test('overshoot expression: follows the keys, only where the motion stops', () => {
  for (const o of [INERTIA, BOUNCE]) {
    const expr = buildOvershootExpression(o);
    assert.ok(isOvershootExpression(expr));
    assert.equal(overshootKindOf(expr), o.kind);
    assert.ok(expr.split('\n').every((l) => l.split('?').length <= 2), 'no chained conditional operators');
    // Keys: 0 s at [0, 0] -> 1 s at [300, 400] (arriving at [300, 400] per second), then rest.
    const keys = [
      { time: 0, value: [0, 0] },
      { time: 1, value: [300, 400] },
    ];
    const at = (time: number, ks = keys) =>
      run(expr, {
        ...vec,
        value: time < 1 ? [300 * time, 400 * time] : [300, 400],
        time,
        numKeys: ks.length,
        key: (i: number) => ks[i - 1],
        nearestKey: (t: number) => ({ index: t < 0.5 ? 1 : 2 }),
        velocityAtTime: (t: number) => (t < 1 ? [300, 400] : [0, 0]),
        thisComp: { frameDuration: 1 / 30 },
      });
    assert.deepEqual(at(0.5), [150, 200], 'nothing before the keyframe');
    for (const t of [0.05, 0.2, 0.4, 0.7]) {
      const got = at(1 + t);
      const off = overshootAt(normalizeOvershoot(o), 500, t);
      assert.ok(Math.abs(got[0] - (300 + 0.6 * off)) < 1e-6 && Math.abs(got[1] - (400 + 0.8 * off)) < 1e-6, `${o.kind} at ${t}: ${got}`);
    }
    // A keyframe the motion carries on from gets nothing.
    const moving = [...keys, { time: 2, value: [0, 0] }];
    assert.deepEqual(at(1.2, moving), [300, 400]);
  }
});

test('overshoot settings are kept in range', () => {
  assert.deepEqual(normalizeOvershoot({ kind: 'bounce', amount: 2, frequency: 0, decay: NaN }), { kind: 'bounce', amount: 0.95, frequency: 0.1, decay: 6 });
  assert.equal(normalizeOvershoot({ kind: 'inertia', amount: -1, frequency: 99, decay: 0 }).frequency, 30);
});

test('beats: kicks found where they start, quiet ones only when sensitive', () => {
  const fps = 30;
  const amp: number[] = [];
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 1.5;
  for (let f = 0; f < 240; f++) amp.push(5 + noise());
  const hit = (f: number, size: number) => {
    const shape = [0.6, 1, 0.8, 0.6, 0.45, 0.3, 0.2, 0.1];
    shape.forEach((k, i) => (amp[f + i] += size * k));
  };
  const loud = [15, 45, 75, 105, 135, 165, 195];
  for (const f of loud) hit(f, 40);
  hit(60, 10); // A quiet off-beat.

  const normal = findBeats(amp, fps, { sensitivity: 50, minGap: 4 });
  assert.deepEqual(normal, loud, 'every kick, on the frame it starts, and not the quiet one');
  const keen = findBeats(amp, fps, { sensitivity: 95, minGap: 4 });
  assert.ok(keen.indexOf(60) >= 0, 'the quiet one at high sensitivity: ' + keen);
  const spaced = findBeats(amp, fps, { sensitivity: 95, minGap: 20 });
  assert.ok(spaced.indexOf(60) < 0, 'a minimum gap keeps the stronger of two close beats');
  assert.deepEqual(findBeats([1, 1, 1, 1], fps, { sensitivity: 100, minGap: 1 }), [], 'silence has no beats');
});
