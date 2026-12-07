import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedCount, mergeDefaults } from '../../src/panel/state/merge.ts';
import { foldSection } from '../../src/panel/app/fold.ts';

test('stored settings merge over the defaults, keeping only known keys of the right type', () => {
  const d = { size: 10, name: 'a', on: true, pos: { x: 1, y: 2 }, list: [1, 2] };
  assert.deepEqual(mergeDefaults(d, null), d);
  assert.deepEqual(mergeDefaults(d, 'junk'), d);
  assert.deepEqual(mergeDefaults(d, { size: 4, extra: 1, name: 7, pos: { y: 5, z: 9 }, list: [3] }), { size: 4, name: 'a', on: true, pos: { x: 1, y: 5 }, list: [3] });
});

test('a fold counts only the settings that differ from their defaults', () => {
  const d = { a: 1, b: 'x', c: [1, 2], e: { k: 1 } };
  assert.equal(changedCount(d, d, ['a', 'b', 'c', 'e']), 0);
  assert.equal(changedCount({ ...d, a: 2, c: [1, 2] }, d, ['a', 'b', 'c']), 1);
  assert.equal(changedCount({ ...d, c: [2, 1], e: { k: 2 } }, d, ['c', 'e']), 2);
  assert.equal(changedCount({ ...d, a: 2 }, d, ['b']), 0, 'keys outside the fold are not counted');
});

test('board sections fold secondary tools only when it saves room', () => {
  const t = (id: string, more = false) => ({ id, more });
  const ids = (r: { shown: { id: string }[] }) => r.shown.map((x) => x.id);
  const section = [t('a'), t('b', true), t('c'), t('d', true), t('e', true)];
  assert.deepEqual(foldSection(section, false), { shown: [section[0], section[2]], folded: 3 });
  assert.deepEqual(ids(foldSection(section, true)), ['a', 'b', 'c', 'd', 'e'], 'opened: every tool, in order');
  assert.deepEqual(foldSection([t('a'), t('b', true)], false).folded, 0, 'one secondary tool is shown, not folded');
  assert.deepEqual(foldSection([t('a', true), t('b', true)], false).folded, 0, 'a section of only secondary tools shows them');
  assert.deepEqual(foldSection([t('a'), t('b')], false).folded, 0);
});
