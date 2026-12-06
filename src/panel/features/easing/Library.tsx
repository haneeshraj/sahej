/**
 * The easing library: swatches of built-in and saved curves. Click applies a curve to the
 * selected keyframes; right-click for more (load into the editor, rename, delete).
 */
import { useRef, useState } from 'preact/hooks';
import type { Bezier } from '../../../core/stagger.ts';
import type { Preset } from '../../state/presets.ts';
import { Menu, type MenuItem } from '../../ui/Popover.tsx';
import { IconButton } from '../../ui/Button.tsx';
import { Icon } from '../../ui/Icon.tsx';
import { confirm, prompt } from '../../ui/Dialog.tsx';
import { notify } from '../../state/toasts.ts';
import { easeLibrary, easingConfig } from './config.ts';
import { applyEase, argsFor } from './actions.ts';

export function CurveGlyph({ c, size = 28 }: { c: Bezier; size?: number }) {
  const lo = Math.min(0, c.y1, c.y2);
  const hi = Math.max(1, c.y1, c.y2);
  const pad = 3;
  const s = size - pad * 2;
  const X = (x: number) => pad + x * s;
  const Y = (y: number) => pad + (1 - (y - lo) / (hi - lo)) * s;
  return (
    <svg class="curve-glyph" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <path d={`M${X(0)} ${Y(0)} C${X(c.x1)} ${Y(c.y1)} ${X(c.x2)} ${Y(c.y2)} ${X(1)} ${Y(1)}`} />
    </svg>
  );
}

function Swatch({ p, onPick }: { p: Preset<Bezier>; onPick: (p: Preset<Bezier>) => void }) {
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const items: MenuItem[] = [
    { id: 'apply', label: 'Apply to selected keyframes', icon: 'ease' },
    { id: 'load', label: 'Edit in the curve editor', icon: 'edit' },
    { id: 'rename', label: 'Rename…', icon: 'edit', disabled: p.builtIn, separatorBefore: true },
    { id: 'delete', label: 'Delete', icon: 'trash', danger: true, disabled: p.builtIn },
  ];
  const onSelect = async (id: string) => {
    if (id === 'apply') onPick(p);
    else if (id === 'load') easingConfig.value = { ...easingConfig.value, tab: 'curve', curve: { ...p.data } };
    else if (id === 'rename') {
      const name = await prompt({ title: 'Rename curve', value: p.name, confirmLabel: 'Rename' });
      if (name) easeLibrary.rename(p.id, name);
    } else if (id === 'delete') {
      if (await confirm({ title: `Delete “${p.name}”?`, confirmLabel: 'Delete', danger: true })) easeLibrary.remove(p.id);
    }
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        class={'curve-swatch' + (p.builtIn ? '' : ' is-user')}
        data-tip={p.name}
        data-tip-keys="Click: apply · Right-click: more"
        aria-label={p.name}
        onClick={() => onPick(p)}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu(true);
        }}
      >
        <CurveGlyph c={p.data} />
      </button>
      <Menu anchor={ref.current} open={menu} onClose={() => setMenu(false)} items={items} onSelect={onSelect} align="start" label={p.name} />
    </>
  );
}

export function EaseLibrary({ compact }: { compact?: boolean }) {
  const all = easeLibrary.all.value;
  const groups: { name: string; items: Preset<Bezier>[] }[] = [];
  const mine = all.filter((p) => !p.builtIn);
  for (const p of all) {
    if (!p.builtIn) continue;
    const g = p.group || 'Built-in';
    let grp = groups.find((x) => x.name === g);
    if (!grp) groups.push((grp = { name: g, items: [] }));
    grp.items.push(p);
  }
  const pick = (p: Preset<Bezier>) => {
    const c = easingConfig.value;
    applyEase({ ...argsFor({ ...c, tab: 'curve', curve: p.data }), write: 'cubic' });
  };
  const save = async () => {
    const c = easingConfig.value;
    const name = await prompt({ title: 'Save curve to library', value: easeLibrary.uniqueName('My curve'), confirmLabel: 'Save' });
    if (name) {
      easeLibrary.save(name, c.tab === 'curve' ? { ...c.curve } : { x1: c.influenceOut / 100, y1: 0, x2: 1 - c.influenceIn / 100, y2: 1 });
      notify('success', `Saved “${name}” to the library.`);
    }
  };
  return (
    <div class={'library' + (compact ? ' is-compact' : '')}>
      <div class="library-group">
        <div class="library-head">
          <span>My curves</span>
          <span class="library-actions">
            <IconButton size="sm" icon="import" label="Import curves (.json)" onClick={() => {
              const n = easeLibrary.importFrom();
              if (n > 0) notify('success', `Imported ${n} curve${n === 1 ? '' : 's'}.`);
              else if (n < 0) notify('warning', 'That file is not a Sahaj curve library.');
            }} />
            <IconButton size="sm" icon="export" label="Export my curves (.json)" disabled={!mine.length} onClick={() => easeLibrary.exportTo() && notify('success', 'Curves exported.')} />
          </span>
        </div>
        <div class="curve-swatches">
          {mine.map((p) => (
            <Swatch key={p.id} p={p} onPick={pick} />
          ))}
          <button type="button" class="curve-swatch curve-swatch-add" aria-label="Save the current curve" data-tip="Save the current curve" onClick={save}>
            <Icon name="plus" size={14} />
          </button>
        </div>
      </div>
      {groups.map((g) => (
        <div class="library-group" key={g.name}>
          <div class="library-head">
            <span>{g.name}</span>
          </div>
          <div class="curve-swatches">
            {g.items.map((p) => (
              <Swatch key={p.id} p={p} onPick={pick} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
