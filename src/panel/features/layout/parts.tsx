/** Pieces shared by the layout pages: the 3 x 3 point picker and the measuring options. */
import { Section, Field } from '../../ui/Layout.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { layoutOptions, type LayoutOptions } from './config.ts';

const STEPS = [0, 0.5, 1];
const ROW = ['Top', 'Middle', 'Bottom'];
const COL = ['left', 'center', 'right'];

export function pointLabel(fx: number, fy: number): string {
  const r = ROW[Math.round(fy * 2)];
  const c = COL[Math.round(fx * 2)];
  if (r === 'Middle' && c === 'center') return 'Center';
  return r + ' ' + c;
}

/**
 * Nine points of a box. Clicking one runs the tool there; `value` marks the last one used.
 * Arrow keys move between points, Enter or Space runs.
 */
export function PointGrid({
  value,
  onPick,
  disabled,
  label,
}: {
  value: number[] | null;
  onPick: (fx: number, fy: number) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div class={'point-grid' + (disabled ? ' is-disabled' : '')} role="group" aria-label={label}>
      {STEPS.map((fy) =>
        STEPS.map((fx) => {
          const on = !!value && Math.abs(value[0] - fx) < 0.01 && Math.abs(value[1] - fy) < 0.01;
          return (
            <button
              key={fx + ',' + fy}
              type="button"
              class={'point' + (on ? ' is-on' : '')}
              disabled={disabled}
              aria-label={pointLabel(fx, fy)}
              aria-pressed={on}
              data-tip={pointLabel(fx, fy)}
              onClick={() => onPick(fx, fy)}
              onKeyDown={(e) => {
                const grid = (e.currentTarget as HTMLElement).parentElement;
                const all = grid ? Array.from(grid.querySelectorAll<HTMLButtonElement>('.point')) : [];
                const i = all.indexOf(e.currentTarget as HTMLButtonElement);
                const move = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? 3 : e.key === 'ArrowUp' ? -3 : 0;
                if (move && all[i + move]) {
                  e.preventDefault();
                  all[i + move].focus();
                }
              }}
            >
              <span class="point-dot" />
            </button>
          );
        }),
      )}
    </div>
  );
}

/** Bounds and keyframe options, the same on every layout page. */
export function MeasureOptions({ keys = true, masks = true }: { keys?: boolean; masks?: boolean }) {
  const o = layoutOptions.value;
  const set = (patch: Partial<LayoutOptions>) => (layoutOptions.value = { ...o, ...patch });
  return (
    <Section title="Bounds & keyframes" collapsible defaultOpen={false}>
      <Toggle checked={o.extents} onChange={(v) => set({ extents: v })} label="Include strokes and extents" hint="On: measure what you see, strokes included. Off: the bare shape or text box." />
      {masks ? <Toggle checked={o.masks} onChange={(v) => set({ masks: v })} label="Use masks" hint="Measure only the part of a layer its masks show." /> : null}
      <Toggle checked={o.ignoreTextAnimators} onChange={(v) => set({ ignoreTextAnimators: v })} label="Ignore text animators" hint="Measure text as if its animators were off, so animated text lines up by its resting layout." />
      {keys ? (
        <Field label="Animated layers" hint="When Position has keyframes: add or change a keyframe at the current time, or move every keyframe by the same amount.">
          <Segmented
            label="Animated layers"
            value={o.keys}
            onChange={(v) => set({ keys: v })}
            options={[
              { value: 'cti', label: 'Key at playhead', tip: 'Adds or changes a keyframe at the current time, as dragging in the viewer does' },
              { value: 'all', label: 'Shift all keys', tip: 'Moves the whole animation' },
            ]}
          />
        </Field>
      ) : null}
    </Section>
  );
}
