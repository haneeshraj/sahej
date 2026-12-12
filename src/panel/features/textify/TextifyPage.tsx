import type { TextifyExtra } from '../../../shared/api/textify.ts';
import {
  TEXTIFY_DEFAULTS,
  TEXTIFY_PROPS,
  exitProps,
  randomTextify,
  settleAmount,
  textifySettleTime,
  textifySpec,
  type TextifyOrder,
  type TextifyPivot,
  type TextifyProp,
  type TextifyPropId,
  type TextifyRecipe,
} from '../../../core/textify.ts';
import { hexToRgb, rgbToHex } from '../../../core/color.ts';
import type { IconName } from '../../icons/icons.ts';
import { Page, Section, Field, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Select } from '../../ui/Select.tsx';
import { NumberField, TimeField } from '../../ui/NumberField.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { run, running } from '../../app/actions.ts';
import { ColorWell } from '../color/parts.tsx';
import { plural } from '../motion/parts.tsx';
import { textifyConfig, textifyPresets } from './config.ts';

export function applyTextify(c: TextifyRecipe, label = 'textify') {
  return run('textify.apply', c, { label });
}

export function removeTextify() {
  return run('textify.remove', {}, { label: 'textify.remove' });
}

export function addExtra(kind: TextifyExtra) {
  return run('textify.extra', { kind }, { label: 'textify.' + kind });
}

/** A new random look, put straight onto the selected layers. */
export function randomLook() {
  const look = randomTextify(Math.random);
  textifyConfig.value = look;
  return context.value.selectedLayers > 0 ? applyTextify(look, 'textify.random') : null;
}

/** The add menu's groups. */
const GROUP: { [K in TextifyPropId]: string } = {
  position: 'Move',
  anchor: 'Move',
  scale: 'Move',
  rotation: 'Move',
  rotationX: 'Move',
  rotationY: 'Move',
  skew: 'Move',
  skewAxis: 'Move',
  opacity: 'Look',
  blur: 'Look',
  fill: 'Look',
  tracking: 'Type',
  lineSpacing: 'Type',
  charOffset: 'Type',
  charValue: 'Type',
};

function ValueEditor({ prop, onChange }: { prop: TextifyProp; onChange: (v: number[]) => void }) {
  const spec = textifySpec(prop.id);
  if (!spec) return null;
  const v = prop.value;
  if (spec.kind === 'pair') {
    return (
      <div class="tx-pair">
        <NumberField label={spec.label + ' X'} value={v[0]} min={spec.min} max={spec.max} unit={spec.unit} onChange={(x) => onChange([x, v[1]])} />
        <NumberField label={spec.label + ' Y'} value={v[1]} min={spec.min} max={spec.max} unit={spec.unit} onChange={(y) => onChange([v[0], y])} />
      </div>
    );
  }
  if (spec.kind === 'color') return <ColorWell label={spec.label} value={rgbToHex(v)} onChange={(hex) => onChange(hexToRgb(hex) || v)} />;
  if (spec.kind === 'char') {
    return (
      <input
        class="text-input tx-char"
        value={String.fromCharCode(v[0])}
        aria-label={spec.label}
        data-tip="The character each piece shows first. Type one to change it."
        onInput={(e) => {
          const el = e.currentTarget as HTMLInputElement;
          // The newest character typed replaces the old one.
          const s = el.value;
          if (s) onChange([s.charCodeAt(s.length - 1)]);
          else el.value = String.fromCharCode(v[0]);
        }}
      />
    );
  }
  return <NumberField label={spec.label} value={v[0]} min={spec.min} max={spec.max} unit={spec.unit} wide onChange={(x) => onChange([x])} />;
}

/** The properties a side animates, each with the value a piece starts (In) or ends (Out) at. */
function PropList({ side, props, onChange }: { side: 'in' | 'out'; props: TextifyProp[]; onChange: (props: TextifyProp[]) => void }) {
  const free = TEXTIFY_PROPS.filter((s) => !props.some((p) => p.id === s.id));
  return (
    <div class="tx-props">
      {props.length === 0 ? <div class="tx-empty">{side === 'in' ? 'Nothing comes in yet: add a property.' : 'Nothing goes out yet: add a property.'}</div> : null}
      {props.map((p, i) => {
        const spec = textifySpec(p.id);
        if (!spec) return null;
        return (
          <div class="tx-prop" key={p.id}>
            <span class="tx-prop-label" data-tip={spec.needs3D ? 'Turns on per-character 3D for the layer' : undefined}>
              {spec.label}
            </span>
            <ValueEditor prop={p} onChange={(value) => onChange(props.map((q, j) => (j === i ? { id: q.id, value } : q)))} />
            <IconButton icon="close" size="sm" label={'Remove ' + spec.label} onClick={() => onChange(props.filter((_, j) => j !== i))} />
          </div>
        );
      })}
      {free.length ? (
        <Select<TextifyPropId | ''>
          label={side === 'in' ? 'Add a property to come in with' : 'Add a property to go out with'}
          value=""
          placeholder="Add property…"
          options={free.map((s) => ({ value: s.id, label: s.label, group: GROUP[s.id] }))}
          onChange={(id) => {
            const s = textifySpec(id);
            if (s) onChange(props.concat([{ id: s.id, value: s.def.slice() }]));
          }}
        />
      ) : null}
    </div>
  );
}

const W = 280;
const H = 64;
const LEFT = 8;
const BASE = H - 10;
const RISE = 34;
const PIECES = 5;

/**
 * Five pieces, one after another: each waits, then settles from where it starts (the baseline) to
 * rest (the dashed line), overshooting with the bounce. Drawn from the same math as the expressions.
 */
function TimingPreview({ c, fps }: { c: TextifyRecipe; fps: number }) {
  const lag = c.stagger / (fps > 0 ? fps : 30);
  const span = Math.max(0.25, lag * (PIECES - 1) + Math.min(4, textifySettleTime(c.speed)));
  const sx = (W - LEFT * 2) / span;
  const top = BASE - RISE;
  const y = (a: number) => Math.max(3, Math.min(H - 3, top + (a / 100) * RISE));
  const steps = 160;
  const paths: string[] = [];
  for (let k = 0; k < PIECES; k++) {
    const start = k * lag;
    let d = `M${LEFT} ${BASE} L${(LEFT + start * sx).toFixed(1)} ${BASE}`;
    for (let i = 1; i <= steps; i++) {
      const t = start + (i / steps) * (span - start);
      d += ` L${(LEFT + t * sx).toFixed(1)} ${y(settleAmount(t - start, c.speed, c.bounce)).toFixed(1)}`;
    }
    paths.push(d);
  }
  return (
    <svg class="tx-preview" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Preview of the timing: pieces settling one after another">
      <line x1={LEFT} x2={W - LEFT} y1={top} y2={top} class="os-target" />
      {paths
        .map((d, k) => <path d={d} class="tx-curve" style={{ opacity: 1 - k * (0.7 / PIECES) }} />)
        .reverse()}
    </svg>
  );
}

function orderOptions(lines: boolean): { value: TextifyOrder; label: string }[] {
  return [
    { value: 'forward', label: lines ? 'Top to bottom' : 'Left to right' },
    { value: 'backward', label: lines ? 'Bottom to top' : 'Right to left' },
    { value: 'middle', label: 'Middle out' },
    { value: 'random', label: 'Random' },
  ];
}

const PIVOTS: { value: TextifyPivot; label: string }[] = [
  { value: 'auto', label: 'Same as the pieces' },
  { value: 'character', label: 'Each character' },
  { value: 'word', label: 'Each word' },
  { value: 'line', label: 'Each line' },
  { value: 'all', label: 'The whole layer' },
];

const EXTRAS: { kind: TextifyExtra; label: string; icon: IconName; tip: string }[] = [
  { kind: 'rgbSplit', label: 'RGB split', icon: 'rgb-split', tip: 'Red, green and blue copies that drift apart, set from a control null' },
  { kind: 'reflection', label: 'Reflection', icon: 'reflection', tip: 'A mirrored copy under the layer that fades out' },
  { kind: 'shadow', label: 'Shadow', icon: 'shadow', tip: 'A soft shadow on the floor under the layer' },
  { kind: 'clip', label: 'Clip to box', icon: 'crop', tip: 'Puts the layer in a box its size, so it can slide in from out of view' },
];

export function TextifyPage() {
  const c = textifyConfig.value;
  const set = (patch: Partial<TextifyRecipe>) => (textifyConfig.value = { ...c, ...patch });
  const ctx = context.value;
  const empty = c.inProps.length === 0 && exitProps(c).length === 0;
  const settle = textifySettleTime(c.speed);
  const contextText = !ctx.hasComp ? 'Open a composition.' : ctx.selectedLayers === 0 ? 'Select text layers.' : `${plural(ctx.selectedLayers, 'layer')} selected`;

  return (
    <Page
      title="Textify"
      icon="textify"
      actions={<PresetBar store={textifyPresets} value={c} onLoad={(r) => (textifyConfig.value = r)} noun="look" />}
      footer={
        <>
          <Button variant="ghost" icon="unlink" busy={running.value === 'textify.remove'} onClick={() => removeTextify()} tip="Take Textify off the selected text layers">
            Remove
          </Button>
          <Button icon="dice" busy={running.value === 'textify.random'} onClick={() => randomLook()} tip="A random look, put on the selected text layers">
            Random
          </Button>
          <Button variant="primary" icon="textify" busy={running.value === 'textify'} disabled={empty} block onClick={() => applyTextify(c)}>
            Textify
          </Button>
        </>
      }
    >
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers > 0}>
        {contextText}
        <HelpTip text="Each selected text layer gets two text animators: Textify In holds where each piece starts, Textify Out where it goes. The pieces come in one after another from the layer's in point and leave so the last is gone at its out point, so trim the layer to time them. Stagger, Speed and Bounce are sliders under Effects, so you can change or keyframe them there. Run it again to change the look." />
      </ContextLine>
      <TimingPreview c={c} fps={ctx.frameRate} />
      <Section title="In" help="Where each piece starts. It moves from these values to the text as you set it.">
        <PropList side="in" props={c.inProps} onChange={(inProps) => set({ inProps })} />
      </Section>
      <Section title="Out" help="How each piece leaves before the layer ends.">
        <Field label="Leave">
          <Segmented
            label="How the pieces leave"
            value={c.outMode}
            onChange={(outMode) => set({ outMode })}
            options={[
              { value: 'none', label: 'Stay', tip: 'Stays on until the layer ends' },
              { value: 'mirror', label: 'Reverse', tip: 'Leaves the way it came in' },
              { value: 'own', label: 'Custom', tip: 'Leaves with values of its own' },
            ]}
          />
        </Field>
        {c.outMode === 'own' ? <PropList side="out" props={c.outProps} onChange={(outProps) => set({ outProps })} /> : null}
      </Section>
      <Section title="Timing">
        <Field label="Pieces">
          <Segmented
            label="Animate one at a time"
            value={c.basedOn}
            onChange={(basedOn) => set({ basedOn })}
            options={[
              { value: 'characters', label: 'Letters', tip: 'One character at a time (spaces are skipped)' },
              { value: 'words', label: 'Words', tip: 'One word at a time' },
              { value: 'lines', label: 'Lines', tip: 'One line at a time' },
            ]}
          />
        </Field>
        <Field label="Order">
          <Select label="Which piece goes first" value={c.order} onChange={(order) => set({ order })} options={orderOptions(c.basedOn === 'lines')} />
        </Field>
        <Field label="Stagger" hint="Time between one piece starting and the next.">
          <TimeField frames={c.stagger} onChange={(stagger) => set({ stagger })} min={0} max={600} label="Stagger" allowFractional />
        </Field>
        <Field label="Speed" hint={`How quickly each piece settles: higher is snappier. Now each takes about ${settle < 0.1 ? settle.toFixed(2) : settle.toFixed(1)} s.`}>
          <Slider label="Speed" value={c.speed} min={1} max={30} step={0.5} precision={1} inputMin={0.5} inputMax={200} onChange={(speed) => set({ speed })} />
        </Field>
        <Field label="Bounce" hint="Swings per second as a piece settles. 0 glides in without overshooting.">
          <Slider label="Bounce" value={c.bounce} min={0} max={8} step={0.5} precision={1} inputMax={30} unit="/s" onChange={(bounce) => set({ bounce })} />
        </Field>
      </Section>
      <More id="textify" changed={changedCount(c, TEXTIFY_DEFAULTS, ['pivot'])}>
        <Field label="Pivot" hint="What each piece scales and turns around: After Effects' Anchor Point Grouping.">
          <Select label="Pivot" value={c.pivot} onChange={(pivot) => set({ pivot })} options={PIVOTS} />
        </Field>
      </More>
      <Section title="Extras" help="Each click adds one to every selected layer. They work on any layer you can see, not just text.">
        <div class="button-pair">
          {EXTRAS.map((x) => (
            <Button small icon={x.icon} busy={running.value === 'textify.' + x.kind} tip={x.tip} onClick={() => addExtra(x.kind)}>
              {x.label}
            </Button>
          ))}
        </div>
      </Section>
    </Page>
  );
}
