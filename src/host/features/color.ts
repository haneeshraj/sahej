/**
 * Color: apply, link, extract, replace, adjust, swap, randomize, cycle and switch palettes.
 *
 * Where a color goes ("slots"): selected color properties as they are (and Source Text, as the
 * text's fill); otherwise, per selected layer, the fills (or strokes) of a shape layer, the fill
 * (or stroke) of a text layer, and for other visual layers a "Sahaj Fill" effect. Linked colors on
 * text use a "Sahaj Color" text animator, so the text keeps its own stroke and styling.
 *
 * Live palettes: comp "Sahaj Palettes" > null layer "P:<palette id>" > Color Control effects
 * "S:<swatch id>". A link is the expression
 *   comp("Sahaj Palettes").layer("P:<id>").effect("S:<id>")(1)
 * so it survives renaming the palette or a swatch, and renders without Sahaj installed.
 */
import type {
  ColorAdjustArgs, ColorApplyArgs, ColorExtractResult, ColorRandomizeArgs, ColorReplaceArgs, ColorRetargetArgs, ColorScopeArgs, ColorTarget,
  Palette, PaletteSwatch,
} from '../../shared/api/color.ts';
import type { OpResult } from '../../shared/protocol.ts';
import type { RGB } from '../../core/color.ts';
import { adjustHsb, dedupe, distance, hexToRgb, nearest, rgbToHex, seeded } from '../../core/color.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural } from '../runtime/util.ts';
import { activeCompOrNull, requireComp, requireProject, undoable } from '../ae/comp.ts';
import { layerOf } from '../ae/selection.ts';
import { eachLeaf } from '../ae/walk.ts';
import type { Prop } from '../ae/keys.ts';

const PALETTE_COMP = 'Sahaj Palettes';
const FILL_EFFECT = 'Sahaj Fill';
const TEXT_ANIMATOR = 'Sahaj Color';
const LINK_RE = /layer\("P:([A-Za-z0-9_-]+)"\)\.effect\("S:([A-Za-z0-9_-]+)"\)/;
const ID_RE = /^[A-Za-z0-9_-]+$/;

type SlotKind = 'prop' | 'text-fill' | 'text-stroke' | 'layer-fill' | 'solid';
type Scope = 'selection' | 'comp' | 'project';

interface Slot {
  layer: Layer;
  kind: SlotKind;
  prop: Prop | null;
}

// ---- palettes in the project -------------------------------------------------------------------

function checkPalette(p: Palette): void {
  if (!p || !ID_RE.test(p.id)) fail('INVALID_ARGS', 'This palette has no valid id. Duplicate it and try again.');
  for (let i = 0; i < p.swatches.length; i++) {
    if (!ID_RE.test(p.swatches[i].id)) fail('INVALID_ARGS', 'A swatch in this palette has no valid id.');
  }
}

function findPaletteComp(): CompItem | null {
  const items = app.project.items;
  for (let i = 1; i <= items.length; i++) {
    const it = items[i];
    if (it instanceof CompItem && it.name === PALETTE_COMP) return it;
  }
  return null;
}

function paletteComp(): CompItem {
  const found = findPaletteComp();
  if (found) return found;
  const items = app.project.items;
  let folder: FolderItem | null = null;
  for (let i = 1; i <= items.length; i++) {
    const it = items[i];
    if (it instanceof FolderItem && it.name === 'Sahaj') folder = it;
  }
  if (!folder) folder = items.addFolder('Sahaj');
  const c = items.addComp(PALETTE_COMP, 400, 400, 1, 10, 30);
  c.parentFolder = folder;
  c.comment = 'Sahaj palettes: each layer is a palette and each Color Control a swatch. Linked colors find them by name, so keep these names. Edit the colors in Sahaj > Color.';
  return c;
}

function paletteLayer(comp: CompItem, id: string, create: boolean): Layer | null {
  for (let i = 1; i <= comp.numLayers; i++) if (comp.layer(i).name === 'P:' + id) return comp.layer(i);
  if (!create) return null;
  const l = comp.layers.addNull();
  l.name = 'P:' + id;
  return l;
}

function effects(layer: Layer): PropertyGroup {
  return layer.property('ADBE Effect Parade') as PropertyGroup;
}

function swatchEffect(layer: Layer, id: string): PropertyGroup | null {
  return (effects(layer).property('S:' + id) as PropertyGroup) || null;
}

function swatchColor(fx: PropertyGroup): Prop {
  return fx.property('ADBE Color Control-0001') as unknown as Prop;
}

/** Write the palette's colors into its layer (adding missing swatches); returns how many changed. */
function writeSwatches(layer: Layer, p: Palette): number {
  // The comment keeps the names, so a project carries its palettes to another machine.
  let comment = 'Sahaj palette: ' + oneLine(p.name);
  for (let i = 0; i < p.swatches.length; i++) comment += '\nS:' + p.swatches[i].id + '=' + oneLine(p.swatches[i].name);
  if (layer.comment !== comment) layer.comment = comment;
  let changed = 0;
  for (let i = 0; i < p.swatches.length; i++) {
    const s = p.swatches[i];
    let fx = swatchEffect(layer, s.id);
    if (!fx) {
      fx = effects(layer).addProperty('ADBE Color Control') as PropertyGroup;
      fx.name = 'S:' + s.id;
      fx = swatchEffect(layer, s.id) as PropertyGroup;
    }
    const rgb = hexToRgb(s.color) || [1, 1, 1];
    const prop = swatchColor(fx);
    const cur = prop.value as number[];
    if (Math.abs(cur[0] - rgb[0]) > 1e-6 || Math.abs(cur[1] - rgb[1]) > 1e-6 || Math.abs(cur[2] - rgb[2]) > 1e-6) {
      prop.setValue([rgb[0], rgb[1], rgb[2], 1] as never);
      changed++;
    }
  }
  return changed;
}

function ensurePalette(p: Palette): void {
  checkPalette(p);
  writeSwatches(paletteLayer(paletteComp(), p.id, true) as Layer, p);
}

function oneLine(s: string): string {
  return String(s).replace(/[\r\n]+/g, ' ');
}

function linkExpression(p: Palette, s: PaletteSwatch): string {
  return '// Sahaj palette: ' + oneLine(p.name) + ' / ' + oneLine(s.name) + '\ncomp("' + PALETTE_COMP + '").layer("P:' + p.id + '").effect("S:' + s.id + '")(1)';
}

function linkOf(p: Prop | null): { palette: string; swatch: string } | null {
  if (!p || !p.canSetExpression || !p.expression) return null;
  const m = LINK_RE.exec(p.expression);
  return m ? { palette: m[1], swatch: m[2] } : null;
}

function findSwatch(p: Palette, id: string): number {
  for (let i = 0; i < p.swatches.length; i++) if (p.swatches[i].id === id) return i;
  return -1;
}

function swatchRgb(s: PaletteSwatch): RGB {
  return hexToRgb(s.color) || [1, 1, 1];
}

function paletteRgbs(p: Palette): RGB[] {
  const out: RGB[] = [];
  for (let i = 0; i < p.swatches.length; i++) out.push(swatchRgb(p.swatches[i]));
  return out;
}

// ---- finding colors ----------------------------------------------------------------------------

function isColor(p: PropertyBase): boolean {
  return p.propertyType === PropertyType.PROPERTY && (p as unknown as Prop).propertyValueType === PropertyValueType.COLOR;
}

function isTextDoc(p: PropertyBase): boolean {
  return p.propertyType === PropertyType.PROPERTY && (p as unknown as Prop).propertyValueType === PropertyValueType.TEXT_DOCUMENT;
}

function shown(p: PropertyBase): boolean {
  try {
    return p.enabled !== false;
  } catch (e) {
    return true;
  }
}

/** Color properties under a group that are switched on (skips hidden effects, shape groups, fills, strokes). */
function eachShownColor(group: PropertyGroup | Layer, visit: (p: Prop) => void): void {
  const g = group as unknown as PropertyGroup;
  for (let i = 1; i <= g.numProperties; i++) {
    let c: PropertyBase | null = null;
    try {
      c = g.property(i) as unknown as PropertyBase;
    } catch (e) {
      c = null;
    }
    if (!c || !shown(c)) continue;
    if (c.propertyType === PropertyType.PROPERTY) {
      // Hidden properties (3D material colors of a 2D layer, for one) report no expressions.
      if (isColor(c) && (c as unknown as Prop).canSetExpression !== false) visit(c as unknown as Prop);
    } else eachShownColor(c as unknown as PropertyGroup, visit);
  }
}

/** Every color property under a layer, shown or not (for unlinking). */
function eachColor(layer: Layer, visit: (p: Prop) => void): void {
  eachLeaf(layer, (p) => {
    if (p.propertyValueType === PropertyValueType.COLOR) visit(p);
  });
}

/** "layer:i/j/k/" — a property's place in the timeline; a group's key prefixes its children's. */
function propKey(p: PropertyBase): string {
  let key = '';
  let cur: PropertyBase | null = p;
  while (cur && cur.propertyDepth > 0) {
    key = cur.propertyIndex + '/' + key;
    cur = cur.parentProperty as PropertyBase | null;
  }
  return layerOf(p).index + ':' + key;
}

function textDocProp(layer: Layer): Prop {
  return (layer.property('ADBE Text Properties') as PropertyGroup).property('ADBE Text Document') as unknown as Prop;
}

function hasTextStroke(layer: Layer): boolean {
  try {
    return !!(textDocProp(layer).value as TextDocument).applyStroke;
  } catch (e) {
    return false;
  }
}

function textSlots(layer: Layer, target: ColorTarget): Slot[] {
  const fill: Slot = { layer: layer, kind: 'text-fill', prop: null };
  const stroke: Slot = { layer: layer, kind: 'text-stroke', prop: null };
  if (target === 'stroke') return [stroke];
  if (target === 'both' && hasTextStroke(layer)) return [fill, stroke];
  return [fill];
}

/**
 * What the user pointed at in the timeline: selected color properties, Source Text, and colors
 * inside selected groups. After Effects also lists the parents of a selected property, so a group
 * counts only when nothing inside it is selected too.
 */
function selectedPropSlots(comp: CompItem, target: ColorTarget): Slot[] {
  const out: Slot[] = [];
  const seen: { [k: string]: boolean } = {};
  const sel = comp.selectedProperties as unknown as PropertyBase[];
  const keys: string[] = [];
  for (let i = 0; i < sel.length; i++) keys.push(propKey(sel[i]));
  const add = (s: Slot, key: string) => {
    if (seen[key]) return;
    seen[key] = true;
    out.push(s);
  };
  for (let i = 0; i < sel.length; i++) {
    const p = sel[i];
    if (isColor(p)) add({ layer: layerOf(p), kind: 'prop', prop: p as unknown as Prop }, keys[i]);
    else if (isTextDoc(p)) {
      const slots = textSlots(layerOf(p), target);
      for (let j = 0; j < slots.length; j++) add(slots[j], layerOf(p).index + ':' + slots[j].kind);
    } else if (p.propertyType !== PropertyType.PROPERTY) {
      let inner = false;
      for (let j = 0; j < keys.length; j++) {
        if (j !== i && keys[j].length > keys[i].length && keys[j].indexOf(keys[i]) === 0) {
          inner = true;
          break;
        }
      }
      if (inner) continue;
      eachShownColor(p as unknown as PropertyGroup, (c) => add({ layer: layerOf(c), kind: 'prop', prop: c }, propKey(c)));
    }
  }
  return out;
}

function fillEffect(layer: Layer, create: boolean): Prop | null {
  const fx = effects(layer);
  if (!fx) return null;
  let e = fx.property(FILL_EFFECT) as PropertyGroup;
  if (!e) {
    if (!create) return null;
    e = fx.addProperty('ADBE Fill') as PropertyGroup;
    e.name = FILL_EFFECT;
    e = fx.property(FILL_EFFECT) as PropertyGroup;
    try {
      e.selected = false;
    } catch (err) {
      // selection is cosmetic
    }
  }
  return e.property('ADBE Fill-0002') as unknown as Prop;
}

function textAnimatorColor(layer: Layer, stroke: boolean, create: boolean): Prop | null {
  const anims = (layer.property('ADBE Text Properties') as PropertyGroup).property('ADBE Text Animators') as PropertyGroup;
  const match = stroke ? 'ADBE Text Stroke Color' : 'ADBE Text Fill Color';
  let a = anims.property(TEXT_ANIMATOR) as PropertyGroup;
  if (a) {
    const p = (a.property('ADBE Text Animator Properties') as PropertyGroup).property(match);
    if (p) return p as unknown as Prop;
  }
  if (!create) return null;
  if (!a) {
    a = anims.addProperty('ADBE Text Animator') as PropertyGroup;
    a.name = TEXT_ANIMATOR;
    a = anims.property(TEXT_ANIMATOR) as PropertyGroup;
    (a.property('ADBE Text Selectors') as PropertyGroup).addProperty('ADBE Text Selector');
    a = anims.property(TEXT_ANIMATOR) as PropertyGroup;
  }
  (a.property('ADBE Text Animator Properties') as PropertyGroup).addProperty(match);
  a = anims.property(TEXT_ANIMATOR) as PropertyGroup;
  try {
    a.selected = false;
  } catch (err) {
    // selection is cosmetic
  }
  return (a.property('ADBE Text Animator Properties') as PropertyGroup).property(match) as unknown as Prop;
}

function shapeColors(layer: Layer): { fills: Prop[]; strokes: Prop[] } {
  const fills: Prop[] = [];
  const strokes: Prop[] = [];
  const walk = (g: PropertyGroup) => {
    for (let i = 1; i <= g.numProperties; i++) {
      const c = g.property(i) as unknown as PropertyBase;
      if (!shown(c)) continue;
      if (c.matchName === 'ADBE Vector Graphic - Fill') fills.push((c as unknown as PropertyGroup).property('ADBE Vector Fill Color') as unknown as Prop);
      else if (c.matchName === 'ADBE Vector Graphic - Stroke') strokes.push((c as unknown as PropertyGroup).property('ADBE Vector Stroke Color') as unknown as Prop);
      else if (c.propertyType !== PropertyType.PROPERTY) walk(c as unknown as PropertyGroup);
    }
  };
  walk(layer.property('ADBE Root Vectors Group') as PropertyGroup);
  return { fills: fills, strokes: strokes };
}

function isSolid(layer: Layer): boolean {
  const av = layer as AVLayer;
  return !!(av.source && av.source instanceof FootageItem && (av.source as FootageItem).mainSource instanceof SolidSource);
}

function solidOf(layer: Layer): SolidSource {
  return ((layer as AVLayer).source as FootageItem).mainSource as SolidSource;
}

function setSolid(layer: Layer, c: RGB): void {
  solidOf(layer).color = [c[0], c[1], c[2]];
}

/** The colors a layer shows, for the chosen target. `create`: a fill effect may be added later. */
function layerSlots(layer: Layer, target: ColorTarget, create: boolean): Slot[] {
  const out: Slot[] = [];
  if (layer instanceof ShapeLayer) {
    const c = shapeColors(layer);
    const useFill = target === 'fill' || target === 'both' || (target === 'auto' && c.fills.length > 0);
    const useStroke = target === 'stroke' || target === 'both' || (target === 'auto' && !c.fills.length);
    if (useFill) for (let i = 0; i < c.fills.length; i++) out.push({ layer: layer, kind: 'prop', prop: c.fills[i] });
    if (useStroke) for (let i = 0; i < c.strokes.length; i++) out.push({ layer: layer, kind: 'prop', prop: c.strokes[i] });
    return out;
  }
  if (layer instanceof TextLayer) return textSlots(layer, target);
  if (!(layer instanceof AVLayer)) return out;
  const av = layer as AVLayer;
  if (av.nullLayer || av.adjustmentLayer || !av.hasVideo || target === 'stroke') return out;
  const fx = fillEffect(layer, false);
  if (fx || create) out.push({ layer: layer, kind: 'layer-fill', prop: fx });
  else if (isSolid(layer)) out.push({ layer: layer, kind: 'solid', prop: null });
  return out;
}

/** Slots for the selection: selected color properties first, otherwise the selected layers. */
function slotsFor(comp: CompItem, target: ColorTarget, create: boolean, need: string): Slot[] {
  const fromProps = selectedPropSlots(comp, target);
  if (fromProps.length) return fromProps;
  const out: Slot[] = [];
  const solids: { [id: number]: boolean } = {};
  const sel = comp.selectedLayers;
  let locked = 0;
  for (let i = 0; i < sel.length; i++) {
    if (sel[i].locked) {
      locked++;
      continue;
    }
    const s = layerSlots(sel[i], target, create);
    for (let j = 0; j < s.length; j++) {
      if (s[j].kind === 'solid') {
        // Layers made from one solid share its color: change it once.
        const id = ((s[j].layer as AVLayer).source as FootageItem).id;
        if (solids[id]) continue;
        solids[id] = true;
      }
      out.push(s[j]);
    }
  }
  if (locked) warn(plural(locked, 'locked layer') + ' skipped.');
  if (!out.length) fail('NO_SELECTION', need);
  return out;
}

/** Every visible color in a layer, for extract and replace. */
function allSlots(layer: Layer): Slot[] {
  const out: Slot[] = [];
  if (layer instanceof CameraLayer || layer instanceof LightLayer) return out;
  eachShownColor(layer, (p) => {
    out.push({ layer: layer, kind: 'prop', prop: p });
  });
  if (layer instanceof TextLayer) {
    out.push({ layer: layer, kind: 'text-fill', prop: null });
    out.push({ layer: layer, kind: 'text-stroke', prop: null });
  }
  if (isSolid(layer)) out.push({ layer: layer, kind: 'solid', prop: null });
  return out;
}

function scopeLayers(scope: Scope): Layer[] {
  const out: Layer[] = [];
  if (scope === 'project') {
    requireProject();
    const items = app.project.items;
    for (let i = 1; i <= items.length; i++) {
      const it = items[i];
      if (it instanceof CompItem && it.name !== PALETTE_COMP) for (let j = 1; j <= it.numLayers; j++) out.push(it.layer(j));
    }
    return out;
  }
  const comp = requireComp();
  if (scope === 'selection') {
    for (let i = 0; i < comp.selectedLayers.length; i++) out.push(comp.selectedLayers[i]);
    if (!out.length) fail('NO_SELECTION', 'Select the layers to search, or search the whole composition.');
  } else for (let i = 1; i <= comp.numLayers; i++) out.push(comp.layer(i));
  return out;
}

/** Linked color properties in a scope (for a selection: the selected properties, else the layers). */
function linkedProps(scope: Scope): Prop[] {
  const out: Prop[] = [];
  if (scope === 'selection') {
    const comp = requireComp();
    const slots = selectedPropSlots(comp, 'both');
    for (let i = 0; i < slots.length; i++) {
      const p = slotProp(slots[i], false);
      if (p && linkOf(p)) out.push(p);
    }
    if (slots.length) return out;
  }
  const layers = scopeLayers(scope);
  for (let i = 0; i < layers.length; i++) {
    eachColor(layers[i], (p) => {
      if (linkOf(p)) out.push(p);
    });
  }
  return out;
}

function nowTime(): number {
  const c = activeCompOrNull();
  return c ? c.time : 0;
}

// ---- reading and writing ------------------------------------------------------------------------

function first3(v: unknown): RGB | null {
  const a = v as number[];
  return a && a.length >= 3 ? [a[0], a[1], a[2]] : null;
}

function slotProp(s: Slot, create: boolean): Prop | null {
  if (s.kind === 'prop') return s.prop;
  if (s.kind === 'text-fill' || s.kind === 'text-stroke') return textAnimatorColor(s.layer, s.kind === 'text-stroke', create);
  return s.prop || fillEffect(s.layer, create);
}

function readSlot(s: Slot, t: number): RGB | null {
  try {
    if (s.prop) return first3(s.prop.valueAtTime(t, false));
    if (s.kind === 'text-fill' || s.kind === 'text-stroke') {
      const stroke = s.kind === 'text-stroke';
      const anim = textAnimatorColor(s.layer, stroke, false);
      if (anim) return first3(anim.valueAtTime(t, false));
      const td = textDocProp(s.layer).valueAtTime(t, false) as TextDocument;
      if (stroke ? !td.applyStroke : !td.applyFill) return null;
      return first3(stroke ? td.strokeColor : td.fillColor);
    }
    if (isSolid(s.layer)) return first3(solidOf(s.layer).color);
  } catch (e) {
    // a color that cannot be read is skipped
  }
  return null;
}

function withAlpha(p: Prop, c: RGB): number[] {
  const cur = p.value as number[];
  return cur && cur.length > 3 ? [c[0], c[1], c[2], cur[3]] : [c[0], c[1], c[2]];
}

/** Set a color (at the playhead when it has keyframes). Returns true when an expression may hide it. */
function setColorProp(p: Prop, c: RGB, t: number): boolean {
  if (linkOf(p)) p.expression = '';
  const v = withAlpha(p, c);
  if (p.numKeys > 0) p.setValueAtTime(t, v as never);
  else p.setValue(v as never);
  return !!(p.expression && p.expressionEnabled);
}

/** Change every keyframe (or the value) of a color through `fn`; returns how many changed. */
function mapColorProp(p: Prop, t: number, fn: (c: RGB | null) => RGB | null): number {
  let n = 0;
  if (p.numKeys > 0) {
    for (let k = 1; k <= p.numKeys; k++) {
      const c = fn(first3(p.keyValue(k)));
      if (c) {
        p.setValueAtKey(k, withAlpha(p, c) as never);
        n++;
      }
    }
    return n;
  }
  const c = fn(first3(p.valueAtTime(t, true)));
  if (!c) return 0;
  p.setValue(withAlpha(p, c) as never);
  return 1;
}

/** Change a text layer's fill or stroke (in every Source Text keyframe); `fn` returns null to skip. */
function mapTextDoc(layer: Layer, stroke: boolean, t: number, fn: (c: RGB | null) => RGB | null): number {
  const p = textDocProp(layer);
  let n = 0;
  const edit = (td: TextDocument): TextDocument | null => {
    const on = stroke ? td.applyStroke : td.applyFill;
    const c = fn(on ? first3(stroke ? td.strokeColor : td.fillColor) : null);
    if (!c) return null;
    if (stroke) {
      td.applyStroke = true;
      td.strokeColor = [c[0], c[1], c[2]];
    } else {
      td.applyFill = true;
      td.fillColor = [c[0], c[1], c[2]];
    }
    n++;
    return td;
  };
  if (p.numKeys > 0) {
    for (let k = 1; k <= p.numKeys; k++) {
      const td = edit(p.keyValue(k) as TextDocument);
      if (td) p.setValueAtKey(k, td as never);
    }
  } else {
    const td = edit(p.valueAtTime(t, true) as TextDocument);
    if (td) p.setValue(td as never);
  }
  return n;
}

/** A plain color (drops a Sahaj link on that slot). Returns true when an expression may hide it. */
function writeSlot(s: Slot, c: RGB, t: number): boolean {
  if (s.kind === 'prop') return setColorProp(s.prop as Prop, c, t);
  if (s.kind === 'text-fill' || s.kind === 'text-stroke') {
    const stroke = s.kind === 'text-stroke';
    mapTextDoc(s.layer, stroke, t, () => c);
    const anim = textAnimatorColor(s.layer, stroke, false);
    return anim ? setColorProp(anim, c, t) : false;
  }
  if (s.kind === 'solid') {
    setSolid(s.layer, c);
    return false;
  }
  return setColorProp(fillEffect(s.layer, true) as Prop, c, t);
}

function linkSlot(s: Slot, p: Palette, sw: PaletteSwatch): boolean {
  const prop = slotProp(s, true);
  if (!prop || !prop.canSetExpression) return false;
  prop.expression = linkExpression(p, sw);
  return true;
}

function hiddenWarning(n: number): void {
  if (n) warn('Expressions may hide the new color on ' + plural(n, 'property', 'properties') + '.');
}

// ---- commands ------------------------------------------------------------------------------------

function apply(a: ColorApplyArgs): OpResult {
  const comp = requireComp();
  let sw: PaletteSwatch | null = null;
  if (a.link) {
    checkPalette(a.link.palette);
    const i = findSwatch(a.link.palette, a.link.swatchId);
    if (i < 0) fail('NOT_FOUND', 'That swatch is no longer in the palette.');
    sw = a.link.palette.swatches[i];
  }
  const slots = slotsFor(comp, a.target, true, 'Select layers or color properties to color.');
  const c = [a.color[0], a.color[1], a.color[2]];
  let n = 0;
  let hidden = 0;
  undoable(sw ? 'Link Color' : 'Apply Color', () => {
    if (sw && a.link) ensurePalette(a.link.palette);
    for (let i = 0; i < slots.length; i++) {
      if (sw && a.link) {
        if (linkSlot(slots[i], a.link.palette, sw)) n++;
      } else {
        if (writeSlot(slots[i], c, comp.time)) hidden++;
        n++;
      }
    }
  });
  hiddenWarning(hidden);
  if (sw && a.link) return { summary: 'Linked ' + plural(n, 'color') + ' to ' + sw.name + '.', count: n };
  return { summary: 'Colored ' + plural(n, 'property', 'properties') + '.', count: n };
}

function randomize(a: ColorRandomizeArgs): OpResult {
  const comp = requireComp();
  checkPalette(a.palette);
  const n = a.palette.swatches.length;
  if (!n) fail('INVALID_ARGS', 'This palette has no colors.');
  const slots = slotsFor(comp, a.target, true, 'Select layers or color properties to color.');
  const rnd = seeded(a.seed);
  let hidden = 0;
  undoable('Randomize Colors', () => {
    if (a.link) ensurePalette(a.palette);
    let prev = -1;
    for (let i = 0; i < slots.length; i++) {
      let k = Math.floor(rnd() * n);
      // Neighbours never share a swatch when there is a choice.
      if (n > 1 && k === prev) k = (k + 1 + Math.floor(rnd() * (n - 1))) % n;
      prev = k;
      const sw = a.palette.swatches[k];
      if (a.link) linkSlot(slots[i], a.palette, sw);
      else if (writeSlot(slots[i], swatchRgb(sw), comp.time)) hidden++;
    }
  });
  hiddenWarning(hidden);
  return { summary: 'Gave ' + plural(slots.length, 'property', 'properties') + ' random colors from ' + a.palette.name + '.', count: slots.length };
}

function syncPalette(a: { palette: Palette }): OpResult {
  if (!app.project) return { summary: '', count: 0 };
  checkPalette(a.palette);
  const comp = findPaletteComp();
  const layer = comp ? paletteLayer(comp, a.palette.id, false) : null;
  if (!comp || !layer) return { summary: '', count: 0 };
  let n = 0;
  undoable('Palette Colors', () => {
    n = writeSwatches(layer, a.palette);
  });
  return { summary: n ? 'Updated ' + plural(n, 'swatch', 'swatches') + ' in the project.' : '', count: n };
}

function extract(a: { tolerance: number }): ColorExtractResult {
  const comp = requireComp();
  const slots = selectedPropSlots(comp, 'both');
  if (!slots.length) {
    const list: Layer[] = [];
    if (comp.selectedLayers.length) for (let i = 0; i < comp.selectedLayers.length; i++) list.push(comp.selectedLayers[i]);
    else for (let i = 1; i <= comp.numLayers; i++) list.push(comp.layer(i));
    for (let i = 0; i < list.length; i++) {
      const s = allSlots(list[i]);
      for (let j = 0; j < s.length; j++) slots.push(s[j]);
    }
  }
  const found: RGB[] = [];
  for (let i = 0; i < slots.length; i++) {
    const c = readSlot(slots[i], comp.time);
    if (c) found.push(c);
  }
  const colors = dedupe(found, Math.max(0.001, a.tolerance)).slice(0, 64);
  if (!colors.length) fail('NOT_FOUND', 'No colors found. Select layers with fills, strokes, text, solids or color effects.');
  return { summary: 'Found ' + plural(colors.length, 'color') + '.', count: colors.length, colors: colors };
}

function replace(a: ColorReplaceArgs): OpResult {
  requireProject();
  const layers = scopeLayers(a.scope);
  const from = [a.from[0], a.from[1], a.from[2]];
  const to = [a.to[0], a.to[1], a.to[2]];
  const tol = Math.max(0.0005, a.tolerance);
  const t = nowTime();
  const match = (c: RGB | null): RGB | null => (c && distance(c, from) <= tol ? to : null);
  let n = 0;
  let linked = 0;
  undoable('Replace Color', () => {
    const solids: { [id: number]: boolean } = {};
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      if (l.locked) continue;
      const slots = allSlots(l);
      for (let j = 0; j < slots.length; j++) {
        const s = slots[j];
        if (s.kind === 'prop') {
          if (linkOf(s.prop)) linked++;
          else n += mapColorProp(s.prop as Prop, t, match);
        } else if (s.kind === 'solid') {
          const src = (l as AVLayer).source as FootageItem;
          if (solids[src.id]) continue;
          solids[src.id] = true;
          const c = match(first3(solidOf(l).color));
          if (c) {
            setSolid(l, c);
            n++;
          }
        } else n += mapTextDoc(l, s.kind === 'text-stroke', t, match);
      }
    }
  });
  if (linked) warn(plural(linked, 'linked color') + ' left as they are: they follow their palette.');
  return { summary: n ? 'Replaced ' + plural(n, 'color') + '.' : 'No matching colors found.', count: n };
}

function adjust(a: ColorAdjustArgs): OpResult {
  const comp = requireComp();
  const slots = slotsFor(comp, a.target, false, 'Select layers or color properties to adjust.');
  const fn = (c: RGB | null): RGB | null => (c ? adjustHsb(c, a.hue, a.saturation, a.brightness) : null);
  let n = 0;
  let linked = 0;
  undoable('Adjust Colors', () => {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const p = slotProp(s, false);
      if (p && linkOf(p)) {
        linked++;
        continue;
      }
      let done = 0;
      if (s.kind === 'text-fill' || s.kind === 'text-stroke') done += mapTextDoc(s.layer, s.kind === 'text-stroke', comp.time, fn);
      if (p) done += mapColorProp(p, comp.time, fn);
      else if (s.kind === 'solid') {
        const c = fn(first3(solidOf(s.layer).color));
        if (c) {
          setSolid(s.layer, c);
          done++;
        }
      }
      if (done) n++;
    }
  });
  if (linked) warn(plural(linked, 'linked color') + ' left as they are: adjust the palette instead.');
  return { summary: n ? 'Adjusted ' + plural(n, 'color') + '.' : 'Nothing to adjust.', count: n };
}

function swap(a: { target: ColorTarget }): OpResult {
  const comp = requireComp();
  const slots = slotsFor(comp, a.target, false, 'Select two color properties, or two layers, to swap their colors.');
  if (slots.length !== 2) fail('INVALID_SELECTION', 'Swap needs exactly two colors; the selection has ' + slots.length + '. Select two color properties, or two layers with one color each.');
  const pa = slotProp(slots[0], false);
  const pb = slotProp(slots[1], false);
  if ((pa && pa.numKeys) || (pb && pb.numKeys)) fail('INVALID_SELECTION', 'Swap works on colors without keyframes.');
  const ea = pa && linkOf(pa) ? pa.expression : '';
  const eb = pb && linkOf(pb) ? pb.expression : '';
  const ca = readSlot(slots[0], comp.time);
  const cb = readSlot(slots[1], comp.time);
  if (!ca || !cb) fail('NOT_FOUND', 'One of the two has no color to swap.');
  undoable('Swap Colors', () => {
    writeSlot(slots[0], cb as RGB, comp.time);
    writeSlot(slots[1], ca as RGB, comp.time);
    // Links travel with their colors.
    if (eb) (slotProp(slots[0], true) as Prop).expression = eb;
    if (ea) (slotProp(slots[1], true) as Prop).expression = ea;
  });
  return { summary: 'Swapped the two colors.', count: 2 };
}

function link(a: { palette: Palette; target: ColorTarget }): OpResult {
  const comp = requireComp();
  checkPalette(a.palette);
  if (!a.palette.swatches.length) fail('INVALID_ARGS', 'This palette has no colors.');
  const slots = slotsFor(comp, a.target, false, 'Select layers or color properties to link.');
  const list = paletteRgbs(a.palette);
  let n = 0;
  let far = 0;
  undoable('Link Colors', () => {
    ensurePalette(a.palette);
    for (let i = 0; i < slots.length; i++) {
      const c = readSlot(slots[i], comp.time);
      if (!c) continue;
      const k = nearest(c, list);
      if (distance(c, list[k]) > 0.08) far++;
      if (linkSlot(slots[i], a.palette, a.palette.swatches[k])) n++;
    }
  });
  if (far) warn(plural(far, 'color') + ' had no close match and took the nearest swatch.');
  return { summary: 'Linked ' + plural(n, 'color') + ' to ' + a.palette.name + '.', count: n };
}

function unlink(a: ColorScopeArgs): OpResult {
  const props = linkedProps(a.scope);
  const t = nowTime();
  let keyed = 0;
  if (props.length) {
    undoable('Unlink Colors', () => {
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        const v = p.valueAtTime(t, false);
        p.expression = '';
        if (p.numKeys > 0) keyed++;
        else p.setValue(v as never);
      }
    });
  }
  if (keyed) warn(plural(keyed, 'unlinked color') + ' had keyframes, which show again.');
  const where = a.scope === 'project' ? ' in the project' : a.scope === 'comp' ? ' in this composition' : ' in the selection';
  return { summary: props.length ? 'Unlinked ' + plural(props.length, 'color') + '; each keeps its current color.' : 'No linked colors' + where + '.', count: props.length };
}

function cycle(a: { palette: Palette; step: number }): OpResult {
  const comp = requireComp();
  checkPalette(a.palette);
  const n = a.palette.swatches.length;
  if (n < 2) fail('INVALID_ARGS', 'Cycling needs a palette with two or more colors.');
  const slots = slotsFor(comp, 'both', false, 'Select layers or color properties linked to this palette.');
  const todo: { p: Prop; k: number }[] = [];
  let other = 0;
  for (let i = 0; i < slots.length; i++) {
    const p = slotProp(slots[i], false);
    const l = linkOf(p);
    if (!p || !l) continue;
    if (l.palette !== a.palette.id) other++;
    else todo.push({ p: p, k: findSwatch(a.palette, l.swatch) });
  }
  if (!todo.length) fail('NOT_FOUND', 'Nothing selected is linked to ' + a.palette.name + '. Link colors first.');
  undoable('Cycle Colors', () => {
    ensurePalette(a.palette);
    const step = a.step < 0 ? -1 : 1;
    for (let i = 0; i < todo.length; i++) {
      const k = ((((todo[i].k < 0 ? 0 : todo[i].k) + step) % n) + n) % n;
      todo[i].p.expression = linkExpression(a.palette, a.palette.swatches[k]);
    }
  });
  if (other) warn(plural(other, 'color') + ' linked to another palette left as they are.');
  return { summary: 'Moved ' + plural(todo.length, 'color') + ' to the ' + (a.step < 0 ? 'previous' : 'next') + ' swatch.', count: todo.length };
}

function retarget(a: ColorRetargetArgs): OpResult {
  requireProject();
  checkPalette(a.palette);
  const n = a.palette.swatches.length;
  if (!n) fail('INVALID_ARGS', 'This palette has no colors.');
  const props = linkedProps(a.scope);
  const pc = findPaletteComp();
  const list = paletteRgbs(a.palette);
  const t = nowTime();
  const todo: { p: Prop; k: number }[] = [];
  for (let i = 0; i < props.length; i++) {
    const l = linkOf(props[i]) as { palette: string; swatch: string };
    if (l.palette === a.palette.id) continue;
    const layer = pc ? paletteLayer(pc, l.palette, false) : null;
    const fx = layer ? swatchEffect(layer, l.swatch) : null;
    let k = -1;
    if (a.match === 'order' && layer && fx) {
      // Position among the old palette's swatches, in the order they were added.
      let at = 0;
      const all = effects(layer);
      for (let j = 1; j <= all.numProperties && all.property(j).name !== fx.name; j++) if (/^S:/.test(all.property(j).name)) at++;
      k = at % n;
    } else {
      const c = fx ? first3(swatchColor(fx).value) : first3(props[i].valueAtTime(t, false));
      k = c ? nearest(c, list) : 0;
    }
    todo.push({ p: props[i], k: k < 0 ? 0 : k });
  }
  if (!todo.length) {
    return { summary: props.length ? 'Everything here already uses ' + a.palette.name + '.' : 'No linked colors found. Link colors to a palette first.', count: 0 };
  }
  undoable('Switch Palette', () => {
    ensurePalette(a.palette);
    for (let i = 0; i < todo.length; i++) todo[i].p.expression = linkExpression(a.palette, a.palette.swatches[todo[i].k]);
  });
  return { summary: 'Switched ' + plural(todo.length, 'color') + ' to ' + a.palette.name + '.', count: todo.length };
}

function projectPalettes(): { palettes: Palette[] } {
  const out: Palette[] = [];
  const comp = app.project ? findPaletteComp() : null;
  if (!comp) return { palettes: out };
  for (let i = 1; i <= comp.numLayers; i++) {
    const l = comp.layer(i);
    const m = /^P:([A-Za-z0-9_-]+)$/.exec(l.name);
    if (!m) continue;
    let name = m[1];
    const names: { [id: string]: string } = {};
    const lines = String(l.comment || '').split(/\r\n|\r|\n/);
    for (let j = 0; j < lines.length; j++) {
      const a = /^Sahaj palette: (.*)$/.exec(lines[j]);
      if (a) name = a[1];
      const b = /^S:([A-Za-z0-9_-]+)=(.*)$/.exec(lines[j]);
      if (b) names[b[1]] = b[2];
    }
    const swatches: PaletteSwatch[] = [];
    const fx = effects(l);
    for (let j = 1; j <= fx.numProperties; j++) {
      const e = fx.property(j) as PropertyGroup;
      const s = /^S:([A-Za-z0-9_-]+)$/.exec(e.name);
      if (!s || e.matchName !== 'ADBE Color Control') continue;
      const c = swatchColor(e).value as number[];
      swatches.push({ id: s[1], name: names[s[1]] || 'Color ' + (swatches.length + 1), color: rgbToHex([c[0], c[1], c[2]]) });
    }
    out.push({ id: m[1], name: name, swatches: swatches });
  }
  return { palettes: out };
}

function selectLinked(a: { paletteId: string; swatchId: string | null }): OpResult {
  const comp = requireComp();
  const hits: boolean[] = [];
  let n = 0;
  for (let i = 1; i <= comp.numLayers; i++) {
    let hit = false;
    eachColor(comp.layer(i), (p) => {
      const l = hit ? null : linkOf(p);
      if (l && l.palette === a.paletteId && (!a.swatchId || l.swatch === a.swatchId)) hit = true;
    });
    hits[i] = hit;
    if (hit) n++;
  }
  const what = a.swatchId ? 'this swatch' : 'this palette';
  if (!n) return { summary: 'No layers in this composition use ' + what + '.', count: 0 };
  for (let i = 1; i <= comp.numLayers; i++) {
    try {
      comp.layer(i).selected = hits[i];
    } catch (e) {
      // locked layers keep their selection state
    }
  }
  return { summary: 'Selected ' + plural(n, 'layer') + ' using ' + what + '.', count: n };
}

export function registerColor(): void {
  handle('color.apply', apply);
  handle('color.randomize', randomize);
  handle('color.syncPalette', syncPalette);
  handle('color.extract', extract);
  handle('color.replace', replace);
  handle('color.adjust', adjust);
  handle('color.swap', swap);
  handle('color.link', link);
  handle('color.unlink', unlink);
  handle('color.cycle', cycle);
  handle('color.retarget', retarget);
  handle('color.selectLinked', selectLinked);
  handle('color.projectPalettes', projectPalettes);
}
