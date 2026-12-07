import { Page, Section, Field, ContextLine, HelpTip } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { NumberField } from '../../ui/NumberField.tsx';
import { IconButton } from '../../ui/Button.tsx';
import { context } from '../../state/context.ts';
import { DISTRIBUTE_DEFAULTS, alignConfig, distributeConfig } from './config.ts';
import { changedCount } from '../../state/feature-state.ts';
import { runAlign, runDistribute } from './actions.ts';
import { MeasureOptions, PointGrid } from './parts.tsx';

const TARGET_TEXT = {
  comp: 'the composition',
  selection: 'the selection',
  first: 'the first layer you selected (it stays put)',
  last: 'the last layer you selected (it stays put)',
};

export function AlignPage() {
  const c = alignConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<typeof c>) => (alignConfig.value = { ...c, ...patch });
  const need = c.to === 'comp' ? 1 : 2;
  const ready = ctx.hasComp && ctx.selectedLayers >= need;
  const line = !ctx.hasComp
    ? 'Open a composition.'
    : ready
      ? `${ctx.selectedLayers} layer${ctx.selectedLayers === 1 ? '' : 's'} → ${TARGET_TEXT[c.to]}`
      : need === 2
        ? 'Select two or more layers to align them to each other.'
        : 'Select the layers to align.';
  return (
    <Page title="Align" icon="bounds">
      <ContextLine ok={ready}>{line}</ContextLine>
      <Section>
        <Field label="Align to" stacked>
          <Segmented
            label="Align to"
            value={c.to}
            onChange={(v) => set({ to: v })}
            options={[
              { value: 'comp', label: 'Comp', tip: 'Edges and center of the composition' },
              { value: 'selection', label: 'Selection', tip: 'Edges and center of all selected layers together' },
              { value: 'first', label: 'First', tip: 'The first layer you selected stays; the others line up with it' },
              { value: 'last', label: 'Last', tip: 'The last layer you selected stays; the others line up with it' },
            ]}
          />
        </Field>
        {c.to === 'comp' ? (
          <Toggle checked={c.group} onChange={(v) => set({ group: v })} label="Move as a group" hint="Keep the layers' spacing and move them together as one block." />
        ) : null}
      </Section>
      <Section>
        <Field label="Horizontal">
          <div class="icon-row">
            <IconButton icon="align-left" label="Align left edges" onClick={() => runAlign('min', null)} />
            <IconButton icon="align-hcenter" label="Align horizontal centers" onClick={() => runAlign('center', null)} />
            <IconButton icon="align-right" label="Align right edges" onClick={() => runAlign('max', null)} />
          </div>
        </Field>
        <Field label="Vertical">
          <div class="icon-row">
            <IconButton icon="align-top" label="Align top edges" onClick={() => runAlign(null, 'min')} />
            <IconButton icon="align-vcenter" label="Align vertical centers" onClick={() => runAlign(null, 'center')} />
            <IconButton icon="align-bottom" label="Align bottom edges" onClick={() => runAlign(null, 'max')} />
          </div>
        </Field>
        <Field label="Both" hint="Align both ways at once: a corner, an edge's middle or the center.">
          <PointGrid
            label="Align both ways"
            value={null}
            onPick={(fx, fy) => runAlign(fx === 0 ? 'min' : fx === 1 ? 'max' : 'center', fy === 0 ? 'min' : fy === 1 ? 'max' : 'center')}
          />
        </Field>
        {ctx.threeD > 0 ? (
          <Field label="Depth" hint="3D layers: line up their front faces, centers or backs along z, or put them on z = 0.">
            <div class="icon-row is-text">
              <button type="button" class="chip" onClick={() => runAlign(null, null, 'min')} data-tip="Nearest the viewer">
                Front
              </button>
              <button type="button" class="chip" onClick={() => runAlign(null, null, 'center')}>
                Center
              </button>
              <button type="button" class="chip" onClick={() => runAlign(null, null, 'max')} data-tip="Farthest from the viewer">
                Back
              </button>
              <button type="button" class="chip" onClick={() => runAlign(null, null, 'zero')} data-tip="Onto the composition's z = 0 plane">
                z = 0
              </button>
            </div>
          </Field>
        ) : null}
      </Section>
      <MeasureOptions />
    </Page>
  );
}

export function DistributePage() {
  const c = distributeConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<typeof c>) => (distributeConfig.value = { ...c, ...patch });
  const need = c.mode === 'auto' ? 3 : 2;
  const ready = ctx.hasComp && ctx.selectedLayers >= need;
  return (
    <Page title="Distribute" icon="distribute-h">
      <ContextLine ok={ready}>
        {!ctx.hasComp
          ? 'Open a composition.'
          : ready
            ? `${ctx.selectedLayers} layers selected`
            : c.mode === 'auto'
              ? 'Select three or more layers: the two outermost stay put.'
              : 'Select two or more layers.'}
        <HelpTip text="Layers keep their order along the axis, from left to right or top to bottom." />
      </ContextLine>
      <Section>
        <Field label="Distribute">
          <div class="icon-row">
            <IconButton icon="distribute-h" label="Distribute horizontally" onClick={() => runDistribute('x')} />
            <IconButton icon="distribute-v" label="Distribute vertically" onClick={() => runDistribute('y')} />
          </div>
        </Field>
        <Field label="Spacing" hint="Even: the outermost layers stay and the rest spread between them. Fixed: a set distance, starting from the first layer.">
          <Segmented
            label="Spacing"
            value={c.mode}
            onChange={(v) => set({ mode: v })}
            options={[
              { value: 'auto', label: 'Even' },
              { value: 'manual', label: 'Fixed' },
            ]}
          />
        </Field>
        {c.mode === 'manual' ? (
          <Field label={c.measure === 'centers' ? 'Distance' : 'Gap'}>
            <NumberField label="Spacing" value={c.spacing} onChange={(v) => set({ spacing: v })} min={-10000} max={10000} step={1} precision={1} unit="px" />
          </Field>
        ) : null}
      </Section>
      <MeasureOptions id="layout.distribute" changed={changedCount(c, DISTRIBUTE_DEFAULTS, ['measure'])}>
        <Field label="Measure" hint="Gaps: equal space between edges (layers of different sizes). Centers: equal distance between centers.">
          <Segmented
            label="Measure"
            value={c.measure}
            onChange={(v) => set({ measure: v })}
            options={[
              { value: 'gaps', label: 'Gaps' },
              { value: 'centers', label: 'Centers' },
            ]}
          />
        </Field>
      </MeasureOptions>
    </Page>
  );
}
