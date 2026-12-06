/**
 * What is active in After Effects (comp, selection counts), refreshed while the pointer is over
 * the panel and after every command. CEP has no selection-changed event for After Effects, and
 * polling only while the user is here keeps the host's script engine free the rest of the time.
 */
import { signal } from '@preact/signals';
import type { CompContext } from '../../shared/api/core.ts';
import { call } from '../host/client.ts';

export const EMPTY_CONTEXT: CompContext = {
  hasComp: false, name: '', frameRate: 30, duration: 0, time: 0, workAreaStart: 0, workAreaDuration: 0,
  width: 0, height: 0, selectedLayers: 0, selectedKeyProps: 0, selectedKeys: 0, layerMarkers: 0, compMarkers: 0, threeD: 0,
};

export const context = signal<CompContext>(EMPTY_CONTEXT);
export const hostReady = signal(true);

let busy = false;
let timer: number | undefined;
let hovering = false;

export async function refreshContext(): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const r = await call('core.context', {}, 8000);
    const prev = context.value;
    const next = r.data;
    // Only publish real changes so pages do not re-render on every poll.
    if (JSON.stringify(prev) !== JSON.stringify(next)) context.value = next;
    hostReady.value = true;
  } catch {
    hostReady.value = false;
  } finally {
    busy = false;
  }
}

function tick(): void {
  window.clearTimeout(timer);
  if (!hovering || document.hidden) return;
  timer = window.setTimeout(async () => {
    await refreshContext();
    tick();
  }, 1200);
}

/** Start watching: refresh on enter/focus, poll gently while the pointer stays over the panel. */
export function watchContext(): void {
  const enter = () => {
    hovering = true;
    refreshContext();
    tick();
  };
  const leave = () => {
    hovering = false;
    window.clearTimeout(timer);
  };
  document.addEventListener('mouseenter', enter);
  document.addEventListener('mouseleave', leave);
  window.addEventListener('focus', enter);
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : undefined));
  refreshContext();
}
