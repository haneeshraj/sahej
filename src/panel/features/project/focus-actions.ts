/**
 * Focus groups in the panel: read the composition's layers and the stored groups from the host,
 * plan the change with core/focus.ts and send back only the layer switches to set, with the
 * updated groups and sessions, in one undoable step.
 */
import { signal } from '@preact/signals';
import type { FocusLayer, FocusSnapshot, LayerChange } from '../../../shared/api/project.ts';
import {
  EMPTY_FOCUS, memberIds, parseFocusData, planFocus, planToggle, planUnfocus, withLayers, type FocusData, type FocusGroup, type FocusMode, type FocusSession,
} from '../../../core/focus.ts';
import { run } from '../../app/actions.ts';
import { call, HostCallError } from '../../host/client.ts';
import { notify } from '../../state/toasts.ts';
import { confirm, prompt } from '../../ui/Dialog.tsx';
import { focusConfig } from './config.ts';

/** The last read of the active composition (the Focus page shows it). */
export const focusSnap = signal<FocusSnapshot | null>(null);
export const focusData = signal<FocusData>(EMPTY_FOCUS);

const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);

export const MODE_LABEL: { [m in FocusMode]: string } = { comp: 'viewer', timeline: 'timeline', both: 'viewer and timeline' };

/** Label colors offered to new groups, in order (After Effects label numbers). */
export const LABEL_ORDER = [9, 10, 14, 12, 3, 5, 11, 8, 2, 13, 4, 15, 6, 7, 16, 1];

export async function loadFocus(quiet = false): Promise<FocusSnapshot | null> {
  try {
    const r = await call('focus.load', {});
    focusSnap.value = r.data;
    focusData.value = parseFocusData(r.data.data);
    return r.data;
  } catch (e) {
    focusSnap.value = null;
    if (!quiet) notify('warning', e instanceof HostCallError ? e.message : String((e as Error).message || e));
    return null;
  }
}

export function groupsIn(d: FocusData, comp: number): FocusGroup[] {
  return d.groups.filter((g) => g.comp === comp);
}

export function sessionIn(d: FocusData, comp: number): FocusSession | null {
  for (const s of d.sessions) if (s.comp === comp) return s;
  return null;
}

export function chosenIn(comp: number): string[] {
  return focusConfig.value.chosen[String(comp)] || [];
}

export function choose(comp: number, ids: string[]): void {
  focusConfig.value = { ...focusConfig.value, chosen: { ...focusConfig.value.chosen, [String(comp)]: ids } };
}

export function toggleChosen(comp: number, id: string): void {
  const now = chosenIn(comp);
  choose(comp, now.indexOf(id) >= 0 ? now.filter((x) => x !== id) : [...now, id]);
}

function newId(): string {
  return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function selectedIds(layers: FocusLayer[]): number[] {
  return layers.filter((l) => l.selected).map((l) => l.id);
}

/**
 * The groups a tile acts on: those chosen on the Focus page, else the only group, else (unless
 * `chosenOnly`) the groups holding a selected layer.
 */
function targets(snap: FocusSnapshot, d: FocusData, chosenOnly = false): FocusGroup[] {
  const comp = (snap.comp as { id: number }).id;
  const here = groupsIn(d, comp);
  const chosen = chosenIn(comp);
  const picked = here.filter((g) => chosen.indexOf(g.id) >= 0);
  if (picked.length) return picked;
  if (here.length === 1) return here;
  if (chosenOnly) return [];
  const sel = new Set(selectedIds(snap.layers));
  return here.filter((g) => g.layers.some((id) => sel.has(id)));
}

const names = (groups: FocusGroup[]) => groups.map((g) => '“' + g.name + '”').join(', ');

/** Fresh state for an action, or null (with a message) when there is no composition. */
async function begin(): Promise<{ snap: FocusSnapshot; comp: number; data: FocusData } | null> {
  const snap = await loadFocus();
  if (!snap) return null;
  if (!snap.comp) {
    notify('warning', 'Open a composition first.');
    return null;
  }
  return { snap, comp: snap.comp.id, data: focusData.value };
}

async function commit(label: string, changes: LayerChange[], o: { hideShy?: boolean | null; select?: number[] | null; data?: FocusData | null; summary?: string } = {}) {
  const res = await run(
    'focus.set',
    { changes, hideShy: o.hideShy === undefined ? null : o.hideShy, select: o.select === undefined ? null : o.select, data: o.data ? JSON.stringify(o.data) : null, label },
    { label: 'focus', quiet: true },
  );
  if (res && o.summary) notify('success', o.summary);
  await loadFocus(true);
  return res;
}

function noGroup(): void {
  notify('warning', 'Choose a group on the Focus Groups page, or select one of its layers.');
}

// ---- Groups -------------------------------------------------------------------------------------

export async function createGroup(focusAfter = false): Promise<FocusGroup | null> {
  const s = await begin();
  if (!s) return null;
  const sel = selectedIds(s.snap.layers);
  if (!sel.length) {
    notify('warning', 'Select the layers for the new group.');
    return null;
  }
  const here = groupsIn(s.data, s.comp);
  const name = await prompt({ title: 'New focus group', message: `A group of the ${plural(sel.length, 'selected layer')}.`, value: 'Group ' + (here.length + 1), confirmLabel: 'Create' });
  if (name === null) return null;
  const used = new Set(here.map((g) => g.label));
  const g: FocusGroup = { id: newId(), name: name.trim() || 'Group ' + (here.length + 1), label: LABEL_ORDER.find((l) => !used.has(l)) || 9, comp: s.comp, layers: sel };
  choose(s.comp, [g.id]);
  await commit('New Focus Group', [], { data: { ...s.data, groups: [...s.data.groups, g] }, summary: `Made “${g.name}” with ${plural(sel.length, 'layer')}.` });
  if (focusAfter) await focus(focusConfig.value.mode);
  return g;
}

/** Add the selected layers to the chosen group(s), or take them out of the groups they are in. */
export async function editMembers(add: boolean): Promise<void> {
  const s = await begin();
  if (!s) return;
  const sel = selectedIds(s.snap.layers);
  if (!sel.length) {
    notify('warning', add ? 'Select the layers to add.' : 'Select the layers to take out of their group.');
    return;
  }
  const groups = targets(s.snap, s.data, add);
  if (!groups.length) return noGroup();
  const ids = new Set(groups.map((g) => g.id));
  const data = { ...s.data, groups: s.data.groups.map((g) => (ids.has(g.id) ? withLayers(g, sel, add) : g)) };
  await commit(add ? 'Add to Focus Group' : 'Remove from Focus Group', [], {
    data,
    summary: add ? `Added ${plural(sel.length, 'layer')} to ${names(groups)}.` : `Took ${plural(sel.length, 'layer')} out of ${names(groups)}.`,
  });
}

export async function renameGroup(id: string): Promise<void> {
  const s = await begin();
  if (!s) return;
  const g = s.data.groups.find((x) => x.id === id);
  if (!g) return;
  const name = await prompt({ title: 'Rename group', value: g.name, confirmLabel: 'Rename' });
  if (name === null || !name.trim() || name.trim() === g.name) return;
  await commit('Rename Focus Group', [], { data: { ...s.data, groups: s.data.groups.map((x) => (x.id === id ? { ...x, name: name.trim() } : x)) } });
}

export async function setGroupLabel(id: string, label: number): Promise<void> {
  const s = await begin();
  if (!s) return;
  await commit('Focus Group Color', [], { data: { ...s.data, groups: s.data.groups.map((x) => (x.id === id ? { ...x, label } : x)) } });
}

export async function deleteGroup(id: string): Promise<void> {
  const s = await begin();
  if (!s) return;
  const g = s.data.groups.find((x) => x.id === id);
  if (!g) return;
  const ok = await confirm({ title: 'Delete group', message: `Delete “${g.name}”? Its layers stay as they are.`, confirmLabel: 'Delete', danger: true });
  if (!ok) return;
  choose(s.comp, chosenIn(s.comp).filter((x) => x !== id));
  await commit('Delete Focus Group', [], { data: { ...s.data, groups: s.data.groups.filter((x) => x.id !== id) }, summary: `Deleted “${g.name}”.` });
}

// ---- Focus ----------------------------------------------------------------------------------------

/** Isolate the chosen groups; with no group yet, the selection becomes one first. */
export async function focus(mode: FocusMode): Promise<void> {
  let s = await begin();
  if (!s) return;
  let groups = targets(s.snap, s.data);
  if (!groups.length && !groupsIn(s.data, s.comp).length && selectedIds(s.snap.layers).length) {
    const g = await createGroup(false);
    if (!g) return;
    s = await begin();
    if (!s) return;
    groups = groupsIn(s.data, s.comp).filter((x) => x.id === g.id);
  }
  if (!groups.length) return noGroup();
  const ids = groups.map((g) => g.id);
  const members = memberIds(groups, ids, s.snap.layers);
  if (!members.size) {
    notify('warning', `${names(groups)} has no layers left in this composition.`);
    return;
  }
  const plan = planFocus(s.snap.layers, members, mode, s.comp, ids, (s.snap.comp as { hideShy: boolean }).hideShy, sessionIn(s.data, s.comp));
  const data = { ...s.data, sessions: [...s.data.sessions.filter((x) => x.comp !== s!.comp), plan.session as FocusSession] };
  if (focusConfig.value.mode !== mode) focusConfig.value = { ...focusConfig.value, mode };
  await commit('Focus', plan.changes, { hideShy: plan.hideShy, data, summary: `Focused on ${names(groups)} in the ${MODE_LABEL[mode]}.` });
}

export async function unfocus(): Promise<void> {
  const s = await begin();
  if (!s) return;
  const session = sessionIn(s.data, s.comp);
  if (!session) {
    notify('info', 'Nothing is focused in this composition.');
    return;
  }
  const plan = planUnfocus(s.snap.layers, session);
  const data = { ...s.data, sessions: s.data.sessions.filter((x) => x.comp !== s.comp) };
  await commit('Unfocus', plan.changes, { hideShy: plan.hideShy, data, summary: 'Every layer is back as it was.' });
}

// ---- Group actions --------------------------------------------------------------------------------

const TOGGLE_WORDS: { [k in 'enabled' | 'shy' | 'locked']: [string, string, string] } = {
  enabled: ['Group Visibility', 'Showed', 'Hid'],
  shy: ['Shy Group', 'Made shy:', 'Made not shy:'],
  locked: ['Lock Group', 'Locked', 'Unlocked'],
};

/** Visibility, shy or lock for the group's layers: if any is off, all turn on; else all off. */
export async function toggleGroup(key: 'enabled' | 'shy' | 'locked'): Promise<void> {
  const s = await begin();
  if (!s) return;
  const groups = targets(s.snap, s.data);
  if (!groups.length) return noGroup();
  const members = memberIds(groups, groups.map((g) => g.id), s.snap.layers);
  const t = planToggle(s.snap.layers, members, key);
  const [label, on, off] = TOGGLE_WORDS[key];
  if (!t.changes.length) {
    notify('info', 'Nothing to change.');
    return;
  }
  await commit(label, t.changes, { summary: `${t.on ? on : off} ${names(groups)}.` });
}

/** Select the group's layers; when they are all selected already, deselect them. */
export async function selectGroup(): Promise<void> {
  const s = await begin();
  if (!s) return;
  const groups = targets(s.snap, s.data);
  if (!groups.length) return noGroup();
  const members = memberIds(groups, groups.map((g) => g.id), s.snap.layers);
  const sel = selectedIds(s.snap.layers);
  const all = members.size > 0 && [...members].every((id) => sel.indexOf(id) >= 0);
  const next = all ? sel.filter((id) => !members.has(id)) : [...members];
  await commit('Select Group', [], { select: next, summary: all ? `Deselected ${names(groups)}.` : `Selected ${plural(members.size, 'layer')} of ${names(groups)}.` });
}

/** Grab: the properties selected on one layer get selected on every layer of the group. */
export async function grabGroup(): Promise<void> {
  const s = await begin();
  if (!s) return;
  const groups = targets(s.snap, s.data);
  if (!groups.length) return noGroup();
  const members = memberIds(groups, groups.map((g) => g.id), s.snap.layers);
  await run('project.grab', { layerIds: [...members] }, { label: 'focus.grab' });
}

/** Give the group's layers the group's label color. */
export async function labelGroup(): Promise<void> {
  const s = await begin();
  if (!s) return;
  const groups = targets(s.snap, s.data);
  if (!groups.length) return noGroup();
  const changes: LayerChange[] = [];
  for (const g of groups) for (const id of memberIds([g], [g.id], s.snap.layers)) changes.push({ id, label: g.label });
  await commit('Label Group', changes, { summary: `Colored the layers of ${names(groups)}.` });
}
