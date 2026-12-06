import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memberIds, parseFocusData, planFocus, planToggle, planUnfocus, withLayers, type FocusGroup, type FocusLayer } from '../../src/core/focus.ts';

const layer = (id: number, more: Partial<FocusLayer> = {}): FocusLayer => ({ id, index: id, name: 'L' + id, label: 1, selected: false, enabled: true, shy: false, locked: false, kind: 'av', ...more });

const layers = [layer(1, { kind: 'camera' }), layer(2), layer(3, { shy: true }), layer(4, { enabled: false }), layer(5)];
const group: FocusGroup = { id: 'g', name: 'Hero', label: 9, comp: 7, layers: [2, 4, 99] };

test('stored data is read defensively', () => {
  assert.deepEqual(parseFocusData(''), { version: 1, groups: [], sessions: [] });
  assert.deepEqual(parseFocusData('{oops'), { version: 1, groups: [], sessions: [] });
  const d = parseFocusData(JSON.stringify({ groups: [{ id: 'a', comp: 1, layers: [1, 'x', 2], label: 40 }, { id: 3 }], sessions: [{ comp: 'no' }] }));
  assert.equal(d.groups.length, 1);
  assert.deepEqual(d.groups[0].layers, [1, 2]);
  assert.equal(d.groups[0].label, 16);
  assert.equal(d.groups[0].name, 'Group');
  assert.equal(d.sessions.length, 0);
});

test('members are the group layers that still exist', () => {
  assert.deepEqual([...memberIds([group], ['g'], layers)], [2, 4]);
  assert.deepEqual([...memberIds([group], ['other'], layers)], []);
});

test('focus in both: members shown, others off (not the camera) and shy, shy layers hidden', () => {
  const plan = planFocus(layers, new Set([2, 4]), 'both', 7, ['g'], false, null);
  assert.equal(plan.hideShy, true);
  assert.deepEqual(plan.changes, [
    { id: 1, shy: true },
    { id: 3, enabled: false },
    { id: 4, enabled: true },
    { id: 5, enabled: false, shy: true },
  ]);
  assert.deepEqual(plan.session, {
    comp: 7,
    mode: 'both',
    groups: ['g'],
    hideShy: false,
    saved: [
      { id: 1, enabled: true, shy: false },
      { id: 3, enabled: true, shy: true },
      { id: 4, enabled: false, shy: false },
      { id: 5, enabled: true, shy: false },
    ],
  });
});

test('unfocus puts back exactly what focus changed', () => {
  const plan = planFocus(layers, new Set([2]), 'comp', 7, ['g'], false, null);
  const after = layers.map((l) => {
    const c = plan.changes.find((x) => x.id === l.id);
    return c ? { ...l, ...c } : l;
  });
  const back = planUnfocus(after, plan.session!);
  const restored = after.map((l) => {
    const c = back.changes.find((x) => x.id === l.id);
    return c ? { ...l, ...c } : l;
  });
  assert.deepEqual(restored, layers);
  assert.equal(back.hideShy, false);
});

test('focusing another group starts from the states before the first focus', () => {
  const first = planFocus(layers, new Set([2]), 'timeline', 7, ['a'], false, null);
  const after = layers.map((l) => ({ ...l, ...(first.changes.find((x) => x.id === l.id) || {}) }));
  const second = planFocus(after, new Set([5]), 'timeline', 7, ['b'], true, first.session);
  assert.equal(second.session!.hideShy, false, 'the original hide-shy switch is kept');
  const l3 = second.session!.saved.find((s) => s.id === 3);
  assert.equal(l3, undefined, 'layer 3 was shy before any focus and stays shy: nothing to save');
  const l2 = second.session!.saved.find((s) => s.id === 2);
  assert.deepEqual(l2, { id: 2, enabled: true, shy: false });
});

test('toggles turn everything on when any member is off, else off', () => {
  assert.deepEqual(planToggle(layers, new Set([2, 4]), 'enabled'), { changes: [{ id: 4, enabled: true }], on: true });
  assert.deepEqual(planToggle(layers, new Set([2, 5]), 'enabled'), { changes: [{ id: 2, enabled: false }, { id: 5, enabled: false }], on: false });
  assert.deepEqual(planToggle(layers, new Set([2]), 'locked'), { changes: [{ id: 2, locked: true }], on: true });
});

test('group membership edits keep order and avoid duplicates', () => {
  assert.deepEqual(withLayers(group, [4, 5, 2], true).layers, [2, 4, 99, 5]);
  assert.deepEqual(withLayers(group, [4, 99], false).layers, [2]);
});
