/**
 * Loop and Wiggle: the live expressions Sahaj puts on properties, and how they are recognised
 * again (to replace or remove them). ES3-safe: the host imports this.
 */

export const LOOP_TAG = '// Sahaj Loop';
export const WIGGLE_TAG = '// Sahaj Wiggle';

export type LoopType = 'cycle' | 'pingpong' | 'offset' | 'continue';
/** After the last keyframe, before the first, or both. */
export type LoopSide = 'out' | 'in' | 'both';

export interface LoopOptions {
  type: LoopType;
  side: LoopSide;
}

const LOOP_WORDS: { [type: string]: string } = {
  cycle: 'repeats',
  pingpong: 'plays forward and back',
  offset: 'repeats, carrying on from where it ended',
  continue: 'keeps going at its last speed',
};

export function buildLoopExpression(o: LoopOptions): string {
  const call = (fn: string) => fn + '("' + o.type + '")';
  const where = o.side === 'out' ? 'after the last keyframe' : o.side === 'in' ? 'before the first keyframe' : 'before the first keyframe and after the last';
  const body =
    o.side === 'out'
      ? call('loopOut') + ';'
      : o.side === 'in'
        ? call('loopIn') + ';'
        : 'numKeys > 1 && time < key(1).time ? ' + call('loopIn') + ' : ' + call('loopOut') + ';';
  return [
    LOOP_TAG + ' · ' + o.type + ', ' + where,
    '// The animation ' + LOOP_WORDS[o.type] + '. Remove with Sahaj (Loop › Remove) or delete this expression.',
    body,
  ].join('\n');
}

export function isLoopExpression(expr: string): boolean {
  return !!expr && expr.indexOf(LOOP_TAG) === 0;
}

export type WiggleAxes = 'all' | 'x' | 'y';

export interface WiggleOptions {
  /** Wiggles per second. */
  frequency: number;
  /** How far it moves, in the property's own units (pixels, degrees, percent). */
  amount: number;
  seed: number;
  /** Seconds after which the wiggle repeats seamlessly; 0 never repeats. */
  loop: number;
  axes: WiggleAxes;
  /** Names of the Slider Controls on the layer that set frequency and amount, when used. */
  frequencyControl?: string;
  amountControl?: string;
}

/** A number as expression source: short, and never in exponent form for ordinary values. */
export function num(v: number): string {
  const r = Math.round(v * 1e6) / 1e6;
  return String(r);
}

/** A string as an expression literal in double quotes. */
export function quote(s: string): string {
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charAt(i);
    if (c === '"' || c === '\\') out += '\\' + c;
    else if (c === '\n') out += '\\n';
    else if (c === '\r') out += '\\r';
    else out += c;
  }
  return out + '"';
}

/** Text for an expression comment: on one line, double quotes made single. */
export function commentText(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').replace(/"/g, "'");
}

export function buildWiggleExpression(o: WiggleOptions): string {
  const freq = o.frequencyControl ? 'effect(' + quote(o.frequencyControl) + ')(1).value' : num(o.frequency);
  const amp = o.amountControl ? 'effect(' + quote(o.amountControl) + ')(1).value' : num(o.amount);
  const what = o.frequencyControl
    ? 'set by its sliders'
    : num(o.frequency) + ' per second, amount ' + num(o.amount);
  const lines = [
    WIGGLE_TAG + ' · ' + what + ', seed ' + num(o.seed) + (o.loop > 0 ? ', repeats every ' + num(o.loop) + ' s' : ''),
    '// Remove with Sahaj (Wiggle › Remove) or delete this expression.',
    'var freq = ' + freq + ', amp = ' + amp + ', L = ' + num(o.loop > 0 ? o.loop : 0) + ';',
    'seedRandom(' + num(o.seed) + ', true);',
    'var w;',
    'if (L > 0) {',
    '  // Blend the wiggle at t with the wiggle one loop earlier, so the end meets the start.',
    '  var t = ((time % L) + L) % L;',
    '  w = linear(t, 0, L, wiggle(freq, amp, 1, 0.5, t), wiggle(freq, amp, 1, 0.5, t - L));',
    '} else w = wiggle(freq, amp);',
  ];
  if (o.axes === 'x') lines.push('if (value instanceof Array) { var o = value.slice(0); o[0] = w[0]; w = o; }');
  else if (o.axes === 'y') lines.push('if (value instanceof Array && value.length > 1) { var o = value.slice(0); o[1] = w[1]; w = o; }');
  lines.push('w;');
  return lines.join('\n');
}

export function isWiggleExpression(expr: string): boolean {
  return !!expr && expr.indexOf(WIGGLE_TAG) === 0;
}

/** Names of the effects an expression reads with effect("..."), in order, each once. */
export function effectNames(expr: string): string[] {
  const out: string[] = [];
  const key = 'effect("';
  let at = expr.indexOf(key);
  while (at >= 0) {
    let i = at + key.length;
    let name = '';
    while (i < expr.length && expr.charAt(i) !== '"') {
      if (expr.charAt(i) === '\\' && i + 1 < expr.length) {
        const n = expr.charAt(i + 1);
        name += n === 'n' ? '\n' : n === 'r' ? '\r' : n;
        i += 2;
      } else {
        name += expr.charAt(i);
        i++;
      }
    }
    let seen = false;
    for (let k = 0; k < out.length; k++) if (out[k] === name) seen = true;
    if (!seen) out.push(name);
    at = expr.indexOf(key, i);
  }
  return out;
}
