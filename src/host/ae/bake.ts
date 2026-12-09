/** Baking: turning what a property shows (expression included) into keyframes. */
import { keyFramesToKeep } from '../../core/vertex-nulls.ts';
import { isArray } from '../runtime/util.ts';
import { frameTime } from './comp.ts';
import type { Prop } from './keys.ts';

function same(a: any, b: any): boolean {
  if (isArray(a)) {
    const x = a as number[];
    const y = b as number[];
    for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 1e-6) return false;
    return true;
  }
  return Math.abs(a - b) <= 1e-6;
}

/**
 * Key every frame from t0 to t1 with the value the property shows now, keeping only the frames
 * where it changes and the ends of held stretches; then remove the expression. The old keyframes
 * go. Returns the keyframes written (0 when it never changes: the value is set instead).
 */
export function bakeFrames(comp: CompItem, p: Prop, t0: number, t1: number): number {
  const fd = comp.frameDuration;
  const first = Math.max(0, Math.ceil(t0 / fd - 1e-6));
  const last = Math.max(first, Math.floor(t1 / fd - 1e-6));
  const times: number[] = [];
  const values: any[] = [];
  for (let f = first; f <= last; f++) {
    times.push(frameTime(comp, f));
    values.push(p.valueAtTime(frameTime(comp, f), false));
  }
  const keep = keyFramesToKeep((i, j) => same(values[i], values[j]), values.length);
  p.expression = '';
  while (p.numKeys > 0) p.removeKey(p.numKeys);
  if (keep.length === 1) {
    p.setValue(values[keep[0]]);
    return 0;
  }
  const kt: number[] = [];
  const kv: any[] = [];
  for (let i = 0; i < keep.length; i++) {
    kt.push(times[keep[i]]);
    kv.push(values[keep[i]]);
  }
  p.setValuesAtTimes(kt, kv);
  return kt.length;
}
