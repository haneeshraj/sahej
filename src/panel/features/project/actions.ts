/** Project & Compositions commands shared by the pages, the tool tiles and Sahaj Mini. */
import type { CompInfo } from '../../../shared/api/project.ts';
import { confirmRemoval, run } from '../../app/actions.ts';
import { call, HostCallError } from '../../host/client.ts';
import { notify } from '../../state/toasts.ts';
import { compConfig, copyConfig, cropConfig, decomposeConfig, renameConfig, sortConfig, timelineConfig, trashConfig, type StepTarget } from './config.ts';

const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);

// ---- Organize -------------------------------------------------------------------------------------

/** Sort; when it is set to delete things (unused footage, emptied folders) it asks first. */
export async function runSort(dryRun = false) {
  const c = sortConfig.value;
  // Without an Old folder, emptied folders have nowhere to go and are deleted too.
  const dropsFolders = c.removeEmpty || !c.folders.old.trim();
  if (!dryRun && (c.removeUnused || dropsFolders)) {
    const doomed: string[] = [];
    if (c.removeUnused) {
      const pre = await run('project.sort', { ...c, dryRun: true }, { label: 'project.sort', quiet: true });
      if (!pre) return null;
      if (pre.removed) doomed.push(`${plural(pre.removed, 'unused footage item')} will be deleted.`);
    }
    if (dropsFolders) doomed.push('Folders the sort leaves empty will be deleted.');
    if (doomed.length && !(await confirmRemoval({ title: 'Sort Project', message: `${doomed.join(' ')} You can undo this.`, confirmLabel: 'Sort' }))) return null;
  }
  return run('project.sort', { ...c, dryRun }, { label: dryRun ? 'project.sort.preview' : 'project.sort' });
}

export function runRename() {
  return run('project.rename', { ...renameConfig.value, dryRun: false }, { label: 'project.rename' });
}

/** What Rename would do, for the page's live preview (a message instead when it cannot run). */
export async function previewRename(): Promise<{ from: string; to: string }[] | string> {
  try {
    const r = await call('project.rename', { ...renameConfig.value, dryRun: true });
    return r.data.preview;
  } catch (e) {
    return e instanceof HostCallError ? e.message : String((e as Error).message || e);
  }
}

export function runReverse() {
  return run('project.reverse', {}, { label: 'project.reverse' });
}

export function runGrab(layerIds: number[] | null = null) {
  return run('project.grab', { layerIds }, { label: 'project.grab' });
}

/** Trash counts first (a dry run) and asks before removing anything (unless asking is off). */
export async function runTrash() {
  const c = trashConfig.value;
  if (c.effects === 'none' && c.expressions === 'none') {
    notify('warning', 'Choose effects, expressions or both on the Trash page.');
    return null;
  }
  const pre = await run('project.trash', { ...c, dryRun: true }, { label: 'project.trash', quiet: true });
  if (!pre) return null;
  if (!pre.count) {
    notify('info', 'Nothing to remove on the selected layers.');
    return null;
  }
  const parts: string[] = [];
  if (pre.effects) parts.push(plural(pre.effects, 'effect'));
  if (pre.expressions) parts.push(plural(pre.expressions, 'expression'));
  const ok = await confirmRemoval({
    title: 'Trash',
    message: `Remove ${parts.join(' and ')} from the selected layers?${pre.expressions && c.bake ? ' Each property keeps the value it shows now.' : ''} You can undo this.`,
    confirmLabel: 'Remove',
  });
  if (!ok) return null;
  return run('project.trash', { ...c, dryRun: false }, { label: 'project.trash' });
}

// ---- Compositions ---------------------------------------------------------------------------------

export async function readComp(): Promise<CompInfo | null> {
  try {
    return (await call('comp.read', {})).data;
  } catch {
    return null;
  }
}

/** Fill the Composition page from the active composition. */
export async function takeActiveComp(): Promise<boolean> {
  const info = await readComp();
  if (!info) {
    notify('warning', 'Open a composition to read its settings.');
    return false;
  }
  const { width, height, pixelAspect, frameRate, duration } = info;
  compConfig.value = { ...compConfig.value, width, height, pixelAspect, frameRate, duration };
  return true;
}

export function applyComp(create: boolean) {
  const c = compConfig.value;
  return run(
    'comp.settings',
    { width: c.width, height: c.height, pixelAspect: c.pixelAspect, frameRate: c.frameRate, duration: c.duration, anchor: c.anchor, create, name: c.name },
    { label: create ? 'comp.new' : 'comp.settings' },
  );
}

export function runCrop() {
  return run('comp.crop', cropConfig.value, { label: 'comp.crop' });
}

/** Decompose; when it is set to delete precomps that end up unused, it asks first. */
export async function runDecompose(scope?: 'layer' | 'all') {
  const c = decomposeConfig.value;
  const message = 'Precomps that nothing uses any more will be deleted from the project. You can undo this.';
  if (c.removeComp && !(await confirmRemoval({ title: 'Decompose', message, confirmLabel: 'Decompose' }))) return null;
  return run('comp.decompose', { ...c, scope: scope || c.scope }, { label: 'comp.decompose' });
}

export function runCopy(swapSelected = false) {
  return run('comp.copy', { ...copyConfig.value, swapSelected }, { label: swapSelected ? 'comp.copy.swap' : 'comp.copy' });
}

// ---- Timeline ---------------------------------------------------------------------------------------

export function runWorkArea(to: 'layers' | 'keys' | 'comp') {
  return run('timeline.workArea', { to }, { label: 'timeline.workArea.' + to });
}

export function runTrimComp(to: 'workArea' | 'layers') {
  return run('timeline.trimComp', { to }, { label: 'timeline.trimComp.' + to });
}

export function runTrimLayers(to: 'keys' | 'workArea') {
  const c = timelineConfig.value;
  return run('timeline.trimLayers', { to, inPoint: c.trimIn, outPoint: c.trimOut }, { label: 'timeline.trimLayers.' + to });
}

/** Step by the frame snap value: the playhead, a work area handle or the whole work area. */
export function runStep(dir: 1 | -1, target: StepTarget) {
  return run('timeline.step', { frames: dir * timelineConfig.value.frames, target }, { label: 'timeline.step', quiet: true });
}
