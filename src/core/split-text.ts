/**
 * Split Text: which characters go together (letters, words or lines) and where each piece's ink
 * sits in the original layer. The host gets one box per drawn character from After Effects'
 * Create Shapes from Text (one shape group per character that is not a space or a break, in text
 * order) and lays each piece's own text layer over its box. ES3-safe.
 */

export type SplitBy = 'letters' | 'words' | 'lines';

/** [left, top, right, bottom] in the text layer's space. */
export type Box2 = number[];

export interface Piece {
  text: string;
  box: Box2;
}

const LINE_BREAKS = '\r\n\u0003\u2028\u2029';

/** A character After Effects draws nothing for: a space, a tab or a line break. */
export function isBlank(c: string): boolean {
  if (LINE_BREAKS.indexOf(c) >= 0) return true;
  if (c === ' ' || c === '\t') return true;
  const code = c.charCodeAt(0);
  // No-break, ideographic and other Unicode spaces, and the byte order mark.
  return code === 0xa0 || code === 0x3000 || code === 0x202f || code === 0x205f || code === 0xfeff || (code >= 0x2000 && code <= 0x200b);
}

function isLineBreak(c: string): boolean {
  return LINE_BREAKS.indexOf(c) >= 0;
}

/** The text as characters, with a surrogate pair (an emoji, say) kept as one. */
export function characters(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        out.push(text.substring(i, i + 2));
        i++;
        continue;
      }
    }
    out.push(text.charAt(i));
  }
  return out;
}

/** How many characters get drawn (and so how many shape groups Create Shapes from Text makes). */
export function drawnCount(text: string): number {
  const chars = characters(text);
  let n = 0;
  for (let i = 0; i < chars.length; i++) if (!isBlank(chars[i])) n++;
  return n;
}

function union(a: Box2 | null, b: Box2): Box2 {
  if (!a) return b.slice(0);
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

/**
 * True when `next` starts a new line that the text box wrapped to: it sits left of `prev` and
 * below it. (Lines broken with Enter are found from the text itself.)
 */
function wrapped(prev: Box2, next: Box2): boolean {
  const h = Math.max(prev[3] - prev[1], next[3] - next[1], 1e-6);
  return next[0] < prev[0] - 0.1 * h && (next[1] + next[3]) / 2 > prev[3] - 0.1 * h;
}

/**
 * The pieces, in reading order. `boxes` has one ink box per drawn character, in text order.
 * Returns null when the counts disagree (a ligature or another glyph that does not map to one
 * character), so the caller can leave the layer alone.
 */
export function splitPieces(text: string, boxes: Box2[], by: SplitBy): Piece[] | null {
  const chars = characters(text);
  if (drawnCount(text) !== boxes.length) return null;
  const pieces: Piece[] = [];
  let curText = '';
  let curBox: Box2 | null = null;
  let pending = '';
  let prevBox: Box2 | null = null;
  const flush = () => {
    if (curBox) pieces.push({ text: curText, box: curBox });
    curText = '';
    curBox = null;
    pending = '';
  };
  let g = 0;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (isBlank(c)) {
      if (by === 'words' || isLineBreak(c)) flush();
      else if (by === 'lines' && curBox) pending += c;
      if (isLineBreak(c)) prevBox = null;
      continue;
    }
    const box = boxes[g++];
    if (by === 'letters') {
      pieces.push({ text: c, box: box.slice(0) });
    } else {
      if (by === 'lines' && prevBox && wrapped(prevBox, box)) flush();
      curText += pending + c;
      pending = '';
      curBox = union(curBox, box);
    }
    prevBox = box;
  }
  flush();
  return pieces;
}

/** A short layer name for a piece: its text on one line, at most 40 characters. */
export function pieceName(text: string): string {
  const one = text.replace(/[\r\n\u0003\u2028\u2029]+/g, ' ');
  return one.length > 40 ? one.substring(0, 39) + '…' : one;
}
