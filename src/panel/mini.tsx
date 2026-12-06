/**
 * Sahaj Mini: the user's favourite tools as a slim, dockable bar. It lays itself out in a row
 * or a column to fit the frame it is docked in. Tools with a settings page open it in the main
 * panel; one-click tools run right here with the settings last used in the main panel.
 *
 * The bar is too small for Sahaj's own popovers and dialogs, so it uses native tooltips
 * (title) and asks After Effects for confirmations, and shows results as a status line.
 */
import './styles/sahaj.css';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { followTheme } from './theme.ts';
import { settings } from './state/settings.ts';
import { syncFeatureState } from './state/feature-state.ts';
import { tool as toolById } from './app/registry.ts';
import { modsFrom, type ToolDef } from './app/tools.ts';
import { navigateMain } from './app/nav.ts';
import { running } from './app/actions.ts';
import { Icon } from './ui/Icon.tsx';
import { setNativeDialogs } from './ui/Dialog.tsx';
import { dismiss, toasts } from './state/toasts.ts';

function useVertical(): boolean {
  const measure = () => window.innerHeight > Math.max(64, window.innerWidth * 1.2);
  const [v, setV] = useState(measure());
  useEffect(() => {
    const f = () => setV(measure());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return v;
}

function tipOf(t: ToolDef): string {
  const lines = [t.title, t.description];
  if (t.toggle) lines.push(t.toggle.on() ? 'On: click to turn off.' : 'Off: click to turn on.');
  else if (t.page && !t.run) lines.push('Opens in the Sahaj panel.');
  if (t.hints) lines.push(...t.hints);
  return lines.join('\n');
}

/** Latest notification as a status line over the bar; click to dismiss. */
function Status() {
  const list = toasts.value;
  const t = list[list.length - 1];
  if (!t) return null;
  const icon = t.kind === 'success' ? 'success' : t.kind === 'error' ? 'error' : t.kind === 'warning' ? 'warning' : 'info';
  return (
    <button type="button" class={'mini-status toast-' + t.kind} title={t.detail ? t.text + '\n' + t.detail : t.text} onClick={() => dismiss(t.id)}>
      <Icon name={icon} size={14} />
      <span>{t.text}</span>
    </button>
  );
}

function Mini() {
  const s = settings.value;
  const vertical = useVertical();
  const tools = s.favorites.map((id) => toolById(id)).filter((t): t is ToolDef => !!t);
  const busy = running.value;

  const activate = (t: ToolDef, e: MouseEvent) => {
    if (t.toggle) t.toggle.set(!t.toggle.on());
    else if (t.run && !(e.ctrlKey && t.page)) t.run(modsFrom(e));
    else if (t.page) navigateMain({ tool: t.id });
  };

  return (
    <div class={'mini' + (vertical ? ' is-vertical' : '') + (s.mini.labels ? ' has-labels' : '')}>
      <button type="button" class="mini-tool mini-brand" title="Open Sahaj" aria-label="Open Sahaj" onClick={() => navigateMain({})}>
        <Icon name="sahaj" size={16} />
      </button>
      <span class="mini-sep" aria-hidden="true" />
      {tools.length ? (
        <div class="mini-tools" role="toolbar" aria-label="Favorite tools">
          {tools.map((t) => (
            <button
              key={t.id}
              type="button"
              class={'mini-tool' + (busy === t.id || busy === t.id.split('.')[0] ? ' is-busy' : '') + (t.toggle && t.toggle.on() ? ' is-on' : '')}
              aria-pressed={t.toggle ? t.toggle.on() : undefined}
              title={tipOf(t)}
              aria-label={t.title}
              onClick={(e) => activate(t, e as unknown as MouseEvent)}
            >
              <Icon name={t.icon} size={16} />
              {s.mini.labels ? <span class="mini-label">{t.title}</span> : null}
            </button>
          ))}
        </div>
      ) : (
        <button type="button" class="mini-empty" onClick={() => navigateMain({ category: 'customize' })} title="Open Customize in the Sahaj panel">
          Star tools in Sahaj to put them here.
        </button>
      )}
      <Status />
    </div>
  );
}

followTheme();
syncFeatureState();
setNativeDialogs();
render(<Mini />, document.getElementById('app')!);
