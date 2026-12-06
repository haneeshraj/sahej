import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapName, nameMap, renameRefs } from '../../src/host/ae/expressions.ts';

const layers = (pairs: [string, string][]) => {
  const m = nameMap();
  for (const [a, b] of pairs) mapName(m, a, b);
  return m;
};

test('thisComp layer references follow a rename inside the composition only', () => {
  const r = { layers: { comp: 'Main', names: layers([['Beta', 'Beta-02']]) } };
  assert.equal(renameRefs('thisComp.layer("Beta").transform.opacity', r, true), 'thisComp.layer("Beta-02").transform.opacity');
  assert.equal(renameRefs("thisComp . layer( 'Beta' ).position", r, true), "thisComp . layer( 'Beta-02' ).position", 'spacing and quotes kept');
  assert.equal(renameRefs('thisComp.layer("Beta").opacity', r, false), 'thisComp.layer("Beta").opacity', 'another comp has its own Beta');
  assert.equal(renameRefs('thisComp.layer("Betamax").opacity', r, true), 'thisComp.layer("Betamax").opacity', 'whole names only');
});

test('comp("C").layer("A") references follow from any composition', () => {
  const r = { layers: { comp: 'Main', names: layers([['Ctrl', 'Controls']]) } };
  assert.equal(renameRefs('comp("Main").layer("Ctrl").effect("Slider")(1)', r, false), 'comp("Main").layer("Controls").effect("Slider")(1)');
  assert.equal(renameRefs('comp("Other").layer("Ctrl").opacity', r, false), 'comp("Other").layer("Ctrl").opacity');
});

test('renames happen in one pass (A to B and B to C never makes A into C)', () => {
  const r = { layers: { comp: 'Main', names: layers([['A', 'B'], ['B', 'C']]) } };
  assert.equal(renameRefs('thisComp.layer("A").x + thisComp.layer("B").x', r, true), 'thisComp.layer("B").x + thisComp.layer("C").x');
});

test('compositions and footage', () => {
  const comps = nameMap();
  mapName(comps, 'Shot', 'Shot v2');
  const footage = nameMap();
  mapName(footage, 'data.json', 'data v2.json');
  const r = { comps, footage };
  assert.equal(renameRefs("comp('Shot').duration + footage(\"data.json\").sourceData", r, false), "comp('Shot v2').duration + footage(\"data v2.json\").sourceData");
});

test('quotes inside a new name are escaped for the quote style used', () => {
  const r = { layers: { comp: 'Main', names: layers([['T', 'Say "hi"']]) } };
  assert.equal(renameRefs('thisComp.layer("T").text', r, true), 'thisComp.layer("Say \\"hi\\"").text');
  assert.equal(renameRefs("thisComp.layer('T').text", r, true), "thisComp.layer('Say \"hi\"').text");
});

test('names that look like Object properties are safe', () => {
  const r = { layers: { comp: 'Main', names: layers([['constructor', 'Ctor']]) } };
  assert.equal(renameRefs('thisComp.layer("toString").x', r, true), 'thisComp.layer("toString").x');
  assert.equal(renameRefs('thisComp.layer("constructor").x', r, true), 'thisComp.layer("Ctor").x');
});
