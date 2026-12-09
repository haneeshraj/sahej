/**
 * Vertex Nulls (host): a null at every point of the selected paths, parented to their layer, and
 * an expression on each path that makes its points follow the nulls. Release keeps the shape
 * (baking it frame by frame when the rig moves) and deletes the nulls. The geometry and the
 * expression live in src/core/vertex-nulls.ts.
 */
import type { VertexNullsArgs, VertexNullsResult } from '../../shared/api/vertex-nulls.ts';
import {
  buildRigExpression,
  isRigExpression,
  keyFramesToKeep,
  largestMove,
  rigNames,
  rigNullNames,
  toLayerSpace,
  type GroupXform,
} from '../../core/vertex-nulls.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { clamp, plural } from '../runtime/util.ts';
import { frameTime, requireComp, undoable, withUnlocked } from '../ae/comp.ts';
import type { Prop } from '../ae/keys.ts';
import { layerOf, selectedLayers } from '../ae/selection.ts';
import { eachLeaf } from '../ae/walk.ts';
import { removeUnusedSolid } from '../ae/items.ts';

const SHAPE_PATH = 'ADBE Vector Shape';
const SHAPE_PATH_GROUP = 'ADBE Vector Shape - Group';
const MASK_PATH = 'ADBE Mask Shape';
const MASK = 'ADBE Mask Atom';
const MASKS = 'ADBE Mask Parade';
const VECTOR_GROUP = 'ADBE Vector Group';
const VECTORS = 'ADBE Vectors Group';
const ROOT_VECTORS = 'ADBE Root Vectors Group';
const GROUP_TRANSFORM = 'ADBE Vector Transform Group';
const PARAMETRIC: { [matchName: string]: boolean } = {
  'ADBE Vector Shape - Rect': true,
  'ADBE Vector Shape - Ellipse': true,
  'ADBE Vector Shape - Star': true,
};

interface PathRef {
  layer: Layer;
  prop: Prop;
  /** The path's own name: "Path 1", "Mask 1". */
  name: string;
  /** The shape groups around the path, innermost first. */
  groups: PropertyGroup[];
  /** Identity for de-duplicating: layer index and the property's index path. */
  key: string;
}

interface Found {
  paths: PathRef[];
  /** Parametric shapes met on the way ("Shape Layer 1 › Rectangle Path 1"). */
  parametric: string[];
}

function describe(r: PathRef): string {
  return r.layer.name + ' › ' + r.name;
}

function keyOf(p: PropertyBase): string {
  let k = '';
  let cur: PropertyBase = p;
  while (cur.propertyDepth > 0) {
    k = cur.propertyIndex + '.' + k;
    cur = cur.parentProperty as unknown as PropertyBase;
  }
  return layerOf(p).index + ':' + k;
}

function pathRef(p: PropertyBase): PathRef {
  const holder = p.parentProperty as PropertyGroup;
  const groups: PropertyGroup[] = [];
  let cur = holder.parentProperty as PropertyGroup;
  while (cur && cur.propertyDepth > 0) {
    if (cur.matchName === VECTOR_GROUP) groups.push(cur);
    cur = cur.parentProperty as PropertyGroup;
  }
  return { layer: layerOf(p), prop: p as unknown as Prop, name: holder.name, groups: groups, key: keyOf(p) };
}

/** Every Bezier path inside a shape group's contents, depth first, in timeline order. */
function shapePathsIn(contents: PropertyGroup, found: Found, layerName: string): void {
  for (let i = 1; i <= contents.numProperties; i++) {
    const c = contents.property(i);
    const m = c.matchName;
    if (m === SHAPE_PATH_GROUP) found.paths.push(pathRef((c as PropertyGroup).property(SHAPE_PATH)));
    else if (PARAMETRIC.hasOwnProperty(m)) found.parametric.push(layerName + ' › ' + c.name);
    else if (m === VECTOR_GROUP) shapePathsIn((c as PropertyGroup).property(VECTORS) as PropertyGroup, found, layerName);
  }
}

function masksIn(parade: PropertyGroup, found: Found): void {
  for (let i = 1; i <= parade.numProperties; i++) found.paths.push(pathRef((parade.property(i) as PropertyGroup).property(MASK_PATH)));
}

function isNull(layer: Layer): boolean {
  return !!(layer as AVLayer).nullLayer;
}

/** A layer's own paths: Bezier paths for a shape layer, masks for any other layer that has them. */
function layerPaths(layer: Layer, found: Found, withMasks: boolean): void {
  if (layer instanceof ShapeLayer) shapePathsIn(layer.property(ROOT_VECTORS) as PropertyGroup, found, layer.name);
  if (withMasks || !(layer instanceof ShapeLayer)) {
    if (layer instanceof CameraLayer || layer instanceof LightLayer || isNull(layer)) return;
    const parade = layer.property(MASKS) as PropertyGroup;
    if (parade) masksIn(parade, found);
  }
}

/**
 * Drop the groups that hold another selected group: After Effects lists the groups around a
 * selected one too, and "Shape 1" selected should not mean every path in Contents.
 */
function innermost(groups: PropertyBase[]): PropertyBase[] {
  const keys: string[] = [];
  for (let i = 0; i < groups.length; i++) keys.push(keyOf(groups[i]));
  const out: PropertyBase[] = [];
  for (let i = 0; i < groups.length; i++) {
    let holdsOther = false;
    for (let j = 0; j < groups.length && !holdsOther; j++) {
      if (keys[j] !== keys[i] && keys[j].indexOf(keys[i]) === 0) holdsOther = true;
    }
    if (!holdsOther) out.push(groups[i]);
  }
  return out;
}

function dedupe(found: Found): Found {
  const seen: { [key: string]: boolean } = {};
  const paths: PathRef[] = [];
  for (let i = 0; i < found.paths.length; i++) {
    const r = found.paths[i];
    if (seen.hasOwnProperty(r.key)) continue;
    seen[r.key] = true;
    paths.push(r);
  }
  return { paths: paths, parametric: found.parametric };
}

/**
 * The paths a command works on: selected Path or Mask properties first; else the paths inside
 * selected shape groups or Masks; else the layers' own paths. Returns null when nothing in the
 * property selection points at paths, so the caller can fall back to layers.
 */
function selectedPathProps(comp: CompItem): Found | null {
  const explicit: Found = { paths: [], parametric: [] };
  const groups: PropertyBase[] = [];
  const props = comp.selectedProperties as unknown as PropertyBase[];
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const m = p.matchName;
    if (m === SHAPE_PATH || m === MASK_PATH) explicit.paths.push(pathRef(p));
    else if (m === SHAPE_PATH_GROUP) explicit.paths.push(pathRef((p as PropertyGroup).property(SHAPE_PATH)));
    else if (m === MASK) explicit.paths.push(pathRef((p as PropertyGroup).property(MASK_PATH)));
    else if (PARAMETRIC.hasOwnProperty(m)) explicit.parametric.push(layerOf(p).name + ' › ' + p.name);
    else if (m === VECTOR_GROUP || m === VECTORS || m === ROOT_VECTORS || m === MASKS) groups.push(p);
  }
  if (explicit.paths.length || explicit.parametric.length) return dedupe(explicit);
  if (!groups.length) return null;
  const found: Found = { paths: [], parametric: [] };
  const inner = innermost(groups);
  for (let i = 0; i < inner.length; i++) {
    const g = inner[i] as PropertyGroup;
    const name = layerOf(inner[i]).name;
    if (g.matchName === MASKS) masksIn(g, found);
    else if (g.matchName === VECTOR_GROUP) shapePathsIn(g.property(VECTORS) as PropertyGroup, found, name);
    else shapePathsIn(g, found, name);
  }
  return dedupe(found);
}

// ---- create -------------------------------------------------------------------------------------

function readGroups(groups: PropertyGroup[], t: number): GroupXform[] {
  const out: GroupXform[] = [];
  for (let i = 0; i < groups.length; i++) {
    const tr = groups[i].property(GROUP_TRANSFORM) as PropertyGroup;
    const v = (m: string) => (tr.property(m) as unknown as Prop).valueAtTime(t, false);
    out.push({
      anchor: v('ADBE Vector Anchor'),
      position: v('ADBE Vector Position'),
      scale: v('ADBE Vector Scale'),
      skew: v('ADBE Vector Skew'),
      skewAxis: v('ADBE Vector Skew Axis'),
      rotation: v('ADBE Vector Rotation'),
    });
  }
  return out;
}

function transformProp(layer: Layer, matchName: string): Prop {
  return (layer.property('ADBE Transform Group') as PropertyGroup).property(matchName) as unknown as Prop;
}

/** The solid every null of one rig shares (named so in the Project panel). */
const NULL_SOLID = 'Vertex Null';

/** The solids behind these nulls, each once. Read them before the nulls go. */
function solidsOf(nulls: Layer[]): AVItem[] {
  const seen: { [id: string]: boolean } = {};
  const out: AVItem[] = [];
  for (let i = 0; i < nulls.length; i++) {
    const src = (nulls[i] as AVLayer).source;
    if (!src || seen.hasOwnProperty('s' + src.id)) continue;
    seen['s' + src.id] = true;
    out.push(src);
  }
  return out;
}

/** Remove the vertex-null solids (each listed once) that no composition uses any more. */
function removeUnusedSolids(items: AVItem[]): void {
  for (let i = 0; i < items.length; i++) if (items[i].name === NULL_SOLID) removeUnusedSolid(items[i]);
}

/**
 * One null per point, all sharing one small solid. The last point's null goes in first, just
 * above the layer; each duplicate lands above the one before, so the nulls read Point 1, 2, 3...
 * from the top. Parented with setParentWithJump, which keeps the values as they are (no
 * compensation), so a null's Position is its point in the layer's own space and the nulls move,
 * turn and scale with the layer.
 */
function makeNulls(comp: CompItem, layer: Layer, positions: number[][], names: string[], size: number, three: boolean): Layer[] {
  const n = positions.length;
  const out: Layer[] = [];
  const first = comp.layers.addNull(comp.duration);
  const src = first.source as AVItem;
  src.width = size;
  src.height = size;
  try {
    src.name = NULL_SOLID;
  } catch (e) {
    // The solid keeps its default name.
  }
  if (three) first.threeDLayer = true;
  transformProp(first, 'ADBE Anchor Point').setValue(three ? [size / 2, size / 2, 0] : [size / 2, size / 2]);
  first.moveBefore(layer);
  first.setParentWithJump(layer);
  try {
    first.inPoint = layer.inPoint;
    first.outPoint = layer.outPoint;
  } catch (e) {
    // Keeps the composition's duration.
  }
  first.name = names[n - 1];
  transformProp(first, 'ADBE Position').setValue(positions[n - 1]);
  out[n - 1] = first;
  let prev: Layer = first;
  for (let i = n - 2; i >= 0; i--) {
    const d = prev.duplicate();
    d.name = names[i];
    transformProp(d, 'ADBE Position').setValue(positions[i]);
    out[i] = d;
    prev = d;
  }
  return out;
}

interface NameSet {
  [name: string]: boolean;
}

/** Rig one path. Returns its nulls, or null when it could not be rigged (and was left alone). */
function rigPath(comp: CompItem, r: PathRef, size: number, base: string, taken: NameSet): Layer[] | null {
  const t = comp.time;
  const shape = r.prop.valueAtTime(t, true) as Shape;
  const groups = readGroups(r.groups, t);
  const three = !!(r.layer as AVLayer).threeDLayer;
  const names = rigNames(base, shape.vertices.length, (name) => taken.hasOwnProperty('n:' + name));
  const positions: number[][] = [];
  for (let i = 0; i < shape.vertices.length; i++) {
    const q = toLayerSpace(groups, shape.vertices[i]);
    positions.push(three ? [q[0], q[1], 0] : [q[0], q[1]]);
  }
  const nulls = makeNulls(comp, r.layer, positions, names, size, three);
  for (let i = 0; i < names.length; i++) taken['n:' + names[i]] = true;

  return withUnlocked(r.layer, () => {
    r.prop.expression = buildRigExpression({ nulls: names, groups: r.groups.length });
    // Check the rig before keeping it: the path must not move when its nulls are first placed.
    const after = r.prop.valueAtTime(t, false) as Shape;
    const error = r.prop.expressionError;
    const jump = after && after.vertices ? largestMove(shape.vertices, after.vertices) : Infinity;
    if (error || jump > 0.01) {
      r.prop.expression = '';
      const solids = solidsOf(nulls);
      for (let i = 0; i < nulls.length; i++) nulls[i].remove();
      removeUnusedSolids(solids);
      warn(
        error
          ? describe(r) + ' could not take the rig (' + error + '), so it was left as it was.'
          : describe(r) + ' did not line up with its nulls (off by ' + Math.round(jump * 100) / 100 + ' px), so it was left as it was.',
      );
      return null;
    }
    if (r.prop.numKeys > 0) warn(describe(r) + ' has keyframes: its points now follow the nulls, and its curve handles keep animating.');
    return nulls;
  });
}

function create(a: VertexNullsArgs): VertexNullsResult {
  const comp = requireComp();
  const size = typeof a.size === 'number' && a.size > 0 ? clamp(Math.round(a.size), 4, 400) : 20;
  let found = selectedPathProps(comp);
  if (!found) {
    found = { paths: [], parametric: [] };
    const layers = selectedLayers(comp);
    if (!layers.length) fail('NO_SELECTION', 'Select shape layers, paths or masks first.');
    for (let i = 0; i < layers.length; i++) layerPaths(layers[i], found, false);
    found = dedupe(found);
  }
  if (found.parametric.length) {
    warn(
      (found.parametric.length === 1 ? found.parametric[0] + ' is a parametric shape' : found.parametric.join(', ') + ' are parametric shapes') +
        ' without points to pin: right-click it in the timeline, choose Convert To Bezier Path, then try again.',
    );
  }
  const todo: PathRef[] = [];
  let reason = '';
  for (let i = 0; i < found.paths.length; i++) {
    const r = found.paths[i];
    const expr = r.prop.expression;
    if (expr) {
      const rigged = isRigExpression(expr);
      warn(describe(r) + (rigged ? ' already follows its nulls: skipped.' : ' has its own expression: skipped.'));
      reason = describe(r) + (rigged ? ' already follows its nulls.' : ' has its own expression, so Sahaj left it alone.');
      continue;
    }
    const shape = r.prop.valueAtTime(comp.time, true) as Shape;
    if (!shape || !shape.vertices || !shape.vertices.length) {
      reason = describe(r) + ' has no points yet.';
      continue;
    }
    todo.push(r);
  }
  if (!todo.length) {
    if (reason) fail('NOT_FOUND', reason);
    if (found.parametric.length) fail('UNSUPPORTED', 'Parametric shapes have no points to pin: convert them to Bezier paths first (right-click › Convert To Bezier Path).');
    fail('NOT_FOUND', 'No paths or masks on the selection. Select shape layers, paths or masks.');
  }

  return undoable('Vertex Nulls', () => {
    // Existing layer names, so every null name (and so every expression reference) is unique.
    const taken: NameSet = {};
    for (let i = 1; i <= comp.numLayers; i++) taken['n:' + comp.layer(i).name] = true;
    // Name nulls after the layer alone when it gets one rig; after the layer and path otherwise.
    // (Worked out before any null goes in: new layers shift the indices.)
    const perLayer: { [index: string]: number } = {};
    for (let i = 0; i < todo.length; i++) {
      const id = 'l' + todo[i].layer.index;
      perLayer[id] = (perLayer.hasOwnProperty(id) ? perLayer[id] : 0) + 1;
    }
    const bases: string[] = [];
    for (let i = 0; i < todo.length; i++) {
      const r = todo[i];
      bases.push(perLayer['l' + r.layer.index] > 1 ? r.layer.name + ' · ' + r.name : r.layer.name);
    }
    const made: Layer[] = [];
    let rigged = 0;
    for (let i = 0; i < todo.length; i++) {
      const r = todo[i];
      const nulls = rigPath(comp, r, size, bases[i], taken);
      if (!nulls) continue;
      rigged++;
      for (let k = 0; k < nulls.length; k++) made.push(nulls[k]);
    }
    if (made.length) {
      for (let i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
      for (let i = 0; i < made.length; i++) made[i].selected = true;
    }
    const summary = rigged
      ? 'Added ' + plural(made.length, 'null') + ' to ' + plural(rigged, 'path') + ': move a null and its point follows.'
      : 'No path was rigged.';
    return { summary: summary, count: made.length, paths: rigged, nulls: made.length };
  });
}

// ---- release ------------------------------------------------------------------------------------

function findLayer(comp: CompItem, name: string): Layer | null {
  if (!name) return null;
  for (let i = 1; i <= comp.numLayers; i++) if (comp.layer(i).name === name) return comp.layer(i);
  return null;
}

function animatedLeaves(group: PropertyGroup | null): boolean {
  if (!group) return false;
  let hit = false;
  eachLeaf(group, (p) => {
    if (p.numKeys > 0 || (p.expressionEnabled && !!p.expression)) hit = true;
  });
  return hit;
}

/** True when the rig changes over time: a null or a group around the path moves. */
function rigMoves(r: PathRef, nulls: (Layer | null)[]): boolean {
  for (let i = 0; i < nulls.length; i++) {
    const nl = nulls[i];
    if (!nl) continue;
    // Re-parented elsewhere: its motion may come from anywhere.
    if (!nl.parent || nl.parent.index !== r.layer.index) return true;
    if (animatedLeaves(nl.property('ADBE Transform Group') as PropertyGroup)) return true;
  }
  for (let i = 0; i < r.groups.length; i++) if (animatedLeaves(r.groups[i].property(GROUP_TRANSFORM) as PropertyGroup)) return true;
  return false;
}

function sameShape(a: Shape, b: Shape): boolean {
  if (a.closed !== b.closed) return false;
  return largestMove(a.vertices, b.vertices) < 1e-6 && largestMove(a.inTangents, b.inTangents) < 1e-6 && largestMove(a.outTangents, b.outTangents) < 1e-6;
}

/** Write the rig's result into the path and remove the expression. Returns true when it keyframed motion. */
function bake(comp: CompItem, r: PathRef, moves: boolean): boolean {
  const p = r.prop;
  if (!moves) {
    if (p.numKeys === 0) {
      const v = p.valueAtTime(comp.time, false);
      p.expression = '';
      p.setValue(v);
    } else {
      const vals: Shape[] = [];
      for (let k = 1; k <= p.numKeys; k++) vals.push(p.valueAtTime(p.keyTime(k), false) as Shape);
      p.expression = '';
      for (let k = 1; k <= p.numKeys; k++) p.setValueAtKey(k, vals[k - 1]);
    }
    return false;
  }
  // Frame by frame over the layer's time in the composition; held stretches keep only their ends.
  const fd = comp.frameDuration;
  const first = Math.max(0, Math.ceil(r.layer.inPoint / fd - 1e-6));
  const last = Math.max(first, Math.floor(Math.min(r.layer.outPoint, comp.duration) / fd - 1e-6));
  const times: number[] = [];
  const values: Shape[] = [];
  for (let f = first; f <= last; f++) {
    times.push(frameTime(comp, f));
    values.push(p.valueAtTime(frameTime(comp, f), false) as Shape);
  }
  const keep = keyFramesToKeep((i, j) => sameShape(values[i], values[j]), values.length);
  p.expression = '';
  while (p.numKeys > 0) p.removeKey(p.numKeys);
  if (keep.length === 1) {
    p.setValue(values[keep[0]]);
    return false;
  }
  const kt: number[] = [];
  const kv: Shape[] = [];
  for (let i = 0; i < keep.length; i++) {
    kt.push(times[keep[i]]);
    kv.push(values[keep[i]]);
  }
  p.setValuesAtTimes(kt, kv);
  return true;
}

/** Every path in the composition that follows nulls. */
function everyRig(comp: CompItem): PathRef[] {
  const found: Found = { paths: [], parametric: [] };
  for (let i = 1; i <= comp.numLayers; i++) layerPaths(comp.layer(i), found, true);
  const out: PathRef[] = [];
  for (let i = 0; i < found.paths.length; i++) if (isRigExpression(found.paths[i].prop.expression)) out.push(found.paths[i]);
  return out;
}

/** Rigs on the selection: selected paths; else the selected layers' rigs and the rigs that use selected nulls. */
function findRigs(comp: CompItem): PathRef[] {
  const rigs: PathRef[] = [];
  const seen: { [key: string]: boolean } = {};
  const add = (r: PathRef) => {
    if (seen.hasOwnProperty(r.key) || !isRigExpression(r.prop.expression)) return;
    seen[r.key] = true;
    rigs.push(r);
  };
  const fromProps = selectedPathProps(comp);
  if (fromProps) {
    for (let i = 0; i < fromProps.paths.length; i++) add(fromProps.paths[i]);
    return rigs;
  }
  const layers = selectedLayers(comp);
  let all: PathRef[] | null = null;
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    if (isNull(layer)) {
      // A vertex null: the rigs that use it, wherever it is parented now.
      if (!all) all = everyRig(comp);
      for (let k = 0; k < all.length; k++) {
        const names = rigNullNames(all[k].prop.expression);
        for (let n = 0; n < names.length; n++) if (names[n] === layer.name) add(all[k]);
      }
    } else {
      const found: Found = { paths: [], parametric: [] };
      layerPaths(layer, found, true);
      for (let k = 0; k < found.paths.length; k++) add(found.paths[k]);
    }
  }
  return rigs;
}

function release(): VertexNullsResult {
  const comp = requireComp();
  const rigs = findRigs(comp);
  if (!rigs.length) fail('NOT_FOUND', 'No Vertex Nulls on the selection. Select a rigged layer, its path, or one of its nulls.');
  return undoable('Release Vertex Nulls', () => {
    // Bake every rig first, while all its nulls are still there. Layer indices hold until the
    // nulls go, so they identify the nulls here.
    const nulls: Layer[] = [];
    const listed: { [index: string]: boolean } = {};
    let baked = 0;
    for (let i = 0; i < rigs.length; i++) {
      const r = rigs[i];
      const names = rigNullNames(r.prop.expression);
      const own: (Layer | null)[] = [];
      for (let k = 0; k < names.length; k++) own.push(findLayer(comp, names[k]));
      const moves = rigMoves(r, own);
      if (withUnlocked(r.layer, () => bake(comp, r, moves))) baked++;
      for (let k = 0; k < own.length; k++) {
        const nl = own[k];
        if (!nl || listed.hasOwnProperty('i' + nl.index)) continue;
        listed['i' + nl.index] = true;
        nulls.push(nl);
      }
    }
    // Keep a null that some other layer is parented to; delete the rest, then their solid.
    const doomed: Layer[] = [];
    const kept: string[] = [];
    for (let i = 0; i < nulls.length; i++) {
      let holds = false;
      for (let j = 1; j <= comp.numLayers && !holds; j++) {
        const other = comp.layer(j);
        if (other.parent && other.parent.index === nulls[i].index && !listed.hasOwnProperty('i' + other.index)) holds = true;
      }
      if (holds) kept.push(nulls[i].name);
      else doomed.push(nulls[i]);
    }
    const solids = solidsOf(doomed);
    for (let i = 0; i < doomed.length; i++) {
      if (doomed[i].locked) doomed[i].locked = false;
      doomed[i].remove();
    }
    removeUnusedSolids(solids);
    if (kept.length) warn('Kept ' + kept.join(', ') + ': other layers are parented to ' + (kept.length === 1 ? 'it.' : 'them.'));
    const what = 'Released ' + plural(rigs.length, 'path') + ' and removed ' + plural(doomed.length, 'null');
    const summary = what + (baked ? ': the motion is baked into path keyframes.' : ': the shape stays as it is.');
    return { summary: summary, count: rigs.length, paths: rigs.length, nulls: doomed.length };
  });
}

export function registerVertexNulls(): void {
  handle('vertexNulls.create', create);
  handle('vertexNulls.release', release);
}
