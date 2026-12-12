/**
 * Every category and tool Sahaj offers. Features contribute their tool lists here; the shell,
 * search, favourites and Sahaj Mini all read from this one registry. The user's own scripts are
 * tools too: they come from settings, so the lists below stay reactive to them.
 */
import type { Category, CategoryId, ToolDef } from './tools.ts';
import { markerMotionTools } from '../features/marker-motion/index.ts';
import { staggerTools } from '../features/stagger/index.ts';
import { vertexNullsTools } from '../features/vertex-nulls/index.ts';
import { motionTools, overshootTools } from '../features/motion/index.ts';
import { beatsTools } from '../features/beats/index.ts';
import { explodeTools, splitTools } from '../features/split/index.ts';
import { counterTools } from '../features/counter/index.ts';
import { textifyTools } from '../features/textify/index.ts';
import { rigTools } from '../features/rig/index.ts';
import { easingTools } from '../features/easing/index.ts';
import { layoutTools } from '../features/layout/index.ts';
import { colorTools } from '../features/color/index.ts';
import { projectTools } from '../features/project/index.ts';
import { scriptTools } from '../features/customize/scripts.ts';

export const CATEGORIES: Category[] = [
  { id: 'favorites', title: 'Favorites', icon: 'favorites', sections: [] },
  { id: 'animate', title: 'Animate', icon: 'animate', sections: ['Repeat', 'Motion', 'Timing', 'Keyframes', 'Text', 'Rig'] },
  { id: 'easing', title: 'Easing', icon: 'easing', sections: ['Apply', 'Overshoot', 'Curves', 'Clipboard', 'Keyframes'] },
  { id: 'layout', title: 'Layout', icon: 'layout', sections: ['Align', 'Distribute', 'Arrange', 'Anchor', 'Transform'] },
  { id: 'color', title: 'Color', icon: 'color', sections: ['Palettes', 'Apply', 'Adjust'] },
  { id: 'project', title: 'Project', icon: 'project', sections: ['Organize', 'Compositions', 'Timeline', 'Focus'] },
  { id: 'customize', title: 'Customize', icon: 'customize', sections: ['Scripts'] },
];

/** Built-in tools, in display order within each category. */
export const TOOLS: ToolDef[] = [
  ...markerMotionTools,
  ...motionTools,
  ...staggerTools,
  ...beatsTools,
  ...textifyTools,
  ...splitTools,
  ...counterTools,
  ...vertexNullsTools,
  ...rigTools,
  ...easingTools,
  ...overshootTools,
  ...layoutTools,
  ...colorTools,
  ...projectTools,
  ...explodeTools,
];

const byId: { [id: string]: ToolDef } = {};
for (const t of TOOLS) byId[t.id] = t;

/** Built-in tools plus the user's scripts. */
export function allTools(): ToolDef[] {
  const scripts = scriptTools();
  return scripts.length ? TOOLS.concat(scripts) : TOOLS;
}

export function tool(id: string): ToolDef | undefined {
  return byId[id] || (id.indexOf('script.') === 0 ? scriptTools().find((t) => t.id === id) : undefined);
}

export function category(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

export function toolsIn(id: CategoryId): ToolDef[] {
  return allTools().filter((t) => t.category === id);
}

export function searchTools(query: string): ToolDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const scored: { t: ToolDef; s: number }[] = [];
  for (const t of allTools()) {
    const title = t.title.toLowerCase();
    const hay = `${title} ${t.description} ${t.keywords || ''} ${t.category} ${t.section}`.toLowerCase();
    if (!words.every((w) => hay.indexOf(w) >= 0)) continue;
    const s = title.startsWith(q) ? 0 : title.indexOf(q) >= 0 ? 1 : words.every((w) => title.indexOf(w) >= 0) ? 2 : 3;
    scored.push({ t, s });
  }
  scored.sort((a, b) => a.s - b.s || a.t.title.localeCompare(b.t.title));
  return scored.slice(0, 12).map((x) => x.t);
}
