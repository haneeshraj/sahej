import { useEffect, useRef, useState } from 'preact/hooks';
import { searchTools, category as categoryById } from './registry.ts';
import { searchOpen, goToTool } from './nav.ts';
import { Icon } from '../ui/Icon.tsx';
import type { ToolDef } from './tools.ts';
import { modsFrom } from './tools.ts';

/** Quick finder over every tool (Ctrl/Cmd+K or the search button). Enter runs or opens. */
export function Search() {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = searchTools(q);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const close = () => {
    searchOpen.value = false;
  };
  const pick = (t: ToolDef, e?: KeyboardEvent | MouseEvent) => {
    close();
    if (t.run && !(e && (e as KeyboardEvent).key === 'Enter' && t.page && e.ctrlKey)) t.run(e ? modsFrom(e) : { alt: false, shift: false, ctrl: false });
    else if (t.page) goToTool(t.category, t.id);
  };

  return (
    <div class="search-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div class="search" role="dialog" aria-label="Find a tool">
        <div class="search-field">
          <Icon name="search" size={14} />
          <input
            ref={input}
            value={q}
            placeholder="Find a tool…"
            aria-label="Find a tool"
            onInput={(e) => {
              setQ((e.currentTarget as HTMLInputElement).value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSel(Math.min(sel + 1, results.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSel(Math.max(sel - 1, 0));
              } else if (e.key === 'Enter' && results[sel]) pick(results[sel], e as unknown as KeyboardEvent);
            }}
          />
        </div>
        <div class="search-results" role="listbox">
          {q && !results.length ? <div class="search-empty">No tool matches “{q}”.</div> : null}
          {results.map((t, i) => (
            <button
              type="button"
              role="option"
              aria-selected={i === sel}
              class={'search-item' + (i === sel ? ' is-active' : '')}
              onMouseEnter={() => setSel(i)}
              onClick={(e) => pick(t, e as unknown as MouseEvent)}
            >
              <Icon name={t.icon} size={16} />
              <span class="search-title">{t.title}</span>
              <span class="search-where">{categoryById(t.category)?.title}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
