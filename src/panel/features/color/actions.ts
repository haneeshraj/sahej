/** Color commands shared by the pages, the tool tiles and Sahaj Mini. */
import type { PaletteSwatch } from '../../../shared/api/color.ts';
import { adjustHsb, harmony, hexToRgb, rgbToHex, rgbToOklch, type RGB } from '../../../core/color.ts';
import { parseAse, writeAse } from '../../../core/ase.ts';
import { run } from '../../app/actions.ts';
import { call } from '../../host/client.ts';
import { inCep } from '../../host/cep.ts';
import { notify } from '../../state/toasts.ts';
import { pickOpenFile, pickSaveFile, readExternalBytes, writeExternalBytes } from '../../state/storage.ts';
import type { Modifiers } from '../../app/tools.ts';
import {
  adjustConfig, cleanSwatches, colorSettings, extractConfig, hostPalette, MAX_SWATCHES, newId, paletteState, paletteStore, projectPalettes, replaceConfig,
  startPalette, switchConfig,
} from './config.ts';

const rgb = (hex: string): RGB => hexToRgb(hex) || [1, 1, 1];

// ---- the working palette ---------------------------------------------------------------------

let syncTimer: number | undefined;

/** Push the palette's colors to the project shortly after an edit (linked colors follow). */
export function scheduleSync(): void {
  window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    call('color.syncPalette', { palette: hostPalette() })
      .then(() => refreshProjectPalettes())
      .catch(() => undefined);
  }, 250);
}

export function setSwatches(list: PaletteSwatch[], sync = true): void {
  paletteState.value = { ...paletteState.value, swatches: list.slice(0, MAX_SWATCHES) };
  if (sync) scheduleSync();
}

export function updateSwatch(id: string, patch: Partial<PaletteSwatch>): void {
  setSwatches(paletteState.value.swatches.map((s) => (s.id === id ? { ...s, ...patch } : s)), patch.color !== undefined || patch.name !== undefined);
}

function uniqueSwatchId(): string {
  const ids = new Set(paletteState.value.swatches.map((s) => s.id));
  let id = newId('s');
  while (ids.has(id)) id = newId('s');
  return id;
}

/** Add colors to the working palette; returns the new swatches. */
export function addSwatches(colors: { name?: string; color: string }[]): PaletteSwatch[] {
  const cur = paletteState.value.swatches;
  const room = MAX_SWATCHES - cur.length;
  if (room <= 0) {
    notify('warning', `A palette holds up to ${MAX_SWATCHES} colors.`);
    return [];
  }
  const added = colors.slice(0, room).map((c, i) => ({ id: uniqueSwatchId() + i, name: c.name || 'Color ' + (cur.length + i + 1), color: c.color }));
  setSwatches([...cur, ...cleanSwatches(added)], false);
  return added;
}

/** A new color that sits well with the palette (the last color, turned on the wheel). */
export function nextColor(): string {
  const list = paletteState.value.swatches;
  if (!list.length) return '#3d8bff';
  return rgbToHex(harmony(rgb(list[list.length - 1].color), 'analogous', 3)[2]);
}

export function removeSwatch(id: string): void {
  setSwatches(
    paletteState.value.swatches.filter((s) => s.id !== id),
    false,
  );
}

export function duplicateSwatch(id: string): PaletteSwatch | null {
  const list = paletteState.value.swatches;
  const i = list.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const copy = { ...list[i], id: uniqueSwatchId(), name: list[i].name + ' copy' };
  setSwatches([...list.slice(0, i + 1), copy, ...list.slice(i + 1)], false);
  return copy;
}

export function moveSwatch(id: string, by: number): void {
  const list = paletteState.value.swatches.slice();
  const i = list.findIndex((s) => s.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return;
  const [s] = list.splice(i, 1);
  list.splice(j, 0, s);
  setSwatches(list, false);
}

export function sortSwatches(by: 'hue' | 'lightness'): void {
  const key = (s: PaletteSwatch) => {
    const l = rgbToOklch(rgb(s.color));
    // Grays (no chroma) go first when sorting by hue.
    return by === 'hue' ? (l[1] < 0.02 ? -1 + l[0] : l[2]) : l[0];
  };
  setSwatches(
    paletteState.value.swatches.slice().sort((a, b) => key(a) - key(b)),
    false,
  );
}

/** Duplicate the palette as a new, unsaved one with its own id (links stay with the original). */
export function duplicatePalette(): void {
  const w = paletteState.value;
  startPalette(w.name + ' copy', w.swatches);
  notify('info', `Started “${w.name} copy”. Save it from the ⋯ menu to keep it.`);
}

// ---- applying ----------------------------------------------------------------------------------

/** Click on a swatch: color the selection (linked unless Shift). Alt: strokes. */
export function applySwatch(s: PaletteSwatch, mods: Modifiers) {
  const set = colorSettings.value;
  const link = set.link !== mods.shift;
  return run(
    'color.apply',
    { color: rgb(s.color), target: mods.alt ? 'stroke' : set.target, link: link ? { palette: hostPalette(), swatchId: s.id } : null },
    { label: 'color.apply' },
  ).then((r) => {
    if (r && link) refreshProjectPalettes();
    return r;
  });
}

export function applyColor(hex: string, mods: Modifiers) {
  return run('color.apply', { color: rgb(hex), target: mods.alt ? 'stroke' : colorSettings.value.target, link: null }, { label: 'color.apply' });
}

function needColors(): boolean {
  if (paletteState.value.swatches.length) return true;
  notify('warning', 'This palette has no colors yet. Add some on the Palette page.');
  return false;
}

export function runRandomize(mods: Modifiers) {
  if (!needColors()) return null;
  const set = colorSettings.value;
  return run(
    'color.randomize',
    { palette: hostPalette(), target: set.target, link: set.link !== mods.alt, seed: Math.floor(Math.random() * 1e9) },
    { label: 'color.randomize' },
  );
}

export function runCycle(step: number) {
  if (!needColors()) return null;
  return run('color.cycle', { palette: hostPalette(), step }, { label: 'color.cycle' });
}

export function runSwap() {
  return run('color.swap', { target: colorSettings.value.target }, { label: 'color.swap' });
}

export function runLink() {
  if (!needColors()) return null;
  return run('color.link', { palette: hostPalette(), target: colorSettings.value.target }, { label: 'color.link' }).then((r) => {
    if (r) refreshProjectPalettes();
    return r;
  });
}

export function runUnlink(scope: 'selection' | 'comp' | 'project') {
  return run('color.unlink', { scope }, { label: 'color.unlink' });
}

export function runSelectLinked(swatchId: string | null) {
  return run('color.selectLinked', { paletteId: paletteState.value.id, swatchId }, { label: 'color.selectLinked' });
}

export function runSwitch() {
  if (!needColors()) return null;
  const c = switchConfig.value;
  return run('color.retarget', { palette: hostPalette(), scope: c.scope, match: c.match }, { label: 'color.retarget' }).then((r) => {
    if (r) refreshProjectPalettes();
    return r;
  });
}

export function runReplace() {
  const c = replaceConfig.value;
  return run('color.replace', { scope: c.scope, from: rgb(c.from), to: rgb(c.to), tolerance: c.tolerance / 100 }, { label: 'color.replace' });
}

export function runAdjust() {
  const c = adjustConfig.value;
  return run(
    'color.adjust',
    { target: colorSettings.value.target, hue: c.hue, saturation: c.saturation, brightness: c.brightness },
    { label: 'color.adjust' },
  );
}

/** Shift every swatch of the palette (linked colors in the project follow). */
export function adjustPalette(): void {
  const c = adjustConfig.value;
  if (!needColors()) return;
  setSwatches(paletteState.value.swatches.map((s) => ({ ...s, color: rgbToHex(adjustHsb(rgb(s.color), c.hue, c.saturation, c.brightness)) })));
  notify('success', `Adjusted ${paletteState.value.swatches.length} swatches.`);
}

// ---- extracting --------------------------------------------------------------------------------

/** Colors of the selection (or of the whole composition when nothing is selected). */
export async function extractColors(): Promise<string[] | null> {
  const r = await run('color.extract', { tolerance: extractConfig.value.tolerance / 100 }, { label: 'color.extract', quiet: true });
  return r ? r.colors.map((c) => rgbToHex(c)) : null;
}

/** Tile: a new palette from the selection's colors. Alt: add them to this palette instead. */
export async function paletteFromSelection(add: boolean): Promise<void> {
  const colors = await extractColors();
  if (!colors) return;
  if (add) {
    const added = addSwatches(colors.map((color) => ({ color })));
    if (added.length) {
      scheduleSync();
      notify('success', `Added ${added.length} color${added.length === 1 ? '' : 's'} to the palette.`);
    }
  } else {
    startPalette('Extracted colors', colors.map((color) => ({ color })));
    notify('success', `New palette with ${colors.length} color${colors.length === 1 ? '' : 's'}. Save it from the ⋯ menu to keep it.`);
  }
}

// ---- the project's copies --------------------------------------------------------------------

export async function refreshProjectPalettes(): Promise<void> {
  try {
    const r = await call('color.projectPalettes', {}, 15000);
    projectPalettes.value = r.data.palettes || [];
  } catch {
    projectPalettes.value = [];
  }
}

/** Take the project's colors for the swatches it has (after someone edited them there). */
export function useProjectColors(): void {
  const p = projectPalettes.value.find((x) => x.id === paletteState.value.id);
  if (!p) return;
  setSwatches(
    paletteState.value.swatches.map((s) => {
      const q = p.swatches.find((x) => x.id === s.id);
      return q ? { ...s, color: q.color } : s;
    }),
    false,
  );
  notify('success', 'Took the colors from the project.');
}

/** Open a palette found in the project (shared by someone else) as the working palette. */
export function openProjectPalette(id: string): void {
  const p = projectPalettes.value.find((x) => x.id === id);
  if (!p) return;
  paletteStore.current.value = '';
  paletteState.value = { id: p.id, name: p.name, swatches: cleanSwatches(p.swatches), preset: '' };
  notify('info', `Opened “${p.name}” from the project. Save it from the ⋯ menu to keep it in your library.`);
}

export function pushToProject(): void {
  scheduleSync();
}

// ---- files -------------------------------------------------------------------------------------

/** Import an Adobe Swatch Exchange file: each color group becomes a saved palette. */
export function importAse(): void {
  if (!inCep) {
    notify('info', 'Importing swatch files works inside After Effects.');
    return;
  }
  const path = pickOpenFile('Import swatches', ['ase']);
  if (!path) return;
  const bytes = readExternalBytes(path);
  if (!bytes) {
    notify('warning', 'Could not read that file.');
    return;
  }
  try {
    const groups = parseAse(bytes);
    if (!groups.length) {
      notify('warning', 'That file has no colors Sahaj can read.');
      return;
    }
    const base = path.replace(/^.*[\\/]/, '').replace(/\.ase$/i, '');
    let first = '';
    for (const g of groups) {
      const swatches = cleanSwatches(g.swatches.map((s, i) => ({ id: 's' + (i + 1), name: s.name, color: rgbToHex(s.rgb) })));
      const p = paletteStore.save(g.name || base, { paletteId: newId('p'), swatches });
      if (!first) first = p.id;
    }
    const p = paletteStore.all.value.find((x) => x.id === first);
    if (p) {
      paletteStore.current.value = p.id;
      paletteState.value = { id: p.data.paletteId, name: p.name, swatches: p.data.swatches, preset: p.id };
    }
    notify('success', `Imported ${groups.length} palette${groups.length === 1 ? '' : 's'}.`);
  } catch (e) {
    notify('warning', (e as Error).message || 'That is not an Adobe Swatch Exchange file.');
  }
}

/** Export the working palette as an .ase file (for Illustrator, Photoshop and Adobe Color). */
export function exportAse(): void {
  if (!inCep) {
    notify('info', 'Exporting swatch files works inside After Effects.');
    return;
  }
  const p = hostPalette();
  const path = pickSaveFile('Export swatches', ['ase'], p.name.replace(/[\\/:*?"<>|]+/g, '-') + '.ase');
  if (!path) return;
  const bytes = writeAse([{ name: p.name, swatches: p.swatches.map((s) => ({ name: s.name, rgb: rgb(s.color) })) }]);
  if (writeExternalBytes(/\.ase$/i.test(path) ? path : path + '.ase', bytes)) notify('success', `Exported “${p.name}”.`);
  else notify('warning', 'Could not write that file.');
}

// ---- picking colors ----------------------------------------------------------------------------

interface EyeDropperCtor {
  new (): { open(): Promise<{ sRGBHex: string }> };
}

/** Pick a color from the screen where the panel can (Chromium's EyeDropper), else After Effects' picker. */
export async function pickColor(start: string): Promise<string | null> {
  const ED = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
  if (ED) {
    try {
      const r = await new ED().open();
      return rgbToHex(rgb(r.sRGBHex));
    } catch {
      return null;
    }
  }
  return pickWithHost(start);
}

/** After Effects' own color picker (its eyedropper samples the screen). */
export async function pickWithHost(start: string): Promise<string | null> {
  if (!inCep) return null;
  try {
    const r = await call('core.pickColor', { color: start });
    return r.data.color;
  } catch {
    return null;
  }
}
