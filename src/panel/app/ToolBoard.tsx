import type { Category, ToolDef } from './tools.ts';
import { toolsIn, tool as toolById } from './registry.ts';
import { ToolTile } from './ToolTile.tsx';
import { foldSection } from './fold.ts';
import { isExpanded, setExpanded, settings } from '../state/settings.ts';
import { EmptyState } from '../ui/Layout.tsx';
import { Icon } from '../ui/Icon.tsx';

/**
 * A category's tools in the user's order (tools they have not placed keep registry order, after
 * the placed ones), optionally without the ones they hid.
 */
export function orderedTools(cat: Category, withoutHidden: boolean): ToolDef[] {
  const s = settings.value;
  const list = toolsIn(cat.id).filter((t) => !withoutHidden || s.hidden.indexOf(t.id) < 0);
  const custom = s.order[cat.id] || [];
  const pos = (t: ToolDef) => {
    const i = custom.indexOf(t.id);
    return i < 0 ? 1000 + list.indexOf(t) : i;
  };
  return [...list].sort((a, b) => pos(a) - pos(b));
}

/** The last tile of a section with secondary tools: shows them, or folds them away again. */
function FoldTile({ open, count, section, compact }: { open: boolean; count: number; section: string; compact: boolean }) {
  const key = 'tools:' + section;
  const tip = open ? 'Show fewer tools' : `Show ${count} more tool${count === 1 ? '' : 's'}`;
  return (
    <div class={'tile tile-fold' + (compact ? ' tile-compact' : '')}>
      <button type="button" class="tile-main" aria-expanded={open} aria-label={tip} data-tip={tip} onClick={() => setExpanded(key, !open)}>
        <span class="tile-icon">
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={compact ? 18 : 14} />
        </span>
        {compact ? null : <span class="tile-title">{open ? 'Fewer' : `${count} more`}</span>}
      </button>
    </div>
  );
}

/** A category's tools, grouped into its sections. */
export function ToolBoard({ cat }: { cat: Category }) {
  const s = settings.value;
  const compact = s.labels === 'never';
  if (cat.id === 'favorites') {
    const favs = s.favorites.map(toolById).filter((t): t is ToolDef => !!t);
    if (!favs.length) {
      return (
        <EmptyState icon="star" title="No favorites yet">
          Hover a tool and click its star to keep it here and in Sahaj Mini.
        </EmptyState>
      );
    }
    return (
      <div class="board">
        <div class={'tiles' + (compact ? ' tiles-compact' : '')}>
          {favs.map((t) => (
            <ToolTile key={t.id} tool={t} compact={compact} />
          ))}
        </div>
      </div>
    );
  }
  const all = orderedTools(cat, true);
  if (!all.length) {
    return (
      <EmptyState icon={cat.icon} title={cat.title}>
        Every tool in this category is hidden. Show them again in Customize.
      </EmptyState>
    );
  }
  const sections = [...cat.sections, ...all.map((t) => t.section).filter((x, i, a) => cat.sections.indexOf(x) < 0 && a.indexOf(x) === i)];
  return (
    <div class="board">
      {sections.map((sec) => {
        const list = all.filter((t) => t.section === sec);
        if (!list.length) return null;
        const foldKey = cat.id + '/' + sec;
        const open = isExpanded('tools:' + foldKey);
        const { shown, folded } = foldSection(list, open);
        return (
          <div class="board-section" key={sec}>
            <div class="board-section-title">{sec}</div>
            <div class={'tiles' + (compact ? ' tiles-compact' : '')}>
              {shown.map((t) => (
                <ToolTile key={t.id} tool={t} compact={compact} />
              ))}
              {folded ? <FoldTile open={open} count={folded} section={foldKey} compact={compact} /> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
