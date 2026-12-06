/** Property paths: find "the same property" on another layer (a copy, or a layer with the same effects). */

export interface Step {
  match: string;
  name: string;
  /** Among siblings with the same match name. */
  nth: number;
}

export function pathOf(p: PropertyBase): Step[] {
  const steps: Step[] = [];
  let cur: PropertyBase = p;
  while (cur.propertyDepth > 0) {
    const parent = cur.parentProperty as PropertyGroup;
    let nth = 0;
    for (let i = 1; i <= cur.propertyIndex; i++) if (parent.property(i).matchName === cur.matchName) nth++;
    steps.unshift({ match: cur.matchName, name: cur.name, nth: nth });
    cur = parent as unknown as PropertyBase;
  }
  return steps;
}

/** Find the same property on another layer: by name inside indexed groups, else by match name. */
export function resolve(layer: Layer, steps: Step[]): PropertyBase | null {
  let cur: PropertyGroup = layer as unknown as PropertyGroup;
  for (let s = 0; s < steps.length; s++) {
    const st = steps[s];
    let found: PropertyBase | null = null;
    if (cur.propertyType === PropertyType.INDEXED_GROUP || (cur as unknown as Layer) === layer) {
      for (let i = 1; i <= cur.numProperties && !found; i++) {
        const c = cur.property(i);
        if (c.matchName === st.match && c.name === st.name) found = c;
      }
    }
    if (!found) {
      let nth = 0;
      for (let i = 1; i <= cur.numProperties && !found; i++) {
        const c = cur.property(i);
        if (c.matchName === st.match && ++nth === st.nth) found = c;
      }
    }
    if (!found) return null;
    if (s === steps.length - 1) return found;
    if (found.propertyType === PropertyType.PROPERTY) return null;
    cur = found as unknown as PropertyGroup;
  }
  return null;
}
