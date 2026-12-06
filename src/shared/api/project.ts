/**
 * Project & Compositions: organizing the project (sort, rename, reverse, grab, trash),
 * compositions (settings, crop, decompose, deep copy), the timeline (work area, trimming,
 * stepping) and focus groups.
 */
import type { OpResult } from '../protocol.ts';

// ---- Organize -------------------------------------------------------------------------------

/** Folder per kind of item ("" leaves that kind where it is). Slashes nest: "Assets/Images". */
export interface SortFolders {
  comps: string;
  video: string;
  audio: string;
  images: string;
  /** Illustrator and Photoshop files. */
  design: string;
  solids: string;
  missing: string;
  /** Folders left empty by the sort move here (when not removed). */
  old: string;
}

export interface SortArgs {
  folders: SortFolders;
  /** Delete emptied folders instead of moving them to the Old folder. */
  removeEmpty: boolean;
  /** Delete footage used nowhere. */
  removeUnused: boolean;
  /** Comma-separated names to leave alone; * matches anything ("render*"). */
  ignore: string;
  /** Only sort inside the folder selected in the Project panel. */
  selectedFolder: boolean;
  /** Give moved items and new folders a label color per kind. */
  labels: boolean;
  dryRun: boolean;
}

export interface SortResult extends OpResult {
  moved: number;
  created: number;
  removed: number;
}

export interface RenameArgs {
  /** Layers selected in the active composition, or items selected in the Project panel. */
  target: 'layers' | 'items';
  mode: 'pattern' | 'replace';
  pattern: string;
  find: string;
  replace: string;
  matchCase: boolean;
  regex: boolean;
  /** Repair expressions that referred to the old layer names. */
  fixExpressions: boolean;
  dryRun: boolean;
}

export interface RenameResult extends OpResult {
  preview: { from: string; to: string }[];
}

export interface TrashArgs {
  effects: 'none' | 'all' | 'disabled';
  /** linked: expressions that read other layers, effects or comps; all: every expression. */
  expressions: 'none' | 'linked' | 'all';
  /** Keep each property at its current value where an expression is removed. */
  bake: boolean;
  dryRun: boolean;
}

export interface TrashResult extends OpResult {
  effects: number;
  expressions: number;
}

// ---- Compositions ---------------------------------------------------------------------------

export interface CompInfo {
  name: string;
  width: number;
  height: number;
  pixelAspect: number;
  frameRate: number;
  duration: number;
}

export interface CompSettingsArgs {
  width: number;
  height: number;
  pixelAspect: number;
  frameRate: number;
  duration: number;
  /** Where existing content stays when the size changes ([0.5, 0.5] = centered). */
  anchor: number[];
  /** Make a new composition instead of changing the active one. */
  create: boolean;
  name: string;
}

export interface CropArgs {
  padding: number;
  /** Round the size up to even numbers (video encoders prefer them). */
  even: boolean;
  extents: boolean;
}

export interface DecomposeArgs {
  /** layer: the selected precomp layers; all: every use of their compositions in the project. */
  scope: 'layer' | 'all';
  /** Recreate the precomp layer's effects on each released layer. */
  effects: boolean;
  /** Delete the composition once nothing uses it. */
  removeComp: boolean;
}

export interface CopyCompArgs {
  prefix: string;
  suffix: string;
  /** Project folder for the copies ("" = next to the originals). */
  folder: string;
  /** Point expressions in the copies at the copied compositions. */
  fixExpressions: boolean;
  open: boolean;
  /** Give each selected precomp layer its own copy of its composition, swapped in place. */
  swapSelected: boolean;
}

// ---- Timeline --------------------------------------------------------------------------------

export interface WorkAreaArgs {
  to: 'layers' | 'keys' | 'comp';
}

export interface TrimCompArgs {
  to: 'workArea' | 'layers';
}

export interface TrimLayersArgs {
  to: 'keys' | 'workArea';
  inPoint: boolean;
  outPoint: boolean;
}

export interface StepArgs {
  /** Frames to move (negative = back). */
  frames: number;
  /** What moves: the playhead, one work area handle, or the whole work area. */
  target: 'playhead' | 'start' | 'end' | 'workArea';
}

// ---- Focus ------------------------------------------------------------------------------------

/** A layer of the active composition, with the switches focus works with. */
export interface FocusLayer {
  id: number;
  index: number;
  name: string;
  label: number;
  selected: boolean;
  enabled: boolean;
  shy: boolean;
  locked: boolean;
  /** Only 'av' layers are switched off in the viewer: hiding a camera changes the view, and lights and audio have no picture to hide. */
  kind: 'av' | 'camera' | 'light' | 'audio';
}

/** Switches to change on one layer (absent = leave as it is). */
export interface LayerChange {
  id: number;
  enabled?: boolean;
  shy?: boolean;
  locked?: boolean;
  /** Label color index (0-16). */
  label?: number;
}

export interface FocusSnapshot {
  /** Focus data stored in the project (JSON), '' when none. */
  data: string;
  comp: { id: number; name: string; hideShy: boolean } | null;
  layers: FocusLayer[];
}

export interface FocusSetArgs {
  changes: LayerChange[];
  hideShy: boolean | null;
  /** Select exactly these layers (null: leave the selection). */
  select: number[] | null;
  /** Store this focus data in the project in the same step (null: leave it). */
  data: string | null;
  /** Undo step name. */
  label: string;
}

export interface ProjectApi {
  'project.sort': { args: SortArgs; result: SortResult };
  'project.rename': { args: RenameArgs; result: RenameResult };
  'project.reverse': { args: Record<string, never>; result: OpResult };
  /** Select the properties selected on one layer on every selected layer (or on these layers). */
  'project.grab': { args: { layerIds: number[] | null }; result: OpResult };
  'project.trash': { args: TrashArgs; result: TrashResult };
  'comp.read': { args: Record<string, never>; result: CompInfo | null };
  'comp.settings': { args: CompSettingsArgs; result: OpResult };
  'comp.crop': { args: CropArgs; result: OpResult };
  'comp.decompose': { args: DecomposeArgs; result: OpResult };
  'comp.copy': { args: CopyCompArgs; result: OpResult };
  'timeline.workArea': { args: WorkAreaArgs; result: OpResult };
  'timeline.trimComp': { args: TrimCompArgs; result: OpResult };
  'timeline.trimLayers': { args: TrimLayersArgs; result: OpResult };
  'timeline.step': { args: StepArgs; result: OpResult };
  'focus.load': { args: Record<string, never>; result: FocusSnapshot };
  'focus.set': { args: FocusSetArgs; result: OpResult };
}
