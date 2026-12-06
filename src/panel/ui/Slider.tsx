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
}

/** Range slider with a scrubbable value field beside it. */
export function Slider({ value, onChange, min, max, step = 1, precision = 0, unit, label, disabled }: Props) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div class={'slider' + (disabled ? ' is-disabled' : '')}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        style={{ '--pct': `${Math.max(0, Math.min(100, pct))}%` }}
        onInput={(e) => onChange(Number((e.currentTarget as HTMLInputElement).value))}
      />
      <NumberField value={value} onChange={onChange} min={min} max={max} step={step} precision={precision} unit={unit} label={label} disabled={disabled} />
    </div>
  );
}
