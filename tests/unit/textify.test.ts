import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEXTIFY_DEFAULTS,
  TEXTIFY_PROPS,
  animatorValue,
  buildTextifyExpression,
  cleanProps,
  exitProps,
  isTextifyExpression,
  lastRank,
  normalizeTextify,
  pivotValue,
  propList,
  randomTextify,
  rankOf,
  settleAmount,
  textifySettleTime,
  textifySideOf,
  textifySpec,
  type TextifyOrder,
} from '../../src/core/textify.ts';
import { effectNames } from '../../src/core/motion-expr.ts';

/** Run an expression body with stand-ins for After Effects' globals; returns its last value. */
function run(expr: string, globals: { [name: string]: unknown }): any {
  const names = Object.keys(globals);
  const lines = expr.split('\n');
  lines[lines.length - 1] = 'return ' + lines[lines.length - 1];
  return new Function(...names, lines.join('\n'))(...names.map((n) => globals[n]));
}

const FD = 1 / 30;

/** The selector's amount for piece i of n at a time, with the sliders at these values. */
function amountAt(expr: string, o: { i: number; n: number; time: number; stagger: number; speed: number; bounce: number; inPoint?: number; outPoint?: number; rand?: number }) {
  const sliders: { [k: string]: number } = { 'Textify Stagger': o.stagger, 'Textify Speed': o.speed, 'Textify Bounce': o.bounce };
  const v = run(expr, {
    effect: (name: string) => () => ({ value: sliders[name] }),
    thisComp: { frameDuration: FD },
    textIndex: o.i,
    textTotal: o.n,
    time: o.time,
    inPoint: o.inPoint ?? 0,
    outPoint: o.outPoint ?? 10,
    seedRandom: () => {},
    random: (lo: number, hi: number) => lo + (o.rand ?? 0.5) * (hi - lo),
  });
  assert.equal(v.length, 3);
  assert.ok(v[0] === v[1] && v[1] === v[2]);
  return v[0];
}

const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

test('textify in: each piece waits at 100%, then settles to 0% one stagger after the last', () => {
  const expr = buildTextifyExpression('in', 'characters', 'forward');
  assert.ok(isTextifyExpression(expr));
  assert.equal(textifySideOf(expr), 'in');
  assert.deepEqual(effectNames(expr), ['Textify Stagger', 'Textify Speed', 'Textify Bounce']);
  const o = { n: 5, stagger: 3, speed: 8, bounce: 2, inPoint: 1 };
  // Before the layer starts, and before its turn, a piece is all the way out.
  assert.equal(amountAt(expr, { ...o, i: 1, time: 0.5 }), 100);
  assert.equal(amountAt(expr, { ...o, i: 1, time: 1 }), 100);
  assert.equal(amountAt(expr, { ...o, i: 3, time: 1 + 5 * FD }), 100, 'piece 3 starts 6 frames in');
  // Then it follows the settle curve from its own start.
  for (const t of [0.05, 0.1, 0.25, 0.4, 0.8]) {
    assert.ok(near(amountAt(expr, { ...o, i: 1, time: 1 + t }), settleAmount(t, 8, 2)), 'piece 1 at ' + t);
    assert.ok(near(amountAt(expr, { ...o, i: 3, time: 1 + 6 * FD + t }), settleAmount(t, 8, 2)), 'piece 3 at ' + t);
  }
  // A bounce overshoots past rest (a negative amount), and the piece comes to rest.
  assert.ok(amountAt(expr, { ...o, i: 1, time: 1.25 }) < -10);
  assert.equal(amountAt(expr, { ...o, i: 5, time: 4 }), 0);
  // No bounce: a glide that never overshoots.
  for (let t = 0; t < 2; t += 0.01) assert.ok(settleAmount(t, 8, 0) >= 0);
  assert.ok(near(textifySettleTime(8), Math.log(100) / 8));
  assert.ok(settleAmount(textifySettleTime(8), 8, 0) <= 1.0000001);
});

test('textify out: played backwards, the last piece gone on the last frame', () => {
  const expr = buildTextifyExpression('out', 'words', 'forward');
  assert.equal(textifySideOf(expr), 'out');
  const o = { n: 4, stagger: 2, speed: 10, bounce: 0, outPoint: 5 };
  const lastFrame = 5 - FD;
  assert.equal(amountAt(expr, { ...o, i: 4, time: lastFrame }), 100);
  assert.equal(amountAt(expr, { ...o, i: 1, time: lastFrame - 6 * FD }), 100, 'piece 1 leaves three staggers earlier');
  assert.ok(near(amountAt(expr, { ...o, i: 1, time: lastFrame - 6 * FD - 0.2 }), settleAmount(0.2, 10, 0)));
  assert.equal(amountAt(expr, { ...o, i: 2, time: 1 }), 0, 'at rest well before the end');
});

test('textify orders: who moves first', () => {
  const firstToMove = (order: TextifyOrder, n: number) => {
    const ranks = Array.from({ length: n }, (_, k) => rankOf(order, k + 1, n));
    return ranks;
  };
  assert.deepEqual(firstToMove('forward', 4), [0, 1, 2, 3]);
  assert.deepEqual(firstToMove('backward', 4), [3, 2, 1, 0]);
  assert.deepEqual(firstToMove('middle', 5), [2, 1, 0, 1, 2]);
  assert.deepEqual(firstToMove('middle', 4), [1, 0, 0, 1]);
  assert.equal(lastRank('middle', 5), 2);
  assert.equal(lastRank('middle', 4), 1);
  assert.equal(lastRank('forward', 4), 3);
  // The expressions agree with these ranks.
  for (const order of ['forward', 'backward', 'middle'] as TextifyOrder[]) {
    const inExpr = buildTextifyExpression('in', 'characters', order);
    const outExpr = buildTextifyExpression('out', 'characters', order);
    for (let i = 1; i <= 5; i++) {
      const start = rankOf(order, i, 5) * 2 * FD;
      assert.equal(amountAt(inExpr, { i, n: 5, time: start - 1e-6, stagger: 2, speed: 8, bounce: 0 }), 100, order + ' ' + i + ' waits');
      assert.ok(amountAt(inExpr, { i, n: 5, time: start + 0.1, stagger: 2, speed: 8, bounce: 0 }) < 100, order + ' ' + i + ' moves');
      const end = 10 - FD - (lastRank(order, 5) - rankOf(order, i, 5)) * 2 * FD;
      assert.equal(amountAt(outExpr, { i, n: 5, time: end, stagger: 2, speed: 8, bounce: 0 }), 100, order + ' ' + i + ' gone');
    }
  }
  // Random: a rank between 0 and n - 1 from AE's random().
  const rnd = buildTextifyExpression('in', 'lines', 'random');
  assert.match(rnd, /seedRandom\(i, true\)/);
  assert.equal(amountAt(rnd, { i: 1, n: 5, time: 4 * 2 * FD * 0.75 - 1e-6, stagger: 2, speed: 8, bounce: 0, rand: 0.75 }), 100);
  assert.ok(amountAt(rnd, { i: 1, n: 5, time: 4 * 2 * FD * 0.75 + 0.05, stagger: 2, speed: 8, bounce: 0, rand: 0.75 }) < 100);
});

test('textify: slider names can differ, the comment says what it does', () => {
  const expr = buildTextifyExpression('in', 'words', 'middle', { stagger: 'Textify Stagger 2', speed: 'S', bounce: 'B "x"' });
  assert.deepEqual(effectNames(expr), ['Textify Stagger 2', 'S', 'B "x"']);
  assert.match(expr.split('\n')[0], /^\/\/ Sahaj Textify In · one word at a time, from the middle out$/);
  assert.match(buildTextifyExpression('out', 'lines', 'backward').split('\n')[0], /^\/\/ Sahaj Textify Out · one line at a time, bottom to top$/);
  assert.match(buildTextifyExpression('in', 'characters', 'forward').split('\n')[0], /^\/\/ Sahaj Textify In · one character at a time, left to right$/);
  assert.equal(isTextifyExpression('// Sahaj Wiggle\nwiggle(1, 1)'), false);
  assert.equal(textifySideOf('// Sahaj Counter'), null);
});

test('textify recipes: cleaned, defaulted and described', () => {
  const r = normalizeTextify({
    inProps: [{ id: 'scale', value: [50] }, { id: 'nope', value: [1] }, { id: 'scale', value: [1, 1] }, { id: 'opacity', value: [250] }, { id: 'charValue', value: [65.6] }],
    outMode: 'own',
    outProps: 'x',
    basedOn: 'paragraphs',
    order: 'middle',
    stagger: -3,
    speed: 1e9,
    bounce: NaN,
  });
  assert.deepEqual(r.inProps, [
    { id: 'scale', value: [50, 0] },
    { id: 'opacity', value: [100] },
    { id: 'charValue', value: [66] },
  ]);
  assert.deepEqual(r.outProps, []);
  assert.equal(r.basedOn, 'characters');
  assert.equal(r.order, 'middle');
  assert.deepEqual([r.stagger, r.speed, r.bounce], [0, 200, TEXTIFY_DEFAULTS.bounce]);
  assert.deepEqual(normalizeTextify(undefined), TEXTIFY_DEFAULTS);
  assert.deepEqual(normalizeTextify(TEXTIFY_DEFAULTS), TEXTIFY_DEFAULTS);
  assert.deepEqual(exitProps({ ...TEXTIFY_DEFAULTS, outMode: 'mirror' }), TEXTIFY_DEFAULTS.inProps);
  assert.deepEqual(exitProps({ ...TEXTIFY_DEFAULTS, outMode: 'none' }), []);
  assert.deepEqual(exitProps({ ...TEXTIFY_DEFAULTS, outMode: 'own' }), TEXTIFY_DEFAULTS.outProps);
  assert.equal(propList(cleanProps([{ id: 'scale' }, { id: 'opacity' }, { id: 'blur' }])), 'Scale, Opacity and Blur');
  assert.equal(propList(cleanProps([{ id: 'fill' }])), 'Fill Color');
  assert.deepEqual(cleanProps([{ id: 'fill' }])[0].value, textifySpec('fill')!.def);
});

test('textify: values for the animator, and the pivot', () => {
  assert.deepEqual(animatorValue(textifySpec('scale')!, [20, 30]), [20, 30, 100]);
  assert.deepEqual(animatorValue(textifySpec('position')!, [5, -6]), [5, -6, 0]);
  assert.deepEqual(animatorValue(textifySpec('blur')!, [4, 4]), [4, 4]);
  assert.deepEqual(animatorValue(textifySpec('fill')!, [1, 0.5, 0]), [1, 0.5, 0, 1]);
  assert.equal(animatorValue(textifySpec('opacity')!, [0]), 0);
  assert.equal(pivotValue('auto', 'characters'), 1);
  assert.equal(pivotValue('auto', 'words'), 2);
  assert.equal(pivotValue('auto', 'lines'), 3);
  assert.equal(pivotValue('all', 'characters'), 4);
  const ids = TEXTIFY_PROPS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'each property once');
  assert.equal(ids.length, 15);
});

test('textify random looks are valid recipes', () => {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let k = 0; k < 200; k++) {
    const r = randomTextify(rand);
    assert.deepEqual(normalizeTextify(r), r, 'already clean');
    assert.ok(r.inProps.length >= 1 && r.inProps.length <= 4);
    assert.ok(r.stagger > 0 && r.speed >= 5 && r.speed <= 14);
    if (r.outMode === 'own') assert.ok(r.outProps.length >= 1);
  }
});
