/** Timeline page: frame-snap stepping, the work area, trimming the composition and layers. */
import { Page, Section, Field, ContextLine, More } from '../../ui/Layout.tsx';
import { Button } from '../../ui/Button.tsx';
import { Check } from '../../ui/Toggle.tsx';
import { NumberField } from '../../ui/NumberField.tsx';
import { running } from '../../app/actions.ts';
import { context } from '../../state/context.ts';
import { timelineConfig, type StepTarget } from './config.ts';
import { runStep, runTrimComp, runTrimLayers, runWorkArea } from './actions.ts';

const STEPS: { target: StepTarget; label: string; tip: string }[] = [
  { target: 'playhead', label: 'Playhead', tip: 'Move the current time' },
  { target: 'start', label: 'Work area start', tip: 'Move the work area’s start handle' },
  { target: 'end', label: 'Work area end', tip: 'Move the work area’s end handle' },
  { target: 'workArea', label: 'Whole work area', tip: 'Slide the work area, keeping its length' },
];

/** Back and forward buttons for some of the frame-snap targets. */
function StepRows({ steps, frames, off }: { steps: typeof STEPS; frames: number; off: boolean }) {
  const n = `${frames} frame${frames === 1 ? '' : 's'}`;
  return (
    <div class="step-grid" role="group" aria-label="Step by the frame snap">
      {steps.map((s) => (
        <div key={s.target} class="step-row">
          <span class="step-label" title={s.tip}>
            {s.label}
          </span>
          <Button small disabled={off} onClick={() => runStep(-1, s.target)} tip={`${s.tip}: ${n} back`}>
            −{frames}
          </Button>
          <Button small disabled={off} onClick={() => runStep(1, s.target)} tip={`${s.tip}: ${n} forward`}>
            +{frames}
          </Button>
        </div>
      ))}
    </div>
  );
}

export function TimelinePage() {
  const c = timelineConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<typeof c>) => (timelineConfig.value = { ...c, ...patch });
  const off = !ctx.hasComp;
  const busy = (id: string) => running.value === id;
  return (
    <Page title="Timeline" icon="timeline">
      <ContextLine ok={ctx.hasComp}>{ctx.hasComp ? `“${ctx.name}”${ctx.selectedLayers ? `, ${ctx.selectedLayers} selected layer${ctx.selectedLayers === 1 ? '' : 's'}` : ''}.` : 'Open a composition.'}</ContextLine>
      <Section title="Frame snap">
        <Field label="Step" hint="How far the buttons below move, in frames.">
          <NumberField label="Frames per step" value={c.frames} min={1} max={10000} unit="f" onChange={(frames) => set({ frames })} />
        </Field>
        <StepRows steps={STEPS.slice(0, 1)} frames={c.frames} off={off} />
        <More id="timeline.snap" label="Work area handles">
          <StepRows steps={STEPS.slice(1)} frames={c.frames} off={off} />
        </More>
      </Section>
      <Section title="Work area">
        <div class="button-grid">
          <Button icon="layers" disabled={off} busy={busy('timeline.workArea.layers')} onClick={() => runWorkArea('layers')} tip="From the first in point to the last out point of the selected layers (or of all)">
            To layers
          </Button>
          <Button icon="keyframe" disabled={off} busy={busy('timeline.workArea.keys')} onClick={() => runWorkArea('keys')} tip="Around the selected keyframes, or every keyframe of the selected layers">
            To keyframes
          </Button>
          <Button icon="composition" disabled={off} busy={busy('timeline.workArea.comp')} onClick={() => runWorkArea('comp')} tip="The whole composition">
            Whole comp
          </Button>
        </div>
      </Section>
      <Section title="Trim composition" help="Layers, keyframes and markers move with the cut, and precomp layers that show this composition elsewhere keep showing the same frames at the same moments.">
        <div class="button-grid">
          <Button icon="work-area" disabled={off} busy={busy('timeline.trimComp.workArea')} onClick={() => runTrimComp('workArea')} tip="Cut the composition to its work area">
            To work area
          </Button>
          <Button icon="layers" disabled={off} busy={busy('timeline.trimComp.layers')} onClick={() => runTrimComp('layers')} tip="Fit the composition to the selected layers (or all), growing it if needed">
            To layers
          </Button>
        </div>
      </Section>
      <Section title="Trim layers">
        <div class="check-row">
          <Check checked={c.trimIn} onChange={(trimIn) => set({ trimIn: trimIn || !c.trimOut })} label="In point" />
          <Check checked={c.trimOut} onChange={(trimOut) => set({ trimOut: trimOut || !c.trimIn })} label="Out point" />
        </div>
        <div class="button-grid">
          <Button icon="keyframe" disabled={off || !ctx.selectedLayers} busy={busy('timeline.trimLayers.keys')} onClick={() => runTrimLayers('keys')} tip="Each selected layer to its own first and last keyframe">
            To keyframes
          </Button>
          <Button icon="work-area" disabled={off || !ctx.selectedLayers} busy={busy('timeline.trimLayers.workArea')} onClick={() => runTrimLayers('workArea')} tip="The selected layers to the work area">
            To work area
          </Button>
        </div>
      </Section>
    </Page>
  );
}
