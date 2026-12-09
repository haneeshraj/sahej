import type { CompContext } from '../../../shared/api/core.ts';
import type { OvershootArgs } from '../../../shared/api/motion.ts';
import { normalizeOvershoot, overshootAt, overshootKeys } from '../../../core/overshoot.ts';

export function plural(n: number, one: string, many = one + 's'): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** What is selected, for a context line: keyframes first, then layers. */
export function selectionText(ctx: CompContext, none: string): string {
  if (!ctx.hasComp) return 'Open a composition.';
  if (ctx.selectedKeys > 0) return `${plural(ctx.selectedKeys, 'keyframe')} on ${plural(ctx.selectedKeyProps, 'property', 'properties')}`;
  if (ctx.selectedLayers > 0) return `${plural(ctx.selectedLayers, 'layer')} selected`;
  return none;
}

const W = 280;
const H = 88;
const LEFT = 8;
const BASE = H - 14;
/** The arriving move, from the baseline up to the keyframe. */
const RISE = 46;
const ARRIVE = 0.25;
const AFTER = 1.6;
const SCALE = (W - LEFT - 8) / (ARRIVE + AFTER);

/**
 * The overshoot as it will play: a quick linear move arrives at a keyframe (the dashed line),
 * then carries on and swings back (Inertia) or bounces back off it (Bounce). The curve comes from
 * the same code as the keyframes and expression; with keyframes output, diamonds show where
 * they will go. Inertia's swings are drawn twice their size against the move, so they show.
 */
export function OvershootPreview({ c, fps }: { c: OvershootArgs; fps: number }) {
  const o = normalizeOvershoot({ kind: c.kind, amount: c.amount / 100, frequency: c.frequency, decay: c.decay });
  const speed = 1 / ARRIVE;
  const xk = LEFT + ARRIVE * SCALE;
  const top = BASE - RISE;
  const gain = o.kind === 'inertia' ? 2 : 1;
  const y = (v: number) => Math.max(3, Math.min(H - 3, top - v * gain * RISE));
  let d = `M${LEFT} ${BASE} L${xk.toFixed(1)} ${top}`;
  const steps = 240;
  for (let i = 1; i <= steps; i++) {
    const t = (i / steps) * AFTER;
    d += ` L${(xk + t * SCALE).toFixed(1)} ${y(overshootAt(o, speed, t)).toFixed(1)}`;
  }
  // The first entry is the keyframe the move arrives at, already drawn.
  const keys = c.output === 'keys' ? overshootKeys(o, speed, AFTER, 1 / (fps > 0 ? fps : 30)).slice(1) : [];
  const diamond = (x: number, yy: number) => `M${x.toFixed(1)} ${(yy - 4).toFixed(1)}l4 4-4 4-4-4z`;
  return (
    <svg class="os-preview" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={c.kind === 'bounce' ? 'Preview of the bounce' : 'Preview of the inertia'}>
      <line x1={LEFT} x2={W - LEFT} y1={top} y2={top} class="os-target" />
      <path d={d} class="os-curve" />
      <path d={diamond(LEFT, BASE)} class="os-key" />
      <path d={diamond(xk, top)} class="os-key" />
      {keys.map((k) => (
        <path d={diamond(xk + k.t * SCALE, y(k.offset))} class="os-key is-new" />
      ))}
    </svg>
  );
}
