import { useEffect, useRef, useState } from 'preact/hooks';
import type { PaletteSwatch } from '../../../shared/api/color.ts';
import { Page, Section, Field, Note, EmptyState, ContextLine, More } from '../../ui/Layout.tsx';
import { changedCount } from '../../state/feature-state.ts';
import { Toggle } from '../../ui/Toggle.tsx';
import { Button, IconButton } from '../../ui/Button.tsx';
import { Menu, type MenuItem } from '../../ui/Popover.tsx';
import { PresetBar } from '../../ui/PresetBar.tsx';
import { prompt } from '../../ui/Dialog.tsx';
import { context } from '../../state/context.ts';
import { COLOR_SETTINGS_DEFAULTS, colorSettings, onPaletteLoad, paletteState, paletteStore, preparePaletteSave, projectPalettes, sameSwatches } from './config.ts';
import {
  addSwatches, applySwatch, duplicatePalette, duplicateSwatch, exportAse, importAse, moveSwatch, nextColor, openProjectPalette, paletteFromSelection,
  pushToProject, refreshProjectPalettes, removeSwatch, runSelectLinked, scheduleSync, sortSwatches, updateSwatch, useProjectColors,
} from './actions.ts';
import { ColorEditor, PaletteStrip, SwatchGrid, TargetPicker } from './parts.tsx';

const PALETTE_MENU: MenuItem[] = [
  { id: 'add', label: 'Add a color', icon: 'plus' },
  { id: 'extract-add', label: 'Add colors from the selection', icon: 'extract' },
  { id: 'extract-new', label: 'New palette from the selection', icon: 'palette' },
  { id: 'sort-hue', label: 'Sort by hue', icon: 'sort', separatorBefore: true },
  { id: 'sort-light', label: 'Sort by lightness', icon: 'sort' },
  { id: 'duplicate', label: 'Duplicate as a new palette', icon: 'duplicate' },
  { id: 'select', label: 'Select layers using this palette', icon: 'select-same', separatorBefore: true },
  { id: 'import', label: 'Import swatches (.ase)…', icon: 'import', separatorBefore: true },
  { id: 'export', label: 'Export swatches (.ase)…', icon: 'export' },
];

export function PalettePage() {
  const w = paletteState.value;
  const s = colorSettings.value;
  const ctx = context.value;
  const [editing, setEditing] = useState<string | null>(null);
  const [swatchMenu, setSwatchMenu] = useState<{ swatch: PaletteSwatch; anchor: HTMLElement } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const moreBtn = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    refreshProjectPalettes();
  }, [ctx.name]);
  useEffect(() => {
    if (editing && !w.swatches.some((x) => x.id === editing)) setEditing(null);
  }, [w.swatches, editing]);

  const proj = projectPalettes.value.find((p) => p.id === w.id);
  const differs =
    !!proj &&
    w.swatches.some((sw) => {
      const q = proj.swatches.find((x) => x.id === sw.id);
      return !!q && q.color.toLowerCase() !== sw.color.toLowerCase();
    });
  const library = new Set(paletteStore.user.value.map((p) => p.data.paletteId));
  const others = projectPalettes.value.filter((p) => p.id !== w.id && !library.has(p.id));
  const current = editing ? w.swatches.find((x) => x.id === editing) : undefined;

  const add = () => {
    const [sw] = addSwatches([{ color: nextColor() }]);
    if (sw) {
      setEditing(sw.id);
      scheduleSync();
    }
  };

  const onPaletteMenu = (id: string) => {
    if (id === 'add') add();
    else if (id === 'extract-add') paletteFromSelection(true);
    else if (id === 'extract-new') paletteFromSelection(false);
    else if (id === 'sort-hue') sortSwatches('hue');
    else if (id === 'sort-light') sortSwatches('lightness');
    else if (id === 'duplicate') duplicatePalette();
    else if (id === 'select') runSelectLinked(null);
    else if (id === 'import') importAse();
    else if (id === 'export') exportAse();
  };

  const swatchItems = (sw: PaletteSwatch): MenuItem[] => {
    const i = w.swatches.findIndex((x) => x.id === sw.id);
    return [
      { id: 'edit', label: 'Edit color', icon: 'edit' },
      { id: 'rename', label: 'Rename…', icon: 'rename' },
      { id: 'duplicate', label: 'Duplicate', icon: 'duplicate' },
      { id: 'left', label: 'Move earlier', icon: 'arrow-up', disabled: i <= 0, separatorBefore: true },
      { id: 'right', label: 'Move later', icon: 'arrow-down', disabled: i >= w.swatches.length - 1 },
      { id: 'select', label: 'Select layers using it', icon: 'select-same', separatorBefore: true },
      { id: 'delete', label: 'Delete', icon: 'trash', danger: true, separatorBefore: true },
    ];
  };

  const onSwatchMenu = async (id: string) => {
    const sw = swatchMenu?.swatch;
    if (!sw) return;
    if (id === 'edit') setEditing(sw.id);
    else if (id === 'rename') {
      const name = await prompt({ title: 'Rename color', value: sw.name, confirmLabel: 'Rename' });
      if (name) updateSwatch(sw.id, { name: name.slice(0, 60) });
    } else if (id === 'duplicate') {
      const copy = duplicateSwatch(sw.id);
      if (copy) setEditing(copy.id);
    } else if (id === 'left') moveSwatch(sw.id, -1);
    else if (id === 'right') moveSwatch(sw.id, 1);
    else if (id === 'select') runSelectLinked(sw.id);
    else if (id === 'delete') removeSwatch(sw.id);
  };

  return (
    <Page
      title="Palette"
      icon="palette"
      actions={
        <span ref={moreBtn}>
          <IconButton icon="more" label="Palette actions" onClick={() => setMenuOpen(!menuOpen)} />
        </span>
      }
    >
      <PresetBar
        store={paletteStore}
        noun="palette"
        value={{ paletteId: w.id, swatches: w.swatches }}
        onLoad={(d) => {
          setEditing(null);
          onPaletteLoad(d);
        }}
        compare={sameSwatches}
        prepareSave={preparePaletteSave}
        preview={(d) => <PaletteStrip colors={d.swatches.map((x) => x.color)} />}
      />
      {proj ? <ContextLine>Live in this project: changing a swatch recolors everything linked to it.</ContextLine> : null}
      {w.swatches.length ? (
        <SwatchGrid
          swatches={w.swatches}
          editing={editing}
          onApply={(sw, m) => applySwatch(sw, m)}
          onEdit={(id) => setEditing(id === editing ? null : id)}
          onMenu={(sw, anchor) => setSwatchMenu({ swatch: sw, anchor })}
          onAdd={add}
        />
      ) : (
        <EmptyState icon="palette" title="No colors yet">
          Add a color, take the colors of selected layers, or build a palette on the Harmonies page.
          <span class="empty-actions">
            <Button small icon="plus" onClick={add}>
              Add a color
            </Button>
            <Button small icon="extract" onClick={() => paletteFromSelection(true)}>
              From selection
            </Button>
          </span>
        </EmptyState>
      )}
      {current ? (
        <Section title={current.name} aside={<IconButton icon="close" size="sm" label="Done editing" onClick={() => setEditing(null)} />}>
          <ColorEditor value={current.color} onChange={(color) => updateSwatch(current.id, { color })} />
        </Section>
      ) : null}
      {differs ? (
        <Note kind="warning">
          This project has other colors for this palette (someone changed them, or they came from an older version).
          <span class="note-actions">
            <Button small onClick={useProjectColors}>
              Use the project's
            </Button>
            <Button small onClick={pushToProject}>
              Use these
            </Button>
          </span>
        </Note>
      ) : null}
      <More id="color.palette" label="Applying" changed={changedCount(s, COLOR_SETTINGS_DEFAULTS, ['link', 'target'])}>
        <Toggle
          checked={s.link}
          onChange={(link) => (colorSettings.value = { ...s, link })}
          label="Link colors to the palette"
          hint="Linked colors change when you edit a swatch, and keep working on machines without Sahaj."
        />
        <Field label="Apply to" stacked>
          <TargetPicker />
        </Field>
      </More>
      {others.length ? (
        <Section title="In this project" collapsible defaultOpen={false} aside={<span class="muted">{others.length}</span>}>
          {others.map((p) => (
            <div key={p.id} class="project-palette">
              <span class="project-palette-name">{p.name}</span>
              <PaletteStrip colors={p.swatches.map((x) => x.color)} />
              <Button small onClick={() => openProjectPalette(p.id)}>
                Open
              </Button>
            </div>
          ))}
        </Section>
      ) : null}
      <Menu anchor={moreBtn.current} open={menuOpen} onClose={() => setMenuOpen(false)} items={PALETTE_MENU} onSelect={onPaletteMenu} label="Palette actions" />
      <Menu
        anchor={swatchMenu ? swatchMenu.anchor : null}
        open={!!swatchMenu}
        onClose={() => setSwatchMenu(null)}
        items={swatchMenu ? swatchItems(swatchMenu.swatch) : []}
        onSelect={onSwatchMenu}
        label="Color options"
      />
    </Page>
  );
}
