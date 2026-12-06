/**
 * Organize: sort the Project panel into folders, batch rename, reverse layer order, grab the same
 * properties across layers, and trash effects or expressions.
 */
import type { RenameArgs, RenameResult, SortArgs, SortFolders, SortResult, TrashArgs, TrashResult } from '../../shared/api/project.ts';
import type { OpResult } from '../../shared/protocol.ts';
import { applyPattern, findReplace, validRegExp, type RenameItem } from '../../core/rename.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural, trim } from '../runtime/util.ts';
import { requireComp, requireProject, undoable } from '../ae/comp.ts';
import { eachLeaf } from '../ae/walk.ts';
import { mapName, nameMap, updateExpressionRefs } from '../ae/expressions.ts';
import { pathOf, resolve, type Step } from '../ae/paths.ts';
import type { Prop } from '../ae/keys.ts';

// ---- Sort ---------------------------------------------------------------------------------------

type Kind = keyof SortFolders;

/** After Effects' default label colors per kind (Preferences > Labels). */
const LABELS: { [k: string]: number } = { comps: 15, video: 3, audio: 7, images: 5, design: 6, solids: 1, missing: 1, folder: 2 };

function kindOf(item: Item): Kind | null {
  if (item instanceof CompItem) return 'comps';
  if (!(item instanceof FootageItem)) return null;
  const f = item as FootageItem;
  if (f.mainSource instanceof SolidSource) return 'solids';
  if (f.footageMissing || f.mainSource instanceof PlaceholderSource) return 'missing';
  const name = String(f.file ? f.file.name : f.name).toLowerCase();
  if (/\.(ai|eps|pdf|psd|psb)$/.test(name)) return 'design';
  if (f.mainSource.isStill) return 'images';
  if (f.hasVideo) return 'video';
  if (f.hasAudio) return 'audio';
  return 'video';
}

/** Glob list ("render*, Old Stuff") to one case-insensitive whole-name test. */
function ignoreTest(list: string): (name: string) => boolean {
  const parts = list.split(',');
  const res: RegExp[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = trim(parts[i]);
    if (!p) continue;
    res.push(new RegExp('^' + p.replace(/[.+?^${}()|[\]\\\/]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'));
  }
  return (name: string) => {
    for (let i = 0; i < res.length; i++) if (res[i].test(name)) return true;
    return false;
  };
}

function isInside(item: Item, folder: FolderItem): boolean {
  let p = item.parentFolder;
  while (p) {
    if (p === folder) return true;
    if (p === app.project.rootFolder) return false;
    p = p.parentFolder;
  }
  return false;
}

function ignoredByFolder(item: Item, ignored: (n: string) => boolean): boolean {
  let p = item.parentFolder;
  while (p && p !== app.project.rootFolder) {
    if (ignored(p.name)) return true;
    p = p.parentFolder;
  }
  return false;
}

function childFolder(parent: FolderItem, name: string): FolderItem | null {
  for (let i = 1; i <= parent.numItems; i++) {
    const it = parent.item(i);
    if (it instanceof FolderItem && it.name === name) return it;
  }
  return null;
}

function sortProject(a: SortArgs): SortResult {
  requireProject();
  const proj = app.project;
  let root: FolderItem = proj.rootFolder;
  if (a.selectedFolder) {
    const sel = proj.selection;
    if (!sel.length || !(sel[0] instanceof FolderItem)) fail('NO_SELECTION', 'Select a folder in the Project panel, or sort the whole project.');
    root = sel[0] as FolderItem;
  }
  const userIgnored = ignoreTest(a.ignore);
  // Sahaj's own palette composition and its folder stay where Color keeps them.
  const ignored = (name: string) => name === 'Sahaj' || name === 'Sahaj Palettes' || userIgnored(name);
  const made: FolderItem[] = [];
  let created = 0;
  // Folders are created only when something moves into them (not in a dry run).
  const folderAt = (path: string, create: boolean): FolderItem | null => {
    const segs = path.split('/');
    let cur = root;
    for (let i = 0; i < segs.length; i++) {
      const name = trim(segs[i]);
      if (!name) continue;
      let next = childFolder(cur, name);
      if (!next) {
        if (!create) return null;
        next = proj.items.addFolder(name);
        next.parentFolder = cur;
        if (a.labels) next.label = LABELS.folder;
        made.push(next);
        created++;
      }
      cur = next;
    }
    return cur;
  };
  const targets: FolderItem[] = [];
  const snapshot: Item[] = [];
  for (let i = 1; i <= proj.numItems; i++) snapshot.push(proj.item(i));
  let moved = 0;
  let removed = 0;
  const run = () => {
    const unused: Item[] = [];
    for (let i = 0; i < snapshot.length; i++) {
      const it = snapshot[i];
      if (it instanceof FolderItem) continue;
      if (root !== proj.rootFolder && !isInside(it, root)) continue;
      if (ignored(it.name) || ignoredByFolder(it, ignored)) continue;
      const kind = kindOf(it);
      if (!kind) continue;
      if (a.removeUnused && it instanceof FootageItem && (it as FootageItem).usedIn.length === 0) {
        unused.push(it);
        continue;
      }
      const path = a.folders[kind];
      if (!path || !trim(path)) continue;
      const existing = folderAt(path, false);
      if (existing && it.parentFolder === existing) continue;
      moved++;
      if (a.dryRun) continue;
      const f = existing || (folderAt(path, true) as FolderItem);
      targets.push(f);
      it.parentFolder = f;
      if (a.labels) it.label = LABELS[kind];
    }
    for (let i = 0; i < unused.length; i++) {
      removed++;
      if (!a.dryRun) unused[i].remove();
    }
    if (a.dryRun) return;
    // Folders the sort emptied: delete them or gather them in the Old folder (repeat: parents empty too).
    const keep = (f: FolderItem) => {
      for (let i = 0; i < targets.length; i++) if (targets[i] === f || isInside(targets[i], f)) return true;
      for (let i = 0; i < made.length; i++) if (made[i] === f) return true;
      return false;
    };
    const oldPath = trim(a.folders.old || '');
    for (let pass = 0; pass < 8; pass++) {
      let changed = false;
      const all: FolderItem[] = [];
      for (let i = 1; i <= proj.numItems; i++) {
        const it = proj.item(i);
        if (it instanceof FolderItem) all.push(it);
      }
      for (let i = 0; i < all.length; i++) {
        const f = all[i];
        if (f.numItems > 0 || keep(f) || ignored(f.name) || ignoredByFolder(f, ignored)) continue;
        if (root !== proj.rootFolder && !isInside(f, root)) continue;
        if (a.removeEmpty || !oldPath) {
          f.remove();
          removed++;
          changed = true;
        } else {
          const old = folderAt(oldPath, true) as FolderItem;
          if (f === old || isInside(old, f) || f.parentFolder === old) continue;
          f.parentFolder = old;
          changed = true;
        }
      }
      if (!changed) break;
    }
  };
  if (a.dryRun) run();
  else undoable('Sort Project', run);
  const parts: string[] = [];
  if (moved) parts.push((a.dryRun ? 'would move ' : 'moved ') + plural(moved, 'item'));
  if (created) parts.push('made ' + plural(created, 'folder'));
  if (removed) parts.push((a.dryRun ? 'would remove ' : 'removed ') + plural(removed, 'item'));
  const summary = parts.length ? parts.join(', ').replace(/^./, (c: string) => c.toUpperCase()) + '.' : 'The project is already sorted.';
  return { summary: summary, count: moved, moved: moved, created: created, removed: removed };
}

// ---- Rename -------------------------------------------------------------------------------------

function textOf(layer: Layer): string {
  if (!(layer instanceof TextLayer)) return '';
  try {
    return String(((layer.property('ADBE Text Properties') as PropertyGroup).property('ADBE Text Document') as unknown as Prop).value.text).replace(/[\r\n]+/g, ' ');
  } catch (e) {
    return '';
  }
}

function rename(a: RenameArgs): RenameResult {
  requireProject();
  if (a.mode === 'replace' && a.regex && !validRegExp(a.find)) fail('INVALID_ARGS', 'That search is not a valid regular expression.');
  const items: RenameItem[] = [];
  const setters: ((n: string) => void)[] = [];
  const layers: Layer[] = [];
  const kinds: ('comp' | 'footage' | '')[] = [];
  let comp: CompItem | null = null;
  if (a.target === 'layers') {
    comp = requireComp();
    const sel = comp.selectedLayers;
    if (!sel.length) fail('NO_SELECTION', 'Select the layers to rename, in the order to number them.');
    for (let i = 0; i < sel.length; i++) {
      const l = sel[i];
      const av = l as AVLayer;
      items.push({ name: l.name, text: textOf(l), source: av.source ? av.source.name : '', comp: (comp as CompItem).name, parent: l.parent ? l.parent.name : '', order: l.index });
      layers.push(l);
      setters.push(((layer: Layer) => (n: string) => {
        layer.name = n;
      })(l));
    }
  } else {
    const sel = app.project.selection;
    if (!sel.length) fail('NO_SELECTION', 'Select items in the Project panel to rename.');
    for (let i = 0; i < sel.length; i++) {
      const it = sel[i];
      items.push({ name: it.name, text: '', source: '', comp: '', parent: it.parentFolder && it.parentFolder !== app.project.rootFolder ? it.parentFolder.name : '', order: i + 1 });
      kinds.push(it instanceof CompItem ? 'comp' : it instanceof FootageItem ? 'footage' : '');
      setters.push(((item: Item) => (n: string) => {
        item.name = n;
      })(it));
    }
  }
  const names: string[] = [];
  for (let i = 0; i < items.length; i++) names.push(items[i].name);
  const next = a.mode === 'pattern' ? applyPattern(items, a.pattern) : findReplace(names, a.find, a.replace, a.matchCase, a.regex);
  const preview: { from: string; to: string }[] = [];
  for (let i = 0; i < items.length && preview.length < 50; i++) preview.push({ from: items[i].name, to: next[i] });
  if (a.dryRun) return { summary: '', count: items.length, preview: preview };
  let n = 0;
  let empty = 0;
  let fixed = 0;
  undoable('Rename', () => {
    const layerNames = nameMap();
    const compNames = nameMap();
    const footageNames = nameMap();
    let mapped = false;
    for (let i = 0; i < items.length; i++) {
      const to = next[i];
      if (to === items[i].name) continue;
      if (!trim(to)) {
        empty++;
        continue;
      }
      if (layers[i] && layers[i].locked) {
        layers[i].locked = false;
        setters[i](to);
        layers[i].locked = true;
      } else setters[i](to);
      n++;
      if (a.target === 'layers') mapName(layerNames, items[i].name, to);
      else if (kinds[i] === 'comp') mapName(compNames, items[i].name, to);
      else if (kinds[i] === 'footage') mapName(footageNames, items[i].name, to);
      else continue;
      mapped = true;
    }
    if (a.fixExpressions && mapped) {
      fixed = updateExpressionRefs(
        a.target === 'layers' ? { layers: { comp: (comp as CompItem).name, names: layerNames } } : { comps: compNames, footage: footageNames },
        a.target === 'layers' ? comp : null,
      );
    }
  });
  if (empty) warn(plural(empty, 'name') + ' came out empty and ' + (empty === 1 ? 'was' : 'were') + ' left as before.');
  let summary = n ? 'Renamed ' + plural(n, a.target === 'layers' ? 'layer' : 'item') + '.' : 'No names changed.';
  if (fixed) summary += ' Updated ' + plural(fixed, 'expression') + '.';
  return { summary: summary, count: n, preview: preview };
}

// ---- Reverse ------------------------------------------------------------------------------------

/** Swap two layers' places (p < q); every other layer keeps its index. */
function swapLayers(comp: CompItem, p: number, q: number): void {
  const x = comp.layer(p);
  const y = comp.layer(q);
  y.moveBefore(x);
  if (q - p > 1) x.moveAfter(comp.layer(q));
}

function reverse(): OpResult {
  const comp = requireComp();
  const sel = comp.selectedLayers;
  if (sel.length < 2) fail('NO_SELECTION', 'Select two or more layers to reverse their order.');
  const slots: number[] = [];
  for (let i = 0; i < sel.length; i++) slots.push(sel[i].index);
  slots.sort((x, y) => x - y);
  undoable('Reverse Layers', () => {
    const locked: Layer[] = [];
    for (let i = 0; i < sel.length; i++) {
      if (sel[i].locked) {
        sel[i].locked = false;
        locked.push(sel[i]);
      }
    }
    for (let i = 0; i < Math.floor(slots.length / 2); i++) swapLayers(comp, slots[i], slots[slots.length - 1 - i]);
    for (let i = 0; i < locked.length; i++) locked[i].locked = true;
  });
  return { summary: 'Reversed the order of ' + plural(sel.length, 'layer') + '.', count: sel.length };
}

// ---- Grab -----------------------------------------------------------------------------------------

function grab(a: { layerIds: number[] | null }): OpResult {
  const comp = requireComp();
  const props = comp.selectedProperties as unknown as PropertyBase[];
  const leaves: Step[][] = [];
  const seen: { [k: string]: boolean } = {};
  for (let i = 0; i < props.length; i++) {
    if (props[i].propertyType !== PropertyType.PROPERTY) continue;
    const steps = pathOf(props[i]);
    let key = '';
    for (let j = 0; j < steps.length; j++) key += steps[j].match + '#' + steps[j].nth + '/';
    if (seen[key]) continue;
    seen[key] = true;
    leaves.push(steps);
  }
  if (!leaves.length) fail('NO_SELECTION', 'Select one or more properties on a layer first (for example its Position, or an effect setting).');
  const targets: Layer[] = [];
  if (a.layerIds) {
    for (let i = 1; i <= comp.numLayers; i++) {
      const l = comp.layer(i);
      for (let j = 0; j < a.layerIds.length; j++) if ((l as unknown as { id: number }).id === a.layerIds[j]) targets.push(l);
    }
  } else for (let i = 0; i < comp.selectedLayers.length; i++) targets.push(comp.selectedLayers[i]);
  if (!targets.length) fail('NO_SELECTION', 'Select the layers to grab the properties on.');
  let n = 0;
  let missing = 0;
  for (let t = 0; t < targets.length; t++) {
    if (!targets[t].selected) targets[t].selected = true;
    for (let k = 0; k < leaves.length; k++) {
      const p = resolve(targets[t], leaves[k]);
      if (p) {
        if (!p.selected) p.selected = true;
        n++;
      } else missing++;
    }
  }
  if (missing) warn(plural(missing, 'property', 'properties') + ' had no match on some layers.');
  return { summary: 'Selected ' + plural(n, 'property', 'properties') + ' on ' + plural(targets.length, 'layer') + '.', count: n };
}

// ---- Trash ----------------------------------------------------------------------------------------

const LINKED = /(thisComp\s*\.\s*layer\s*\(|\bcomp\s*\(|\bfootage\s*\(|\beffect\s*\(|\blayer\s*\(|\bparent\s*\.)/;

function trash(a: TrashArgs): TrashResult {
  const comp = requireComp();
  const sel = comp.selectedLayers;
  if (!sel.length) fail('NO_SELECTION', 'Select the layers to clean up.');
  if (a.effects === 'none' && a.expressions === 'none') fail('INVALID_ARGS', 'Choose effects, expressions or both.');
  let effects = 0;
  let expressions = 0;
  let locked = 0;
  const t = comp.time;
  const work = (dry: boolean) => {
    for (let i = 0; i < sel.length; i++) {
      const l = sel[i];
      if (l.locked) {
        locked++;
        continue;
      }
      const fx = l.property('ADBE Effect Parade') as PropertyGroup;
      const doomed: { [k: number]: boolean } = {};
      if (fx && a.effects !== 'none') {
        for (let k = fx.numProperties; k >= 1; k--) {
          const e = fx.property(k);
          if (a.effects === 'disabled' && e.enabled) continue;
          doomed[k] = true;
          effects++;
          if (!dry) e.remove();
        }
      }
      if (a.expressions === 'none') continue;
      eachLeaf(l, (p) => {
        if (!p.canSetExpression || !p.expression) return;
        if (a.expressions === 'linked' && !LINKED.test(p.expression)) return;
        // Expressions inside effects being removed go with them.
        if (dry && p.propertyDepth >= 2 && p.propertyGroup(p.propertyDepth - 1).matchName === 'ADBE Effect Parade') {
          if (doomed[p.propertyGroup(p.propertyDepth - 2).propertyIndex]) return;
        }
        expressions++;
        if (dry) return;
        const v = a.bake ? p.valueAtTime(t, false) : null;
        p.expression = '';
        if (a.bake && p.numKeys === 0 && v !== null) {
          try {
            p.setValue(v as never);
          } catch (e) {
            // some values (paths, text) cannot be set this way
          }
        }
      });
    }
  };
  if (a.dryRun) work(true);
  else undoable('Trash', () => work(false));
  if (locked) warn(plural(locked, 'locked layer') + ' skipped.');
  const parts: string[] = [];
  if (effects) parts.push(plural(effects, 'effect'));
  if (expressions) parts.push(plural(expressions, 'expression'));
  const what = parts.join(' and ');
  const summary = a.dryRun ? (what ? 'Will remove ' + what + '.' : 'Nothing to remove.') : what ? 'Removed ' + what + '.' : 'Nothing to remove.';
  return { summary: summary, count: effects + expressions, effects: effects, expressions: expressions };
}

export function registerProject(): void {
  handle('project.sort', sortProject);
  handle('project.rename', rename);
  handle('project.reverse', reverse);
  handle('project.grab', grab);
  handle('project.trash', trash);
}
