/**
 * Modal prompts (name a preset, confirm a destructive action). Promise-based so callers read
 * like `const name = await prompt({...})`.
 */
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button } from './Button.tsx';
import { call } from '../host/client.ts';

interface PromptRequest {
  kind: 'prompt' | 'confirm';
  title: string;
  message?: string;
  value?: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (v: string | null) => void;
}

const current = signal<PromptRequest | null>(null);

/**
 * Sahaj Mini is too small to draw a dialog, so it asks After Effects to show a native one.
 * Set once at start-up by the Mini entry point.
 */
let native = false;
export function setNativeDialogs(): void {
  native = true;
}

export async function prompt(opts: { title: string; message?: string; value?: string; confirmLabel?: string }): Promise<string | null> {
  if (native) {
    try {
      const r = await call('core.prompt', { title: opts.title, message: opts.message || opts.title, value: opts.value || '' });
      const v = r.data.value;
      return v && v.trim() ? v.trim() : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    current.value = { kind: 'prompt', ...opts, resolve };
  });
}

export async function confirm(opts: { title: string; message?: string; confirmLabel?: string; danger?: boolean }): Promise<boolean> {
  if (native) {
    try {
      const r = await call('core.confirm', { title: opts.title, message: opts.message || opts.title });
      return r.data.ok;
    } catch {
      return false;
    }
  }
  return new Promise((resolve) => {
    current.value = { kind: 'confirm', ...opts, resolve: (v) => resolve(v !== null) };
  });
}

export function DialogLayer() {
  const req = current.value;
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const ok = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!req) return;
    setText(req.value || '');
    window.setTimeout(() => {
      if (req.kind === 'prompt') {
        input.current?.focus();
        input.current?.select();
      } else {
        (document.querySelector('.dialog .btn-primary, .dialog .btn-danger') as HTMLElement | null)?.focus();
      }
    }, 0);
  }, [req]);

  if (!req) return null;
  const close = (v: string | null) => {
    current.value = null;
    req.resolve(v);
  };
  const submit = () => {
    if (req.kind === 'prompt') {
      if (!text.trim()) return;
      close(text.trim());
    } else close('yes');
  };
  return (
    <div class="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close(null)}>
      <form
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={req.title}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => e.key === 'Escape' && close(null)}
      >
        <h2 class="dialog-title">{req.title}</h2>
        {req.message ? <p class="dialog-message">{req.message}</p> : null}
        {req.kind === 'prompt' ? (
          <input ref={input} class="text-input" value={text} maxLength={60} onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)} aria-label={req.title} />
        ) : null}
        <div class="dialog-actions">
          <Button variant="ghost" onClick={() => close(null)}>
            Cancel
          </Button>
          <span ref={ok as any}>
            <Button variant={req.danger ? 'danger' : 'primary'} type="submit" disabled={req.kind === 'prompt' && !text.trim()}>
              {req.confirmLabel || (req.kind === 'prompt' ? 'Save' : 'OK')}
            </Button>
          </span>
        </div>
      </form>
    </div>
  );
}
