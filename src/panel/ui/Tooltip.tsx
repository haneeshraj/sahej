/**
 * One tooltip for the whole panel: any element with `data-tip` gets it after a short hover,
 * `data-tip-keys` adds a second line for modifier-key variants ("Alt: ease in only").
 * A single listener keeps hundreds of tool buttons cheap.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { settings } from '../state/settings.ts';

interface Tip {
  text: string;
  keys?: string;
  x: number;
  y: number;
  below: boolean;
}

export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef<number>();
  const target = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const hide = () => {
      window.clearTimeout(timer.current);
      target.current = null;
      setTip(null);
    };
    const over = (e: MouseEvent) => {
      if (!settings.value.tooltips) return;
      const el = (e.target as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;
      if (el === target.current) return;
      hide();
      if (!el || !el.dataset.tip) return;
      target.current = el;
      timer.current = window.setTimeout(() => {
        if (target.current !== el || !document.body.contains(el)) return;
        const r = el.getBoundingClientRect();
        const below = r.top < 64;
        setTip({ text: el.dataset.tip || '', keys: el.dataset.tipKeys, x: r.left + r.width / 2, y: below ? r.bottom + 6 : r.top - 6, below });
      }, 450);
    };
    document.addEventListener('mouseover', over);
    document.addEventListener('mousedown', hide, true);
    document.addEventListener('keydown', hide, true);
    window.addEventListener('blur', hide);
    document.addEventListener('mouseleave', hide);
    return () => {
      document.removeEventListener('mouseover', over);
      document.removeEventListener('mousedown', hide, true);
      document.removeEventListener('keydown', hide, true);
      window.removeEventListener('blur', hide);
      document.removeEventListener('mouseleave', hide);
    };
  }, []);

  const ref = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);
  useEffect(() => {
    if (!tip || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const vw = window.innerWidth;
    setShift(r.left < 4 ? 4 - r.left : r.right > vw - 4 ? vw - 4 - r.right : 0);
  }, [tip]);

  if (!tip) return null;
  return (
    <div
      ref={ref}
      class={'tooltip' + (tip.below ? ' is-below' : '')}
      role="tooltip"
      style={{ left: tip.x + shift, top: tip.y }}
    >
      <span>{tip.text}</span>
      {tip.keys
        ? tip.keys.split('|').map((k) => (
            <span class="tooltip-keys" key={k}>
              {k}
            </span>
          ))
        : null}
    </div>
  );
}
