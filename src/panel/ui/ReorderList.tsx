/**
 * A list whose rows can be dragged into a new order by their grip (pointer events: HTML5
 * drag-and-drop is unreliable in CEP). Keyboard users move rows with Alt+Up / Alt+Down.
 */
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { Icon } from './Icon.tsx';

interface Props<T> {
  items: T[];
  keyOf: (item: T) => string;
  onMove: (from: number, to: number) => void;
  render: (item: T, index: number) => ComponentChildren;
  /** Extra class per row (e.g. dimmed hidden tools). */
  rowClass?: (item: T) => string;
  empty?: ComponentChildren;
  label: string;
}

export function ReorderList<T>({ items, keyOf, onMove, render, rowClass, empty, label }: Props<T>) {
  const list = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);

  const targetIndex = (y: number): number => {
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>('.list-row') || []);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return rows.length;
  };

  const start = (e: PointerEvent, from: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ from, to: from });
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const to = targetIndex(e.clientY);
    if (to !== drag.to) setDrag({ ...drag, to });
  };
  const end = () => {
    if (!drag) return;
    const { from, to } = drag;
    setDrag(null);
    const dest = to > from ? to - 1 : to;
    if (dest !== from) onMove(from, dest);
  };

  if (!items.length) return <div class="list">{empty ? <div class="list-empty">{empty}</div> : null}</div>;

  return (
    <div class="list" ref={list} role="list" aria-label={label}>
      {items.map((it, i) => {
        let cls = 'list-row';
        if (rowClass) cls += ' ' + rowClass(it);
        if (drag) {
          if (i === drag.from) cls += ' is-dragging';
          if (drag.to === i && drag.to !== drag.from && drag.to !== drag.from + 1) cls += ' is-drop-before';
          if (drag.to === items.length && i === items.length - 1 && drag.from !== items.length - 1) cls += ' is-drop-after';
        }
        return (
          <div
            key={keyOf(it)}
            class={cls}
            role="listitem"
            onKeyDown={(e) => {
              if (!e.altKey) return;
              if (e.key === 'ArrowUp' && i > 0) {
                e.preventDefault();
                onMove(i, i - 1);
              } else if (e.key === 'ArrowDown' && i < items.length - 1) {
                e.preventDefault();
                onMove(i, i + 1);
              }
            }}
          >
            <span
              class="grip"
              aria-hidden="true"
              data-tip="Drag to reorder (Alt+Up/Down when focused)"
              onPointerDown={(e) => start(e as unknown as PointerEvent, i)}
              onPointerMove={(e) => move(e as unknown as PointerEvent)}
              onPointerUp={end}
              onPointerCancel={() => setDrag(null)}
            >
              <Icon name="grip" size={12} />
            </span>
            {render(it, i)}
          </div>
        );
      })}
    </div>
  );
}

/** Move one element of an array to a new index (returns a new array). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const out = list.slice();
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x);
  return out;
}
