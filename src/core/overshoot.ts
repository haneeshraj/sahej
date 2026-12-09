/**
 * Overshoot: what happens after a keyframe where a move arrives with speed and stops.
 * - Inertia: the motion carries on past the keyframe and swings back and forth around it, dying
 *   down like a spring.
 * - Bounce: it bounces back off the keyframe, like a ball off the floor, each bounce lower.
 * The live expression and the keyframes the host writes both come from this file, and the unit
 * tests hold them to the same curve. ES3-safe: the host imports this.
 */
import { num } from './motion-expr.ts';

export const OVERSHOOT_TAG = '// Sahaj Overshoot';

export type OvershootKind = 'inertia' | 'bounce';

export interface OvershootOptions {
  kind: OvershootKind;
  /**
   * Inertia: how far it carries on, as a share of the arriving speed (1 keeps the speed it arrived
   * with). Bounce: elasticity, the share of its speed each bounce keeps (0 to 0.95).
   */
  amount: number;
  /** Inertia: swings per second. Bounce: bounces per second at the start (the first lasts 1 / frequency s). */
  frequency: number;
  /** Inertia only: how quickly the swings die down, per second. */
  decay: number;
}

/** A bounce ends when it keeps less than this share of the arriving speed. */
const BOUNCE_END = 0.001;
/** Inertia ends when the swing is a thousandth of where it started. */
const INERTIA_END = Math.log(1000);

export function normalizeOvershoot(o: OvershootOptions): OvershootOptions {
  const fin = (v: number, d: number) => (typeof v === 'number' && isFinite(v) ? v : d);
  const bounce = o.kind === 'bounce';
  const amount = fin(o.amount, bounce ? 0.5 : 1);
  return {
    kind: bounce ? 'bounce' : 'inertia',
    amount: bounce ? Math.max(0, Math.min(0.95, amount)) : Math.max(0, Math.min(3, amount)),
    frequency: Math.max(0.1, Math.min(30, fin(o.frequency, bounce ? 2 : 3))),
    decay: Math.max(0.1, Math.min(50, fin(o.decay, 6))),
  };
}

/** Seconds from the keyframe until the overshoot is over. */
export function settleTime(o: OvershootOptions): number {
  if (o.kind === 'bounce') return o.amount > 0 ? 1 / o.frequency / (1 - o.amount) : 0;
  return INERTIA_END / o.decay;
}

/**
 * The overshoot `t` seconds after the keyframe, along the direction the move arrived in, for a
 * move that arrives at `speed` (units per second, 0 or more). Positive carries on past the
 * keyframe; negative is back the way it came.
 */
export function overshootAt(o: OvershootOptions, speed: number, t: number): number {
  if (!(t > 0) || !(speed > 0)) return 0;
  if (o.kind === 'bounce') {
    let sk = o.amount * speed;
    let dur = 1 / o.frequency;
    let start = 0;
    const g2 = o.amount * speed * o.frequency;
    while (start + dur <= t && sk > BOUNCE_END * speed) {
      start += dur;
      sk *= o.amount;
      dur *= o.amount;
    }
    if (sk <= BOUNCE_END * speed) return 0;
    const u = t - start;
    return -(sk * u - g2 * u * u);
  }
  if (t >= settleTime(o)) return 0;
  const w = 2 * Math.PI * o.frequency;
  return ((o.amount * speed) / w) * Math.sin(w * t) * Math.exp(-o.decay * t);
}

/** The rate of change of `overshootAt` (units per second), used for keyframe speeds. */
export function overshootSpeed(o: OvershootOptions, speed: number, t: number): number {
  if (!(speed > 0) || t < 0) return 0;
  if (o.kind === 'bounce') {
    let sk = o.amount * speed;
    let dur = 1 / o.frequency;
    let start = 0;
    const g2 = o.amount * speed * o.frequency;
    while (start + dur <= t && sk > BOUNCE_END * speed) {
      start += dur;
      sk *= o.amount;
      dur *= o.amount;
    }
    if (sk <= BOUNCE_END * speed) return 0;
    return -(sk - 2 * g2 * (t - start));
  }
  if (t >= settleTime(o)) return 0;
  const w = 2 * Math.PI * o.frequency;
  const a = (o.amount * speed) / w;
  return a * Math.exp(-o.decay * t) * (w * Math.cos(w * t) - o.decay * Math.sin(w * t));
}

/** One keyframe of a baked overshoot, `t` seconds after the keyframe it follows. */
export interface OvershootKey {
  t: number;
  /** The overshoot there, along the arriving direction (see overshootAt). */
  offset: number;
  /** Speed arriving at and leaving the key, along the arriving direction (units per second). */
  inSpeed: number;
  outSpeed: number;
  /** Keyframe influence arriving and leaving, percent. */
  inInfluence: number;
  outInfluence: number;
}

/**
 * A Bezier segment in After Effects' terms, over time 0 to 1: from y0, leaving at slope s0 with
 * influence a, to y1, arriving at slope s1 with influence b. Its value at time x.
 */
export function segmentValue(a: number, b: number, y0: number, y1: number, s0: number, s1: number, x: number): number {
  const p1y = y0 + s0 * a;
  const p2y = y1 - s1 * b;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    const xm = 3 * m * (1 - m) * (1 - m) * a + 3 * m * m * (1 - m) * (1 - b) + m * m * m;
    if (xm < x) lo = m;
    else hi = m;
  }
  const u = (lo + hi) / 2;
  const v = 1 - u;
  return v * v * v * y0 + 3 * u * v * v * p1y + 3 * u * u * v * p2y + u * u * u * y1;
}

/** The influences (shares of the segment, a + b at most 1) that make that segment follow f best. */
function fitInfluences(f: (x: number) => number, y0: number, y1: number, s0: number, s1: number): number[] {
  const xs: number[] = [];
  const fx: number[] = [];
  for (let i = 1; i < 16; i++) {
    xs.push(i / 16);
    fx.push(f(i / 16));
  }
  const err = (a: number, b: number) => {
    let e = 0;
    for (let i = 0; i < xs.length; i++) {
      const d = Math.abs(segmentValue(a, b, y0, y1, s0, s1, xs[i]) - fx[i]);
      if (d > e) e = d;
    }
    return e;
  };
  let best = [1 / 3, 1 / 3];
  let bestErr = err(best[0], best[1]);
  let step = 0.1;
  // Coarse to fine around the best so far.
  for (let round = 0; round < 4; round++) {
    const ca = best[0];
    const cb = best[1];
    for (let i = -4; i <= 4; i++) {
      for (let j = -4; j <= 4; j++) {
        const a = Math.max(0.01, Math.min(0.99, ca + i * step));
        const b = Math.max(0.01, Math.min(0.99, cb + j * step));
        if (a + b > 1) continue;
        const e = err(a, b);
        if (e < bestErr) {
          bestErr = e;
          best = [a, b];
        }
      }
    }
    step /= 4;
  }
  return best;
}

/** Influences for inertia keys: they depend only on frequency and decay, so each pair is fitted once. */
const fits: { [key: string]: number[] } = {};

function inertiaInfluences(o: OvershootOptions): number[] {
  const id = o.frequency + ',' + o.decay;
  if (fits.hasOwnProperty(id)) return fits[id];
  const w = 2 * Math.PI * o.frequency;
  const t0 = Math.atan2(w, o.decay) / w;
  const half = Math.PI / w;
  const m0 = overshootAt(o, 1, t0);
  // From the keyframe to the first turning point, then from one turning point to the next
  // (every swing has the same shape, smaller each time).
  const first = fitInfluences((x) => overshootAt(o, 1, x * t0) / m0, 0, 1, (overshootSpeed(o, 1, 0) * t0) / m0, 0);
  const r = -overshootAt(o, 1, t0 + half) / m0;
  const swing = fitInfluences((x) => overshootAt(o, 1, t0 + x * half) / m0, 1, -r, 0, 0);
  fits[id] = [first[0], first[1], swing[0], swing[1]];
  return fits[id];
}

/**
 * The keyframes that draw the overshoot after a keyframe the move arrives at with `speed`:
 * the turning points of each swing or bounce, with Bezier speeds and influences that follow the
 * curve, and the point where it settles. The first entry is the keyframe itself (only its
 * outgoing speed and influence change). Times snap to the frame grid (`frame` seconds) and stop
 * before `limit` seconds (the next keyframe), so no key lands between frames or on another key.
 */
export function overshootKeys(o: OvershootOptions, speed: number, limit: number, frame: number): OvershootKey[] {
  const third = 100 / 3;
  const raw: OvershootKey[] = [{ t: 0, offset: 0, inSpeed: speed, outSpeed: overshootSpeed(o, speed, 0), inInfluence: third, outInfluence: third }];
  if (!(speed > 0)) return raw;
  if (o.kind === 'bounce') {
    // Each bounce is a parabola: a key at its top (speed 0) and one where it lands. A Bezier
    // with a third of the time as influence on both ends draws a parabola exactly. Bounces
    // shorter than two frames could not be seen, so the keys stop there.
    let sk = o.amount * speed;
    let dur = 1 / o.frequency;
    let start = 0;
    while (sk > BOUNCE_END * speed && (!(frame > 0) || dur >= 2 * frame)) {
      raw.push({ t: start + dur / 2, offset: -(sk * dur) / 4, inSpeed: 0, outSpeed: 0, inInfluence: third, outInfluence: third });
      start += dur;
      const next = sk * o.amount;
      raw.push({ t: start, offset: 0, inSpeed: sk, outSpeed: -next, inInfluence: third, outInfluence: third });
      sk = next;
      dur *= o.amount;
    }
    // It comes to rest where it lands last.
    if (raw.length > 1) raw[raw.length - 1].outSpeed = 0;
  } else {
    // A damped swing: a key at each turning point (speed 0), until the swing is under 1% of
    // the first, then one where it comes to rest.
    const w = 2 * Math.PI * o.frequency;
    const phase = Math.atan2(w, o.decay);
    const first = Math.abs(overshootAt(o, speed, phase / w));
    const inf = inertiaInfluences(o);
    raw[0].outInfluence = inf[0] * 100;
    for (let k = 0; k < 200; k++) {
      const t = (phase + k * Math.PI) / w;
      const off = overshootAt(o, speed, t);
      if (Math.abs(off) < 0.01 * first) {
        raw.push({ t: (k * Math.PI) / w, offset: 0, inSpeed: 0, outSpeed: 0, inInfluence: third, outInfluence: third });
        break;
      }
      raw.push({ t: t, offset: off, inSpeed: 0, outSpeed: 0, inInfluence: (k === 0 ? inf[1] : inf[3]) * 100, outInfluence: inf[2] * 100 });
    }
  }
  const out: OvershootKey[] = [raw[0]];
  let prev = 0;
  for (let i = 1; i < raw.length; i++) {
    const t = frame > 0 ? Math.round(raw[i].t / frame) * frame : raw[i].t;
    if (t <= prev + 1e-9 || t >= limit - 1e-9) continue;
    const k = raw[i];
    out.push({ t: t, offset: k.offset, inSpeed: k.inSpeed, outSpeed: k.outSpeed, inInfluence: k.inInfluence, outInfluence: k.outInfluence });
    prev = t;
  }
  // Cut short by the next keyframe: the last key leaves at rest.
  if (out.length > 1 && out.length < raw.length) out[out.length - 1].outSpeed = 0;
  return out;
}

function describe(o: OvershootOptions): string {
  return o.kind === 'bounce'
    ? 'Bounce · elasticity ' + num(Math.round(o.amount * 100)) + '%, ' + num(o.frequency) + ' per second'
    : 'Inertia · amount ' + num(Math.round(o.amount * 100)) + '%, ' + num(o.frequency) + ' swings per second, decay ' + num(o.decay);
}

/**
 * The live expression: the overshoot after every keyframe where the motion stops (the last
 * keyframe, or one followed by a keyframe of the same value), from the speed it arrives with.
 * Works in both expression engines.
 */
export function buildOvershootExpression(input: OvershootOptions): string {
  const o = normalizeOvershoot(input);
  const bounce = o.kind === 'bounce';
  const lines = [
    OVERSHOOT_TAG + ' · ' + describe(o),
    '// After each keyframe where the motion stops. Remove with Sahaj (' + (bounce ? 'Bounce' : 'Inertia') + ' › Remove) or delete this expression.',
    'var AMOUNT = ' + num(o.amount) + ', FREQ = ' + num(o.frequency) + ', DECAY = ' + num(o.decay) + ';',
    'function sahajAtRest(a, b) {',
    '  if (a instanceof Array) { for (var j = 0; j < a.length; j++) if (Math.abs(a[j] - b[j]) > 1e-6) return false; return true; }',
    '  return Math.abs(a - b) <= 1e-6;',
    '}',
  ];
  if (bounce) {
    lines.push(
      'var SETTLE = AMOUNT > 0 ? 1 / FREQ / (1 - AMOUNT) : 0;',
      'function sahajSwing(t, s) {',
      '  var sk = AMOUNT * s, dur = 1 / FREQ, start = 0, g2 = AMOUNT * s * FREQ;',
      '  while (start + dur <= t && sk > ' + BOUNCE_END + ' * s) { start += dur; sk *= AMOUNT; dur *= AMOUNT; }',
      '  if (sk <= ' + BOUNCE_END + ' * s) return 0;',
      '  var u = t - start;',
      '  return g2 * u * u - sk * u;',
      '}',
    );
  } else {
    lines.push(
      'var SETTLE = Math.log(1000) / DECAY, W = 2 * Math.PI * FREQ;',
      'function sahajSwing(t, s) { return AMOUNT * s / W * Math.sin(W * t) * Math.exp(-DECAY * t); }',
    );
  }
  lines.push(
    'var out = value, n = 0;',
    'if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }',
    'for (var i = n; i >= 1 && time - key(i).time < SETTLE; i--) {',
    '  if (i < numKeys && !sahajAtRest(key(i).value, key(i + 1).value)) continue;',
    '  var v = velocityAtTime(key(i).time - thisComp.frameDuration / 10);',
    '  var s = v instanceof Array ? length(v) : Math.abs(v);',
    '  if (s > 1e-6) out = add(out, mul(v, sahajSwing(time - key(i).time, s) / s));',
    '}',
    'out;',
  );
  return lines.join('\n');
}

export function isOvershootExpression(expr: string): boolean {
  return !!expr && expr.indexOf(OVERSHOOT_TAG) === 0;
}

/** Which kind an overshoot expression draws, from its first line. */
export function overshootKindOf(expr: string): OvershootKind | null {
  if (!isOvershootExpression(expr)) return null;
  const line = expr.split('\n')[0];
  return line.indexOf('· Bounce') >= 0 ? 'bounce' : 'inertia';
}
