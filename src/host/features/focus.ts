/**
 * Focus groups, host side: the layers of the active composition with the switches focus works
 * with, and applying the switch changes the panel planned (core/focus.ts) as one undo step.
 * Groups and focus sessions are stored as JSON in the project's XMP metadata, so they are saved
 * with the project and travel with the .aep file. Layers are known by Layer.id (After Effects
 * 2022 and later), which survives renaming and reordering.
 */
import type { FocusLayer, FocusSetArgs, FocusSnapshot } from '../../shared/api/project.ts';
import type { OpResult } from '../../shared/protocol.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural } from '../runtime/util.ts';
import { activeCompOrNull, requireComp, requireProject, undoable } from '../ae/comp.ts';

const NS = 'http://ns.sahaj.dev/1.0/';
const PREFIX = 'sahaj';
const KEY = 'focus';

interface XmpProperty {
  value: string;
}
interface XmpMeta {
  getProperty(ns: string, name: string): XmpProperty | undefined;
  setProperty(ns: string, name: string, value: string): void;
  deleteProperty(ns: string, name: string): void;
  serialize(): string;
}
declare const XMPMeta: { new (packet?: string): XmpMeta; registerNamespace(ns: string, prefix: string): string };
declare const ExternalObject: { new (lib: string): unknown; AdobeXMPScript?: unknown };

/** Load After Effects' XMP library (once per session). */
function xmpReady(): boolean {
  try {
    if (!ExternalObject.AdobeXMPScript) ExternalObject.AdobeXMPScript = new ExternalObject('lib:AdobeXMPScript');
    XMPMeta.registerNamespace(NS, PREFIX);
    return true;
  } catch (e) {
    return false;
  }
}

function readData(): string {
  if (!xmpReady()) return '';
  try {
    const p = new XMPMeta(app.project.xmpPacket).getProperty(NS, KEY);
    return p ? String(p.value) : '';
  } catch (e) {
    return '';
  }
}

function writeData(json: string): void {
  if (!xmpReady()) fail('UNSUPPORTED', 'After Effects could not load its XMP library, so focus groups cannot be saved in this project.');
  const meta = new XMPMeta(app.project.xmpPacket);
  if (json) meta.setProperty(NS, KEY, json);
  else meta.deleteProperty(NS, KEY);
  app.project.xmpPacket = meta.serialize();
}

function kindOf(l: Layer): FocusLayer['kind'] {
  if (l instanceof CameraLayer) return 'camera';
  if (l instanceof LightLayer) return 'light';
  if (l instanceof AVLayer && !(l as AVLayer).hasVideo) return 'audio';
  return 'av';
}

function load(): FocusSnapshot {
  requireProject();
  const data = readData();
  const comp = activeCompOrNull();
  if (!comp) return { data: data, comp: null, layers: [] };
  const layers: FocusLayer[] = [];
  for (let i = 1; i <= comp.numLayers; i++) {
    const l = comp.layer(i);
    if (typeof l.id !== 'number') fail('UNSUPPORTED', 'Focus groups need After Effects 2022 or later.');
    layers.push({ id: l.id, index: i, name: l.name, label: l.label, selected: l.selected, enabled: l.enabled, shy: l.shy, locked: l.locked, kind: kindOf(l) });
  }
  return { data: data, comp: { id: comp.id, name: comp.name, hideShy: comp.hideShyLayers }, layers: layers };
}

function set(a: FocusSetArgs): OpResult {
  const comp = requireComp();
  const byId: { [id: number]: Layer } = {};
  for (let i = 1; i <= comp.numLayers; i++) {
    const l = comp.layer(i);
    byId[l.id] = l;
  }
  let n = 0;
  let missing = 0;
  undoable(a.label || 'Focus', () => {
    for (let i = 0; i < a.changes.length; i++) {
      const c = a.changes[i];
      const l = byId[c.id];
      if (!l) {
        missing++;
        continue;
      }
      const lockTo = c.locked === undefined ? l.locked : c.locked;
      // Switches can be changed on a locked layer only once it is unlocked.
      if (l.locked && (c.enabled !== undefined || c.shy !== undefined || c.label !== undefined)) l.locked = false;
      if (c.enabled !== undefined && l.enabled !== c.enabled) l.enabled = c.enabled;
      if (c.shy !== undefined && l.shy !== c.shy) l.shy = c.shy;
      if (c.label !== undefined && l.label !== c.label) l.label = c.label;
      if (l.locked !== lockTo) l.locked = lockTo;
      n++;
    }
    if (a.hideShy !== null && comp.hideShyLayers !== a.hideShy) comp.hideShyLayers = a.hideShy;
    if (a.select) {
      const want: { [id: number]: boolean } = {};
      for (let i = 0; i < a.select.length; i++) want[a.select[i]] = true;
      for (let i = 1; i <= comp.numLayers; i++) {
        const l = comp.layer(i);
        const on = !!want[l.id];
        try {
          if (l.selected !== on) l.selected = on;
        } catch (e) {
          // a layer that cannot be selected stays as it is
        }
      }
    }
    if (a.data !== null) writeData(a.data);
  });
  if (missing) warn(plural(missing, 'layer') + ' of the group no longer ' + (missing === 1 ? 'exists' : 'exist') + ' in this composition.');
  return { summary: '', count: n };
}

export function registerFocus(): void {
  handle('focus.load', load);
  handle('focus.set', set);
}
