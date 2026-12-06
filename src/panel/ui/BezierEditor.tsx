/**
 * Cubic-bezier curve editor: drag the two handles (or focus one and use the arrow keys; Shift
 * moves 10x). Used for Stagger's timing curve and for easing curves.
 */
import type { JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { bezierY, type Bezier } from '../../core/stagger.ts';

interface Props {
  value: Bezier;
  onChange: (b: Bezier) => void;
  /** Allowed y range of the handles (overshoot curves need more than 0..1). */
  yMin?: number;
  yMax?: number;
  /** x positions (0..1) to mark on the curve, e.g. one dot per staggered item. */
  points?: number[];
  xLabel?: string;
  yLabel?: string;
  label: string;
}

const W = 240;
const H = 150;
const PAD = 14;

export function BezierEditor({ value: c, onChange, yMin = 0, yMax = 1, points, xLabel, yLabel, label }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<1 | 2 | 0>(0);
  const pw = W - PAD * 2;
  const ph = H - PAD * 2;
  const px = (x: number) => PAD + x * pw;
  const py = (y: number) => PAD + (1 - (y - yMin) / (yMax - yMin)) * ph;
  const round = (v: number) => Math.round(v * 100) / 100;
  const clampX = (x: number) => Math.max(0, Math.min(1, x));
  const clampY = (y: number) => Math.max(yMin, Math.min(yMax, y));

  const setHandle = (h: 1 | 2, x: number, y: number) => {
    const nx = round(clampX(x));
    const ny = round(clampY(y));
    onChange(h === 1 ? { ...c, x1: nx, y1: ny } : { ...c, x2: nx, y2: ny });
  };

  const fromEvent = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const sy = ((e.clientY - r.top) / r.height) * H;
    return { x: (sx - PAD) / pw, y: yMin + (1 - (sy - PAD) / ph) * (yMax - yMin) };
  };

  const onDown = (h: 1 | 2) => (e: PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    (e.currentTarget as SVGElement).focus();
    setDrag(h);
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const p = fromEvent(e);
    setHandle(drag, p.x, p.y);
  };
  const onKey = (h: 1 | 2) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const x = h === 1 ? c.x1 : c.x2;
    const y = h === 1 ? c.y1 : c.y2;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = step;
    else if (e.key === 'ArrowDown') dy = -step;
    else return;
    e.preventDefault();
    setHandle(h, x + dx, y + dy);
  };

  const curve = `M${px(0)} ${py(0)} C${px(c.x1)} ${py(c.y1)} ${px(c.x2)} ${py(c.y2)} ${px(1)} ${py(1)}`;
  const grid: JSX.Element[] = [];
  for (let i = 1; i < 4; i++) {
    grid.push(<line key={'v' + i} x1={px(i / 4)} x2={px(i / 4)} y1={py(yMin)} y2={py(yMax)} class="bz-grid" />);
  }
  for (let v = Math.ceil(yMin * 4) / 4; v <= yMax + 1e-9; v += 0.25) {
    if (v === 0 || v === 1) continue;
    grid.push(<line key={'h' + v} x1={px(0)} x2={px(1)} y1={py(v)} y2={py(v)} class="bz-grid" />);
  }

  return (
    <div class="bz">
      <svg
        ref={svg}
        class={'bz-svg' + (drag ? ' is-dragging' : '')}
        viewBox={`0 0 ${W} ${H}`}
        role="group"
        aria-label={label}
        onPointerMove={onMove as any}
        onPointerUp={() => setDrag(0)}
        onPointerCancel={() => setDrag(0)}
      >
        <rect x={px(0)} y={py(1)} width={pw} height={py(0) - py(1)} class="bz-area" />
        {grid}
        <line x1={px(0)} y1={py(0)} x2={px(1)} y2={py(1)} class="bz-diag" />
        <line x1={px(0)} y1={py(0)} x2={px(c.x1)} y2={py(c.y1)} class="bz-arm" />
        <line x1={px(1)} y1={py(1)} x2={px(c.x2)} y2={py(c.y2)} class="bz-arm" />
        <path d={curve} class="bz-curve" />
        {(points || []).map((x, i) => (
          <circle key={i} cx={px(x)} cy={py(bezierY(c, x))} r="2.6" class="bz-point" />
        ))}
        <circle cx={px(0)} cy={py(0)} r="2.5" class="bz-end" />
        <circle cx={px(1)} cy={py(1)} r="2.5" class="bz-end" />
        {([1, 2] as const).map((h) => (
          <circle
            key={h}
            cx={px(h === 1 ? c.x1 : c.x2)}
            cy={py(h === 1 ? c.y1 : c.y2)}
            r="5.5"
            class="bz-handle"
            tabIndex={0}
            role="slider"
            aria-label={`Handle ${h}`}
            aria-valuetext={`${h === 1 ? c.x1 : c.x2}, ${h === 1 ? c.y1 : c.y2}`}
            onPointerDown={onDown(h) as any}
            onKeyDown={onKey(h) as any}
          />
        ))}
        {xLabel ? (
          <text x={px(1)} y={H - 3} class="bz-label" text-anchor="end">
            {xLabel} →
          </text>
        ) : null}
        {yLabel ? (
          <text x={4} y={PAD - 4} class="bz-label">
            ↑ {yLabel}
          </text>
        ) : null}
      </svg>
      <div class="bz-values" aria-hidden="true">
        {[c.x1, c.y1, c.x2, c.y2].map((v) => v.toFixed(2)).join(', ')}
      </div>
    </div>
  );
}
