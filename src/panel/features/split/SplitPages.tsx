import type { ExplodeArgs, SplitAnchor, SplitOriginal, SplitTextArgs } from '../../../shared/api/split.ts';
import { Page, Section, Field, ContextLine, HelpTip, More } from '../../ui/Layout.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Button } from '../../ui/Button.tsx';
import { context } from '../../state/context.ts';
import { changedCount } from '../../state/feature-state.ts';
import { run, running } from '../../app/actions.ts';
import { SPLIT_DEFAULTS, explodeConfig, splitConfig } from './config.ts';

export function splitText(c: SplitTextArgs) {
  return run('split.text', c, { label: 'splitText' });
}

export function explodeShapes(c: ExplodeArgs) {
  return run('split.shapes', c, { label: 'explode' });
}

function selected(none: string): string {
  const ctx = context.value;
  if (!ctx.hasComp) return 'Open a composition.';
  if (ctx.selectedLayers === 0) return none;
  return `${ctx.selectedLayers} ${ctx.selectedLayers === 1 ? 'layer' : 'layers'} selected`;
}

/** Anchor and original: the settings both tools share, folded away. */
function Finish({ anchor, original, onChange, piece }: { anchor: SplitAnchor; original: SplitOriginal; onChange: (p: { anchor?: SplitAnchor; original?: SplitOriginal }) => void; piece: string }) {
  return (
    <>
      <Field label="Anchor point" hint={`In the middle of each ${piece}, so it scales and turns about itself; or where the original layer had it.`}>
        <Segmented
          label="Anchor point"
          value={anchor}
          onChange={(v) => onChange({ anchor: v })}
          options={[
            { value: 'center', label: 'Middle', icon: 'anchor-center', tip: `The middle of each ${piece}` },
            { value: 'keep', label: 'Original', icon: 'anchor', tip: "Where the original layer's anchor point is" },
          ]}
        />
      </Field>
      <Field label="Original layer" hint="Hidden keeps it (turned off) so you can go back to it.">
        <Segmented
          label="Original layer"
          value={original}
          onChange={(v) => onChange({ original: v })}
          options={[
            { value: 'hide', label: 'Hide', icon: 'eye-off' },
            { value: 'delete', label: 'Delete', icon: 'trash' },
          ]}
        />
      </Field>
    </>
  );
}

export function SplitTextPage() {
  const c = splitConfig.value;
  const set = (patch: Partial<SplitTextArgs>) => (splitConfig.value = { ...c, ...patch });
  const ctx = context.value;
  const piece = c.by === 'letters' ? 'letter' : c.by === 'words' ? 'word' : 'line';
  return (
    <Page
      title="Split Text"
      icon="split-text"
      footer={
        <Button variant="primary" icon="split-text" busy={running.value === 'splitText'} block onClick={() => splitText(c)}>
          Split into {c.by}
        </Button>
      }
    >
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers > 0}>
        {selected('Select the text layers to split.')}
        <HelpTip text="Each letter, word or line becomes its own text layer, exactly where it was: a copy of the layer, with the same font, style, effects and keyframes, showing only its piece. Spaces are left out." />
      </ContextLine>
      <Section>
        <Field label="Split into">
          <Segmented
            label="Split into"
            value={c.by}
            onChange={(by) => set({ by })}
            options={[
              { value: 'letters', label: 'Letters' },
              { value: 'words', label: 'Words' },
              { value: 'lines', label: 'Lines' },
            ]}
          />
        </Field>
      </Section>
      <More id="splitText" changed={changedCount(c, SPLIT_DEFAULTS, ['anchor', 'original'])}>
        <Finish anchor={c.anchor} original={c.original} onChange={set} piece={piece} />
      </More>
    </Page>
  );
}

export function ExplodePage() {
  const c = explodeConfig.value;
  const set = (patch: Partial<ExplodeArgs>) => (explodeConfig.value = { ...c, ...patch });
  const ctx = context.value;
  return (
    <Page
      title="Split Shapes"
      icon="explode"
      footer={
        <Button variant="primary" icon="explode" busy={running.value === 'explode'} block onClick={() => explodeShapes(c)}>
          Split
        </Button>
      }
    >
      <ContextLine ok={ctx.hasComp && ctx.selectedLayers > 0}>
        {selected('Select shape layers with two or more groups.')}
        <HelpTip text="Each top-level group of a shape layer becomes its own shape layer, named after the group and exactly where it was, with the layer's effects and keyframes. Paths outside any group stay on every new layer." />
      </ContextLine>
      <Section>
        <Finish anchor={c.anchor} original={c.original} onChange={set} piece="shape" />
      </Section>
    </Page>
  );
}
