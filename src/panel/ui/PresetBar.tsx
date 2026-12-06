/**
 * The same preset control on every feature that has presets: pick a built-in or saved preset,
 * then save, overwrite, rename, delete, import or export from its menu.
 */
import { useRef, useState } from 'preact/hooks';
import type { PresetStore } from '../state/presets.ts';
import { Menu, Popover, type MenuItem } from './Popover.tsx';
import { Icon } from './Icon.tsx';
import { confirm, prompt } from './Dialog.tsx';
import { notify } from '../state/toasts.ts';

interface Props<T> {
  store: PresetStore<T>;
  value: T;
  onLoad: (data: T) => void;
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function PresetBar<T>({ store, value, onLoad }: Props<T>) {
  const [listOpen, setListOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const listBtn = useRef<HTMLButtonElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const all = store.all.value;
  const cur = all.find((p) => p.id === store.current.value);
  const modified = !!cur && !same(cur.data, value);
  const builtIns = all.filter((p) => p.builtIn);
  const users = all.filter((p) => !p.builtIn);

  const load = (id: string) => {
    const p = all.find((x) => x.id === id);
    if (!p) return;
    store.current.value = p.id;
    onLoad(JSON.parse(JSON.stringify(p.data)) as T);
    setListOpen(false);
  };

  const items: MenuItem[] = [
    { id: 'save', label: 'Save as new preset…', icon: 'save' },
    { id: 'overwrite', label: cur && !cur.builtIn ? `Update “${cur.name}”` : 'Update preset', icon: 'refresh', disabled: !cur || cur.builtIn || !modified },
    { id: 'rename', label: 'Rename…', icon: 'edit', disabled: !cur || cur.builtIn },
    { id: 'delete', label: 'Delete', icon: 'trash', danger: true, disabled: !cur || cur.builtIn },
    { id: 'import', label: 'Import presets…', icon: 'import', separatorBefore: true },
    { id: 'export', label: 'Export my presets…', icon: 'export', disabled: users.length === 0 },
  ];

  const onMenu = async (id: string) => {
    if (id === 'save') {
      const name = await prompt({ title: 'Save preset', message: 'Name this configuration.', value: cur && modified ? cur.name + ' copy' : 'My preset' });
      if (name) {
        const p = store.save(name, JSON.parse(JSON.stringify(value)) as T);
        notify('success', `Saved preset “${p.name}”.`);
      }
    } else if (id === 'overwrite' && cur) {
      store.overwrite(cur.id, JSON.parse(JSON.stringify(value)) as T);
      notify('success', `Updated “${cur.name}”.`);
    } else if (id === 'rename' && cur) {
      const name = await prompt({ title: 'Rename preset', value: cur.name, confirmLabel: 'Rename' });
      if (name) store.rename(cur.id, name);
    } else if (id === 'delete' && cur) {
      if (await confirm({ title: `Delete “${cur.name}”?`, message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })) {
        store.remove(cur.id);
        notify('info', `Deleted “${cur.name}”.`);
      }
    } else if (id === 'import') {
      const n = store.importFrom();
      if (n > 0) notify('success', `Imported ${n} preset${n === 1 ? '' : 's'}.`);
      else if (n < 0) notify('warning', 'That file is not a Sahaj preset file for this tool.');
    } else if (id === 'export') {
      if (store.exportTo()) notify('success', 'Presets exported.');
    }
  };

  return (
    <div class="preset-bar">
      <button
        ref={listBtn}
        type="button"
        class="preset-current"
        aria-haspopup="listbox"
        aria-expanded={listOpen}
        data-tip="Presets"
        onClick={() => setListOpen(!listOpen)}
      >
        <Icon name="presets" size={14} />
        <span class="preset-name">{cur ? cur.name : 'Presets'}</span>
        {modified ? <span class="preset-dirty" aria-label="modified" data-tip="Changed since loaded" /> : null}
        <Icon name="chevron-down" size={12} />
      </button>
      <button ref={menuBtn} type="button" class="icon-btn icon-btn-sm" aria-label="Preset actions" data-tip="Preset actions" onClick={() => setMenuOpen(!menuOpen)}>
        <Icon name="more" />
      </button>
      <Popover anchor={listBtn.current} open={listOpen} onClose={() => setListOpen(false)} minWidth={190} role="presentation">
        <div class="listbox" role="listbox" aria-label="Presets">
          {builtIns.length ? <div class="listbox-group">Built-in</div> : null}
          {builtIns.map((p) => (
            <button type="button" role="option" aria-selected={p.id === store.current.value} class={'listbox-item' + (p.id === store.current.value ? ' is-selected' : '')} onClick={() => load(p.id)}>
              <span class="listbox-label">{p.name}</span>
              {p.group ? <span class="listbox-hint">{p.group}</span> : null}
            </button>
          ))}
          <div class="listbox-group">My presets</div>
          {users.length ? (
            users.map((p) => (
              <button type="button" role="option" aria-selected={p.id === store.current.value} class={'listbox-item' + (p.id === store.current.value ? ' is-selected' : '')} onClick={() => load(p.id)}>
                <span class="listbox-label">{p.name}</span>
              </button>
            ))
          ) : (
            <div class="listbox-empty">Save the current settings from the {'⋯'} menu.</div>
          )}
        </div>
      </Popover>
      <Menu anchor={menuBtn.current} open={menuOpen} onClose={() => setMenuOpen(false)} items={items} onSelect={onMenu} label="Preset actions" />
    </div>
  );
}
