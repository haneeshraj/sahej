import type { WiggleArgs } from '../../../shared/api/motion.ts';
import { Page, Section, Field, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { NumberField } from '../../ui/NumberField.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Button } from '../../ui/Button.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { run, running } from '../../app/actions.ts';
import { WIGGLE_DEFAULTS, wiggleConfig, wigglePresets, wiggleRecipe } from './config.ts';
import { plural } from './parts.tsx';

export function applyWiggle(c: WiggleArgs) {
  return run('wiggle.apply', c, { label: 'wiggle' });
}

export function removeWiggle() {
  return run('wiggle.remove', {}, { label: 'wiggle.remove' });
}

export function WigglePage() {
  const c = wiggleConfig.value;
  const set = (patch: Partial<WiggleArgs>) => (wiggleConfig.value = { ...c, ...patch });
  const ctx = context.value;
  return (
    <Page
      title="Wiggle"
      icon="wiggle"
      actions={<PresetBar store={wigglePresets} value={wiggleRecipe(c)} onLoad={(r) => set(r)} />}
      footer={
        <>
          <Button variant="ghost" icon="unlink" busy={running.value === 'wiggle.remove'} onClick={() => removeWiggle()} tip="Remove Sahaj wiggles, and their sliders, from the selected properties or layers">
            Remove
          </Button>
          <Button variant="primary" icon="wiggle" busy={running.value === 'wiggle'} block onClick={() => applyWiggle(c)}>
            Wiggle
          </Button>
        </>
      }
    >
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers > 0}>
        {!ctx.hasComp ? 'Open a composition.' : ctx.selectedLayers ? `${plural(ctx.selectedLayers, 'layer')} selected` : 'Select layers (their Position wiggles), or the properties to wiggle.'}
        <HelpTip text="Wiggles the selected properties, or the Position of the selected layers, with a live wiggle() expression on top of their own animation. Wiggle again to change it." />
      </ContextLine>
      <Section>
        <Field label="Frequency" hint="Wiggles per second.">
          <Slider label="Wiggle frequency" value={c.frequency} min={0} max={10} step={0.1} precision={1} inputMax={100} unit="/s" onChange={(frequency) => set({ frequency })} />
        </Field>
        <Field label="Amount" hint="How far it moves, in the property's own units: pixels for Position, degrees for Rotation, percent for Opacity and Scale.">
          <Slider label="Wiggle amount" value={c.amount} min={0} max={200} inputMax={100000} onChange={(amount) => set({ amount })} />
        </Field>
        <Field label="Axes" hint="For Position and other values with more than one number: wiggle all of them, or only X or Y and keep the other still.">
          <Segmented
            label="Axes"
            value={c.axes}
            onChange={(axes) => set({ axes })}
            options={[
              { value: 'all', label: 'All' },
              { value: 'x', label: 'X only' },
              { value: 'y', label: 'Y only' },
            ]}
          />
        </Field>
      </Section>
      <More id="wiggle" changed={changedCount(c, WIGGLE_DEFAULTS, ['seed', 'loop', 'sliders'])}>
        <Field label="Seed" hint="A different seed gives a different wiggle with the same settings.">
          <NumberField label="Seed" value={c.seed} min={0} max={100000} onChange={(seed) => set({ seed })} />
        </Field>
        <Toggle checked={c.loop > 0} onChange={(on) => set({ loop: on ? 2 : 0 })} label="Loop seamlessly" hint="The wiggle repeats, and the end meets the start, so it can loop forever." />
        {c.loop > 0 ? (
          <Field label="Every" hint="How long one loop lasts.">
            <NumberField label="Loop length" value={c.loop} min={0.1} max={3600} step={0.1} precision={2} unit="s" onChange={(loop) => set({ loop })} />
          </Field>
        ) : null}
        <Toggle
          checked={c.sliders}
          onChange={(sliders) => set({ sliders })}
          label="Add sliders to the layer"
          hint="A Frequency and an Amount slider for each wiggled property, under Effects, so you can change or animate the wiggle there (fade it in, for example)."
        />
      </More>
    </Page>
  );
}
