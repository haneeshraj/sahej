import type { ComponentChildren, JSX } from 'preact';
import { Icon } from './Icon.tsx';
import type { IconName } from '../icons/icons.ts';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps {
  variant?: Variant;
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  block?: boolean;
  small?: boolean;
  tip?: string;
  onClick?: (e: MouseEvent) => void;
  children?: ComponentChildren;
  type?: 'button' | 'submit';
}

export function Button({ variant = 'secondary', icon, busy, disabled, block, small, tip, onClick, children, type = 'button' }: ButtonProps) {
  return (
    <button
      type={type}
      class={`btn btn-${variant}${block ? ' btn-block' : ''}${small ? ' btn-sm' : ''}${busy ? ' is-busy' : ''}`}
      disabled={disabled || busy}
      data-tip={tip}
      onClick={(e) => onClick?.(e as unknown as MouseEvent)}
    >
      {busy ? <span class="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} /> : null}
      {children ? <span class="btn-label">{children}</span> : null}
    </button>
  );
}

interface IconButtonProps {
  icon: IconName;
  label: string;
  active?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
  onClick?: (e: MouseEvent) => void;
  extraClass?: string;
  tipKeys?: string;
}

/** Square icon-only button; `label` is its accessible name and tooltip. */
export function IconButton({ icon, label, active, disabled, size = 'md', onClick, extraClass, tipKeys }: IconButtonProps) {
  return (
    <button
      type="button"
      class={`icon-btn icon-btn-${size}${active ? ' is-active' : ''}${extraClass ? ' ' + extraClass : ''}`}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      data-tip={label}
      data-tip-keys={tipKeys}
      disabled={disabled}
      onClick={(e) => onClick?.(e as unknown as MouseEvent)}
    >
      <Icon name={icon} />
    </button>
  );
}

export function ButtonRow({ children }: { children: ComponentChildren }) {
  return <div class="btn-row">{children}</div>;
}

export type ClickHandler = JSX.MouseEventHandler<HTMLElement>;
