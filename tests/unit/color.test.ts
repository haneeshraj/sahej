import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adjustHsb, contrastText, dedupe, distance, harmony, hexToRgb, hsbToRgb, nearest, oklchToRgb, rgbToHex, rgbToHsb, rgbToOklch, seeded } from '../../src/core/color.ts';
import { parseAse, writeAse } from '../../src/core/ase.ts';

const close = (a: number[], b: number[], eps = 1e-3) => a.every((v, i) => Math.abs(v - b[i]) <= eps);

test('hex round trip', () => {
  assert.deepEqual(hexToRgb('#ff8000'), [1, 128 / 255, 0]);
  assert.deepEqual(hexToRgb('0F0'), [0, 1, 0]);
  assert.equal(hexToRgb('nope'), null);
  assert.equal(rgbToHex([1, 0.5, 0]), '#ff8000');
  assert.equal(rgbToHex(hexToRgb('#3a7bd5')!), '#3a7bd5');
});

test('HSB and OKLCH round trips', () => {
  for (const c of [[0.2, 0.4, 0.9], [1, 1, 1], [0, 0, 0], [0.9, 0.1, 0.1]]) {
    assert.ok(close(hsbToRgb(rgbToHsb(c)), c), 'hsb ' + c);
    assert.ok(close(oklchToRgb(rgbToOklch(c)), c, 2e-3), 'oklch ' + c);
  }
});

test('adjusting hue, saturation and brightness', () => {
  const red = [1, 0, 0];
  assert.ok(close(adjustHsb(red, 120, 0, 0), [0, 1, 0]), 'hue +120 turns red green');
  assert.ok(close(adjustHsb(red, 0, -100, 0), [1, 1, 1]), 'no saturation: white at full brightness');
});

test('distance, nearest and dedupe work perceptually', () => {
  assert.equal(distance([0.5, 0.5, 0.5], [0.5, 0.5, 0.5]), 0);
  assert.equal(nearest([0.9, 0.1, 0.1], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]), 1);
  assert.equal(nearest([1, 1, 1], []), -1);
  assert.equal(dedupe([[1, 0, 0], [0.99, 0.01, 0], [0, 0, 1]], 0.02).length, 2);
  assert.equal(dedupe([[1, 0, 0], [0.99, 0.01, 0]], 0).length, 2, 'zero tolerance keeps distinct values');
});

test('harmonies give the expected number of colors and keep the base first', () => {
  const base = [0.24, 0.55, 1];
  assert.equal(harmony(base, 'triadic', 5).length, 3);
  assert.equal(harmony(base, 'square', 5).length, 4);
  assert.equal(harmony(base, 'analogous', 7).length, 7);
  assert.equal(harmony(base, 'shades', 6).length, 6);
  assert.ok(close(harmony(base, 'triadic', 3)[0], base, 2e-3));
  for (const c of harmony(base, 'tints', 9)) for (const v of c) assert.ok(v >= 0 && v <= 1, 'in gamut');
});

test('seeded randomness repeats and text contrast picks a readable color', () => {
  const a = seeded(42);
  const b = seeded(42);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.equal(contrastText([1, 1, 1]), '#111111');
  assert.equal(contrastText([0.05, 0.05, 0.1]), '#ffffff');
});

test('ASE files round trip groups, names and colors', () => {
  const groups = [
    { name: 'Brand', swatches: [{ name: 'Ink', rgb: [0.08, 0.08, 0.12] }, { name: 'Coral “hot”', rgb: [1, 0.3, 0.24] }] },
    { name: '', swatches: [{ name: 'Loose', rgb: [0.2, 0.6, 0.4] }] },
  ];
  const back = parseAse(writeAse(groups));
  assert.equal(back.length, 2);
  // Swatches outside any group come first, as Adobe apps list them.
  assert.equal(back[0].name, '');
  assert.ok(close(back[0].swatches[0].rgb, [0.2, 0.6, 0.4], 1e-6));
  assert.equal(back[1].name, 'Brand');
  assert.deepEqual(back[1].swatches.map((s) => s.name), ['Ink', 'Coral “hot”']);
  assert.ok(close(back[1].swatches[1].rgb, [1, 0.3, 0.24], 1e-6));
  assert.throws(() => parseAse(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])));
});
