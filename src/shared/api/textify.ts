/**
 * Textify: text layers that animate in and out one character, word or line at a time, with two
 * text animators ("Textify In", "Textify Out") timed by Expression Selectors from the layer's in
 * and out points. Plus the extras: an RGB split, a reflection, a floor shadow, and a box that clips
 * the text. The look is described in src/core/textify.ts.
 */
import type { OpResult } from '../protocol.ts';
import type { TextifyRecipe } from '../../core/textify.ts';

export type TextifyArgs = TextifyRecipe;

/** RGB Split: three colour copies that drift apart. Reflection and Shadow: a mirrored copy under the text. Clip: a box the text moves inside. */
export type TextifyExtra = 'rgbSplit' | 'reflection' | 'shadow' | 'clip';

export interface TextifyResult extends OpResult {
  /** Layers changed. */
  layers: number;
}

export interface TextifyApi {
  /** Animates the selected text layers in and out, replacing an earlier Textify on them. */
  'textify.apply': { args: TextifyArgs; result: TextifyResult };
  /** Takes Textify (its animators and sliders) off the selected text layers. */
  'textify.remove': { args: Record<string, never>; result: TextifyResult };
  /** Adds one of the extras to each selected layer. */
  'textify.extra': { args: { kind: TextifyExtra }; result: TextifyResult };
}
