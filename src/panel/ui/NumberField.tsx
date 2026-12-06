import { useRef, useState } from 'preact/hooks';
import { settings } from '../state/settings.ts';
import { context } from '../state/context.ts';

interface Props {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Decimal places shown. */
  precision?: number;
  unit?: string;
  label?: string;
  disabled?: boolean;
  /** Pixels of drag per step (lower = faster scrub). */
  dragScale?: number;
  wide?: boolean;
}

function clamp(v: number, min?: number, max?: number): number {
  if (min !== undefined && v < min) return min;
  if (max !== undefined && v > max) return max;
  return v;
}

/**
 * Number input that scrubs like After Effects' values: drag left/right to change it (Shift = 10x,
 * Ctrl/Cmd = fine), click to type, arrow keys step, Enter or blur commits, Escape cancels.
 */
export function NumberField({ value, onChange, min, max, step = 1, precision = 0, unit, label, disabled, dragScale = 4, wide }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null);

  const fmt = (v: number) => (precision > 0 ? v.toFixed(precision).replace(/\.?0+$/, '') : String(Math.round(v)));
  const commit = (raw: string) => {
    // Allow simple arithmetic ("12*2", "30+5") the way AE's fields do.
    const clean = raw.replace(/[^0-9+\-*/.() ]/g, '');
    let v = Number(clean);
    if (!isFinite(v) && /^[0-9+\-*/.() ]+$/.test(clean)) {
      try {
        // eslint-disable-next-line no-new-func
        v = Number(Function('"use strict";return (' + clean + ')')());
      } catch {
        v = NaN;
      }
    }
    if (isFinite(v)) onChange(clamp(precision > 0 ? Number(v.toFixed(precision)) : Math.round(v), min, max));
    setEditing(false);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (disabled || editing || e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, start: value, moved: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 3) return;
    d.moved = true;
    const mult = e.shiftKey ? 10 : e.ctrlKey || e.metaKey ? 0.1 : 1;
    const next = d.start + Math.round(dx / dragScale) * step * mult;
    onChange(clamp(Number(next.toFixed(Math.max(precision, mult < 1 ? precision + 1 : precision))), min, max));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved && !disabled) {
      setText(fmt(value));
      setEditing(true);
    }
  };

  return (
    <span class={'num' + (disabled ? ' is-disabled' : '') + (wide ? ' num-wide' : '')}>
      {editing ? (
        <input
          class="num-input"
          value={text}
          aria-label={label}
          ref={(el) => {
            if (el && el !== document.activeElement) {
              el.focus();
              el.select();
            }
          }}
          onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)}
          onBlur={(e) => commit((e.currentTarget as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit((e.currentTarget as HTMLInputElement).value);
            else if (e.key === 'Escape') setEditing(false);
          }}
        />
      ) : (
        <span
          class="num-value"
          role="spinbutton"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          onPointerDown={onPointerDown as any}
          onPointerMove={onPointerMove as any}
          onPointerUp={onPointerUp}
          onKeyDown={(e) => {
            if (disabled) return;
            const mult = e.shiftKey ? 10 : 1;
            if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
              e.preventDefault();
              onChange(clamp(value + step * mult, min, max));
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
              e.preventDefault();
              onChange(clamp(value - step * mult, min, max));
            } else if (e.key === 'Enter') {
              setText(fmt(value));
              setEditing(true);
            }
          }}
        >
          {fmt(value)}
        </span>
      )}
      {unit ? <span class="num-unit">{unit}</span> : null}
    </span>
  );
}

/**
 * A duration stored in frames, shown in the user's preferred unit (Settings > Time unit),
 * converted with the active comp's frame rate.
 */
export function TimeField({ frames, onChange, min, max, label, disabled, allowFractional }: {
  frames: number;
  onChange: (frames: number) => void;
  min?: number;
  max?: number;
  label?: string;
  disabled?: boolean;
  allowFractional?: boolean;
}) {
  const unit = settings.value.timeUnit;
  const fps = context.value.frameRate || 30;
  if (unit === 'seconds') {
    return (
      <NumberField
        value={Math.round((frames / fps) * 1000) / 1000}
        onChange={(s) => onChange(allowFractional ? s * fps : Math.round(s * fps))}
        min={min !== undefined ? min / fps : undefined}
        max={max !== undefined ? max / fps : undefined}
        step={0.01}
        precision={3}
        unit="s"
        label={label}
        disabled={disabled}
        dragScale={3}
      />
    );
  }
  return (
    <NumberField
      value={frames}
      onChange={onChange}
      min={min}
      max={max}
      step={1}
      precision={allowFractional ? 2 : 0}
      unit="f"
      label={label}
      disabled={disabled}
    />
  );
}
