/** Transient notifications shown at the bottom of the panel. */
import { signal } from '@preact/signals';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
  detail?: string;
}

export const toasts = signal<Toast[]>([]);
let next = 1;

export function dismiss(id: number): void {
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

export function notify(kind: ToastKind, text: string, detail?: string): void {
  const t: Toast = { id: next++, kind, text, detail };
  // Keep the newest three; identical repeats replace each other.
  toasts.value = [...toasts.value.filter((x) => x.text !== text).slice(-2), t];
  const ttl = kind === 'error' ? 7000 : kind === 'warning' ? 6000 : 3200;
  window.setTimeout(() => dismiss(t.id), ttl);
}
