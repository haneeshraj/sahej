/** Page structure: header, scrolling body, sections, labelled rows and a sticky action footer. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Icon } from './Icon.tsx';
import type { IconName } from '../icons/icons.ts';
import { back } from '../app/nav.ts';

interface PageProps {
  title: string;
  icon: IconName;
  /** Right side of the header (preset bar, help...). */
  actions?: ComponentChildren;
  /** Sticky footer with the primary action(s). */
  footer?: ComponentChildren;
  children: ComponentChildren;
  /** Sub-navigation under the header (e.g. Stagger's Settings | Graph). */
  tabs?: ComponentChildren;
}

export function Page({ title, icon, actions, footer, children, tabs }: PageProps) {
  return (
    <section class="page" aria-label={title}>
      <header class="page-header">
        <button type="button" class="page-back" onClick={back} aria-label="Back to tools" data-tip="Back">
          <Icon name="back" />
        </button>
        <span class="page-icon" aria-hidden="true">
          <Icon name={icon} />
        </span>
        <h1 class="page-title">{title}</h1>
        <div class="page-actions">{actions}</div>
      </header>
      {tabs ? <div class="page-tabs">{tabs}</div> : null}
      <div class="page-body">{children}</div>
      {footer ? <footer class="page-footer">{footer}</footer> : null}
    </section>
  );
}

interface SectionProps {
  title?: string;
  children: ComponentChildren;
  collapsible?: boolean;
  defaultOpen?: boolean;
  aside?: ComponentChildren;
}

export function Section({ title, children, collapsible, defaultOpen = true, aside }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div class={'section' + (open ? '' : ' is-collapsed')}>
      {title ? (
        <div class="section-head">
          {collapsible ? (
            <button type="button" class="section-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
              <Icon name={open ? 'chevron-down' : 'chevron-right'} size={12} />
              <span>{title}</span>
            </button>
          ) : (
            <span class="section-title">{title}</span>
          )}
          {aside ? <span class="section-aside">{aside}</span> : null}
        </div>
      ) : null}
      {open ? <div class="section-body">{children}</div> : null}
    </div>
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  children: ComponentChildren;
  /** Stack the control under the label (wide controls). */
  stacked?: boolean;
  disabled?: boolean;
}

export function Field({ label, hint, children, stacked, disabled }: FieldProps) {
  return (
    <div class={'field' + (stacked ? ' field-stacked' : '') + (disabled ? ' is-disabled' : '')}>
      <span class="field-label" data-tip={hint}>
        {label}
      </span>
      <div class="field-control">{children}</div>
    </div>
  );
}

/** Muted explanatory text under a control group. */
export function Note({ children, kind = 'info' }: { children: ComponentChildren; kind?: 'info' | 'warning' }) {
  return (
    <p class={'note note-' + kind}>
      <Icon name={kind === 'warning' ? 'warning' : 'info'} size={12} />
      <span>{children}</span>
    </p>
  );
}

/** Context line: what the tool will act on, e.g. "2 keyframes on 1 property · 5 composition markers". */
export function ContextLine({ children, ok = true }: { children: ComponentChildren; ok?: boolean }) {
  return <div class={'context-line' + (ok ? '' : ' is-missing')}>{children}</div>;
}

export function EmptyState({ icon, title, children }: { icon: IconName; title: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <span class="empty-icon">
        <Icon name={icon} size={24} />
      </span>
      <strong>{title}</strong>
      {children ? <p>{children}</p> : null}
    </div>
  );
}
