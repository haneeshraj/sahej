/**
 * Split (host): Split Text (a text layer per letter, word or line) and Split Shapes (a
 * shape layer per top-level group). Every new layer is a duplicate of the original, trimmed to
 * its piece, so effects, parenting, timing and styles come along; each stays where it was.
 */
import type { ExplodeArgs, SplitResult, SplitTextArgs } from '../../shared/api/split.ts';
import { pieceName, splitPieces } from '../../core/split-text.ts';
import type { Box2, SplitBy } from '../../core/split-text.ts';
import { groupMatrix } from '../../core/vertex-nulls.ts';
import { center, mul, pathBounds, transformRect, unionOf } from '../../core/xform.ts';
import type { Box, Mat } from '../../core/xform.ts';
import { handle, warn } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { plural } from '../runtime/util.ts';
import { requireComp, undoable, withUnlocked } from '../ae/comp.ts';
import type { Prop } from '../ae/keys.ts';
import { selectedLayers } from '../ae/selection.ts';
import { layerRect, moveAnchor } from '../ae/transform.ts';
import { setAnchor } from './layout.ts';

const VECTOR_GROUP = 'ADBE Vector Group';
const ROOT_VECTORS = 'ADBE Root Vectors Group';
const MAX_PIECES = 500;
/** Create Shapes from Text, should its name not be found (After Effects 2025). */
const CREATE_SHAPES_FROM_TEXT = 3781;

function selectOnly(comp: CompItem, layers: Layer[]): void {
  const sel = comp.selectedLayers;
  for (let i = sel.length - 1; i >= 0; i--) sel[i].selected = false;
  for (let i = 0; i < layers.length; i++) layers[i].selected = true;
}

function finishOriginal(layer: Layer, original: string): void {
  withUnlocked(layer, () => {
    if (original === 'delete') layer.remove();
    else layer.enabled = false;
  });
}

// ---- Split Text -----------------------------------------------------------------------------------

function textDocument(layer: Layer): Prop {
  return (layer.property('ADBE Text Properties') as PropertyGroup).property('ADBE Text Document') as unknown as Prop;
}

/** The ink box of everything inside a shape group, in the layer's space. */
function groupBox(group: PropertyGroup, outer: Mat | null, t: number): Box | null {
  const tr = group.property('ADBE Vector Transform Group') as PropertyGroup;
  const num = (m: string) => (tr.property(m) as unknown as Prop).valueAtTime(t, false);
  const own = groupMatrix({
    anchor: num('ADBE Vector Anchor'),
    position: num('ADBE Vector Position'),
    scale: num('ADBE Vector Scale'),
    skew: num('ADBE Vector Skew'),
    skewAxis: num('ADBE Vector Skew Axis'),
    rotation: num('ADBE Vector Rotation'),
  });
  const m = outer ? mul(outer, own) : own;
  const boxes: Box[] = [];
  const contents = group.property('ADBE Vectors Group') as PropertyGroup;
  for (let i = 1; i <= contents.numProperties; i++) {
    const item = contents.property(i) as PropertyGroup;
    if (item.matchName === VECTOR_GROUP) {
      const b = groupBox(item, m, t);
      if (b) boxes.push(b);
    } else if (item.matchName === 'ADBE Vector Shape - Group') {
      const shape = (item.property('ADBE Vector Shape') as unknown as Prop).valueAtTime(t, false) as Shape;
      if (shape && shape.vertices && shape.vertices.length) boxes.push(transformRect(m, pathBounds(shape.vertices, shape.inTangents, shape.outTangents, shape.closed)));
    }
  }
  return boxes.length ? unionOf(boxes) : null;
}

/**
 * One ink box per drawn character, from After Effects' own outlines of the text (made with
 * Create Shapes from Text, measured, and deleted again). Null if the command did not run.
 */
function glyphBoxes(comp: CompItem, layer: Layer, t: number): Box2[] | null {
  const before = comp.numLayers;
  const wasOn = layer.enabled;
  selectOnly(comp, [layer]);
  const id = app.findMenuCommandId('Create Shapes from Text') || CREATE_SHAPES_FROM_TEXT;
  app.executeCommand(id);
  layer.enabled = wasOn;
  if (comp.numLayers !== before + 1 || layer.index < 2) return null;
  const outlines = comp.layer(layer.index - 1);
  const root = outlines.property(ROOT_VECTORS) as PropertyGroup;
  if (!root) return null;
  const boxes: Box2[] = [];
  for (let i = 1; i <= root.numProperties; i++) {
    const g = root.property(i) as PropertyGroup;
    if (g.matchName !== VECTOR_GROUP) continue;
    const b = groupBox(g, null, t);
    // A drawn character always has ink; keep the count right even if one is empty.
    boxes.push(b ? [b.min[0], b.min[1], b.max[0], b.max[1]] : [0, 0, 0, 0]);
  }
  outlines.remove();
  return boxes;
}

/** Duplicate the text layer for one piece and lay its ink over the piece's place in the original. */
function makePiece(original: Layer, text: string, box: Box2, anchorCenter: boolean, t: number): Layer {
  const dup = original.duplicate();
  dup.name = pieceName(text);
  dup.enabled = true;
  const doc = textDocument(dup);
  if (doc.expression) doc.expression = '';
  while (doc.numKeys > 0) doc.removeKey(doc.numKeys);
  const td = doc.valueAtTime(t, false) as TextDocument;
  td.text = text;
  doc.setValue(td);
  const r = (dup as AVLayer).sourceRectAtTime(t, false);
  const mx = r.left + r.width / 2;
  const my = r.top + r.height / 2;
  // Centres, not corners: a stroke widens the measured box evenly on every side.
  const tx = (box[0] + box[2]) / 2;
  const ty = (box[1] + box[3]) / 2;
  moveAnchor(dup, [mx - tx, my - ty, 0]);
  if (anchorCenter) setAnchor(dup, [mx, my, 0], t);
  return dup;
}

function splitText(a: SplitTextArgs): SplitResult {
  const comp = requireComp();
  const by: SplitBy = a.by === 'words' || a.by === 'lines' ? a.by : 'letters';
  const layers: Layer[] = [];
  const sel = selectedLayers(comp);
  for (let i = 0; i < sel.length; i++) if (sel[i] instanceof TextLayer) layers.push(sel[i]);
  if (!layers.length) fail('NO_SELECTION', 'Select the text layers to split.');
  const t = comp.time;
  return undoable('Split Text', () => {
    const made: Layer[] = [];
    let split = 0;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const text = (textDocument(layer).valueAtTime(t, false) as TextDocument).text;
      const done = withUnlocked(layer, () => {
        const boxes = glyphBoxes(comp, layer, t);
        if (!boxes) {
          warn(layer.name + ': After Effects could not outline the text, so it was left as it was.');
          return false;
        }
        const pieces = splitPieces(text, boxes, by);
        if (!pieces) {
          warn(layer.name + ': some characters are drawn as one (a ligature or a joined script), so it was left as it was.');
          return false;
        }
        if (pieces.length < 2) {
          warn(layer.name + ' has only one ' + (by === 'letters' ? 'letter' : by === 'words' ? 'word' : 'line') + ': nothing to split.');
          return false;
        }
        if (pieces.length > MAX_PIECES) {
          warn(layer.name + ' would make ' + pieces.length + ' layers: split it into words or lines instead.');
          return false;
        }
        for (let k = 0; k < pieces.length; k++) made.push(makePiece(layer, pieces[k].text, pieces[k].box, a.anchor !== 'keep', t));
        return true;
      });
      if (!done) continue;
      split++;
      finishOriginal(layer, a.original);
    }
    if (!split) fail('NOT_FOUND', 'Nothing was split.');
    selectOnly(comp, made);
    const what = by === 'letters' ? 'letter' : by === 'words' ? 'word' : 'line';
    return {
      summary: 'Split ' + plural(split, 'text layer') + ' into ' + plural(made.length, what) + '.',
      count: made.length,
      layers: split,
      created: made.length,
    };
  });
}

// ---- Split Shapes ----------------------------------------------------------------------------

function explode(a: ExplodeArgs): SplitResult {
  const comp = requireComp();
  const layers: Layer[] = [];
  const sel = selectedLayers(comp);
  for (let i = 0; i < sel.length; i++) if (sel[i] instanceof ShapeLayer) layers.push(sel[i]);
  if (!layers.length) fail('NO_SELECTION', 'Select the shape layers to split.');
  const t = comp.time;
  return undoable('Split Shapes', () => {
    const made: Layer[] = [];
    let split = 0;
    let loose = 0;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const root = layer.property(ROOT_VECTORS) as PropertyGroup;
      const groups: number[] = [];
      let paths = 0;
      for (let k = 1; k <= root.numProperties; k++) {
        const m = root.property(k).matchName;
        if (m === VECTOR_GROUP) groups.push(k);
        else if (m.indexOf('ADBE Vector Shape') === 0) paths++;
      }
      if (groups.length < 2) {
        warn(layer.name + ' has ' + (groups.length ? 'only one group' : 'no groups') + ': nothing to split.');
        continue;
      }
      if (paths) loose++;
      withUnlocked(layer, () => {
        for (let g = 0; g < groups.length; g++) {
          const dup = layer.duplicate();
          dup.enabled = true;
          const contents = () => dup.property(ROOT_VECTORS) as PropertyGroup;
          dup.name = contents().property(groups[g]).name;
          // Removing a group invalidates references to its neighbours: look them up each time.
          for (let k = contents().numProperties; k >= 1; k--) {
            if (k !== groups[g] && contents().property(k).matchName === VECTOR_GROUP) contents().property(k).remove();
          }
          if (a.anchor !== 'keep') {
            const r = layerRect(dup, t, { extents: false, masks: false, ignoreTextAnimators: false });
            if (r) setAnchor(dup, center(r), t);
          }
          made.push(dup);
        }
      });
      split++;
      finishOriginal(layer, a.original);
    }
    if (loose) warn('Paths outside any group stay on every new layer.');
    if (!split) fail('NOT_FOUND', 'Nothing was split: each layer needs two or more groups.');
    selectOnly(comp, made);
    return {
      summary: 'Split ' + plural(split, 'shape layer') + ' into ' + plural(made.length, 'layer') + '.',
      count: made.length,
      layers: split,
      created: made.length,
    };
  });
}

export function registerSplit(): void {
  handle('split.text', splitText);
  handle('split.shapes', explode);
}
