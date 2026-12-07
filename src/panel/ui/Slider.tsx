import { NumberField } from './NumberField.tsx';

interface Props {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  precision?: number;
  unit?: string;
  label: string;
  disabled?: boolean;
  /** A CSS background for the track (e.g. a hue gradient) instead of the filled bar. */
  track?: string;
  /** Limits for a typed value when it may go past the track (speeds); default: min and max. */
  inputMin?: number;
  inputMax?: number;
}

/** Range slider with a scrubbable value field beside it. */
export function Slider({ value, onChange, min, max, step = 1, precision = 0, unit, label, disabled, track, inputMin, inputMax }: Props) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div class={'slider' + (disabled ? ' is-disabled' : '') + (track ? ' has-track' : '')}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        style={{ '--pct': `${Math.max(0, Math.min(100, pct))}%`, ...(track ? { '--track': track } : {}) }}
        onInput={(e) => onChange(Number((e.currentTarget as HTMLInputElement).value))}
      />
      <NumberField
        value={value}
        onChange={onChange}
        min={inputMin ?? min}
        max={inputMax ?? max}
        step={step}
        precision={precision}
        unit={unit}
        label={label}
        disabled={disabled}
      />
    </div>
  );
}
