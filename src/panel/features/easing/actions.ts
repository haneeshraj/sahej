/** Easing commands shared by the page, the tool tiles and Sahaj Mini. */
import type { EaseApplyArgs, EaseRead, EaseSides } from '../../../shared/api/easing.ts';
import { call } from '../../host/client.ts';
import { run } from '../../app/actions.ts';
import { notify } from '../../state/toasts.ts';
import { easeClipboard, easingConfig, influenceCurve, lastRead, type EasingConfig, type PasteMode } from './config.ts';

/** The apply arguments for the page's current tab. */
export function argsFor(c: EasingConfig, sides: EaseSides = c.sides, everyKey = false): EaseApplyArgs {
  const base = { sides, everyKey, keepSpeed: c.keepSpeed, influenceIn: c.influenceIn, influenceOut: c.influenceOut, speedIn: c.speedIn, speedOut: c.speedOut };
  if (c.tab === 'influence') return { ...base, curve: influenceCurve(c), write: 'influence' };
  if (c.tab === 'speed') return { ...base, curve: null, write: 'both' };
  return { ...base, curve: c.curve, write: 'cubic' };
}

export function applyEase(args: EaseApplyArgs) {
  return run('easing.apply', args, { label: 'easing' });
}

/** Read the selection's ease; with `load`, put it into the editor. Quiet: no toasts. */
export async function readEase(load: boolean): Promise<EaseRead | null> {
  try {
    const r = await call('easing.read', {}, 8000);
    lastRead.value = r.data;
    if (load && r.data.ok) loadIntoEditor(r.data);
    return r.data;
  } catch {
    return null;
  }
}

export function loadIntoEditor(r: EaseRead): void {
  const c = easingConfig.value;
  const v = r.values;
  easingConfig.value = {
    ...c,
    curve: v.curve || c.curve,
    influenceIn: v.influenceIn,
    influenceOut: v.influenceOut,
    speedIn: Math.round(v.speedIn * 1000) / 1000,
    speedOut: Math.round(v.speedOut * 1000) / 1000,
  };
}

export async function copyEase(): Promise<void> {
  const r = await readEase(false);
  if (!r) {
    notify('error', 'After Effects did not answer. Try again.');
    return;
  }
  if (!r.ok) {
    notify('warning', r.message);
    return;
  }
  easeClipboard.value = { values: r.values, property: r.property, segment: r.segment };
  notify('success', r.values.curve ? `Copied the curve of ${r.property}.` : `Copied the ease of ${r.property} (speed and influence).`);
}

const MODE_NAME: { [m in PasteMode]: string } = { cubic: 'curve', influence: 'influence', speed: 'speed', both: 'speed and influence' };

export function pasteEase(mode: PasteMode) {
  const clip = easeClipboard.value;
  if (!clip) {
    notify('warning', 'Copy an ease first: select keyframes and use Copy Ease.');
    return null;
  }
  let m = mode;
  if (m === 'cubic' && !clip.values.curve) {
    notify('info', `The copied ease is from one keyframe, so its ${MODE_NAME.both} were pasted instead of a curve.`);
    m = 'both';
  }
  return applyEase({ ...clip.values, write: m, keepSpeed: true, sides: 'both', everyKey: false });
}

export async function stepKeys(dir: 1 | -1): Promise<void> {
  const r = await run('easing.step', { dir }, { label: 'easing', quiet: true });
  if (r) {
    lastRead.value = r.read;
    if (easingConfig.value.follow && r.read.ok) loadIntoEditor(r.read);
  }
}
