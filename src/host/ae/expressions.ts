/**
 * Rewriting the name references in expressions after a rename: thisComp.layer("A"),
 * comp("C").layer("A"), comp("C") and footage("F").
 *
 * app.project.autoFixExpressions only repairs expressions After Effects has already flagged as
 * broken, and nothing is flagged until an expression is evaluated, which a script that renames
 * does not do. So the references are rewritten here, in one pass, so that renaming A to B and B
 * to C in the same step cannot turn a reference to A into C.
 */
import { eachLeaf } from './walk.ts';

/** Old name -> new name (keys are prefixed so no name can collide with an Object property). */
export interface NameMap {
  [key: string]: string;
}

export function nameMap(): NameMap {
  return {};
}

export function mapName(map: NameMap, from: string, to: string): void {
  if (!map.hasOwnProperty('n:' + from)) map['n:' + from] = to;
}

function lookup(map: NameMap, name: string): string | null {
  return map.hasOwnProperty('n:' + name) ? map['n:' + name] : null;
}

/** A name written back between `q` quotes. */
function quoted(name: string, q: string): string {
  return name.replace(/\\/g, '\\\\').split(q).join('\\' + q);
}

// Character classes only: ExtendScript's regex engine hangs on some starred groups of alternatives.
const THIS_COMP_LAYER = /(thisComp\s*\.\s*layer\s*\(\s*)(["'])([^"']*)(["']\s*\))/g;
const COMP_LAYER = /(comp\s*\(\s*)(["'])([^"']*)(["']\s*\)\s*\.\s*layer\s*\(\s*)(["'])([^"']*)(["']\s*\))/g;
const COMP = /(comp\s*\(\s*)(["'])([^"']*)(["']\s*\))/g;
const FOOTAGE = /(footage\s*\(\s*)(["'])([^"']*)(["']\s*\))/g;

export interface Renames {
  /** Layers renamed in one composition: its name, and old -> new layer names. */
  layers?: { comp: string; names: NameMap } | null;
  /** Compositions renamed (old -> new). */
  comps?: NameMap | null;
  /** Footage items renamed (old -> new). */
  footage?: NameMap | null;
}

/** The expression with its references updated (the same string when nothing matched). */
export function renameRefs(expr: string, r: Renames, inRenamedComp: boolean): string {
  let e = expr;
  const L = r.layers;
  if (L) {
    if (inRenamedComp) {
      e = e.replace(THIS_COMP_LAYER, (m: string, pre: string, q: string, name: string, post: string) => {
        const to = lookup(L.names, name);
        return to === null ? m : pre + q + quoted(to, q) + post;
      });
    }
    e = e.replace(COMP_LAYER, (m: string, pre: string, q1: string, comp: string, mid: string, q2: string, name: string, post: string) => {
      const to = comp === L.comp ? lookup(L.names, name) : null;
      return to === null ? m : pre + q1 + comp + mid + q2 + quoted(to, q2) + post;
    });
  }
  const C = r.comps;
  if (C) {
    e = e.replace(COMP, (m: string, pre: string, q: string, name: string, post: string) => {
      const to = lookup(C, name);
      return to === null ? m : pre + q + quoted(to, q) + post;
    });
  }
  const F = r.footage;
  if (F) {
    e = e.replace(FOOTAGE, (m: string, pre: string, q: string, name: string, post: string) => {
      const to = lookup(F, name);
      return to === null ? m : pre + q + quoted(to, q) + post;
    });
  }
  return e;
}

/**
 * Update every expression in the project that refers to a renamed layer, composition or footage
 * item (locked layers are unlocked for the change and locked again). Returns how many changed.
 * `renamedComp` is the composition whose layers were renamed (its thisComp references count).
 */
export function updateExpressionRefs(r: Renames, renamedComp: CompItem | null): number {
  let n = 0;
  const proj = app.project;
  for (let i = 1; i <= proj.numItems; i++) {
    const c = proj.item(i);
    if (!(c instanceof CompItem)) continue;
    const comp = c as CompItem;
    const here = !!renamedComp && comp.id === renamedComp.id;
    for (let k = 1; k <= comp.numLayers; k++) {
      const layer = comp.layer(k);
      eachLeaf(layer, (p) => {
        if (!p.canSetExpression) return;
        const e = p.expression;
        if (!e) return;
        const next = renameRefs(e, r, here);
        if (next === e) return;
        if (layer.locked) {
          layer.locked = false;
          p.expression = next;
          layer.locked = true;
        } else p.expression = next;
        n++;
      });
    }
  }
  return n;
}
