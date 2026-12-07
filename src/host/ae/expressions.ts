/**
 * Expressions that refer to renamed items: applies the rewriting in src/core/expressions.ts to
 * every expression of the project.
 */
import { eachLeaf } from './walk.ts';
import { renameRefs, type Renames } from '../../core/expressions.ts';

export { mapName, nameMap, renameRefs, type NameMap, type Renames } from '../../core/expressions.ts';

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
