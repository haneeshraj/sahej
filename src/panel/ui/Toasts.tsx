import { dismiss, toasts } from '../state/toasts.ts';
import { Icon } from './Icon.tsx';

const ICON = { success: 'success', error: 'error', warning: 'warning', info: 'info' } as const;

export function Toasts() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      {toasts.value.map((t) => (
        <div key={t.id} class={'toast toast-' + t.kind} title={t.detail}>
          <Icon name={ICON[t.kind]} size={14} />
          <span class="toast-text">{t.text}</span>
          <button type="button" class="toast-close" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
            <Icon name="close" size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
