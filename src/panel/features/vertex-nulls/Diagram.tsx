/**
 * What Vertex Nulls does, at a glance: a shape with a null on each point, one null dragged out
 * and the curve following it (the dashed outline is where it was).
 */

const W = 280;
const H = 92;
const SHAPE = [
  [72, 50],
  [120, 16],
  [168, 50],
  [120, 78],
];
const MOVED = 2;
const TO = [208, 36];

/** A smooth closed curve through the points (Catmull-Rom as cubic Beziers). */
function smooth(pts: number[][]): string {
  const n = pts.length;
  const p = (i: number) => pts[(i + n) % n];
  let d = `M${p(0)[0]} ${p(0)[1]}`;
  for (let i = 0; i < n; i++) {
    const a = p(i - 1);
    const b = p(i);
    const c = p(i + 1);
    const e = p(i + 2);
    const c1 = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
    const c2 = [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${c[0]} ${c[1]}`;
  }
  return d + 'Z';
}

export function Diagram() {
  const moved = SHAPE.map((q, i) => (i === MOVED ? TO : q));
  const from = SHAPE[MOVED];
  const s = 9;
  return (
    <svg class="vn-diagram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="A shape with a null on each point: one null moved, and the curve follows it">
      <path d={smooth(SHAPE)} class="vn-before" />
      <path d={smooth(moved)} class="vn-shape" />
      <path d={`M${from[0] + 7} ${from[1] - 2.5}L${TO[0] - 9} ${TO[1] + 3.2}`} class="vn-drag" />
      <path d={`M${TO[0] - 15} ${TO[1] + 1.6}l6 1.6-4.3 4.5`} class="vn-drag" />
      {moved.map((q, i) => (
        <g class={'vn-null' + (i === MOVED ? ' is-moved' : '')}>
          <rect x={q[0] - s / 2} y={q[1] - s / 2} width={s} height={s} rx="1" />
          <circle cx={q[0]} cy={q[1]} r="1.4" />
        </g>
      ))}
    </svg>
  );
}
