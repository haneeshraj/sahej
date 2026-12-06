/**
 * Running host commands from the UI: one place that turns results into notifications, so every
 * tool reports success, warnings and errors the same way.
 */
import { signal } from '@preact/signals';
import type { ArgsOf, Method, ResultOf } from '../../shared/api/index.ts';
import { call, HostCallError } from '../host/client.ts';
import { notify } from '../state/toasts.ts';
import { refreshContext } from '../state/context.ts';
import { settings } from '../state/settings.ts';
import { confirm } from '../ui/Dialog.tsx';

/** Id of the command currently running (buttons show a busy state). */
export const running = signal<string>('');

export interface RunOptions {
  /** Shown while running and used as the busy key. */
  label?: string;
  /** Don't toast the summary (the caller shows its own result). */
  quiet?: boolean;
}

/**
 * Run a host command; resolves with its data, or null when it failed (the user has already been
 * told why).
 */
export async function run<M extends Method>(method: M, args: ArgsOf<M>, opts: RunOptions = {}): Promise<ResultOf<M> | null> {
  running.value = opts.label || method;
  try {
    const { data, warnings } = await call(method, args);
    const summary = (data as { summary?: string } | null)?.summary;
    if (summary && !opts.quiet) notify('success', summary);
    for (const w of warnings) notify('warning', w);
    return data;
  } catch (e) {
    if (e instanceof HostCallError) notify(e.code === 'INTERNAL' ? 'error' : 'warning', e.message, e.detail);
    else notify('error', (e as Error).message || String(e));
    return null;
  } finally {
    running.value = '';
    refreshContext();
  }
}

/**
 * Ask before a tool deletes something from the project, unless the user turned that off
 * (Customize > Ask before deleting things). Resolves true to go ahead.
 */
export function confirmRemoval(opts: { title: string; message: string; confirmLabel?: string }): Promise<boolean> {
  if (!settings.value.confirmDestructive) return Promise.resolve(true);
  return confirm({ ...opts, danger: true });
}
