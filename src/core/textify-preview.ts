/**
 * Textify's preview: sample text split into pieces the way After Effects splits a text layer, the
 * In and Out amounts of each piece at a moment (the expressions' math), and what the chosen effects
 * do to a piece at those amounts. The page draws the result; nothing here touches the page.
 */
import { lastRank, rankOf, settleAmount, textifySettleTime, type TextifyBasedOn, type TextifyOrder, type TextifyProp, type TextifyRecipe } from './textify.ts';

export interface PreviewChar {
  ch: string;
  /** Line and word it belongs to, counted from 0 across the text. */
  line: number;
  word: number;
  /** The piece it moves with, counted from 0; -1 for a space, which is never a piece. */
  piece: number;
}

export interface PreviewText {
  chars: PreviewChar[];
  pieces: number;
}

/** Splits text the way the Based On setting does: characters leave the spaces out. */
export function splitPreview(text: string, basedOn: TextifyBasedOn): PreviewText {
  const chars: PreviewChar[] = [];
  const lines = text.split('\n');
  let word = -1;
  let letter = 0;
  for (let l = 0; l < lines.length; l++) {
    let inWord = false;
    for (const ch of lines[l]) {
      if (ch === ' ') {
        inWord = false;
        chars.push({ ch, line: l, word: Math.max(0, word), piece: -1 });
        continue;
      }
      if (!inWord) word++;
      inWord = true;
      const piece = basedOn === 'words' ? word : basedOn === 'lines' ? l : letter;
      letter++;
      chars.push({ ch, line: l, word, piece });
    }
  }
  const pieces = basedOn === 'words' ? word + 1 : basedOn === 'lines' ? lines.length : letter;
  return { chars, pieces };
}

/** A fixed stand-in for After Effects' seeded random(0, n - 1) for piece i. */
function shuffled(i: number, n: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * (n - 1);
}

/** The rank (in staggers) each piece starts at, piece 0 first. */
export function previewRanks(order: TextifyOrder, n: number): number[] {
  const out: number[] = [];
  for (let i = 1; i <= n; i++) out.push(order === 'random' ? shuffled(i, n) : rankOf(order, i, n));
  return out;
}

export interface PreviewTiming {
  /** Seconds between one piece and the next. */
  stagger: number;
  /** The last piece's rank. */
  last: number;
  /** When In is done, Out starts, and the layer ends (its out point). */
  inEnd: number;
  outStart: number;
  length: number;
  /** One pass of the preview, the pause before it plays again included. */
  loop: number;
}

/** In from the layer's start, the text held for a moment, Out by its end, then a short pause. */
export function previewTiming(r: TextifyRecipe, pieces: number, fps: number): PreviewTiming {
  const stagger = r.stagger / (fps > 0 ? fps : 30);
  const last = r.order === 'random' ? Math.max(0, pieces - 1) : lastRank(r.order, Math.max(1, pieces));
  const side = Math.min(20, last * stagger + Math.min(3, textifySettleTime(r.speed)));
  const inEnd = r.inProps.length ? side : 0;
  const outStart = inEnd + 0.9;
  const length = outStart + (r.outProps.length ? side : 0);
  return { stagger, last, inEnd, outStart, length, loop: length + (r.outProps.length ? 0.5 : 0.9) };
}

/** How far a piece is at its In and its Out values at time t (1 = all the way, 0 = at rest). */
export function pieceAmounts(rank: number, t: number, r: TextifyRecipe, timing: PreviewTiming): number[] {
  const s = timing.stagger;
  const aIn = r.inProps.length ? settleAmount(t - rank * s, r.speed, r.bounce) / 100 : 0;
  const aOut = r.outProps.length ? settleAmount(timing.length - (timing.last - rank) * s - t, r.speed, r.bounce) / 100 : 0;
  return [aIn, aOut];
}

/** What the effects do to one piece: offsets in composition pixels and degrees. */
export interface PieceLook {
  x: number;
  y: number;
  /** 1 = its own size. */
  scale: number;
  rotation: number;
  rotationX: number;
  rotationY: number;
  /** 0 to 1. */
  opacity: number;
  blur: number;
  /** After Effects' tracking: thousandths of the font size after the character. */
  tracking: number;
  skew: number;
  skewAxis: number;
  /** A color to blend toward (red, green, blue from 0 to 1) and how far, 0 to 1. */
  tint: number[] | null;
  tintAmount: number;
  /** Steps through the alphabet (Character Offset). */
  shift: number;
  /** A character code shown in its place, or 0. */
  replace: number;
  anchorX: number;
  anchorY: number;
  lineSpacing: number;
}

export function restLook(): PieceLook {
  return {
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    rotationX: 0,
    rotationY: 0,
    opacity: 1,
    blur: 0,
    tracking: 0,
    skew: 0,
    skewAxis: 0,
    tint: null,
    tintAmount: 0,
    shift: 0,
    replace: 0,
    anchorX: 0,
    anchorY: 0,
    lineSpacing: 0,
  };
}

function addSide(look: PieceLook, props: TextifyProp[], a: number): void {
  if (!a) return;
  for (let i = 0; i < props.length; i++) {
    const v = props[i].value;
    switch (props[i].id) {
      case 'opacity':
        look.opacity *= 1 + (v[0] / 100 - 1) * a;
        break;
      case 'scale':
        look.scale *= 1 + (v[0] / 100 - 1) * a;
        break;
      case 'positionX':
        look.x += v[0] * a;
        break;
      case 'positionY':
        look.y += v[0] * a;
        break;
      case 'rotation':
        look.rotation += v[0] * a;
        break;
      case 'rotationX':
        look.rotationX += v[0] * a;
        break;
      case 'rotationY':
        look.rotationY += v[0] * a;
        break;
      case 'blur':
        look.blur += v[0] * a;
        break;
      case 'tracking':
        look.tracking += v[0] * a;
        break;
      case 'skew':
        look.skew += v[0] * a;
        break;
      case 'skewAxis':
        look.skewAxis += v[0] * a;
        break;
      case 'fill': {
        const k = Math.max(0, Math.min(1, a));
        if (k >= look.tintAmount) {
          look.tint = v;
          look.tintAmount = k;
        }
        break;
      }
      case 'charOffset':
        look.shift += Math.round(v[0] * a);
        break;
      case 'charValue':
        if (Math.abs(a) >= 0.5) look.replace = v[0];
        break;
      case 'anchorX':
        look.anchorX += v[0] * a;
        break;
      case 'anchorY':
        look.anchorY += v[0] * a;
        break;
      case 'lineSpacing':
        look.lineSpacing += v[0] * a;
        break;
    }
  }
}

/** A piece with its In effects at amount aIn and its Out effects at aOut. */
export function pieceLook(r: TextifyRecipe, aIn: number, aOut: number): PieceLook {
  const look = restLook();
  addSide(look, r.inProps, aIn);
  addSide(look, r.outProps, aOut);
  look.opacity = Math.max(0, Math.min(1, look.opacity));
  look.blur = Math.max(0, look.blur);
  return look;
}

/** A character moved n steps along its own run (a to z, A to Z, 0 to 9), as Character Offset does. */
export function shiftChar(ch: string, n: number): string {
  if (!n) return ch;
  const c = ch.charCodeAt(0);
  const wrap = (base: number, size: number) => String.fromCharCode(base + ((((c - base + n) % size) + size) % size));
  if (c >= 97 && c <= 122) return wrap(97, 26);
  if (c >= 65 && c <= 90) return wrap(65, 26);
  if (c >= 48 && c <= 57) return wrap(48, 10);
  return ch;
}
