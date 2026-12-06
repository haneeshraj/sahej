import type { ToolDef, Modifiers } from '../../app/tools.ts';
import type { StaggerArgs } from '../../../shared/api/stagger.ts';
import { StaggerGraphPage, StaggerIntervalPage, applyStagger, newSeed } from './StaggerPage.tsx';
import { staggerConfig } from './config.ts';

/** One-click variants: Alt starts from the other end, Shift shuffles with a fresh seed. */
function withMods(c: StaggerArgs, m: Modifiers): StaggerArgs {
  const out = { ...c };
  if (m.alt) out.order = c.order === 'bottom' ? 'top' : 'bottom';
  if (m.shift) {
    out.randomize = true;
    out.seed = newSeed();
  }
  return out;
}

const HINTS = ['Alt: start from the other end of the timeline', 'Shift: random order'];

export const staggerTools: ToolDef[] = [
  {
    id: 'stagger',
    category: 'animate',
    section: 'Timing',
    title: 'Stagger',
    description: 'Offset the selected layers or keyframes by a fixed interval, using the Stagger settings.',
    icon: 'stagger',
    page: StaggerIntervalPage,
    hints: HINTS,
    run: (m) => applyStagger(withMods({ ...staggerConfig.value, method: 'interval' }, m)),
    keywords: 'offset sequence cascade delay layers keyframes interval overlap chain',
  },
  {
    id: 'stagger.graph',
    category: 'animate',
    section: 'Timing',
    title: 'Stagger Graph',
    description: 'Spread the selected layers or keyframes along a timing curve, using the Stagger settings.',
    icon: 'stagger-graph',
    page: StaggerGraphPage,
    hints: HINTS,
    run: (m) => applyStagger(withMods({ ...staggerConfig.value, method: 'graph' }, m)),
    keywords: 'curve ease spread distribute offset work area',
  },
];
