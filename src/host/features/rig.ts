/**
 * Rig (host): Connect Layers, Follow Path and Parent to Null. The expressions come from
 * src/core/rig-expr.ts.
 */
import type { ConnectArgs, FollowPathArgs, NullArgs, RigResult } from '../../shared/api/rig.ts';
import {
  buildConnectExpression,
  buildFollowExpression,
  buildOrientExpression,
  followControlOf,
  isFollowExpression,
} from '../../core/rig-expr.ts';
import type { PathSource } from '../../core/rig-expr.ts';
import { quote } from '../../core/motion-expr.ts';
import { center, unionOf } from '../../core/xform.ts';
import type { Box, Vec3 } from '../../core/xform.ts';
import { apply } from '../../core/xform.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { clamp, plural } from '../runtime/util.ts';
import { frameTime, requireComp, undoable, withUnlocked } from '../ae/comp.ts';
import type { Prop } from '../ae/keys.ts';
import { selectedLayers, selectedLeafProperties, layerOf } from '../ae/selection.ts';
import { eachLeaf, propsWithExpression } from '../ae/walk.ts';
import { compMatrix, hasBounds, is3D, layerBounds, readXform, toParentPoint } from '../ae/transform.ts';
import { bakeFrames } from '../ae/bake.ts';

const SLIDER = 'ADBE Slider Control';
const BOUNDS = { extents: false, masks: false, ignoreTextAnimators: false };

/** The selected layers in the order they were picked. */
function picked(comp: CompItem): Layer[] {
  const out: Layer[] = [];
  const sel = comp.selectedLayers;
  for (let i = 0; i < sel.length; i++) out.push(sel[i]);
  return out;
}

function isCameraOrLight(layer: Layer): boolean {
  return layer instanceof CameraLayer || layer instanceof LightLayer;
}

/** An expression can only find a layer by name when no other layer has that name. */
function requireUniqueName(comp: CompItem, layer: Layer): void {
  let n = 0;
  for (let i = 1; i <= comp.numLayers; i++) if (comp.layer(i).name === layer.name) n++;
  if (n > 1) fail('INVALID_ARGS', 'Two layers are called "' + layer.name + '". Rename one so the expression can tell them apart.');
}

function selectOnly(comp: CompItem, layers: Layer[]): void {
  const sel = comp.selectedLayers;
  for (let i = sel.length - 1; i >= 0; i--) sel[i].selected = false;
  for (let i = 0; i < layers.length; i++) layers[i].selected = true;
}

/** Set an expression and make After Effects evaluate it. Returns its error, or ''. */
function tryExpression(comp: CompItem, p: Prop, expr: string): string {
  p.expression = expr;
  p.expressionEnabled = true;
  try {
    p.valueAtTime(comp.time, false);
  } catch (e) {
    // Reported in expressionError.
  }
  return p.expressionError || '';
}

// ---- Connect Layers -------------------------------------------------------------------------------

function vectors(layer: Layer): PropertyGroup {
  const root = layer.property('ADBE Root Vectors Group') as PropertyGroup;
  return (root.property(1) as PropertyGroup).property('ADBE Vectors Group') as PropertyGroup;
}

function connect(a: ConnectArgs): RigResult {
  const comp = requireComp();
  const layers: Layer[] = [];
  let skipped = 0;
  const all = picked(comp);
  for (let i = 0; i < all.length; i++) {
    if (isCameraOrLight(all[i])) skipped++;
    else layers.push(all[i]);
  }
  if (layers.length < 2) fail('NO_SELECTION', 'Select two or more layers to connect, in the order the line should go.');
  for (let i = 0; i < layers.length; i++) requireUniqueName(comp, layers[i]);
  const hub = a.mode === 'hub';
  const curved = !!a.curved && !hub;
  const closed = !!a.closed && !hub && layers.length > 2;
  const width = clamp(typeof a.width === 'number' ? a.width : 4, 0.1, 1000);
  const color = a.color && a.color.length >= 3 ? [a.color[0], a.color[1], a.color[2]] : [1, 1, 1];
  let bottom = layers[0];
  for (let i = 1; i < layers.length; i++) if (layers[i].index > bottom.index) bottom = layers[i];

  return undoable('Connect Layers', () => {
    const shape = comp.layers.addShape();
    shape.name = 'Connection';
    shape.moveAfter(bottom);
    const root = shape.property('ADBE Root Vectors Group') as PropertyGroup;
    const group = root.addProperty('ADBE Vector Group') as PropertyGroup;
    group.name = hub ? 'Spokes' : 'Line';
    const names: string[][] = [];
    if (hub) for (let i = 1; i < layers.length; i++) names.push([layers[0].name, layers[i].name]);
    else {
      const chain: string[] = [];
      for (let i = 0; i < layers.length; i++) chain.push(layers[i].name);
      names.push(chain);
    }
    let errors = 0;
    for (let i = 0; i < names.length; i++) {
      // Adding to a group invalidates the references to what is in it: look it up each time.
      const item = vectors(shape).addProperty('ADBE Vector Shape - Group') as PropertyGroup;
      item.name = hub ? 'To ' + names[i][1] : 'Path 1';
      const path = item.property('ADBE Vector Shape') as unknown as Prop;
      if (tryExpression(comp, path, buildConnectExpression({ layers: names[i], curved: curved, closed: closed }))) errors++;
    }
    if (a.trim) vectors(shape).addProperty('ADBE Vector Filter - Trim');
    const stroke = vectors(shape).addProperty('ADBE Vector Graphic - Stroke') as PropertyGroup;
    (stroke.property('ADBE Vector Stroke Color') as unknown as Prop).setValue(color);
    (stroke.property('ADBE Vector Stroke Width') as unknown as Prop).setValue(width);
    try {
      (stroke.property('ADBE Vector Stroke Line Cap') as unknown as Prop).setValue(2);
      (stroke.property('ADBE Vector Stroke Line Join') as unknown as Prop).setValue(2);
    } catch (e) {
      // Square ends are fine too.
    }
    if (skipped) warn(plural(skipped, 'camera or light', 'cameras or lights') + ' skipped: they have no anchor point to connect.');
    if (errors) warn('After Effects reported an expression error on the line: check the layer names.');
    selectOnly(comp, [shape]);
    return { summary: 'Connected ' + plural(layers.length, 'layer') + ' with a live ' + (curved ? 'curve' : 'line') + '.', count: 1, layers: 1 };
  });
}

// ---- Follow Path ----------------------------------------------------------------------------------

const SHAPE_PATH = 'ADBE Vector Shape';
const MASK_PATH = 'ADBE Mask Shape';

interface FoundPath {
  layer: Layer;
  source: PathSource;
}

/** Names must be unique among siblings, or the expression could reach the wrong one. */
function uniqueAmongSiblings(p: PropertyBase, what: string): void {
  const parent = p.parentProperty;
  if (!parent) return;
  let n = 0;
  for (let i = 1; i <= parent.numProperties; i++) if (parent.property(i).name === p.name) n++;
  if (n > 1) fail('INVALID_ARGS', 'Two ' + what + ' called "' + p.name + '" sit side by side. Rename one so Follow Path can find the path.');
}

/** Describe a path property for the expression: its mask, or the shape groups around it. */
function sourceOf(prop: PropertyBase): FoundPath {
  const layer = layerOf(prop);
  if (prop.matchName === MASK_PATH) {
    const mask = prop.parentProperty as PropertyBase;
    uniqueAmongSiblings(mask, 'masks');
    return { layer: layer, source: { layer: layer.name, mask: mask.name } };
  }
  const item = prop.parentProperty as PropertyBase;
  uniqueAmongSiblings(item, 'paths');
  const groups: string[] = [];
  let g = item.parentProperty as PropertyBase | null;
  // ADBE Vectors Group (contents) -> ADBE Vector Group (a group) -> ... -> ADBE Root Vectors Group.
  while (g && g.matchName !== 'ADBE Root Vectors Group') {
    if (g.matchName === 'ADBE Vector Group') {
      uniqueAmongSiblings(g, 'groups');
      groups.unshift(g.name);
    }
    g = g.parentProperty;
  }
  return { layer: layer, source: { layer: layer.name, groups: groups, path: item.name } };
}

/** The first mask, else the first Bezier shape path of a layer. */
function firstPathOf(layer: Layer): PropertyBase | null {
  const masks = layer.property('ADBE Mask Parade') as PropertyGroup;
  if (masks && masks.numProperties) return (masks.property(1) as PropertyGroup).property(MASK_PATH);
  const root = layer.property('ADBE Root Vectors Group') as PropertyGroup;
  if (!root) return null;
  let found: PropertyBase | null = null;
  eachLeaf(root, (p) => {
    if (!found && p.matchName === SHAPE_PATH) found = p as unknown as PropertyBase;
  });
  return found;
}

function findPath(comp: CompItem, layers: Layer[]): FoundPath | null {
  const leaves = selectedLeafProperties(comp);
  for (let i = 0; i < leaves.length; i++) {
    const m = leaves[i].matchName;
    if (m === SHAPE_PATH || m === MASK_PATH) return sourceOf(leaves[i] as unknown as PropertyBase);
  }
  for (let i = layers.length - 1; i >= 0; i--) {
    const p = firstPathOf(layers[i]);
    if (p) return sourceOf(p);
  }
  return null;
}

function transformProp(layer: Layer, matchName: string): Prop | null {
  const tr = layer.property('ADBE Transform Group') as PropertyGroup;
  return tr ? (tr.property(matchName) as unknown as Prop) : null;
}

/** The follower's Slider Control called `name`, keyed 0 to 100 over the work area. */
function progressSlider(comp: CompItem, layer: Layer): string {
  const fx = layer.property('ADBE Effect Parade') as PropertyGroup;
  const base = 'Follow Path';
  let use = base;
  let group: PropertyGroup | null = null;
  for (let n = 2; n < 100; n++) {
    const found = fx.property(use) as PropertyGroup;
    if (!found) break;
    if (found.matchName === SLIDER) {
      group = found;
      break;
    }
    use = base + ' ' + n;
  }
  if (!group) {
    group = fx.addProperty(SLIDER) as PropertyGroup;
    group.name = use;
  }
  const s = group.property(1) as unknown as Prop;
  while (s.numKeys > 0) s.removeKey(s.numKeys);
  const fd = comp.frameDuration;
  const f0 = Math.round(comp.workAreaStart / fd);
  const f1 = Math.max(f0 + 1, Math.round((comp.workAreaStart + comp.workAreaDuration) / fd) - 1);
  s.setValueAtTime(frameTime(comp, f0), 0);
  s.setValueAtTime(frameTime(comp, f1), 100);
  s.setInterpolationTypeAtKey(1, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
  s.setInterpolationTypeAtKey(2, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
  return use;
}

function followCreate(a: FollowPathArgs): RigResult {
  const comp = requireComp();
  const layers = picked(comp);
  const found = findPath(comp, layers);
  if (!found) fail('NO_SELECTION', 'Select the layers to move and, last, the layer with the path (a mask or a shape path).');
  const followers: Layer[] = [];
  for (let i = 0; i < layers.length; i++) {
    if (layers[i].index !== found.layer.index && !isCameraOrLight(layers[i])) followers.push(layers[i]);
  }
  if (!followers.length) fail('NO_SELECTION', 'Select the layers that should follow the path too (the path layer is picked last).');
  requireUniqueName(comp, found.layer);

  return undoable('Follow Path', () => {
    let errors = '';
    for (let i = 0; i < followers.length; i++) {
      const layer = followers[i];
      withUnlocked(layer, () => {
        const control = progressSlider(comp, layer);
        const threeD = is3D(layer);
        const opts = { path: found.source, control: control, threeD: threeD };
        const pos = transformProp(layer, 'ADBE Position') as Prop;
        if (pos.dimensionsSeparated) {
          const dims = threeD ? 3 : 2;
          for (let d = 0; d < dims; d++) {
            const part = transformProp(layer, 'ADBE Position_' + d) as Prop;
            errors = errors || tryExpression(comp, part, buildFollowExpression(opts, d));
          }
        } else errors = errors || tryExpression(comp, pos, buildFollowExpression(opts));
        const rot = transformProp(layer, 'ADBE Rotate Z');
        if (rot) {
          if (a.orient) errors = errors || tryExpression(comp, rot, buildOrientExpression(opts));
          else if (rot.expression && isFollowExpression(rot.expression)) rot.expression = '';
        }
      });
    }
    if (errors) warn('After Effects reported an expression error (' + errors + ').');
    const where = found.source.mask !== undefined ? found.source.mask : found.source.path;
    return {
      summary: plural(followers.length, 'layer') + ' now ' + (followers.length === 1 ? 'follows ' : 'follow ') + where + ' of ' + found.layer.name + ' over the work area.',
      count: followers.length,
      layers: followers.length,
    };
  });
}

function followRelease(): RigResult {
  const comp = requireComp();
  const layers = selectedLayers(comp);
  const jobs: { layer: Layer; props: Prop[] }[] = [];
  for (let i = 0; i < layers.length; i++) {
    const props = propsWithExpression([layers[i]], isFollowExpression);
    if (props.length) jobs.push({ layer: layers[i], props: props });
  }
  if (!jobs.length) fail('NOT_FOUND', 'No Follow Path on the selected layers. Select the layers that follow a path.');
  return undoable('Release Follow Path', () => {
    let keys = 0;
    for (let i = 0; i < jobs.length; i++) {
      const layer = jobs[i].layer;
      const t0 = Math.max(0, layer.inPoint);
      const t1 = Math.min(layer.outPoint, comp.duration);
      withUnlocked(layer, () => {
        const controls: string[] = [];
        for (let k = 0; k < jobs[i].props.length; k++) {
          const name = followControlOf(jobs[i].props[k].expression);
          if (name) controls.push(name);
        }
        for (let k = 0; k < jobs[i].props.length; k++) keys += bakeFrames(comp, jobs[i].props[k], t0, t1);
        // The progress slider goes when nothing else reads it.
        const fx = layer.property('ADBE Effect Parade') as PropertyGroup;
        for (let k = 0; k < controls.length; k++) {
          const ref = 'effect(' + quote(controls[k]) + ')';
          if (propsWithExpression([layer], (e) => e.indexOf(ref) >= 0).length) continue;
          const s = fx.property(controls[k]) as PropertyGroup;
          if (s && s.matchName === SLIDER) s.remove();
        }
      });
    }
    return {
      summary: 'Released ' + plural(jobs.length, 'layer') + ': the motion is now ' + plural(keys, 'keyframe') + '.',
      count: jobs.length,
      layers: jobs.length,
    };
  });
}

// ---- Parent to Null --------------------------------------------------------------------------

function uniqueLayerName(comp: CompItem, base: string): string {
  const taken: { [n: string]: boolean } = {};
  for (let i = 1; i <= comp.numLayers; i++) taken['n:' + comp.layer(i).name] = true;
  if (!taken['n:' + base]) return base;
  for (let n = 2; ; n++) if (!taken['n:' + base + ' ' + n]) return base + ' ' + n;
}

/** Where a layer is in the composition: its anchor point through every parent. */
function anchorInComp(layer: Layer, t: number): Vec3 {
  return apply(compMatrix(layer, t), readXform(layer, t).anchor);
}

function nullCreate(a: NullArgs): RigResult {
  const comp = requireComp();
  const layers = picked(comp);
  if (!layers.length) fail('NO_SELECTION', 'Select the layers the null should carry.');
  const t = comp.time;
  let three = false;
  for (let i = 0; i < layers.length; i++) if (is3D(layers[i])) three = true;

  let at: Vec3;
  if (a.at === 'first') at = anchorInComp(layers[0], t);
  else {
    const boxes: Box[] = [];
    for (let i = 0; i < layers.length; i++) {
      const b = hasBounds(layers[i]) ? layerBounds(layers[i], t, BOUNDS) : null;
      if (b) boxes.push(b);
      else {
        const p = anchorInComp(layers[i], t);
        boxes.push({ min: p, max: [p[0], p[1], p[2]] });
      }
    }
    at = center(unionOf(boxes));
  }

  // The layers to carry: those whose parent is not carried too.
  const inSel: { [i: string]: boolean } = {};
  for (let i = 0; i < layers.length; i++) inSel['i' + layers[i].index] = true;
  const tops: Layer[] = [];
  for (let i = 0; i < layers.length; i++) {
    let p = layers[i].parent;
    let carried = false;
    while (p && !carried) {
      if (inSel['i' + p.index]) carried = true;
      p = p.parent;
    }
    if (!carried) tops.push(layers[i]);
  }
  // If they all share a parent, the null goes under it so they keep its motion.
  let shared: Layer | null = tops[0].parent;
  for (let i = 1; i < tops.length && shared; i++) if (!tops[i].parent || tops[i].parent!.index !== shared.index) shared = null;

  let top = layers[0];
  let inPoint = layers[0].inPoint;
  let outPoint = layers[0].outPoint;
  for (let i = 1; i < layers.length; i++) {
    if (layers[i].index < top.index) top = layers[i];
    inPoint = Math.min(inPoint, layers[i].inPoint);
    outPoint = Math.max(outPoint, layers[i].outPoint);
  }

  return undoable('Parent to Null', () => {
    const nl = comp.layers.addNull(comp.duration);
    nl.name = uniqueLayerName(comp, 'Control');
    if (three) nl.threeDLayer = true;
    const src = nl.source as AVItem;
    const anchor = transformProp(nl, 'ADBE Anchor Point') as Prop;
    anchor.setValue(three ? [src.width / 2, src.height / 2, 0] : [src.width / 2, src.height / 2]);
    nl.moveBefore(top);
    try {
      nl.inPoint = inPoint;
      nl.outPoint = outPoint;
    } catch (e) {
      // Keeps the composition's duration.
    }
    if (shared) nl.setParentWithJump(shared);
    const p = toParentPoint(nl, t, at);
    (transformProp(nl, 'ADBE Position') as Prop).setValue(three ? [p[0], p[1], p[2]] : [p[0], p[1]]);
    let moved = 0;
    for (let i = 0; i < tops.length; i++) {
      const layer = tops[i];
      if (layer.parent && (!shared || layer.parent.index !== shared.index)) moved++;
      withUnlocked(layer, () => {
        layer.parent = nl;
      });
    }
    if (moved) warn(plural(moved, 'layer') + ' had another parent and now follow' + (moved === 1 ? 's' : '') + ' the null instead.');
    selectOnly(comp, [nl]);
    return { summary: nl.name + ' carries ' + plural(tops.length, 'layer') + '.', count: 1, layers: tops.length };
  });
}

export function registerRig(): void {
  handle('connect.create', connect);
  handle('followPath.create', followCreate);
  handle('followPath.release', followRelease);
  handle('nullFromSelection.create', nullCreate);
}
