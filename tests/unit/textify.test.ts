import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEXTIFY_DEFAULTS,
  TEXTIFY_PROPS,
  animatorValue,
  animatorValues,
  buildTextifyExpression,
  cleanProps,
  copyProps,
  isTextifyExpression,
  lastRank,
  normalizeTextify,
  pivotValue,
  propList,
  randomTextify,
  rankOf,
  sameProps,
  settleAmount,
  textifySettleTime,
  textifySideOf,
  textifySpec,
  type TextifyOrder,
  type TextifyRecipe,
} from '../../src/core/textify.ts';
import { pieceAmounts, pieceLook, previewRanks, previewTiming, shiftChar, splitPreview } from '../../src/core/textify-preview.ts';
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
    { id: 'scale', value: [50] },
    { id: 'opacity', value: [100] },
    { id: 'charValue', value: [66] },
  ]);
  assert.deepEqual(r.outProps, []);
  assert.equal(r.basedOn, 'characters');
  assert.equal(r.order, 'middle');
  assert.deepEqual([r.stagger, r.speed, r.bounce], [0, 200, TEXTIFY_DEFAULTS.bounce]);
  assert.deepEqual(normalizeTextify(undefined), TEXTIFY_DEFAULTS);
  assert.deepEqual(normalizeTextify(TEXTIFY_DEFAULTS), TEXTIFY_DEFAULTS);
  assert.deepEqual(normalizeTextify({ outProps: [] }).outProps, [], 'no Out: the text stays on');
  assert.equal(propList(cleanProps([{ id: 'scale' }, { id: 'opacity' }, { id: 'blur' }])), 'Scale, Opacity and Blur');
  assert.equal(propList(cleanProps([{ id: 'fill' }, { id: 'positionX' }])), 'Color and X Position');
  const copy = copyProps(TEXTIFY_DEFAULTS.inProps);
  copy[0].value[0] = 5;
  assert.equal(TEXTIFY_DEFAULTS.inProps[0].value[0], 0, 'a copy, not the same lists');
  assert.ok(sameProps(TEXTIFY_DEFAULTS.inProps, TEXTIFY_DEFAULTS.outProps));
  assert.ok(!sameProps(TEXTIFY_DEFAULTS.inProps, copy));
  assert.ok(!sameProps(TEXTIFY_DEFAULTS.inProps, TEXTIFY_DEFAULTS.inProps.slice(1)));
  assert.deepEqual(cleanProps([{ id: 'fill' }])[0].value, textifySpec('fill')!.def);
});

test('textify: looks saved by 1.3.0 still load', () => {
  const old = {
    inProps: [
      { id: 'position', value: [0, 60] },
      { id: 'anchor', value: [3, -40] },
      { id: 'scale', value: [20, 30] },
      { id: 'blur', value: [12, 8] },
      { id: 'lineSpacing', value: [0, 20] },
    ],
    outMode: 'mirror',
    outProps: [{ id: 'opacity', value: [0] }],
  };
  const want = [
    { id: 'positionY', value: [60] },
    { id: 'anchorX', value: [3] },
    { id: 'anchorY', value: [-40] },
    { id: 'scale', value: [20] },
    { id: 'blur', value: [12] },
    { id: 'lineSpacing', value: [20] },
  ];
  const r = normalizeTextify(old);
  assert.deepEqual(r.inProps, want, 'X and Y become effects of their own; a part at 0 did nothing');
  assert.deepEqual(r.outProps, want, 'mirror: Out gets the In effects');
  assert.deepEqual(normalizeTextify({ ...old, outMode: 'none' }).outProps, []);
  assert.deepEqual(normalizeTextify({ ...old, outMode: 'own', outProps: [{ id: 'position', value: [10, 0] }] }).outProps, [{ id: 'positionX', value: [10] }]);
  assert.deepEqual(normalizeTextify({ inProps: [{ id: 'position', value: [0, 0] }] }).inProps, [], 'Position at 0, 0 moved nothing');
});

test('textify: values for the animator, and the pivot', () => {
  assert.deepEqual(animatorValue(textifySpec('scale')!, [20]), [20, 20, 100]);
  assert.deepEqual(animatorValue(textifySpec('positionX')!, [5]), [5, 0, 0]);
  assert.deepEqual(animatorValue(textifySpec('positionY')!, [-6]), [0, -6, 0]);
  assert.deepEqual(animatorValue(textifySpec('blur')!, [4]), [4, 4]);
  assert.deepEqual(animatorValue(textifySpec('lineSpacing')!, [20]), [0, 20]);
  assert.deepEqual(animatorValue(textifySpec('fill')!, [1, 0.5, 0]), [1, 0.5, 0, 1]);
  assert.equal(animatorValue(textifySpec('opacity')!, [0]), 0);
  // X and Y share one property, where the first of them comes.
  assert.deepEqual(
    animatorValues(cleanProps([{ id: 'positionY', value: [60] }, { id: 'opacity', value: [0] }, { id: 'positionX', value: [5] }, { id: 'anchorY', value: [-40] }])),
    [
      { matchName: 'ADBE Text Position 3D', value: [5, 60, 0] },
      { matchName: 'ADBE Text Opacity', value: 0 },
      { matchName: 'ADBE Text Anchor Point 3D', value: [0, -40, 0] },
    ],
  );
  assert.equal(pivotValue('auto', 'characters'), 1);
  assert.equal(pivotValue('auto', 'words'), 2);
  assert.equal(pivotValue('auto', 'lines'), 3);
  assert.equal(pivotValue('all', 'characters'), 4);
  const ids = TEXTIFY_PROPS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'each property once');
  assert.equal(ids.length, 17);
  for (const p of TEXTIFY_PROPS) {
    assert.deepEqual(cleanProps([{ id: p.id }])[0].value, p.def, p.id + ' starts at its default');
    assert.ok(p.range[0] < p.range[1] && p.range[0] >= p.min && p.range[1] <= p.max, p.id + ' slider span');
  }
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
    assert.ok(r.outProps.length === 0 || sameProps(r.outProps, r.inProps) || r.outProps.length >= 1);
  }
});

// ---- the page's preview ----

const look = (patch: Partial<TextifyRecipe>): TextifyRecipe => normalizeTextify({ ...TEXTIFY_DEFAULTS, ...patch });

test('textify preview: pieces as After Effects counts them', () => {
  const letters = splitPreview('Make it\neffortless', 'characters');
  assert.equal(letters.pieces, 16, 'spaces are not pieces');
  assert.equal(letters.chars.length, 17);
  assert.deepEqual(letters.chars.filter((c) => c.ch === ' ').map((c) => c.piece), [-1]);
  assert.deepEqual(letters.chars.slice(0, 6).map((c) => c.piece), [0, 1, 2, 3, -1, 4]);
  const words = splitPreview('Make it\neffortless', 'words');
  assert.equal(words.pieces, 3);
  assert.deepEqual([words.chars[0].piece, words.chars[5].piece, words.chars[7].piece], [0, 1, 2]);
  assert.deepEqual([words.chars[7].line, words.chars[7].word], [1, 2]);
  const lines = splitPreview('Make it\neffortless', 'lines');
  assert.equal(lines.pieces, 2);
  assert.deepEqual([lines.chars[0].piece, lines.chars[16].piece], [0, 1]);
});

test('textify preview: the same timing as the expressions', () => {
  const r = look({ inProps: [{ id: 'positionY', value: [60] }], outProps: [{ id: 'opacity', value: [0] }], stagger: 3, speed: 8, bounce: 2 });
  const timing = previewTiming(r, 5, 30);
  assert.equal(timing.stagger, 0.1);
  assert.equal(timing.last, 4);
  assert.ok(near(timing.inEnd, 0.4 + textifySettleTime(8)));
  assert.ok(near(timing.length - timing.outStart, timing.inEnd), 'Out takes as long as In');
  assert.ok(timing.loop > timing.length);
  const ranks = previewRanks('forward', 5);
  assert.deepEqual(ranks, [0, 1, 2, 3, 4]);
  for (const t of [0, 0.15, 0.32, 0.6]) {
    // The In expression's amount for piece 3 (rank 2) at time t, with the layer starting at 0.
    const [aIn, aOut] = pieceAmounts(ranks[2], t, r, timing);
    assert.ok(near(aIn * 100, settleAmount(t - 0.2, 8, 2)), 'in at ' + t);
    assert.equal(aOut, 0, 'not leaving yet');
  }
  // At the end every piece is back at its Out values; piece 1 left 4 staggers earlier.
  assert.equal(pieceAmounts(ranks[4], timing.length, r, timing)[1], 1);
  assert.equal(pieceAmounts(ranks[0], timing.length - 0.4, r, timing)[1], 1);
  // Random ranks stay between 0 and n - 1 and do not change between runs.
  const rnd = previewRanks('random', 6);
  assert.ok(rnd.every((k) => k >= 0 && k <= 5));
  assert.deepEqual(previewRanks('random', 6), rnd);
  // Nothing to animate: no In or Out time at all.
  const still = previewTiming(look({ inProps: [], outProps: [] }), 5, 30);
  assert.deepEqual([still.inEnd, still.length - still.outStart], [0, 0]);
});

test('textify preview: what the effects do to a piece', () => {
  const r = look({
    inProps: [
      { id: 'opacity', value: [0] },
      { id: 'scale', value: [0] },
      { id: 'positionX', value: [100] },
      { id: 'positionY', value: [60] },
      { id: 'blur', value: [30] },
      { id: 'charOffset', value: [10] },
      { id: 'charValue', value: [95] },
      { id: 'fill', value: [1, 0, 0] },
    ],
    outProps: [{ id: 'rotation', value: [90] }],
  });
  const half = pieceLook(r, 0.5, 0);
  assert.deepEqual([half.opacity, half.scale, half.x, half.y, half.blur, half.shift, half.replace], [0.5, 0.5, 50, 30, 15, 5, 95]);
  assert.deepEqual([half.tint, half.tintAmount, half.rotation], [[1, 0, 0], 0.5, 0]);
  const rest = pieceLook(r, 0, 0);
  assert.deepEqual([rest.opacity, rest.scale, rest.x, rest.blur, rest.shift, rest.replace, rest.tintAmount], [1, 1, 0, 0, 0, 0, 0]);
  // A bounce past rest: the size overshoots, opacity and blur stay in range.
  const past = pieceLook(r, -0.2, 0);
  assert.ok(near(past.scale, 1.2) && past.opacity === 1 && past.blur === 0, JSON.stringify(past));
  assert.equal(pieceLook(r, 0, 1).rotation, 90, 'Out at its values');
  assert.equal(shiftChar('a', 3), 'd');
  assert.equal(shiftChar('z', 2), 'b');
  assert.equal(shiftChar('B', -3), 'Y');
  assert.equal(shiftChar('7', 5), '2');
  assert.equal(shiftChar('!', 4), '!');
});
