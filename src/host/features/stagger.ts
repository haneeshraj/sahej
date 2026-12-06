/**
 * Stagger layers (by moving them in time) or keyframes (by moving blocks of selected keys).
 * Planning lives in core/stagger.ts; this file gathers the items from After Effects, checks the
 * move is safe, and applies it as one undo step.
 */
import type { StaggerArgs, StaggerResult } from '../../shared/api/stagger.ts';
import { planGraph, planInterval, sequence, shuffle, groupsOf, type StaggerItem } from '../../core/stagger.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural, indexOf } from '../runtime/util.ts';
import { requireComp, undoable } from '../ae/comp.ts';
import { describeProp, selectedKeyframes } from '../ae/selection.ts';
import { readKeys, removeKeys, writeKey, type Prop } from '../ae/keys.ts';

function framesText(f: number): string {
  const r = Math.round(f * 100) / 100;
  return r + (r === 1 ? ' frame' : ' frames');
}

/** New start of every item, plus how many groups the sequence formed. */
function plan(items: StaggerItem[], a: StaggerArgs, comp: CompItem): { starts: number[]; groups: number } {
  const fd = comp.frameDuration;
  const ordered = sequence(items, a.order);
  const seq = a.randomize ? shuffle(ordered, a.seed) : ordered;
  const groupSize = Math.max(1, Math.floor(a.groupSize || 1));
  const g = groupsOf(seq.length, groupSize);
  const groups = g.length ? g[g.length - 1] + 1 : 0;
  if (a.method === 'graph') {
    const workArea = a.durationType === 'workArea';
    const base = workArea ? comp.workAreaStart : a.align === 'cti' ? comp.time : items[ordered[0]].start;
    const span = workArea ? comp.workAreaDuration : Math.max(0, a.durationFrames) * fd;
    return { starts: planGraph(items, seq, { base: base, span: span, curve: a.curve, groupSize: groupSize, frame: fd }), groups: groups };
  }
  const base = a.align === 'cti' ? comp.time : items[ordered[0]].start;
  return {
    starts: planInterval(items, seq, {
      base: base,
      mode: a.mode,
      direction: a.direction,
      interval: a.intervalFrames * fd,
      groupSize: groupSize,
      frame: fd,
    }),
    groups: groups,
  };
}

function summary(a: StaggerArgs, what: string, n: number, groups: number): string {
  const grouped = groups < n ? ' in ' + plural(groups, 'group') : '';
  const random = a.randomize ? ', in random order' : '';
  if (a.method === 'graph') {
    return 'Spread ' + what + grouped + (a.durationType === 'workArea' ? ' across the work area' : ' over ' + framesText(a.durationFrames)) + random + '.';
  }
  if (a.mode === 'out') {
    return 'Chained ' + what + grouped + (a.intervalFrames ? ', overlapping ' + framesText(a.intervalFrames) : ', end to start') + random + '.';
  }
  return 'Staggered ' + what + grouped + ', ' + framesText(a.intervalFrames) + ' apart' + random + '.';
}

// ---------------------------------------------------------------------------------------------
// Layers

function staggerLayers(comp: CompItem, a: StaggerArgs): StaggerResult {
  const picked = comp.selectedLayers;
  const layers: Layer[] = [];
  const items: StaggerItem[] = [];
  let locked = 0;
  for (let i = 0; i < picked.length; i++) {
    const l = picked[i];
    if (l.locked) {
      locked++;
      continue;
    }
    layers.push(l);
    items.push({ start: l.inPoint, end: l.outPoint, natural: l.index, picked: i });
  }
  if (layers.length < 2) {
    fail('NO_SELECTION', locked && picked.length >= 2 ? 'The selected layers are locked. Unlock them to stagger them.' : 'Select two or more layers to stagger.');
  }
  if (locked) warn('Skipped ' + plural(locked, 'locked layer') + '. Unlock to stagger them too.');
  const p = plan(items, a, comp);
  let moved = 0;
  undoable('Stagger', function () {
    for (let i = 0; i < layers.length; i++) {
      const d = p.starts[i] - layers[i].inPoint;
      if (d > 1e-6 || d < -1e-6) {
        layers[i].startTime = layers[i].startTime + d;
        moved++;
      }
    }
  });
  return { summary: summary(a, plural(layers.length, 'layer'), layers.length, p.groups), count: moved, items: layers.length };
}

// ---------------------------------------------------------------------------------------------
// Keyframes

interface Member {
  /** Index into the key selection list. */
  sel: number;
  /** Position within that property's selected keys. */
  pos: number;
}

function staggerKeys(comp: CompItem, a: StaggerArgs): StaggerResult {
  const sel = selectedKeyframes(comp);
  if (!sel.length) fail('NO_SELECTION', 'Select the keyframes to stagger.');

  const layerIds: number[] = [];
  for (let i = 0; i < sel.length; i++) if (indexOf(layerIds, sel[i].layer.index) < 0) layerIds.push(sel[i].layer.index);
  let unit = a.keyUnit;
  if (unit === 'auto') unit = layerIds.length > 1 ? 'layer' : sel.length > 1 ? 'property' : 'key';

  const items: StaggerItem[] = [];
  const members: Member[][] = [];
  const timeOf = (m: Member) => sel[m.sel].prop.keyTime(sel[m.sel].keys[m.pos]);
  const addItem = (list: Member[], natural: number, picked: number) => {
    let s = Infinity;
    let e = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const t = timeOf(list[i]);
      if (t < s) s = t;
      if (t > e) e = t;
    }
    items.push({ start: s, end: e, natural: natural, picked: picked });
    members.push(list);
  };

  if (unit === 'layer') {
    const pickedLayers = comp.selectedLayers;
    const sortedIds = layerIds.slice(0).sort((x, y) => x - y);
    for (let li = 0; li < sortedIds.length; li++) {
      const list: Member[] = [];
      for (let si = 0; si < sel.length; si++) {
        if (sel[si].layer.index !== sortedIds[li]) continue;
        for (let k = 0; k < sel[si].keys.length; k++) list.push({ sel: si, pos: k });
      }
      let pickedPos = 1000 + li;
      for (let q = 0; q < pickedLayers.length; q++) if (pickedLayers[q].index === sortedIds[li]) pickedPos = q;
      addItem(list, li, pickedPos);
    }
  } else if (unit === 'property') {
    for (let si = 0; si < sel.length; si++) {
      const list: Member[] = [];
      for (let k = 0; k < sel[si].keys.length; k++) list.push({ sel: si, pos: k });
      addItem(list, si, si);
    }
  } else {
    const all: { m: Member; t: number }[] = [];
    for (let si = 0; si < sel.length; si++) {
      for (let k = 0; k < sel[si].keys.length; k++) {
        const m = { sel: si, pos: k };
        all.push({ m: m, t: timeOf(m) });
      }
    }
    // By time, then property order (insertion sort keeps it stable).
    for (let i = 1; i < all.length; i++) {
      const v = all[i];
      let j = i - 1;
      while (j >= 0 && all[j].t > v.t) {
        all[j + 1] = all[j];
        j--;
      }
      all[j + 1] = v;
    }
    for (let i = 0; i < all.length; i++) addItem([all[i].m], i, i);
  }

  if (items.length < 2) {
    fail(
      'NO_SELECTION',
      unit === 'key'
        ? 'Select two or more keyframes to stagger.'
        : unit === 'property'
          ? 'Select keyframes on two or more properties, or stagger each key.'
          : 'Select keyframes on two or more layers, or stagger by property or key.',
    );
  }

  const p = plan(items, a, comp);

  // New time of every selected key, per property.
  const newTimes: number[][] = [];
  for (let si = 0; si < sel.length; si++) newTimes.push([]);
  for (let it = 0; it < items.length; it++) {
    const delta = p.starts[it] - items[it].start;
    for (let i = 0; i < members[it].length; i++) {
      const m = members[it][i];
      newTimes[m.sel][m.pos] = timeOf(m) + delta;
    }
  }

  // Refuse moves that would land on keys that are not moving, or on each other.
  const eps = comp.frameDuration / 100;
  for (let si = 0; si < sel.length; si++) {
    const prop = sel[si].prop;
    const moving = sel[si].keys;
    const times = newTimes[si].slice(0).sort((x, y) => x - y);
    for (let i = 1; i < times.length; i++) {
      if (times[i] - times[i - 1] < eps) {
        fail('INVALID_ARGS', 'Two keyframes of ' + describeProp(prop) + ' would land on the same frame. Use a longer interval or smaller groups.');
      }
    }
    for (let k = 1; k <= prop.numKeys; k++) {
      if (indexOf(moving, k) >= 0) continue;
      const t = prop.keyTime(k);
      for (let i = 0; i < times.length; i++) {
        if (times[i] - t < eps && t - times[i] < eps) {
          fail('INVALID_SELECTION', 'Staggering would put keyframes on top of other keyframes on ' + describeProp(prop) + '. Select those keyframes too, or change the interval.');
        }
      }
    }
  }

  let movedKeys = 0;
  undoable('Stagger', function () {
    for (let si = 0; si < sel.length; si++) {
      const prop: Prop = sel[si].prop;
      const data = readKeys(prop, sel[si].keys);
      const order: number[] = [];
      for (let i = 0; i < data.length; i++) order.push(i);
      order.sort((x, y) => newTimes[si][x] - newTimes[si][y]);
      removeKeys(prop, sel[si].keys);
      for (let o = 0; o < order.length; o++) {
        const i = order[o];
        writeKey(prop, data[i], newTimes[si][i]);
        if (newTimes[si][i] !== data[i].time) movedKeys++;
      }
    }
    // Keep the moved keys selected so the stagger can be adjusted and run again. This runs after
    // every edit: adding keys to one property clears the key selection of the others.
    for (let si = 0; si < sel.length; si++) {
      const prop: Prop = sel[si].prop;
      for (let i = 0; i < newTimes[si].length; i++) prop.setSelectedAtKey(prop.nearestKeyIndex(newTimes[si][i]), true);
    }
  });

  const what =
    unit === 'layer'
      ? 'keyframes on ' + plural(items.length, 'layer')
      : unit === 'property'
        ? 'keyframes on ' + plural(items.length, 'property', 'properties')
        : plural(items.length, 'keyframe');
  return { summary: summary(a, what, items.length, p.groups), count: movedKeys, items: items.length };
}

function apply(a: StaggerArgs): StaggerResult {
  const comp = requireComp();
  if (a.method === 'interval' && a.mode === 'in' && !(a.intervalFrames > 0) && a.groupSize <= 1 && a.type === 'layers') {
    warn('The interval is 0, so every layer now starts at the same time.');
  }
  return a.type === 'keys' ? staggerKeys(comp, a) : staggerLayers(comp, a);
}

export function registerStagger(): void {
  handle('stagger.apply', apply);
}
