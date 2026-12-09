import type { BeatsArgs, BeatTarget } from '../../../shared/api/beats.ts';
import { Page, Section, Field, ContextLine, HelpTip } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { TimeField } from '../../ui/NumberField.tsx';
import { Button } from '../../ui/Button.tsx';
import { context } from '../../state/context.ts';
import { run, running } from '../../app/actions.ts';
import { beatsConfig } from './config.ts';

export function findBeats(c: BeatsArgs) {
  return run('beats.find', c, { label: 'beats' });
}

export function clearBeats(target: BeatTarget) {
  return run('beats.clear', { target }, { label: 'beats.clear' });
}

export function BeatsPage() {
  const c = beatsConfig.value;
  const set = (patch: Partial<BeatsArgs>) => (beatsConfig.value = { ...c, ...patch });
  const ctx = context.value;
  const contextText = !ctx.hasComp
    ? 'Open a composition.'
    : ctx.selectedLayers === 0
      ? 'Select the music: a layer with audio.'
      : `${ctx.selectedLayers} ${ctx.selectedLayers === 1 ? 'layer' : 'layers'} selected`;
  return (
    <Page
      title="Beat Markers"
      icon="beats"
      footer={
        <>
          <Button
            variant="ghost"
            icon="trash"
            busy={running.value === 'beats.clear'}
            onClick={() => clearBeats(c.target)}
            tip={c.target === 'comp' ? 'Remove the beat markers in the work area from the composition' : 'Remove the beat markers in the work area from the selected layers'}
          >
            Clear
          </Button>
          <Button variant="primary" icon="beats" busy={running.value === 'beats'} block onClick={() => findBeats(c)}>
            Find beats
          </Button>
        </>
      }
    >
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers > 0}>
        {contextText}
        <HelpTip text="After Effects measures how loud the selected audio is over the work area (Convert Audio to Keyframes), and Sahaj puts a marker named Beat where each beat starts. Running it again replaces the earlier beat markers in the work area. Then Marker Motion can animate on every beat." />
      </ContextLine>
      <Section>
        <Field label="Sensitivity" hint="Higher finds quieter beats; lower keeps only the strongest.">
          <Slider label="Sensitivity" value={c.sensitivity} min={0} max={100} onChange={(sensitivity) => set({ sensitivity })} />
        </Field>
        <Field label="Shortest gap" hint="Beats closer together than this count as one, and the stronger one stays.">
          <TimeField frames={c.minGap} onChange={(minGap) => set({ minGap })} min={1} max={600} label="Shortest gap between beats" />
        </Field>
        <Field label="Markers" hint="On each selected audio layer, or on the composition.">
          <Segmented
            label="Where the markers go"
            value={c.target}
            onChange={(target) => set({ target })}
            options={[
              { value: 'layer', label: 'Layer', icon: 'layers', tip: 'Markers on the audio layers' },
              { value: 'comp', label: 'Comp', icon: 'composition', tip: 'Composition markers' },
            ]}
          />
        </Field>
      </Section>
    </Page>
  );
}
