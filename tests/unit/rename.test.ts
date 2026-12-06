import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPattern, findReplace, parseIndexMods, validRegExp, type RenameItem } from '../../src/core/rename.ts';

const item = (name: string, order: number, more: Partial<RenameItem> = {}): RenameItem => ({ name, text: '', source: '', comp: 'Main', parent: '', order, ...more });

test('index modifiers are read without a regex', () => {
  assert.deepEqual(parseIndexMods(''), { width: 0, start: 1, reverse: false, timeline: false });
  assert.deepEqual(parseIndexMods(':3'), { width: 3, start: 1, reverse: false, timeline: false });
  assert.deepEqual(parseIndexMods('=0<'), { width: 0, start: 0, reverse: true, timeline: false });
  assert.deepEqual(parseIndexMods('#<'), { width: 0, start: 1, reverse: true, timeline: true });
  assert.deepEqual(parseIndexMods(':2=-5#'), { width: 2, start: -5, reverse: false, timeline: true });
  // Malformed pieces are ignored rather than looping.
  assert.deepEqual(parseIndexMods(':=-'), { width: 0, start: 1, reverse: false, timeline: false });
  assert.equal(parseIndexMods(':99').width, 12, 'padding is capped');
});

test('patterns number in pick order, pad, start, count down and follow the timeline', () => {
  const items = [item('Alpha', 3), item('Beta', 1), item('Gamma', 2)];
  assert.deepEqual(applyPattern(items, '[name]-[index:2]'), ['Alpha-01', 'Beta-02', 'Gamma-03']);
  assert.deepEqual(applyPattern(items, '[name] [index=0]'), ['Alpha 0', 'Beta 1', 'Gamma 2']);
  assert.deepEqual(applyPattern(items, '[index<]'), ['3', '2', '1']);
  assert.deepEqual(applyPattern(items, '[index#]'), ['3', '1', '2'], 'timeline order: Beta is on top');
  assert.deepEqual(applyPattern(items, '[upper] [index#<]'), ['ALPHA 1', 'BETA 3', 'GAMMA 2']);
  assert.deepEqual(applyPattern(items, '[index:3=-1]'), ['-001', '000', '001']);
});

test('text, source, comp, parent and case tags', () => {
  const it = item('my layer_name', 1, { text: 'Hello', source: 'logo.ai', comp: 'Main', parent: 'Null 1' });
  assert.deepEqual(applyPattern([it], '[text]|[source]|[comp]|[parent]'), ['Hello|logo.ai|Main|Null 1']);
  assert.deepEqual(applyPattern([it], '[upper]/[lower]/[title]'), ['MY LAYER_NAME/my layer_name/My Layer_Name']);
  assert.deepEqual(applyPattern([it], '[unknown] [name'), ['[unknown] [name'], 'unknown tags stay as written');
});

test('find and replace: literal keeps "$", case and regex options', () => {
  assert.deepEqual(findReplace(['Alpha', 'alphabet'], 'alpha', '$1 cost', false, false), ['$1 cost', '$1 costbet']);
  assert.deepEqual(findReplace(['Alpha', 'alphabet'], 'alpha', 'x', true, false), ['Alpha', 'xbet']);
  assert.deepEqual(findReplace(['Shot-01', 'Shot-02'], '-0(\\d)', '_$1', false, true), ['Shot_1', 'Shot_2']);
  assert.deepEqual(findReplace(['a.b'], '.', '-', false, false), ['a-b'], 'a literal dot is not a wildcard');
  assert.deepEqual(findReplace(['same'], '', 'x', false, false), ['same'], 'nothing to find changes nothing');
});

test('regular expression check', () => {
  assert.equal(validRegExp('a(b)'), true);
  assert.equal(validRegExp('a(b'), false);
});
