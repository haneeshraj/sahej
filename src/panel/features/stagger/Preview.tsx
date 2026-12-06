/**
 * Live sketch of the stagger: one bar per item on a little timeline, laid out by the same
 * planner the host uses, so groups, order, chaining and curves read at a glance.
 */
import type { StaggerArgs } from '../../../shared/api/stagger.ts';
import { groupsOf, planGraph, planInterval, sequence, shuffle, type StaggerItem } from '../../../core/stagger.ts';

const W = 240;
const ROW = 9;
const GAP = 3;

export function StaggerPreview({ c, count }: { c: StaggerArgs; count: number }) {
  const n = Math.max(3, Math.min(8, count || 6));
  const len = 12;
  const items: StaggerItem[] = [];
  for (let i = 0; i < n; i++) items.push({ start: 0, end: c.type === 'keys' ? 6 : len, natural: i, picked: i });
  const ordered = sequence(items, c.order);
  const seq = c.randomize ? shuffle(ordered, c.seed) : ordered;
  const group = groupsOf(n, c.groupSize);
  const posOf: number[] = [];
  for (let p = 0; p < seq.length; p++) posOf[seq[p]] = p;
  const span = c.durationType === 'workArea' ? 36 : Math.max(1, c.durationFrames);
  const starts =
    c.method === 'graph'
      ? planGraph(items, seq, { base: 0, span: Math.min(span, 48), curve: c.curve, groupSize: c.groupSize, frame: 0 })
      : planInterval(items, seq, {
          base: 0,
          mode: c.mode,
          direction: c.direction,
          interval: Math.min(c.intervalFrames, 24),
          groupSize: c.groupSize,
          frame: 0,
        });
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    lo = Math.min(lo, starts[i]);
    hi = Math.max(hi, starts[i] + items[i].end);
  }
  const range = Math.max(hi - lo, 1);
  const x = (t: number) => 6 + ((t - lo) / range) * (W - 12);
  const H = n * (ROW + GAP) + 10;
  const keys = c.type === 'keys';
  return (
    <svg class="sg-preview" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Preview of the stagger">
      <line x1={x(starts[seq[0]])} x2={x(starts[seq[0]])} y1="2" y2={H - 2} class="sg-anchor" />
      {items.map((it, i) => {
        const y = 5 + i * (ROW + GAP);
        const g = group[posOf[i]];
        const cls = 'sg-bar' + (g % 2 ? ' is-alt' : '') + (posOf[i] === 0 ? ' is-first' : '');
        if (keys) {
          const a = x(starts[i]);
          const b = x(starts[i] + it.end);
          return (
            <g class={cls} key={i}>
              <line x1={a} x2={b} y1={y + ROW / 2} y2={y + ROW / 2} class="sg-keyline" />
              <path d={`M${a} ${y} l${ROW / 2} ${ROW / 2} l${-ROW / 2} ${ROW / 2} l${-ROW / 2} ${-ROW / 2}z`} />
              <path d={`M${b} ${y} l${ROW / 2} ${ROW / 2} l${-ROW / 2} ${ROW / 2} l${-ROW / 2} ${-ROW / 2}z`} />
            </g>
          );
        }
        return <rect key={i} class={cls} x={x(starts[i])} y={y} width={Math.max(2, x(starts[i] + it.end) - x(starts[i]))} height={ROW} rx="2" />;
      })}
    </svg>
  );
}
