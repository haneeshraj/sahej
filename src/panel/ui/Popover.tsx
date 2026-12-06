/** Anchored popovers: menus and dropdown lists. One open at a time, closed by Escape or outside click. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Icon } from './Icon.tsx';
import type { IconName } from '../icons/icons.ts';

interface PopoverProps {
  anchor: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  children: ComponentChildren;
  align?: 'start' | 'end';
  minWidth?: number;
  role?: JSX.AriaRole;
  label?: string;
}

export function Popover({ anchor, open, onClose, children, align = 'start', minWidth, role = 'menu', label }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight: number; up: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchor || !ref.current) return;
    const a = anchor.getBoundingClientRect();
    const el = ref.current;
    const w = Math.max(el.offsetWidth, minWidth || 0, align === 'start' ? a.width : 0);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const below = vh - a.bottom - 6;
    const above = a.top - 6;
    const up = below < Math.min(el.scrollHeight, 220) && above > below;
    let left = align === 'end' ? a.right - w : a.left;
    left = Math.max(4, Math.min(left, vw - w - 4));
    setPos({ left, top: up ? a.top - 4 : a.bottom + 4, maxHeight: Math.max(120, (up ? above : below) - 4), up });
  }, [open, anchor]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current?.contains(e.target as Node) || anchor?.contains(e.target as Node)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        anchor?.focus();
      }
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onClose);
    };
  }, [open, anchor, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      ref={ref}
      class={'popover' + (pos?.up ? ' is-up' : '')}
      role={role}
      aria-label={label}
      style={{
        left: pos ? pos.left : -9999,
        top: pos ? pos.top : -9999,
        minWidth: minWidth,
        maxHeight: pos ? pos.maxHeight : undefined,
        transform: pos?.up ? 'translateY(-100%)' : undefined,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

export interface MenuItem {
  id: string;
  label: string;
  icon?: IconName;
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  separatorBefore?: boolean;
}

interface MenuProps {
  anchor: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  items: MenuItem[];
  onSelect: (id: string) => void;
  align?: 'start' | 'end';
  label?: string;
}

/** Popover menu with arrow-key navigation. */
export function Menu({ anchor, open, onClose, items, onSelect, align = 'end', label }: MenuProps) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) window.setTimeout(() => list.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus(), 0);
  }, [open]);
  return (
    <Popover anchor={anchor} open={open} onClose={onClose} align={align} minWidth={170} label={label}>
      <div
        ref={list}
        class="menu"
        onKeyDown={(e) => {
          const btns = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') || []);
          const i = btns.indexOf(document.activeElement as HTMLButtonElement);
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            btns[(i + 1) % btns.length]?.focus();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            btns[(i - 1 + btns.length) % btns.length]?.focus();
          }
        }}
      >
        {items.map((it) => (
          <>
            {it.separatorBefore ? <div class="menu-sep" role="separator" /> : null}
            <button
              type="button"
              role={it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={it.checked}
              class={'menu-item' + (it.danger ? ' is-danger' : '')}
              disabled={it.disabled}
              onClick={() => {
                onClose();
                onSelect(it.id);
              }}
            >
              <span class="menu-icon">{it.checked ? <Icon name="check" size={14} /> : it.icon ? <Icon name={it.icon} size={14} /> : null}</span>
              <span class="menu-label">{it.label}</span>
              {it.hint ? <span class="menu-hint">{it.hint}</span> : null}
            </button>
          </>
        ))}
      </div>
    </Popover>
  );
}
