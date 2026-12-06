/**
 * User scripts as tools: every script added in Customize becomes a tool (searchable,
 * favouritable, shown in Sahaj Mini) that runs the file in After Effects as one undo step.
 */
import type { ToolDef } from '../../app/tools.ts';
import { settings, updateSettings, type UserScript } from '../../state/settings.ts';
import { run } from '../../app/actions.ts';
import { isIconName } from '../../icons/icons.ts';
import { pickOpenFile } from '../../state/storage.ts';

export function fileName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

export function scriptToolId(s: UserScript): string {
  return 'script.' + s.id;
}

export function runUserScript(s: UserScript) {
  return run('scripts.run', { path: s.path, name: s.name, undo: s.undo }, { label: scriptToolId(s) });
}

let cacheKey: UserScript[] | null = null;
let cache: ToolDef[] = [];

/** The user's scripts as tool definitions (recomputed only when the list changes). */
export function scriptTools(): ToolDef[] {
  const list = settings.value.scripts;
  if (list !== cacheKey) {
    cacheKey = list;
    cache = list.map((s) => ({
      id: scriptToolId(s),
      category: 'customize',
      section: 'Scripts',
      title: s.name,
      description: `Run ${fileName(s.path)}${s.undo ? ' as one undo step' : ''}.`,
      icon: isIconName(s.icon) ? s.icon : 'script',
      run: () => runUserScript(s),
      keywords: 'script user jsx ' + fileName(s.path),
    }));
  }
  return cache;
}

/** Pick a .jsx / .jsxbin file and add it to the library. Returns the new script or null. */
export function addScriptFromDisk(): UserScript | null {
  const path = pickOpenFile('Add a script to Sahaj', ['jsx', 'jsxbin', 'js']);
  if (!path) return null;
  const existing = settings.value.scripts.find((s) => s.path === path);
  if (existing) return existing;
  const base = fileName(path).replace(/\.(jsx|jsxbin|js)$/i, '');
  const s: UserScript = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    name: base.replace(/[_]+/g, ' ').trim() || 'Script',
    path,
    icon: 'script',
    color: '',
    undo: true,
  };
  updateSettings({ scripts: [...settings.value.scripts, s] });
  return s;
}

export function updateScript(id: string, patch: Partial<UserScript>): void {
  updateSettings({ scripts: settings.value.scripts.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
}

export function removeScript(id: string): void {
  const toolId = 'script.' + id;
  const s = settings.value;
  updateSettings({
    scripts: s.scripts.filter((x) => x.id !== id),
    favorites: s.favorites.filter((f) => f !== toolId),
  });
}
