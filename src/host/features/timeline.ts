/**
 * Timeline: fit the work area to layers or keyframes, trim a composition (keeping the
 * compositions that use it in sync), trim layers to their keyframes or the work area, and step
 * the playhead or the work area by a set number of frames.
 */
import type { StepArgs, TrimCompArgs, TrimLayersArgs, WorkAreaArgs } from '../../shared/api/project.ts';
import type { OpResult } from '../../shared/protocol.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural } from '../runtime/util.ts';
import { requireComp, undoable, withUnlocked } from '../ae/comp.ts';
import { selectedKeyframes, selectedLayers } from '../ae/selection.ts';
import { eachLeaf } from '../ae/walk.ts';
import type { Prop } from '../ae/keys.ts';

/** The longest composition After Effects allows (3 hours). */
const MAX_DURATION = 10800;

interface Span {
  start: number;
  end: number;
}

/** The frame at or before (floor), at or after (ceil) or nearest to (round) a time. */
function frameAt(comp: CompItem, t: number, mode: 'floor' | 'ceil' | 'round'): number {
  const f = t / comp.frameDuration;
  if (mode === 'floor') return Math.floor(f + 1e-3);
  if (mode === 'ceil') return Math.ceil(f - 1e-3);
  return Math.round(f);
}

/**
 * The time of frame `f`. After Effects floors times to frames, and f * frameDuration can come out
 * a hair under the frame (45 frames at 30 fps gives 1.4999999999999998), which would land on the
 * frame before: a ten-thousandth of a frame more keeps it on `f`.
 */
function timeOf(comp: CompItem, f: number): number {
  return (f + 1e-4) * comp.frameDuration;
}

/** Whole frames in the composition. */
function totalFrames(comp: CompItem): number {
  return Math.max(1, Math.floor(comp.duration / comp.frameDuration + 1e-3));
}

/** A composition time as the project displays it (timecode or frames). */
function tc(comp: CompItem, t: number): string {
  try {
    return timeToCurrentFormat(t + comp.displayStartTime, comp.frameRate);
  } catch (e) {
    return Math.round(t * 100) / 100 + ' s';
  }
}

/** A length of time as the project displays it. */
function length(comp: CompItem, d: number): string {
  try {
    return timeToCurrentFormat(d, comp.frameRate, true);
  } catch (e) {
    return Math.round(d * 100) / 100 + ' s';
  }
}

function allLayers(comp: CompItem): Layer[] {
  const out: Layer[] = [];
  for (let i = 1; i <= comp.numLayers; i++) out.push(comp.layer(i));
  return out;
}

function merge(a: Span | null, b: Span | null): Span | null {
  if (!a) return b;
  if (!b) return a;
  return { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end) };
}

/** From the first in point to the last out point. */
function layerSpan(layers: Layer[]): Span | null {
  let span: Span | null = null;
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i];
    span = merge(span, { start: Math.min(l.inPoint, l.outPoint), end: Math.max(l.inPoint, l.outPoint) });
  }
  return span;
}

/** First and last keyframe on a layer (layer markers aside), or null without keys. */
function keySpan(layer: Layer): Span | null {
  let span: Span | null = null;
  eachLeaf(layer, (p: Prop) => {
    let n = 0;
    try {
      n = p.numKeys;
    } catch (e) {
      n = 0;
    }
    if (n < 1 || p.matchName === 'ADBE Marker') return;
    span = merge(span, { start: p.keyTime(1), end: p.keyTime(n) });
  });
  return span;
}

/** From the first to the last selected keyframe. */
function selectedKeySpan(comp: CompItem): Span | null {
  const sel = selectedKeyframes(comp);
  let span: Span | null = null;
  for (let i = 0; i < sel.length; i++) {
    const k = sel[i];
    span = merge(span, { start: k.prop.keyTime(k.keys[0]), end: k.prop.keyTime(k.keys[k.keys.length - 1]) });
  }
  return span;
}

/**
 * Set the work area to frames [sf, ef), inside the composition and at least a frame long.
 * After Effects (2025) puts a start set at or past the current end a frame before that end, and
 * setting the start keeps the length (cut at the composition end). So the work area first spans
 * the whole composition, then gets its start, then its length.
 */
function setWorkAreaFrames(comp: CompItem, sf: number, ef: number): Span {
  const total = totalFrames(comp);
  const s = Math.max(0, Math.min(total - 1, sf));
  const e = Math.max(s + 1, Math.min(total, ef));
  comp.workAreaStart = 0;
  comp.workAreaDuration = comp.duration;
  if (s > 0) {
    try {
      comp.workAreaStart = timeOf(comp, s);
    } catch (err) {
      comp.workAreaStart = Math.max(0, comp.duration - comp.frameDuration);
    }
  }
  const room = comp.duration - comp.workAreaStart;
  comp.workAreaDuration = e >= total ? room : Math.min(room, timeOf(comp, e - s));
  return { start: comp.workAreaStart, end: comp.workAreaStart + comp.workAreaDuration };
}

/** Set the work area to [s, e] widened to whole frames. */
function setWorkArea(comp: CompItem, s: number, e: number): Span {
  return setWorkAreaFrames(comp, frameAt(comp, s, 'floor'), frameAt(comp, e, 'ceil'));
}

/**
 * Set a layer's in and out points. After Effects 2025 keeps a layer's length when its in point is
 * set (the out point moves too) where older versions trim; in point first, then the out point (and
 * the out point again when the in point had to go second) works with both and never puts the in
 * point after the out point.
 */
function setInOut(l: Layer, i: number, o: number): void {
  if (i < l.outPoint) {
    l.inPoint = i;
    l.outPoint = o;
  } else {
    l.outPoint = o;
    l.inPoint = i;
    if (Math.abs(l.outPoint - o) > 1e-6) l.outPoint = o;
  }
}

function workArea(a: WorkAreaArgs): OpResult {
  const comp = requireComp();
  const sel = selectedLayers(comp);
  const layers = sel.length ? sel : allLayers(comp);
  let span: Span | null = null;
  if (a.to === 'comp') span = { start: 0, end: comp.duration };
  else if (a.to === 'layers') {
    span = layerSpan(layers);
    if (!span) fail('NO_SELECTION', 'This composition has no layers.');
  } else {
    span = selectedKeySpan(comp);
    if (!span) for (let i = 0; i < layers.length; i++) span = merge(span, keySpan(layers[i]));
    if (!span) fail('NOT_FOUND', sel.length ? 'The selected layers have no keyframes.' : 'This composition has no keyframes.');
    // The last keyframe's frame belongs in the work area.
    span = { start: span.start, end: span.end + comp.frameDuration };
  }
  const s = span as Span;
  if (s.end <= 0 || s.start >= comp.duration) fail('INVALID_SELECTION', 'That range is outside the composition.');
  const got = undoable('Set Work Area', () => setWorkArea(comp, s.start, s.end));
  return { summary: 'Work area: ' + tc(comp, got.start) + ' to ' + tc(comp, got.end) + '.', count: 1 };
}

/** Move composition markers by `delta`; those that leave [0, dur] are removed (returns how many). */
function shiftMarkers(m: MarkerValueProperty, delta: number, dur: number): number {
  if (!m || m.numKeys < 1) return 0;
  const keep: { t: number; v: MarkerValue }[] = [];
  let lost = 0;
  for (let k = 1; k <= m.numKeys; k++) {
    const t = m.keyTime(k) + delta;
    if (t < -1e-6 || t > dur + 1e-6) lost++;
    else keep.push({ t: Math.max(0, Math.min(dur, t)), v: m.keyValue(k) as MarkerValue });
  }
  for (let k = m.numKeys; k >= 1; k--) m.removeKey(k);
  for (let i = 0; i < keep.length; i++) m.setValueAtTime(keep[i].t, keep[i].v);
  return lost;
}

/** A time remap keyframe (time in the outer composition, value in the trimmed one). */
interface RemapKey {
  t: number;
  v: number;
  inType: KeyframeInterpolationType;
  outType: KeyframeInterpolationType;
}

/** A layer that shows the composition somewhere else, as it was before trimming. */
interface User {
  layer: AVLayer;
  comp: CompItem;
  inPoint: number;
  outPoint: number;
  /** Its time remap keys, read before the trim (After Effects clamps them when the source gets shorter). */
  remap: RemapKey[] | null;
}

function readRemap(L: AVLayer): RemapKey[] | null {
  if (!L.timeRemapEnabled) return null;
  const tr = L.property('ADBE Time Remapping') as unknown as Prop;
  const keys: RemapKey[] = [];
  for (let k = 1; k <= tr.numKeys; k++) {
    keys.push({ t: tr.keyTime(k), v: tr.keyValue(k) as number, inType: tr.keyInInterpolationType(k), outType: tr.keyOutInterpolationType(k) });
  }
  return keys;
}

/**
 * Remap keys for the trimmed composition: values move back by `start`. Where the remap ran
 * through frames that were cut, a key goes in where it crosses the new start or end (so the frames
 * kept still play at the same moments) and keys outside are dropped. Exact for linear and hold
 * keys; `exact` is false when an eased segment had to be cut. Null when no kept frame is shown.
 */
function trimRemap(keys: RemapKey[], start: number, dur: number): { keys: RemapKey[]; exact: boolean } | null {
  const inside = (v: number) => v >= -1e-6 && v <= dur + 1e-6;
  const clamp = (v: number) => Math.max(0, Math.min(dur, v));
  const out: RemapKey[] = [];
  let exact = true;
  for (let i = 0; i < keys.length; i++) {
    const a = keys[i];
    const av = a.v - start;
    if (inside(av)) out.push({ t: a.t, v: clamp(av), inType: a.inType, outType: a.outType });
    if (i === keys.length - 1 || a.outType === KeyframeInterpolationType.HOLD) continue;
    const b = keys[i + 1];
    const bv = b.v - start;
    const bounds = [0, dur];
    for (let j = 0; j < 2; j++) {
      const edge = bounds[j];
      if ((av - edge) * (bv - edge) >= 0) continue;
      if (a.outType !== KeyframeInterpolationType.LINEAR || b.inType !== KeyframeInterpolationType.LINEAR) exact = false;
      const t = a.t + ((edge - av) / (bv - av)) * (b.t - a.t);
      out.push({ t: t, v: edge, inType: KeyframeInterpolationType.LINEAR, outType: KeyframeInterpolationType.LINEAR });
    }
  }
  if (!out.length) return null;
  out.sort((x, y) => x.t - y.t);
  const keep: RemapKey[] = [out[0]];
  for (let i = 1; i < out.length; i++) if (out[i].t - keep[keep.length - 1].t > 1e-6) keep.push(out[i]);
  return { keys: keep, exact: exact };
}

/** Replace a layer's time remap keys (new keys first, so the property never runs out of keys). */
function writeRemap(L: AVLayer, keys: RemapKey[]): void {
  const tr = L.property('ADBE Time Remapping') as unknown as Prop;
  for (let i = 0; i < keys.length; i++) tr.setValueAtTime(keys[i].t, keys[i].v as never);
  const at = (t: number): RemapKey | null => {
    for (let i = 0; i < keys.length; i++) if (Math.abs(keys[i].t - t) < 1e-6) return keys[i];
    return null;
  };
  for (let k = tr.numKeys; k >= 1; k--) if (!at(tr.keyTime(k))) tr.removeKey(k);
  for (let k = 1; k <= tr.numKeys; k++) {
    const key = at(tr.keyTime(k));
    if (key) tr.setInterpolationTypeAtKey(k, key.inType, key.outType);
  }
}

/** Layers showing `comp` in other compositions, read before anything changes (a shorter source clips them). */
function usersOf(comp: CompItem): User[] {
  const out: User[] = [];
  const users = comp.usedIn;
  for (let u = 0; u < users.length; u++) {
    const P = users[u];
    for (let i = 1; i <= P.numLayers; i++) {
      const L = P.layer(i) as AVLayer;
      if (!(L instanceof AVLayer) || !L.source || L.source.id !== comp.id) continue;
      out.push({ layer: L, comp: P, inPoint: Math.min(L.inPoint, L.outPoint), outPoint: Math.max(L.inPoint, L.outPoint), remap: readRemap(L) });
    }
  }
  return out;
}

/**
 * The composition now starts `start` seconds later in its own time: move every layer that shows
 * it in another composition so the same frames still play at the same moments there.
 */
function syncUsers(comp: CompItem, users: User[], start: number, dur: number): number {
  for (let i = 0; i < users.length; i++) {
    const L = users[i].layer;
    const P = users[i].comp;
    withUnlocked(L, () => {
      const remap = users[i].remap;
      if (L.timeRemapEnabled && remap) {
        const tr = L.property('ADBE Time Remapping') as unknown as Prop;
        const next = remap.length ? trimRemap(remap, start, dur) : null;
        if (!next) warn(L.name + ' in ' + P.name + ': its time remapping shows none of the part kept.');
        else {
          writeRemap(L, next.keys);
          if (!next.exact) warn(L.name + ' in ' + P.name + ': eased time remapping was cut where it ran outside the kept part; check its timing.');
        }
        if (start && tr.expression && tr.expressionEnabled) warn(L.name + ' in ' + P.name + ': its time remap expression may need the new timing.');
        return;
      }
      const k = L.stretch / 100;
      if (start) L.startTime = L.startTime + start * k;
      // Keep the layer's own trim where the trimmed composition still covers it.
      const a = Math.min(L.startTime, L.startTime + dur * k);
      const b = Math.max(L.startTime, L.startTime + dur * k);
      const ni = Math.max(users[i].inPoint, a);
      const no = Math.min(users[i].outPoint, b);
      if (no - ni > 1e-6) {
        if (Math.abs(ni - L.inPoint) > 1e-6 || Math.abs(no - L.outPoint) > 1e-6) setInOut(L, ni, no);
      } else warn(L.name + ' in ' + P.name + ' no longer shows any of ' + comp.name + '.');
    });
  }
  return users.length;
}

function trimComp(a: TrimCompArgs): OpResult {
  const comp = requireComp();
  const fd = comp.frameDuration;
  let span: Span;
  if (a.to === 'workArea') span = { start: comp.workAreaStart, end: comp.workAreaStart + comp.workAreaDuration };
  else {
    const sel = selectedLayers(comp);
    const s = layerSpan(sel.length ? sel : allLayers(comp));
    if (!s) fail('NO_SELECTION', 'This composition has no layers.');
    span = s as Span;
  }
  const sf = frameAt(comp, span.start, 'floor');
  const durF = Math.max(1, frameAt(comp, span.end, 'ceil') - sf);
  const start = sf * fd;
  const dur = timeOf(comp, durF);
  if (dur > MAX_DURATION) fail('INVALID_ARGS', 'The composition would be longer than 3 hours.');
  if (sf === 0 && durF === totalFrames(comp) && Math.abs(comp.duration - durF * fd) < fd / 1000) return { summary: 'The composition already fits.', count: 0 };
  const was = comp.duration;
  let users = 0;
  let lost = 0;
  undoable('Trim Composition', () => {
    const wa: Span = { start: comp.workAreaStart, end: comp.workAreaStart + comp.workAreaDuration };
    const before = usersOf(comp);
    // Grow first, so markers and layers moved later still fit.
    if (dur > comp.duration) comp.duration = dur;
    if (start) {
      for (let i = 1; i <= comp.numLayers; i++) {
        const l = comp.layer(i);
        withUnlocked(l, () => {
          l.startTime = l.startTime - start;
        });
      }
      lost = shiftMarkers(comp.markerProperty, -start, dur);
    }
    if (dur < comp.duration) {
      // Keep the work area valid while the composition shrinks.
      comp.workAreaStart = 0;
      if (comp.workAreaDuration > dur) comp.workAreaDuration = dur;
      comp.duration = dur;
    }
    if (a.to === 'workArea') setWorkAreaFrames(comp, 0, durF);
    else {
      const s = Math.max(0, wa.start - start);
      const e = Math.min(dur, wa.end - start);
      if (e - s >= fd - 1e-6) setWorkArea(comp, s, e);
      else setWorkAreaFrames(comp, 0, durF);
    }
    // The real length: After Effects keeps whole frames.
    users = start || dur < was ? syncUsers(comp, before, start, comp.duration) : 0;
  });
  if (lost) warn(plural(lost, 'composition marker') + ' outside the new duration removed.');
  let summary = comp.name + ' is now ' + length(comp, dur) + ' long (was ' + length(comp, was) + ').';
  if (users) summary += ' ' + plural(users, 'layer') + ' using it kept in sync.';
  return { summary: summary, count: 1 + users };
}

/** The time range a layer's source can cover, or null when the layer can be any length. */
function sourceLimits(l: Layer): Span | null {
  if (!(l instanceof AVLayer)) return null;
  const av = l as AVLayer;
  const src = av.source;
  if (!src || av.timeRemapEnabled || !(src.duration > 0)) return null;
  if (src instanceof FootageItem && src.mainSource.isStill) return null;
  const k = av.stretch / 100;
  const a = av.startTime;
  const b = av.startTime + src.duration * k;
  return { start: Math.min(a, b), end: Math.max(a, b) };
}

function trimLayers(a: TrimLayersArgs): OpResult {
  const comp = requireComp();
  if (!a.inPoint && !a.outPoint) fail('INVALID_ARGS', 'Choose the in point, the out point or both.');
  const layers = selectedLayers(comp);
  if (!layers.length) fail('NO_SELECTION', 'Select the layers to trim.');
  const fd = comp.frameDuration;
  const keys = a.to === 'keys';
  let n = 0;
  let noKeys = 0;
  let locked = 0;
  let empty = 0;
  undoable(keys ? 'Trim to Keyframes' : 'Trim to Work Area', () => {
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      if (l.locked) {
        locked++;
        continue;
      }
      let span: Span | null;
      if (keys) {
        span = keySpan(l);
        if (!span) {
          noKeys++;
          continue;
        }
        span = { start: span.start, end: span.end + fd };
      } else span = { start: comp.workAreaStart, end: comp.workAreaStart + comp.workAreaDuration };
      let ni = a.inPoint ? span.start : l.inPoint;
      let no = a.outPoint ? span.end : l.outPoint;
      const lim = sourceLimits(l);
      if (lim) {
        ni = Math.max(ni, lim.start);
        no = Math.min(no, lim.end);
      }
      if (no - ni < fd / 2) {
        empty++;
        continue;
      }
      if (Math.abs(ni - l.inPoint) < 1e-6 && Math.abs(no - l.outPoint) < 1e-6) continue;
      setInOut(l, ni, no);
      n++;
    }
  });
  if (locked) warn(plural(locked, 'locked layer') + ' skipped.');
  if (noKeys) warn(plural(noKeys, 'layer') + ' without keyframes left as ' + (noKeys === 1 ? 'it is.' : 'they are.'));
  if (empty) warn(plural(empty, 'layer') + ' would have nothing left between the new in and out points; left as ' + (empty === 1 ? 'it is.' : 'they are.'));
  if (!n) return { summary: 'Nothing to trim.', count: 0 };
  return { summary: 'Trimmed ' + plural(n, 'layer') + ' to ' + (keys ? 'their keyframes.' : 'the work area.'), count: n };
}

function step(a: StepArgs): OpResult {
  const comp = requireComp();
  const frames = Math.round(a.frames);
  if (!frames) return { summary: '', count: 0 };
  const total = totalFrames(comp);
  if (a.target === 'playhead') {
    const f = Math.max(0, Math.min(total - 1, frameAt(comp, comp.time, 'round') + frames));
    comp.time = timeOf(comp, f);
    return { summary: tc(comp, f * comp.frameDuration), count: 1 };
  }
  const s0 = frameAt(comp, comp.workAreaStart, 'round');
  const e0 = frameAt(comp, comp.workAreaStart + comp.workAreaDuration, 'round');
  let s = s0;
  let e = e0;
  if (a.target === 'start') s = Math.min(Math.max(0, s0 + frames), e0 - 1);
  else if (a.target === 'end') e = Math.max(Math.min(total, e0 + frames), s0 + 1);
  else {
    const len = e0 - s0;
    s = Math.max(0, Math.min(total - len, s0 + frames));
    e = s + len;
  }
  const got = undoable('Move Work Area', () => setWorkAreaFrames(comp, s, e));
  return { summary: 'Work area: ' + tc(comp, got.start) + ' to ' + tc(comp, got.end) + '.', count: 1 };
}

export function registerTimeline(): void {
  handle('timeline.workArea', workArea);
  handle('timeline.trimComp', trimComp);
  handle('timeline.trimLayers', trimLayers);
  handle('timeline.step', step);
}
