import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bezierY, groupsOf, LINEAR, planGraph, planInterval, sequence, shuffle, type StaggerItem } from '../../src/core/stagger.ts';
import { clampInfluence, cubicToEase, easeToCubic, speedAt } from '../../src/core/ease.ts';
import { addScaled, buildLiveExpression, difference, grownValue, isLiveExpression, planCopies, uniqueSorted } from '../../src/core/marker-motion.ts';

const items: StaggerItem[] = [
  { start: 0, end: 1, natural: 0, picked: 2 },
  { start: 0, end: 2, natural: 1, picked: 0 },
  { start: 0, end: 1, natural: 2, picked: 1 },
];

test('stagger order, groups and shuffles', () => {
  assert.deepEqual(sequence(items, 'top'), [0, 1, 2]);
  assert.deepEqual(sequence(items, 'bottom'), [2, 1, 0]);
  assert.deepEqual(sequence(items, 'selection'), [1, 2, 0]);
  assert.deepEqual(groupsOf(5, 2), [0, 0, 1, 1, 2]);
  const s = shuffle([0, 1, 2, 3, 4], 7);
  assert.deepEqual([...s].sort(), [0, 1, 2, 3, 4], 'a permutation');
  assert.deepEqual(shuffle([0, 1, 2, 3, 4], 7), s, 'the same seed gives the same order');
});

test('interval stagger: starts every interval, or chained with overlap', () => {
  const seq = [0, 1, 2];
  assert.deepEqual(planInterval(items, seq, { mode: 'in', direction: 'forward', interval: 0.5, groupSize: 1, base: 1, frame: 0 }), [1, 1.5, 2]);
  assert.deepEqual(planInterval(items, seq, { mode: 'in', direction: 'backward', interval: 0.5, groupSize: 1, base: 1, frame: 0 }), [1, 0.5, 0]);
  // Chained: each starts where the previous ends, minus 0.25 s overlap.
  assert.deepEqual(planInterval(items, seq, { mode: 'out', direction: 'forward', interval: 0.25, groupSize: 1, base: 0, frame: 0 }), [0, 0.75, 2.5]);
  // Rounded to frames.
  assert.deepEqual(planInterval(items, seq, { mode: 'in', direction: 'forward', interval: 0.11, groupSize: 1, base: 0, frame: 0.1 }), [0, 0.1, 0.2]);
});

test('graph stagger follows the curve between the first and last start', () => {
  const lin = planGraph(items, [0, 1, 2], { span: 2, curve: LINEAR, groupSize: 1, base: 0, frame: 0 });
  assert.deepEqual(lin, [0, 1, 2]);
  const easeIn = planGraph(items, [0, 1, 2], { span: 2, curve: { x1: 0.42, y1: 0, x2: 1, y2: 1 }, groupSize: 1, base: 0, frame: 0 });
  assert.equal(easeIn[0], 0);
  assert.ok(easeIn[1] < 1, 'an ease-in curve puts the middle start early: ' + easeIn[1]);
  assert.ok(Math.abs(easeIn[2] - 2) < 1e-9);
  assert.ok(Math.abs(bezierY(LINEAR, 0.3) - 0.3) < 1e-6);
});

test('ease: a curve and its keyframe speeds and influences convert both ways', () => {
  const c = { x1: 0.33, y1: 0, x2: 0.67, y2: 1 };
  const e = cubicToEase(c, 400, 1);
  assert.deepEqual(e.out, { speed: 0, influence: 33 });
  assert.ok(Math.abs(e.in.influence - 33) < 1e-9);
  assert.deepEqual(easeToCubic(e.out, e.in, 400, 1), c);
  const fast = cubicToEase({ x1: 0.2, y1: 0.4, x2: 0.8, y2: 0.6 }, 100, 2);
  assert.ok(Math.abs(fast.out.speed - 100) < 1e-9, 'slope 0.4/0.2 = 2x the average 50/s');
  assert.equal(easeToCubic(e.out, e.in, 0, 1), null, 'no height: no curve');
  assert.equal(clampInfluence(0), 0.1);
  assert.equal(clampInfluence(250), 100);
  assert.ok(Math.abs(speedAt({ x1: 0, y1: 0, x2: 1, y2: 1 }, 0.5) - 1) < 1e-6, 'linear speed is the average');
});

test('marker motion: a repetition per marker, grown values, live expressions recognised', () => {
  assert.deepEqual(uniqueSorted([2, 1, 1.00001, 3], 1e-3), [1, 2, 3]);
  // Keys at 0 and 0.5 (anchor 0), markers at 0, 2 and 2.3: the first lands on the source keys.
  const plan = planCopies(0, [0, 0.5], [2, 0, 2.3], { offset: 0, truncate: true, eps: 1e-4 });
  assert.deepEqual(plan.map((p) => p.skipped), [true, false, false]);
  assert.deepEqual(plan[1].times, [2], 'truncated where the next repetition starts (2.3)');
  assert.deepEqual(plan[2].times, [2.3, 2.8]);
  assert.deepEqual(plan.map((p) => p.repetition), [0, 1, 2]);
  assert.deepEqual(addScaled([1, 2], [10, 20], 0.5), [6, 12]);
  assert.deepEqual(difference([1, 2], [5, 5]), [4, 3], 'b - a');
  assert.equal(grownValue(10, 5, 2), 20);
  const expr = buildLiveExpression({ source: 'layer', mode: 'copier', anchor: 0, duration: 1, first: 0, last: 1, offset: 0, bounce: { enabled: false, amount: 0, frequency: 0, resistance: 0 } });
  assert.equal(isLiveExpression(expr), true);
  assert.equal(isLiveExpression('wiggle(2, 10)'), false);
});
