/** Focus Groups page: the composition's groups, focusing them, and acting on their layers. */
import { useEffect } from 'preact/hooks';
import { Page, Section, Note, ContextLine, EmptyState } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { running } from '../../app/actions.ts';
import { context } from '../../state/context.ts';
import type { FocusMode } from '../../../core/focus.ts';
import { focusConfig, LABEL_COLORS } from './config.ts';
import {
  chosenIn, createGroup, deleteGroup, editMembers, focus, focusData, focusSnap, grabGroup, groupsIn, LABEL_ORDER, labelGroup, loadFocus, MODE_LABEL,
  renameGroup, selectGroup, sessionIn, setGroupLabel, toggleChosen, toggleGroup, unfocus,
} from './focus-actions.ts';

const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);

const MODES: { value: FocusMode; label: string; tip: string }[] = [
  { value: 'comp', label: 'Viewer', tip: 'Switch off the other layers’ video' },
  { value: 'timeline', label: 'Timeline', tip: 'Make the other layers shy and hide shy layers' },
  { value: 'both', label: 'Both', tip: 'Viewer and timeline' },
];

function nextLabel(label: number): number {
  const i = LABEL_ORDER.indexOf(label);
  return LABEL_ORDER[(i + 1) % LABEL_ORDER.length];
}

export function FocusPage() {
  const ctx = context.value;
  const snap = focusSnap.value;
  const data = focusData.value;
  const mode = focusConfig.value.mode;
  useEffect(() => {
    loadFocus(true);
  }, [ctx.name, ctx.hasComp, ctx.selectedLayers]);
  if (!snap || !snap.comp) {
    return (
      <Page title="Focus Groups" icon="focus">
        <EmptyState icon="focus" title="Open a composition">
          Focus groups are sets of layers you can isolate in the viewer, the timeline or both, then bring everything back exactly as it was.
        </EmptyState>
      </Page>
    );
  }
  const comp = snap.comp.id;
  const groups = groupsIn(data, comp);
  const chosen = chosenIn(comp);
  const session = sessionIn(data, comp);
  const present = new Set(snap.layers.map((l) => l.id));
  const selected = snap.layers.filter((l) => l.selected).length;
  const focusedNames = session ? groups.filter((g) => session.groups.indexOf(g.id) >= 0).map((g) => g.name) : [];
  const busy = running.value === 'focus' || running.value === 'focus.grab';
  return (
    <Page
      title="Focus Groups"
      icon="focus"
      footer={
        session ? (
          <Button variant="primary" icon="eye" block busy={running.value === 'focus'} onClick={() => unfocus()}>
            Unfocus
          </Button>
        ) : (
          <Button variant="primary" icon="focus" block busy={running.value === 'focus'} disabled={!groups.length && !selected} onClick={() => focus(mode)}>
            Focus {chosen.length > 1 ? plural(chosen.length, 'group') : ''}
          </Button>
        )
      }
    >
      <ContextLine ok={!session}>
        {session ? `Focused on ${focusedNames.join(', ') || 'a group'} in the ${MODE_LABEL[session.mode]}.` : `“${snap.comp.name}”: ${plural(groups.length, 'group')}${selected ? `, ${plural(selected, 'selected layer')}` : ''}.`}
      </ContextLine>
      <Segmented label="Focus in" value={mode} options={MODES} onChange={(m) => (focusConfig.value = { ...focusConfig.value, mode: m })} />
      <Section title="Groups" aside={groups.length > 1 ? <span class="muted">Tick groups to act on them together</span> : null}>
        {groups.length ? (
          <div class="list" role="list" aria-label="Focus groups">
            {groups.map((g) => {
              const on = chosen.indexOf(g.id) >= 0;
              const here = g.layers.filter((id) => present.has(id)).length;
              const missing = g.layers.length - here;
              const focused = !!session && session.groups.indexOf(g.id) >= 0;
              return (
                <div key={g.id} class={'list-row focus-row' + (on ? ' is-chosen' : '')} role="listitem">
                  <input type="checkbox" class="focus-check" checked={on} aria-label={`Choose ${g.name}`} onChange={() => toggleChosen(comp, g.id)} />
                  <button
                    type="button"
                    class="label-dot"
                    style={{ background: LABEL_COLORS[g.label] || 'transparent' }}
                    aria-label={`${g.name} color: change`}
                    data-tip="Group color (click for the next one)"
                    disabled={busy}
                    onClick={() => setGroupLabel(g.id, nextLabel(g.label))}
                  />
                  <span class="list-label" title={g.name}>
                    {g.name}
                    <span class="list-sub">
                      {' '}
                      · {plural(here, 'layer')}
                      {missing ? ` (${missing} deleted)` : ''}
                    </span>
                    {focused ? <span class="pill">focused</span> : null}
                  </span>
                  <span class="list-actions">
                    <IconButton size="sm" icon="edit" label={`Rename ${g.name}`} disabled={busy} onClick={() => renameGroup(g.id)} />
                    <IconButton size="sm" icon="trash" label={`Delete ${g.name}`} disabled={busy} onClick={() => deleteGroup(g.id)} />
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div class="list">
            <div class="list-empty">No groups in this composition yet. Select some layers and make one.</div>
          </div>
        )}
        <div class="button-grid">
          <Button icon="group" small disabled={busy || !selected} onClick={() => createGroup(false)} tip="A new group of the selected layers">
            New group
          </Button>
          <Button icon="group-add" small disabled={busy || !selected || !groups.length} onClick={() => editMembers(true)} tip="Add the selected layers to the chosen group">
            Add
          </Button>
          <Button icon="group-remove" small disabled={busy || !selected || !groups.length} onClick={() => editMembers(false)} tip="Take the selected layers out of their groups">
            Remove
          </Button>
        </div>
      </Section>
      <Section title="Group layers">
        <div class="icon-row" role="group" aria-label="Act on the group's layers">
          <IconButton icon="select" label="Select the group's layers (again: deselect)" disabled={busy || !groups.length} onClick={() => selectGroup()} />
          <IconButton icon="eye" label="Show or hide the group's layers" disabled={busy || !groups.length} onClick={() => toggleGroup('enabled')} />
          <IconButton icon="shy" label="Make the group's layers shy, or not" disabled={busy || !groups.length} onClick={() => toggleGroup('shy')} />
          <IconButton icon="lock" label="Lock or unlock the group's layers" disabled={busy || !groups.length} onClick={() => toggleGroup('locked')} />
          <IconButton icon="label" label="Give the group's layers the group color" disabled={busy || !groups.length} onClick={() => labelGroup()} />
          <IconButton icon="grab" label="Select the properties selected on one layer on every layer of the group" disabled={busy || !groups.length} onClick={() => grabGroup()} />
        </div>
        <Note>With nothing ticked, these act on the groups of the selected layers (or on the only group).</Note>
      </Section>
      <Note>Focus remembers what it changed and Unfocus puts back exactly that, even after saving and reopening the project. Groups are stored in the project file.</Note>
    </Page>
  );
}
