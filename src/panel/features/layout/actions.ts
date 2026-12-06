/** Layout commands shared by the pages, the tool tiles and Sahaj Mini. */
import type { AlignTo, AnchorArgs, BoundsOptions } from '../../../shared/api/layout.ts';
import type { DepthEdge, Edge } from '../../../core/layout.ts';
import { run } from '../../app/actions.ts';
import { call } from '../../host/client.ts';
import {
  alignConfig, anchorConfig, arrangeConfig, distributeConfig, flipConfig, gridsConfig, hexToRgb, layoutOptions, type GridsConfig,
} from './config.ts';

function bounds(): BoundsOptions {
  const o = layoutOptions.value;
  return { extents: o.extents, masks: o.masks, ignoreTextAnimators: o.ignoreTextAnimators };
}

export function runAlign(x: Edge | null, y: Edge | null, z: DepthEdge | null = null, to?: AlignTo) {
  const c = alignConfig.value;
  return run(
    'layout.align',
    { ...bounds(), to: to || c.to, x, y, z, group: c.group, keys: layoutOptions.value.keys },
    { label: 'layout.align' },
  );
}

/** Alt on an align tile: the other target (composition <-> selection). */
export function otherTarget(): AlignTo {
  return alignConfig.value.to === 'comp' ? 'selection' : 'comp';
}

export function runDistribute(axis: 'x' | 'y') {
  const c = distributeConfig.value;
  return run(
    'layout.distribute',
    { ...bounds(), axis, mode: c.mode, measure: c.measure, spacing: c.spacing, keys: layoutOptions.value.keys },
    { label: 'layout.distribute' },
  );
}

export function runArrange(live = false) {
  const { auto: _a, ...c } = arrangeConfig.value;
  return run('layout.arrange', { ...bounds(), ...c, keys: layoutOptions.value.keys, live }, { label: 'layout.arrange', quiet: live });
}

export function runAnchor(patch: Partial<AnchorArgs> = {}) {
  const c = anchorConfig.value;
  return run(
    'layout.anchor',
    { ...bounds(), masks: c.masks, to: c.to, point: c.point, rotationLock: c.rotationLock, ...patch },
    { label: 'layout.anchor' },
  );
}

export function runFlip(axis: 'h' | 'v' | 'both', group = flipConfig.value.group) {
  return run('layout.flip', { ...bounds(), axis, group }, { label: 'layout.flip' });
}

export function gridArgs(c: GridsConfig, updateOnly: boolean) {
  return { grids: c.grids, color: hexToRgb(c.color), opacity: c.opacity, width: c.width, updateOnly };
}

export function showGrids() {
  return run('grids.apply', gridArgs(gridsConfig.value, false), { label: 'layout.grids' });
}

/** Live edit: redraw grids already in the comp, quietly; never adds one. */
export async function updateGrids(): Promise<void> {
  try {
    await call('grids.apply', gridArgs(gridsConfig.value, true));
  } catch {
    // Live updates stay quiet; Show grids reports problems.
  }
}

export function removeGrids() {
  return run('grids.remove', {}, { label: 'layout.grids' });
}

/** Ask After Effects for its color picker (null when cancelled). */
export async function pickColor(hex: string): Promise<string | null> {
  try {
    const r = await call('core.pickColor', { color: hex }, 600000);
    return r.data.color;
  } catch {
    return null;
  }
}
