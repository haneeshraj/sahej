import { Icon } from './Icon.tsx';
import type { IconName } from '../icons/icons.ts';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  tip?: string;
  disabled?: boolean;
}

interface Props<T extends string> {
  value: T;
  options: SegmentOption<T>[];
  onChange: (v: T) => void;
  /** Accessible group name. */
  label: string;
  iconOnly?: boolean;
  disabled?: boolean;
}

/** One-of-N choice drawn as a joined row of buttons (keyboard: arrows move, like radio buttons). */
export function Segmented<T extends string>({ value, options, onChange, label, iconOnly, disabled }: Props<T>) {
  const move = (dir: number) => {
    const enabled = options.filter((o) => !o.disabled);
    const i = enabled.findIndex((o) => o.value === value);
    const next = enabled[(i + dir + enabled.length) % enabled.length];
    if (next) onChange(next.value);
  };
  return (
    <div
      class={`segmented${iconOnly ? ' segmented-icons' : ''}${disabled ? ' is-disabled' : ''}`}
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          move(1);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      {options.map((o) => (
        <button
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          class={'segment' + (o.value === value ? ' is-on' : '')}
          disabled={disabled || o.disabled}
          data-tip={o.tip || (iconOnly ? o.label : undefined)}
          aria-label={iconOnly ? o.label : undefined}
          onClick={() => onChange(o.value)}
        >
          {o.icon ? <Icon name={o.icon} /> : null}
          {iconOnly ? null : <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}
