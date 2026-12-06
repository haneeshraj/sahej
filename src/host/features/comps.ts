/**
 * Compositions: change settings (keeping content in place), crop to layers, decompose precomps
 * back into layers, and copy a composition with everything nested in it.
 */
import type { CompInfo, CompSettingsArgs, CopyCompArgs, CropArgs, DecomposeArgs } from '../../shared/api/project.ts';
import type { OpResult } from '../../shared/protocol.ts';
import { unionOf, type Box } from '../../core/xform.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural, trim } from '../runtime/util.ts';
import { activeCompOrNull, requireComp, requireProject, undoable, withUnlocked as unlocked } from '../ae/comp.ts';
import { layerBounds, movePosition, transformGroup } from '../ae/transform.ts';
import { readAllKeys, writeKey, type Prop } from '../ae/keys.ts';
import { eachLeaf } from '../ae/walk.ts';
import { pathOf, resolve, type Step } from '../ae/paths.ts';

function read(): CompInfo | null {
  const c = activeCompOrNull();
  if (!c) return null;
  return { name: c.name, width: c.width, height: c.height, pixelAspect: c.pixelAspect, frameRate: c.frameRate, duration: c.duration };
}

/** Move every top-level layer (and cameras' points of interest) by (dx, dy), keys included. */
function shiftContent(comp: CompItem, dx: number, dy: number): void {
  if (!dx && !dy) return;
  for (let i = 1; i <= comp.numLayers; i++) {
    const l = comp.layer(i);
    if (l.parent) continue;
    unlocked(l, () => {
      movePosition(l, 'all', comp.time, () => [dx, dy, 0]);
      if (l instanceof CameraLayer || l instanceof LightLayer) {
        const poi = transformGroup(l).property('ADBE Point of Interest') as unknown as Prop;
        if (poi) {
          if (poi.numKeys === 0) {
            const v = poi.value as number[];
            poi.setValue([v[0] + dx, v[1] + dy, v[2]] as never);
          } else
            for (let k = 1; k <= poi.numKeys; k++) {
              const v = poi.keyValue(k) as number[];
              poi.setValueAtKey(k, [v[0] + dx, v[1] + dy, v[2]] as never);
            }
        }
      }
    });
  }
}

function checkSize(w: number, h: number): void {
  if (!(w >= 4 && w <= 30000 && h >= 4 && h <= 30000)) fail('INVALID_ARGS', 'Width and height must be between 4 and 30,000 pixels.');
}

function settings(a: CompSettingsArgs): OpResult {
  requireProject();
  const w = Math.round(a.width);
  const h = Math.round(a.height);
  checkSize(w, h);
  if (!(a.frameRate >= 1 && a.frameRate <= 999)) fail('INVALID_ARGS', 'Frame rate must be between 1 and 999.');
  if (!(a.duration > 0 && a.duration <= 10800)) fail('INVALID_ARGS', 'Duration must be more than 0 and at most 3 hours.');
  const pa = a.pixelAspect > 0.01 && a.pixelAspect < 100 ? a.pixelAspect : 1;
  if (a.create) {
    const name = trim(a.name) || w + 'x' + h;
    let c: CompItem | null = null;
    undoable('New Composition', () => {
      c = app.project.items.addComp(name, w, h, pa, a.duration, a.frameRate);
    });
    (c as unknown as CompItem).openInViewer();
    return { summary: 'Made “' + name + '” (' + w + ' x ' + h + ', ' + a.frameRate + ' fps).', count: 1 };
  }
  const comp = requireComp();
  const ow = comp.width;
  const oh = comp.height;
  const ax = a.anchor && a.anchor.length > 1 ? a.anchor[0] : 0.5;
  const ay = a.anchor && a.anchor.length > 1 ? a.anchor[1] : 0.5;
  undoable('Composition Settings', () => {
    if (w !== ow || h !== oh) {
      shiftContent(comp, (w - ow) * ax, (h - oh) * ay);
      comp.width = w;
      comp.height = h;
    }
    if (Math.abs(comp.pixelAspect - pa) > 1e-6) comp.pixelAspect = pa;
    if (Math.abs(comp.frameRate - a.frameRate) > 1e-6) comp.frameRate = a.frameRate;
    if (Math.abs(comp.duration - a.duration) > 1e-6) {
      comp.duration = a.duration;
      if (comp.workAreaStart >= a.duration) comp.workAreaStart = 0;
      if (comp.workAreaStart + comp.workAreaDuration > a.duration) comp.workAreaDuration = a.duration - comp.workAreaStart;
    }
  });
  return { summary: 'Updated “' + comp.name + '”: ' + w + ' x ' + h + ', ' + a.frameRate + ' fps, ' + Math.round(a.duration * 100) / 100 + ' s.', count: 1 };
}

function crop(a: CropArgs): OpResult {
  const comp = requireComp();
  const sel = comp.selectedLayers;
  if (!sel.length) fail('NO_SELECTION', 'Select the layers to crop the composition to.');
  const boxes: Box[] = [];
  for (let i = 0; i < sel.length; i++) {
    const b = layerBounds(sel[i], comp.time, { extents: a.extents, masks: true, ignoreTextAnimators: false });
    if (b) boxes.push(b);
  }
  if (!boxes.length) fail('INVALID_SELECTION', 'Cameras and lights have no size to crop to.');
  const u = unionOf(boxes);
  const pad = Math.max(0, a.padding || 0);
  const x0 = Math.floor(u.min[0] - pad);
  const y0 = Math.floor(u.min[1] - pad);
  let w = Math.ceil(u.max[0] + pad) - x0;
  let h = Math.ceil(u.max[1] + pad) - y0;
  if (a.even) {
    w += w % 2;
    h += h % 2;
  }
  w = Math.max(4, Math.min(30000, w));
  h = Math.max(4, Math.min(30000, h));
  undoable('Crop to Layers', () => {
    shiftContent(comp, -x0, -y0);
    comp.width = w;
    comp.height = h;
  });
  if (comp.usedIn.length) warn('This composition is used in ' + plural(comp.usedIn.length, 'other composition') + '; its precomp layers there now show the cropped frame.');
  return { summary: 'Cropped “' + comp.name + '” to ' + w + ' x ' + h + '.', count: 1 };
}

// ---- Decompose ---------------------------------------------------------------------------------

/** Copy a property's value, keyframes and expression onto another property of the same kind. */
function copyProp(src: Prop, dst: Prop): void {
  if (src.propertyValueType === PropertyValueType.NO_VALUE || src.propertyValueType === PropertyValueType.CUSTOM_VALUE) return;
  try {
    if (src.numKeys > 0) {
      const keys = readAllKeys(src);
      for (let k = 0; k < keys.length; k++) writeKey(dst, keys[k], keys[k].time);
    } else if (dst.numKeys === 0) dst.setValue(src.value as never);
    if (src.canSetExpression && src.expression) {
      dst.expression = src.expression;
      dst.expressionEnabled = src.expressionEnabled;
    }
  } catch (e) {
    // a hidden or read-only setting: skip it
  }
}

function copyGroup(src: PropertyGroup, dst: PropertyGroup): void {
  for (let i = 1; i <= src.numProperties && i <= dst.numProperties; i++) {
    const s = src.property(i);
    const d = dst.property(i);
    if (!s || !d) continue;
    if (s.propertyType === PropertyType.PROPERTY) copyProp(s as unknown as Prop, d as unknown as Prop);
    else copyGroup(s as PropertyGroup, d as PropertyGroup);
  }
}

function copyEffects(from: Layer, to: Layer): number {
  const src = from.property('ADBE Effect Parade') as PropertyGroup;
  let n = 0;
  for (let i = 1; i <= src.numProperties; i++) {
    const fx = src.property(i) as PropertyGroup;
    const parade = to.property('ADBE Effect Parade') as PropertyGroup;
    if (!parade.canAddProperty(fx.matchName)) continue;
    parade.addProperty(fx.matchName);
    const made = (to.property('ADBE Effect Parade') as PropertyGroup).property(parade.numProperties) as PropertyGroup;
    made.name = fx.name;
    copyGroup(fx, made);
    if (!fx.enabled) made.enabled = false;
    n++;
  }
  return n;
}

function uniqueLayerName(comp: CompItem, base: string): string {
  const taken: { [n: string]: boolean } = {};
  for (let i = 1; i <= comp.numLayers; i++) taken[comp.layer(i).name] = true;
  if (!taken[base]) return base;
  for (let k = 2; ; k++) if (!taken[base + ' ' + k]) return base + ' ' + k;
}

/**
 * Copy a layer to the top of another composition. After Effects refuses to copy a layer that has a
 * parent or an expression linking to another layer while an undo group is open, so the parent and
 * the expressions come off for the copy and go back on (on the original and on the copy). The
 * copy is left without a parent.
 */
function copyLayerTo(L: Layer, comp: CompItem): Layer {
  const parent = L.parent;
  const exprs: { steps: Step[]; text: string; enabled: boolean }[] = [];
  eachLeaf(L, (p) => {
    if (p.canSetExpression && p.expression) exprs.push({ steps: pathOf(p as unknown as PropertyBase), text: p.expression, enabled: p.expressionEnabled });
  });
  const put = (layer: Layer, clear: boolean) => {
    for (let i = 0; i < exprs.length; i++) {
      const p = resolve(layer, exprs[i].steps) as unknown as Prop | null;
      if (!p) continue;
      try {
        p.expression = clear ? '' : exprs[i].text;
        if (!clear) p.expressionEnabled = exprs[i].enabled;
      } catch (e) {
        // a property the copy does not have in the same form
      }
    }
  };
  return unlocked(L, () => {
    if (parent) L.setParentWithJump(null as unknown as Layer);
    if (exprs.length) put(L, true);
    let N: Layer | null = null;
    try {
      L.copyToComp(comp);
      N = comp.layer(1);
    } finally {
      if (exprs.length) put(L, false);
      if (parent) L.setParentWithJump(parent);
    }
    if (exprs.length) put(N as Layer, false);
    return N as Layer;
  });
}

/** The transform properties a layer actually shows (separated position, 3D rotations). */
function xformNames(layer: AVLayer): string[] {
  const names = ['ADBE Anchor Point', 'ADBE Scale', 'ADBE Rotate Z', 'ADBE Opacity'];
  const sep = (transformGroup(layer).property('ADBE Position') as unknown as Prop).dimensionsSeparated;
  if (!sep) names.push('ADBE Position');
  else {
    names.push('ADBE Position_0', 'ADBE Position_1');
    if (layer.threeDLayer) names.push('ADBE Position_2');
  }
  if (layer.threeDLayer) names.push('ADBE Orientation', 'ADBE Rotate X', 'ADBE Rotate Y');
  return names;
}

/** Release one precomp layer's contents into its composition; returns how many layers came out. */
function release(comp: CompItem, P: AVLayer, effects: boolean): number {
  const S = P.source as CompItem;
  if (P.timeRemapEnabled) {
    warn(P.name + ': time remapping is on, so it was left as a precomp.');
    return 0;
  }
  if (Math.abs(P.stretch - 100) > 1e-6) {
    warn(P.name + ': its time is stretched, so it was left as a precomp.');
    return 0;
  }
  if (P.blendingMode !== BlendingMode.NORMAL) warn(P.name + ': its blending mode applies to each released layer differently than to the whole precomp.');
  if (P.threeDLayer) warn(P.name + ': it is 3D; released 2D layers follow its position, scale and Z rotation only.');
  if ((P.property('ADBE Mask Parade') as PropertyGroup).numProperties) warn(P.name + ': its masks cut the whole precomp and are not carried over.');
  if (P.hasTrackMatte || P.isTrackMatte) warn(P.name + ': track mattes are not carried over.');
  return unlocked(P, () => {
    // A null carries the precomp layer's transform; released layers are parented to it.
    const nul = comp.layers.addNull();
    nul.name = uniqueLayerName(comp, P.name + ' (decomposed)');
    nul.moveBefore(P);
    // The null takes the precomp layer's own values, so no compensation when parenting.
    if (P.parent) nul.setParentWithJump(P.parent);
    nul.threeDLayer = P.threeDLayer;
    nul.label = P.label;
    nul.startTime = P.startTime;
    nul.inPoint = P.inPoint;
    nul.outPoint = P.outPoint;
    const pt = transformGroup(P);
    const nt = transformGroup(nul);
    if ((pt.property('ADBE Position') as unknown as Prop).dimensionsSeparated) (nt.property('ADBE Position') as unknown as Prop).dimensionsSeparated = true;
    const names = xformNames(P);
    for (let i = 0; i < names.length; i++) {
      const s = pt.property(names[i]) as unknown as Prop;
      const d = nt.property(names[i]) as unknown as Prop;
      if (s && d) copyProp(s, d);
    }
    const opacity = pt.property('ADBE Opacity') as unknown as Prop;
    const fades = opacity.numKeys > 0 || !!opacity.expression || Math.abs((opacity.value as number) - 100) > 1e-6;
    const made: Layer[] = [];
    const bySource: { [index: number]: Layer } = {};
    let cameras = 0;
    let adjustments = 0;
    for (let i = S.numLayers; i >= 1; i--) {
      const L = S.layer(i);
      // A camera from inside would take over this composition's view.
      if (L instanceof CameraLayer) {
        cameras++;
        continue;
      }
      if ((L as AVLayer).adjustmentLayer) adjustments++;
      const N = copyLayerTo(L, comp);
      N.moveAfter(nul);
      N.startTime = L.startTime + P.startTime;
      const inP = Math.max(L.inPoint + P.startTime, P.inPoint);
      const outP = Math.min(L.outPoint + P.startTime, P.outPoint);
      if (outP - inP < comp.frameDuration / 2) {
        N.remove();
        continue;
      }
      N.inPoint = inP;
      N.outPoint = outP;
      bySource[i] = N;
      made.push(N);
    }
    // Parents: links inside the precomp come back; everything else hangs from the null.
    for (let i = 1; i <= S.numLayers; i++) {
      const N = bySource[i];
      if (!N) continue;
      const parent = S.layer(i).parent;
      // Values inside the precomp are relative to its frame or to the inner parent: keep them (no compensation).
      N.setParentWithJump(parent && bySource[parent.index] ? bySource[parent.index] : nul);
      if (fades && !(N instanceof CameraLayer) && !(N instanceof LightLayer)) {
        const op = transformGroup(N).property('ADBE Opacity') as unknown as Prop;
        if (!op.expression) op.expression = '// Sahaj: the decomposed precomp\'s opacity\nvalue * thisComp.layer("' + nul.name.replace(/"/g, '\\"') + '").transform.opacity / 100';
      }
      if (effects && P.property('ADBE Effect Parade') && (P.property('ADBE Effect Parade') as PropertyGroup).numProperties) copyEffects(P, N);
    }
    if (cameras) warn(P.name + ': ' + plural(cameras, 'camera') + ' inside left out, so this composition keeps its own view.');
    if (adjustments) warn(P.name + ': ' + plural(adjustments, 'adjustment layer') + ' now also ' + (adjustments === 1 ? 'affects' : 'affect') + ' the layers below the released ones.');
    P.remove();
    return made.length;
  });
}

function decompose(a: DecomposeArgs): OpResult {
  const comp = requireComp();
  const sel = comp.selectedLayers;
  const sources: CompItem[] = [];
  const jobs: { comp: CompItem; layer: AVLayer }[] = [];
  let skipped = 0;
  for (let i = 0; i < sel.length; i++) {
    const l = sel[i] as AVLayer;
    if (!(l.source instanceof CompItem)) {
      skipped++;
      continue;
    }
    let known = false;
    for (let k = 0; k < sources.length; k++) if (sources[k] === l.source) known = true;
    if (!known) sources.push(l.source as CompItem);
    if (a.scope === 'layer') jobs.push({ comp: comp, layer: l });
  }
  if (!sources.length) fail('NO_SELECTION', 'Select a precomp layer to release its layers.');
  if (a.scope === 'all') {
    for (let k = 0; k < sources.length; k++) {
      const used = sources[k].usedIn;
      for (let u = 0; u < used.length; u++) {
        for (let i = 1; i <= used[u].numLayers; i++) {
          const l = used[u].layer(i) as AVLayer;
          if (l.source === sources[k]) jobs.push({ comp: used[u], layer: l });
        }
      }
    }
  }
  if (skipped) warn(plural(skipped, 'selected layer') + ' that ' + (skipped === 1 ? 'is' : 'are') + ' not a precomp left as ' + (skipped === 1 ? 'it is' : 'they are') + '.');
  let released = 0;
  let done = 0;
  let removedComps = 0;
  undoable('Decompose', () => {
    for (let j = 0; j < jobs.length; j++) {
      const n = release(jobs[j].comp, jobs[j].layer, a.effects);
      if (n) done++;
      released += n;
    }
    if (a.removeComp) {
      for (let k = 0; k < sources.length; k++) {
        if (sources[k].usedIn.length === 0) {
          sources[k].remove();
          removedComps++;
        }
      }
    }
  });
  let summary = 'Released ' + plural(released, 'layer') + ' from ' + plural(done, 'precomp') + '.';
  if (removedComps) summary += ' Removed ' + plural(removedComps, 'unused composition') + '.';
  return { summary: summary, count: released };
}

// ---- Copy composition --------------------------------------------------------------------------

function folderPath(path: string): FolderItem | null {
  const segs = path.split('/');
  let cur: FolderItem = app.project.rootFolder;
  let any = false;
  for (let i = 0; i < segs.length; i++) {
    const name = trim(segs[i]);
    if (!name) continue;
    any = true;
    let next: FolderItem | null = null;
    for (let k = 1; k <= cur.numItems; k++) {
      const it = cur.item(k);
      if (it instanceof FolderItem && it.name === name) next = it;
    }
    if (!next) {
      next = app.project.items.addFolder(name);
      next.parentFolder = cur;
    }
    cur = next;
  }
  return any ? cur : null;
}

function quoteRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
}

function copyComp(a: CopyCompArgs): OpResult {
  requireProject();
  const active = activeCompOrNull();
  const roots: { comp: CompItem; layer: AVLayer | null }[] = [];
  if (a.swapSelected) {
    const comp = requireComp();
    for (let i = 0; i < comp.selectedLayers.length; i++) {
      const l = comp.selectedLayers[i] as AVLayer;
      if (l.source instanceof CompItem) roots.push({ comp: l.source as CompItem, layer: l });
    }
    if (!roots.length) fail('NO_SELECTION', 'Select the precomp layers to give their own copies.');
  } else {
    const sel = app.project.selection;
    for (let i = 0; i < sel.length; i++) if (sel[i] instanceof CompItem) roots.push({ comp: sel[i] as CompItem, layer: null });
    if (!roots.length && active) roots.push({ comp: active, layer: null });
    if (!roots.length) fail('NO_SELECTION', 'Select a composition in the Project panel, or open one.');
  }
  const taken: { [n: string]: boolean } = {};
  for (let i = 1; i <= app.project.numItems; i++) taken[app.project.item(i).name] = true;
  const unique = (base: string) => {
    let name = base;
    for (let k = 2; taken[name]; k++) name = base + ' ' + k;
    taken[name] = true;
    return name;
  };
  let copies = 0;
  let fixed = 0;
  let firstTop: CompItem | null = null;
  undoable('Copy Composition', () => {
    const folder = a.folder ? folderPath(a.folder) : null;
    for (let r = 0; r < roots.length; r++) {
      const map: { [id: number]: CompItem } = {};
      const renames: { from: string; to: string }[] = [];
      const clone = (c: CompItem): CompItem => {
        if (map[c.id]) return map[c.id];
        const d = c.duplicate();
        d.name = unique(a.prefix + c.name + a.suffix);
        d.parentFolder = folder || c.parentFolder;
        map[c.id] = d;
        renames.push({ from: c.name, to: d.name });
        copies++;
        for (let i = 1; i <= d.numLayers; i++) {
          const l = d.layer(i) as AVLayer;
          if (l.source instanceof CompItem) {
            const nc = clone(l.source as CompItem);
            unlocked(l, () => l.replaceSource(nc, false));
          }
        }
        return d;
      };
      const top = clone(roots[r].comp);
      if (!firstTop) firstTop = top;
      if (roots[r].layer) {
        const l = roots[r].layer as AVLayer;
        unlocked(l, () => l.replaceSource(top, false));
      }
      if (a.fixExpressions) {
        renames.sort((x, y) => y.from.length - x.from.length);
        for (const id in map) {
          if (!map.hasOwnProperty(id)) continue;
          const c = map[id];
          for (let i = 1; i <= c.numLayers; i++) {
            eachLeaf(c.layer(i), (p) => {
              if (!p.canSetExpression || !p.expression) return;
              let e = p.expression;
              for (let k = 0; k < renames.length; k++) {
                // Function replacers: a "$" in a composition name stays a "$".
                const to = renames[k].to;
                e = e.replace(new RegExp('comp\\(\\s*"' + quoteRe(renames[k].from) + '"\\s*\\)', 'g'), () => 'comp("' + to + '")');
                e = e.replace(new RegExp("comp\\(\\s*'" + quoteRe(renames[k].from) + "'\\s*\\)", 'g'), () => "comp('" + to + "')");
              }
              if (e !== p.expression) {
                p.expression = e;
                fixed++;
              }
            });
          }
        }
      }
    }
  });
  if (a.open && firstTop && !a.swapSelected) (firstTop as CompItem).openInViewer();
  let summary = 'Made ' + plural(copies, 'composition copy', 'composition copies') + '.';
  if (fixed) summary += ' Updated ' + plural(fixed, 'expression') + '.';
  return { summary: summary, count: copies };
}

export function registerComps(): void {
  handle('comp.read', read);
  handle('comp.settings', settings);
  handle('comp.crop', crop);
  handle('comp.decompose', decompose);
  handle('comp.copy', copyComp);
}
