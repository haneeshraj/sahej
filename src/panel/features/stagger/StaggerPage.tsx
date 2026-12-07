import { useEffect } from 'preact/hooks';
import type { StaggerArgs, StaggerMethod } from '../../../shared/api/stagger.ts';
import { Page, Section, Field, ContextLine, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Select } from '../../ui/Select.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { NumberField, TimeField } from '../../ui/NumberField.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { BezierEditor } from '../../ui/BezierEditor.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { run, running } from '../../app/actions.ts';
import { CURVES, recipeOf, STAGGER_DEFAULTS, staggerConfig, staggerPresets } from './config.ts';
import { StaggerPreview } from './Preview.tsx';

export function applyStagger(c: StaggerArgs) {
  return run('stagger.apply', c, { label: 'stagger' });
}

export function newSeed(): number {
  return 1 + Math.floor(Math.random() * 99998);
}

function sameCurve(a: StaggerArgs['curve'], b: StaggerArgs['curve']): boolean {
  return Math.abs(a.x1 - b.x1) < 1e-3 && Math.abs(a.y1 - b.y1) < 1e-3 && Math.abs(a.x2 - b.x2) < 1e-3 && Math.abs(a.y2 - b.y2) < 1e-3;
}

function plural(n: number, one: string, many = one + 's'): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function StaggerPage({ initial }: { initial?: StaggerMethod }) {
  useEffect(() => {
    if (initial && staggerConfig.value.method !== initial) staggerConfig.value = { ...staggerConfig.value, method: initial };
  }, []);
  const c = staggerConfig.value;
  const set = (patch: Partial<StaggerArgs>) => (staggerConfig.value = { ...c, ...patch });
  const ctx = context.value;
  const graph = c.method === 'graph';
  const keys = c.type === 'keys';
  const workArea = graph && c.durationType === 'workArea';
  const count = keys ? ctx.selectedKeys : ctx.selectedLayers;
  const ready = ctx.hasComp && count >= 2;
  const busy = running.value === 'stagger';
  // Settings folded under More options, counted when they differ from the defaults.
  const folded: (keyof StaggerArgs)[] = ['order', 'align', 'groupSize', 'randomize'];
  if (keys) folded.push('keyUnit');
  if (!graph) folded.push('direction');
  const curveId = CURVES.find((k) => sameCurve(k.curve, c.curve))?.id || 'custom';

  const contextText = !ctx.hasComp
    ? 'Open a composition.'
    : keys
      ? ctx.selectedKeys >= 2
        ? `${plural(ctx.selectedKeys, 'keyframe')} on ${plural(ctx.selectedKeyProps, 'property', 'properties')}`
        : 'Select the keyframes to stagger.'
      : ctx.selectedLayers >= 2
        ? `${plural(ctx.selectedLayers, 'layer')} selected`
        : 'Select two or more layers.';

  const what = keys ? 'keyframes' : count >= 2 ? plural(count, 'layer') : 'layers';
  const action = graph ? `Spread ${what}` : c.mode === 'out' ? `Chain ${what}` : `Stagger ${what}`;

  // Dots on the curve: one per group, at the order fraction the planner uses.
  const groups = Math.max(1, Math.ceil(Math.max(2, Math.min(count || 6, 12)) / Math.max(1, c.groupSize)));
  const dots: number[] = [];
  for (let g = 0; g < groups; g++) dots.push(groups > 1 ? g / (groups - 1) : 0);

  return (
    <Page
      title="Stagger"
      icon={graph ? 'stagger-graph' : 'stagger'}
      actions={<PresetBar store={staggerPresets} value={recipeOf(c)} onLoad={(r) => set(r)} />}
      tabs={
        <Segmented
          label="Stagger method"
          value={c.method}
          onChange={(v) => set({ method: v })}
          options={[
            { value: 'interval', label: 'Interval', icon: 'stagger', tip: 'A fixed time between items' },
            { value: 'graph', label: 'Graph', icon: 'stagger-graph', tip: 'Spread items along a timing curve' },
          ]}
        />
      }
      footer={
        <Button variant="primary" icon={graph ? 'stagger-graph' : 'stagger'} busy={busy} block onClick={() => applyStagger(c)}>
          {action}
        </Button>
      }
    >
      <ContextLine ok={ready}>{contextText}</ContextLine>
      <StaggerPreview c={c} count={keys ? Math.min(ctx.selectedKeyProps || ctx.selectedKeys, 8) : ctx.selectedLayers} />

      <Section>
        <Field label="Stagger" hint="Layers move in time as a whole. Keyframes moves the selected keys and leaves the layers where they are.">
          <Segmented
            label="What to stagger"
            value={c.type}
            onChange={(v) => set({ type: v })}
            options={[
              { value: 'layers', label: 'Layers', icon: 'layers' },
              { value: 'keys', label: 'Keyframes', icon: 'keyframe' },
            ]}
          />
        </Field>
        {graph ? null : (
          <>
            <Field label="Mode" hint="In-points: each item starts an interval after the previous one starts. Out-points: each starts when the previous one ends, minus the overlap.">
              <Segmented
                label="Mode"
                value={c.mode}
                onChange={(v) => set({ mode: v })}
                options={[
                  { value: 'in', label: 'In-points', tip: 'Start to start' },
                  { value: 'out', label: 'Out-points', tip: 'End to start (a chain)' },
                ]}
              />
            </Field>
            <Field label={c.mode === 'out' ? 'Overlap' : 'Interval'} hint={c.mode === 'out' ? 'How much each item overlaps the end of the previous one.' : 'Time between the starts of consecutive items (or groups).'}>
              <TimeField frames={c.intervalFrames} onChange={(f) => set({ intervalFrames: f })} min={0} max={10000} label={c.mode === 'out' ? 'Overlap' : 'Interval'} allowFractional />
            </Field>
          </>
        )}
      </Section>

      {graph ? (
        <Section title="Curve">
          <BezierEditor
            label="Stagger curve"
            value={c.curve}
            onChange={(curve) => set({ curve })}
            points={dots}
            xLabel="order"
            yLabel="start time"
          />
          <Field label="Shape">
            <Select
              label="Curve shape"
              value={curveId}
              onChange={(id) => {
                const k = CURVES.find((x) => x.id === id);
                if (k) set({ curve: k.curve });
              }}
              options={[...CURVES.map((k) => ({ value: k.id, label: k.name })), ...(curveId === 'custom' ? [{ value: 'custom', label: 'Custom' }] : [])]}
            />
          </Field>
          <Field label="Spread over" hint="Custom: over the duration below. Work area: the first item starts where the work area starts and the last one where it ends.">
            <Segmented
              label="Spread over"
              value={c.durationType}
              onChange={(v) => set({ durationType: v })}
              options={[
                { value: 'custom', label: 'Duration' },
                { value: 'workArea', label: 'Work area' },
              ]}
            />
          </Field>
          {!workArea ? (
            <Field label="Duration" hint="Time from the first item's start to the last item's start.">
              <TimeField frames={c.durationFrames} onChange={(f) => set({ durationFrames: f })} min={0} max={100000} label="Duration" />
            </Field>
          ) : null}
        </Section>
      ) : null}

      <More id="stagger" changed={changedCount(c, STAGGER_DEFAULTS, folded)}>
        {keys ? (
          <Field label="Move by" hint="What moves as one block. Auto: by layer when keys are on several layers, by property on one layer, by key on one property. Keyframes keep their spacing inside a block.">
            <Select
              label="Move keyframes by"
              value={c.keyUnit}
              onChange={(v) => set({ keyUnit: v })}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'layer', label: 'Layer', hint: 'all its selected keys' },
                { value: 'property', label: 'Property' },
                { value: 'key', label: 'Each key' },
              ]}
            />
          </Field>
        ) : null}
        <Field label="Order" hint="Which item goes first: the top of the timeline, the bottom, or the order you selected them in.">
          <Segmented
            label="Order"
            value={c.order}
            onChange={(v) => set({ order: v })}
            options={[
              { value: 'top', label: 'Top', tip: 'Top of the timeline first' },
              { value: 'bottom', label: 'Bottom', tip: 'Bottom of the timeline first' },
              { value: 'selection', label: 'Picked', tip: 'The order you selected them in' },
            ]}
          />
        </Field>
        {graph ? null : (
          <Field label="Direction" hint="Forward: later items go later in time. Backward: they go earlier, ending at the first item.">
            <Segmented
              label="Direction"
              value={c.direction}
              onChange={(v) => set({ direction: v })}
              options={[
                { value: 'forward', label: 'Forward', icon: 'chevron-right' },
                { value: 'backward', label: 'Backward', icon: 'back' },
              ]}
            />
          </Field>
        )}
        <Field label="Start at" hint="First item: it stays where it is and the rest follow. Current time: the first item moves to the time indicator." disabled={workArea}>
          <Segmented
            label="Start at"
            value={c.align}
            onChange={(v) => set({ align: v })}
            options={[
              { value: 'first', label: 'First item' },
              { value: 'cti', label: 'Current time' },
            ]}
          />
        </Field>
        <Field label="Group size" hint="Items per group. A group moves together, so 2 staggers pairs. 1 = no groups.">
          <NumberField value={c.groupSize} onChange={(v) => set({ groupSize: v })} min={1} max={1000} step={1} label="Group size" />
        </Field>
        <Toggle checked={c.randomize} onChange={(v) => set({ randomize: v })} label="Random order" hint="Shuffle the order. The same seed gives the same order again." />
        {c.randomize ? (
          <Field label="Seed">
            <NumberField value={c.seed} onChange={(v) => set({ seed: v })} min={1} max={99999} step={1} label="Seed" />
            <IconButton icon="dice" label="New random order" onClick={() => set({ seed: newSeed() })} />
          </Field>
        ) : null}
      </More>
    </Page>
  );
}

export function StaggerGraphPage() {
  return <StaggerPage initial="graph" />;
}

export function StaggerIntervalPage() {
  return <StaggerPage initial="interval" />;
}
