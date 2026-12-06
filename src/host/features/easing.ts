/**
 * Easing: read the ease of the selected keyframes, write curves / influence / speed to them,
 * change interpolation, and walk the selection along the timeline.
 */
import type { EaseApplyArgs, EaseRead, EaseSides, InterpType } from '../../shared/api/easing.ts';
import type { OpResult } from '../../shared/protocol.ts';
import { cubicToEase, easeToCubic, spatialLength, clampInfluence, type SideEase } from '../../core/ease.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural } from '../runtime/util.ts';
import { activeCompOrNull, requireComp, undoable } from '../ae/comp.ts';
import { describeProp, selectedKeyframes, type KeySelection } from '../ae/selection.ts';
import { isSpatial, type Prop } from '../ae/keys.ts';

type Vec = number[];

function asVec(v: unknown): Vec {
  if (typeof v === 'number') return [v];
  const out: Vec = [];
  const a = v as number[];
  for (let i = 0; i < a.length; i++) out.push(a[i]);
  return out;
}

/** Value change of segment a -> b in each ease dimension (arc length for spatial properties). */
function changeOf(p: Prop, a: number, b: number, dims: number): number[] {
  const va = asVec(p.keyValue(a));
  const vb = asVec(p.keyValue(b));
  if (isSpatial(p)) {
    return [spatialLength(va, asVec(p.keyOutSpatialTangent(a)), asVec(p.keyInSpatialTangent(b)), vb)];
  }
  if (dims === va.length) {
    const out: number[] = [];
    for (let i = 0; i < dims; i++) out.push(vb[i] - va[i]);
    return out;
  }
  // One ease for several values (colours): use the length of the change.
  let s = 0;
  for (let i = 0; i < va.length; i++) s += (vb[i] - va[i]) * (vb[i] - va[i]);
  const d = Math.sqrt(s);
  const out: number[] = [];
  for (let i = 0; i < dims; i++) out.push(d);
  return out;
}

function side(list: KeyframeEase[]): SideEase[] {
  const out: SideEase[] = [];
  for (let i = 0; i < list.length; i++) out.push({ speed: list[i].speed, influence: list[i].influence });
  return out;
}

function toEase(list: SideEase[]): KeyframeEase[] {
  const out: KeyframeEase[] = [];
  for (let i = 0; i < list.length; i++) out.push(new KeyframeEase(list[i].speed, clampInfluence(list[i].influence)));
  return out;
}

function unitsOf(p: Prop): string {
  if (isSpatial(p)) return 'px/s';
  let u = '';
  try {
    u = (p as unknown as { unitsText: string }).unitsText || '';
  } catch (e) {
    u = '';
  }
  if (u === 'degrees') return '°/s';
  if (u === 'percent') return '%/s';
  if (u === 'pixels') return 'px/s';
  return u ? u + '/s' : 'units/s';
}

/** Write new in/out eases (null = keep that side) and make the changed sides bezier. */
function writeSides(p: Prop, k: number, inSide: SideEase[] | null, outSide: SideEase[] | null): void {
  const curIn = side(p.keyInTemporalEase(k));
  const curOut = side(p.keyOutTemporalEase(k));
  const B = KeyframeInterpolationType.BEZIER;
  const inType = inSide ? B : p.keyInInterpolationType(k);
  const outType = outSide ? B : p.keyOutInterpolationType(k);
  p.setInterpolationTypeAtKey(k, inType, outType);
  try {
    p.setTemporalAutoBezierAtKey(k, false);
  } catch (e) {
    /* not every property supports it */
  }
  const nextIn = inSide || curIn;
  const nextOut = outSide || curOut;
  let same = nextIn.length === nextOut.length;
  for (let i = 0; same && i < nextIn.length; i++) if (Math.abs(nextIn[i].speed - nextOut[i].speed) > 1e-6) same = false;
  if (!same) {
    try {
      p.setTemporalContinuousAtKey(k, false);
    } catch (e) {
      /* ignore */
    }
  }
  // The typings want fixed-length tuples; the arrays already match the property's ease count.
  (p as unknown as { setTemporalEaseAtKey(k: number, i: KeyframeEase[], o: KeyframeEase[]): void }).setTemporalEaseAtKey(k, toEase(nextIn), toEase(nextOut));
  // Setting an ease turns both sides into bezier; put back the type of a side we did not change.
  if (inType !== B || outType !== B) p.setInterpolationTypeAtKey(k, inType, outType);
}

interface Plan {
  doIn: boolean;
  doOut: boolean;
}

/** Which sides of the n-th selected key change (see EaseApplyArgs.everyKey). */
function sidesFor(sel: KeySelection, idx: number, sides: EaseSides, everyKey: boolean): Plan {
  const k = sel.keys[idx];
  const n = sel.keys.length;
  const p = sel.prop;
  return {
    doIn: sides !== 'out' && k > 1 && (everyKey || n === 1 || idx > 0),
    doOut: sides !== 'in' && k < p.numKeys && (everyKey || n === 1 || idx < n - 1),
  };
}

function apply(a: EaseApplyArgs): OpResult {
  const comp = requireComp();
  const sel = selectedKeyframes(comp);
  if (!sel.length) fail('NO_SELECTION', 'Select the keyframes to ease.');
  if (a.write === 'cubic' && !a.curve) fail('INVALID_ARGS', 'No curve to apply.');
  let changed = 0;
  let flat = 0;
  undoable('Ease', function () {
    for (let s = 0; s < sel.length; s++) {
      const p = sel[s].prop;
      for (let i = 0; i < sel[s].keys.length; i++) {
        const k = sel[s].keys[i];
        const plan = sidesFor(sel[s], i, a.sides, a.everyKey);
        if (!plan.doIn && !plan.doOut) continue;
        const dims = p.keyInTemporalEase(k).length;
        let inSide: SideEase[] | null = null;
        let outSide: SideEase[] | null = null;
        if (a.write === 'cubic') {
          if (plan.doIn) {
            const D = changeOf(p, k - 1, k, dims);
            const T = p.keyTime(k) - p.keyTime(k - 1);
            inSide = [];
            for (let d = 0; d < dims; d++) {
              if (D[d] === 0) flat++;
              inSide.push(cubicToEase(a.curve!, D[d], T).in);
            }
          }
          if (plan.doOut) {
            const D = changeOf(p, k, k + 1, dims);
            const T = p.keyTime(k + 1) - p.keyTime(k);
            outSide = [];
            for (let d = 0; d < dims; d++) {
              if (D[d] === 0) flat++;
              outSide.push(cubicToEase(a.curve!, D[d], T).out);
            }
          }
        } else {
          const curIn = side(p.keyInTemporalEase(k));
          const curOut = side(p.keyOutTemporalEase(k));
          const make = (cur: SideEase[], speed: number, influence: number): SideEase[] => {
            const out: SideEase[] = [];
            for (let d = 0; d < cur.length; d++) {
              if (a.write === 'influence') out.push({ speed: a.keepSpeed ? cur[d].speed : 0, influence: influence });
              else if (a.write === 'speed') out.push({ speed: speed, influence: cur[d].influence });
              else out.push({ speed: speed, influence: influence });
            }
            return out;
          };
          if (plan.doIn) inSide = make(curIn, a.speedIn, a.influenceIn);
          if (plan.doOut) outSide = make(curOut, a.speedOut, a.influenceOut);
        }
        writeSides(p, k, inSide, outSide);
        changed++;
      }
    }
  });
  if (!changed) {
    fail('INVALID_SELECTION', a.sides === 'in' ? 'The selected keyframes have nothing before them to ease in from.' : a.sides === 'out' ? 'The selected keyframes have nothing after them to ease out to.' : 'Select a keyframe that has a neighbour, or two or more keyframes.');
  }
  if (flat) warn('Some segments do not change value, so only their timing (influence) could follow the curve.');
  const what = a.write === 'cubic' ? 'the curve' : a.write === 'influence' ? 'influence' : a.write === 'speed' ? 'speed' : 'speed and influence';
  return { summary: 'Applied ' + what + ' to ' + plural(changed, 'keyframe') + '.', count: changed };
}

const EMPTY = { curve: null, influenceIn: 33.333, influenceOut: 33.333, speedIn: 0, speedOut: 0 };

function notOk(message: string, totalKeys: number): EaseRead {
  return { ok: false, message: message, property: '', keys: 0, totalKeys: totalKeys, segment: false, values: EMPTY, units: '', distance: 0, duration: 0 };
}

function readSelection(): EaseRead {
  const comp = activeCompOrNull();
  if (!comp) return notOk('Open a composition.', 0);
  const sel = selectedKeyframes(comp);
  let total = 0;
  for (let i = 0; i < sel.length; i++) total += sel[i].keys.length;
  if (!sel.length) return notOk('Select keyframes to see their ease.', 0);
  const first = sel[0];
  const p = first.prop;
  const k = first.keys[0];
  const base = { ok: true, message: '', property: describeProp(p), keys: first.keys.length, totalKeys: total, units: unitsOf(p) };
  const outE = side(p.keyOutTemporalEase(k));
  if (first.keys.length >= 2 && k < p.numKeys) {
    const inE = side(p.keyInTemporalEase(k + 1));
    const dims = outE.length;
    const D = changeOf(p, k, k + 1, dims);
    const T = p.keyTime(k + 1) - p.keyTime(k);
    let d = 0;
    while (d < dims - 1 && D[d] === 0) d++;
    const hold = p.keyOutInterpolationType(k) === KeyframeInterpolationType.HOLD;
    return {
      ok: true,
      message: base.message,
      property: base.property,
      keys: base.keys,
      totalKeys: total,
      units: base.units,
      distance: D[d],
      duration: T,
      segment: true,
      values: {
        curve: hold ? null : easeToCubic(outE[d], inE[d], D[d], T),
        influenceOut: outE[d].influence,
        influenceIn: inE[d].influence,
        speedOut: outE[d].speed,
        speedIn: inE[d].speed,
      },
    };
  }
  const inE = side(p.keyInTemporalEase(k));
  return {
    ok: true,
    message: base.message,
    property: base.property,
    keys: base.keys,
    totalKeys: total,
    units: base.units,
    distance: 0,
    duration: 0,
    segment: false,
    values: { curve: null, influenceOut: outE[0].influence, influenceIn: inE[0].influence, speedOut: outE[0].speed, speedIn: inE[0].speed },
  };
}

function interp(a: { type: InterpType; sides: EaseSides }): OpResult {
  const comp = requireComp();
  const sel = selectedKeyframes(comp);
  if (!sel.length) fail('NO_SELECTION', 'Select the keyframes to change.');
  const T = KeyframeInterpolationType;
  const type = a.type === 'hold' ? T.HOLD : a.type === 'linear' ? T.LINEAR : T.BEZIER;
  let n = 0;
  undoable(a.type === 'hold' ? 'Hold' : a.type === 'linear' ? 'Linear' : 'Bezier', function () {
    for (let s = 0; s < sel.length; s++) {
      const p = sel[s].prop;
      for (let i = 0; i < sel[s].keys.length; i++) {
        const k = sel[s].keys[i];
        // Hold is about what happens after a key: only its out side holds.
        const setIn = a.type !== 'hold' && a.sides !== 'out';
        const setOut = a.sides !== 'in';
        p.setInterpolationTypeAtKey(k, setIn ? type : p.keyInInterpolationType(k), setOut ? type : p.keyOutInterpolationType(k));
        if (a.type === 'auto') {
          try {
            p.setTemporalContinuousAtKey(k, true);
            p.setTemporalAutoBezierAtKey(k, true);
          } catch (e) {
            /* ignore */
          }
        } else if (a.type === 'bezier') {
          try {
            p.setTemporalAutoBezierAtKey(k, false);
          } catch (e) {
            /* ignore */
          }
        }
        n++;
      }
    }
  });
  const name = a.type === 'hold' ? 'Hold' : a.type === 'linear' ? 'Linear' : a.type === 'auto' ? 'Auto Bezier' : 'Bezier';
  return { summary: 'Set ' + plural(n, 'keyframe') + ' to ' + name + '.', count: n };
}

/** Move the key selection by one set: keys k..k+n-1 become k+(n-1)..; a single key moves by one. */
function step(a: { dir: 1 | -1 }): OpResult & { read: EaseRead } {
  const comp = requireComp();
  const sel = selectedKeyframes(comp);
  if (!sel.length) fail('NO_SELECTION', 'Select keyframes first; Next and Previous move that selection along the timeline.');
  let moved = 0;
  let stuck = 0;
  for (let s = 0; s < sel.length; s++) {
    const p = sel[s].prop;
    const keys = sel[s].keys;
    const shift = (keys.length >= 2 ? keys[keys.length - 1] - keys[0] : 1) * a.dir;
    const first = keys[0] + shift;
    const last = keys[keys.length - 1] + shift;
    if (first < 1 || last > p.numKeys) {
      stuck++;
      continue;
    }
    for (let i = 0; i < keys.length; i++) p.setSelectedAtKey(keys[i], false);
    for (let i = 0; i < keys.length; i++) p.setSelectedAtKey(keys[i] + shift, true);
    moved++;
  }
  if (!moved) fail('NOT_FOUND', a.dir > 0 ? 'Already at the last keyframes.' : 'Already at the first keyframes.');
  if (stuck) warn(plural(stuck, 'property', 'properties') + ' had no more keyframes in that direction.');
  return { summary: a.dir > 0 ? 'Selected the next keyframes.' : 'Selected the previous keyframes.', count: moved, read: readSelection() };
}

export function registerEasing(): void {
  handle('easing.read', readSelection);
  handle('easing.apply', apply);
  handle('easing.interp', interp);
  handle('easing.step', step);
}
