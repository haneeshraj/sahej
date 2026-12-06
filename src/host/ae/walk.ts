/** Walking a layer's property tree. */
import type { Prop } from './keys.ts';

/** Call `visit` for every leaf property under `group` (depth first, in panel order). */
export function eachLeaf(group: PropertyGroup | Layer, visit: (p: Prop) => void): void {
  const g = group as unknown as PropertyGroup;
  const n = g.numProperties;
  for (let i = 1; i <= n; i++) {
    let child: PropertyBase | null = null;
    try {
      child = g.property(i) as unknown as PropertyBase;
    } catch (e) {
      child = null;
    }
    if (!child) continue;
    if (child.propertyType === PropertyType.PROPERTY) {
      visit(child as unknown as Prop);
    } else {
      eachLeaf(child as unknown as PropertyGroup, visit);
    }
  }
}

/** Leaf properties of the selected layers that have an expression matching `test`. */
export function propsWithExpression(layers: Layer[], test: (expr: string) => boolean): Prop[] {
  const out: Prop[] = [];
  for (let i = 0; i < layers.length; i++) {
    eachLeaf(layers[i], (p) => {
      if (p.canSetExpression && p.expression && test(p.expression)) out.push(p);
    });
  }
  return out;
}
