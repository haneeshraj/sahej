import type { CounterArgs } from '../../../shared/api/counter.ts';
import { formatNumber, markFor } from '../../../core/counter.ts';
import { Page, Section, Field, ContextLine, HelpTip } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Select } from '../../ui/Select.tsx';
import { NumberField, TimeField } from '../../ui/NumberField.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Button } from '../../ui/Button.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { context } from '../../state/context.ts';
import { run, running } from '../../app/actions.ts';
import { counterConfig, counterFormat, counterPresets } from './config.ts';

export function applyCounter(c: CounterArgs) {
  return run('counter.apply', c, { label: 'counter' });
}

const LIMIT = 1000000;

export function CounterPage() {
  const c = counterConfig.value;
  const set = (patch: Partial<CounterArgs>) => (counterConfig.value = { ...c, ...patch });
  const ctx = context.value;
  // The host settles a clash the same way: a dot separator takes a comma mark and the reverse.
  const mark = c.decimalMark === c.thousands ? markFor(c.thousands) : c.decimalMark;
  const format = { decimals: c.decimals, thousands: c.thousands, decimalMark: mark, prefix: c.prefix, suffix: c.suffix };
  const contextText = !ctx.hasComp
    ? 'Open a composition.'
    : ctx.selectedLayers === 0
      ? 'Nothing selected: a new text layer will count.'
      : `${ctx.selectedLayers} ${ctx.selectedLayers === 1 ? 'layer' : 'layers'} selected`;
  return (
    <Page
      title="Counter"
      icon="counter"
      actions={<PresetBar store={counterPresets} value={counterFormat(c)} onLoad={(r) => set(r)} />}
      footer={
        <Button variant="primary" icon="counter" busy={running.value === 'counter'} block onClick={() => applyCounter(c)}>
          {ctx.selectedLayers > 0 ? 'Count' : 'Add counter'}
        </Button>
      }
    >
      <ContextLine ok={ctx.hasComp}>
        {contextText}
        <HelpTip text="The selected text layers count from the current time, or a new one does. A Counter slider on the layer holds the number, keyed from the first number to the last, so you can retime or ease the count there. A Source Text expression shows it with this format. Run it again on a counting layer to change it." />
      </ContextLine>
      <div class="ct-sample" aria-label="How the count looks">
        <span>{formatNumber(c.start, format)}</span>
        <span class="ct-arrow">→</span>
        <span>{formatNumber(c.end, format)}</span>
      </div>
      <Section>
        <Field label="From">
          <NumberField label="First number" value={c.start} min={-LIMIT} max={LIMIT} precision={c.decimals} step={1} wide onChange={(start) => set({ start })} />
        </Field>
        <Field label="To">
          <NumberField label="Last number" value={c.end} min={-LIMIT} max={LIMIT} precision={c.decimals} step={1} wide onChange={(end) => set({ end })} />
        </Field>
        <Field label="Duration" hint="How long the count takes, from the current time.">
          <TimeField frames={c.frames} onChange={(frames) => set({ frames })} min={0} max={36000} label="Duration" />
        </Field>
        <Toggle checked={c.easeOut} onChange={(easeOut) => set({ easeOut })} label="Slow down at the end" hint="The count eases into the last number instead of stopping dead." />
      </Section>
      <Section title="Format">
        <Field label="Decimals">
          <NumberField label="Decimals" value={c.decimals} min={0} max={6} onChange={(decimals) => set({ decimals })} />
        </Field>
        <Field label="Thousands">
          <Select
            label="Thousands separator"
            value={c.thousands}
            onChange={(thousands) => set({ thousands, decimalMark: c.decimalMark === thousands ? markFor(thousands) : c.decimalMark })}
            options={[
              { value: '', label: 'None (1234)' },
              { value: ',', label: 'Comma (1,234)' },
              { value: '.', label: 'Dot (1.234)' },
              { value: ' ', label: 'Space (1 234)' },
              { value: "'", label: "Apostrophe (1'234)" },
            ]}
          />
        </Field>
        <Field label="Decimal mark">
          <Segmented
            label="Decimal mark"
            value={mark}
            onChange={(decimalMark) => set({ decimalMark })}
            options={[
              { value: '.', label: 'Dot', disabled: c.thousands === '.', tip: c.thousands === '.' ? 'The thousands separator is a dot' : '0.5' },
              { value: ',', label: 'Comma', disabled: c.thousands === ',', tip: c.thousands === ',' ? 'The thousands separator is a comma' : '0,5' },
            ]}
          />
        </Field>
        <Field label="Before / after" stacked>
          <div class="affix-row">
            <input class="text-input" value={c.prefix} aria-label="Before the number" placeholder="$" onInput={(e) => set({ prefix: (e.target as HTMLInputElement).value })} />
            <span class="affix-name">123</span>
            <input class="text-input" value={c.suffix} aria-label="After the number" placeholder="%" onInput={(e) => set({ suffix: (e.target as HTMLInputElement).value })} />
          </div>
        </Field>
      </Section>
    </Page>
  );
}
