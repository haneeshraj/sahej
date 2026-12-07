/** Organize pages: sort the project, batch rename and trash effects or expressions. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { validRegExp } from '../../../core/rename.ts';
import { Page, Section, Field, Note, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Toggle, Check } from '../../ui/Toggle.tsx';
import { Button } from '../../ui/Button.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { running } from '../../app/actions.ts';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { isExpanded, setExpanded } from '../../state/settings.ts';
import { normalizeRename, normalizeSort, RENAME_DEFAULTS, renameConfig, renamePresets, RENAME_TAGS, SORT_DEFAULTS, SORT_KINDS, sortConfig, sortPresets, trashConfig, type RenameConfig } from './config.ts';

/** Tags shown before "more": the ones most patterns use. */
const COMMON_TAGS = ['[name]', '[index]', '[index:2]', '[text]', '[comp]', '[upper]'];
import { previewRename, runRename, runSort, runTrash } from './actions.ts';

function TextField({ value, onInput, label, placeholder, mono }: { value: string; onInput: (v: string) => void; label: string; placeholder?: string; mono?: boolean }) {
  return (
    <input
      class={'text-input' + (mono ? ' text-mono' : '')}
      value={value}
      aria-label={label}
      placeholder={placeholder}
      spellcheck={false}
      onInput={(e) => onInput((e.target as HTMLInputElement).value)}
    />
  );
}

// ---- Sort -------------------------------------------------------------------------------------------

export function SortPage() {
  const c = sortConfig.value;
  const set = (patch: Partial<typeof c>) => (sortConfig.value = { ...c, ...patch });
  const busy = running.value === 'project.sort' || running.value === 'project.sort.preview';
  // Folded: each folder name, the scope and the exceptions.
  const changed = SORT_KINDS.filter((k) => c.folders[k.key] !== SORT_DEFAULTS.folders[k.key]).length + changedCount(c, SORT_DEFAULTS, ['selectedFolder', 'ignore']);
  return (
    <Page
      title="Sort Project"
      icon="sort"
      footer={
        <>
          <Button icon="eye" busy={running.value === 'project.sort.preview'} disabled={busy} onClick={() => runSort(true)} tip="Count what would move, without changing anything">
            Preview
          </Button>
          <Button variant="primary" icon="sort" block busy={running.value === 'project.sort'} disabled={busy} onClick={() => runSort(false)}>
            Sort project
          </Button>
        </>
      }
    >
      <PresetBar store={sortPresets} value={c} onLoad={(p) => (sortConfig.value = normalizeSort(p))} noun="folder layout" />
      <ContextLine>
        {c.selectedFolder ? 'Sorts the folder selected in the Project panel.' : 'Puts every item of the project in a folder for its kind.'}
        <HelpTip text="Sahaj's own palette composition stays where it is." />
      </ContextLine>
      <Section>
        <Toggle checked={c.labels} onChange={(labels) => set({ labels })} label="Label items by kind" hint="Moved items and new folders get After Effects' default label color for their kind." />
        <Toggle checked={c.removeEmpty} onChange={(removeEmpty) => set({ removeEmpty })} label="Delete emptied folders" hint="Otherwise folders the sort leaves empty move into the Old folder." />
        <Toggle checked={c.removeUnused} onChange={(removeUnused) => set({ removeUnused })} label="Delete unused footage" hint="Footage no composition uses. Preview first: you can undo it, but only right away." />
      </Section>
      <More id="project.sort" label="Folders and exceptions" changed={changed}>
        <Section title="Folders" aside={<span class="muted">“/” makes subfolders</span>}>
          {SORT_KINDS.map((k) => (
            <Field key={k.key} label={k.label} hint={k.hint + (k.key === 'old' ? '' : ' Leave empty to leave them where they are.')}>
              <TextField value={c.folders[k.key]} label={k.label + ' folder'} placeholder="(leave in place)" onInput={(v) => set({ folders: { ...c.folders, [k.key]: v } })} />
            </Field>
          ))}
        </Section>
        <Toggle checked={c.selectedFolder} onChange={(selectedFolder) => set({ selectedFolder })} label="Only inside the selected folder" hint="Sorts the folder selected in the Project panel instead of the whole project." />
        <Field label="Leave alone" hint="Names to skip, separated by commas; * matches anything (render*, _ref). A skipped folder keeps everything inside it." stacked>
          <TextField value={c.ignore} label="Names to leave alone" placeholder="render*, _ref" onInput={(ignore) => set({ ignore })} />
        </Field>
      </More>
    </Page>
  );
}

// ---- Rename -----------------------------------------------------------------------------------------

/** The live preview of a rename, fetched from After Effects (a dry run) as the settings change. */
function RenamePreview({ c }: { c: RenameConfig }) {
  const ctx = context.value;
  const [rows, setRows] = useState<{ from: string; to: string }[] | string | null>(null);
  const key = JSON.stringify(c) + '|' + ctx.name + '|' + ctx.selectedLayers + '|' + ctx.time;
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const r = await previewRename();
      if (live) setRows(r);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key]);
  if (rows === null) return null;
  if (typeof rows === 'string') return <Note>{rows}</Note>;
  const changed = rows.filter((r) => r.from !== r.to).length;
  return (
    <Section title="Preview" aside={<span class="muted">{changed ? `${changed} of ${rows.length} change` : 'nothing changes'}</span>}>
      <div class="list rename-preview" role="list">
        {rows.map((r, i) => (
          <div key={i} class={'list-row' + (r.from === r.to ? ' is-dim' : '')} role="listitem">
            <span class="list-label" title={r.from}>
              {r.from}
            </span>
            <span class="rename-arrow" aria-hidden="true">
              →
            </span>
            <span class="list-label rename-to" title={r.to}>
              {r.to.trim() ? r.to : <em class="muted">(empty: kept)</em>}
            </span>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function RenamePage() {
  const c = renameConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<RenameConfig>) => (renameConfig.value = { ...c, ...patch });
  const input = useRef<HTMLInputElement>(null);
  const badRegex = c.mode === 'replace' && c.regex && !!c.find && !validRegExp(c.find);
  const insert = (tag: string) => {
    const el = input.current;
    if (!el) {
      set({ pattern: c.pattern + tag });
      return;
    }
    const a = el.selectionStart ?? c.pattern.length;
    const b = el.selectionEnd ?? a;
    set({ pattern: c.pattern.slice(0, a) + tag + c.pattern.slice(b) });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + tag.length, a + tag.length);
    });
  };
  const ready = c.target === 'items' || ctx.selectedLayers > 0;
  const allTags = isExpanded('rename-tags');
  return (
    <Page
      title="Rename"
      icon="rename"
      footer={
        <Button variant="primary" icon="rename" block busy={running.value === 'project.rename'} disabled={badRegex || (c.mode === 'replace' && !c.find)} onClick={() => runRename()}>
          Rename
        </Button>
      }
    >
      <Segmented
        label="What to rename"
        value={c.target}
        onChange={(target) => set({ target })}
        options={[
          { value: 'layers', label: 'Layers', icon: 'layers' },
          { value: 'items', label: 'Project items', icon: 'folder' },
        ]}
      />
      <ContextLine ok={ready}>
        {c.target === 'layers'
          ? ctx.selectedLayers
            ? `${ctx.selectedLayers} selected layer${ctx.selectedLayers === 1 ? '' : 's'}, numbered in the order you picked them.`
            : 'Select layers, in the order to number them.'
          : 'The items selected in the Project panel.'}
      </ContextLine>
      <Segmented
        label="How"
        value={c.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: 'pattern', label: 'Pattern' },
          { value: 'replace', label: 'Find & replace' },
        ]}
      />
      {c.mode === 'pattern' ? (
        <>
          <PresetBar store={renamePresets} value={c} onLoad={(p) => (renameConfig.value = normalizeRename({ ...p, target: c.target, fixExpressions: c.fixExpressions }))} noun="pattern" compare={(a, b) => a.pattern === b.pattern} />
          <Field label="Pattern" stacked hint="Click a tag to insert it. Index modifiers combine: [index:3=0<] pads to 3 digits, starts at 0 and counts down; # numbers in timeline order.">
            <input
              ref={input}
              class="text-input text-mono"
              value={c.pattern}
              aria-label="Name pattern"
              spellcheck={false}
              onInput={(e) => set({ pattern: (e.target as HTMLInputElement).value })}
            />
          </Field>
          <div class="chip-row" role="group" aria-label="Insert a tag">
            {RENAME_TAGS.filter((t) => allTags || COMMON_TAGS.indexOf(t.tag) >= 0).map((t) => (
              <button key={t.tag} type="button" class="chip chip-mono" data-tip={t.tip} onClick={() => insert(t.tag)}>
                {t.tag}
              </button>
            ))}
            <button type="button" class="chip chip-more" aria-expanded={allTags} onClick={() => setExpanded('rename-tags', !allTags)}>
              {allTags ? 'Fewer' : `+${RENAME_TAGS.length - COMMON_TAGS.length} more`}
            </button>
          </div>
        </>
      ) : (
        <>
          <Field label="Find" stacked>
            <TextField value={c.find} label="Find" mono={c.regex} onInput={(find) => set({ find })} />
          </Field>
          <Field label="Replace with" stacked>
            <TextField value={c.replace} label="Replace with" mono={c.regex} placeholder="(remove)" onInput={(replace) => set({ replace })} />
          </Field>
          <div class="check-row">
            <Check checked={c.matchCase} onChange={(matchCase) => set({ matchCase })} label="Match case" />
            <Check checked={c.regex} onChange={(regex) => set({ regex })} label="Regular expression" hint="$1, $2… in the replacement insert the groups." />
          </div>
          {badRegex ? <Note kind="warning">That is not a valid regular expression yet.</Note> : null}
        </>
      )}
      {badRegex ? null : <RenamePreview c={c} />}
      <More id="project.rename" changed={changedCount(c, RENAME_DEFAULTS, ['fixExpressions'])}>
        <Toggle
          checked={c.fixExpressions}
          onChange={(fixExpressions) => set({ fixExpressions })}
          label="Update expressions"
          hint="Expressions that name a renamed layer, composition or footage item follow the new name."
        />
      </More>
    </Page>
  );
}

// ---- Trash ------------------------------------------------------------------------------------------

export function TrashPage() {
  const c = trashConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<typeof c>) => (trashConfig.value = { ...c, ...patch });
  const nothing = c.effects === 'none' && c.expressions === 'none';
  return (
    <Page
      title="Trash"
      icon="trash"
      footer={
        <Button variant="danger" icon="trash" block busy={running.value === 'project.trash'} disabled={nothing || !ctx.selectedLayers} onClick={() => runTrash()}>
          Remove…
        </Button>
      }
    >
      <ContextLine ok={ctx.selectedLayers > 0}>
        {ctx.selectedLayers ? `From ${ctx.selectedLayers} selected layer${ctx.selectedLayers === 1 ? '' : 's'}.` : 'Select the layers to clean up.'}
        <HelpTip text="Sahaj counts first and asks before removing anything. One undo brings it all back." />
      </ContextLine>
      <Field label="Effects" stacked>
        <Segmented
          label="Effects to remove"
          value={c.effects}
          onChange={(effects) => set({ effects })}
          options={[
            { value: 'none', label: 'Keep' },
            { value: 'disabled', label: 'Switched off', tip: 'Effects whose fx switch is off' },
            { value: 'all', label: 'All' },
          ]}
        />
      </Field>
      <Field label="Expressions" stacked>
        <Segmented
          label="Expressions to remove"
          value={c.expressions}
          onChange={(expressions) => set({ expressions })}
          options={[
            { value: 'none', label: 'Keep' },
            { value: 'linked', label: 'Links', tip: 'Expressions that read other layers, effects or compositions (pick-whip links)' },
            { value: 'all', label: 'All' },
          ]}
        />
      </Field>
      <Toggle checked={c.bake} onChange={(bake) => set({ bake })} disabled={c.expressions === 'none'} label="Keep the current values" hint="Each property keeps the value its expression shows now, instead of going back to the value underneath." />
    </Page>
  );
}
