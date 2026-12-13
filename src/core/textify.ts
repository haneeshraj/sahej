/**
 * Textify: text that animates in and out one character, word or line at a time.
 *
 * Two text animators on the layer hold the look: "Textify In" has the values each piece starts
 * from (Scale 0%, Opacity 0%...) and "Textify Out" the values each piece leaves with. An
 * Expression Selector on each times the pieces: In from the layer's in point, Out so the last
 * piece is gone by its out point, one piece after another (the stagger), each settling with an
 * optional bounce. Stagger, speed and bounce are sliders under Effects, so they can be changed (or
 * animated) there. ES3-safe: the host imports this.
 */
import { quote } from './motion-expr.ts';

export const TEXTIFY_TAG = '// Sahaj Textify';
export const TEXTIFY_IN = 'Textify In';
export const TEXTIFY_OUT = 'Textify Out';
export const STAGGER_CONTROL = 'Textify Stagger';
export const SPEED_CONTROL = 'Textify Speed';
export const BOUNCE_CONTROL = 'Textify Bounce';
export const TEXTIFY_CONTROLS = [STAGGER_CONTROL, SPEED_CONTROL, BOUNCE_CONTROL];

/** The names of the sliders an expression reads (normally the ones above). */
export interface TextifyControls {
  stagger: string;
  speed: string;
  bounce: string;
}

const CONTROLS: TextifyControls = { stagger: STAGGER_CONTROL, speed: SPEED_CONTROL, bounce: BOUNCE_CONTROL };

/** The effects a side can animate with, one value each (Color has red, green and blue). */
export type TextifyPropId =
  | 'opacity'
  | 'scale'
  | 'positionX'
  | 'positionY'
  | 'rotation'
  | 'rotationX'
  | 'rotationY'
  | 'blur'
  | 'tracking'
  | 'skew'
  | 'fill'
  | 'charOffset'
  | 'skewAxis'
  | 'anchorX'
  | 'anchorY'
  | 'lineSpacing'
  | 'charValue';

/** number: one value; color: red, green, blue from 0 to 1; char: a character code. */
export type TextifyKind = 'number' | 'color' | 'char';

export interface TextifyPropSpec {
  id: TextifyPropId;
  /** The effect's name on the page. */
  label: string;
  /** What it does, in a few words. */
  tip: string;
  /** The text animator property. */
  matchName: string;
  /** Position and Anchor Point hold X and Y in one property: the part this effect sets. */
  part?: number;
  kind: TextifyKind;
  /** The value an effect starts with when it is first switched on. */
  def: number[];
  unit: string;
  min: number;
  max: number;
  /** The slider's span on the page; the field beside it takes anything from min to max. */
  range: number[];
  /** Whole numbers only. */
  whole?: boolean;
  /** Needs the layer's per-character 3D. */
  needs3D?: boolean;
  /** Listed under More effects. */
  more?: boolean;
}

const POSITION = 'ADBE Text Position 3D';
const ANCHOR = 'ADBE Text Anchor Point 3D';

/** Every effect Textify can animate with, in the page's order. */
export const TEXTIFY_PROPS: TextifyPropSpec[] = [
  { id: 'opacity', label: 'Opacity', tip: 'Fades each piece', matchName: 'ADBE Text Opacity', kind: 'number', def: [0], unit: '%', min: 0, max: 100, range: [0, 100] },
  { id: 'scale', label: 'Scale', tip: 'Grows or shrinks each piece', matchName: 'ADBE Text Scale 3D', kind: 'number', def: [0], unit: '%', min: -10000, max: 10000, range: [0, 300] },
  { id: 'positionX', label: 'X Position', tip: 'Slides each piece sideways: plus is to the right', matchName: POSITION, part: 0, kind: 'number', def: [100], unit: 'px', min: -100000, max: 100000, range: [-400, 400] },
  { id: 'positionY', label: 'Y Position', tip: 'Slides each piece up or down: plus is down', matchName: POSITION, part: 1, kind: 'number', def: [60], unit: 'px', min: -100000, max: 100000, range: [-400, 400] },
  { id: 'rotation', label: 'Rotation', tip: 'Spins each piece', matchName: 'ADBE Text Rotation', kind: 'number', def: [90], unit: '°', min: -36000, max: 36000, range: [-360, 360] },
  { id: 'rotationX', label: 'X Rotation', tip: 'Flips each piece over, in 3D', matchName: 'ADBE Text Rotation X', kind: 'number', def: [90], unit: '°', min: -36000, max: 36000, range: [-180, 180], needs3D: true },
  { id: 'rotationY', label: 'Y Rotation', tip: 'Turns each piece around, in 3D', matchName: 'ADBE Text Rotation Y', kind: 'number', def: [90], unit: '°', min: -36000, max: 36000, range: [-180, 180], needs3D: true },
  { id: 'blur', label: 'Blur', tip: 'Blurs each piece', matchName: 'ADBE Text Blur', kind: 'number', def: [30], unit: 'px', min: 0, max: 1000, range: [0, 100] },
  { id: 'tracking', label: 'Tracking', tip: 'Spreads the letters apart', matchName: 'ADBE Text Tracking Amount', kind: 'number', def: [50], unit: '', min: -1000, max: 1000, range: [-100, 300] },
  { id: 'skew', label: 'Skew', tip: 'Slants each piece', matchName: 'ADBE Text Skew', kind: 'number', def: [30], unit: '', min: -70, max: 70, range: [-70, 70] },
  { id: 'fill', label: 'Color', tip: 'Tints each piece a color', matchName: 'ADBE Text Fill Color', kind: 'color', def: [1, 0.3, 0.25], unit: '', min: 0, max: 1, range: [0, 1] },
  { id: 'charOffset', label: 'Scramble', tip: 'Runs each letter through the alphabet (Character Offset)', matchName: 'ADBE Text Character Offset', kind: 'number', def: [15], unit: '', min: -10000, max: 10000, range: [-50, 50], whole: true },
  { id: 'skewAxis', label: 'Skew Axis', tip: 'The direction Skew slants in', matchName: 'ADBE Text Skew Axis', kind: 'number', def: [45], unit: '°', min: -36000, max: 36000, range: [-180, 180], more: true },
  { id: 'anchorX', label: 'X Anchor', tip: 'Moves the point each piece turns and scales around sideways', matchName: ANCHOR, part: 0, kind: 'number', def: [40], unit: 'px', min: -100000, max: 100000, range: [-200, 200], more: true },
  { id: 'anchorY', label: 'Y Anchor', tip: 'Moves the point each piece turns and scales around up or down', matchName: ANCHOR, part: 1, kind: 'number', def: [-40], unit: 'px', min: -100000, max: 100000, range: [-200, 200], more: true },
  { id: 'lineSpacing', label: 'Line Spacing', tip: 'Spreads the lines apart', matchName: 'ADBE Text Line Spacing', kind: 'number', def: [40], unit: 'px', min: -10000, max: 10000, range: [-100, 200], more: true },
  { id: 'charValue', label: 'Character', tip: 'Shows one character in place of each (Character Value)', matchName: 'ADBE Text Character Replace', kind: 'char', def: [95], unit: '', min: 1, max: 65535, range: [1, 65535], whole: true, more: true },
];

export function textifySpec(id: string): TextifyPropSpec | null {
  for (let i = 0; i < TEXTIFY_PROPS.length; i++) if (TEXTIFY_PROPS[i].id === id) return TEXTIFY_PROPS[i];
  return null;
}

export interface TextifyProp {
  id: TextifyPropId;
  /** One number, or red, green and blue (0 to 1) for Color. */
  value: number[];
}

export type TextifyBasedOn = 'characters' | 'words' | 'lines';
/** Which piece moves first: left to right, right to left, the middle outwards, or random. */
export type TextifyOrder = 'forward' | 'backward' | 'middle' | 'random';
/** What each piece scales and turns around (After Effects' Anchor Point Grouping); auto follows the pieces. */
export type TextifyPivot = 'auto' | 'character' | 'word' | 'line' | 'all';

export interface TextifyRecipe {
  /** The effects each piece comes in with, at the values it starts from. */
  inProps: TextifyProp[];
  /** The effects each piece goes out with, at the values it leaves with; none: the text stays on. */
  outProps: TextifyProp[];
  basedOn: TextifyBasedOn;
  order: TextifyOrder;
  /** Frames between one piece and the next. */
  stagger: number;
  /** How quickly each piece settles: the higher, the snappier (per second). */
  speed: number;
  /** Swings per second as a piece settles; 0 glides in without overshooting. */
  bounce: number;
  pivot: TextifyPivot;
}

export const TEXTIFY_LIMITS = {
  stagger: [0, 600],
  speed: [0.5, 200],
  bounce: [0, 30],
};

/** After Effects' Based On values: characters leave the spaces out. */
export const BASED_ON_VALUE: { [k: string]: number } = { characters: 2, words: 3, lines: 4 };
/** After Effects' Anchor Point Grouping values. */
export const PIVOT_VALUE: { [k: string]: number } = { character: 1, word: 2, line: 3, all: 4 };

export function pivotValue(pivot: TextifyPivot, basedOn: TextifyBasedOn): number {
  if (pivot === 'auto') return basedOn === 'words' ? 2 : basedOn === 'lines' ? 3 : 1;
  return PIVOT_VALUE[pivot] || 1;
}

/** The value an effect sets on its animator property, when it has the property to itself. */
export function animatorValue(spec: TextifyPropSpec, v: number[]): number | number[] {
  switch (spec.id) {
    case 'scale':
      return [v[0], v[0], 100];
    case 'blur':
      return [v[0], v[0]];
    case 'lineSpacing':
      return [0, v[0]];
    case 'fill':
      return [v[0], v[1], v[2], 1];
    default:
      if (spec.part !== undefined) {
        const p = [0, 0, 0];
        p[spec.part] = v[0];
        return p;
      }
      return v[0];
  }
}

export interface AnimatorValue {
  matchName: string;
  value: number | number[];
}

/** The animator properties a side's effects need, in order: X and Y Position (and Anchor) share one. */
export function animatorValues(props: TextifyProp[]): AnimatorValue[] {
  const out: AnimatorValue[] = [];
  const at: { [matchName: string]: number } = {};
  for (let i = 0; i < props.length; i++) {
    const spec = textifySpec(props[i].id);
    if (!spec) continue;
    if (spec.part !== undefined && at[spec.matchName] !== undefined) {
      (out[at[spec.matchName]].value as number[])[spec.part] = props[i].value[0];
      continue;
    }
    at[spec.matchName] = out.length;
    out.push({ matchName: spec.matchName, value: animatorValue(spec, props[i].value) });
  }
  return out;
}

// ---- timing ------------------------------------------------------------------------------------

/**
 * How far a piece still is from rest (100 = all the way at the In or Out values, 0 = at rest),
 * `t` seconds after it starts to settle. Before that it waits at 100. The expressions compute the
 * same thing; the page's preview plays it.
 */
export function settleAmount(t: number, speed: number, bounce: number): number {
  if (t < 0) return 100;
  const a = 100 * Math.exp(-Math.max(0.01, speed) * t) * Math.cos(2 * Math.PI * Math.max(0, bounce) * t);
  return Math.abs(a) < 0.01 ? 0 : a;
}

/** Seconds until a piece is within 1% of rest. */
export function textifySettleTime(speed: number): number {
  return Math.log(100) / Math.max(0.01, speed);
}

/** When piece i of n (1-based) starts, in steps of the stagger (the random order is left out). */
export function rankOf(order: TextifyOrder, i: number, n: number): number {
  if (order === 'backward') return n - i;
  if (order === 'middle') return Math.floor(Math.abs(i - (n + 1) / 2));
  return i - 1;
}

/** The last piece's rank. */
export function lastRank(order: TextifyOrder, n: number): number {
  return order === 'middle' ? Math.floor((n - 1) / 2) : n - 1;
}

const ORDER_WORDS: { [k: string]: string } = {
  forward: 'left to right',
  backward: 'right to left',
  middle: 'from the middle out',
  random: 'in random order',
};

/** Lines go down the layer, not across it. */
function orderWords(order: TextifyOrder, basedOn: TextifyBasedOn): string {
  if (basedOn === 'lines' && order === 'forward') return 'top to bottom';
  if (basedOn === 'lines' && order === 'backward') return 'bottom to top';
  return ORDER_WORDS[order];
}

const UNIT: { [k: string]: string } = { characters: 'character', words: 'word', lines: 'line' };

function rankLines(order: TextifyOrder): string[] {
  if (order === 'backward') return ['var rank = n - i, last = n - 1;'];
  if (order === 'middle') return ['var rank = Math.floor(Math.abs(i - (n + 1) / 2)), last = Math.floor((n - 1) / 2);'];
  if (order === 'random') return ['seedRandom(i, true);', 'var rank = random(0, n - 1), last = n - 1;'];
  return ['var rank = i - 1, last = n - 1;'];
}

/**
 * The Expression Selector's Amount. In: each piece waits at 100% (at the In values) until its
 * turn after the layer's in point, then settles to 0%. Out: the same played backwards, so each
 * piece is back at 100% (at the Out values) by its turn before the out point, the last one on the
 * layer's last frame.
 */
export function buildTextifyExpression(side: 'in' | 'out', basedOn: TextifyBasedOn, order: TextifyOrder, controls?: TextifyControls): string {
  const c = controls || CONTROLS;
  const lines = [
    TEXTIFY_TAG + ' ' + (side === 'in' ? 'In' : 'Out') + ' · one ' + (UNIT[basedOn] || 'character') + ' at a time, ' + orderWords(order, basedOn),
    side === 'in'
      ? '// Each piece settles in from the layer\'s in point. Change it with Sahaj (Textify), or the Textify sliders under Effects.'
      : '// Each piece leaves before the layer\'s out point. Change it with Sahaj (Textify), or the Textify sliders under Effects.',
    'var stagger = effect(' + quote(c.stagger) + ')(1).value * thisComp.frameDuration;',
    'var speed = Math.max(0.01, effect(' + quote(c.speed) + ')(1).value);',
    'var bounce = Math.max(0, effect(' + quote(c.bounce) + ')(1).value);',
    'var i = textIndex, n = textTotal;',
  ].concat(rankLines(order));
  lines.push(side === 'in' ? 'var t = time - inPoint - rank * stagger;' : 'var t = outPoint - thisComp.frameDuration - (last - rank) * stagger - time;');
  lines.push(
    'var a = t < 0 ? 100 : 100 * Math.exp(-speed * t) * Math.cos(2 * Math.PI * bounce * t);',
    'if (Math.abs(a) < 0.01) a = 0;',
    '[a, a, a];',
  );
  return lines.join('\n');
}

export function isTextifyExpression(expr: string): boolean {
  return !!expr && expr.indexOf(TEXTIFY_TAG) === 0;
}

/** 'in' or 'out' for a Textify expression, else null. */
export function textifySideOf(expr: string): 'in' | 'out' | null {
  if (!isTextifyExpression(expr)) return null;
  const rest = expr.substring(TEXTIFY_TAG.length + 1, TEXTIFY_TAG.length + 4);
  return rest === 'In ' ? 'in' : rest === 'Out' ? 'out' : null;
}

// ---- recipes -----------------------------------------------------------------------------------

export const TEXTIFY_DEFAULTS: TextifyRecipe = {
  inProps: [
    { id: 'scale', value: [0] },
    { id: 'opacity', value: [0] },
  ],
  outProps: [
    { id: 'scale', value: [0] },
    { id: 'opacity', value: [0] },
  ],
  basedOn: 'characters',
  order: 'forward',
  stagger: 2,
  speed: 8,
  bounce: 2,
  pivot: 'auto',
};

function within(v: unknown, lo: number, hi: number, d: number): number {
  return typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
}

export function cleanValue(spec: TextifyPropSpec, v: unknown): number[] {
  const n = spec.kind === 'color' ? 3 : 1;
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const raw = v instanceof Array ? v[k] : k === 0 ? v : undefined;
    let x = within(raw, spec.min, spec.max, spec.def[k]);
    if (spec.whole) x = Math.round(x);
    out.push(x);
  }
  return out;
}

/**
 * Textify 1.3.0 kept Position and Anchor Point as one effect with X and Y, and Line Spacing as X and
 * Y: they become the X and Y effects (a part at 0 did nothing, so it is left out) and Line Spacing's Y.
 */
function upgrade(id: string, v: unknown): { id: string; value: unknown }[] {
  const list = v instanceof Array ? v : [v];
  if (id === 'position' || id === 'anchor') {
    const out: { id: string; value: unknown }[] = [];
    if (typeof list[0] === 'number' && list[0] !== 0) out.push({ id: id + 'X', value: [list[0]] });
    if (typeof list[1] === 'number' && list[1] !== 0) out.push({ id: id + 'Y', value: [list[1]] });
    return out;
  }
  if (id === 'lineSpacing' && list.length > 1) return [{ id: id, value: [list[1]] }];
  return [{ id: id, value: v }];
}

/** Known effects only, each once, with values in range. */
export function cleanProps(raw: unknown): TextifyProp[] {
  const out: TextifyProp[] = [];
  if (!(raw instanceof Array)) return out;
  const seen: { [id: string]: boolean } = {};
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i] as { id?: unknown; value?: unknown };
    if (!p || typeof p !== 'object') continue;
    const items = upgrade(String(p.id), p.value);
    for (let k = 0; k < items.length; k++) {
      const spec = textifySpec(items[k].id);
      if (!spec || seen[spec.id]) continue;
      seen[spec.id] = true;
      out.push({ id: spec.id, value: cleanValue(spec, items[k].value) });
    }
  }
  return out;
}

export function copyProps(props: TextifyProp[]): TextifyProp[] {
  const out: TextifyProp[] = [];
  for (let i = 0; i < props.length; i++) out.push({ id: props[i].id, value: props[i].value.slice(0) });
  return out;
}

/** The same effects at the same values, in the same order. */
export function sameProps(a: TextifyProp[], b: TextifyProp[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].value.length !== b[i].value.length) return false;
    for (let k = 0; k < a[i].value.length; k++) if (a[i].value[k] !== b[i].value[k]) return false;
  }
  return true;
}

function oneOf<T extends string>(v: unknown, list: T[], d: T): T {
  for (let i = 0; i < list.length; i++) if (list[i] === v) return list[i];
  return d;
}

export function normalizeTextify(raw: unknown): TextifyRecipe {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { [k: string]: unknown };
  const d = TEXTIFY_DEFAULTS;
  const ins = r.inProps === undefined ? copyProps(d.inProps) : cleanProps(r.inProps);
  // 1.3.0 said how the pieces leave with outMode: not at all, the In values, or values of their own.
  let outs: TextifyProp[];
  if (r.outMode === 'none') outs = [];
  else if (r.outMode === 'mirror') outs = copyProps(ins);
  else outs = r.outProps === undefined ? copyProps(d.outProps) : cleanProps(r.outProps);
  return {
    inProps: ins,
    outProps: outs,
    basedOn: oneOf<TextifyBasedOn>(r.basedOn, ['characters', 'words', 'lines'], d.basedOn),
    order: oneOf<TextifyOrder>(r.order, ['forward', 'backward', 'middle', 'random'], d.order),
    stagger: within(r.stagger, TEXTIFY_LIMITS.stagger[0], TEXTIFY_LIMITS.stagger[1], d.stagger),
    speed: within(r.speed, TEXTIFY_LIMITS.speed[0], TEXTIFY_LIMITS.speed[1], d.speed),
    bounce: within(r.bounce, TEXTIFY_LIMITS.bounce[0], TEXTIFY_LIMITS.bounce[1], d.bounce),
    pivot: oneOf<TextifyPivot>(r.pivot, ['auto', 'character', 'word', 'line', 'all'], d.pivot),
  };
}

/** "Scale, Opacity and Blur". */
export function propList(props: TextifyProp[]): string {
  const names: string[] = [];
  for (let i = 0; i < props.length; i++) {
    const s = textifySpec(props[i].id);
    if (s) names.push(s.label);
  }
  if (names.length < 2) return names.join('');
  return names.slice(0, names.length - 1).join(', ') + ' and ' + names[names.length - 1];
}

// ---- random looks ------------------------------------------------------------------------------

/** A color from a hue (0 to 1), fully saturated and bright. */
function hueColor(h: number): number[] {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return Math.round((1 - Math.max(0, Math.min(k, 4 - k, 1))) * 1000) / 1000;
  };
  return [f(5), f(3), f(1)];
}

function randomProps(rand: () => number): TextifyProp[] {
  const pick = <T>(list: T[]): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
  const step = (lo: number, hi: number, s: number) => Math.round((lo + rand() * (hi - lo)) / s) * s;
  const sign = () => (rand() < 0.5 ? -1 : 1);
  const moves: TextifyPropId[] = ['scale', 'scale', 'positionY', 'positionY', 'positionX', 'rotation', 'rotationX', 'rotationY', 'blur', 'tracking', 'skew', 'charOffset'];
  const chosen: TextifyPropId[] = [];
  const count = rand() < 0.6 ? 1 : 2;
  while (chosen.length < count) {
    const m = pick(moves);
    let dup = false;
    for (let i = 0; i < chosen.length; i++) if (chosen[i] === m) dup = true;
    if (!dup) chosen.push(m);
  }
  const out: TextifyProp[] = [];
  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i];
    let v: number;
    if (id === 'scale') v = rand() < 0.7 ? step(0, 60, 5) : step(150, 300, 10);
    else if (id === 'positionX') v = sign() * step(40, 200, 10);
    else if (id === 'positionY') v = sign() * step(30, 150, 10);
    else if (id === 'rotation') v = sign() * step(30, 180, 15);
    else if (id === 'rotationX' || id === 'rotationY') v = sign() * step(60, 120, 15);
    else if (id === 'blur') v = step(10, 60, 5);
    else if (id === 'tracking') v = step(20, 120, 10);
    else if (id === 'skew') v = sign() * step(15, 60, 5);
    else v = step(5, 30, 1);
    out.push({ id: id, value: [v] });
  }
  if (rand() < 0.8) out.push({ id: 'opacity', value: [0] });
  if (rand() < 0.15) out.push({ id: 'fill', value: hueColor(rand()) });
  return out;
}

/** A random look, with timings that suit its pieces. `rand` returns numbers from 0 up to 1. */
export function randomTextify(rand: () => number): TextifyRecipe {
  const roll = rand();
  const basedOn: TextifyBasedOn = roll < 0.6 ? 'characters' : roll < 0.9 ? 'words' : 'lines';
  const o = rand();
  const order: TextifyOrder = o < 0.5 ? 'forward' : o < 0.65 ? 'backward' : o < 0.85 ? 'middle' : 'random';
  const span = basedOn === 'characters' ? [0.5, 3] : basedOn === 'words' ? [2, 6] : [4, 10];
  const ins = randomProps(rand);
  // Mostly out the way it came in (mirrored), sometimes staying on, sometimes a look of its own.
  const m = rand();
  const outs = m < 0.7 ? copyProps(ins) : m < 0.85 ? [] : randomProps(rand);
  return normalizeTextify({
    inProps: ins,
    outProps: outs,
    basedOn: basedOn,
    order: order,
    stagger: Math.round((span[0] + rand() * (span[1] - span[0])) * 2) / 2,
    speed: Math.round(5 + rand() * 9),
    bounce: rand() < 0.4 ? 0 : Math.round((1 + rand() * 3) * 2) / 2,
    pivot: 'auto',
  });
}
