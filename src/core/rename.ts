/**
 * Batch rename patterns (ES3-safe: shared by the host, which renames, and the panel, which
 * previews). Tags in square brackets are replaced per item:
 *
 *   [name]     current name            [text]    a text layer's words
 *   [source]   source comp or footage  [comp]    the containing composition
 *   [parent]   parent layer's name     [upper] [lower] [title]  the name in that case
 *   [index]    position: in the order the items were picked, from 1
 *     modifiers combine: [index:3] pads to 3 digits, [index=0] starts at 0, [index<] counts
 *     down, [index#] counts in timeline order (top to bottom). e.g. [index:2=0<]
 */

export interface RenameItem {
  name: string;
  /** Text layer content ('' for other items). */
  text: string;
  source: string;
  comp: string;
  parent: string;
  /** Timeline position (layer index), for [index#]. */
  order: number;
}

// The modifiers are captured with a plain character class and read by hand: ExtendScript's regex
// engine hangs on a starred group of alternatives such as ((?::\d+|=-?\d+|<|#)*) matching "#<".
const TAG = /\[(name|index|text|source|comp|parent|upper|lower|title)([:=<#0-9\-]*)\]/g;

interface IndexMods {
  width: number;
  start: number;
  reverse: boolean;
  timeline: boolean;
}

/** Read [index] modifiers (":3" pad, "=0" start, "<" count down, "#" timeline order) without a regex. */
export function parseIndexMods(mods: string): IndexMods {
  const r: IndexMods = { width: 0, start: 1, reverse: false, timeline: false };
  let i = 0;
  while (i < mods.length) {
    const ch = mods.charAt(i);
    if (ch === ':' || ch === '=') {
      let j = i + 1;
      let num = '';
      if (ch === '=' && mods.charAt(j) === '-') {
        num = '-';
        j++;
      }
      while (j < mods.length && mods.charAt(j) >= '0' && mods.charAt(j) <= '9') {
        num += mods.charAt(j);
        j++;
      }
      if (num !== '' && num !== '-') {
        if (ch === ':') r.width = Math.min(parseInt(num, 10), 12);
        else r.start = parseInt(num, 10);
      }
      i = j;
    } else {
      if (ch === '<') r.reverse = true;
      else if (ch === '#') r.timeline = true;
      i++;
    }
  }
  return r;
}

function pad(n: number, width: number): string {
  const neg = n < 0;
  let s = String(Math.abs(n));
  while (s.length < width) s = '0' + s;
  return (neg ? '-' : '') + s;
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|[\s_\-.])([a-z])/g, (_m: string, sep: string, c: string) => sep + c.toUpperCase());
}

/** Rank of each item when sorted by timeline order (ties keep pick order). */
function timelineRanks(items: RenameItem[]): number[] {
  const idx: number[] = [];
  for (let i = 0; i < items.length; i++) idx.push(i);
  for (let i = 1; i < idx.length; i++) {
    const v = idx[i];
    let j = i - 1;
    while (j >= 0 && items[idx[j]].order > items[v].order) {
      idx[j + 1] = idx[j];
      j--;
    }
    idx[j + 1] = v;
  }
  const rank: number[] = [];
  for (let k = 0; k < idx.length; k++) rank[idx[k]] = k;
  return rank;
}

/** New names for items (in pick order) from a pattern. */
export function applyPattern(items: RenameItem[], pattern: string): string[] {
  const n = items.length;
  let ranks: number[] | null = null;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const it = items[i];
    out.push(
      pattern.replace(TAG, (_m: string, tag: string, mods: string) => {
        if (tag === 'name') return it.name;
        if (tag === 'text') return it.text;
        if (tag === 'source') return it.source;
        if (tag === 'comp') return it.comp;
        if (tag === 'parent') return it.parent;
        if (tag === 'upper') return it.name.toUpperCase();
        if (tag === 'lower') return it.name.toLowerCase();
        if (tag === 'title') return titleCase(it.name);
        const o = parseIndexMods(mods);
        let k = i;
        if (o.timeline) {
          if (!ranks) ranks = timelineRanks(items);
          k = ranks[i];
        }
        if (o.reverse) k = n - 1 - k;
        return pad(o.start + k, o.width);
      }),
    );
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
}

/** Find and replace in names: literal (optionally ignoring case) or a regular expression. */
export function findReplace(names: string[], find: string, replace: string, matchCase: boolean, regex: boolean): string[] {
  const out: string[] = [];
  if (!find) {
    for (let i = 0; i < names.length; i++) out.push(names[i]);
    return out;
  }
  const re = new RegExp(regex ? find : escapeRegExp(find), matchCase ? 'g' : 'gi');
  // Literal mode uses a function replacer, so a "$" in the replacement is never a pattern.
  for (let i = 0; i < names.length; i++) out.push(regex ? names[i].replace(re, replace) : names[i].replace(re, () => replace));
  return out;
}

/** Is a regular expression valid? (for the panel to explain a typo instead of failing) */
export function validRegExp(find: string): boolean {
  try {
    new RegExp(find);
    return true;
  } catch (e) {
    return false;
  }
}
