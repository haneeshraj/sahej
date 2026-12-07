import { Page, Section, Field, ContextLine, HelpTip } from '../../ui/Layout.tsx';
import { changedCount } from '../../state/feature-state.ts';
import { Segmented } from '../../ui/Segmented.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { context } from '../../state/context.ts';
import { running } from '../../app/actions.ts';
import { ANCHOR_DEFAULTS, anchorConfig, flipConfig, layoutOptions, type AnchorConfig } from './config.ts';
import { runAnchor, runFlip } from './actions.ts';
import { MeasureOptions, PointGrid, pointLabel } from './parts.tsx';

const MODE_NOTE: { [k in AnchorConfig['to']]: string } = {
  each: 'Each layer gets the point on its own bounds.',
  selection: 'Every layer gets the same point on the bounds of the whole selection: a shared pivot.',
  average: 'Every layer gets the average of their centers: a shared pivot.',
  first: 'The others take the anchor point of the first layer you selected.',
  last: 'The others take the anchor point of the last layer you selected.',
};

export function AnchorPage() {
  const c = anchorConfig.value;
  const ctx = context.value;
  const set = (patch: Partial<AnchorConfig>) => (anchorConfig.value = { ...c, ...patch });
  const usesPoint = c.to === 'each' || c.to === 'selection';
  const need = c.to === 'first' || c.to === 'last' ? 2 : 1;
  const ready = ctx.hasComp && ctx.selectedLayers >= need;
  const busy = running.value === 'layout.anchor';
  return (
    <Page
      title="Anchor Point"
      icon="anchor"
      footer={
        <Button variant="primary" icon="anchor" busy={busy} block disabled={!ctx.hasComp} onClick={() => runAnchor()}>
          {usesPoint ? `Move anchor: ${pointLabel(c.point[0], c.point[1]).toLowerCase()}` : 'Move anchor'}
        </Button>
      }
    >
      <ContextLine ok={ready}>
        {!ctx.hasComp ? 'Open a composition.' : ready ? `${ctx.selectedLayers} layer${ctx.selectedLayers === 1 ? '' : 's'}: the layers stay where they are on screen.` : need === 2 ? 'Select two or more layers.' : 'Select the layers whose anchor point should move.'}
        <HelpTip text={MODE_NOTE[c.to]} />
      </ContextLine>
      <Section>
        <Field label="Anchor to">
          <Segmented
            label="Anchor to"
            value={c.to}
            onChange={(v) => set({ to: v })}
            options={[
              { value: 'each', label: 'Each', tip: 'A point on each layer' },
              { value: 'selection', label: 'All', tip: 'A point on the whole selection' },
              { value: 'average', label: 'Avg', tip: 'The average of the layers’ centers' },
              { value: 'first', label: 'First', tip: 'The first selected layer’s anchor point' },
              { value: 'last', label: 'Last', tip: 'The last selected layer’s anchor point' },
            ]}
          />
        </Field>
        <Field label="Point" hint="Click a point to move the anchor there.">
          <PointGrid
            label="Anchor point"
            value={usesPoint ? c.point : null}
            disabled={!usesPoint}
            onPick={(fx, fy) => {
              set({ point: [fx, fy] });
              runAnchor({ point: [fx, fy] });
            }}
          />
        </Field>
      </Section>
      <MeasureOptions id="layout.anchor" keys={false} masks={false} changed={changedCount(c, ANCHOR_DEFAULTS, ['rotationLock', 'masks'])}>
        <Toggle
          checked={c.rotationLock}
          onChange={(v) => set({ rotationLock: v })}
          label="Rotation lock"
          hint="On: corners and edges are the layer’s own, turning with it. Off: they are the upright bounds of the rotated layer. The center is the same either way."
        />
        <Toggle checked={c.masks} onChange={(v) => set({ masks: v })} label="Include masks" hint="Find the bounds from what the layer’s masks show." />
      </MeasureOptions>
    </Page>
  );
}

export function FlipPage() {
  const c = flipConfig.value;
  const ctx = context.value;
  const extents = layoutOptions.value;
  return (
    <Page title="Flip" icon="flip-h">
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers > 0}>
        {!ctx.hasComp ? 'Open a composition.' : ctx.selectedLayers ? `${ctx.selectedLayers} layer${ctx.selectedLayers === 1 ? '' : 's'} selected` : 'Select the layers to flip.'}
        <HelpTip
          text={`Flipping mirrors the whole animation: keyframed position, rotation and scale flip too, so a layer moving right moves left. Layers flip around the center of their${extents.masks ? ' masked' : ''} bounds.`}
        />
      </ContextLine>
      <Section>
        <Field label="Flip">
          <div class="icon-row">
            <IconButton icon="flip-h" label="Flip horizontally" onClick={() => runFlip('h')} />
            <IconButton icon="flip-v" label="Flip vertically" onClick={() => runFlip('v')} />
            <IconButton icon="flip-diag" label="Flip both ways" onClick={() => runFlip('both')} />
          </div>
        </Field>
        <Toggle checked={c.group} onChange={(v) => (flipConfig.value = { group: v })} label="Flip as a group" hint="Two or more layers: mirror the whole selection around its center, swapping their places. Off: each layer flips in place." />
      </Section>
      <MeasureOptions keys={false} />
    </Page>
  );
}
