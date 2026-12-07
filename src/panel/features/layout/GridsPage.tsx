import { useEffect, useRef } from 'preact/hooks';
import { GRID_KINDS, gridInfo, gridPaths, svgPath, type GridKind, type GridSpec } from '../../../core/grids.ts';
import { Page, Section, Field, More } from '../../ui/Layout.tsx';
import { changedCount } from '../../state/feature-state.ts';
import { Slider } from '../../ui/Slider.tsx';
import { NumberField } from '../../ui/NumberField.tsx';
import { Toggle } from '../../ui/Toggle.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { Icon } from '../../ui/Icon.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { context } from '../../state/context.ts';
import { running } from '../../app/actions.ts';
import { inCep } from '../../host/cep.ts';
import { GRID_COLORS, GRID_LOOK_DEFAULTS, gridPresets, gridsConfig, normalizeGrids, spec, type GridsConfig } from './config.ts';
import { pickColor, removeGrids, showGrids, updateGrids } from './actions.ts';

/** Grid lines over a frame with the composition's shape. */
export function GridPreview({ grids, w, h, color, opacity, small }: { grids: GridSpec[]; w: number; h: number; color: string; opacity?: number; small?: boolean }) {
  const W = w > 0 ? w : 1920;
  const H = h > 0 ? h : 1080;
  const scale = (small ? 26 : 240) / Math.max(W, H);
  const vw = W * scale;
  const vh = H * scale;
  const paths: string[] = [];
  for (const g of grids) for (const p of gridPaths(g, vw, vh)) paths.push(svgPath(p));
  return (
    <svg class={'grid-preview' + (small ? ' is-small' : '')} viewBox={`0 0 ${vw} ${vh}`} aria-hidden="true">
      <rect class="grid-frame" x="0" y="0" width={vw} height={vh} />
      <g stroke={color} stroke-opacity={opacity === undefined ? 1 : Math.max(0.25, opacity / 100)}>
        {paths.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  );
}

export function GridsPage() {
  const full = gridsConfig.value;
  const { live, ...c } = full;
  const ctx = context.value;
  const set = (patch: Partial<GridsConfig & { live: boolean }>) => (gridsConfig.value = { ...full, ...patch });
  const busy = running.value === 'layout.grids';
  const colorInput = useRef<HTMLInputElement>(null);
  const active = (k: GridKind) => c.grids.find((g) => g.kind === k);
  const toggle = (k: GridKind, additive: boolean) => {
    const on = active(k);
    if (additive) set({ grids: on ? c.grids.filter((g) => g.kind !== k) : [...c.grids, spec(k)] });
    else set({ grids: on && c.grids.length === 1 ? [] : [on || spec(k)] });
  };
  const patchGrid = (k: GridKind, patch: Partial<GridSpec>) => set({ grids: c.grids.map((g) => (g.kind === k ? { ...g, ...patch } : g)) });

  // Live: redraw grids already in the comp shortly after each change.
  const first = useRef(true);
  const key = JSON.stringify(c);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!live || !ctx.hasComp) return;
    const t = setTimeout(() => updateGrids(), 300);
    return () => clearTimeout(t);
  }, [key]);

  const custom = async () => {
    if (inCep) {
      const picked = await pickColor(c.color);
      if (picked) set({ color: picked });
    } else colorInput.current?.click();
  };

  return (
    <Page
      title="Grids"
      icon="grids"
      footer={
        <>
          <Button icon="trash" onClick={() => removeGrids()} disabled={!ctx.hasComp} tip="Remove Sahaj grids from this composition">
            Remove
          </Button>
          <Button variant="primary" icon="grids" busy={busy} block onClick={() => showGrids()} disabled={!ctx.hasComp || !c.grids.length}>
            Show grids
          </Button>
        </>
      }
    >
      <PresetBar store={gridPresets} value={c} onLoad={(p) => set(normalizeGrids(p))} />
      <GridPreview grids={c.grids} w={ctx.width} h={ctx.height} color={c.color} opacity={c.opacity} />
      <Section title="Grids" help="Grids are a locked guide layer: they show in the viewer and never render." aside={<span class="muted">Ctrl-click to combine</span>}>
        <div class="grid-kinds" role="group" aria-label="Grids">
          {GRID_KINDS.map((k) => {
            const on = !!active(k.kind);
            return (
              <button
                key={k.kind}
                type="button"
                class={'grid-kind' + (on ? ' is-on' : '')}
                aria-pressed={on}
                data-tip={k.name}
                data-tip-keys="Click: only this grid · Ctrl/Cmd-click: add or remove it"
                onClick={(e) => toggle(k.kind, e.ctrlKey || e.metaKey || e.shiftKey)}
              >
                <GridPreview grids={[spec(k.kind)]} w={16} h={9} color="currentColor" small />
                <span>{k.name}</span>
              </button>
            );
          })}
        </div>
        {c.grids
          .filter((g) => gridInfo(g.kind).flips || gridInfo(g.kind).counted)
          .map((g) => {
            const info = gridInfo(g.kind);
            return (
              <Field key={g.kind} label={info.name}>
                {info.counted ? (
                  <NumberField label={info.name + ' count'} value={g.count} onChange={(v) => patchGrid(g.kind, { count: v })} min={2} max={48} step={1} precision={0} />
                ) : null}
                {info.flips ? (
                  <div class="icon-row">
                    <IconButton icon="flip-h" size="sm" label="Flip horizontally" active={g.flipH} onClick={() => patchGrid(g.kind, { flipH: !g.flipH })} />
                    <IconButton icon="flip-v" size="sm" label="Flip vertically" active={g.flipV} onClick={() => patchGrid(g.kind, { flipV: !g.flipV })} />
                  </div>
                ) : null}
              </Field>
            );
          })}
      </Section>
      <More id="layout.grids" label="Look" changed={changedCount(c, GRID_LOOK_DEFAULTS as GridsConfig, ['color', 'opacity', 'width']) + (live ? 0 : 1)}>
        <Field label="Color">
          <div class="swatch-row" role="group" aria-label="Grid color">
            {GRID_COLORS.map((col) => (
              <button
                key={col}
                type="button"
                class={'color-chip' + (c.color === col ? ' is-on' : '')}
                style={{ background: col }}
                aria-label={col}
                aria-pressed={c.color === col}
                onClick={() => set({ color: col })}
              />
            ))}
            <button
              type="button"
              class={'color-chip is-custom' + (GRID_COLORS.indexOf(c.color) < 0 ? ' is-on' : '')}
              style={GRID_COLORS.indexOf(c.color) < 0 ? { background: c.color } : undefined}
              aria-label="Choose a color"
              data-tip="Choose a color"
              onClick={custom}
            >
              {GRID_COLORS.indexOf(c.color) < 0 ? null : <Icon name="eyedropper" size={12} />}
            </button>
            <input ref={colorInput} type="color" class="visually-hidden" tabIndex={-1} value={c.color} onInput={(e) => set({ color: (e.currentTarget as HTMLInputElement).value })} />
          </div>
        </Field>
        <Field label="Opacity">
          <Slider label="Opacity" value={c.opacity} min={0} max={100} step={1} precision={0} unit="%" onChange={(v) => set({ opacity: v })} />
        </Field>
        <Field label="Line width">
          <Slider label="Line width" value={c.width} min={0.5} max={10} step={0.5} precision={1} unit="px" onChange={(v) => set({ width: v })} />
        </Field>
        <Toggle checked={live} onChange={(v) => set({ live: v })} label="Update as you edit" hint="Changes redraw the grids already in the composition (each redraw is one undo step)." />
      </More>
    </Page>
  );
}
