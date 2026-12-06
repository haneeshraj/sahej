/**
 * Live illustration of what Marker Motion will do with the current settings: markers along a
 * timeline and the animation repeated at each one (same height for Copier, stepping up for
 * Grow, a running total for Integrate).
 */
import type { MarkerMotionArgs } from '../../../shared/api/marker-motion.ts';

const W = 280;
const H = 74;
const MARKERS = [28, 92, 156, 220];
const SEG = 34;

function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

export function Diagram({ c }: { c: MarkerMotionArgs }) {
  const off = Math.max(-18, Math.min(18, c.offsetFrames * 2));
  const base = H - 14;
  const amp = 14;
  const integrate = c.operation === 'grow' && c.output === 'live' && c.growMethod === 'integrate';
  let d = `M4 ${base}`;
  let level = 0;
  for (let i = 0; i < MARKERS.length; i++) {
    const x0 = MARKERS[i] + off;
    const next = i + 1 < MARKERS.length ? MARKERS[i + 1] + off : W - 4;
    const step = c.operation === 'grow' ? (integrate ? 0.9 : 1) : 0;
    const start = c.operation === 'grow' ? level : 0;
    if (c.operation === 'copier') d += ` L${x0} ${base}`;
    else d += ` L${x0} ${base - start * amp * 0.75}`;
    for (let k = 1; k <= 12; k++) {
      const t = k / 12;
      const v = integrate ? start + step * t * t : start + ease(t);
      const x = x0 + t * Math.min(SEG, next - x0 - 2);
      d += ` L${x.toFixed(1)} ${(base - v * amp * 0.75).toFixed(1)}`;
    }
    const endV = integrate ? start + step : start + 1;
    let hold = ` L${(next - 1).toFixed(1)} ${(base - endV * amp * 0.75).toFixed(1)}`;
    if (c.bounce.enabled && c.output === 'live' && !integrate) {
      hold = '';
      const x1 = x0 + Math.min(SEG, next - x0 - 2);
      for (let k = 1; k <= 14; k++) {
        const t = k / 14;
        const wob = (Math.sin(t * Math.PI * 4) * Math.exp(-t * 4) * c.bounce.amount) / 12;
        hold += ` L${(x1 + t * (next - 1 - x1)).toFixed(1)} ${(base - (endV + wob) * amp * 0.75).toFixed(1)}`;
      }
    }
    d += hold;
    level = c.operation === 'grow' ? endV : 0;
  }
  return (
    <svg class="mm-diagram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Preview of the repetition">
      <line x1="4" x2={W - 4} y1={base + 0.5} y2={base + 0.5} class="mm-axis" />
      {MARKERS.map((x) => (
        <g class="mm-marker">
          <line x1={x} x2={x} y1="12" y2={base} />
          <path d={`M${x - 4} 4h8v4l-4 3-4-3z`} />
        </g>
      ))}
      <path d={d} class="mm-curve" />
    </svg>
  );
}
