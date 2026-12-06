/**
 * Composition guide grids: one locked guide shape layer ("Sahaj Grids") drawn from core/grids.ts.
 * Guide layers show in the viewer but never render. Re-applying rebuilds the layer in place, so
 * changing a grid's colour, width or kind updates it live.
 */
import type { GridsArgs } from '../../shared/api/layout.ts';
import type { OpResult } from '../../shared/protocol.ts';
import { gridInfo, gridPaths } from '../../core/grids.ts';
import { handle } from '../runtime/router.ts';
import { fail } from '../runtime/errors.ts';
import { clamp, plural } from '../runtime/util.ts';
import { requireComp, undoable } from '../ae/comp.ts';

const TAG = 'sahaj:grids';
const NAME = 'Sahaj Grids';

function gridLayers(comp: CompItem): Layer[] {
  const out: Layer[] = [];
  for (let i = 1; i <= comp.numLayers; i++) if (comp.layer(i).comment === TAG) out.push(comp.layer(i));
  return out;
}

function setProp(group: PropertyGroup, matchName: string, value: unknown): void {
  (group.property(matchName) as unknown as Property<UnknownPropertyType>).setValue(value as never);
}

function build(comp: CompItem, a: GridsArgs): ShapeLayer {
  const layer = comp.layers.addShape();
  layer.name = NAME;
  layer.comment = TAG;
  const xf = layer.property('ADBE Transform Group') as PropertyGroup;
  setProp(xf, 'ADBE Anchor Point', [0, 0]);
  setProp(xf, 'ADBE Position', [0, 0]);
  const color = [clamp(a.color[0], 0, 1), clamp(a.color[1], 0, 1), clamp(a.color[2], 0, 1)];
  const contents = layer.property('ADBE Root Vectors Group') as PropertyGroup;
  for (let g = 0; g < a.grids.length; g++) {
    const spec = a.grids[g];
    const paths = gridPaths(spec, comp.width, comp.height);
    if (!paths.length) continue;
    // Build each group completely before adding the next: adding a property invalidates
    // references to its siblings in ExtendScript.
    const grp = contents.addProperty('ADBE Vector Group') as PropertyGroup;
    grp.name = gridInfo(spec.kind).name;
    const inner = grp.property('ADBE Vectors Group') as PropertyGroup;
    for (let i = 0; i < paths.length; i++) {
      const pathGroup = inner.addProperty('ADBE Vector Shape - Group') as PropertyGroup;
      const shape = new Shape();
      shape.vertices = paths[i].vertices as [number, number][];
      shape.inTangents = paths[i].inTangents as [number, number][];
      shape.outTangents = paths[i].outTangents as [number, number][];
      shape.closed = paths[i].closed;
      setProp(pathGroup, 'ADBE Vector Shape', shape);
    }
    const stroke = inner.addProperty('ADBE Vector Graphic - Stroke') as PropertyGroup;
    setProp(stroke, 'ADBE Vector Stroke Color', color);
    setProp(stroke, 'ADBE Vector Stroke Opacity', clamp(a.opacity, 0, 100));
    setProp(stroke, 'ADBE Vector Stroke Width', clamp(a.width, 0.1, 50));
  }
  layer.guideLayer = true;
  return layer;
}

function applyGrids(a: GridsArgs): OpResult {
  const comp = requireComp();
  const existing = gridLayers(comp);
  if (a.updateOnly && !existing.length) return { summary: '', count: 0 };
  if (!a.grids || !a.grids.length) {
    if (a.updateOnly) return removeGrids();
    fail('INVALID_ARGS', 'Choose at least one grid to show.');
  }
  const before: Layer[] = [];
  for (let i = 0; i < comp.selectedLayers.length; i++) before.push(comp.selectedLayers[i]);
  undoable('Grids', () => {
    const layer = build(comp, a);
    if (existing.length) {
      layer.moveBefore(existing[0]);
      for (let i = existing.length - 1; i >= 0; i--) {
        existing[i].locked = false;
        existing[i].remove();
      }
    } else {
      layer.moveToBeginning();
    }
    layer.locked = true;
    // Adding a layer selects it; give the user back their selection.
    layer.selected = false;
    for (let i = 0; i < before.length; i++) {
      try {
        before[i].selected = true;
      } catch (e) {
        // The layer was the old grid layer, now removed.
      }
    }
  });
  const names: string[] = [];
  for (let i = 0; i < a.grids.length; i++) names.push(gridInfo(a.grids[i].kind).name.toLowerCase());
  return {
    summary: (existing.length ? 'Updated the grid: ' : 'Added a guide grid: ') + names.join(', ') + '. It shows in the viewer and never renders.',
    count: a.grids.length,
  };
}

function removeGrids(): OpResult {
  const comp = requireComp();
  const list = gridLayers(comp);
  if (!list.length) return { summary: 'This composition has no Sahaj grids.', count: 0 };
  undoable('Remove Grids', () => {
    for (let i = list.length - 1; i >= 0; i--) {
      list[i].locked = false;
      list[i].remove();
    }
  });
  return { summary: 'Removed ' + plural(list.length, 'grid layer') + '.', count: list.length };
}

export function registerGrids(): void {
  handle('grids.apply', applyGrids);
  handle('grids.remove', removeGrids);
}
