/**
 * Layer transforms in After Effects: reading them as matrices, measuring visible bounds in
 * composition space, and writing Position / Anchor Point changes that respect keyframes,
 * separated dimensions and expressions.
 */
import {
  apply, intersect, invert, isEmpty, layerMatrix, mul, identity, pathBounds, tidy, transformRect, unionOf,
  type Box, type Mat, type Vec3, type Xform,
} from '../../core/xform.ts';
import type { BoundsOptions, KeyMode } from '../../shared/api/layout.ts';
import type { Prop } from './keys.ts';
import { warn } from '../runtime/router.ts';

export function transformGroup(layer: Layer): PropertyGroup {
  return layer.property('ADBE Transform Group') as PropertyGroup;
}

function tprop(layer: Layer, matchName: string): Prop | null {
  const g = transformGroup(layer);
  const p = g ? (g.property(matchName) as unknown as Prop) : null;
  return p || null;
}

/** Cameras and lights have no content box and no anchor point. */
export function hasBounds(layer: Layer): boolean {
  return !(layer instanceof CameraLayer) && !(layer instanceof LightLayer);
}

export function is3D(layer: Layer): boolean {
  return !!(layer as AVLayer).threeDLayer;
}

function vec(v: unknown, n: number): Vec3 {
  const out: Vec3 = [];
  if (typeof v === 'number') out.push(v);
  else {
    const a = v as number[];
    for (let i = 0; i < a.length; i++) out.push(a[i]);
  }
  while (out.length < n) out.push(0);
  return out;
}

function valueAt(p: Prop | null, t: number, n: number): Vec3 {
  return p ? vec(p.valueAtTime(t, false), n) : vec(0, n);
}

export function separated(layer: Layer): boolean {
  const p = tprop(layer, 'ADBE Position');
  return !!(p && p.dimensionsSeparated);
}

/** Position, read from the unified or the separated properties. */
function positionAt(layer: Layer, t: number): Vec3 {
  if (!separated(layer)) return valueAt(tprop(layer, 'ADBE Position'), t, 3);
  return [
    valueAt(tprop(layer, 'ADBE Position_0'), t, 1)[0],
    valueAt(tprop(layer, 'ADBE Position_1'), t, 1)[0],
    is3D(layer) ? valueAt(tprop(layer, 'ADBE Position_2'), t, 1)[0] : 0,
  ];
}

export function readXform(layer: Layer, t: number): Xform {
  const three = is3D(layer);
  const anchor = valueAt(tprop(layer, 'ADBE Anchor Point'), t, 3);
  const position = positionAt(layer, t);
  const scale = valueAt(tprop(layer, 'ADBE Scale'), t, 3);
  if (!three) {
    anchor[2] = 0;
    position[2] = 0;
    scale[2] = 100;
    return { anchor: anchor, position: position, scale: scale, rotation: [0, 0, valueAt(tprop(layer, 'ADBE Rotate Z'), t, 1)[0]], orientation: [0, 0, 0] };
  }
  return {
    anchor: anchor,
    position: position,
    scale: scale,
    rotation: [valueAt(tprop(layer, 'ADBE Rotate X'), t, 1)[0], valueAt(tprop(layer, 'ADBE Rotate Y'), t, 1)[0], valueAt(tprop(layer, 'ADBE Rotate Z'), t, 1)[0]],
    orientation: valueAt(tprop(layer, 'ADBE Orientation'), t, 3),
  };
}

/** Parent's layer space to composition (world) space. */
export function parentMatrix(layer: Layer, t: number): Mat {
  let m = identity();
  let p = layer.parent;
  const chain: Layer[] = [];
  while (p) {
    chain.push(p);
    p = p.parent;
  }
  for (let i = chain.length - 1; i >= 0; i--) m = mul(m, hasBounds(chain[i]) ? layerMatrix(readXform(chain[i], t)) : identity());
  return m;
}

/** Layer space to composition (world) space. */
export function compMatrix(layer: Layer, t: number): Mat {
  return mul(parentMatrix(layer, t), layerMatrix(readXform(layer, t)));
}

/** A composition-space offset expressed in the layer's parent space (what Position is in). */
export function toParentOffset(layer: Layer, t: number, d: Vec3): Vec3 {
  if (!layer.parent) return [d[0], d[1], d[2]];
  const inv = invert(parentMatrix(layer, t));
  if (!inv) return [0, 0, 0];
  const o = [inv[0] * d[0] + inv[1] * d[1] + inv[2] * d[2], inv[4] * d[0] + inv[5] * d[1] + inv[6] * d[2], inv[8] * d[0] + inv[9] * d[1] + inv[10] * d[2]];
  return o;
}

export function toParentPoint(layer: Layer, t: number, p: Vec3): Vec3 {
  if (!layer.parent) return [p[0], p[1], p[2]];
  const inv = invert(parentMatrix(layer, t));
  return inv ? apply(inv, p) : [p[0], p[1], p[2]];
}

// ---- bounds -------------------------------------------------------------------------------------

function textAnimators(layer: Layer): PropertyGroup | null {
  if (!(layer instanceof TextLayer)) return null;
  const tp = layer.property('ADBE Text Properties') as PropertyGroup;
  const g = tp ? (tp.property('ADBE Text Animators') as PropertyGroup) : null;
  return g && g.numProperties ? g : null;
}

function sourceRect(layer: Layer, t: number, o: BoundsOptions): Box | null {
  const av = layer as AVLayer;
  if (typeof av.sourceRectAtTime !== 'function') return null;
  // Text animators can be switched off for the measurement and back on afterwards.
  const anims = o.ignoreTextAnimators ? textAnimators(layer) : null;
  const switched: PropertyBase[] = [];
  if (anims) {
    for (let i = 1; i <= anims.numProperties; i++) {
      const a = anims.property(i);
      if (a.enabled && a.canSetEnabled) {
        a.enabled = false;
        switched.push(a);
      }
    }
  }
  let r: { top: number; left: number; width: number; height: number };
  try {
    r = av.sourceRectAtTime(t, o.extents);
  } finally {
    for (let i = 0; i < switched.length; i++) switched[i].enabled = true;
  }
  return { min: [r.left, r.top, 0], max: [r.left + r.width, r.top + r.height, 0] };
}

function maskBounds(layer: Layer, t: number): Box | null {
  const parade = layer.property('ADBE Mask Parade') as PropertyGroup;
  if (!parade || !parade.numProperties) return null;
  const boxes: Box[] = [];
  for (let i = 1; i <= parade.numProperties; i++) {
    const m = parade.property(i) as MaskPropertyGroup;
    if (m.maskMode === MaskMode.NONE || m.inverted) continue;
    const shape = (m.property('ADBE Mask Shape') as unknown as Prop).valueAtTime(t, false) as Shape;
    if (!shape || !shape.vertices || !shape.vertices.length) continue;
    boxes.push(pathBounds(shape.vertices, shape.inTangents, shape.outTangents, shape.closed));
  }
  return boxes.length ? unionOf(boxes) : null;
}

/** The layer's content box in its own (layer) space, flat at z = 0; null for cameras and lights. */
export function layerRect(layer: Layer, t: number, o: BoundsOptions): Box | null {
  if (!hasBounds(layer)) return null;
  const r = sourceRect(layer, t, o);
  if (!r) return null;
  if (o.masks) {
    const mb = maskBounds(layer, t);
    if (mb) {
      const cut = intersect(r, mb);
      if (!isEmpty(cut)) return cut;
    }
  }
  return r;
}

/** Visible bounds in composition space (axis-aligned). */
export function layerBounds(layer: Layer, t: number, o: BoundsOptions): Box | null {
  const r = layerRect(layer, t, o);
  return r ? transformRect(compMatrix(layer, t), r) : null;
}

// ---- writing ------------------------------------------------------------------------------------

function noteExpression(layer: Layer, p: Prop): void {
  if (p.expressionEnabled && p.expression) warn(layer.name + ': ' + p.name + ' has an expression, which may override the change.');
}

/**
 * Rewrite a property's value: the static value, the value at `t` (adding a keyframe there, as
 * dragging in the viewer does), or every keyframe. `fn` receives the value and the time it is at.
 */
export function rewrite(p: Prop, mode: KeyMode, t: number, fn: (v: any, time: number) => any): void {
  if (p.numKeys === 0) {
    p.setValue(fn(p.valueAtTime(t, true), t));
  } else if (mode === 'cti') {
    p.setValueAtTime(t, fn(p.valueAtTime(t, true), t));
  } else {
    for (let k = 1; k <= p.numKeys; k++) p.setValueAtKey(k, fn(p.keyValue(k), p.keyTime(k)));
  }
}

function addTo(v: any, d: Vec3, dims: number[]): any {
  if (typeof v === 'number') return tidy(v + d[dims[0]]);
  const out: number[] = [];
  for (let i = 0; i < v.length; i++) out.push(v[i]);
  for (let i = 0; i < dims.length && i < out.length; i++) out[i] = tidy(out[i] + d[dims[i]]);
  return out;
}

export interface PositionPart {
  prop: Prop;
  /** Which components of [x, y, z] this property holds. */
  dims: number[];
}

export function positionParts(layer: Layer): PositionPart[] {
  const three = is3D(layer);
  if (!separated(layer)) return [{ prop: tprop(layer, 'ADBE Position') as Prop, dims: three ? [0, 1, 2] : [0, 1] }];
  const parts: PositionPart[] = [
    { prop: tprop(layer, 'ADBE Position_0') as Prop, dims: [0] },
    { prop: tprop(layer, 'ADBE Position_1') as Prop, dims: [1] },
  ];
  if (three) parts.push({ prop: tprop(layer, 'ADBE Position_2') as Prop, dims: [2] });
  return parts;
}

/** Move a layer by an offset in its parent's space. `offsetAt` gives the offset per time (anchor compensation). */
export function movePosition(layer: Layer, mode: KeyMode, t: number, offsetAt: (time: number) => Vec3): void {
  const parts = positionParts(layer);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    noteExpression(layer, part.prop);
    rewrite(part.prop, mode, t, (v, time) => addTo(v, offsetAt(time), part.dims));
  }
}

export function anchorProp(layer: Layer): Prop {
  return tprop(layer, 'ADBE Anchor Point') as Prop;
}

export function moveAnchor(layer: Layer, d: Vec3): void {
  const p = anchorProp(layer);
  noteExpression(layer, p);
  const dims = is3D(layer) ? [0, 1, 2] : [0, 1];
  rewrite(p, 'all', 0, (v) => addTo(v, d, dims));
}

export function rotationProps(layer: Layer): { x: Prop | null; y: Prop | null; z: Prop | null; orientation: Prop | null } {
  if (!is3D(layer)) return { x: null, y: null, z: tprop(layer, 'ADBE Rotate Z'), orientation: null };
  return { x: tprop(layer, 'ADBE Rotate X'), y: tprop(layer, 'ADBE Rotate Y'), z: tprop(layer, 'ADBE Rotate Z'), orientation: tprop(layer, 'ADBE Orientation') };
}

export function scaleProp(layer: Layer): Prop {
  return tprop(layer, 'ADBE Scale') as Prop;
}

/** True when any of the layer's own transform properties that turn or scale it are animated. */
export function turnsOrScales(layer: Layer): boolean {
  const r = rotationProps(layer);
  const list = [scaleProp(layer), r.x, r.y, r.z, r.orientation];
  for (let i = 0; i < list.length; i++) if (list[i] && (list[i] as Prop).numKeys > 0) return true;
  return false;
}
