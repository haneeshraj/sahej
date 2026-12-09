import type { VertexNullsArgs } from '../../../shared/api/vertex-nulls.ts';
import { Page, Field, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { Button } from '../../ui/Button.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { confirmRemoval, run, running } from '../../app/actions.ts';
import { VN_DEFAULTS, vnConfig } from './config.ts';
import { Diagram } from './Diagram.tsx';

export function addVertexNulls(c: VertexNullsArgs) {
  return run('vertexNulls.create', c, { label: 'vertexNulls' });
}

export async function releaseVertexNulls() {
  const ok = await confirmRemoval({
    title: 'Release Vertex Nulls',
    message: 'Delete the nulls and keep the shape? If the nulls move, their motion becomes path keyframes. You can undo this.',
    confirmLabel: 'Release',
  });
  if (!ok) return null;
  return run('vertexNulls.release', {}, { label: 'vertexNulls.release' });
}

export function VertexNullsPage() {
  const c = vnConfig.value;
  const set = (patch: Partial<VertexNullsArgs>) => (vnConfig.value = { ...c, ...patch });
  const ctx = context.value;
  const ready = ctx.hasComp && ctx.selectedLayers > 0;
  const contextText = !ctx.hasComp
    ? 'Open a composition.'
    : ctx.selectedLayers === 0
      ? 'Select shape layers, paths or masks.'
      : `${ctx.selectedLayers} ${ctx.selectedLayers === 1 ? 'layer' : 'layers'} selected`;

  return (
    <Page
      title="Vertex Nulls"
      icon="vertex-nulls"
      footer={
        <>
          <Button
            variant="ghost"
            icon="unlink"
            busy={running.value === 'vertexNulls.release'}
            onClick={() => releaseVertexNulls()}
            tip="Delete the nulls of the selected layers, paths or nulls and keep the shape"
          >
            Release
          </Button>
          <Button variant="primary" icon="vertex-nulls" busy={running.value === 'vertexNulls'} block onClick={() => addVertexNulls(c)}>
            Add nulls
          </Button>
        </>
      }
    >
      <ContextLine ok={ready}>
        {contextText}
        <HelpTip text="Every point of the selected paths or masks gets a null, parented to its layer. Move or animate a null and its point follows, curve handles and all. Release deletes the nulls and keeps the shape; if they moved, the motion becomes path keyframes." />
      </ContextLine>
      <Diagram />
      <More id="vertexNulls" changed={changedCount(c, VN_DEFAULTS, ['size'])}>
        <Field label="Null size" hint="The square each null draws in the viewer. The nulls scale with their layer.">
          <Slider label="Null size" value={c.size} min={4} max={100} inputMax={400} unit="px" onChange={(v) => set({ size: v })} />
        </Field>
      </More>
    </Page>
  );
}
