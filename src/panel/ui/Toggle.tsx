import type { ComponentChildren } from 'preact';

interface Props {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ComponentChildren;
  hint?: string;
  disabled?: boolean;
}

/** On/off switch with its label (the whole row is clickable). */
export function Toggle({ checked, onChange, label, hint, disabled }: Props) {
  return (
    <label class={'toggle' + (disabled ? ' is-disabled' : '')} data-tip={hint}>
      <span class="toggle-label">{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)}
      />
      <span class="toggle-track" aria-hidden="true">
        <span class="toggle-thumb" />
      </span>
    </label>
  );
}

/** Compact checkbox for dense option lists. */
export function Check({ checked, onChange, label, hint, disabled }: Props) {
  return (
    <label class={'check' + (disabled ? ' is-disabled' : '')} data-tip={hint}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)} />
      <span class="check-box" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="12" height="12">
          <path d="M3.5 8.5 6.5 11.5l6-7" />
        </svg>
      </span>
      <span class="check-label">{label}</span>
    </label>
  );
}
