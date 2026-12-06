import { useRef, useState } from 'preact/hooks';
import type { ToolDef } from './tools.ts';
import { modsFrom } from './tools.ts';
import { Icon } from '../ui/Icon.tsx';
import { Menu, type MenuItem } from '../ui/Popover.tsx';
import { isFavorite, settings, toggleFavorite, toggleHidden } from '../state/settings.ts';
import { openPage } from './nav.ts';
import { running } from './actions.ts';

/** Run a tool the way a click does: actions run, page-only tools open their page. */
export function activate(t: ToolDef, e?: MouseEvent | KeyboardEvent): void {
  if (t.toggle) t.toggle.set(!t.toggle.on());
  else if (t.run) t.run(e ? modsFrom(e) : { alt: false, shift: false, ctrl: false });
  else if (t.page) openPage(t.id);
}

interface Props {
  tool: ToolDef;
  compact?: boolean;
}

export function ToolTile({ tool: t, compact }: Props) {
  const [menu, setMenu] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const fav = isFavorite(t.id);
  const hidden = settings.value.hidden.indexOf(t.id) >= 0;
  const busy = running.value === t.id || (t.page && running.value === t.id.split('.')[0]);
  const items: MenuItem[] = [
    ...(t.run && t.page ? [{ id: 'page', label: 'Open settings', icon: 'chevron-right' as const }] : []),
    { id: 'fav', label: fav ? 'Remove from Favorites' : 'Add to Favorites', icon: fav ? 'star-filled' : 'star' },
    { id: 'hide', label: hidden ? 'Show in this category' : 'Hide from this category', icon: hidden ? 'eye' : 'eye-off' },
  ];
  const on = t.toggle ? t.toggle.on() : undefined;
  const tip = t.description + (on === undefined ? '' : on ? ' (On)' : ' (Off)');
  const keys = t.hints && t.hints.length ? t.hints.join('|') : undefined;

  return (
    <div
      ref={anchor}
      class={'tile' + (compact ? ' tile-compact' : '') + (t.page && !t.run ? ' tile-page' : '') + (busy ? ' is-busy' : '') + (on ? ' is-on' : '') + (t.toggle ? ' tile-toggle' : '')}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu(true);
      }}
    >
      <button
        type="button"
        class="tile-main"
        data-tip={tip}
        data-tip-keys={keys}
        aria-label={t.title}
        aria-pressed={on}
        onClick={(e) => activate(t, e as unknown as MouseEvent)}
      >
        <span class="tile-icon">
          <Icon name={t.icon} size={18} />
        </span>
        {compact ? null : <span class="tile-title">{t.title}</span>}
        {t.page && !t.run && !compact ? <Icon name="chevron-right" size={12} class="tile-chevron" /> : null}
        {t.toggle && !compact ? <span class={'tile-switch' + (on ? ' is-on' : '')} aria-hidden="true" /> : null}
      </button>
      {compact ? null : (
      <button
        type="button"
        class={'tile-star' + (fav ? ' is-on' : '')}
        aria-label={fav ? 'Remove from Favorites' : 'Add to Favorites'}
        aria-pressed={fav}
        onClick={() => toggleFavorite(t.id)}
      >
        <Icon name={fav ? 'star-filled' : 'star'} size={11} />
      </button>
      )}
      {t.run && t.page && !compact ? (
        <button type="button" class="tile-more" aria-label={t.title + ' settings'} data-tip="Settings" onClick={() => openPage(t.id)}>
          <Icon name="chevron-right" size={12} />
        </button>
      ) : null}
      <Menu
        anchor={anchor.current}
        open={menu}
        onClose={() => setMenu(false)}
        items={items}
        align="start"
        label={t.title}
        onSelect={(id) => {
          if (id === 'page') openPage(t.id);
          else if (id === 'fav') toggleFavorite(t.id);
          else if (id === 'hide') toggleHidden(t.id);
        }}
      />
    </div>
  );
}
