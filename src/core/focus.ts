/**
 * Focus groups: named sets of layers in a composition, and isolating them. The panel plans every
 * change here (pure functions, unit tested) and the host only applies layer switches, so the
 * rules live in one place. Stored in the project (XMP), so groups travel with the .aep file.
 */

import type { FocusLayer, LayerChange } from '../shared/api/project.ts';

export type { FocusLayer, LayerChange };

export type FocusMode = 'comp' | 'timeline' | 'both';

export interface FocusGroup {
  id: string;
  name: string;
  /** Label color index (1-16; 0 = none). */
  label: number;
  /** Composition item id. */
  comp: number;
  /** Layer ids. */
  layers: number[];
}

export interface SavedState {
  id: number;
  enabled: boolean;
  shy: boolean;
}

export interface FocusSession {
  comp: number;
  mode: FocusMode;
  groups: string[];
  /** The composition's "hide shy layers" switch before focusing. */
  hideShy: boolean;
  /** Layers focus changed, as they were. */
  saved: SavedState[];
}

export interface FocusData {
  version: 1;
  groups: FocusGroup[];
  sessions: FocusSession[];
}

export interface FocusPlan {
  changes: LayerChange[];
  hideShy: boolean | null;
  session: FocusSession | null;
}

export const EMPTY_FOCUS: FocusData = { version: 1, groups: [], sessions: [] };

const isNum = (v: unknown) => typeof v === 'number' && isFinite(v);

/** Read stored focus data, dropping anything malformed. */
export function parseFocusData(raw: string): FocusData {
  if (!raw) return { version: 1, groups: [], sessions: [] };
  let d: unknown;
  try {
    d = JSON.parse(raw);
  } catch {
    return { version: 1, groups: [], sessions: [] };
  }
  const o = (d || {}) as Partial<FocusData>;
  const groups: FocusGroup[] = [];
  for (const g of Array.isArray(o.groups) ? o.groups : []) {
    if (!g || typeof g.id !== 'string' || !isNum(g.comp)) continue;
    groups.push({
      id: g.id,
      name: String(g.name || 'Group'),
      label: isNum(g.label) ? Math.max(0, Math.min(16, Math.round(g.label))) : 0,
      comp: g.comp,
      layers: Array.isArray(g.layers) ? g.layers.filter(isNum) : [],
    });
  }
  const sessions: FocusSession[] = [];
  for (const s of Array.isArray(o.sessions) ? o.sessions : []) {
    if (!s || !isNum(s.comp)) continue;
    sessions.push({
      comp: s.comp,
      mode: s.mode === 'comp' || s.mode === 'timeline' ? s.mode : 'both',
      groups: Array.isArray(s.groups) ? s.groups.filter((x) => typeof x === 'string') : [],
      hideShy: !!s.hideShy,
      saved: Array.isArray(s.saved) ? s.saved.filter((x) => x && isNum(x.id)).map((x) => ({ id: x.id, enabled: !!x.enabled, shy: !!x.shy })) : [],
    });
  }
  return { version: 1, groups, sessions };
}

/** Ids of the layers in these groups that still exist in the composition. */
export function memberIds(groups: FocusGroup[], ids: string[], layers: FocusLayer[]): Set<number> {
  const live = new Set(layers.map((l) => l.id));
  const out = new Set<number>();
  for (const g of groups) if (ids.indexOf(g.id) >= 0) for (const id of g.layers) if (live.has(id)) out.add(id);
  return out;
}

/** Undo a focus session: put back what it changed. */
export function planUnfocus(layers: FocusLayer[], session: FocusSession): FocusPlan {
  const byId = new Map(layers.map((l) => [l.id, l]));
  const changes: LayerChange[] = [];
  for (const s of session.saved) {
    const l = byId.get(s.id);
    if (!l) continue;
    const c: LayerChange = { id: s.id };
    if (l.enabled !== s.enabled) c.enabled = s.enabled;
    if (l.shy !== s.shy) c.shy = s.shy;
    if (c.enabled !== undefined || c.shy !== undefined) changes.push(c);
  }
  return { changes, hideShy: session.hideShy, session: null };
}

/**
 * Show only the members: other layers are switched off in the viewer (comp), made shy with
 * shy layers hidden (timeline), or both. Members are shown. An active session in this comp is
 * undone first, so focusing another group never loses the original states.
 */
export function planFocus(layers: FocusLayer[], members: Set<number>, mode: FocusMode, comp: number, groups: string[], hideShyNow: boolean, active: FocusSession | null): FocusPlan {
  // Work from the states before any focus.
  const base = new Map<number, { enabled: boolean; shy: boolean }>();
  for (const l of layers) base.set(l.id, { enabled: l.enabled, shy: l.shy });
  let hideShyBase = hideShyNow;
  if (active) {
    for (const s of active.saved) if (base.has(s.id)) base.set(s.id, { enabled: s.enabled, shy: s.shy });
    hideShyBase = active.hideShy;
  }
  const viewer = mode === 'comp' || mode === 'both';
  const timeline = mode === 'timeline' || mode === 'both';
  const changes: LayerChange[] = [];
  const saved: SavedState[] = [];
  for (const l of layers) {
    const b = base.get(l.id) as { enabled: boolean; shy: boolean };
    const member = members.has(l.id);
    let enabled = b.enabled;
    let shy = b.shy;
    if (member) {
      if (viewer) enabled = true;
      if (timeline) shy = false;
    } else {
      if (viewer && l.kind === 'av') enabled = false;
      if (timeline) shy = true;
    }
    if (enabled !== b.enabled || shy !== b.shy) saved.push({ id: l.id, enabled: b.enabled, shy: b.shy });
    const c: LayerChange = { id: l.id };
    if (enabled !== l.enabled) c.enabled = enabled;
    if (shy !== l.shy) c.shy = shy;
    if (c.enabled !== undefined || c.shy !== undefined) changes.push(c);
  }
  return {
    changes,
    hideShy: timeline ? true : hideShyBase,
    session: { comp, mode, groups, hideShy: hideShyBase, saved },
  };
}

/**
 * Toggle a switch on the members: if any member is off, all turn on; otherwise all turn off.
 * "On" means visible, shy or locked.
 */
export function planToggle(layers: FocusLayer[], members: Set<number>, key: 'enabled' | 'shy' | 'locked'): { changes: LayerChange[]; on: boolean } {
  const list = layers.filter((l) => members.has(l.id));
  const on = list.some((l) => !l[key]);
  const changes: LayerChange[] = [];
  for (const l of list) if (l[key] !== on) changes.push({ id: l.id, [key]: on });
  return { changes, on };
}

/** Add or remove layers from a group (keeps order, no duplicates). */
export function withLayers(g: FocusGroup, ids: number[], add: boolean): FocusGroup {
  if (add) {
    const have = new Set(g.layers);
    return { ...g, layers: [...g.layers, ...ids.filter((id) => !have.has(id))] };
  }
  const drop = new Set(ids);
  return { ...g, layers: g.layers.filter((id) => !drop.has(id)) };
}
