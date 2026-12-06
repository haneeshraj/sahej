/** Color building blocks: swatches, a color editor, hex fields and palette strips. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PaletteSwatch } from '../../../shared/api/color.ts';
import { contrastText, hexToRgb, hsbToRgb, rgbToHex, rgbToHsb } from '../../../core/color.ts';
import { Slider } from '../../ui/Slider.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { IconButton } from '../../ui/Button.tsx';
import { Icon } from '../../ui/Icon.tsx';
import { modsFrom, type Modifiers } from '../../app/tools.ts';
import { colorSettings, SCOPES, TARGETS, type Scope } from './config.ts';
import { pickColor } from './actions.ts';

const rgb = (hex: string) => hexToRgb(hex) || [1, 1, 1];

/** A palette's colors as a thin strip (lists, previews). */
export function PaletteStrip({ colors, large }: { colors: string[]; large?: boolean }) {
  return (
    <span class={'palette-strip' + (large ? ' is-large' : '')} aria-hidden="true">
      {colors.slice(0, 24).map((c, i) => (
        <span key={i} style={{ background: c }} />
      ))}
    </span>
  );
}

interface GridProps {
  swatches: PaletteSwatch[];
  editing: string | null;
  onApply: (s: PaletteSwatch, mods: Modifiers) => void;
  onEdit: (id: string) => void;
  onMenu: (s: PaletteSwatch, anchor: HTMLElement) => void;
  onAdd: () => void;
}

/** Click a swatch to color the selection; double-click (or its menu) to edit it. */
export function SwatchGrid({ swatches, editing, onApply, onEdit, onMenu, onAdd }: GridProps) {
  const link = colorSettings.value.link;
  return (
    <div class="swatch-grid" role="list" aria-label="Swatches">
      {swatches.map((s) => (
        <div key={s.id} role="listitem" class={'swatch' + (editing === s.id ? ' is-editing' : '')}>
          <button
            type="button"
            class="swatch-face"
            style={{ background: s.color, color: contrastText(rgb(s.color)) }}
            aria-label={`${s.name}, ${s.color}`}
            data-tip={`${s.name} · ${s.color.toUpperCase()}`}
            data-tip-keys={(link ? 'Click: link the selection to this color' : 'Click: color the selection') + ' · Alt: strokes · Shift: ' + (link ? 'plain color' : 'linked') + ' · Double-click: edit'}
            onClick={(e) => onApply(s, modsFrom(e))}
            onDblClick={() => onEdit(s.id)}
            onContextMenu={(e) => {
              e.preventDefault();
              onMenu(s, e.currentTarget as HTMLElement);
            }}
          />
          <button type="button" class="swatch-more" aria-label={`${s.name} options`} data-tip="Edit, duplicate, delete…" onClick={(e) => onMenu(s, e.currentTarget as HTMLElement)}>
            <Icon name="more" size={12} />
          </button>
          <span class="swatch-name">{s.name}</span>
        </div>
      ))}
      <div class="swatch" role="listitem">
        <button type="button" class="swatch-face swatch-add" aria-label="Add a color" data-tip="Add a color" onClick={onAdd}>
          <Icon name="plus" size={14} />
        </button>
        <span class="swatch-name">&nbsp;</span>
      </div>
    </div>
  );
}

/** A hex text field that accepts #rgb / #rrggbb with or without the #. */
export function HexField({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label: string }) {
  const [text, setText] = useState(value.toUpperCase());
  useEffect(() => setText(value.toUpperCase()), [value]);
  const commit = () => {
    const c = hexToRgb(text);
    if (c) onChange(rgbToHex(c));
    else setText(value.toUpperCase());
  };
  return (
    <input
      class="text-input hex-input"
      value={text}
      aria-label={label}
      spellcheck={false}
      maxLength={7}
      onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setText(value.toUpperCase());
      }}
    />
  );
}

/** A color well with its hex code and a picker. */
export function ColorWell({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div class="color-well">
      <button type="button" class="color-well-chip" style={{ background: value }} aria-label={label + ': choose'} data-tip="Choose a color" onClick={() => input.current?.click()} />
      <input ref={input} type="color" class="visually-hidden" tabIndex={-1} value={value} onInput={(e) => onChange((e.currentTarget as HTMLInputElement).value)} />
      <HexField value={value} onChange={onChange} label={label} />
      <IconButton
        icon="eyedropper"
        size="sm"
        label="Pick from the screen"
        onClick={async () => {
          const c = await pickColor(value);
          if (c) onChange(c);
        }}
      />
    </div>
  );
}

/** Hue, saturation and brightness sliders over colored tracks, with the hex code and a picker. */
export function ColorEditor({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const hsb = rgbToHsb(rgb(value));
  // Keep the hue while saturation or brightness is 0 (gray has no hue of its own).
  const [hue, setHue] = useState(hsb[0]);
  useEffect(() => {
    if (hsb[1] > 0.001 && hsb[2] > 0.001) setHue(hsb[0]);
  }, [value]);
  const s = hsb[1] * 100;
  const b = hsb[2] * 100;
  const set = (h: number, sat: number, bri: number) => onChange(rgbToHex(hsbToRgb([h, sat / 100, bri / 100])));
  const at = (h: number, sat: number, bri: number) => rgbToHex(hsbToRgb([h, sat / 100, bri / 100]));
  const hueTrack = `linear-gradient(to right, ${[0, 60, 120, 180, 240, 300, 360].map((h) => at(h, Math.max(s, 60), Math.max(b, 70))).join(', ')})`;
  const satTrack = `linear-gradient(to right, ${at(hue, 0, b)}, ${at(hue, 100, b)})`;
  const briTrack = `linear-gradient(to right, #000000, ${at(hue, s, 100)})`;
  return (
    <div class="color-editor">
      <ColorWell value={value} onChange={onChange} label="Hex color" />
      <div class="color-sliders">
        <label class="color-slider-label">H</label>
        <Slider label="Hue" value={Math.round(hue)} min={0} max={360} unit="°" track={hueTrack} onChange={(h) => {
          setHue(h);
          set(h, s, b);
        }} />
        <label class="color-slider-label">S</label>
        <Slider label="Saturation" value={Math.round(s)} min={0} max={100} unit="%" track={satTrack} onChange={(v) => set(hue, v, b)} />
        <label class="color-slider-label">B</label>
        <Slider label="Brightness" value={Math.round(b)} min={0} max={100} unit="%" track={briTrack} onChange={(v) => set(hue, s, v)} />
      </div>
    </div>
  );
}

/** Where colors go on selected layers (selected color properties are always used as they are). */
export function TargetPicker() {
  const s = colorSettings.value;
  return <Segmented label="Apply to" value={s.target} options={TARGETS} onChange={(target) => (colorSettings.value = { ...s, target })} />;
}

export function ScopePicker({ value, onChange }: { value: Scope; onChange: (s: Scope) => void }) {
  return <Segmented label="Where" value={value} options={SCOPES} onChange={onChange} />;
}

/** The working palette's colors as small chips to pick from. */
export function SwatchPicker({ swatches, value, onPick, label }: { swatches: PaletteSwatch[]; value?: string; onPick: (hex: string) => void; label: string }) {
  if (!swatches.length) return null;
  return (
    <div class="swatch-row" role="group" aria-label={label}>
      {swatches.slice(0, 32).map((s) => (
        <button
          key={s.id}
          type="button"
          class={'color-chip' + (value && value.toLowerCase() === s.color.toLowerCase() ? ' is-on' : '')}
          style={{ background: s.color }}
          aria-label={s.name}
          data-tip={`${s.name} · ${s.color.toUpperCase()}`}
          onClick={() => onPick(s.color)}
        />
      ))}
    </div>
  );
}
