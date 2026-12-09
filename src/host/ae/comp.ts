/** Active composition, time and undo helpers. */
import { fail } from '../runtime/errors.ts';

export function requireProject(): Project {
  if (!app.project) fail('NO_PROJECT', 'Open a project first.');
  return app.project;
}

/** The composition in the active viewer or timeline, or a friendly error. */
export function requireComp(): CompItem {
  requireProject();
  const item = app.project.activeItem;
  if (!item || !(item instanceof CompItem)) fail('NO_COMP', 'Open a composition and click in its timeline first.');
  return item as CompItem;
}

export function activeCompOrNull(): CompItem | null {
  if (!app.project) return null;
  const item = app.project.activeItem;
  return item && item instanceof CompItem ? (item as CompItem) : null;
}

/** Round a time to the comp's frame grid (avoids keys a hair off a frame). */
export function snapTime(comp: CompItem, t: number): number {
  const fd = comp.frameDuration;
  return Math.round(t / fd) * fd;
}

/**
 * The time of frame `f`. After Effects floors times to frames, and f * frameDuration can come out
 * a hair under the frame (45 frames at 30 fps gives 1.4999999999999998), which would land on the
 * frame before: a ten-thousandth of a frame more keeps it on `f`.
 */
export function frameTime(comp: CompItem, f: number): number {
  return (f + 1e-4) * comp.frameDuration;
}

/** Run `fn` as one After Effects undo step named "Sahaj: <name>". */
export function undoable<T>(name: string, fn: () => T): T {
  app.beginUndoGroup('Sahaj: ' + name);
  try {
    return fn();
  } finally {
    app.endUndoGroup();
  }
}

/** Run `fn` with the layer unlocked, locking it again afterwards. */
export function withUnlocked<T>(layer: Layer, fn: () => T): T {
  const was = layer.locked;
  if (was) layer.locked = false;
  try {
    return fn();
  } finally {
    if (was) layer.locked = true;
  }
}
