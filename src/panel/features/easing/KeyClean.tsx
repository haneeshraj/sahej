import { Page, Section, Field, ContextLine, HelpTip } from '../../ui/Layout.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Button } from '../../ui/Button.tsx';
import { context } from '../../state/context.ts';
import { run, running } from '../../app/actions.ts';
import { featureState, mergeDefaults } from '../../state/feature-state.ts';

export const keyCleanConfig = featureState<{ tolerance: number }>('keyClean', (stored) => {
  const c = mergeDefaults({ tolerance: 0 }, stored);
  c.tolerance = Number.isFinite(c.tolerance) ? Math.max(0, Math.min(10, c.tolerance)) : 0;
  return c;
});

export function runKeyClean(tolerance: number) {
  return run('keyClean.apply', { tolerance }, { label: 'keyClean' });
}

const MARKS = [
  { value: '0', label: 'Exact' },
  { value: '3', label: 'Low' },
  { value: '6', label: 'Mid', tip: 'Medium' },
  { value: '10', label: 'High' },
];

export function KeyCleanPage() {
  const c = keyCleanConfig.value;
  const ctx = context.value;
  const busy = running.value === 'keyClean';
  const mark = MARKS.find((m) => Number(m.value) === c.tolerance)?.value || '';
  const target = !ctx.hasComp
    ? 'Open a composition.'
    : ctx.selectedKeys
      ? `Cleans the ${ctx.selectedKeys} selected keyframes.`
      : ctx.selectedLayers
        ? 'Cleans every animated property of the selected layers (or the selected properties).'
        : 'Select keyframes, properties or layers.';
  return (
    <Page
      title="Key Clean"
      icon="key-clean"
      footer={
        <Button variant="primary" icon="key-clean" busy={busy} block onClick={() => runKeyClean(c.tolerance)}>
          Remove redundant keys
        </Button>
      }
    >
      <ContextLine ok={ctx.hasComp && (ctx.selectedKeys > 0 || ctx.selectedLayers > 0)}>
        {target}
        <HelpTip text="Exact removes only keys the animation does not need at all, such as repeats and points on a straight line. Higher tolerances simplify tracking and baked data. The first and last keys and hold keys always stay." />
      </ContextLine>
      <Section>
        <Field label="Tolerance" hint="How far the animation may move when a key goes: pixels for positions, the property's own units for everything else.">
          <Slider label="Tolerance" value={c.tolerance} min={0} max={10} step={0.1} precision={1} onChange={(v) => (keyCleanConfig.value = { tolerance: v })} />
        </Field>
        <Field label="Preset">
          <Segmented label="Tolerance preset" value={mark} onChange={(v) => (keyCleanConfig.value = { tolerance: Number(v) })} options={MARKS} />
        </Field>
      </Section>
    </Page>
  );
}
