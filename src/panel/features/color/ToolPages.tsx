/** Color tool pages: harmonies, extract, replace, adjust and switch palette. */
import { useState } from 'preact/hooks';
import { adjustHsb, harmony, HARMONIES, hexToRgb, rgbToHex } from '../../../core/color.ts';
import { Page, Section, Field, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { changedCount } from '../../state/feature-state.ts';
import { Slider } from '../../ui/Slider.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { running } from '../../app/actions.ts';
import { modsFrom } from '../../app/tools.ts';
import { context } from '../../state/context.ts';
import { notify } from '../../state/toasts.ts';
import {
  adjustConfig, COLOR_SETTINGS_DEFAULTS, colorSettings, COUNTED_HARMONIES, extractConfig, REPLACE_DEFAULTS, harmonyConfig, hostPalette, paletteState, replaceConfig, startPalette, switchConfig,
} from './config.ts';
import { addSwatches, adjustPalette, applyColor, extractColors, runAdjust, runReplace, runSwitch, scheduleSync } from './actions.ts';
import { ColorWell, PaletteStrip, ScopePicker, SwatchPicker, TargetPicker } from './parts.tsx';

const rgb = (hex: string) => hexToRgb(hex) || [1, 1, 1];

/** A row of large color cells; clicking one colors the selection with it (plain value). */
function ColorRow({ colors }: { colors: string[] }) {
  return (
    <div class="color-row" role="list" aria-label="Colors">
      {colors.map((c, i) => (
        <button
          key={i}
          type="button"
          role="listitem"
          class="color-cell"
          style={{ background: c }}
          aria-label={c}
          data-tip={c.toUpperCase()}
          data-tip-keys="Click: color the selection · Alt: strokes"
          onClick={(e) => applyColor(c, modsFrom(e))}
        />
      ))}
    </div>
  );
}

export function HarmonyPage() {
  const c = harmonyConfig.value;
  const set = (patch: Partial<typeof c>) => (harmonyConfig.value = { ...c, ...patch });
  const colors = harmony(rgb(c.base), c.kind, c.count).map((x) => rgbToHex(x));
  const counted = COUNTED_HARMONIES.indexOf(c.kind) >= 0;
  const name = (HARMONIES.find((h) => h.id === c.kind) || HARMONIES[0]).name;
  return (
    <Page
      title="Harmonies"
      icon="harmony"
      footer={
        <>
          <Button
            icon="plus"
            onClick={() => {
              const added = addSwatches(colors.map((color) => ({ color })));
              if (added.length) {
                scheduleSync();
                notify('success', `Added ${added.length} colors to “${hostPalette().name}”.`);
              }
            }}
          >
            Add to palette
          </Button>
          <Button
            variant="primary"
            icon="palette"
            block
            onClick={() => {
              startPalette(name, colors.map((color) => ({ color })));
              notify('success', `New ${name.toLowerCase()} palette. Save it from the Palette page to keep it.`);
            }}
          >
            New palette
          </Button>
        </>
      }
    >
      <ColorRow colors={colors} />
      <Section title="Base color">
        <ColorWell value={c.base} onChange={(base) => set({ base })} label="Base color" />
        <SwatchPicker swatches={paletteState.value.swatches} value={c.base} onPick={(base) => set({ base })} label="Start from a palette color" />
      </Section>
      <Section title="Rule" help="Hues turn in OKLCH, so the colors keep an even lightness instead of jumping like a plain color wheel.">
        <div class="chip-row" role="group" aria-label="Harmony rule">
          {HARMONIES.map((h) => (
            <button key={h.id} type="button" class={'chip' + (c.kind === h.id ? ' is-on' : '')} aria-pressed={c.kind === h.id} onClick={() => set({ kind: h.id })}>
              {h.name}
            </button>
          ))}
        </div>
        {counted ? (
          <Field label="Colors">
            <Slider label="Number of colors" value={c.count} min={c.kind === 'complementary' ? 2 : 3} max={c.kind === 'complementary' ? 5 : 9} onChange={(count) => set({ count })} />
          </Field>
        ) : null}
      </Section>
    </Page>
  );
}

export function ExtractPage() {
  const c = extractConfig.value;
  const ctx = context.value;
  const [found, setFound] = useState<string[] | null>(null);
  const busy = running.value === 'color.extract';
  const scope = ctx.selectedLayers ? `the ${ctx.selectedLayers} selected layer${ctx.selectedLayers === 1 ? '' : 's'}` : 'every layer in the composition';
  return (
    <Page
      title="Extract"
      icon="extract"
      footer={
        <Button variant="primary" icon="extract" block busy={busy} disabled={!ctx.hasComp} onClick={async () => setFound(await extractColors())}>
          Find colors
        </Button>
      }
    >
      <ContextLine ok={ctx.hasComp}>
        {ctx.hasComp ? 'Reads ' + scope + '.' : 'Open a composition.'}
        <HelpTip text="Fills, strokes, text, solids and color effects are read where the playhead is. Hidden fills and switched-off effects are skipped." />
      </ContextLine>
      <Field label="Merge alike" hint="Colors closer than this count as one. 0 keeps every distinct value.">
        <Slider label="Merge alike" value={c.tolerance} min={0} max={30} step={1} unit="%" onChange={(tolerance) => (extractConfig.value = { tolerance })} />
      </Field>
      {found ? (
        <Section title={`${found.length} color${found.length === 1 ? '' : 's'}`}>
          <ColorRow colors={found} />
          <div class="button-pair">
            <Button
              icon="plus"
              onClick={() => {
                const added = addSwatches(found.map((color) => ({ color })));
                if (added.length) {
                  scheduleSync();
                  notify('success', `Added ${added.length} colors to “${hostPalette().name}”.`);
                }
              }}
            >
              Add to palette
            </Button>
            <Button
              icon="palette"
              onClick={() => {
                startPalette('Extracted colors', found.map((color) => ({ color })));
                notify('success', 'New palette from these colors. Save it from the Palette page to keep it.');
              }}
            >
              New palette
            </Button>
          </div>
        </Section>
      ) : null}
    </Page>
  );
}

export function ReplacePage() {
  const c = replaceConfig.value;
  const set = (patch: Partial<typeof c>) => (replaceConfig.value = { ...c, ...patch });
  const busy = running.value === 'color.replace';
  const swatches = paletteState.value.swatches;
  const pickFromSelection = async () => {
    const colors = await extractColors();
    if (colors && colors.length) set({ from: colors[0] });
  };
  return (
    <Page
      title="Replace"
      icon="replace"
      footer={
        <Button variant="primary" icon="replace" block busy={busy} disabled={c.scope !== 'project' && !context.value.hasComp} onClick={() => runReplace()}>
          Replace
        </Button>
      }
    >
      <Section title="Find" help="Changes fills, strokes, text, solids, color effects and every keyframe that matches. Linked colors follow their palette and are left alone.">
        <ColorWell value={c.from} onChange={(from) => set({ from })} label="Color to find" />
        <Button small icon="extract" onClick={pickFromSelection} tip="Use the first color of the selected layer or property">
          From the selection
        </Button>
      </Section>
      <div class="swap-row">
        <IconButton icon="swap" size="sm" label="Swap find and replace" onClick={() => set({ from: c.to, to: c.from })} />
      </div>
      <Section title="Replace with">
        <ColorWell value={c.to} onChange={(to) => set({ to })} label="Replacement color" />
        <SwatchPicker swatches={swatches} value={c.to} onPick={(to) => set({ to })} label="Palette colors" />
      </Section>
      <Section>
        <Field label="Where" stacked>
          <ScopePicker value={c.scope} onChange={(scope) => set({ scope })} />
        </Field>
      </Section>
      <More id="color.replace" changed={changedCount(c, REPLACE_DEFAULTS, ['tolerance'])}>
        <Field label="Tolerance" hint="0 = the exact color. About 2% is a just-visible difference.">
          <Slider label="Tolerance" value={c.tolerance} min={0} max={30} step={0.5} precision={1} unit="%" onChange={(tolerance) => set({ tolerance })} />
        </Field>
      </More>
    </Page>
  );
}

export function AdjustPage() {
  const c = adjustConfig.value;
  const set = (patch: Partial<typeof c>) => (adjustConfig.value = { ...c, ...patch });
  const busy = running.value === 'color.adjust';
  const before = paletteState.value.swatches.map((s) => s.color);
  const after = before.map((h) => rgbToHex(adjustHsb(rgb(h), c.hue, c.saturation, c.brightness)));
  const none = !c.hue && !c.saturation && !c.brightness;
  return (
    <Page
      title="Adjust"
      icon="adjust"
      actions={<IconButton icon="refresh" label="Reset" disabled={none} onClick={() => set({ hue: 0, saturation: 0, brightness: 0 })} />}
      footer={
        <>
          <Button icon="palette" disabled={none || !before.length} onClick={adjustPalette} tip="Shift every swatch; linked colors in the project follow">
            Palette
          </Button>
          <Button variant="primary" icon="adjust" block busy={busy} disabled={none || !context.value.hasComp} onClick={() => runAdjust()}>
            Adjust selection
          </Button>
        </>
      }
    >
      <Section title="Shift" help="Every keyframe is adjusted. Positive saturation and brightness move toward full; negative values scale down.">
        <Field label="Hue">
          <Slider label="Hue shift" value={c.hue} min={-180} max={180} unit="°" onChange={(hue) => set({ hue })} />
        </Field>
        <Field label="Saturation">
          <Slider label="Saturation" value={c.saturation} min={-100} max={100} unit="%" onChange={(saturation) => set({ saturation })} />
        </Field>
        <Field label="Brightness">
          <Slider label="Brightness" value={c.brightness} min={-100} max={100} unit="%" onChange={(brightness) => set({ brightness })} />
        </Field>
      </Section>
      {before.length ? (
        <Section title="Palette preview">
          <div class="before-after">
            <PaletteStrip colors={before} large />
            <PaletteStrip colors={after} large />
          </div>
        </Section>
      ) : null}
      <More id="color.adjust" changed={changedCount(colorSettings.value, COLOR_SETTINGS_DEFAULTS, ['target'])}>
        <Field label="Apply to" stacked>
          <TargetPicker />
        </Field>
      </More>
    </Page>
  );
}

export function SwitchPage() {
  const c = switchConfig.value;
  const set = (patch: Partial<typeof c>) => (switchConfig.value = { ...c, ...patch });
  const busy = running.value === 'color.retarget';
  const p = paletteState.value;
  return (
    <Page
      title="Switch Palette"
      icon="palette-switch"
      footer={
        <Button variant="primary" icon="palette-switch" block busy={busy} disabled={!p.swatches.length} onClick={() => runSwitch()}>
          Switch to “{hostPalette().name}”
        </Button>
      }
    >
      <ContextLine>
        Colors linked to other palettes move to this one:
        <HelpTip text="Try a scene in another palette in one click; Undo switches back." />
      </ContextLine>
      <PaletteStrip colors={p.swatches.map((s) => s.color)} large />
      <Field label="Match by" stacked>
        <Segmented
          label="Match by"
          value={c.match}
          options={[
            { value: 'order', label: 'Position', tip: 'First swatch to first swatch, second to second…' },
            { value: 'nearest', label: 'Nearest color', tip: 'Each color to the closest swatch of this palette' },
          ]}
          onChange={(match) => set({ match })}
        />
      </Field>
      <Field label="Where" stacked>
        <Segmented
          label="Where"
          value={c.scope}
          options={[
            { value: 'selection', label: 'Selection' },
            { value: 'comp', label: 'Comp' },
            { value: 'project', label: 'Project' },
          ]}
          onChange={(scope) => set({ scope })}
        />
      </Field>
    </Page>
  );
}
