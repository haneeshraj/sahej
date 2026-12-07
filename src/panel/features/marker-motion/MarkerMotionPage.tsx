import type { MarkerMotionArgs } from '../../../shared/api/marker-motion.ts';
import { Page, Section, Field, ContextLine, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { TimeField } from '../../ui/NumberField.tsx';
import { Button } from '../../ui/Button.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { run, running } from '../../app/actions.ts';
import { MM_DEFAULTS, mmConfig } from './config.ts';
import { Diagram } from './Diagram.tsx';

function plural(n: number, one: string, many = one + 's'): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function applyMarkerMotion(c: MarkerMotionArgs) {
  return run('markerMotion.apply', c, { label: 'markerMotion' });
}

export function MarkerMotionPage() {
  const c = mmConfig.value;
  const set = (patch: Partial<MarkerMotionArgs>) => (mmConfig.value = { ...c, ...patch });
  const ctx = context.value;
  const grow = c.operation === 'grow';
  const live = c.output === 'live';
  const integrate = grow && live && c.growMethod === 'integrate';
  const markers = c.source === 'comp' ? ctx.compMarkers : ctx.layerMarkers;
  const ready = ctx.hasComp && ctx.selectedKeys >= (grow ? 2 : 1) && markers > 0;
  const busy = running.value === 'markerMotion';
  // Settings folded under More options, counted when they differ from the defaults.
  const folded: (keyof MarkerMotionArgs)[] = ['output', 'offsetFrames'];
  if (grow) folded.push('growMethod');
  if (live) folded.push('bounce');
  else folded.push('truncate', 'clearRange');

  const contextText = !ctx.hasComp
    ? 'Open a composition.'
    : ctx.selectedKeys === 0
      ? 'Select the keyframes to repeat.'
      : `${plural(ctx.selectedKeys, 'keyframe')} on ${plural(ctx.selectedKeyProps, 'property', 'properties')} · ${
          markers ? plural(markers, c.source === 'comp' ? 'composition marker' : 'layer marker') : c.source === 'comp' ? 'no composition markers' : 'no markers on the selected layers'
        }`;

  return (
    <Page
      title="Marker Motion"
      icon="marker-motion"
      footer={
        <>
          {live ? (
            <Button variant="ghost" icon="unlink" onClick={() => run('markerMotion.removeLive', {}, { label: 'markerMotion' })} tip="Remove Marker Motion expressions from the selected properties or layers">
              Remove live
            </Button>
          ) : null}
          <Button variant="primary" icon={grow ? 'grow' : 'copier'} busy={busy} block onClick={() => applyMarkerMotion(c)}>
            {live ? (grow ? 'Link Grow' : 'Link Copier') : grow ? 'Grow to markers' : 'Copy to markers'}
          </Button>
        </>
      }
    >
      <ContextLine ok={ready}>{contextText}</ContextLine>
      <Diagram c={c} />
      <Section>
        <Field label="Operation" hint="Copier repeats the animation as it is. Grow carries its change forward at every marker.">
          <Segmented
            label="Operation"
            value={c.operation}
            onChange={(v) => set({ operation: v })}
            options={[
              { value: 'copier', label: 'Copier', icon: 'copier', tip: 'Repeat the selected keyframes at every marker' },
              { value: 'grow', label: 'Grow', icon: 'grow', tip: 'Each repetition starts where the last one ended' },
            ]}
          />
        </Field>
        <Field label="Markers" hint="Layer markers: each layer uses its own markers. Composition markers: one set for every selected layer.">
          <Segmented
            label="Marker source"
            value={c.source}
            onChange={(v) => set({ source: v })}
            options={[
              { value: 'layer', label: 'Layer', icon: 'layers', tip: 'Markers on each layer (local)' },
              { value: 'comp', label: 'Comp', icon: 'composition', tip: 'Composition markers (global)' },
            ]}
          />
        </Field>
      </Section>

      <More id="markerMotion" changed={changedCount(c, MM_DEFAULTS, folded)}>
        <Field label="Output" hint="Keyframes are written into the timeline. Live adds an expression that follows the markers when you move them.">
          <Segmented
            label="Output"
            value={c.output}
            onChange={(v) => set({ output: v })}
            options={[
              { value: 'keys', label: 'Keyframes', icon: 'keyframe', tip: 'Write real keyframes at each marker' },
              { value: 'live', label: 'Live', icon: 'link', tip: 'Expression that updates when markers move' },
            ]}
          />
        </Field>
        {grow ? (
          <Field label="Grow by" hint="Step: 100→120, then 120→140… Integrate (Live only): the keys act as a speed pulse that adds up, so animate a pulse such as 0 → 360 → 0 and each marker advances the value by its area.">
            <Segmented
              label="Grow method"
              value={live ? c.growMethod : 'step'}
              onChange={(v) => set({ growMethod: v })}
              options={[
                { value: 'step', label: 'Step' },
                { value: 'integrate', label: 'Integrate', disabled: !live, tip: live ? 'Running total of the animation (speed pulse)' : 'Available with Live output' },
              ]}
            />
          </Field>
        ) : null}
        <Field label="Offset" hint="Shift every repetition relative to its marker (negative = earlier, e.g. to anticipate a beat).">
          <TimeField frames={c.offsetFrames} onChange={(f) => set({ offsetFrames: f })} min={-600} max={600} label="Offset" allowFractional />
        </Field>
        {!live ? (
          <>
            <Toggle checked={c.truncate} onChange={(v) => set({ truncate: v })} label="Stop at the next marker" hint="When markers are closer than the animation, each copy ends where the next one starts." />
            <Toggle checked={c.clearRange} onChange={(v) => set({ clearRange: v })} label="Replace keys in each copy's range" hint="Remove other keyframes between a copy's first and last key first. Your selected keyframes are never touched." />
          </>
        ) : null}
        {live && !integrate ? (
          <>
            <Toggle
              checked={c.bounce.enabled}
              onChange={(v) => set({ bounce: { ...c.bounce, enabled: v } })}
              label="Bounce after each repetition"
              hint="An inertial wobble when the animation ends, driven by its final speed: an ease that stops dead gives no bounce."
            />
            {c.bounce.enabled ? (
              <>
                <Field label="Amount">
                  <Slider label="Bounce amount" value={c.bounce.amount} min={0} max={100} onChange={(v) => set({ bounce: { ...c.bounce, amount: v } })} />
                </Field>
                <Field label="Frequency">
                  <Slider label="Bounce frequency" value={c.bounce.frequency} min={0} max={100} onChange={(v) => set({ bounce: { ...c.bounce, frequency: v } })} />
                </Field>
                <Field label="Resistance">
                  <Slider label="Bounce resistance" value={c.bounce.resistance} min={0} max={100} onChange={(v) => set({ bounce: { ...c.bounce, resistance: v } })} />
                </Field>
              </>
            ) : null}
          </>
        ) : null}
      </More>
    </Page>
  );
}
