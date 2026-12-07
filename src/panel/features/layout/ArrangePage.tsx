import { useEffect, useRef } from 'preact/hooks';
import { Page, Section, Field, ContextLine } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { NumberField } from '../../ui/NumberField.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { running } from '../../app/actions.ts';
import { ARRANGE_DEFAULTS, arrangeConfig, arrangePresets, normalizeArrange, type ArrangeConfig } from './config.ts';
import { runArrange } from './actions.ts';
import { MeasureOptions } from './parts.tsx';

/** A small picture of the grid the settings make (squares stand for layers). */
function ArrangeSketch({ c, n }: { c: ArrangeConfig; n: number }) {
  const count = Math.max(2, Math.min(n || 6, 12));
  const W = 120;
  const H = 64;
  const per = c.layout === 'count' ? Math.max(1, Math.min(c.count, count)) : Math.max(1, Math.ceil(Math.sqrt(count * (c.direction === 'rows' ? 2 : 0.5))));
  const lines = Math.ceil(count / per);
  const rows = c.direction === 'rows' ? lines : per;
  const cols = c.direction === 'rows' ? per : lines;
  const cell = Math.min((W - 8) / cols, (H - 8) / rows);
  const gap = Math.min(cell * 0.25, 4);
  const ox = (W - cols * cell) / 2;
  const oy = (H - rows * cell) / 2;
  const boxes = [];
  for (let i = 0; i < count; i++) {
    const line = Math.floor(i / per);
    const pos = i % per;
    const col = c.direction === 'rows' ? pos : line;
    const row = c.direction === 'rows' ? line : pos;
    const s = c.cells === 'own' ? cell - gap - (i % 3) * cell * 0.12 : cell - gap;
    boxes.push(<rect key={i} x={ox + col * cell + (cell - s) / 2} y={oy + row * cell + (cell - s) / 2} width={s} height={s} rx="1.5" />);
  }
  return (
    <svg class="arrange-sketch" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {boxes}
    </svg>
  );
}

export function ArrangePage() {
  const full = arrangeConfig.value;
  const { auto, ...c } = full;
  const ctx = context.value;
  const set = (patch: Partial<ArrangeConfig & { auto: boolean }>) => (arrangeConfig.value = { ...full, ...patch });
  const ready = ctx.hasComp && ctx.selectedLayers >= 2;
  const busy = running.value === 'layout.arrange';

  // Live: re-arrange shortly after each change while the layers stay selected.
  const first = useRef(true);
  const key = JSON.stringify(c);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!auto || !ready) return;
    const t = setTimeout(() => runArrange(true), 250);
    return () => clearTimeout(t);
  }, [key, auto]);

  const along = c.direction === 'rows' ? 'row' : 'column';
  return (
    <Page
      title="Arrange"
      icon="arrange"
      actions={
        <IconButton
          icon={auto ? 'lock' : 'unlock'}
          size="sm"
          label={auto ? 'Live: re-arranging as you change settings' : 'Arrange live as settings change'}
          tipKeys="Each change is one undo step"
          active={auto}
          onClick={() => {
            set({ auto: !auto });
            if (!auto && ready) runArrange(true);
          }}
        />
      }
      footer={
        <Button variant="primary" icon="arrange" busy={busy} block onClick={() => runArrange(auto)} disabled={!ctx.hasComp}>
          Arrange
        </Button>
      }
    >
      <ContextLine ok={ready}>{!ctx.hasComp ? 'Open a composition.' : ready ? `${ctx.selectedLayers} layers selected` : 'Select two or more layers to arrange.'}</ContextLine>
      <PresetBar store={arrangePresets} value={c} onLoad={(p) => set(normalizeArrange(p))} />
      <ArrangeSketch c={c} n={ctx.selectedLayers} />
      <Section>
        <Field label="Fill" hint="Rows: left to right, then the next row down. Columns: top to bottom, then the next column.">
          <Segmented
            label="Fill"
            value={c.direction}
            onChange={(v) => set({ direction: v })}
            options={[
              { value: 'rows', label: 'Rows' },
              { value: 'columns', label: 'Columns' },
            ]}
          />
        </Field>
        <Field label="Wrap" hint="Count: a fixed number per line. Fit comp: as many as the composition's width (or height) holds. Size: as many as a length you choose holds.">
          <Segmented
            label="Wrap"
            value={c.layout}
            onChange={(v) => set({ layout: v })}
            options={[
              { value: 'count', label: 'Count' },
              { value: 'fit', label: 'Fit comp' },
              { value: 'size', label: 'Size' },
            ]}
          />
        </Field>
        {c.layout === 'count' ? (
          <Field label={`Per ${along}`}>
            <NumberField label={`Layers per ${along}`} value={c.count} onChange={(v) => set({ count: v })} min={1} max={500} step={1} precision={0} />
          </Field>
        ) : null}
        {c.layout === 'size' ? (
          <Field label={c.direction === 'rows' ? 'Row width' : 'Column height'}>
            <NumberField label="Line length" value={c.size} onChange={(v) => set({ size: v })} min={1} max={100000} step={10} precision={0} unit="px" />
          </Field>
        ) : null}
        <Field label="Gap">
          <NumberField label="Gap between layers" value={c.gap} onChange={(v) => set({ gap: v })} min={-10000} max={10000} step={1} precision={1} unit="px" />
        </Field>
      </Section>
      <MeasureOptions id="layout.arrange" changed={changedCount(c, ARRANGE_DEFAULTS, ['lineGap', 'cells', 'order', 'place'])}>
        <Field label={c.direction === 'rows' ? 'Row gap' : 'Column gap'}>
          <NumberField label="Gap between lines" value={c.lineGap} onChange={(v) => set({ lineGap: v })} min={-10000} max={10000} step={1} precision={1} unit="px" />
        </Field>
        <Field label="Cells" hint="Uniform: every cell is the size of the largest layer, each layer centered in its cell. Own size: each layer takes only its own room.">
          <Segmented
            label="Cells"
            value={c.cells}
            onChange={(v) => set({ cells: v })}
            options={[
              { value: 'uniform', label: 'Uniform' },
              { value: 'own', label: 'Own size' },
            ]}
          />
        </Field>
        <Field label="Order" hint="Picked: the order you selected the layers in. Timeline: top to bottom in the timeline.">
          <Segmented
            label="Order"
            value={c.order}
            onChange={(v) => set({ order: v })}
            options={[
              { value: 'selection', label: 'Picked' },
              { value: 'top', label: 'Timeline' },
            ]}
          />
        </Field>
        <Field label="Place" hint="Keep: the grid starts at the top-left of the selection. Center: the grid is centered in the composition.">
          <Segmented
            label="Place"
            value={c.place}
            onChange={(v) => set({ place: v })}
            options={[
              { value: 'keep', label: 'Keep in place' },
              { value: 'center', label: 'Center in comp' },
            ]}
          />
        </Field>
      </MeasureOptions>
    </Page>
  );
}
