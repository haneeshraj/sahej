import { useRef, useState } from 'preact/hooks';
import { Popover } from './Popover.tsx';
import { Icon } from './Icon.tsx';
import type { IconName } from '../icons/icons.ts';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  group?: string;
  hint?: string;
}

interface Props<T extends string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
  placeholder?: string;
}

/** Dropdown drawn by Sahaj (CEP's native <select> ignores the panel theme). */
export function Select<T extends string>({ value, options, onChange, label, disabled, placeholder }: Props<T>) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const cur = options.find((o) => o.value === value);
  let lastGroup: string | undefined;

  const focusItem = (dir: number) => {
    const items = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('[role=option]') || []);
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + dir + items.length) % items.length]?.focus();
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        class={'select' + (open ? ' is-open' : '')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const i = options.findIndex((o) => o.value === value);
            const next = options[(i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length];
            if (next) onChange(next.value);
          }
        }}
      >
        {cur?.icon ? <Icon name={cur.icon} size={14} /> : null}
        <span class="select-value">{cur ? cur.label : placeholder || 'Choose…'}</span>
        <Icon name="chevron-down" size={12} class="select-caret" />
      </button>
      <Popover anchor={btn.current} open={open} onClose={() => setOpen(false)} role="presentation">
        <div
          ref={(el) => {
            list.current = el;
            if (el && open) window.setTimeout(() => el.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus(), 0);
          }}
          class="listbox"
          role="listbox"
          aria-label={label}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              focusItem(1);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              focusItem(-1);
            }
          }}
        >
          {options.map((o) => {
            const head = o.group && o.group !== lastGroup ? o.group : null;
            lastGroup = o.group;
            return (
              <>
                {head ? <div class="listbox-group">{head}</div> : null}
                <button
                  type="button"
                  role="option"
                  aria-selected={o.value === value}
                  class={'listbox-item' + (o.value === value ? ' is-selected' : '')}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                    btn.current?.focus();
                  }}
                >
                  {o.icon ? <Icon name={o.icon} size={14} /> : null}
                  <span class="listbox-label">{o.label}</span>
                  {o.hint ? <span class="listbox-hint">{o.hint}</span> : null}
                  {o.value === value ? <Icon name="check" size={12} class="listbox-check" /> : null}
                </button>
              </>
            );
          })}
        </div>
      </Popover>
    </>
  );
}
