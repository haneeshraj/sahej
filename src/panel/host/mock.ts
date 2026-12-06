/**
 * Stand-in host for running the panel in a plain browser (design work, screenshots). It never
 * ships behaviour: every command just reports what it would have done.
 */
import type { CompContext, HostInfo } from '../../shared/api/core.ts';
import { applyPattern, findReplace } from '../../core/rename.ts';

const context: CompContext = {
  hasComp: true,
  name: 'Main Comp',
  frameRate: 30,
  duration: 10,
  time: 2.5,
  workAreaStart: 0,
  workAreaDuration: 10,
  width: 1920,
  height: 1080,
  selectedLayers: 3,
  selectedKeyProps: 1,
  selectedKeys: 2,
  layerMarkers: 6,
  compMarkers: 4,
  threeD: 0,
};

const info: HostInfo = { version: __SAHAJ_VERSION__, appVersion: 'preview', os: 'win', projectOpen: true };

const custom: { [method: string]: (args: any) => unknown } = {
  'core.info': () => info,
  'core.context': () => context,
  'color.extract': () => ({
    summary: 'Found 5 colors.',
    count: 5,
    colors: [
      [0.08, 0.08, 0.12],
      [0.96, 0.95, 0.92],
      [1, 0.3, 0.24],
      [0.24, 0.55, 1],
      [1, 0.79, 0.24],
    ],
  }),
  'color.projectPalettes': () => ({ palettes: [] }),
  // Rename previews three sample layers with the real pattern code.
  'project.rename': (a: { mode: string; pattern: string; find: string; replace: string; matchCase: boolean; regex: boolean; dryRun: boolean }) => {
    const items = ['Title', 'Logo', 'Background'].map((name, i) => ({ name, text: name === 'Title' ? 'Make it effortless' : '', source: name + ' Solid', comp: 'Main Comp', parent: '', order: 3 - i }));
    let names: string[];
    try {
      names = a.mode === 'pattern' ? applyPattern(items, a.pattern) : findReplace(items.map((x) => x.name), a.find, a.replace, a.matchCase, a.regex);
    } catch {
      names = items.map((x) => x.name);
    }
    return { summary: a.dryRun ? '' : 'Preview only: renaming runs inside After Effects.', count: 3, preview: items.map((x, i) => ({ from: x.name, to: names[i] })) };
  },
  'project.trash': (a: { dryRun: boolean }) => ({ summary: a.dryRun ? 'Will remove 2 effects and 1 expression.' : 'Preview only: Trash runs inside After Effects.', count: 3, effects: 2, expressions: 1 }),
  'comp.read': () => ({ name: 'Main Comp', width: 1920, height: 1080, pixelAspect: 1, frameRate: 30, duration: 10 }),
  'focus.load': () => ({
    data: JSON.stringify({
      version: 1,
      groups: [
        { id: 'g1', name: 'Title', label: 9, comp: 1, layers: [11, 12] },
        { id: 'g2', name: 'Background', label: 10, comp: 1, layers: [14] },
      ],
      sessions: [],
    }),
    comp: { id: 1, name: 'Main Comp', hideShy: false },
    layers: [
      { id: 10, index: 1, name: 'Camera', label: 4, selected: false, enabled: true, shy: false, locked: false, kind: 'camera' },
      { id: 11, index: 2, name: 'Title', label: 9, selected: true, enabled: true, shy: false, locked: false, kind: 'av' },
      { id: 12, index: 3, name: 'Subtitle', label: 9, selected: false, enabled: true, shy: false, locked: false, kind: 'av' },
      { id: 13, index: 4, name: 'Logo', label: 1, selected: false, enabled: true, shy: false, locked: false, kind: 'av' },
      { id: 14, index: 5, name: 'Background', label: 10, selected: false, enabled: true, shy: false, locked: true, kind: 'av' },
    ],
  }),
  // A Position segment of 400 px over 1 s, eased in and out.
  'easing.read': () => ({
    ok: true,
    message: '',
    property: 'Shape Layer 1 › Position',
    keys: 2,
    totalKeys: 2,
    segment: true,
    units: 'px/s',
    distance: 400,
    duration: 1,
    values: { curve: { x1: 0.333, y1: 0, x2: 0.667, y2: 1 }, influenceOut: 33.333, influenceIn: 33.333, speedOut: 0, speedIn: 0 },
  }),
};

/** Register preview data for a method (features with rich results use this). */
export function mockResult(method: string, fn: (args: any) => unknown): void {
  custom[method] = fn;
}

export async function mockCall(method: string, args: unknown): Promise<string> {
  await new Promise((r) => setTimeout(r, method === 'core.context' ? 10 : 220));
  const fn = custom[method];
  const data = fn ? fn(args) : { summary: 'Preview only: ' + method + ' runs inside After Effects.', count: 0 };
  return JSON.stringify({ ok: true, data });
}
