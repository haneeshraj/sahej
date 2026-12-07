import { useEffect } from 'preact/hooks';
import type { Bezier } from '../../../core/stagger.ts';
import { easeToCubic, speedAt } from '../../../core/ease.ts';
import type { EaseRead, EaseSides } from '../../../shared/api/easing.ts';
import { Page, Section, Field, ContextLine, HelpTip, More, Note } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { NumberField } from '../../ui/NumberField.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { BezierEditor } from '../../ui/BezierEditor.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { running } from '../../app/actions.ts';
import { cssCurve, easeClipboard, EASING_DEFAULTS, easingConfig, influenceCurve, lastRead, type EaseTab, type EasingConfig } from './config.ts';
import { applyEase, argsFor, copyEase, pasteEase, readEase, stepKeys } from './actions.ts';
import { EaseLibrary } from './Library.tsx';

/** A dot travelling with the curve, so its feel is visible before applying it. */
function EasePreview({ c }: { c: Bezier }) {
  return (
    <div class="ease-preview" aria-hidden="true">
      <span class="ease-dot" style={{ animationTimingFunction: cssCurve(c) }} key={cssCurve(c)} />
    </div>
  );
}

/** Speed over the segment for a curve (normalised: 1 = the average speed). */
function SpeedGraph({ c }: { c: Bezier }) {
  const W = 240;
  const H = 64;
  const pts: number[] = [];
  for (let i = 0; i <= 48; i++) pts.push(speedAt(c, i / 48));
  const max = Math.max(1.2, ...pts.map((v) => Math.abs(v)));
  const min = Math.min(0, ...pts);
  const y = (v: number) => 6 + (1 - (v - min) / (max - min)) * (H - 12);
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${(4 + (i / 48) * (W - 8)).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  return (
    <svg class="speed-graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Speed over the segment">
      <line x1="4" x2={W - 4} y1={y(0)} y2={y(0)} class="speed-zero" />
      <line x1="4" x2={W - 4} y1={y(1)} y2={y(1)} class="speed-avg" />
      <path d={d} class="speed-line" />
    </svg>
  );
}

/**
 * The curve the Speed tab's values make. Speeds only mean a shape for a known distance and
 * duration, so this needs a read segment; with both speeds 0 the shape is the influence curve.
 */
function speedCurve(c: EasingConfig, read: EaseRead | null): Bezier | null {
  if (read && read.ok && read.segment && read.distance && read.duration > 0) {
    return easeToCubic({ speed: c.speedOut, influence: c.influenceOut }, { speed: c.speedIn, influence: c.influenceIn }, read.distance, read.duration);
  }
  return !c.speedIn && !c.speedOut ? influenceCurve(c) : null;
}

/**
 * Slider range for speeds: about three times the segment's average speed, rounded to 1, 2 or 5
 * x 10^n, and never less than the current values. The field beside it takes any value.
 */
function speedRange(c: EasingConfig, read: EaseRead | null): { min: number; max: number; step: number; precision: number } {
  const avg = read && read.ok && read.segment && read.duration > 0 ? Math.abs(read.distance) / read.duration : 0;
  const top = Math.max(avg * 3, Math.abs(c.speedOut) * 1.25, Math.abs(c.speedIn) * 1.25, 10);
  const p = Math.pow(10, Math.floor(Math.log10(top)));
  const max = [1, 2, 5, 10].map((m) => m * p).find((v) => v >= top - 1e-9) || 10 * p;
  const step = Math.min(1, Math.pow(10, Math.floor(Math.log10(max / 1000))));
  return { min: c.speedOut < 0 || c.speedIn < 0 ? -max : 0, max, step, precision: Math.max(0, Math.min(2, -Math.round(Math.log10(step)))) };
}

const fmt = (v: number) => String(Math.round(v * 1000) / 1000);

export function EasingPage({ initial }: { initial?: EaseTab }) {
  const c = easingConfig.value;
  const set = (patch: Partial<EasingConfig>) => (easingConfig.value = { ...c, ...patch });
  const ctx = context.value;
  const read = lastRead.value;
  const busy = running.value === 'easing';

  useEffect(() => {
    if (initial && easingConfig.value.tab !== initial) easingConfig.value = { ...easingConfig.value, tab: initial };
  }, []);
  // Follow the selection: re-read whenever what is selected changes.
  useEffect(() => {
    readEase(easingConfig.value.follow);
  }, [ctx.selectedKeys, ctx.selectedKeyProps, ctx.name]);

  const curve = c.tab === 'influence' ? influenceCurve(c) : c.tab === 'speed' ? speedCurve(c, read) : c.curve;
  const units = read?.units || 'units/s';
  const range = speedRange(c, read);
  const contextText = !ctx.hasComp
    ? 'Open a composition.'
    : read && read.ok
      ? `${read.totalKeys} keyframe${read.totalKeys === 1 ? '' : 's'} · ${read.property}${read.segment ? '' : ' (one key: in and out)'}`
      : read?.message || 'Select keyframes to ease.';

  return (
    <Page
      title="Easing"
      icon="ease"
      actions={
        <>
          <IconButton icon="back" size="sm" label="Previous keyframes" tipKeys="Select the previous set of keys" onClick={() => stepKeys(-1)} />
          <IconButton icon="chevron-right" size="sm" label="Next keyframes" tipKeys="Select the next set of keys" onClick={() => stepKeys(1)} />
          <IconButton
            icon="link"
            size="sm"
            label={c.follow ? 'Following the selection' : 'Follow the selection'}
            tipKeys="On: the editor shows the selected keys' ease"
            active={c.follow}
            onClick={() => {
              set({ follow: !c.follow });
              if (!c.follow) readEase(true);
            }}
          />
        </>
      }
      tabs={
        <Segmented
          label="Ease mode"
          value={c.tab}
          onChange={(v) => set({ tab: v })}
          options={[
            { value: 'curve', label: 'Curve', icon: 'cubic', tip: 'A curve that fits any distance and duration' },
            { value: 'influence', label: 'Influence', icon: 'value-graph', tip: 'How long each side eases (speed 0)' },
            { value: 'speed', label: 'Speed', icon: 'speed-graph', tip: 'Exact speed and influence values' },
          ]}
        />
      }
      footer={
        <>
          <IconButton icon="copy-ease" label="Copy ease" tipKeys="Copy the selected keys' ease" onClick={copyEase} />
          <IconButton
            icon="paste-ease"
            label="Paste ease"
            tipKeys={easeClipboard.value ? `Paste as ${c.pasteMode === 'cubic' ? 'curve' : c.pasteMode} (${easeClipboard.value.property})` : 'Copy an ease first'}
            disabled={!easeClipboard.value}
            onClick={() => pasteEase(c.pasteMode)}
          />
          <Button variant="primary" icon="ease" busy={busy} block onClick={() => applyEase(argsFor(c))}>
            Apply ease
          </Button>
        </>
      }
    >
      <ContextLine ok={!!read?.ok}>{contextText}</ContextLine>

      {c.tab === 'curve' ? <BezierEditor label="Ease curve" value={c.curve} onChange={(b) => set({ curve: b })} yMin={-0.6} yMax={1.6} xLabel="time" yLabel="value" /> : null}

      {c.tab === 'influence' ? (
        <Section>
          <Field label="Ease out" hint="Influence leaving the first key: how long it takes to get going.">
            <Slider
              label="Influence out"
              value={c.influenceOut}
              min={0.1}
              max={100}
              step={0.1}
              precision={1}
              unit="%"
              onChange={(v) => set(c.linkInfluence ? { influenceOut: v, influenceIn: v } : { influenceOut: v })}
            />
          </Field>
          <Field label="Ease in" hint="Influence arriving at the last key: how long it takes to settle.">
            <Slider
              label="Influence in"
              value={c.influenceIn}
              min={0.1}
              max={100}
              step={0.1}
              precision={1}
              unit="%"
              onChange={(v) => set(c.linkInfluence ? { influenceOut: v, influenceIn: v } : { influenceIn: v })}
            />
          </Field>
          <Toggle checked={c.linkInfluence} onChange={(v) => set({ linkInfluence: v })} label="Same on both sides" />
        </Section>
      ) : null}

      {c.tab === 'speed' ? (
        <Section>
          {curve ? <SpeedGraph c={curve} /> : <Note>Select two keyframes to see these speeds as a curve.</Note>}
          <Field label="Out speed" hint={`Speed leaving the first key, in ${units}. The same numbers suit keys of a similar distance; Curve fits any distance.`}>
            <Slider label="Out speed" value={c.speedOut} onChange={(v) => set({ speedOut: v })} min={range.min} max={range.max} step={range.step} precision={range.precision} unit={units} inputMin={-1e6} inputMax={1e6} />
          </Field>
          <Field label="Out influence" hint="How far the out speed reaches into the segment.">
            <Slider label="Out influence" value={c.influenceOut} onChange={(v) => set({ influenceOut: v })} min={0.1} max={100} step={0.1} precision={1} unit="%" />
          </Field>
          <Field label="In speed" hint={`Speed arriving at the last key, in ${units}.`}>
            <Slider label="In speed" value={c.speedIn} onChange={(v) => set({ speedIn: v })} min={range.min} max={range.max} step={range.step} precision={range.precision} unit={units} inputMin={-1e6} inputMax={1e6} />
          </Field>
          <Field label="In influence" hint="How far the in speed reaches back into the segment.">
            <Slider label="In influence" value={c.influenceIn} onChange={(v) => set({ influenceIn: v })} min={0.1} max={100} step={0.1} precision={1} unit="%" />
          </Field>
        </Section>
      ) : null}

      <Section>
        {curve ? (
          <Field label="Preview" hint="A dot moving with this ease.">
            <EasePreview c={curve} />
          </Field>
        ) : null}
        <Field label="Apply to" hint="Segments: between the selected keys (one key: its in and out). Ease in / Ease out: that side of every selected key.">
          <Segmented<EaseSides>
            label="Apply to"
            value={c.sides}
            onChange={(v) => set({ sides: v })}
            options={[
              { value: 'both', label: 'Segments' },
              { value: 'in', label: 'Ease in' },
              { value: 'out', label: 'Ease out' },
            ]}
          />
        </Field>
        {read?.ok && read.values.curve === null && read.segment ? <Note kind="warning">The selected segment holds or does not change value, so it has no curve to show.</Note> : null}
      </Section>

      <More id="easing" changed={changedCount(c, EASING_DEFAULTS, c.tab === 'influence' ? ['pasteMode', 'keepSpeed'] : ['pasteMode'])}>
        {c.tab === 'curve' ? (
          <Field label="Curve values" stacked hint={cssCurve(c.curve)}>
            <div class="bz-fields">
              {(['x1', 'y1', 'x2', 'y2'] as const).map((k) => (
                <NumberField
                  key={k}
                  value={c.curve[k]}
                  onChange={(v) => set({ curve: { ...c.curve, [k]: v } })}
                  min={k[0] === 'x' ? 0 : -2}
                  max={k[0] === 'x' ? 1 : 3}
                  step={0.01}
                  precision={3}
                  label={k}
                  unit={k}
                />
              ))}
            </div>
          </Field>
        ) : null}
        {c.tab === 'influence' ? (
          <Toggle checked={c.keepSpeed} onChange={(v) => set({ keepSpeed: v })} label="Keep each key's speed" hint="Off: speed becomes 0, a classic ease that comes to rest. On: only the influence changes." />
        ) : null}
        <Field label="Paste as" hint="What Paste Ease writes. Curve adapts to each segment's distance and duration; the others paste raw values.">
          <Segmented
            label="Paste as"
            value={c.pasteMode}
            onChange={(v) => set({ pasteMode: v })}
            options={[
              { value: 'cubic', label: 'Curve' },
              { value: 'influence', label: 'Infl.', tip: 'Influence only' },
              { value: 'speed', label: 'Speed', tip: 'Speed only' },
              { value: 'both', label: 'Both', tip: 'Speed and influence' },
            ]}
          />
        </Field>
      </More>

      <More id="easing-library" label="Ease library">
        <EaseLibrary />
      </More>
    </Page>
  );
}

export function EasingHome() {
  return <EasingPage />;
}
export function EaseCurvePage() {
  return <EasingPage initial="curve" />;
}
export function EaseInfluencePage() {
  return <EasingPage initial="influence" />;
}
export function EaseSpeedPage() {
  return <EasingPage initial="speed" />;
}
export function EaseLibraryPage() {
  return (
    <Page title="Ease Library" icon="library">
      <ContextLine>
        Click a curve to apply it to the selected keyframes.
        <HelpTip text="Right-click one of your own curves to edit, rename or delete it." />
      </ContextLine>
      <EaseLibrary />
    </Page>
  );
}

/** Easing page values as text for tooltips (used by the tiles). */
export function describeEase(c: EasingConfig): string {
  if (c.tab === 'influence') return `influence ${fmt(c.influenceOut)}% / ${fmt(c.influenceIn)}%`;
  if (c.tab === 'speed') return `speed ${fmt(c.speedOut)} / ${fmt(c.speedIn)}`;
  return cssCurve(c.curve);
}
