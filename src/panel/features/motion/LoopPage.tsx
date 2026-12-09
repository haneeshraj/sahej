import type { LoopArgs } from '../../../shared/api/motion.ts';
import { Page, Section, Field, ContextLine, HelpTip } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Button } from '../../ui/Button.tsx';
import { context } from '../../state/context.ts';
import { run, running } from '../../app/actions.ts';
import { loopConfig } from './config.ts';
import { selectionText } from './parts.tsx';

export function applyLoop(c: LoopArgs) {
  return run('loop.apply', c, { label: 'loop' });
}

export function removeLoop() {
  return run('loop.remove', {}, { label: 'loop.remove' });
}

export function LoopPage() {
  const c = loopConfig.value;
  const set = (patch: Partial<LoopArgs>) => (loopConfig.value = { ...c, ...patch });
  const ctx = context.value;
  return (
    <Page
      title="Loop"
      icon="loop"
      footer={
        <>
          <Button variant="ghost" icon="unlink" busy={running.value === 'loop.remove'} onClick={() => removeLoop()} tip="Remove Sahaj loops from the selected properties or layers">
            Remove
          </Button>
          <Button variant="primary" icon="loop" busy={running.value === 'loop'} block onClick={() => applyLoop(c)}>
            Loop
          </Button>
        </>
      }
    >
      <ContextLine ok={ctx.hasComp && (ctx.selectedLayers > 0 || ctx.selectedKeys > 0)}>
        {selectionText(ctx, 'Select animated layers, or the properties to loop.')}
        <HelpTip text="Loops the properties with selected keyframes, else the selected properties, else every property of the selected layers that has two or more keyframes. It is a live expression (loopOut, loopIn): change the keyframes and the loop follows." />
      </ContextLine>
      <Section>
        <Field label="Type" stacked hint="Cycle repeats the keyframes. Ping-pong plays them forward, then backward. Offset starts each repeat where the last one ended. Continue carries on at the final speed.">
          <Segmented
            label="Loop type"
            value={c.type}
            onChange={(type) => set({ type })}
            options={[
              { value: 'cycle', label: 'Cycle', tip: 'Repeat the keyframes' },
              { value: 'pingpong', label: 'Ping-pong', tip: 'Forward, then backward' },
              { value: 'offset', label: 'Offset', tip: 'Each repeat starts where the last ended' },
              { value: 'continue', label: 'Continue', tip: 'Carry on at the final speed' },
            ]}
          />
        </Field>
        <Field label="Where" hint="After the last keyframe, before the first, or both.">
          <Segmented
            label="Where to loop"
            value={c.side}
            onChange={(side) => set({ side })}
            options={[
              { value: 'in', label: 'Before', tip: 'Before the first keyframe (loopIn)' },
              { value: 'out', label: 'After', tip: 'After the last keyframe (loopOut)' },
              { value: 'both', label: 'Both', tip: 'Before and after' },
            ]}
          />
        </Field>
      </Section>
    </Page>
  );
}
