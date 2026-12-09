/**
 * Beat Markers (host): After Effects' Convert Audio to Keyframes measures how loud the selected
 * audio is on every frame of the work area; src/core/beats.ts finds where the beats start, and
 * each gets a marker named "Beat". The measuring null is deleted again.
 */
import type { BeatsArgs, BeatsResult, BeatTarget } from '../../shared/api/beats.ts';
import type { OpResult } from '../../shared/protocol.ts';
import { findBeats } from '../../core/beats.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { clamp, plural } from '../runtime/util.ts';
import { requireComp, undoable, withUnlocked } from '../ae/comp.ts';
import type { Prop } from '../ae/keys.ts';
import { layerMarkers, selectedLayers } from '../ae/selection.ts';
import { removeUnusedSolid } from '../ae/items.ts';

export const BEAT = 'Beat';
/** Convert Audio to Keyframes, should its name not be found (After Effects 2025). */
const CONVERT_AUDIO = 4218;

function hasAudio(layer: Layer): boolean {
  const av = layer as AVLayer;
  return !!av.hasAudio;
}

function audioLayers(comp: CompItem): AVLayer[] {
  const out: AVLayer[] = [];
  const sel = selectedLayers(comp);
  for (let i = 0; i < sel.length; i++) if (hasAudio(sel[i])) out.push(sel[i] as AVLayer);
  return out;
}

function workArea(comp: CompItem): number[] {
  return [comp.workAreaStart, comp.workAreaStart + comp.workAreaDuration];
}

/** Remove "Beat" markers inside [t0, t1]. Returns how many went. */
function clearBeats(markers: MarkerValueProperty | null, t0: number, t1: number, eps: number): number {
  if (!markers) return 0;
  let n = 0;
  for (let i = markers.numKeys; i >= 1; i--) {
    const t = markers.keyTime(i);
    if (t < t0 - eps || t > t1 + eps) continue;
    if ((markers.keyValue(i) as MarkerValue).comment !== BEAT) continue;
    markers.removeKey(i);
    n++;
  }
  return n;
}

/** The loudness of every frame of the work area, as Convert Audio to Keyframes measures it. */
function loudness(comp: CompItem, layers: AVLayer[]): { times: number[]; values: number[] } {
  // Only the chosen audio plays while After Effects listens.
  const chosen: { [i: string]: boolean } = {};
  for (let i = 0; i < layers.length; i++) chosen['i' + layers[i].index] = true;
  const changed: { layer: AVLayer; was: boolean }[] = [];
  for (let i = 1; i <= comp.numLayers; i++) {
    const l = comp.layer(i) as AVLayer;
    if (!hasAudio(l)) continue;
    const want = chosen.hasOwnProperty('i' + l.index);
    if (l.audioEnabled !== want) {
      changed.push({ layer: l, was: l.audioEnabled });
      withUnlocked(l, () => {
        l.audioEnabled = want;
      });
    }
  }
  const before = comp.numLayers;
  let made: Layer | null = null;
  try {
    app.executeCommand(app.findMenuCommandId('Convert Audio to Keyframes') || CONVERT_AUDIO);
    if (comp.numLayers === before + 1) made = comp.layer(1);
  } finally {
    for (let i = 0; i < changed.length; i++) {
      const c = changed[i];
      withUnlocked(c.layer, () => {
        c.layer.audioEnabled = c.was;
      });
    }
  }
  if (!made) fail('UNSUPPORTED', 'After Effects did not measure the audio. Check that the work area covers the music.');
  const fx = made.property('ADBE Effect Parade') as PropertyGroup;
  const both = fx ? (fx.property('Both Channels') as PropertyGroup) : null;
  const times: number[] = [];
  const values: number[] = [];
  if (both) {
    const s = both.property(1) as unknown as Prop;
    for (let k = 1; k <= s.numKeys; k++) {
      times.push(s.keyTime(k));
      values.push(s.keyValue(k) as number);
    }
  }
  const src = (made as AVLayer).source as AVItem;
  made.remove();
  removeUnusedSolid(src);
  if (!both) fail('UNSUPPORTED', 'After Effects measured the audio in a way Sahaj does not know.');
  return { times: times, values: values };
}

function beatsFind(a: BeatsArgs): BeatsResult {
  const comp = requireComp();
  const layers = audioLayers(comp);
  if (!layers.length) fail('NO_SELECTION', 'Select the music: a layer with audio.');
  const target: BeatTarget = a.target === 'comp' ? 'comp' : 'layer';
  const fd = comp.frameDuration;
  const span = workArea(comp);
  return undoable('Beat Markers', () => {
    const level = loudness(comp, layers);
    const frames = findBeats(level.values, 1 / fd, {
      sensitivity: clamp(typeof a.sensitivity === 'number' ? a.sensitivity : 50, 0, 100),
      minGap: Math.max(1, Math.round(typeof a.minGap === 'number' ? a.minGap : 4)),
    });
    // Restore the selection the command changed.
    const sel = comp.selectedLayers;
    for (let i = sel.length - 1; i >= 0; i--) sel[i].selected = false;
    for (let i = 0; i < layers.length; i++) layers[i].selected = true;
    if (!frames.length) fail('NOT_FOUND', 'No beats found in the work area. Raise the sensitivity, or check the work area covers the music.');
    const places: (MarkerValueProperty | null)[] = [];
    if (target === 'comp') places.push(comp.markerProperty);
    else for (let i = 0; i < layers.length; i++) places.push(layerMarkers(layers[i]));
    let cleared = 0;
    for (let p = 0; p < places.length; p++) {
      const markers = places[p];
      if (!markers) continue;
      const add = () => {
        cleared += clearBeats(markers, span[0], span[1], fd / 4);
        for (let i = 0; i < frames.length; i++) markers.setValueAtTime(level.times[frames[i]], new MarkerValue(BEAT));
      };
      if (target === 'layer') withUnlocked(layers[p], add);
      else add();
    }
    if (cleared) warn('Replaced ' + plural(cleared, 'earlier beat marker') + ' in the work area.');
    const where = target === 'comp' ? 'the composition' : plural(layers.length, 'layer');
    return { summary: 'Marked ' + plural(frames.length, 'beat') + ' on ' + where + '.', count: frames.length, beats: frames.length };
  });
}

function beatsClear(a: { target: BeatTarget }): OpResult {
  const comp = requireComp();
  const span = workArea(comp);
  const eps = comp.frameDuration / 4;
  return undoable('Clear Beat Markers', () => {
    let n = 0;
    if (a && a.target === 'comp') n = clearBeats(comp.markerProperty, span[0], span[1], eps);
    else {
      const layers = selectedLayers(comp);
      if (!layers.length) fail('NO_SELECTION', 'Select the layers whose beat markers should go.');
      for (let i = 0; i < layers.length; i++) withUnlocked(layers[i], () => (n += clearBeats(layerMarkers(layers[i]), span[0], span[1], eps)));
    }
    if (!n) fail('NOT_FOUND', 'No beat markers in the work area.');
    return { summary: 'Removed ' + plural(n, 'beat marker') + '.', count: n };
  });
}

export function registerBeats(): void {
  handle('beats.find', beatsFind);
  handle('beats.clear', beatsClear);
}
