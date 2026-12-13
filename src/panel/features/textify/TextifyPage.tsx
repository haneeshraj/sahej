import { useState } from 'preact/hooks';
import type { TextifyExtra } from '../../../shared/api/textify.ts';
import {
  TEXTIFY_DEFAULTS,
  TEXTIFY_PROPS,
  copyProps,
  randomTextify,
  sameProps,
  textifySettleTime,
  textifySpec,
  type TextifyOrder,
  type TextifyPivot,
  type TextifyProp,
  type TextifyPropSpec,
  type TextifyRecipe,
} from '../../../core/textify.ts';
import { hexToRgb, rgbToHex } from '../../../core/color.ts';
import type { IconName } from '../../icons/icons.ts';
import { Icon } from '../../ui/Icon.tsx';
import { Page, Section, Field, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Select } from '../../ui/Select.tsx';
import { TimeField } from '../../ui/NumberField.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { Button } from '../../ui/Button.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { isExpanded, setExpanded } from '../../state/settings.ts';
import { run, running } from '../../app/actions.ts';
import { ColorWell } from '../color/parts.tsx';
import { plural } from '../motion/parts.tsx';
import { textifyConfig, textifyPresets } from './config.ts';
import { TextifyPreview } from './Preview.tsx';

export function applyTextify(c: TextifyRecipe, label = 'textify') {
  return run('textify.apply', c, { label });
}

export function removeTextify() {
  return run('textify.remove', {}, { label: 'textify.remove' });
}

export function addExtra(kind: TextifyExtra) {
  return run('textify.extra', { kind }, { label: 'textify.' + kind });
}

/** A new random look on the page and in the preview; Textify puts it on the layers. */
export function randomLook() {
  textifyPresets.current.value = '';
  textifyConfig.value = randomTextify(Math.random);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Every built-in and saved look, one click each, and Random. */
function Looks({ c }: { c: TextifyRecipe }) {
  return (
    <div class="chip-row" role="group" aria-label="Looks">
      {textifyPresets.all.value.map((p) => {
        const on = same(p.data, c);
        return (
          <button
            key={p.id}
            type="button"
            class={'chip' + (on ? ' is-on' : '')}
            aria-pressed={on}
            onClick={() => {
              textifyPresets.current.value = p.id;
              textifyConfig.value = JSON.parse(JSON.stringify(p.data)) as TextifyRecipe;
            }}
          >
            {p.name}
          </button>
        );
      })}
      <button type="button" class="chip tx-random" data-tip="A random look. Click again for another." onClick={randomLook}>
        <Icon name="dice" size={12} />
        Random
      </button>
    </div>
  );
}

function tipFor(spec: TextifyPropSpec): string {
  return spec.tip + (spec.needs3D ? '. Turns on per-character 3D.' : '');
}

/** An effect's value: where a piece starts (In) or ends up (Out). */
function Amount({ prop, onChange }: { prop: TextifyProp; onChange: (v: number[]) => void }) {
  const spec = textifySpec(prop.id);
  if (!spec) return null;
  const v = prop.value;
  if (spec.kind === 'color') return <ColorWell label={spec.label} value={rgbToHex(v)} onChange={(hex) => onChange(hexToRgb(hex) || v)} />;
  if (spec.kind === 'char') {
    return (
      <input
        class="text-input tx-char"
        value={String.fromCharCode(v[0])}
        aria-label={spec.label}
        data-tip="The character each piece shows. Type one to change it."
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
  return (
    <Slider
      label={spec.label}
      value={v[0]}
      min={spec.range[0]}
      max={spec.range[1]}
      inputMin={spec.min}
      inputMax={spec.max}
      unit={spec.unit}
      onChange={(x) => onChange([x])}
    />
  );
}

type Side = 'in' | 'out';

/** In and Out: which effects each side has, their values, and Mirror. */
function Effects({ c, set }: { c: TextifyRecipe; set: (patch: Partial<TextifyRecipe>) => void }) {
  const [side, setSide] = useState<Side>('in');
  const props = side === 'in' ? c.inProps : c.outProps;
  const other = side === 'in' ? c.outProps : c.inProps;
  const put = (list: TextifyProp[]) => set(side === 'in' ? { inProps: list } : { outProps: list });
  const has = (id: string) => props.some((p) => p.id === id);
  const toggle = (s: TextifyPropSpec) => put(has(s.id) ? props.filter((p) => p.id !== s.id) : props.concat([{ id: s.id, value: s.def.slice() }]));
  /** One side gets the other's effects. */
  const copy = (to: Side) => set(to === 'out' ? { outProps: copyProps(c.inProps) } : { inProps: copyProps(c.outProps) });
  const moreOpen = isExpanded('textify-effects');
  const moreOn = props.filter((p) => textifySpec(p.id)?.more).length;
  const mirrored = sameProps(props, other);
  const otherName = side === 'in' ? 'Out' : 'In';

  return (
    <Section
      title="Effects"
      help="Click the effects each piece comes in with (In) and goes out with (Out). The values are where a piece starts when it comes in, and where it ends up when it goes out. Mirror gives the other side the same effects, so the text leaves the way it came in."
    >
      <div class="tx-sides">
        <Segmented
          label="Effects for"
          value={side}
          onChange={setSide}
          options={[
            { value: 'in', label: c.inProps.length ? `In · ${c.inProps.length}` : 'In', tip: 'How each piece comes in' },
            { value: 'out', label: c.outProps.length ? `Out · ${c.outProps.length}` : 'Out', tip: 'How each piece goes out' },
          ]}
        />
        <Button
          small
          icon="flip-h"
          disabled={!props.length || mirrored}
          tip={mirrored ? `${otherName} already has the same effects` : `Give ${otherName} the same effects`}
          onClick={() => copy(side === 'in' ? 'out' : 'in')}
        >
          Mirror
        </Button>
      </div>
      <div class="tx-effects" role="group" aria-label={side === 'in' ? 'Effects to come in with' : 'Effects to go out with'}>
        {TEXTIFY_PROPS.filter((s) => !s.more || moreOpen).map((s) => {
          const on = has(s.id);
          return (
            <button key={s.id} type="button" class={'chip tx-chip' + (on ? ' is-on' : '')} aria-pressed={on} data-tip={tipFor(s)} onClick={() => toggle(s)}>
              {s.label}
            </button>
          );
        })}
        <button type="button" class="chip chip-more tx-chip" aria-expanded={moreOpen} onClick={() => setExpanded('textify-effects', !moreOpen)}>
          {moreOpen ? 'Fewer' : moreOn ? `More · ${moreOn}` : 'More…'}
        </button>
      </div>
      {props.length ? (
        <div class="tx-amounts">
          {props.map((p, i) => {
            const s = textifySpec(p.id);
            return s ? (
              <Field key={p.id} label={s.label} hint={tipFor(s)}>
                <Amount prop={p} onChange={(value) => put(props.map((q, j) => (j === i ? { id: q.id, value } : q)))} />
              </Field>
            ) : null;
          })}
        </div>
      ) : (
        <div class="tx-empty">
          <span>{side === 'in' ? 'Nothing comes in: the text is there from the start.' : 'Nothing goes out: the text stays until the layer ends.'}</span>
          {other.length ? (
            <Button small icon="flip-h" onClick={() => copy(side)}>
              Same as {otherName}
            </Button>
          ) : null}
        </div>
      )}
    </Section>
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
  const empty = c.inProps.length === 0 && c.outProps.length === 0;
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
            Untextify
          </Button>
          <Button variant="primary" icon="textify" busy={running.value === 'textify'} disabled={empty} block onClick={() => applyTextify(c)}>
            Textify
          </Button>
        </>
      }
    >
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers > 0}>
        {contextText}
        <HelpTip text="Pick a look or the effects, watch the preview, then Textify the selected text layers. Each piece comes in from the layer's in point and goes out so the last is gone at its out point, so trim the layer to time it. Stagger, Speed and Bounce are also sliders under Effects on the layer. Textify again to change the look; Untextify takes it off." />
      </ContextLine>
      <TextifyPreview r={c} fps={ctx.frameRate} />
      <Section title="Looks">
        <Looks c={c} />
      </Section>
      <Effects c={c} set={set} />
      <Section title="Timing">
        <Field label="Animate">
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
        <Field label="Speed" hint={`How quickly each piece settles: higher is snappier. Now each takes about ${settle < 0.1 ? settle.toFixed(2) : settle.toFixed(1)} s.`}>
          <Slider label="Speed" value={c.speed} min={1} max={30} step={0.5} precision={1} inputMin={0.5} inputMax={200} onChange={(speed) => set({ speed })} />
        </Field>
        <Field label="Bounce" hint="Swings per second as a piece settles. 0 glides in without overshooting.">
          <Slider label="Bounce" value={c.bounce} min={0} max={8} step={0.5} precision={1} inputMax={30} unit="/s" onChange={(bounce) => set({ bounce })} />
        </Field>
        <Field label="Stagger" hint="Time between one piece starting and the next.">
          <TimeField frames={c.stagger} onChange={(stagger) => set({ stagger })} min={0} max={600} label="Stagger" allowFractional />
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
