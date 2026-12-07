/** Composition pages: settings (and new compositions), crop, decompose and deep copy. */
import { Page, Section, Field, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { NumberField } from '../../ui/NumberField.tsx';
import { Select } from '../../ui/Select.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { running } from '../../app/actions.ts';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { PointGrid } from '../layout/parts.tsx';
import { COMP_DEFAULTS, compConfig, compPresets, COPY_DEFAULTS, copyConfig, CROP_DEFAULTS, cropConfig, DECOMPOSE_DEFAULTS, decomposeConfig, normalizeComp, type CompConfig } from './config.ts';
import { applyComp, runCopy, runCrop, runDecompose, takeActiveComp } from './actions.ts';

const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);

const RATES = ['23.976', '24', '25', '29.97', '30', '48', '50', '59.94', '60', '120'];
const ASPECTS: { value: string; label: string }[] = [
  { value: '1', label: 'Square pixels' },
  { value: '0.91', label: 'D1/DV NTSC (0.91)' },
  { value: '1.21', label: 'D1/DV NTSC widescreen (1.21)' },
  { value: '1.09', label: 'D1/DV PAL (1.09)' },
  { value: '1.46', label: 'D1/DV PAL widescreen (1.46)' },
  { value: '1.33', label: 'HDV 1080 / DVCPRO HD 720 (1.33)' },
  { value: '1.5', label: 'DVCPRO HD 1080 (1.5)' },
  { value: '2', label: 'Anamorphic 2:1 (2)' },
];

/** The frame rate After Effects uses for a rounded label (29.97 is 30000/1001). */
function rateValue(label: string): number {
  const n = parseFloat(label);
  if (Math.abs(n - 23.976) < 0.001) return 24000 / 1001;
  if (Math.abs(n - 29.97) < 0.001) return 30000 / 1001;
  if (Math.abs(n - 59.94) < 0.001) return 60000 / 1001;
  return n;
}

function rateLabel(fps: number): string {
  for (const r of RATES) if (Math.abs(rateValue(r) - fps) < 0.001) return r;
  return String(Math.round(fps * 1000) / 1000);
}

const sameSize = (a: CompConfig, b: CompConfig) =>
  a.width === b.width && a.height === b.height && Math.abs(a.pixelAspect - b.pixelAspect) < 1e-3 && Math.abs(a.frameRate - b.frameRate) < 1e-3 && Math.abs(a.duration - b.duration) < 1e-3;

export function CompositionPage() {
  const c = compConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<CompConfig>) => (compConfig.value = normalizeComp({ ...c, ...patch }));
  const setWidth = (width: number) => set(c.lockRatio && c.width ? { width, height: Math.max(4, Math.round((width * c.height) / c.width)) } : { width });
  const setHeight = (height: number) => set(c.lockRatio && c.height ? { height, width: Math.max(4, Math.round((height * c.width) / c.height)) } : { height });
  const rate = rateLabel(c.frameRate);
  const rateOptions = (RATES.indexOf(rate) >= 0 ? RATES : [rate, ...RATES]).map((r) => ({ value: r, label: r + ' fps' }));
  const aspect = String(Math.round(c.pixelAspect * 100) / 100);
  const aspectOptions = ASPECTS.some((a) => a.value === aspect) ? ASPECTS : [{ value: aspect, label: 'Custom (' + aspect + ')' }, ...ASPECTS];
  const busy = running.value === 'comp.settings' || running.value === 'comp.new';
  return (
    <Page
      title="Composition"
      icon="composition"
      actions={<IconButton icon="import" label="Read the active composition's settings" disabled={!ctx.hasComp} onClick={() => takeActiveComp()} />}
      footer={
        <>
          <Button icon="plus" busy={running.value === 'comp.new'} disabled={busy} onClick={() => applyComp(true)} tip="Make a new composition with these settings">
            New
          </Button>
          <Button variant="primary" icon="check" block busy={running.value === 'comp.settings'} disabled={busy || !ctx.hasComp} onClick={() => applyComp(false)}>
            Apply to {ctx.hasComp ? '“' + ctx.name + '”' : 'the composition'}
          </Button>
        </>
      }
    >
      <PresetBar store={compPresets} value={c} compare={sameSize} onLoad={(p) => (compConfig.value = normalizeComp({ ...p, anchor: c.anchor, name: c.name, lockRatio: c.lockRatio }))} noun="size" />
      <Section title="Size">
        <div class="size-row">
          <NumberField label="Width" value={c.width} min={4} max={30000} unit="px" onChange={setWidth} wide />
          <IconButton icon={c.lockRatio ? 'link' : 'unlink'} size="sm" active={c.lockRatio} label={c.lockRatio ? 'Unlock the aspect ratio' : 'Lock the aspect ratio'} onClick={() => set({ lockRatio: !c.lockRatio })} />
          <NumberField label="Height" value={c.height} min={4} max={30000} unit="px" onChange={setHeight} wide />
        </div>
        <Field label="Frame rate">
          <Select label="Frame rate" value={rate} options={rateOptions} onChange={(v) => set({ frameRate: rateValue(v) })} />
        </Field>
        <Field label="Duration">
          <NumberField label="Duration" value={c.duration} min={0.04} max={10800} step={1} precision={2} unit="s" onChange={(duration) => set({ duration })} wide />
        </Field>
      </Section>
      <More id="comp.settings" changed={changedCount(c, COMP_DEFAULTS, ['pixelAspect', 'anchor', 'name'])}>
        <Field label="Pixels">
          <Select label="Pixel aspect ratio" value={aspect} options={aspectOptions} onChange={(v) => set({ pixelAspect: parseFloat(v) })} />
        </Field>
        <Field label="Resize from" stacked hint="When the size changes, layers keep their place relative to this point of the frame, like the canvas size in Photoshop.">
          <PointGrid value={c.anchor} onPick={(fx, fy) => set({ anchor: [fx, fy] })} label="Grow or shrink from" />
        </Field>
        <Field label="New name" hint="For New. Empty: its size (1920x1080)." stacked>
          <input class="text-input" value={c.name} aria-label="Name for a new composition" placeholder="(automatic)" onInput={(e) => set({ name: (e.target as HTMLInputElement).value })} />
        </Field>
      </More>
    </Page>
  );
}

export function CropPage() {
  const c = cropConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<typeof c>) => (cropConfig.value = { ...c, ...patch });
  return (
    <Page
      title="Crop to Layers"
      icon="crop"
      footer={
        <Button variant="primary" icon="crop" block busy={running.value === 'comp.crop'} disabled={!ctx.selectedLayers} onClick={() => runCrop()}>
          Crop composition
        </Button>
      }
    >
      <ContextLine ok={ctx.selectedLayers > 0}>
        {ctx.selectedLayers ? `Fits “${ctx.name}” around ${plural(ctx.selectedLayers, 'selected layer')}.` : 'Select the layers to crop around.'}
        <HelpTip text="Every layer keeps its place in the picture. Where this composition is used as a precomp, the cropped frame shows from then on." />
      </ContextLine>
      <Field label="Padding" hint="Space kept around the layers.">
        <NumberField label="Padding" value={c.padding} min={0} max={10000} unit="px" onChange={(padding) => set({ padding })} />
      </Field>
      <More id="comp.crop" changed={changedCount(c, CROP_DEFAULTS, ['even', 'extents'])}>
        <Toggle checked={c.even} onChange={(even) => set({ even })} label="Even width and height" hint="Many video encoders need sizes divisible by 2." />
        <Toggle checked={c.extents} onChange={(extents) => set({ extents })} label="Include strokes" hint="Measure shape and text layers with their strokes." />
      </More>
    </Page>
  );
}

export function DecomposePage() {
  const c = decomposeConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<typeof c>) => (decomposeConfig.value = { ...c, ...patch });
  return (
    <Page
      title="Decompose"
      icon="decompose"
      footer={
        <Button variant="primary" icon="decompose" block busy={running.value === 'comp.decompose'} disabled={!ctx.selectedLayers} onClick={() => runDecompose()}>
          Release layers
        </Button>
      }
    >
      <ContextLine ok={ctx.selectedLayers > 0}>
        {ctx.selectedLayers ? 'Releases the layers of the selected precomps.' : 'Select a precomp layer.'}
        <HelpTip text="A null takes the precomp layer's place and transform; the released layers hang from it, keep their timing and parenting, and fade with its opacity. Time-remapped or stretched precomps are left as they are." />
      </ContextLine>
      <Field label="Where" stacked>
        <Segmented
          label="Which precomp layers"
          value={c.scope}
          onChange={(scope) => set({ scope })}
          options={[
            { value: 'layer', label: 'This layer', tip: 'Only the selected precomp layers' },
            { value: 'all', label: 'Everywhere', tip: 'Every layer in the project that uses the same precomp' },
          ]}
        />
      </Field>
      <More id="comp.decompose" changed={changedCount(c, DECOMPOSE_DEFAULTS, ['effects', 'removeComp'])}>
        <Toggle checked={c.effects} onChange={(effects) => set({ effects })} label="Copy its effects" hint="Each released layer gets the precomp layer's effects." />
        <Toggle checked={c.removeComp} onChange={(removeComp) => set({ removeComp })} label="Delete the precomp when unused" hint="Removes the composition from the project once nothing uses it." />
      </More>
    </Page>
  );
}

export function CopyCompPage() {
  const c = copyConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<typeof c>) => (copyConfig.value = { ...c, ...patch });
  const busy = running.value === 'comp.copy' || running.value === 'comp.copy.swap';
  return (
    <Page
      title="Copy Composition"
      icon="copy-comp"
      footer={
        <>
          <Button icon="swap" busy={running.value === 'comp.copy.swap'} disabled={busy || !ctx.selectedLayers} onClick={() => runCopy(true)} tip="Give the selected precomp layers their own copies, so changing them no longer changes the original">
            Swap in copies
          </Button>
          <Button variant="primary" icon="copy-comp" block busy={running.value === 'comp.copy'} disabled={busy} onClick={() => runCopy(false)}>
            Copy
          </Button>
        </>
      }
    >
      <ContextLine ok={ctx.hasComp}>
        {ctx.hasComp ? 'Copies the compositions selected in the Project panel, or “' + ctx.name + '”, with every precomp inside.' : 'Open a composition or select some in the Project panel.'}
        <HelpTip text="Footage is shared, not duplicated. A precomp used several times is copied once." />
      </ContextLine>
      <Field label="Names" stacked>
        <div class="affix-row">
          <input class="text-input" value={c.prefix} aria-label="Prefix" placeholder="prefix" onInput={(e) => set({ prefix: (e.target as HTMLInputElement).value })} />
          <span class="affix-name">Name</span>
          <input class="text-input" value={c.suffix} aria-label="Suffix" placeholder="suffix" onInput={(e) => set({ suffix: (e.target as HTMLInputElement).value })} />
        </div>
      </Field>
      <More id="comp.copy" changed={changedCount(c, COPY_DEFAULTS, ['folder', 'fixExpressions', 'open'])}>
        <Field label="Folder" hint="Where the copies go; “/” makes subfolders. Empty: next to the originals." stacked>
          <input class="text-input" value={c.folder} aria-label="Folder for the copies" placeholder="(next to the originals)" onInput={(e) => set({ folder: (e.target as HTMLInputElement).value })} />
        </Field>
        <Toggle checked={c.fixExpressions} onChange={(fixExpressions) => set({ fixExpressions })} label="Point expressions at the copies" hint="comp(“…”) references inside the copies name the copied compositions." />
        <Toggle checked={c.open} onChange={(open) => set({ open })} label="Open the copy" />
      </More>
    </Page>
  );
}
