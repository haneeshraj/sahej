import { useEffect } from 'preact/hooks';
import { CATEGORIES, category as categoryById, tool as toolById } from './registry.ts';
import { category, pages, searchOpen, showCategory } from './nav.ts';
import { ToolBoard } from './ToolBoard.tsx';
import { Search } from './Search.tsx';
import { Icon } from '../ui/Icon.tsx';
import { TooltipLayer } from '../ui/Tooltip.tsx';
import { Toasts } from '../ui/Toasts.tsx';
import { DialogLayer } from '../ui/Dialog.tsx';
import { context, hostReady } from '../state/context.ts';
import { settings } from '../state/settings.ts';
import { CustomizePage } from '../features/customize/CustomizePage.tsx';

function ContextBar() {
  const c = context.value;
  if (!hostReady.value) return <div class="ctx ctx-warn">After Effects is not answering. Is a modal dialog open?</div>;
  if (!c.hasComp) return <div class="ctx">No composition active</div>;
  const bits: string[] = [];
  if (c.selectedLayers) bits.push(`${c.selectedLayers} layer${c.selectedLayers === 1 ? '' : 's'}`);
  if (c.selectedKeys) bits.push(`${c.selectedKeys} key${c.selectedKeys === 1 ? '' : 's'}`);
  return (
    <div class="ctx">
      <Icon name="composition" size={12} />
      <span class="ctx-name">{c.name}</span>
      {bits.length ? <span class="ctx-sel">{bits.join(' · ')}</span> : <span class="ctx-sel">nothing selected</span>}
    </div>
  );
}

export function App() {
  const cat = categoryById(category.value) || CATEGORIES[1];
  const stack = pages.value;
  const top = stack.length ? toolById(stack[stack.length - 1]) : undefined;
  const Page = top?.page;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchOpen.value = true;
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div class={'app density-' + settings.value.density + ' labels-' + settings.value.labels}>
      <nav class="topbar" aria-label="Categories">
        <span class="brand" aria-label="Sahaj" data-tip="Sahaj — make it effortless">
          <Icon name="sahaj" size={18} />
        </span>
        <div class="tabs" role="tablist">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === cat.id}
              class={'tab' + (c.id === cat.id ? ' is-on' : '')}
              data-tip={c.title}
              aria-label={c.title}
              onClick={() => showCategory(c.id)}
            >
              <Icon name={c.icon} size={16} />
            </button>
          ))}
        </div>
        <button type="button" class="icon-btn icon-btn-md" aria-label="Find a tool" data-tip="Find a tool" data-tip-keys="Ctrl/Cmd+K" onClick={() => (searchOpen.value = true)}>
          <Icon name="search" />
        </button>
      </nav>
      <ContextBar />
      <main class="content">
        {Page ? (
          <Page />
        ) : cat.id === 'customize' ? (
          <CustomizePage />
        ) : (
          <>
            <h1 class="board-title">{cat.title}</h1>
            <ToolBoard cat={cat} />
          </>
        )}
      </main>
      <Toasts />
      {searchOpen.value ? <Search /> : null}
      <DialogLayer />
      <TooltipLayer />
    </div>
  );
}
