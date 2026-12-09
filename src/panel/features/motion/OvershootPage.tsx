import type { OvershootArgs } from '../../../shared/api/motion.ts';
import type { OvershootKind } from '../../../core/overshoot.ts';
import { Page, Section, Field, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { Button } from '../../ui/Button.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { run, running } from '../../app/actions.ts';
import { OVERSHOOT_DEFAULTS, bounceConfig, bouncePresets, inertiaConfig, inertiaPresets, overshootRecipe } from './config.ts';
import { OvershootPreview, selectionText } from './parts.tsx';

const NAME: { [K in OvershootKind]: string } = { inertia: 'Inertia', bounce: 'Bounce' };

export function applyOvershoot(c: OvershootArgs) {
  return run('overshoot.apply', c, { label: c.kind });
}

export function removeOvershoot(kind: OvershootKind) {
  return run('overshoot.remove', { kind }, { label: kind + '.remove' });
}

function OvershootPage({ kind }: { kind: OvershootKind }) {
  const config = kind === 'bounce' ? bounceConfig : inertiaConfig;
  const presets = kind === 'bounce' ? bouncePresets : inertiaPresets;
  const c = config.value;
  const set = (patch: Partial<OvershootArgs>) => (config.value = { ...c, ...patch });
  const ctx = context.value;
  const live = c.output === 'live';
  const bounce = kind === 'bounce';
  const name = NAME[kind];
  // Keyframes output with only layers selected goes after every keyframe where they stop.
  const ready = ctx.hasComp && (ctx.selectedKeys > 0 || ctx.selectedLayers > 0);
  const none = live ? 'Select animated layers, or the properties to ' + (bounce ? 'bounce.' : 'overshoot.') : 'Select the keyframes where the motion stops.';
  const help = bounce
    ? 'Where a move arrives at a keyframe with speed, it bounces back off the keyframe like a ball off the floor, each bounce lower. A move that eases in arrives at rest, so it does not bounce: make the last keyframe linear, or ease only the start.'
    : 'Where a move arrives at a keyframe with speed, it carries on past the keyframe and swings back and forth around it, dying down like a spring. The faster it arrives, the bigger the swing. A move that eases in arrives at rest, so there is nothing to carry on: make the last keyframe linear, or ease only the start.';

  return (
    <Page
      title={name}
      icon={kind}
      actions={<PresetBar store={presets} value={overshootRecipe(c)} onLoad={(r) => set(r)} />}
      footer={
        <>
          {live ? (
            <Button variant="ghost" icon="unlink" busy={running.value === kind + '.remove'} onClick={() => removeOvershoot(kind)} tip={`Remove the live ${name.toLowerCase()} from the selected properties or layers`}>
              Remove live
            </Button>
          ) : null}
          <Button variant="primary" icon={kind} busy={running.value === kind} block onClick={() => applyOvershoot(c)}>
            {(live ? 'Link ' : 'Add ') + name.toLowerCase()}
          </Button>
        </>
      }
    >
      <ContextLine ok={ready}>
        {selectionText(ctx, none)}
        <HelpTip text={help} />
      </ContextLine>
      <OvershootPreview c={c} fps={ctx.frameRate} />
      <Section>
        {bounce ? (
          <>
            <Field label="Elasticity" hint="How much speed each bounce keeps: higher bounces higher and longer.">
              <Slider label="Elasticity" value={c.amount} min={0} max={95} unit="%" onChange={(amount) => set({ amount })} />
            </Field>
            <Field label="Frequency" hint="Bounces per second at the start. The first bounce lasts 1 ÷ frequency seconds, and each one after is shorter.">
              <Slider label="Bounce frequency" value={c.frequency} min={0.5} max={10} step={0.1} precision={1} inputMin={0.1} inputMax={30} unit="/s" onChange={(frequency) => set({ frequency })} />
            </Field>
          </>
        ) : (
          <>
            <Field label="Amount" hint="How far it carries on, as a share of the speed it arrives with.">
              <Slider label="Inertia amount" value={c.amount} min={0} max={200} inputMax={300} unit="%" onChange={(amount) => set({ amount })} />
            </Field>
            <Field label="Frequency" hint="Swings per second.">
              <Slider label="Inertia frequency" value={c.frequency} min={0.5} max={10} step={0.1} precision={1} inputMin={0.1} inputMax={30} unit="/s" onChange={(frequency) => set({ frequency })} />
            </Field>
            <Field label="Decay" hint="How quickly the swings die down: higher settles sooner.">
              <Slider label="Inertia decay" value={c.decay} min={0.5} max={20} step={0.1} precision={1} inputMin={0.1} inputMax={50} onChange={(decay) => set({ decay })} />
            </Field>
          </>
        )}
      </Section>
      <More id={kind} changed={changedCount(c, OVERSHOOT_DEFAULTS[kind], ['output'])}>
        <Field label="Output" hint="Keyframes are written after each keyframe where the motion stops, and you can edit them. Live adds an expression that follows when you change the keyframes.">
          <Segmented
            label="Output"
            value={c.output}
            onChange={(output) => set({ output })}
            options={[
              { value: 'keys', label: 'Keyframes', icon: 'keyframe', tip: 'Write real keyframes' },
              { value: 'live', label: 'Live', icon: 'link', tip: 'An expression that follows the keyframes' },
            ]}
          />
        </Field>
      </More>
    </Page>
  );
}

export function InertiaPage() {
  return <OvershootPage kind="inertia" />;
}

export function BouncePage() {
  return <OvershootPage kind="bounce" />;
}
