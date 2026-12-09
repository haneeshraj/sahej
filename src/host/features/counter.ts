/**
 * Counter (host): a Slider Control named "Counter" on a text layer, keyed from the start number
 * to the end one, and a Source Text expression that formats it (src/core/counter.ts).
 */
import type { CounterArgs, CounterResult } from '../../shared/api/counter.ts';
import { buildCounterExpression, formatNumber, isCounterExpression, markFor } from '../../core/counter.ts';
import type { CounterFormat } from '../../core/counter.ts';
import { handle, warn } from '../runtime/router.ts';
import { clamp, plural } from '../runtime/util.ts';
import { requireComp, snapTime, undoable, withUnlocked } from '../ae/comp.ts';
import type { Prop } from '../ae/keys.ts';
import { selectedLayers } from '../ae/selection.ts';

const SLIDER = 'ADBE Slider Control';
/** A Slider Control holds values between these. */
const LIMIT = 1000000;
const SEPARATORS: { [s: string]: boolean } = { '': true, ',': true, '.': true, ' ': true, "'": true };

function textDocument(layer: Layer): Prop {
  return (layer.property('ADBE Text Properties') as PropertyGroup).property('ADBE Text Document') as unknown as Prop;
}

/** The layer's "Counter" slider (made if missing; a fresh name if that one is not a slider). */
function counterSlider(layer: Layer): { name: string; prop: Prop } {
  const fx = layer.property('ADBE Effect Parade') as PropertyGroup;
  let use = 'Counter';
  for (let n = 2; n < 100; n++) {
    const found = fx.property(use) as PropertyGroup;
    if (!found) break;
    if (found.matchName === SLIDER) return { name: use, prop: found.property(1) as unknown as Prop };
    use = 'Counter ' + n;
  }
  const made = fx.addProperty(SLIDER) as PropertyGroup;
  made.name = use;
  return { name: use, prop: made.property(1) as unknown as Prop };
}

function counterApply(a: CounterArgs): CounterResult {
  const comp = requireComp();
  const num = (v: number, d: number) => (typeof v === 'number' && isFinite(v) ? v : d);
  const start = clamp(num(a.start, 0), -LIMIT, LIMIT);
  const end = clamp(num(a.end, 100), -LIMIT, LIMIT);
  const frames = Math.max(0, Math.round(num(a.frames, 60)));
  const thousands = SEPARATORS.hasOwnProperty(a.thousands) ? a.thousands : ',';
  let mark = a.decimalMark === ',' ? ',' : '.';
  if (mark === thousands) mark = markFor(thousands);
  const format: CounterFormat = {
    decimals: clamp(Math.round(num(a.decimals, 0)), 0, 6),
    thousands: thousands,
    decimalMark: mark,
    prefix: typeof a.prefix === 'string' ? a.prefix : '',
    suffix: typeof a.suffix === 'string' ? a.suffix : '',
  };
  const clipped = num(a.start, 0) !== start || num(a.end, 100) !== end;

  const layers: Layer[] = [];
  const sel = selectedLayers(comp);
  for (let i = 0; i < sel.length; i++) if (sel[i] instanceof TextLayer) layers.push(sel[i]);

  return undoable('Counter', () => {
    let created = false;
    if (!layers.length) {
      const layer = comp.layers.addText(formatNumber(start, format));
      const doc = textDocument(layer);
      const td = doc.value as TextDocument;
      td.justification = ParagraphJustification.CENTER_JUSTIFY;
      doc.setValue(td);
      layer.name = 'Counter';
      layers.push(layer);
      created = true;
    }
    const t0 = snapTime(comp, comp.time);
    const t1 = t0 + frames * comp.frameDuration;
    let replaced = 0;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      withUnlocked(layer, () => {
        const s = counterSlider(layer);
        while (s.prop.numKeys > 0) s.prop.removeKey(s.prop.numKeys);
        if (frames > 0) {
          s.prop.setValueAtTime(t0, start);
          s.prop.setValueAtTime(t1, end);
          const lin = KeyframeInterpolationType.LINEAR;
          if (a.easeOut) {
            // Steady at first, then slowing into the last number.
            (s.prop as any).setTemporalEaseAtKey(2, [new KeyframeEase(0, 75)], [new KeyframeEase(0, 33.33)]);
            s.prop.setInterpolationTypeAtKey(1, lin, lin);
            s.prop.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER, lin);
          } else {
            s.prop.setInterpolationTypeAtKey(1, lin, lin);
            s.prop.setInterpolationTypeAtKey(2, lin, lin);
          }
        } else s.prop.setValue(end);
        // Looked up again: adding the slider can invalidate earlier references into the layer.
        const doc = textDocument(layer);
        if (doc.expression && !isCounterExpression(doc.expression)) replaced++;
        doc.expression = buildCounterExpression(s.name, format, [start, end]);
        doc.expressionEnabled = true;
      });
    }
    if (replaced) warn('Replaced the expression on the Source Text of ' + plural(replaced, 'layer') + '.');
    if (clipped) warn('A Slider Control stops at ±1,000,000, so the numbers were kept within it.');
    const range = formatNumber(start, format) + ' → ' + formatNumber(end, format);
    return {
      summary: (created ? 'Added a counter: ' : 'Counting on ' + plural(layers.length, 'text layer') + ': ') + range + '.',
      count: layers.length,
      layers: layers.length,
    };
  });
}

export function registerCounter(): void {
  handle('counter.apply', counterApply);
}
