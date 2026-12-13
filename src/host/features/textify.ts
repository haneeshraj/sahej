/**
 * Textify (host): two text animators, "Textify In" and "Textify Out", each with an Expression
 * Selector that times the pieces (src/core/textify.ts), and three sliders under Effects. Plus the
 * extras: RGB Split, Reflection, Shadow and Clip to Box.
 */
import type { TextifyArgs, TextifyExtra, TextifyResult } from '../../shared/api/textify.ts';
import {
  BASED_ON_VALUE,
  BOUNCE_CONTROL,
  SPEED_CONTROL,
  STAGGER_CONTROL,
  TEXTIFY_CONTROLS,
  TEXTIFY_IN,
  TEXTIFY_OUT,
  animatorValues,
  buildTextifyExpression,
  isTextifyExpression,
  normalizeTextify,
  pivotValue,
  propList,
  sameProps,
  textifySpec,
} from '../../core/textify.ts';
import type { TextifyControls, TextifyProp, TextifyRecipe } from '../../core/textify.ts';
import { effectNames, quote } from '../../core/motion-expr.ts';
import type { Box } from '../../core/xform.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural } from '../runtime/util.ts';
import { requireComp, undoable, withUnlocked } from '../ae/comp.ts';
import type { Prop } from '../ae/keys.ts';
import { selectedLayers } from '../ae/selection.ts';
import { propsWithExpression } from '../ae/walk.ts';
import { is3D, layerBounds, layerRect, movePosition, positionParts, rotationProps, scaleProp } from '../ae/transform.ts';

const SLIDER = 'ADBE Slider Control';

function textProps(layer: Layer): PropertyGroup {
  return layer.property('ADBE Text Properties') as PropertyGroup;
}

function animators(layer: Layer): PropertyGroup {
  return textProps(layer).property('ADBE Text Animators') as PropertyGroup;
}

function effects(layer: Layer): PropertyGroup {
  return layer.property('ADBE Effect Parade') as PropertyGroup;
}

function uniqueLayerName(comp: CompItem, base: string): string {
  const taken: { [n: string]: boolean } = {};
  for (let i = 1; i <= comp.numLayers; i++) taken[comp.layer(i).name] = true;
  if (!taken[base]) return base;
  for (let k = 2; ; k++) if (!taken[base + ' ' + k]) return base + ' ' + k;
}

function uniqueItemName(base: string): string {
  const taken: { [n: string]: boolean } = {};
  for (let i = 1; i <= app.project.numItems; i++) taken[app.project.item(i).name] = true;
  if (!taken[base]) return base;
  for (let k = 2; ; k++) if (!taken[base + ' ' + k]) return base + ' ' + k;
}

// ---- Textify ------------------------------------------------------------------------------------

/** The Textify expressions of an animator's selectors ('' when it has none). */
function textifyExpressions(anim: PropertyGroup): string[] {
  const out: string[] = [];
  const sels = anim.property('ADBE Text Selectors') as PropertyGroup;
  if (!sels) return out;
  for (let i = 1; i <= sels.numProperties; i++) {
    const s = sels.property(i) as PropertyGroup;
    if (s.matchName !== 'ADBE Text Expressible Selector') continue;
    const amount = s.property('ADBE Text Expressible Amount') as unknown as Prop;
    if (amount && isTextifyExpression(amount.expression)) out.push(amount.expression);
  }
  return out;
}

/** Takes the Textify animators off; returns the names of the controls they read. */
function removeAnimators(layer: Layer): string[] {
  const names: string[] = [];
  for (let i = animators(layer).numProperties; i >= 1; i--) {
    const a = animators(layer).property(i) as PropertyGroup;
    const exprs = textifyExpressions(a);
    if (!exprs.length) continue;
    for (let k = 0; k < exprs.length; k++) {
      const used = effectNames(exprs[k]);
      for (let u = 0; u < used.length; u++) names.push(used[u]);
    }
    a.remove();
  }
  return names;
}

/** Removes these sliders when no expression on the layer reads them any more. */
function removeUnusedSliders(layer: Layer, names: string[]): void {
  for (let i = 0; i < names.length; i++) {
    const ref = 'effect(' + quote(names[i]) + ')';
    if (propsWithExpression([layer], (e) => e.indexOf(ref) >= 0).length) continue;
    const found = effects(layer).property(names[i]) as PropertyGroup;
    if (found && found.matchName === SLIDER) found.remove();
  }
}

/** The layer's Slider Control called `name`, set to `value` (made if missing; a fresh name when that one is not a slider). */
function slider(layer: Layer, name: string, value: number): string {
  let use = name;
  for (let n = 2; n < 100; n++) {
    const found = effects(layer).property(use) as PropertyGroup;
    if (!found) break;
    if (found.matchName === SLIDER) {
      (found.property(1) as unknown as Prop).setValue(value);
      return use;
    }
    use = name + ' ' + n;
  }
  const made = effects(layer).addProperty(SLIDER) as PropertyGroup;
  made.name = use;
  (made.property(1) as unknown as Prop).setValue(value);
  return use;
}

function addAnimator(layer: TextLayer, name: string, side: 'in' | 'out', props: TextifyProp[], r: TextifyRecipe, controls: TextifyControls): void {
  const made = animators(layer).addProperty('ADBE Text Animator') as PropertyGroup;
  made.name = name;
  const at = made.propertyIndex;
  // Looked up again each time: adding a property can invalidate references to its neighbours.
  const anim = () => animators(layer).property(at) as PropertyGroup;
  // X and Y Position (and Anchor) share one property.
  const values = animatorValues(props);
  for (let i = 0; i < values.length; i++) {
    (anim().property('ADBE Text Animator Properties') as PropertyGroup).addProperty(values[i].matchName);
    const p = (anim().property('ADBE Text Animator Properties') as PropertyGroup).property(values[i].matchName) as unknown as Prop;
    p.setValue(values[i].value as never);
  }
  const sel = (anim().property('ADBE Text Selectors') as PropertyGroup).addProperty('ADBE Text Expressible Selector') as PropertyGroup;
  sel.name = side === 'in' ? 'In' : 'Out';
  const s = (anim().property('ADBE Text Selectors') as PropertyGroup).property(1) as PropertyGroup;
  (s.property('ADBE Text Range Type2') as unknown as Prop).setValue(BASED_ON_VALUE[r.basedOn]);
  (s.property('ADBE Text Expressible Amount') as unknown as Prop).expression = buildTextifyExpression(side, r.basedOn, r.order, controls);
}

function needs3D(props: TextifyProp[]): boolean {
  for (let i = 0; i < props.length; i++) {
    const s = textifySpec(props[i].id);
    if (s && s.needs3D) return true;
  }
  return false;
}

function pickText(comp: CompItem, verb: string): TextLayer[] {
  const sel = selectedLayers(comp);
  const out: TextLayer[] = [];
  for (let i = 0; i < sel.length; i++) if (sel[i] instanceof TextLayer) out.push(sel[i] as TextLayer);
  if (!sel.length) fail('NO_SELECTION', 'Select the text layers to ' + verb + '.');
  if (!out.length) fail('INVALID_SELECTION', 'Textify works on text layers: select some to ' + verb + '.');
  if (out.length < sel.length) {
    const n = sel.length - out.length;
    warn(plural(n, 'selected layer') + (n === 1 ? ' is' : ' are') + ' not text: left alone.');
  }
  return out;
}

function describe(r: TextifyRecipe): string {
  const ins = r.inProps;
  const outs = r.outProps;
  const parts: string[] = [];
  if (ins.length) parts.push('in with ' + propList(ins));
  if (outs.length) parts.push(ins.length && sameProps(ins, outs) ? 'out the same way' : 'out with ' + propList(outs));
  return parts.join(', ');
}

function textifyApply(raw: TextifyArgs): TextifyResult {
  const comp = requireComp();
  const r = normalizeTextify(raw);
  const ins = r.inProps;
  const outs = r.outProps;
  if (!ins.length && !outs.length) fail('INVALID_ARGS', 'Choose an effect for the text to animate with, such as Opacity or Scale.');
  const layers = pickText(comp, 'animate');
  const want3D = needs3D(ins) || needs3D(outs);
  return undoable('Textify', () => {
    let replaced = 0;
    let made3D = 0;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      withUnlocked(layer, () => {
        // Adding X or Y Rotation switches per-character 3D on by itself: note whether it was on.
        const was3D = layer.threeDPerChar;
        const old = removeAnimators(layer);
        if (old.length) replaced++;
        const controls: TextifyControls = {
          stagger: slider(layer, STAGGER_CONTROL, r.stagger),
          speed: slider(layer, SPEED_CONTROL, r.speed),
          bounce: slider(layer, BOUNCE_CONTROL, r.bounce),
        };
        if (ins.length) addAnimator(layer, TEXTIFY_IN, 'in', ins, r, controls);
        if (outs.length) addAnimator(layer, TEXTIFY_OUT, 'out', outs, r, controls);
        // Sliders an earlier Textify read under other names ("Textify Speed 2") go when unused.
        const stale: string[] = [];
        for (let k = 0; k < old.length; k++) if (old[k] !== controls.stagger && old[k] !== controls.speed && old[k] !== controls.bounce) stale.push(old[k]);
        removeUnusedSliders(layer, stale);
        const more = textProps(layer).property('ADBE Text More Options') as PropertyGroup;
        (more.property('ADBE Text Anchor Point Option') as unknown as Prop).setValue(pivotValue(r.pivot, r.basedOn));
        if (want3D && !layer.threeDPerChar) layer.threeDPerChar = true;
        if (want3D && !was3D) made3D++;
      });
    }
    if (made3D) warn('Turned on per-character 3D for ' + plural(made3D, 'layer') + ': X and Y Rotation need it.');
    const what = describe(r);
    return {
      summary: (replaced === layers.length ? 'Re-textified ' : 'Textified ') + plural(layers.length, 'text layer') + ': ' + what + '.',
      count: layers.length,
      layers: layers.length,
    };
  });
}

function textifyRemove(): TextifyResult {
  const comp = requireComp();
  const layers = pickText(comp, 'take Textify off');
  return undoable('Remove Textify', () => {
    let n = 0;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      withUnlocked(layer, () => {
        const used = removeAnimators(layer);
        if (!used.length) return;
        n++;
        removeUnusedSliders(layer, used.concat(TEXTIFY_CONTROLS));
      });
    }
    if (!n) fail('NOT_FOUND', 'The selected text layers have no Textify to remove.');
    return { summary: 'Removed Textify from ' + plural(n, 'text layer') + '.', count: n, layers: n };
  });
}

// ---- extras -------------------------------------------------------------------------------------

/** Layers with pictures of their own: not nulls, adjustment layers, cameras, lights or audio. */
function isVisual(layer: Layer): boolean {
  // Text and shape layers are not instances of AVLayer in ExtendScript, though they share its properties.
  if (!(layer instanceof AVLayer || layer instanceof TextLayer || layer instanceof ShapeLayer)) return false;
  const av = layer as AVLayer;
  return av.hasVideo && !av.nullLayer && !av.adjustmentLayer;
}

/** The current time, kept inside the layer's span: where it is measured. */
function measureTime(comp: CompItem, layer: Layer): number {
  return Math.max(layer.inPoint, Math.min(comp.time, layer.outPoint - comp.frameDuration));
}

function clearProp(p: Prop | null, value: any): void {
  if (!p) return;
  if (p.expression) p.expression = '';
  while (p.numKeys > 0) p.removeKey(p.numKeys);
  p.setValue(value as never);
}

function tprop(layer: Layer, matchName: string): Prop {
  return (layer.property('ADBE Transform Group') as PropertyGroup).property(matchName) as unknown as Prop;
}

/** Copies of a text layer show the original's text, so editing the original edits them too. */
function linkText(copy: Layer, source: string): void {
  if (!(copy instanceof TextLayer)) return;
  const doc = textProps(copy).property('ADBE Text Document') as unknown as Prop;
  doc.expression = source + '.text.sourceText';
}

/**
 * Three copies of the layer, each keeping one colour channel, pushed apart. The lowest (red) keeps
 * the layer's blend mode and the two above add onto it, so at a Split of 0 they add up to the
 * layer exactly, over any background.
 */
function rgbSplit(comp: CompItem, layer: AVLayer): void {
  const base = layer.name;
  const channels = [
    { name: 'Blue', off: ['ADBE Set Channels-0002', 'ADBE Set Channels-0004'], dir: 1, seed: 3 },
    { name: 'Green', off: ['ADBE Set Channels-0002', 'ADBE Set Channels-0006'], dir: 0, seed: 2 },
    { name: 'Red', off: ['ADBE Set Channels-0004', 'ADBE Set Channels-0006'], dir: -1, seed: 1 },
  ];
  const ctlName = uniqueLayerName(comp, base + ' RGB Split');
  const copies: Layer[] = [];
  for (let c = 0; c < channels.length; c++) {
    const ch = channels[c];
    const copy = layer.duplicate();
    copy.name = uniqueLayerName(comp, base + ' ' + ch.name);
    effects(copy).addProperty('ADBE Set Channels');
    const set = effects(copy).property(effects(copy).numProperties) as PropertyGroup;
    set.name = 'RGB Split ' + ch.name;
    for (let k = 0; k < ch.off.length; k++) (set.property(ch.off[k]) as unknown as Prop).setValue(10); // Full Off
    if (ch.name !== 'Red') (copy as AVLayer).blendingMode = BlendingMode.ADD;
    const head = [
      '// Sahaj RGB Split · ' + ch.name.toLowerCase() + ': the "Split" and "Jitter" sliders on ' + quote(ctlName) + ' move it',
      'var c = thisComp.layer(' + quote(ctlName) + '), s = c.effect("Split")(1).value, j = c.effect("Jitter")(1).value;',
      'var o = [' + ch.dir + ' * s, 0];',
      'if (j > 0) { seedRandom(' + ch.seed + ', false); var w = wiggle(j, s) - value; o = [o[0] + w[0], o[1] + w[1]]; }',
    ];
    const parts = positionParts(copy);
    for (let k = 0; k < parts.length; k++) {
      const dims = parts[k].dims;
      parts[k].prop.expression = head.concat(dims.length > 1 ? ['value + (value.length > 2 ? [o[0], o[1], 0] : o);'] : ['value + ' + (dims[0] === 2 ? '0' : 'o[' + dims[0] + ']') + ';']).join('\n');
    }
    linkText(copy, 'thisComp.layer(' + quote(base) + ')');
    copies.push(copy);
  }
  const ctl = comp.layers.addNull();
  ctl.name = ctlName;
  ctl.moveBefore(copies[0]);
  ctl.label = layer.label;
  slider(ctl, 'Split', 8);
  slider(ctl, 'Jitter', 0);
  layer.enabled = false;
}

/** A copy flipped under the text, parented to it: a fading reflection, or a squashed dark shadow. */
function mirrored(comp: CompItem, layer: AVLayer, kind: 'reflection' | 'shadow'): boolean {
  const t = measureTime(comp, layer);
  const rect: Box | null = layerRect(layer, t, { extents: false, masks: true, ignoreTextAnimators: true });
  if (!rect) return false;
  const bottom = rect.max[1];
  const height = Math.max(1, rect.max[1] - rect.min[1]);
  const squash = kind === 'shadow' ? 0.4 : 1;
  const copy = layer.duplicate() as AVLayer;
  copy.name = uniqueLayerName(comp, layer.name + (kind === 'shadow' ? ' Shadow' : ' Reflection'));
  copy.moveAfter(layer);
  copy.parent = layer;
  const three = is3D(copy);
  // Where the copy's anchor goes in the original's space, so its bottom edge meets the original's.
  const a = tprop(copy, 'ADBE Anchor Point').valueAtTime(t, false) as number[];
  const at = [a[0], bottom + squash * (bottom - a[1]), three ? a[2] : 0];
  const parts = positionParts(copy);
  for (let k = 0; k < parts.length; k++) {
    const dims = parts[k].dims;
    const v: number[] = [];
    for (let d = 0; d < dims.length; d++) v.push(at[dims[d]]);
    clearProp(parts[k].prop, dims.length > 1 ? v : v[0]);
  }
  clearProp(scaleProp(copy), three ? [100, -100 * squash, 100] : [100, -100 * squash]);
  const rot = rotationProps(copy);
  clearProp(rot.z, 0);
  clearProp(rot.x, 0);
  clearProp(rot.y, 0);
  clearProp(rot.orientation, [0, 0, 0]);
  const opacity = tprop(copy, 'ADBE Opacity');
  clearProp(opacity, 100);
  const share = kind === 'shadow' ? 0.35 : 0.3;
  opacity.expression = '// Sahaj ' + (kind === 'shadow' ? 'Shadow' : 'Reflection') + ': follows the text\'s opacity\nparent.transform.opacity * ' + share + ';';
  if (kind === 'reflection') {
    // A feathered mask keeps the part near the text and fades the rest (the copy's top, before the flip).
    const masks = copy.property('ADBE Mask Parade') as PropertyGroup;
    masks.addProperty('ADBE Mask Atom');
    const m = masks.property(masks.numProperties) as PropertyGroup;
    m.name = 'Reflection fade';
    const feather = Math.round(height * 0.45);
    const pad = feather * 2 + 10;
    const shape = new Shape();
    const x0 = rect.min[0] - pad;
    const x1 = rect.max[0] + pad;
    const y0 = bottom - height * 0.55;
    const y1 = bottom + pad;
    shape.vertices = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    shape.closed = true;
    (m.property('ADBE Mask Shape') as unknown as Prop).setValue(shape as never);
    (m.property('ADBE Mask Feather') as unknown as Prop).setValue([feather, feather] as never);
  } else {
    effects(copy).addProperty('ADBE Fill');
    const fill = effects(copy).property(effects(copy).numProperties) as PropertyGroup;
    fill.name = 'Shadow color';
    (fill.property('ADBE Fill-0002') as unknown as Prop).setValue([0, 0, 0, 1] as never);
    effects(copy).addProperty('ADBE Gaussian Blur 2');
    const blur = effects(copy).property(effects(copy).numProperties) as PropertyGroup;
    blur.name = 'Shadow softness';
    (blur.property('ADBE Gaussian Blur 2-0001') as unknown as Prop).setValue(Math.max(4, Math.round(height * 0.12)));
    (blur.property('ADBE Gaussian Blur 2-0003') as unknown as Prop).setValue(0);
  }
  linkText(copy, 'parent');
  return true;
}

/** Precompose the layer into a composition the size of its box, so pieces moving outside it are hidden. */
function clipToBox(comp: CompItem, layer: AVLayer): string | null {
  if (layer.parent) return layer.name + ' has a parent';
  if (is3D(layer)) return layer.name + ' is 3D';
  const t = measureTime(comp, layer);
  const b = layerBounds(layer, t, { extents: false, masks: true, ignoreTextAnimators: true });
  if (!b) return layer.name + ' has no size';
  const x0 = Math.floor(b.min[0]);
  const y0 = Math.floor(b.min[1]);
  const w = Math.max(4, Math.min(30000, Math.ceil(b.max[0]) - x0));
  const h = Math.max(4, Math.min(30000, Math.ceil(b.max[1]) - y0));
  const index = layer.index;
  const inner = comp.layers.precompose([index], uniqueItemName(layer.name + ' Box'), true);
  for (let i = 1; i <= inner.numLayers; i++) {
    const l = inner.layer(i);
    if (l.parent) continue;
    withUnlocked(l, () => movePosition(l, 'all', 0, () => [-x0, -y0, 0]));
  }
  inner.width = w;
  inner.height = h;
  const box = comp.layer(index) as AVLayer;
  clearProp(tprop(box, 'ADBE Anchor Point'), [w / 2, h / 2]);
  const parts = positionParts(box);
  const at = [x0 + w / 2, y0 + h / 2];
  for (let k = 0; k < parts.length; k++) {
    const dims = parts[k].dims;
    clearProp(parts[k].prop, dims.length > 1 ? [at[0], at[1]] : at[dims[0]]);
  }
  return null;
}

const EXTRA_TITLE: { [k: string]: string } = { rgbSplit: 'RGB Split', reflection: 'Reflection', shadow: 'Shadow', clip: 'Clip to Box' };

function textifyExtra(a: { kind: TextifyExtra }): TextifyResult {
  const comp = requireComp();
  const kind = a && EXTRA_TITLE.hasOwnProperty(a.kind) ? a.kind : null;
  if (!kind) fail('INVALID_ARGS', 'Unknown extra.');
  const title = EXTRA_TITLE[kind];
  const sel = selectedLayers(comp);
  if (!sel.length) fail('NO_SELECTION', 'Select the layers to give ' + (kind === 'clip' ? 'a box' : 'a ' + title.toLowerCase()) + '.');
  const layers: AVLayer[] = [];
  for (let i = 0; i < sel.length; i++) if (isVisual(sel[i])) layers.push(sel[i] as AVLayer);
  if (!layers.length) fail('INVALID_SELECTION', 'Select layers with something to see: text, shapes, footage or solids.');
  if (layers.length < sel.length) warn(plural(sel.length - layers.length, 'selected layer') + ' with nothing to see (nulls, adjustment layers, cameras, lights): left alone.');
  return undoable(title, () => {
    let n = 0;
    const skipped: string[] = [];
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (layer.locked) {
        skipped.push(layer.name + ' is locked');
        continue;
      }
      if (kind === 'rgbSplit') {
        rgbSplit(comp, layer);
        n++;
      } else if (kind === 'clip') {
        const why = clipToBox(comp, layer);
        if (why) skipped.push(why);
        else n++;
      } else if (mirrored(comp, layer, kind)) n++;
      else skipped.push(layer.name + ' has no size');
    }
    if (skipped.length) warn('Skipped: ' + skipped.join('; ') + '.');
    if (!n) fail('INVALID_SELECTION', 'Nothing could take ' + title + ': ' + skipped.join('; ') + '.');
    const done =
      kind === 'rgbSplit'
        ? 'Split ' + plural(n, 'layer') + ' into red, green and blue copies (the originals are hidden); move them apart with the Split and Jitter sliders on the RGB Split null.'
        : kind === 'clip'
          ? 'Put ' + plural(n, 'layer') + ' in a box of ' + (n === 1 ? 'its' : 'their') + ' own size: whatever moves outside it is hidden.'
          : 'Added a ' + title.toLowerCase() + ' under ' + plural(n, 'layer') + '.';
    return { summary: done, count: n, layers: n };
  });
}

export function registerTextify(): void {
  handle('textify.apply', textifyApply);
  handle('textify.remove', textifyRemove);
  handle('textify.extra', textifyExtra);
}
