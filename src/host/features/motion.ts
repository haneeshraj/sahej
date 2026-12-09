/**
 * Motion (host): Loop, Wiggle and Overshoot. Expressions and the overshoot curve come from
 * src/core; this file finds the properties, writes the expressions or keyframes, and removes
 * only what Sahaj put there.
 */
import type { LoopArgs, MotionResult, OvershootArgs, OvershootResult, WiggleArgs } from '../../shared/api/motion.ts';
import {
  buildLoopExpression,
  buildWiggleExpression,
  effectNames,
  isLoopExpression,
  isWiggleExpression,
  quote,
} from '../../core/motion-expr.ts';
import {
  buildOvershootExpression,
  isOvershootExpression,
  normalizeOvershoot,
  overshootKeys,
  overshootKindOf,
} from '../../core/overshoot.ts';
import type { OvershootKind, OvershootOptions } from '../../core/overshoot.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { clamp, isArray, plural } from '../runtime/util.ts';
import { requireComp, undoable, withUnlocked } from '../ae/comp.ts';
import { isNumericValue } from '../ae/keys.ts';
import type { Prop } from '../ae/keys.ts';
import { describeProp, layerOf, selectedKeyframes, selectedLayers, selectedLeafProperties } from '../ae/selection.ts';
import { eachLeaf, propsWithExpression } from '../ae/walk.ts';

// ---- shared ---------------------------------------------------------------------------------------

/** Selected properties; else, from each selected layer, what `fromLayer` picks. */
function targets(comp: CompItem, fromLayer: (layer: Layer) => Prop[]): Prop[] {
  const leaves = selectedLeafProperties(comp);
  if (leaves.length) return leaves;
  const out: Prop[] = [];
  const layers = selectedLayers(comp);
  for (let i = 0; i < layers.length; i++) {
    const own = fromLayer(layers[i]);
    for (let k = 0; k < own.length; k++) out.push(own[k]);
  }
  return out;
}

/** Every property of the layer with two or more keyframes that can take an expression. */
function keyedProps(layer: Layer): Prop[] {
  const out: Prop[] = [];
  eachLeaf(layer, (p) => {
    if (p.numKeys >= 2 && p.canSetExpression) out.push(p);
  });
  return out;
}

function named(list: string[]): string {
  if (list.length <= 3) return list.join(', ');
  return list.slice(0, 3).join(', ') + ' and ' + plural(list.length - 3, 'other');
}

/**
 * Put an expression on a property, replacing one of Sahaj's own of the same kind silently and
 * anything else with a note. If After Effects reports an error, the old expression comes back.
 */
function putExpression(p: Prop, expr: string, own: (e: string) => boolean, replaced: string[]): boolean {
  const layer = layerOf(p);
  return withUnlocked(layer, () => {
    const old = p.expression;
    const wasOn = p.expressionEnabled;
    p.expression = expr;
    p.expressionEnabled = true;
    try {
      p.valueAtTime(layer.containingComp.time, false);
    } catch (e) {
      // The error is in expressionError.
    }
    if (p.expressionError) {
      const err = p.expressionError;
      p.expression = old;
      p.expressionEnabled = wasOn;
      warn(describeProp(p) + ' could not take the expression (' + err + '), so it was left as it was.');
      return false;
    }
    if (old && !own(old)) replaced.push(describeProp(p));
    return true;
  });
}

function noteReplaced(replaced: string[]): void {
  if (replaced.length) warn('Replaced the expression that was on ' + named(replaced) + '.');
}

/** Remove the expressions `test` recognises from the selected properties, else from the selected layers. */
function removeExpressions(comp: CompItem, test: (e: string) => boolean, what: string, after?: (p: Prop, expr: string) => void): MotionResult {
  let props: Prop[] = [];
  const leaves = selectedLeafProperties(comp);
  for (let i = 0; i < leaves.length; i++) if (leaves[i].expression && test(leaves[i].expression)) props.push(leaves[i]);
  if (!props.length) props = propsWithExpression(selectedLayers(comp), test);
  if (!props.length) fail('NOT_FOUND', 'No ' + what + ' on the selected properties or layers.');
  return undoable('Remove ' + what, () => {
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      const expr = p.expression;
      withUnlocked(layerOf(p), () => {
        p.expression = '';
      });
      if (after) after(p, expr);
    }
    const n = props.length;
    return { summary: 'Removed ' + what + ' from ' + plural(n, 'property', 'properties') + '.', count: n, properties: n };
  });
}

// ---- Loop -----------------------------------------------------------------------------------------

const LOOP_TYPES: { [t: string]: boolean } = { cycle: true, pingpong: true, offset: true, continue: true };

function loopApply(a: LoopArgs): MotionResult {
  const comp = requireComp();
  const type = LOOP_TYPES.hasOwnProperty(a.type) ? a.type : 'cycle';
  const side = a.side === 'in' || a.side === 'both' ? a.side : 'out';
  const props = targets(comp, keyedProps);
  if (!props.length) fail('NO_SELECTION', 'Select animated layers, or the properties to loop.');
  const expr = buildLoopExpression({ type: type, side: side });
  return undoable('Loop', () => {
    const replaced: string[] = [];
    const few: string[] = [];
    let n = 0;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.numKeys < 2) {
        few.push(describeProp(p));
        continue;
      }
      if (!p.canSetExpression) continue;
      if (putExpression(p, expr, isLoopExpression, replaced)) n++;
    }
    if (few.length) warn(named(few) + (few.length === 1 ? ' has' : ' have') + ' fewer than two keyframes, so nothing to loop.');
    noteReplaced(replaced);
    if (!n && few.length) fail('NOT_FOUND', 'Loop needs two or more keyframes on a property.');
    return { summary: 'Looped ' + plural(n, 'property', 'properties') + '.', count: n, properties: n };
  });
}

// ---- Wiggle ---------------------------------------------------------------------------------------

const SLIDER = 'ADBE Slider Control';

function positionParts(layer: Layer): Prop[] {
  const tr = layer.property('ADBE Transform Group') as PropertyGroup;
  if (!tr) return [];
  const pos = tr.property('ADBE Position') as unknown as Prop;
  if (!pos) return [];
  if (pos.dimensionsSeparated) {
    const out: Prop[] = [tr.property('ADBE Position_0') as unknown as Prop, tr.property('ADBE Position_1') as unknown as Prop];
    if ((layer as AVLayer).threeDLayer) out.push(tr.property('ADBE Position_2') as unknown as Prop);
    return out;
  }
  return [pos];
}

/** The layer's Slider Control called `name`, made if missing (or a fresh name when that one is not a slider). */
function slider(layer: Layer, name: string, value: number): string {
  const fx = layer.property('ADBE Effect Parade') as PropertyGroup;
  let use = name;
  for (let n = 2; n < 100; n++) {
    const found = fx.property(use) as PropertyGroup;
    if (!found) break;
    if (found.matchName === SLIDER) {
      (found.property(1) as unknown as Prop).setValue(value);
      return use;
    }
    use = name + ' ' + n;
  }
  const made = fx.addProperty(SLIDER) as PropertyGroup;
  made.name = use;
  (made.property(1) as unknown as Prop).setValue(value);
  return use;
}

function wiggleApply(a: WiggleArgs): MotionResult {
  const comp = requireComp();
  const frequency = clamp(typeof a.frequency === 'number' ? a.frequency : 2, 0, 100);
  const amount = typeof a.amount === 'number' && isFinite(a.amount) ? a.amount : 20;
  const seed = Math.round(typeof a.seed === 'number' && isFinite(a.seed) ? a.seed : 1);
  const loop = typeof a.loop === 'number' && a.loop > 0 ? clamp(a.loop, 0.1, 3600) : 0;
  const axes = a.axes === 'x' || a.axes === 'y' ? a.axes : 'all';
  const props = targets(comp, positionParts);
  if (!props.length) fail('NO_SELECTION', 'Select layers (their Position wiggles), or the properties to wiggle.');
  return undoable('Wiggle', () => {
    const replaced: string[] = [];
    const skipped: string[] = [];
    let n = 0;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p.canSetExpression || !isNumericValue(p)) {
        skipped.push(describeProp(p));
        continue;
      }
      // A separated dimension is one number: X and Y only apply to whole Positions.
      const sep = p.matchName === 'ADBE Position_0' || p.matchName === 'ADBE Position_1' || p.matchName === 'ADBE Position_2';
      if (sep && axes !== 'all' && p.matchName !== (axes === 'x' ? 'ADBE Position_0' : 'ADBE Position_1')) continue;
      const layer = layerOf(p);
      let fc: string | undefined;
      let ac: string | undefined;
      if (a.sliders) {
        // Sliders per property, so wiggling Rotation later leaves the Position wiggle as it was.
        // X, Y and Z of a separated Position share one pair.
        const base = sep ? 'Position' : p.name;
        withUnlocked(layer, () => {
          fc = slider(layer, base + ' Wiggle Frequency', frequency);
          ac = slider(layer, base + ' Wiggle Amount', amount);
        });
      }
      const expr = buildWiggleExpression({
        frequency: frequency,
        amount: amount,
        seed: seed,
        loop: loop,
        axes: sep || p.propertyValueType === PropertyValueType.OneD ? 'all' : axes,
        frequencyControl: fc,
        amountControl: ac,
      });
      if (putExpression(p, expr, isWiggleExpression, replaced)) n++;
    }
    if (skipped.length) warn(named(skipped) + ' cannot wiggle (not a number value, or no expressions): skipped.');
    noteReplaced(replaced);
    if (!n) fail('NOT_FOUND', 'Nothing could wiggle: select number properties such as Position, Rotation or Opacity.');
    return { summary: 'Wiggled ' + plural(n, 'property', 'properties') + '.', count: n, properties: n };
  });
}

/** After a wiggle goes, its sliders go too when no other expression on the layer reads them. */
function removeUnusedSliders(p: Prop, expr: string): void {
  const names = effectNames(expr);
  if (!names.length) return;
  const layer = layerOf(p);
  const fx = layer.property('ADBE Effect Parade') as PropertyGroup;
  for (let i = 0; i < names.length; i++) {
    const ref = 'effect(' + quote(names[i]) + ')';
    if (propsWithExpression([layer], (e) => e.indexOf(ref) >= 0).length) continue;
    const found = fx.property(names[i]) as PropertyGroup;
    if (found && found.matchName === SLIDER) withUnlocked(layer, () => found.remove());
  }
}

// ---- Overshoot ------------------------------------------------------------------------------------

function overshootOptions(a: OvershootArgs): OvershootOptions {
  return normalizeOvershoot({
    kind: a.kind === 'bounce' ? 'bounce' : 'inertia',
    amount: (typeof a.amount === 'number' ? a.amount : a.kind === 'bounce' ? 50 : 100) / 100,
    frequency: a.frequency,
    decay: a.decay,
  });
}

function sameValue(a: any, b: any): boolean {
  if (isArray(a)) {
    const x = a as number[];
    const y = b as number[];
    for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 1e-6) return false;
    return true;
  }
  return Math.abs(a - b) <= 1e-6;
}

/** Overshoot keys can be written for numbers, 2D and 3D values (not colors or shapes). */
function keyable(p: Prop): boolean {
  const t = p.propertyValueType;
  return (
    t === PropertyValueType.OneD ||
    t === PropertyValueType.TwoD ||
    t === PropertyValueType.ThreeD ||
    t === PropertyValueType.TwoD_SPATIAL ||
    t === PropertyValueType.ThreeD_SPATIAL
  );
}

function spatialType(p: Prop): boolean {
  const t = p.propertyValueType;
  return t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL;
}

/** Temporal ease for a speed along `dir`: one value along the path for spatial properties, else one per dimension. */
function easeAlong(p: Prop, dir: number[], speed: number, influence: number): KeyframeEase[] {
  const inf = clamp(influence, 0.1, 100);
  const t = p.propertyValueType;
  if (spatialType(p)) return [new KeyframeEase(Math.abs(speed), inf)];
  if (t === PropertyValueType.OneD) return [new KeyframeEase(dir[0] * speed, inf)];
  const n = t === PropertyValueType.TwoD ? 2 : 3;
  const out: KeyframeEase[] = [];
  for (let i = 0; i < n; i++) out.push(new KeyframeEase((dir[i] || 0) * speed, inf));
  return out;
}

/** The rate of change arriving at t0: a second-order difference over two steps of h, or one step. */
function arrival(p: Prop, t0: number, h: number, twoSteps: boolean): number[] {
  const a = p.valueAtTime(t0, true) as any;
  const b = p.valueAtTime(t0 - h, true) as any;
  const c = twoSteps ? (p.valueAtTime(t0 - 2 * h, true) as any) : null;
  const rate = (x: number, y: number, z: number) => (twoSteps ? (3 * x - 4 * y + z) / (2 * h) : (x - y) / h);
  const out: number[] = [];
  if (a instanceof Array) for (let i = 0; i < a.length; i++) out.push(rate(a[i], b[i], c ? c[i] : 0));
  else out.push(rate(a, b, c === null ? 0 : c));
  return out;
}

interface Tally {
  keys: number;
  done: number;
  eased: number;
  moving: number;
  fast: number;
}

/**
 * Write the overshoot after key `k`, counting what happened in `tally`. Keys after `k` move up
 * in index, so callers go from the last key to the first.
 */
function overshootAfter(comp: CompItem, p: Prop, k: number, o: OvershootOptions, explicit: boolean, tally: Tally): void {
  if (k < 2) return;
  const n = p.numKeys;
  const t0 = p.keyTime(k);
  const v0 = p.keyValue(k) as any;
  if (k < n && !sameValue(v0, p.keyValue(k + 1))) {
    if (explicit) tally.moving++;
    return;
  }
  // The speed it arrives with, from the two frames before the keyframe (exact for a straight or
  // evenly curving approach). Whole frames: After Effects rounds times in between, which skews
  // a difference over a tiny step.
  const fd = comp.frameDuration;
  const room = t0 - p.keyTime(k - 1);
  const vel = arrival(p, t0, room >= 2 * fd - 1e-9 ? fd : Math.max(room, 1e-4), room >= 2 * fd - 1e-9);
  let speed = 0;
  for (let i = 0; i < vel.length; i++) speed += vel[i] * vel[i];
  speed = Math.sqrt(speed);
  // At rest when it arrives at under 2% of the move's average speed (an eased-in keyframe).
  const prev = p.keyValue(k - 1) as any;
  let dist = 0;
  if (v0 instanceof Array) for (let i = 0; i < v0.length; i++) dist += (v0[i] - prev[i]) * (v0[i] - prev[i]);
  else dist = (v0 - prev) * (v0 - prev);
  const average = Math.sqrt(dist) / Math.max(room, 1e-6);
  if (!(speed > 1e-4) || speed < 0.02 * average) {
    tally.eased++;
    return;
  }
  const dir: number[] = [];
  for (let i = 0; i < vel.length; i++) dir.push(vel[i] / speed);

  const layer = layerOf(p);
  const end = Math.min(comp.duration, layer.outPoint);
  const limit = Math.min(k < n ? p.keyTime(k + 1) - t0 : Infinity, end - t0);
  const keys = overshootKeys(o, speed, limit, comp.frameDuration);
  if (keys.length < 2) {
    tally.fast++;
    return;
  }

  const spatial = spatialType(p);
  const zero = v0 instanceof Array ? (v0.length === 3 ? [0, 0, 0] : [0, 0]) : null;
  // New keys first (their indices are above k, so k stays put).
  for (let j = 1; j < keys.length; j++) {
    const kk = keys[j];
    let value: any;
    if (v0 instanceof Array) {
      value = [];
      for (let i = 0; i < v0.length; i++) value.push(v0[i] + (dir[i] || 0) * kk.offset);
    } else value = v0 + dir[0] * kk.offset;
    const time = t0 + kk.t;
    p.setValueAtTime(time, value);
    const idx = p.nearestKeyIndex(time);
    if (spatial && zero) {
      try {
        p.setSpatialContinuousAtKey(idx, false);
        p.setSpatialAutoBezierAtKey(idx, false);
        (p as any).setSpatialTangentsAtKey(idx, zero, zero);
      } catch (e) {
        // Leave After Effects' own tangents.
      }
    }
    p.setTemporalContinuousAtKey(idx, false);
    p.setTemporalAutoBezierAtKey(idx, false);
    (p as any).setTemporalEaseAtKey(idx, easeAlong(p, dir, kk.inSpeed, kk.inInfluence), easeAlong(p, dir, kk.outSpeed, kk.outInfluence));
    p.setInterpolationTypeAtKey(idx, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
  }
  // The keyframe itself leaves at the overshoot's speed; how it arrives stays as it was.
  const inEase = p.keyInTemporalEase(k) as KeyframeEase[];
  const inType = p.keyInInterpolationType(k);
  if (spatial && zero) {
    try {
      const inTan = p.keyInSpatialTangent(k) as number[];
      p.setSpatialContinuousAtKey(k, false);
      p.setSpatialAutoBezierAtKey(k, false);
      (p as any).setSpatialTangentsAtKey(k, inTan, zero);
    } catch (e) {
      // Leave After Effects' own tangents.
    }
  }
  p.setTemporalContinuousAtKey(k, false);
  p.setTemporalAutoBezierAtKey(k, false);
  (p as any).setTemporalEaseAtKey(k, inEase, easeAlong(p, dir, keys[0].outSpeed, keys[0].outInfluence));
  p.setInterpolationTypeAtKey(k, inType, KeyframeInterpolationType.BEZIER);
  tally.keys += keys.length - 1;
  tally.done++;
}

function overshootApply(a: OvershootArgs): OvershootResult {
  const comp = requireComp();
  const o = overshootOptions(a);
  const name = o.kind === 'bounce' ? 'Bounce' : 'Inertia';
  if (a.output === 'live') {
    const props = targets(comp, keyedProps);
    if (!props.length) fail('NO_SELECTION', 'Select animated layers, or the properties to ' + (o.kind === 'bounce' ? 'bounce.' : 'overshoot.'));
    const expr = buildOvershootExpression(o);
    return undoable(name, () => {
      const replaced: string[] = [];
      const skipped: string[] = [];
      let n = 0;
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p.numKeys < 2 || !isNumericValue(p) || !p.canSetExpression) {
          skipped.push(describeProp(p));
          continue;
        }
        if (putExpression(p, expr, isOvershootExpression, replaced)) n++;
      }
      if (skipped.length) warn(named(skipped) + ': needs two or more number keyframes, so it was skipped.');
      noteReplaced(replaced);
      if (!n) fail('NOT_FOUND', name + ' needs a property with two or more keyframes.');
      return { summary: 'Added ' + name + ' to ' + plural(n, 'property', 'properties') + '.', count: n, properties: n, keys: 0 };
    });
  }

  // Keyframes: after the selected keys, or after every key of the selected properties or layers.
  interface Job {
    prop: Prop;
    keys: number[];
    explicit: boolean;
  }
  const jobs: Job[] = [];
  const sel = selectedKeyframes(comp);
  if (sel.length) {
    for (let i = 0; i < sel.length; i++) jobs.push({ prop: sel[i].prop, keys: sel[i].keys, explicit: true });
  } else {
    const props = targets(comp, keyedProps);
    for (let i = 0; i < props.length; i++) {
      const all: number[] = [];
      for (let k = 1; k <= props[i].numKeys; k++) all.push(k);
      jobs.push({ prop: props[i], keys: all, explicit: false });
    }
  }
  if (!jobs.length) fail('NO_SELECTION', 'Select the keyframes where the motion stops (or animated layers).');
  return undoable(name, () => {
    const tally: Tally = { keys: 0, done: 0, eased: 0, moving: 0, fast: 0 };
    const skipped: string[] = [];
    let props = 0;
    for (let i = 0; i < jobs.length; i++) {
      const p = jobs[i].prop;
      if (!keyable(p)) {
        skipped.push(describeProp(p));
        continue;
      }
      const before = tally.done;
      withUnlocked(layerOf(p), () => {
        for (let k = jobs[i].keys.length - 1; k >= 0; k--) overshootAfter(comp, p, jobs[i].keys[k], o, jobs[i].explicit, tally);
      });
      if (tally.done > before) props++;
    }
    if (skipped.length) warn(named(skipped) + ': only number, 2D and 3D values can take overshoot keyframes. Try Live.');
    if (!tally.done) {
      if (tally.eased) fail('NOT_FOUND', 'The motion arrives at rest (eased in), so there is nothing to carry on. Make the last keyframe linear, or ease only the start.');
      if (tally.moving) fail('NOT_FOUND', 'The motion carries on after the selected keyframes. ' + name + ' goes after a keyframe where it stops.');
      if (tally.fast) fail('NOT_FOUND', 'Too fast for this frame rate, or the next keyframe is too close. Lower the frequency.');
      fail('NOT_FOUND', 'Select the keyframes where the motion stops (not the first keyframe).');
    }
    if (tally.eased) warn(plural(tally.eased, 'keyframe') + ' arrived at rest (eased in), so nothing was added there.');
    return {
      summary: 'Added ' + name + ' after ' + plural(tally.done, 'keyframe') + ' (' + plural(tally.keys, 'new keyframe') + ').',
      count: tally.keys,
      properties: props,
      keys: tally.keys,
    };
  });
}

function overshootRemove(a: { kind: OvershootKind }): MotionResult {
  const comp = requireComp();
  const kind: OvershootKind = a && a.kind === 'bounce' ? 'bounce' : 'inertia';
  return removeExpressions(comp, (e) => overshootKindOf(e) === kind, kind === 'bounce' ? 'Bounce' : 'Inertia');
}

export function registerMotion(): void {
  handle('loop.apply', loopApply);
  handle('loop.remove', () => removeExpressions(requireComp(), isLoopExpression, 'Loop'));
  handle('wiggle.apply', wiggleApply);
  handle('wiggle.remove', () => removeExpressions(requireComp(), isWiggleExpression, 'Wiggle', removeUnusedSliders));
  handle('overshoot.apply', overshootApply);
  handle('overshoot.remove', overshootRemove);
}
