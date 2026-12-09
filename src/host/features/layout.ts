/**
 * Layout & Transform: align, distribute, arrange, anchor points and flip. Every tool measures the
 * selected layers' visible bounds in composition space at the current time (core/xform.ts), plans
 * in pure functions (core/layout.ts) and writes Position / Anchor Point / Scale / Rotation here.
 */
import type {
  AlignArgs, AnchorArgs, ArrangeArgs, BoundsOptions, DistributeArgs, FlipArgs, KeyMode, LayoutResult,
} from '../../shared/api/layout.ts';
import { planAlign, planArrange, planDistribute } from '../../core/layout.ts';
import {
  apply, applyLinear, center, invert, layerMatrix, pointIn, tidy, unionOf, type Box, type Mat, type Vec3,
} from '../../core/xform.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural } from '../runtime/util.ts';
import { requireComp, undoable } from '../ae/comp.ts';
import {
  compMatrix, hasBounds, is3D, layerBounds, layerRect, moveAnchor, movePosition, positionParts, readXform,
  rewrite, rotationProps, scaleProp, toParentOffset, toParentPoint, turnsOrScales,
} from '../ae/transform.ts';
import type { Prop } from '../ae/keys.ts';

interface Item {
  layer: Layer;
  /** Composition-space bounds. */
  box: Box;
  /** Position in the user's selection order. */
  picked: number;
}

/** Selected layers that can be measured and changed, in the order they were selected. */
function gather(comp: CompItem, o: BoundsOptions, min: number, need: string): Item[] {
  const sel = comp.selectedLayers;
  const items: Item[] = [];
  let locked = 0;
  let noBox = 0;
  for (let i = 0; i < sel.length; i++) {
    const l = sel[i];
    if (!hasBounds(l)) {
      noBox++;
      continue;
    }
    if (l.locked) {
      locked++;
      continue;
    }
    const b = layerBounds(l, comp.time, o);
    if (!b) {
      noBox++;
      continue;
    }
    items.push({ layer: l, box: b, picked: i });
  }
  if (locked) warn(plural(locked, 'locked layer') + ' skipped. Unlock ' + (locked === 1 ? 'it' : 'them') + ' to include ' + (locked === 1 ? 'it' : 'them') + '.');
  if (noBox) warn(plural(noBox, 'camera or light', 'cameras or lights') + ' skipped: they have no bounds.');
  if (items.length < min) fail('NO_SELECTION', need);
  return items;
}

function boxes(items: Item[]): Box[] {
  const out: Box[] = [];
  for (let i = 0; i < items.length; i++) out.push(items[i].box);
  return out;
}

/** The nearest ancestor of a layer that is also in the list, or -1. */
function selectedAncestor(items: Item[], i: number): number {
  let p = items[i].layer.parent;
  while (p) {
    for (let j = 0; j < items.length; j++) if (items[j].layer.index === p.index) return j;
    p = p.parent;
  }
  return -1;
}

function isZero(d: Vec3): boolean {
  return Math.abs(d[0]) < 1e-6 && Math.abs(d[1]) < 1e-6 && Math.abs(d[2] || 0) < 1e-6;
}

/**
 * Move every item by its composition-space offset. A layer whose parent (or grandparent) also
 * moves is carried along by it, so it only gets the difference.
 */
function moveAll(items: Item[], deltas: Vec3[], keys: KeyMode, t: number): { moved: number; explicit: Vec3[] } {
  let moved = 0;
  const explicit: Vec3[] = [];
  for (let i = 0; i < items.length; i++) {
    const a = selectedAncestor(items, i);
    const d = deltas[i];
    const own: Vec3 = a >= 0 ? [d[0] - deltas[a][0], d[1] - deltas[a][1], (d[2] || 0) - (deltas[a][2] || 0)] : [d[0], d[1], d[2] || 0];
    if (!is3D(items[i].layer)) own[2] = 0;
    const local = toParentOffset(items[i].layer, t, own);
    explicit.push(local);
    if (isZero(deltas[i])) continue;
    moved++;
    if (!isZero(local)) movePosition(items[i].layer, keys, t, () => local);
  }
  return { moved: moved, explicit: explicit };
}

function layerWord(n: number): string {
  return plural(n, 'layer');
}

// ---- align ---------------------------------------------------------------------------------------

const EDGE_WORD: { [k: string]: string[] } = {
  x: ['left', 'horizontal center', 'right'],
  y: ['top', 'vertical center', 'bottom'],
  z: ['front', 'depth center', 'back'],
};

function edgeName(axis: string, e: string): string {
  if (e === 'zero') return 'z = 0';
  return EDGE_WORD[axis][e === 'min' ? 0 : e === 'center' ? 1 : 2];
}

function align(a: AlignArgs): LayoutResult {
  const comp = requireComp();
  if (!a.x && !a.y && !a.z) fail('INVALID_ARGS', 'Choose an edge or center to align to.');
  const single = a.to === 'comp';
  const items = gather(comp, a, single ? 1 : 2, single ? 'Select the layers to align.' : 'Select two or more layers to align them to each other.');
  const bx = boxes(items);
  let target: Box;
  let fixed = -1;
  if (a.to === 'comp') {
    target = { min: [0, 0, 0], max: [comp.width, comp.height, 0] };
  } else if (a.to === 'selection') {
    target = unionOf(bx);
  } else {
    fixed = 0;
    for (let i = 1; i < items.length; i++) {
      if (a.to === 'first' ? items[i].picked < items[fixed].picked : items[i].picked > items[fixed].picked) fixed = i;
    }
    target = items[fixed].box;
  }
  let z = a.z;
  if (z && z !== 'zero') {
    let any3D = false;
    for (let i = 0; i < items.length; i++) if (is3D(items[i].layer)) any3D = true;
    if (!any3D) z = null;
  }
  const deltas = planAlign(bx, target, { x: a.x, y: a.y, z: z, group: a.group && a.to === 'comp' }, fixed);
  for (let i = 0; i < items.length; i++) if (!is3D(items[i].layer)) deltas[i][2] = 0;
  let moved = 0;
  undoable('Align', () => {
    moved = moveAll(items, deltas, a.keys, comp.time).moved;
  });
  const what: string[] = [];
  if (a.x) what.push(edgeName('x', a.x));
  if (a.y) what.push(edgeName('y', a.y));
  if (z) what.push(edgeName('z', z));
  const to = a.to === 'comp' ? 'the composition' : a.to === 'selection' ? 'the selection' : 'the ' + a.to + ' selected layer';
  return {
    summary: moved ? 'Aligned ' + layerWord(moved) + ' to the ' + what.join(' and ') + ' of ' + to + '.' : 'Already aligned: nothing moved.',
    count: moved,
    skipped: comp.selectedLayers.length - items.length,
  };
}

// ---- distribute ----------------------------------------------------------------------------------

function distribute(a: DistributeArgs): LayoutResult {
  const comp = requireComp();
  const min = a.mode === 'auto' ? 3 : 2;
  const items = gather(comp, a, min, a.mode === 'auto' ? 'Select three or more layers to distribute (two stay in place).' : 'Select two or more layers to space them.');
  const axis = a.axis === 'x' ? 0 : 1;
  const offs = planDistribute(boxes(items), { axis: axis, mode: a.mode, measure: a.measure, spacing: a.spacing });
  const deltas: Vec3[] = [];
  for (let i = 0; i < offs.length; i++) deltas.push(axis === 0 ? [offs[i], 0, 0] : [0, offs[i], 0]);
  let moved = 0;
  undoable('Distribute', () => {
    moved = moveAll(items, deltas, a.keys, comp.time).moved;
  });
  const dir = a.axis === 'x' ? 'horizontally' : 'vertically';
  const how = a.mode === 'manual' ? (a.measure === 'centers' ? ', ' + a.spacing + ' px between centers' : ', ' + a.spacing + ' px apart') : a.measure === 'centers' ? ' by their centers' : ' with equal gaps';
  return {
    summary: 'Distributed ' + layerWord(items.length) + ' ' + dir + how + '.',
    count: moved,
    skipped: comp.selectedLayers.length - items.length,
  };
}

// ---- arrange -------------------------------------------------------------------------------------

/** The last arrangement, so a live re-run can start from where the layers were before it. */
let lastArrange: { comp: number; ids: number[]; offsets: Vec3[]; after: Vec3[]; keys: KeyMode; time: number } | null = null;

function positionNow(layer: Layer, t: number): Vec3 {
  const parts = positionParts(layer);
  const out: Vec3 = [0, 0, 0];
  for (let i = 0; i < parts.length; i++) {
    const v = parts[i].prop.valueAtTime(t, true) as number | number[];
    for (let j = 0; j < parts[i].dims.length; j++) out[parts[i].dims[j]] = typeof v === 'number' ? v : v[j] || 0;
  }
  return out;
}

function sameIds(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Undo the previous live arrangement of exactly these layers, if nothing moved them since. */
function restoreLast(comp: CompItem, items: Item[]): boolean {
  const last = lastArrange;
  if (!last || last.comp !== comp.id) return false;
  const ids: number[] = [];
  for (let i = 0; i < items.length; i++) ids.push(items[i].layer.id);
  if (!sameIds(ids, last.ids)) return false;
  for (let i = 0; i < items.length; i++) {
    const now = positionNow(items[i].layer, last.time);
    for (let k = 0; k < 3; k++) if (Math.abs(now[k] - last.after[i][k]) > 1e-3) return false;
  }
  for (let i = 0; i < items.length; i++) {
    const back = last.offsets[i];
    if (!isZero(back)) movePosition(items[i].layer, last.keys, last.time, () => [-back[0], -back[1], -back[2]]);
  }
  return true;
}

function arrange(a: ArrangeArgs): LayoutResult {
  const comp = requireComp();
  let items = gather(comp, a, 2, 'Select two or more layers to arrange.');
  let moved = 0;
  let lines = 0;
  undoable('Arrange', () => {
    if (a.live && restoreLast(comp, items)) items = gather(comp, a, 2, 'Select two or more layers to arrange.');
    const bx = boxes(items);
    const order: number[] = [];
    for (let i = 0; i < items.length; i++) order.push(i);
    if (a.order === 'top') {
      for (let i = 1; i < order.length; i++) {
        const v = order[i];
        let j = i - 1;
        while (j >= 0 && items[order[j]].layer.index > items[v].layer.index) {
          order[j + 1] = order[j];
          j--;
        }
        order[j + 1] = v;
      }
    }
    const rows = a.direction === 'rows';
    const limit = a.layout === 'size' ? Math.max(1, a.size) : rows ? comp.width : comp.height;
    const union = unionOf(bx);
    const plan = {
      direction: a.direction,
      layout: a.layout === 'count' ? ('count' as const) : ('fit' as const),
      count: a.count,
      limit: limit,
      gap: a.gap,
      lineGap: a.lineGap,
      cells: a.cells,
      origin: [union.min[0], union.min[1], 0],
    };
    if (a.place === 'center') {
      const dry = planArrange(bx, order, plan);
      plan.origin = [(comp.width - dry.size[0]) / 2, (comp.height - dry.size[1]) / 2, 0];
    }
    const res = planArrange(bx, order, plan);
    lines = res.lines;
    const done = moveAll(items, res.deltas, a.keys, comp.time);
    moved = done.moved;
    const after: Vec3[] = [];
    const ids: number[] = [];
    for (let i = 0; i < items.length; i++) {
      after.push(positionNow(items[i].layer, comp.time));
      ids.push(items[i].layer.id);
    }
    lastArrange = { comp: comp.id, ids: ids, offsets: done.explicit, after: after, keys: a.keys, time: comp.time };
  });
  const per = a.direction === 'rows' ? plural(lines, 'row') : plural(lines, 'column');
  return {
    summary: 'Arranged ' + layerWord(items.length) + ' in ' + per + '.',
    count: moved,
    skipped: comp.selectedLayers.length - items.length,
  };
}

// ---- anchor point --------------------------------------------------------------------------------

/** Linear part (rotation and scale) of the layer's own transform at a time. */
function ownLinear(layer: Layer, t: number): Mat {
  return layerMatrix(readXform(layer, t));
}

function anchorAt(layer: Layer, t: number): Vec3 {
  return readXform(layer, t).anchor;
}

/** Give a layer a new anchor (layer space) without moving it on screen. */
export function setAnchor(layer: Layer, target: Vec3, t: number): boolean {
  const a = anchorAt(layer, t);
  const d: Vec3 = [tidy(target[0]) - a[0], tidy(target[1]) - a[1], is3D(layer) ? tidy(target[2] || 0) - a[2] : 0];
  if (isZero(d)) return false;
  moveAnchor(layer, d);
  // Position compensates by the anchor offset through the layer's own rotation and scale, measured
  // at each Position keyframe (exact there, and everywhere when rotation and scale are constant).
  movePosition(layer, 'all', t, (time) => applyLinear(ownLinear(layer, time), d));
  if (turnsOrScales(layer)) warn(layer.name + ' rotates or scales over time, so between keyframes it may shift slightly.');
  return true;
}

function anchor(a: AnchorArgs): LayoutResult {
  const comp = requireComp();
  const shared = a.to !== 'each';
  const items = gather(comp, a, shared && a.to !== 'selection' && a.to !== 'average' ? 2 : 1,
    a.to === 'first' || a.to === 'last' ? 'Select two or more layers: the others take the ' + a.to + ' one\'s anchor point.' : 'Select the layers whose anchor point should move.');
  const t = comp.time;
  const fx = a.point && a.point.length > 1 ? a.point[0] : 0.5;
  const fy = a.point && a.point.length > 1 ? a.point[1] : 0.5;
  // One composition-space point for every layer (shared modes).
  let target: Vec3 | null = null;
  let ref = -1;
  if (a.to === 'selection') target = pointIn(unionOf(boxes(items)), fx, fy);
  else if (a.to === 'average') {
    const s: Vec3 = [0, 0, 0];
    for (let i = 0; i < items.length; i++) {
      const c = center(items[i].box);
      s[0] += c[0];
      s[1] += c[1];
      s[2] += c[2];
    }
    target = [s[0] / items.length, s[1] / items.length, s[2] / items.length];
  } else if (a.to === 'first' || a.to === 'last') {
    ref = 0;
    for (let i = 1; i < items.length; i++) {
      if (a.to === 'first' ? items[i].picked < items[ref].picked : items[i].picked > items[ref].picked) ref = i;
    }
    const rl = items[ref].layer;
    target = apply(compMatrix(rl, t), anchorAt(rl, t));
  }
  let changed = 0;
  undoable(a.to === 'each' ? 'Anchor' : 'Anchor to ' + a.to, () => {
    for (let i = 0; i < items.length; i++) {
      if (i === ref) continue;
      const l = items[i].layer;
      let local: Vec3 | null = null;
      if (target) {
        const inv = invert(compMatrix(l, t));
        if (inv) local = apply(inv, target);
      } else if (a.rotationLock) {
        const r = layerRect(l, t, a);
        if (r) local = pointIn(r, fx, fy);
      } else {
        const inv = invert(compMatrix(l, t));
        if (inv) local = apply(inv, pointIn(items[i].box, fx, fy));
      }
      if (!local) {
        warn(l.name + ' has a scale of 0, so its anchor point cannot be placed.');
        continue;
      }
      if (setAnchor(l, local, t)) changed++;
    }
  });
  const where = a.to === 'each' ? pointName(fx, fy) + ' of each layer' : a.to === 'selection' ? pointName(fx, fy) + ' of the selection' : a.to === 'average' ? 'their average center' : 'the ' + a.to + ' selected layer\'s anchor point';
  return {
    summary: changed ? 'Moved the anchor point of ' + layerWord(changed) + ' to ' + where + '.' : 'The anchor points were already there.',
    count: changed,
    skipped: comp.selectedLayers.length - items.length,
  };
}

function pointName(fx: number, fy: number): string {
  const h = fx < 0.25 ? 'left' : fx > 0.75 ? 'right' : '';
  const v = fy < 0.25 ? 'top' : fy > 0.75 ? 'bottom' : '';
  if (!h && !v) return 'the center';
  return 'the ' + (v && h ? v + '-' + h + ' corner' : (v || h) + ' edge');
}

// ---- flip ----------------------------------------------------------------------------------------

/** Negate some components of every keyframe (or the static value), keeping the motion's shape. */
function negate(p: Prop | null, dims: number[]): void {
  if (!p || !dims.length) return;
  const flip = (v: any) => {
    if (typeof v === 'number') return -v;
    const out: number[] = [];
    for (let i = 0; i < v.length; i++) out.push(v[i]);
    for (let i = 0; i < dims.length; i++) if (dims[i] < out.length) out[dims[i]] = -out[dims[i]];
    return out;
  };
  if (p.numKeys === 0) {
    p.setValue(flip(p.valueAtTime(0, true)));
    return;
  }
  const B = KeyframeInterpolationType.BEZIER;
  for (let k = 1; k <= p.numKeys; k++) {
    p.setValueAtKey(k, flip(p.keyValue(k)));
    // Mirrored values need mirrored speeds, or eased curves would bend the wrong way.
    if (p.keyTemporalAutoBezier(k)) continue;
    const inT = p.keyInInterpolationType(k);
    const outT = p.keyOutInterpolationType(k);
    if (inT !== B && outT !== B) continue;
    const ie = p.keyInTemporalEase(k);
    const oe = p.keyOutTemporalEase(k);
    const ni: KeyframeEase[] = [];
    const no: KeyframeEase[] = [];
    // One ease per dimension carries signed speeds; a single ease on a vector is a magnitude.
    const oneD = typeof p.keyValue(k) === 'number';
    for (let d = 0; d < ie.length; d++) {
      const neg = oneD || (ie.length > 1 && contains(dims, d));
      ni.push(new KeyframeEase(neg && inT === B ? -ie[d].speed : ie[d].speed, ie[d].influence));
      no.push(new KeyframeEase(neg && outT === B ? -oe[d].speed : oe[d].speed, oe[d].influence));
    }
    const cont = p.keyTemporalContinuous(k);
    (p as unknown as { setTemporalEaseAtKey(k: number, i: KeyframeEase[], o: KeyframeEase[]): void }).setTemporalEaseAtKey(k, ni, no);
    p.setInterpolationTypeAtKey(k, inT, outT);
    p.setTemporalContinuousAtKey(k, cont);
  }
}

function contains(list: number[], v: number): boolean {
  for (let i = 0; i < list.length; i++) if (list[i] === v) return true;
  return false;
}

/** Mirror Position (all keyframes, spatial tangents too) about a point in parent space. */
function mirrorPosition(layer: Layer, c: Vec3, dims: number[]): void {
  const parts = positionParts(layer);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const mine: number[] = [];
    for (let j = 0; j < part.dims.length; j++) if (contains(dims, part.dims[j])) mine.push(j);
    if (!mine.length) continue;
    rewrite(part.prop, 'all', 0, (v) => {
      if (typeof v === 'number') return tidy(2 * c[part.dims[0]] - v);
      const out: number[] = [];
      for (let j = 0; j < v.length; j++) out.push(v[j]);
      for (let j = 0; j < mine.length; j++) out[mine[j]] = tidy(2 * c[part.dims[mine[j]]] - out[mine[j]]);
      return out;
    });
    const p = part.prop;
    if (p.numKeys && p.isSpatial && part.dims.length > 1) {
      for (let k = 1; k <= p.numKeys; k++) {
        const ti = p.keyInSpatialTangent(k) as number[];
        const to = p.keyOutSpatialTangent(k) as number[];
        const ni: number[] = [];
        const no: number[] = [];
        for (let j = 0; j < ti.length; j++) {
          ni.push(contains(mine, j) ? -ti[j] : ti[j]);
          no.push(contains(mine, j) ? -to[j] : to[j]);
        }
        p.setSpatialTangentsAtKey(k, ni as [number, number, number], no as [number, number, number]);
      }
    }
  }
}

function flipLayer(layer: Layer, cComp: Vec3, axis: 'h' | 'v' | 'both', t: number): void {
  const c = toParentPoint(layer, t, cComp);
  const dims = axis === 'h' ? [0] : axis === 'v' ? [1] : [0, 1];
  mirrorPosition(layer, c, dims);
  negate(scaleProp(layer), dims);
  const r = rotationProps(layer);
  // Reflections conjugate rotations: about x keeps x rotation, negates y and z, and so on.
  if (axis === 'h') {
    negate(r.y, [0]);
    negate(r.z, [0]);
    negate(r.orientation, [1, 2]);
  } else if (axis === 'v') {
    negate(r.x, [0]);
    negate(r.z, [0]);
    negate(r.orientation, [0, 2]);
  } else {
    negate(r.x, [0]);
    negate(r.y, [0]);
    negate(r.orientation, [0, 1]);
  }
}

function flip(a: FlipArgs): LayoutResult {
  const comp = requireComp();
  const items = gather(comp, a, 1, 'Select the layers to flip.');
  const group = a.group && items.length > 1;
  const gc = center(unionOf(boxes(items)));
  let n = 0;
  let carried = 0;
  undoable(a.axis === 'h' ? 'Flip Horizontal' : a.axis === 'v' ? 'Flip Vertical' : 'Flip', () => {
    for (let i = 0; i < items.length; i++) {
      // A child of a flipped layer is mirrored along with it.
      if (selectedAncestor(items, i) >= 0) {
        carried++;
        continue;
      }
      flipLayer(items[i].layer, group ? gc : center(items[i].box), a.axis, comp.time);
      n++;
    }
  });
  if (carried) warn(plural(carried, 'layer') + ' flipped with ' + (carried === 1 ? 'its' : 'their') + ' parent.');
  const how = a.axis === 'h' ? 'horizontally' : a.axis === 'v' ? 'vertically' : 'both ways';
  return {
    summary: 'Flipped ' + layerWord(n + carried) + ' ' + how + (group ? ' as a group' : '') + '.',
    count: n + carried,
    skipped: comp.selectedLayers.length - items.length,
  };
}

// ---- diagnostics ---------------------------------------------------------------------------------

function toWorld(a: { points: number[][] }): { points: number[][] } {
  const comp = requireComp();
  const out: number[][] = [];
  for (let i = 0; i < a.points.length; i++) {
    const q = a.points[i];
    const l = comp.layer(q[0]);
    out.push(apply(compMatrix(l, comp.time), [q[1], q[2], q[3] || 0]));
  }
  return { points: out };
}

export function registerLayout(): void {
  handle('layout.align', align);
  handle('layout.distribute', distribute);
  handle('layout.arrange', arrange);
  handle('layout.anchor', anchor);
  handle('layout.flip', flip);
  handle('layout.toWorld', toWorld);
}
