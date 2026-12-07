/** Project & Compositions settings: per-tool options and presets. */
import type { SortFolders, StepArgs } from '../../../shared/api/project.ts';
import type { FocusMode } from '../../../core/focus.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';
import { presetStore } from '../../state/presets.ts';

const num = (v: number, lo: number, hi: number, int = false) => {
  const n = Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo;
  return int ? Math.round(n) : n;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.indexOf(v as T) >= 0 ? (v as T) : def);
const str = (v: unknown, def: string, max = 200) => (typeof v === 'string' ? v.slice(0, max) : def);

// ---- Sort --------------------------------------------------------------------------------------

export interface SortConfig {
  folders: SortFolders;
  removeEmpty: boolean;
  removeUnused: boolean;
  ignore: string;
  selectedFolder: boolean;
  labels: boolean;
}

export const SORT_DEFAULTS: SortConfig = {
  folders: { comps: 'Comps', video: 'Footage/Video', audio: 'Footage/Audio', images: 'Footage/Images', design: 'Footage/Design', solids: 'Solids', missing: 'Missing', old: 'Old' },
  removeEmpty: false,
  removeUnused: false,
  ignore: '',
  selectedFolder: false,
  labels: true,
};

export const SORT_KINDS: { key: keyof SortFolders; label: string; hint: string }[] = [
  { key: 'comps', label: 'Compositions', hint: 'Every composition.' },
  { key: 'video', label: 'Video', hint: 'Movie files.' },
  { key: 'audio', label: 'Audio', hint: 'Sound files.' },
  { key: 'images', label: 'Images', hint: 'Stills and image sequences.' },
  { key: 'design', label: 'AI & PSD', hint: 'Illustrator, Photoshop, PDF and EPS files.' },
  { key: 'solids', label: 'Solids', hint: 'Solids and null sources.' },
  { key: 'missing', label: 'Missing', hint: 'Footage whose file cannot be found, and placeholders.' },
  { key: 'old', label: 'Old', hint: 'Folders the sort leaves empty move here.' },
];

export function normalizeSort(s: unknown): SortConfig {
  const c = mergeDefaults(SORT_DEFAULTS, s);
  const f = mergeDefaults(SORT_DEFAULTS.folders, (s as Partial<SortConfig> | null)?.folders);
  for (const k of SORT_KINDS) f[k.key] = str(f[k.key], SORT_DEFAULTS.folders[k.key]);
  c.folders = f;
  c.ignore = str(c.ignore, '', 1000);
  c.removeEmpty = !!c.removeEmpty;
  c.removeUnused = !!c.removeUnused;
  c.selectedFolder = !!c.selectedFolder;
  c.labels = !!c.labels;
  return c;
}

export const sortConfig = featureState<SortConfig>('project.sort', normalizeSort);

const sortPreset = (folders: Partial<SortFolders>, more: Partial<SortConfig> = {}): SortConfig => normalizeSort({ ...SORT_DEFAULTS, ...more, folders: { ...SORT_DEFAULTS.folders, ...folders } });

export const sortPresets = presetStore<SortConfig>(
  'sort',
  [
    { id: 'b-standard', name: 'Standard', data: sortPreset({}) },
    { id: 'b-flat', name: 'Flat', data: sortPreset({ video: 'Video', audio: 'Audio', images: 'Images', design: 'Design' }) },
    { id: 'b-numbered', name: 'Numbered', data: sortPreset({ comps: '01 Comps', video: '02 Footage/Video', audio: '02 Footage/Audio', images: '02 Footage/Images', design: '02 Footage/Design', solids: '03 Solids', missing: '04 Missing', old: '99 Old' }) },
    { id: 'b-tidy', name: 'Tidy (remove unused)', data: sortPreset({}, { removeEmpty: true, removeUnused: true }) },
  ],
  normalizeSort,
);

// ---- Rename ------------------------------------------------------------------------------------

export interface RenameConfig {
  target: 'layers' | 'items';
  mode: 'pattern' | 'replace';
  pattern: string;
  find: string;
  replace: string;
  matchCase: boolean;
  regex: boolean;
  fixExpressions: boolean;
}

export const RENAME_DEFAULTS: RenameConfig = { target: 'layers', mode: 'pattern', pattern: '[name]-[index]', find: '', replace: '', matchCase: false, regex: false, fixExpressions: true };

export function normalizeRename(s: unknown): RenameConfig {
  const c = mergeDefaults(RENAME_DEFAULTS, s);
  c.target = oneOf(c.target, ['layers', 'items'] as const, 'layers');
  c.mode = oneOf(c.mode, ['pattern', 'replace'] as const, 'pattern');
  c.pattern = str(c.pattern, RENAME_DEFAULTS.pattern);
  c.find = str(c.find, '');
  c.replace = str(c.replace, '');
  c.matchCase = !!c.matchCase;
  c.regex = !!c.regex;
  c.fixExpressions = !!c.fixExpressions;
  return c;
}

export const renameConfig = featureState<RenameConfig>('project.rename', normalizeRename);

const pat = (pattern: string): RenameConfig => normalizeRename({ ...RENAME_DEFAULTS, pattern });

export const renamePresets = presetStore<RenameConfig>(
  'rename',
  [
    { id: 'b-number', name: 'Name + number', group: 'numbering', data: pat('[name] [index]') },
    { id: 'b-number-2', name: 'Name-01', group: 'numbering', data: pat('[name]-[index:2]') },
    { id: 'b-timeline', name: 'Numbered top to bottom', group: 'numbering', data: pat('[name] [index#]') },
    { id: 'b-text', name: 'Text content', group: 'from the layer', data: pat('[text]') },
    { id: 'b-source', name: 'Source name', group: 'from the layer', data: pat('[source]') },
    { id: 'b-parent', name: 'Parent + name', group: 'from the layer', data: pat('[parent] [name]') },
    { id: 'b-title', name: 'Title Case', group: 'case', data: pat('[title]') },
    { id: 'b-upper', name: 'UPPER CASE', group: 'case', data: pat('[upper]') },
  ],
  normalizeRename,
);

/** Tags offered as chips on the Rename page. */
export const RENAME_TAGS: { tag: string; tip: string }[] = [
  { tag: '[name]', tip: 'The current name' },
  { tag: '[index]', tip: 'Number in the order you picked them' },
  { tag: '[index:2]', tip: 'Number padded to 2 digits: 01, 02' },
  { tag: '[index#]', tip: 'Number in timeline order, top to bottom' },
  { tag: '[index<]', tip: 'Number counting down' },
  { tag: '[index=0]', tip: 'Number starting at 0' },
  { tag: '[text]', tip: 'A text layer’s words' },
  { tag: '[source]', tip: 'The source composition or footage' },
  { tag: '[comp]', tip: 'The composition the layer is in' },
  { tag: '[parent]', tip: 'The parent layer’s name' },
  { tag: '[upper]', tip: 'The name in UPPER CASE' },
  { tag: '[lower]', tip: 'The name in lower case' },
  { tag: '[title]', tip: 'The name in Title Case' },
];

// ---- Trash -------------------------------------------------------------------------------------

export interface TrashConfig {
  effects: 'none' | 'all' | 'disabled';
  expressions: 'none' | 'linked' | 'all';
  bake: boolean;
}

export const trashConfig = featureState<TrashConfig>('project.trash', (s) => {
  const c = mergeDefaults<TrashConfig>({ effects: 'disabled', expressions: 'linked', bake: true }, s);
  c.effects = oneOf(c.effects, ['none', 'all', 'disabled'] as const, 'disabled');
  c.expressions = oneOf(c.expressions, ['none', 'linked', 'all'] as const, 'linked');
  c.bake = !!c.bake;
  return c;
});

// ---- Composition -------------------------------------------------------------------------------

export interface CompConfig {
  width: number;
  height: number;
  pixelAspect: number;
  frameRate: number;
  duration: number;
  anchor: number[];
  name: string;
  lockRatio: boolean;
}

export const COMP_DEFAULTS: CompConfig = { width: 1920, height: 1080, pixelAspect: 1, frameRate: 30, duration: 10, anchor: [0.5, 0.5], name: '', lockRatio: false };

export function normalizeComp(s: unknown): CompConfig {
  const c = mergeDefaults(COMP_DEFAULTS, s);
  c.width = num(c.width, 4, 30000, true);
  c.height = num(c.height, 4, 30000, true);
  c.pixelAspect = num(c.pixelAspect, 0.1, 10);
  c.frameRate = num(c.frameRate, 1, 999);
  c.duration = num(c.duration, 0.01, 10800);
  c.anchor = Array.isArray(c.anchor) && c.anchor.length === 2 ? [num(c.anchor[0], 0, 1), num(c.anchor[1], 0, 1)] : [0.5, 0.5];
  c.name = str(c.name, '', 120);
  c.lockRatio = !!c.lockRatio;
  return c;
}

export const compConfig = featureState<CompConfig>('project.comp', normalizeComp);

const size = (width: number, height: number, frameRate = 30, duration = 10): CompConfig => normalizeComp({ ...COMP_DEFAULTS, width, height, frameRate, duration });

export const compPresets = presetStore<CompConfig>(
  'composition',
  [
    { id: 'b-hd', name: 'HD 1080p', group: 'landscape 16:9', data: size(1920, 1080) },
    { id: 'b-uhd', name: '4K UHD', group: 'landscape 16:9', data: size(3840, 2160) },
    { id: 'b-720', name: 'HD 720p', group: 'landscape 16:9', data: size(1280, 720) },
    { id: 'b-vertical', name: 'Vertical 9:16', group: 'social', data: size(1080, 1920) },
    { id: 'b-portrait', name: 'Portrait 4:5', group: 'social', data: size(1080, 1350) },
    { id: 'b-square', name: 'Square 1:1', group: 'social', data: size(1080, 1080) },
    { id: 'b-cinema', name: 'Cinema 2.39:1', group: 'film', data: size(2048, 858, 24) },
    { id: 'b-dci', name: 'DCI 2K', group: 'film', data: size(2048, 1080, 24) },
  ],
  normalizeComp,
);

// ---- Crop, decompose, copy --------------------------------------------------------------------

export interface CropConfig {
  padding: number;
  even: boolean;
  extents: boolean;
}

export const CROP_DEFAULTS: CropConfig = { padding: 0, even: true, extents: true };

export const cropConfig = featureState<CropConfig>('project.crop', (s) => {
  const c = mergeDefaults<CropConfig>(CROP_DEFAULTS, s);
  c.padding = num(c.padding, 0, 10000, true);
  c.even = !!c.even;
  c.extents = !!c.extents;
  return c;
});

export interface DecomposeConfig {
  scope: 'layer' | 'all';
  effects: boolean;
  removeComp: boolean;
}

export const DECOMPOSE_DEFAULTS: DecomposeConfig = { scope: 'layer', effects: true, removeComp: false };

export const decomposeConfig = featureState<DecomposeConfig>('project.decompose', (s) => {
  const c = mergeDefaults<DecomposeConfig>(DECOMPOSE_DEFAULTS, s);
  c.scope = oneOf(c.scope, ['layer', 'all'] as const, 'layer');
  c.effects = !!c.effects;
  c.removeComp = !!c.removeComp;
  return c;
});

export interface CopyConfig {
  prefix: string;
  suffix: string;
  folder: string;
  fixExpressions: boolean;
  open: boolean;
}

export const COPY_DEFAULTS: CopyConfig = { prefix: '', suffix: '_copy', folder: '', fixExpressions: true, open: true };

export const copyConfig = featureState<CopyConfig>('project.copy', (s) => {
  const c = mergeDefaults<CopyConfig>(COPY_DEFAULTS, s);
  c.prefix = str(c.prefix, '', 60);
  c.suffix = str(c.suffix, '_copy', 60);
  c.folder = str(c.folder, '', 200);
  c.fixExpressions = !!c.fixExpressions;
  c.open = !!c.open;
  return c;
});

// ---- Timeline ----------------------------------------------------------------------------------

export interface TimelineConfig {
  /** Frame snap: how many frames the step buttons move. */
  frames: number;
  trimIn: boolean;
  trimOut: boolean;
}

export const timelineConfig = featureState<TimelineConfig>('project.timeline', (s) => {
  const c = mergeDefaults<TimelineConfig>({ frames: 5, trimIn: true, trimOut: true }, s);
  c.frames = num(c.frames, 1, 10000, true);
  c.trimIn = !!c.trimIn;
  c.trimOut = !!c.trimOut;
  if (!c.trimIn && !c.trimOut) c.trimOut = true;
  return c;
});

export type StepTarget = StepArgs['target'];

// ---- Focus ---------------------------------------------------------------------------------------

export interface FocusConfig {
  mode: FocusMode;
  /** Groups chosen on the Focus page (ids), per composition id. */
  chosen: { [comp: string]: string[] };
}

export const focusConfig = featureState<FocusConfig>('project.focus', (s) => {
  const c = mergeDefaults<FocusConfig>({ mode: 'both', chosen: {} }, s);
  c.mode = oneOf(c.mode, ['comp', 'timeline', 'both'] as const, 'both');
  const chosen: { [comp: string]: string[] } = {};
  if (c.chosen && typeof c.chosen === 'object') {
    for (const k of Object.keys(c.chosen)) {
      const v = (c.chosen as { [k: string]: unknown })[k];
      if (Array.isArray(v)) chosen[k] = v.filter((x) => typeof x === 'string').slice(0, 100);
    }
  }
  c.chosen = chosen;
  return c;
});

/** Label colors 1-16 as After Effects shows them by default (for group dots). */
export const LABEL_COLORS = ['#000000', '#b53838', '#e4d84c', '#a9cbc7', '#e5bcc9', '#a9a9ca', '#e7c19e', '#b3c7b3', '#677de0', '#4aa44c', '#8e2c9a', '#e8920d', '#7f452a', '#f46dd6', '#3da2a5', '#a89677', '#1e401e'];
