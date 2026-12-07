/**
 * Customize: how the panel looks and opens, favourites (which also fill Sahaj Mini), which tools
 * each category shows and in what order, the user's own scripts, and a one-file backup.
 */
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Section, Field, Note } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Select, type SelectOption } from '../../ui/Select.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Button, ButtonRow, IconButton } from '../../ui/Button.tsx';
import { Icon } from '../../ui/Icon.tsx';
import { Menu, Popover, type MenuItem } from '../../ui/Popover.tsx';
import { ReorderList, moveItem } from '../../ui/ReorderList.tsx';
import { confirm, prompt } from '../../ui/Dialog.tsx';
import {
  DEFAULT_SETTINGS,
  isFavorite,
  normalize,
  settings,
  toggleFavorite,
  toggleHidden,
  updateSettings,
  type Settings,
  type UserScript,
} from '../../state/settings.ts';
import { CATEGORIES, allTools, category as categoryById, tool as toolById } from '../../app/registry.ts';
import { orderedTools } from '../../app/ToolBoard.tsx';
import type { Category, ToolDef } from '../../app/tools.ts';
import { addScriptFromDisk, fileName, removeScript, runUserScript, scriptToolId, updateScript } from './scripts.ts';
import { call } from '../../host/client.ts';
import { inCep, openExtension } from '../../host/cep.ts';
import { notify } from '../../state/toasts.ts';
import { exportAllPresets, importAllPresets } from '../../state/presets.ts';
import { pickOpenFile, pickSaveFile, readExternal, writeExternal } from '../../state/storage.ts';
import { isIconName, type IconName } from '../../icons/icons.ts';

type Tab = 'workspace' | 'favorites' | 'tools' | 'scripts';
const tab = signal<Tab>('workspace');

export const MINI_PANEL_ID = 'dev.sahaj.ae.mini';

// ---------------------------------------------------------------------------------------------
// Workspace

interface Backup {
  format: 'sahaj-backup';
  version: 1;
  created: string;
  settings: Settings;
  presets: { [feature: string]: { name: string; data: unknown }[] };
}

function exportBackup(): void {
  const path = pickSaveFile('Export Sahaj settings', ['json'], 'sahaj-settings.json');
  if (!path) return;
  const out: Backup = { format: 'sahaj-backup', version: 1, created: new Date().toISOString(), settings: settings.value, presets: exportAllPresets() };
  if (writeExternal(path, JSON.stringify(out, null, 2))) notify('success', `Settings exported to ${fileName(path)}.`);
  else notify('error', 'Could not write the file. Choose a folder you can save to.');
}

async function importBackup(): Promise<void> {
  const path = pickOpenFile('Import Sahaj settings', ['json']);
  if (!path) return;
  const text = readExternal(path);
  let data: Partial<Backup> | null = null;
  try {
    data = text ? (JSON.parse(text) as Partial<Backup>) : null;
  } catch {
    data = null;
  }
  if (!data || data.format !== 'sahaj-backup' || !data.settings) {
    notify('warning', `${fileName(path)} is not a Sahaj settings file.`);
    return;
  }
  const ok = await confirm({
    title: 'Import settings?',
    message: 'Your favorites, layout and script list are replaced by the ones in the file. Presets in the file are added to yours.',
    confirmLabel: 'Import',
  });
  if (!ok) return;
  settings.value = normalize(data.settings);
  const n = importAllPresets(data.presets);
  notify('success', `Settings imported${n ? `, with ${n} preset${n === 1 ? '' : 's'}` : ''}.`);
}

async function resetWorkspace(): Promise<void> {
  const ok = await confirm({
    title: 'Reset Sahaj?',
    message: 'Favorites, hidden tools, tool order and display options go back to their defaults. Your scripts and presets are kept.',
    confirmLabel: 'Reset',
    danger: true,
  });
  if (!ok) return;
  settings.value = { ...DEFAULT_SETTINGS, scripts: settings.value.scripts, lastCategory: 'customize' };
  notify('success', 'Sahaj is back to its defaults.');
}

function About() {
  const [info, setInfo] = useState('');
  useEffect(() => {
    call('core.info', {})
      .then((r) => setInfo(`Sahaj ${r.data.version} · After Effects ${r.data.appVersion}`))
      .catch(() => setInfo(`Sahaj ${__SAHAJ_VERSION__}`));
  }, []);
  return (
    <p class="about">
      {info || `Sahaj ${__SAHAJ_VERSION__}`}
      <br />
      By Haneesh Raj Banisetti · Open source, MIT License
    </p>
  );
}

function WorkspaceTab() {
  const s = settings.value;
  const homeOptions: SelectOption<string>[] = [
    { value: 'last', label: 'Where I left off' },
    ...CATEGORIES.filter((c) => c.id !== 'customize').map((c) => ({ value: c.id, label: c.title, icon: c.icon })),
  ];
  return (
    <>
      <Section title="Panel">
        <Field label="Open on" hint="What the panel shows when After Effects starts.">
          <Select label="Open on" value={s.homepage} options={homeOptions} onChange={(v) => updateSettings({ homepage: v })} />
        </Field>
        <Field label="Tool names" hint="Auto shows names when the panel is wide enough and icons alone when it is narrow.">
          <Segmented
            label="Tool names"
            value={s.labels}
            onChange={(v) => updateSettings({ labels: v })}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'always', label: 'Always' },
              { value: 'never', label: 'Icons' },
            ]}
          />
        </Field>
        <Field label="Density">
          <Segmented
            label="Density"
            value={s.density}
            onChange={(v) => updateSettings({ density: v })}
            options={[
              { value: 'comfortable', label: 'Comfortable' },
              { value: 'compact', label: 'Compact' },
            ]}
          />
        </Field>
        <Field label="Time in" hint="Unit for offsets, intervals and durations everywhere in Sahaj.">
          <Segmented
            label="Time unit"
            value={s.timeUnit}
            onChange={(v) => updateSettings({ timeUnit: v })}
            options={[
              { value: 'frames', label: 'Frames' },
              { value: 'seconds', label: 'Seconds' },
            ]}
          />
        </Field>
        <Toggle checked={s.tooltips} onChange={(v) => updateSettings({ tooltips: v })} label="Show tooltips" hint="Hover help on buttons and settings. The info marks always explain themselves." />
        <Toggle
          checked={s.confirmDestructive}
          onChange={(v) => updateSettings({ confirmDestructive: v })}
          label="Ask before deleting things"
          hint="Trash, and Sort or Decompose when they are set to delete project items, ask first."
        />
      </Section>
      <Section title="Backup" help="One file with your settings, favorites, script list and presets: move it to another computer or keep it safe.">
        <ButtonRow>
          <Button icon="export" onClick={exportBackup}>
            Export…
          </Button>
          <Button icon="import" onClick={importBackup}>
            Import…
          </Button>
          <Button variant="ghost" icon="refresh" onClick={resetWorkspace}>
            Reset…
          </Button>
        </ButtonRow>
      </Section>
      <About />
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Favorites

function FavoritesTab() {
  const s = settings.value;
  const favs = s.favorites.map((id) => toolById(id)).filter((t): t is ToolDef => !!t);
  const unknown = s.favorites.filter((id) => !toolById(id));
  const addOptions: SelectOption<string>[] = allTools()
    .filter((t) => s.favorites.indexOf(t.id) < 0)
    .map((t) => ({ value: t.id, label: t.title, icon: t.icon, group: categoryById(t.category)?.title }));
  return (
    <>
      <Section title="Favorites" help="Favorites fill the Favorites tab and Sahaj Mini, in this order. Drag to reorder.">
        <ReorderList
          items={favs}
          keyOf={(t) => t.id}
          label="Favorites"
          empty="No favorites yet. Add tools below, or click the star on any tool."
          onMove={(from, to) => updateSettings({ favorites: [...moveItem(favs.map((t) => t.id), from, to), ...unknown] })}
          render={(t) => (
            <>
              <Icon name={t.icon} />
              <span class="list-label">
                {t.title}
                <span class="list-sub"> · {categoryById(t.category)?.title}</span>
              </span>
              <span class="list-actions">
                <IconButton size="sm" icon="close" label="Remove from Favorites" onClick={() => toggleFavorite(t.id)} />
              </span>
            </>
          )}
        />
        {addOptions.length ? (
          <Select label="Add a tool to Favorites" value="" placeholder="Add a tool…" options={addOptions} onChange={(id) => updateSettings({ favorites: [...s.favorites, id] })} />
        ) : null}
      </Section>
      <Section title="Sahaj Mini" help="Also under Window › Extensions › Sahaj Mini. Dock it as a slim bar beside the timeline: it lays itself out horizontally or vertically to fit.">
        <Toggle checked={s.mini.labels} onChange={(v) => updateSettings({ mini: { ...s.mini, labels: v } })} label="Show tool names in Sahaj Mini" />
        <ButtonRow>
          <Button icon="favorites" onClick={() => openExtension(MINI_PANEL_ID)} disabled={!inCep} tip={inCep ? undefined : 'Available inside After Effects'}>
            Open Sahaj Mini
          </Button>
        </ButtonRow>
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Tools

function CategoryTools({ cat }: { cat: Category }) {
  const s = settings.value;
  const list = orderedTools(cat, false);
  if (!list.length) return null;
  const hiddenHere = list.filter((t) => s.hidden.indexOf(t.id) >= 0).length;
  const custom = !!(s.order[cat.id] && s.order[cat.id].length) || hiddenHere > 0;
  const reset = () => {
    const order = { ...s.order };
    delete order[cat.id];
    updateSettings({ order, hidden: s.hidden.filter((id) => !list.some((t) => t.id === id)) });
  };
  return (
    <Section
      title={cat.title + (hiddenHere ? ` · ${hiddenHere} hidden` : '')}
      collapsible
      defaultOpen={false}
      aside={
        custom ? (
          <button type="button" class="link-btn" onClick={reset}>
            Reset
          </button>
        ) : null
      }
    >
      <ReorderList
        items={list}
        keyOf={(t) => t.id}
        label={cat.title + ' tools'}
        rowClass={(t) => (s.hidden.indexOf(t.id) >= 0 ? 'is-dim' : '')}
        onMove={(from, to) => updateSettings({ order: { ...s.order, [cat.id]: moveItem(list.map((t) => t.id), from, to) } })}
        render={(t) => {
          const hidden = s.hidden.indexOf(t.id) >= 0;
          return (
            <>
              <Icon name={t.icon} />
              <span class="list-label">{t.title}</span>
              <IconButton size="sm" icon={hidden ? 'eye-off' : 'eye'} label={hidden ? `Show ${t.title}` : `Hide ${t.title}`} onClick={() => toggleHidden(t.id)} />
            </>
          );
        }}
      />
    </Section>
  );
}

function ToolsTab() {
  return (
    <>
      <Note>Hide the tools you never use and drag the rest into your order. Hidden tools still come up in search (Ctrl/Cmd+K).</Note>
      {CATEGORIES.filter((c) => c.id !== 'favorites' && c.id !== 'customize').map((c) => (
        <CategoryTools key={c.id} cat={c} />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Scripts

const SCRIPT_ICONS = [
  'script', 'sahaj', 'play', 'star', 'gear', 'folder', 'layers', 'composition', 'keyframe', 'marker', 'ease', 'speed-graph',
  'palette', 'swatch', 'anchor', 'grids', 'align-hcenter', 'distribute-h', 'timeline', 'trim-comp', 'duplicate', 'precompose', 'rename', 'sort',
  'clean', 'dice', 'link', 'eye', 'lock', 'label', 'select', 'crop', 'export', 'import', 'save', 'refresh',
].filter(isIconName) as IconName[];

function IconPicker({ anchor, open, value, onPick, onClose }: { anchor: HTMLElement | null; open: boolean; value: string; onPick: (i: IconName) => void; onClose: () => void }) {
  return (
    <Popover anchor={anchor} open={open} onClose={onClose} align="end" role="listbox" label="Choose an icon">
      <div class="icon-grid">
        {SCRIPT_ICONS.map((i) => (
          <button
            key={i}
            type="button"
            role="option"
            aria-selected={i === value}
            aria-label={i}
            class={i === value ? 'is-on' : ''}
            onClick={() => {
              onPick(i);
              onClose();
            }}
          >
            <Icon name={i} />
          </button>
        ))}
      </div>
    </Popover>
  );
}

function ScriptRow({ script: x, missing }: { script: UserScript; missing: boolean }) {
  const [menu, setMenu] = useState(false);
  const [picker, setPicker] = useState(false);
  const more = useRef<HTMLSpanElement>(null);
  const fav = isFavorite(scriptToolId(x));
  const items: MenuItem[] = [
    { id: 'run', label: 'Run', icon: 'play', disabled: missing },
    { id: 'rename', label: 'Rename…', icon: 'edit' },
    { id: 'icon', label: 'Change icon…', icon: isIconName(x.icon) ? x.icon : 'script' },
    { id: 'locate', label: missing ? 'Locate the file…' : 'Use another file…', icon: 'folder' },
    { id: 'undo', label: 'Run as one undo step', checked: x.undo, separatorBefore: true },
    { id: 'fav', label: fav ? 'Remove from Favorites' : 'Add to Favorites', icon: fav ? 'star-filled' : 'star' },
    { id: 'remove', label: 'Remove from Sahaj', icon: 'trash', danger: true, separatorBefore: true },
  ];
  const onSelect = async (id: string) => {
    if (id === 'run') runUserScript(x);
    else if (id === 'rename') {
      const name = await prompt({ title: 'Rename script', value: x.name, confirmLabel: 'Rename' });
      if (name) updateScript(x.id, { name });
    } else if (id === 'icon') setPicker(true);
    else if (id === 'locate') {
      const path = pickOpenFile('Locate ' + x.name, ['jsx', 'jsxbin', 'js']);
      if (path) updateScript(x.id, { path });
    } else if (id === 'undo') updateScript(x.id, { undo: !x.undo });
    else if (id === 'fav') toggleFavorite(scriptToolId(x));
    else if (id === 'remove') {
      const ok = await confirm({ title: `Remove ${x.name}?`, message: 'The script file itself is not deleted.', confirmLabel: 'Remove', danger: true });
      if (ok) removeScript(x.id);
    }
  };
  return (
    <>
      <Icon name={isIconName(x.icon) ? x.icon : 'script'} />
      <span class="list-label" title={x.path}>
        {x.name}
        {missing ? <span class="list-missing"> · file not found</span> : <span class="list-sub"> · {fileName(x.path)}</span>}
      </span>
      <IconButton size="sm" icon="play" label={`Run ${x.name}`} disabled={missing} onClick={() => runUserScript(x)} />
      <span ref={more}>
        <IconButton size="sm" icon="more" label="Script options" onClick={() => setMenu(!menu)} />
      </span>
      <Menu anchor={more.current} open={menu} onClose={() => setMenu(false)} items={items} onSelect={onSelect} label={x.name} />
      <IconPicker anchor={more.current} open={picker} value={x.icon} onPick={(i) => updateScript(x.id, { icon: i })} onClose={() => setPicker(false)} />
    </>
  );
}

function ScriptsTab() {
  const s = settings.value;
  const [missing, setMissing] = useState<{ [id: string]: boolean }>({});
  useEffect(() => {
    if (!s.scripts.length || !inCep) return;
    call('scripts.check', { paths: s.scripts.map((x) => x.path) })
      .then((r) => {
        const m: { [id: string]: boolean } = {};
        s.scripts.forEach((x, i) => {
          if (!r.data.exists[i]) m[x.id] = true;
        });
        setMissing(m);
      })
      .catch(() => undefined);
  }, [s.scripts]);
  return (
    <>
      <Section title="Your scripts" help="Add your own .jsx or .jsxbin scripts. Each one becomes a tool: run it here, find it in search, or add it to Favorites and Sahaj Mini.">
        <ReorderList
          items={s.scripts}
          keyOf={(x) => x.id}
          label="Scripts"
          empty="No scripts yet."
          onMove={(from, to) => updateSettings({ scripts: moveItem(s.scripts, from, to) })}
          render={(x) => <ScriptRow script={x} missing={!!missing[x.id]} />}
        />
        <ButtonRow>
          <Button
            icon="plus"
            onClick={() => {
              const added = addScriptFromDisk();
              if (added) notify('success', `Added ${added.name}.`);
            }}
          >
            Add script…
          </Button>
        </ButtonRow>
      </Section>
      <Note kind="warning">Scripts run inside After Effects with full access to your project and files. Only add scripts you trust.</Note>
    </>
  );
}

// ---------------------------------------------------------------------------------------------

export function CustomizePage() {
  return (
    <div class="customize">
      <h1 class="board-title">Customize</h1>
      <div class="customize-tabs">
        <Segmented
          label="Customize"
          value={tab.value}
          onChange={(v) => (tab.value = v)}
          options={[
            { value: 'workspace', label: 'Panel' },
            { value: 'favorites', label: 'Favorites' },
            { value: 'tools', label: 'Tools' },
            { value: 'scripts', label: 'Scripts' },
          ]}
        />
      </div>
      <div class="customize-body">
        {tab.value === 'workspace' ? <WorkspaceTab /> : tab.value === 'favorites' ? <FavoritesTab /> : tab.value === 'tools' ? <ToolsTab /> : <ScriptsTab />}
      </div>
    </div>
  );
}
