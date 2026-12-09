import type { ConnectArgs, FollowPathArgs, NullArgs } from '../../../shared/api/rig.ts';
import { hexToRgb, rgbToHex } from '../../../core/color.ts';
import { Page, Section, Field, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Button } from '../../ui/Button.tsx';
import { ColorWell } from '../color/parts.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { confirmRemoval, run, running } from '../../app/actions.ts';
import { CONNECT_DEFAULTS, connectConfig, followConfig, nullConfig } from './config.ts';

export function connectLayers(c: ConnectArgs) {
  return run('connect.create', c, { label: 'connect' });
}

export function followPath(c: FollowPathArgs) {
  return run('followPath.create', c, { label: 'followPath' });
}

export async function releaseFollowPath() {
  const ok = await confirmRemoval({
    title: 'Release Follow Path',
    message: 'Turn the motion along the path into keyframes and remove the rig from the selected layers? You can undo this.',
    confirmLabel: 'Release',
  });
  if (!ok) return null;
  return run('followPath.release', {}, { label: 'followPath.release' });
}

export function addNull(c: NullArgs) {
  return run('nullFromSelection.create', c, { label: 'nullFromSelection' });
}

function layersText(none: string): string {
  const ctx = context.value;
  if (!ctx.hasComp) return 'Open a composition.';
  if (ctx.selectedLayers === 0) return none;
  return `${ctx.selectedLayers} ${ctx.selectedLayers === 1 ? 'layer' : 'layers'} selected`;
}

export function ConnectPage() {
  const c = connectConfig.value;
  const set = (patch: Partial<ConnectArgs>) => (connectConfig.value = { ...c, ...patch });
  const ctx = context.value;
  const hub = c.mode === 'hub';
  return (
    <Page
      title="Connect Layers"
      icon="connect"
      footer={
        <Button variant="primary" icon="connect" busy={running.value === 'connect'} block onClick={() => connectLayers(c)}>
          Connect
        </Button>
      }
    >
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers >= 2}>
        {ctx.hasComp && ctx.selectedLayers === 1 ? 'Select one more layer.' : layersText('Select two or more layers, in the order the line should go.')}
        <HelpTip text="A shape layer draws a line through the anchor points of the selected layers and keeps following them as they move, 2D or 3D. Pick the layers in the order the line should go." />
      </ContextLine>
      <Section>
        <Field label="Shape" hint="Chain: through the layers in the order you picked them. Hub: from the first layer to each of the others.">
          <Segmented
            label="Shape of the line"
            value={c.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { value: 'chain', label: 'Chain', tip: 'One line through the layers in order' },
              { value: 'hub', label: 'Hub', tip: 'A spoke from the first layer to each other one' },
            ]}
          />
        </Field>
        <Toggle checked={c.curved && !hub} disabled={hub} onChange={(curved) => set({ curved })} label="Curved" hint={hub ? 'Hub spokes are straight.' : 'A smooth curve through the layers instead of straight lines.'} />
        <Field label="Width">
          <Slider label="Stroke width" value={c.width} min={0.5} max={40} step={0.5} precision={1} inputMin={0.1} inputMax={1000} unit="px" onChange={(width) => set({ width })} />
        </Field>
        <Field label="Color">
          <ColorWell label="Stroke color" value={rgbToHex(c.color)} onChange={(hex) => set({ color: hexToRgb(hex) || c.color })} />
        </Field>
      </Section>
      <More id="connect" changed={changedCount(c, CONNECT_DEFAULTS, ['closed', 'trim'])}>
        <Toggle checked={c.closed && !hub} disabled={hub} onChange={(closed) => set({ closed })} label="Close the loop" hint="Chain only: carry on from the last layer back to the first (three or more layers)." />
        <Toggle checked={c.trim} onChange={(trim) => set({ trim })} label="Add Trim Paths" hint="To draw the line on: animate its End from 0 to 100%." />
      </More>
    </Page>
  );
}

export function FollowPathPage() {
  const c = followConfig.value;
  const set = (patch: Partial<FollowPathArgs>) => (followConfig.value = { ...c, ...patch });
  const ctx = context.value;
  return (
    <Page
      title="Follow Path"
      icon="follow-path"
      footer={
        <>
          <Button variant="ghost" icon="unlink" busy={running.value === 'followPath.release'} onClick={() => releaseFollowPath()} tip="Turn the selected layers' motion along the path into keyframes and remove the rig">
            Release
          </Button>
          <Button variant="primary" icon="follow-path" busy={running.value === 'followPath'} block onClick={() => followPath(c)}>
            Follow path
          </Button>
        </>
      }
    >
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers >= 2}>
        {ctx.hasComp && ctx.selectedLayers < 2 ? 'Select the layers to move, then the layer with the path last.' : layersText('')}
        <HelpTip text="The layer picked last holds the path: a mask or a shape path (or select the Path property itself). Every other selected layer travels along it, driven by a Follow Path slider on the layer that runs 0 to 100% over the work area: move, ease or reverse its keyframes to change the timing. Release turns the motion into keyframes." />
      </ContextLine>
      <Section>
        <Toggle checked={c.orient} onChange={(orient) => set({ orient })} label="Turn with the path" hint="Each layer rotates to face the way the path goes, on top of its own rotation." />
      </Section>
    </Page>
  );
}

export function NullPage() {
  const c = nullConfig.value;
  const set = (patch: Partial<NullArgs>) => (nullConfig.value = { ...c, ...patch });
  const ctx = context.value;
  return (
    <Page
      title="Parent to Null"
      icon="null-parent"
      footer={
        <Button variant="primary" icon="null-parent" busy={running.value === 'nullFromSelection'} block onClick={() => addNull(c)}>
          Add null
        </Button>
      }
    >
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers > 0}>
        {layersText('Select the layers the null should carry.')}
        <HelpTip text="Adds a null named Control above the layers and parents them to it, so moving, scaling or turning the null carries them all. Every layer stays exactly where it is. Layers parented to another selected layer keep that parent; any other parent is replaced by the null." />
      </ContextLine>
      <Section>
        <Field label="Place it" hint="In the middle of the selected layers, or on the first selected layer's anchor point (it turns and scales about that point).">
          <Segmented
            label="Where the null goes"
            value={c.at}
            onChange={(at) => set({ at })}
            options={[
              { value: 'center', label: 'Middle', icon: 'anchor-average', tip: 'The middle of the selected layers' },
              { value: 'first', label: 'First layer', icon: 'anchor-first', tip: "The first selected layer's anchor point" },
            ]}
          />
        </Field>
      </Section>
    </Page>
  );
}
