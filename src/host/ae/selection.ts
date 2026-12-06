/** Reading what the user has selected in the timeline. */
import type { Prop } from './keys.ts';

export interface KeySelection {
  layer: Layer;
  prop: Prop;
  /** Selected key indices, ascending. */
  keys: number[];
}

/** The layer that owns a property (its top-level property group). */
export function layerOf(p: PropertyBase): Layer {
  return p.propertyGroup(p.propertyDepth) as unknown as Layer;
}

function isLeafProperty(p: PropertyBase): boolean {
  return p.propertyType === PropertyType.PROPERTY;
}

/**
 * Properties holding selected keyframes, in timeline order (layer index, then property order).
 * `comp.selectedProperties` lists them even when their layer is not selected.
 */
export function selectedKeyframes(comp: CompItem): KeySelection[] {
  const out: KeySelection[] = [];
  const props = comp.selectedProperties as unknown as PropertyBase[];
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!isLeafProperty(p)) continue;
    const prop = p as unknown as Prop;
    if (prop.numKeys < 1) continue;
    const sel = prop.selectedKeys;
    if (!sel || sel.length < 1) continue;
    const keys: number[] = [];
    for (let k = 0; k < sel.length; k++) keys.push(sel[k]);
    keys.sort((a, b) => a - b);
    out.push({ layer: layerOf(p), prop: prop, keys: keys });
  }
  return out;
}

/** Leaf properties selected in the timeline (whether or not they have keys). */
export function selectedLeafProperties(comp: CompItem): Prop[] {
  const out: Prop[] = [];
  const props = comp.selectedProperties as unknown as PropertyBase[];
  for (let i = 0; i < props.length; i++) {
    if (isLeafProperty(props[i])) out.push(props[i] as unknown as Prop);
  }
  return out;
}

/** Selected layers in timeline (index) order. */
export function selectedLayers(comp: CompItem): Layer[] {
  const sel = comp.selectedLayers;
  const out: Layer[] = [];
  for (let i = 0; i < sel.length; i++) out.push(sel[i]);
  out.sort((a, b) => a.index - b.index);
  return out;
}

/** "Layer name › Property name", for messages. */
export function describeProp(p: Prop): string {
  return layerOf(p as unknown as PropertyBase).name + ' › ' + p.name;
}

/** Marker times of a marker property (layer or composition markers), ascending. */
export function markerTimes(markers: MarkerValueProperty | null): number[] {
  const out: number[] = [];
  if (!markers) return out;
  for (let i = 1; i <= markers.numKeys; i++) out.push(markers.keyTime(i));
  return out;
}

export function layerMarkers(layer: Layer): MarkerValueProperty | null {
  try {
    return layer.property('ADBE Marker') as unknown as MarkerValueProperty;
  } catch (e) {
    return null;
  }
}
