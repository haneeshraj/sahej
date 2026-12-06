/**
 * Color: palettes that stay linked to the layers they color, plus apply, extract, replace,
 * adjust, swap, randomize and cycle. Colors travel as [r, g, b] with channels 0..1.
 *
 * A linked color is an expression that reads a Color Control on the palette's layer in the
 * "Sahaj Palettes" composition, so changing a swatch recolors every layer using it, and the
 * project keeps working on machines without Sahaj.
 */
import type { OpResult } from '../protocol.ts';

export interface PaletteSwatch {
  id: string;
  name: string;
  /** #rrggbb */
  color: string;
}

export interface Palette {
  /** Stable id: expressions refer to it, so it never changes once colors are linked. */
  id: string;
  name: string;
  swatches: PaletteSwatch[];
}

/** What a color goes to on selected layers (selected color properties are always used as they are). */
export type ColorTarget = 'auto' | 'fill' | 'stroke' | 'both';

export interface ColorApplyArgs {
  color: number[];
  target: ColorTarget;
  /** Link to this swatch (live), or null for a plain value. */
  link: { palette: Palette; swatchId: string } | null;
}

export interface ColorRandomizeArgs {
  palette: Palette;
  target: ColorTarget;
  link: boolean;
  seed: number;
}

export interface ColorScopeArgs {
  scope: 'selection' | 'comp' | 'project';
}

export interface ColorReplaceArgs extends ColorScopeArgs {
  from: number[];
  to: number[];
  /** OKLab distance; 0 = exact. */
  tolerance: number;
}

export interface ColorAdjustArgs {
  target: ColorTarget;
  hue: number;
  saturation: number;
  brightness: number;
}

export interface ColorRetargetArgs extends ColorScopeArgs {
  /** The palette linked colors move to. */
  palette: Palette;
  /** order: the swatch in the same position; nearest: the closest color. */
  match: 'order' | 'nearest';
}

export interface ColorExtractResult extends OpResult {
  colors: number[][];
}

export interface ColorApi {
  'color.apply': { args: ColorApplyArgs; result: OpResult };
  'color.randomize': { args: ColorRandomizeArgs; result: OpResult };
  /** Update the palette's colors in the project, if it is there (count 0 otherwise). */
  'color.syncPalette': { args: { palette: Palette }; result: OpResult };
  'color.extract': { args: { tolerance: number }; result: ColorExtractResult };
  'color.replace': { args: ColorReplaceArgs; result: OpResult };
  'color.adjust': { args: ColorAdjustArgs; result: OpResult };
  'color.swap': { args: { target: ColorTarget }; result: OpResult };
  /** Link the selection's colors to the nearest swatches of a palette. */
  'color.link': { args: { palette: Palette; target: ColorTarget }; result: OpResult };
  /** Replace links with plain values (bake). */
  'color.unlink': { args: ColorScopeArgs; result: OpResult };
  /** Move linked colors to the next (or previous) swatch of their palette. */
  'color.cycle': { args: { palette: Palette; step: number }; result: OpResult };
  /** Point colors linked to other palettes at this one (switch a scene to another palette). */
  'color.retarget': { args: ColorRetargetArgs; result: OpResult };
  /** The palettes stored in this project (to compare with, or add to, the panel's library). */
  'color.projectPalettes': { args: Record<string, never>; result: { palettes: Palette[] } };
  /** Select the layers in the active composition that use a palette (or one of its swatches). */
  'color.selectLinked': { args: { paletteId: string; swatchId: string | null }; result: OpResult };
}
