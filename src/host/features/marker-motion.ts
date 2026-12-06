/**
 * Marker Motion (host): repeats the selected keyframes at layer or composition markers, either as
 * real keyframes or as a live expression. Planning and expressions live in src/core.
 */
import type { MarkerMotionArgs, MarkerMotionResult } from '../../shared/api/marker-motion.ts';
import type { OpResult } from '../../shared/protocol.ts';
import {
  buildLiveExpression,
  difference,
  grownValue,
  isLiveExpression,
  planCopies,
  uniqueSorted,
} from '../../core/marker-motion.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural } from '../runtime/util.ts';
import { requireComp, undoable } from '../ae/comp.ts';
import { isNumericValue, keysInRange, readKeys, removeKeys, writeKey } from '../ae/keys.ts';
import type { KeyData, Prop } from '../ae/keys.ts';
import {
  describeProp,
  layerMarkers,
  markerTimes,
  selectedKeyframes,
  selectedLayers,
  selectedLeafProperties,
} from '../ae/selection.ts';
import type { KeySelection } from '../ae/selection.ts';
import { propsWithExpression } from '../ae/walk.ts';

interface Group {
  items: KeySelection[];
  markers: number[];
  anchor: number;
  end: number;
}

function groupSelection(comp: CompItem, sel: KeySelection[], source: 'layer' | 'comp', eps: number): Group[] {
  const groups: Group[] = [];
  if (source === 'comp') {
    const markers = uniqueSorted(markerTimes(comp.markerProperty), eps);
    if (!markers.length) {
      fail('NOT_FOUND', 'This composition has no markers. Add composition markers, or switch to layer markers.');
    }
    groups.push({ items: sel, markers: markers, anchor: 0, end: 0 });
  } else {
    const byLayer: { [index: string]: Group } = {};
    const skipped: string[] = [];
    for (let i = 0; i < sel.length; i++) {
      const layer = sel[i].layer;
      const id = String(layer.index);
      if (!byLayer.hasOwnProperty(id)) {
        const markers = uniqueSorted(markerTimes(layerMarkers(layer)), eps);
        if (!markers.length) {
          skipped.push(layer.name);
          byLayer[id] = { items: [], markers: [], anchor: 0, end: 0 };
          continue;
        }
        byLayer[id] = { items: [], markers: markers, anchor: 0, end: 0 };
        groups.push(byLayer[id]);
      }
      if (byLayer[id].markers.length) byLayer[id].items.push(sel[i]);
    }
    if (skipped.length) warn('No layer markers on ' + skipped.join(', ') + ': skipped.');
    if (!groups.length) fail('NOT_FOUND', 'The selected layers have no markers. Add layer markers, or switch to composition markers.');
  }
  for (let g = 0; g < groups.length; g++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < groups[g].items.length; i++) {
      const it = groups[g].items[i];
      const t0 = it.prop.keyTime(it.keys[0]);
      const t1 = it.prop.keyTime(it.keys[it.keys.length - 1]);
      if (t0 < lo) lo = t0;
      if (t1 > hi) hi = t1;
    }
    groups[g].anchor = lo;
    groups[g].end = hi;
  }
  return groups;
}

/** Keys output for one property. Returns the number of keys written. */
function applyKeys(a: MarkerMotionArgs, g: Group, it: KeySelection, eps: number, offset: number): number {
  const p = it.prop;
  const base: KeyData[] = readKeys(p, it.keys);
  const baseTimes: number[] = [];
  for (let i = 0; i < base.length; i++) baseTimes.push(base[i].time);

  let grow = a.operation === 'grow';
  if (grow && !isNumericValue(p)) {
    warn('Grow needs number values: ' + describeProp(p) + ' was copied unchanged.');
    grow = false;
  }
  if (grow && base.length < 2) {
    warn('Grow needs two or more keyframes: ' + describeProp(p) + ' was copied unchanged.');
    grow = false;
  }
  const change = grow ? difference(base[0].value, base[base.length - 1].value) : 0;
  const plans = planCopies(g.anchor, baseTimes, g.markers, { offset: offset, truncate: a.truncate, eps: eps });

  // Clear first, write second: a later repetition's clearing must never remove an earlier copy.
  if (a.clearRange) {
    for (let j = 0; j < plans.length; j++) {
      const pl = plans[j];
      if (pl.skipped || pl.times.length < 2) continue;
      const doomed = keysInRange(p, pl.times[0], pl.times[pl.times.length - 1], eps);
      const keep: number[] = [];
      for (let k = 0; k < doomed.length; k++) {
        const t = p.keyTime(doomed[k]);
        let isSource = false;
        for (let s = 0; s < baseTimes.length; s++) if (Math.abs(baseTimes[s] - t) <= eps) isSource = true;
        if (!isSource) keep.push(doomed[k]);
      }
      removeKeys(p, keep);
    }
  }

  let written = 0;
  let collided = false;
  for (let j = 0; j < plans.length; j++) {
    const pl = plans[j];
    if (pl.skipped) continue;
    for (let k = 0; k < pl.times.length; k++) {
      const t = pl.times[k];
      let onSource = false;
      for (let s = 0; s < baseTimes.length; s++) if (Math.abs(baseTimes[s] - t) <= eps) onSource = true;
      if (onSource) {
        collided = true;
        continue;
      }
      const src = base[pl.keyIndices[k]];
      writeKey(p, src, t, grow ? grownValue(src.value, change, pl.repetition) : undefined);
      written++;
    }
  }
  if (collided) warn('Some repetitions overlapped the original keyframes of ' + describeProp(p) + '; those keys were left as they were.');
  return written;
}

function applyLive(a: MarkerMotionArgs, g: Group, it: KeySelection, offset: number): boolean {
  const p = it.prop;
  if (!p.canSetExpression) {
    warn(describeProp(p) + ' cannot take an expression: skipped.');
    return false;
  }
  const mode = a.operation === 'copier' ? 'copier' : a.growMethod === 'integrate' ? 'integrate' : 'step';
  if (mode !== 'copier' && !isNumericValue(p)) {
    warn('Grow needs number values: ' + describeProp(p) + ' was skipped.');
    return false;
  }
  if (p.expression && !isLiveExpression(p.expression)) {
    warn('Replaced the existing expression on ' + describeProp(p) + '.');
  }
  p.expression = buildLiveExpression({
    source: a.source,
    mode: mode,
    anchor: g.anchor,
    duration: Math.max(0, g.end - g.anchor),
    first: p.keyTime(it.keys[0]),
    last: p.keyTime(it.keys[it.keys.length - 1]),
    offset: offset,
    bounce: a.bounce,
  });
  p.expressionEnabled = true;
  return true;
}

function apply(a: MarkerMotionArgs): MarkerMotionResult {
  const comp = requireComp();
  const sel = selectedKeyframes(comp);
  if (!sel.length) {
    fail('NO_SELECTION', a.operation === 'grow' ? 'Select two or more keyframes to grow.' : 'Select the keyframes to repeat.');
  }
  const fd = comp.frameDuration;
  const eps = fd / 4;
  const offset = (a.offsetFrames || 0) * fd;
  const groups = groupSelection(comp, sel, a.source, eps);

  return undoable('Marker Motion', () => {
    let keys = 0;
    let props = 0;
    let markers = 0;
    for (let g = 0; g < groups.length; g++) {
      markers += groups[g].markers.length;
      for (let i = 0; i < groups[g].items.length; i++) {
        const it = groups[g].items[i];
        if (a.output === 'live') {
          if (applyLive(a, groups[g], it, offset)) props++;
        } else {
          keys += applyKeys(a, groups[g], it, eps, offset);
          props++;
        }
      }
    }
    if (a.source === 'comp') markers = groups.length ? groups[0].markers.length : 0;
    const what = a.operation === 'grow' ? 'Grew' : 'Copied';
    const where = plural(markers, a.source === 'comp' ? 'composition marker' : 'layer marker');
    const summary =
      a.output === 'live'
        ? 'Linked ' + plural(props, 'property', 'properties') + ' to ' + where + '.'
        : what + ' ' + plural(props, 'property', 'properties') + ' to ' + where + ' (' + plural(keys, 'keyframe') + ').';
    return { summary: summary, count: a.output === 'live' ? props : keys, properties: props, markers: markers };
  });
}

function removeLive(): OpResult {
  const comp = requireComp();
  let props: Prop[] = [];
  const leaves = selectedLeafProperties(comp);
  for (let i = 0; i < leaves.length; i++) if (leaves[i].expression && isLiveExpression(leaves[i].expression)) props.push(leaves[i]);
  if (!props.length) props = propsWithExpression(selectedLayers(comp), isLiveExpression);
  if (!props.length) fail('NOT_FOUND', 'No Marker Motion expressions on the selected properties or layers.');
  return undoable('Remove Marker Motion', () => {
    for (let i = 0; i < props.length; i++) props[i].expression = '';
    return { summary: 'Removed Marker Motion from ' + plural(props.length, 'property', 'properties') + '.', count: props.length };
  });
}

export function registerMarkerMotion(): void {
  handle('markerMotion.apply', apply);
  handle('markerMotion.removeLive', removeLive);
}
