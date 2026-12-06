/**
 * Key Clean: remove keyframes that do not change the animation (beyond a tolerance).
 *
 * The property is sampled every frame before anything changes. Each candidate key is then
 * removed and the curve around it re-sampled; if it still matches the original everywhere in
 * that window (within the tolerance), the key stays removed, otherwise it is put back exactly as
 * it was. Comparing against the original, not the previous step, keeps errors from adding up.
 */
import type { KeyCleanArgs, KeyCleanResult } from '../../shared/api/easing.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural, indexOf } from '../runtime/util.ts';
import { requireComp, undoable } from '../ae/comp.ts';
import { selectedKeyframes, selectedLeafProperties, selectedLayers } from '../ae/selection.ts';
import { eachLeaf } from '../ae/walk.ts';
import { isSpatial, readKey, writeKey, type Prop } from '../ae/keys.ts';

const MAX_SAMPLES = 20000;

function cleanable(p: Prop): boolean {
  const T = PropertyValueType;
  const t = p.propertyValueType;
  return t === T.OneD || t === T.TwoD || t === T.ThreeD || t === T.TwoD_SPATIAL || t === T.ThreeD_SPATIAL || t === T.COLOR;
}

function distance(a: unknown, b: unknown, spatial: boolean): number {
  if (typeof a === 'number') return Math.abs(a - (b as number));
  const x = a as number[];
  const y = b as number[];
  if (spatial) {
    let s = 0;
    for (let i = 0; i < x.length; i++) s += (x[i] - y[i]) * (x[i] - y[i]);
    return Math.sqrt(s);
  }
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - y[i]));
  return m;
}

interface Target {
  prop: Prop;
  /** Candidate key indices (1-based); empty = every key but the first and last. */
  only: number[];
}

function targets(comp: CompItem): Target[] {
  const out: Target[] = [];
  const keySel = selectedKeyframes(comp);
  for (let i = 0; i < keySel.length; i++) if (keySel[i].keys.length) out.push({ prop: keySel[i].prop, only: keySel[i].keys });
  if (out.length) return out;
  const props = selectedLeafProperties(comp);
  for (let i = 0; i < props.length; i++) if (props[i].numKeys > 2) out.push({ prop: props[i], only: [] });
  if (out.length) return out;
  const layers = selectedLayers(comp);
  for (let l = 0; l < layers.length; l++) {
    eachLeaf(layers[l] as unknown as PropertyGroup, function (p: Prop) {
      if (p.numKeys > 2) out.push({ prop: p, only: [] });
    });
  }
  return out;
}

function cleanProp(t: Target, tol: number, fd: number): number {
  const p = t.prop;
  if (!cleanable(p) || p.numKeys < 3) return 0;
  const spatial = isSpatial(p);
  const t0 = p.keyTime(1);
  const t1 = p.keyTime(p.numKeys);
  const step = Math.max(fd, (t1 - t0) / MAX_SAMPLES);
  const orig: unknown[] = [];
  for (let j = 0; t0 + j * step <= t1 + step / 2; j++) orig.push(p.valueAtTime(t0 + j * step, true));
  const sampleIndex = (t: number) => Math.round((t - t0) / step);

  // Candidates, from the last key back so earlier indices stay valid as keys go.
  const cand: number[] = [];
  for (let k = p.numKeys - 1; k >= 2; k--) if (!t.only.length || indexOf(t.only, k) >= 0) cand.push(k);

  let removed = 0;
  for (let c = 0; c < cand.length; c++) {
    // Removing keys shifts later indices down, but candidates run backwards, so cand[c] is still right.
    const k = cand[c];
    if (k < 2 || k >= p.numKeys) continue;
    const H = KeyframeInterpolationType.HOLD;
    if (p.keyInInterpolationType(k) === H || p.keyOutInterpolationType(k) === H) continue;
    const lo = p.keyTime(Math.max(1, k - 2));
    const hi = p.keyTime(Math.min(p.numKeys, k + 2));
    const snap = readKey(p, k);
    p.removeKey(k);
    let ok = true;
    for (let j = sampleIndex(lo); ok && j <= sampleIndex(hi) && j < orig.length; j++) {
      if (j < 0) continue;
      if (distance(p.valueAtTime(t0 + j * step, true), orig[j], spatial) > tol) ok = false;
    }
    if (ok) removed++;
    else writeKey(p, snap, snap.time);
  }
  return removed;
}

function clean(a: KeyCleanArgs): KeyCleanResult {
  const comp = requireComp();
  const list = targets(comp);
  if (!list.length) fail('NO_SELECTION', 'Select keyframes, animated properties or layers to clean.');
  const tol = Math.max(0, Math.min(10, a.tolerance || 0)) + 1e-6;
  let removed = 0;
  let before = 0;
  let touched = 0;
  let skipped = 0;
  undoable('Key Clean', function () {
    for (let i = 0; i < list.length; i++) {
      if (!cleanable(list[i].prop)) {
        skipped++;
        continue;
      }
      before += list[i].prop.numKeys;
      const n = cleanProp(list[i], tol, comp.frameDuration);
      if (n) touched++;
      removed += n;
    }
  });
  if (skipped) warn('Skipped ' + plural(skipped, 'property', 'properties') + ' whose values cannot be compared (paths, text, markers).');
  return {
    summary: removed
      ? 'Removed ' + plural(removed, 'keyframe') + ' from ' + plural(touched, 'property', 'properties') + ' (' + before + ' before).'
      : 'No redundant keyframes at this tolerance.',
    count: removed,
    properties: touched,
    before: before,
  };
}

export function registerKeyClean(): void {
  handle('keyClean.apply', clean);
}
