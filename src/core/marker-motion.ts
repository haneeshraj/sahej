/**
 * Marker Motion: pure planning and expression generation, shared by the host (which applies it)
 * and the unit tests. ES3-library safe: it is compiled into the After Effects host script.
 *
 * Behaviour, established from the reference tool (SyncAssistant V1, whose preset carries the
 * expressions it uses) and the Sahaj spec:
 * - Copier ("Regressive" in the reference): the selected animation restarts at every marker.
 * - Grow, step method (the Sahaj spec's table): repetition n (0-based) is shifted by n x the
 *   animation's change, so 100->120 becomes 120->140, 140->160...
 * - Grow, integrate method (the reference's "Integrated (additive)"): the running integral of
 *   the repeated animation, i.e. the keys act as a speed pulse that accumulates. Live only.
 * - Timing offset and bounce come from the reference's "Timing Offset" and "Bounce" controls.
 */

export interface CopyPlan {
  /** Position of the marker in time order, 0-based: the Grow multiplier. */
  repetition: number;
  /** Where the group's first key lands. */
  start: number;
  /** Destination time for each base key that is written (same order as `keyIndices`). */
  times: number[];
  /** Indices into the base keys that are written in this repetition. */
  keyIndices: number[];
  /** True when this repetition would land exactly on the source keys (left untouched). */
  skipped: boolean;
}

export interface PlanOptions {
  /** Shift of every repetition relative to its marker, seconds. */
  offset: number;
  /** A repetition stops where the next one starts. */
  truncate: boolean;
  /** Time tolerance, seconds (use a fraction of a frame). */
  eps: number;
}

/** Sorted copy of the marker times without duplicates (within eps). */
export function uniqueSorted(times: number[], eps: number): number[] {
  const s = times.slice(0).sort((a, b) => a - b);
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (out.length === 0 || s[i] - out[out.length - 1] > eps) out.push(s[i]);
  }
  return out;
}

/**
 * Plan the repetitions of one property's base keys.
 * @param anchor time of the group's first selected key (all properties of a group share it, so
 *   their relative timing survives)
 * @param baseTimes times of this property's selected keys, ascending
 * @param markers marker times
 */
export function planCopies(anchor: number, baseTimes: number[], markers: number[], o: PlanOptions): CopyPlan[] {
  const ms = uniqueSorted(markers, o.eps);
  const plans: CopyPlan[] = [];
  for (let j = 0; j < ms.length; j++) {
    const start = ms[j] + o.offset;
    const next = j + 1 < ms.length ? ms[j + 1] + o.offset : Infinity;
    const skipped = Math.abs(start - anchor) <= o.eps;
    const times: number[] = [];
    const keyIndices: number[] = [];
    if (!skipped) {
      for (let i = 0; i < baseTimes.length; i++) {
        const t = start + (baseTimes[i] - anchor);
        if (o.truncate && t >= next - o.eps) break;
        times.push(t);
        keyIndices.push(i);
      }
    }
    plans.push({ repetition: j, start: start, times: times, keyIndices: keyIndices, skipped: skipped });
  }
  return plans;
}

export type Value = number | number[];

/** a + b*s for numbers or equal-length number arrays. */
export function addScaled(a: Value, b: Value, s: number): Value {
  if (typeof a === 'number' && typeof b === 'number') return a + b * s;
  const av = a as number[];
  const bv = b as number[];
  const out: number[] = [];
  for (let i = 0; i < av.length; i++) out.push(av[i] + (i < bv.length ? bv[i] : 0) * s);
  return out;
}

/** b - a for numbers or equal-length number arrays. */
export function difference(a: Value, b: Value): Value {
  return addScaled(b, a, -1);
}

/** Value written for base key `v` in repetition `n` (0-based). */
export function grownValue(v: Value, change: Value, n: number): Value {
  return addScaled(v, change, n);
}

// ---------------------------------------------------------------------------------------------
// Live output: an expression on the property itself. valueAtTime() on the property an expression
// belongs to returns its keyframed (pre-expression) value, so the selected keys stay the source.

export const LIVE_TAG = '// Sahaj Marker Motion';

export interface LiveOptions {
  source: 'layer' | 'comp';
  mode: 'copier' | 'step' | 'integrate';
  /** Group anchor (first selected key of the group), seconds. */
  anchor: number;
  /** Length of the group's animation, seconds (> 0). */
  duration: number;
  /** This property's first and last selected key times (the Grow change is measured between them). */
  first: number;
  last: number;
  /** Seconds. */
  offset: number;
  bounce: { enabled: boolean; amount: number; frequency: number; resistance: number };
}

function num(v: number): string {
  const r = Math.round(v * 1e6) / 1e6;
  return String(r);
}

/** Build the expression for one property. Works in both of After Effects' expression engines. */
export function buildLiveExpression(o: LiveOptions): string {
  const label =
    o.mode === 'copier' ? 'Copier' : o.mode === 'step' ? 'Grow (step)' : 'Grow (integrate)';
  const src = o.source === 'comp' ? 'thisComp.marker' : 'thisLayer.marker';
  const b = o.bounce;
  const bounce = b.enabled && o.mode !== 'integrate';
  const lines = [
    LIVE_TAG + ' · ' + label + ' · ' + (o.source === 'comp' ? 'composition' : 'layer') + ' markers',
    '// Replays this property\'s keys from ' + num(o.anchor) + 's to ' + num(o.anchor + o.duration) + 's at every marker.',
    '// Remove with Sahaj (Marker Motion › Remove live) or delete this expression to get the keys back.',
    'var M = ' + src + ', T0 = ' + num(o.anchor) + ', D = ' + num(o.duration) + ', OFF = ' + num(o.offset) + ';',
    'var A = ' + num(o.first) + ', B = ' + num(o.last) + ';',
    '(function () {',
    '  var tt = time - OFF, n = 0;',
    '  if (M.numKeys > 0) { n = M.nearestKey(tt).index; if (M.key(n).time > tt) n--; }',
    '  if (n < 1) return value;',
    '  var local = tt - M.key(n).time;',
  ];
  if (o.mode === 'integrate') {
    lines.push(
      '  var fd = thisComp.frameDuration, steps = Math.max(1, Math.floor(D / fd) + 1);',
      '  var zero = mul(valueAtTime(T0), 0), pre = [zero], acc = zero, k;',
      '  for (k = 0; k < steps; k++) { acc = add(acc, valueAtTime(T0 + k * fd)); pre.push(acc); }',
      '  var vEnd = valueAtTime(T0 + D), total = zero;',
      '  function area(frames) {',
      '    if (frames <= steps) return pre[frames];',
      '    return add(pre[steps], mul(vEnd, frames - steps));',
      '  }',
      '  for (k = 1; k <= n; k++) {',
      '    var a = M.key(k).time, e = k < n ? M.key(k + 1).time : tt;',
      '    var frames = Math.max(0, Math.floor((e - a) / fd + 1e-6) + (k < n ? 0 : 1));',
      '    total = add(total, area(frames));',
      '  }',
      '  return add(valueAtTime(M.key(1).time + OFF), mul(total, fd));',
      '})();',
    );
    return lines.join('\n');
  }
  lines.push('  var v = valueAtTime(T0 + Math.min(Math.max(local, 0), D));');
  if (o.mode === 'step') {
    lines.push('  v = add(v, mul(sub(valueAtTime(B), valueAtTime(A)), n - 1));');
  }
  if (bounce) {
    lines.push(
      '  if (local > D) {',
      '    var amp = ' + num(b.amount / 2.5) + ', freq = ' + num(b.frequency / 20) + ', decay = ' + num(b.resistance / 20) + ';',
      '    var s = local - D, vel = velocityAtTime(T0 + D - thisComp.frameDuration / 10);',
      '    v = add(v, mul(vel, amp * Math.sin(freq * s * 2 * Math.PI) / Math.exp(decay * s) / 100));',
      '  }',
    );
  }
  lines.push('  return v;', '})();');
  return lines.join('\n');
}

export function isLiveExpression(expr: string): boolean {
  return expr.indexOf(LIVE_TAG) === 0;
}
