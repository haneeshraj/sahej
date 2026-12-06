/** Navigation: the active category and the stack of open pages inside it. */
import { signal } from '@preact/signals';
import { settings, updateSettings } from '../state/settings.ts';
import { broadcast, onHostEvent, openExtension } from '../host/cep.ts';

function startCategory(): string {
  const s = settings.value;
  return s.homepage && s.homepage !== 'last' ? s.homepage : s.lastCategory || 'animate';
}

export const category = signal<string>(startCategory());
/** Tool ids of open pages, innermost last. Empty = the category's tool board. */
export const pages = signal<string[]>([]);
export const searchOpen = signal(false);

export function showCategory(id: string): void {
  category.value = id;
  pages.value = [];
  if (settings.value.lastCategory !== id) updateSettings({ lastCategory: id });
}

export function openPage(toolId: string): void {
  pages.value = [...pages.value, toolId];
}

export function back(): void {
  pages.value = pages.value.slice(0, -1);
}

/** Jump straight to a tool's page in its own category (search, favourites). */
export function goToTool(categoryId: string, toolId: string): void {
  category.value = categoryId;
  pages.value = [toolId];
}

const NAVIGATE = 'dev.sahaj.navigate';
export const MAIN_PANEL_ID = 'dev.sahaj.ae.panel';

interface NavRequest {
  tool?: string;
  category?: string;
}

/**
 * Ask the main panel to show a tool page or category (from Sahaj Mini). Opens the panel if it
 * is closed; the request is repeated once because a panel that is still loading misses it.
 */
export function navigateMain(req: NavRequest): void {
  openExtension(MAIN_PANEL_ID);
  broadcast(NAVIGATE, req);
  window.setTimeout(() => broadcast(NAVIGATE, req), 1500);
}

/** Main panel: follow navigation requests. `resolve` maps a tool id to its category. */
export function listenForNavigation(resolve: (toolId: string) => string | undefined): void {
  let last = '';
  let at = 0;
  onHostEvent(NAVIGATE, (d) => {
    const r = (d || {}) as NavRequest;
    const key = (r.tool || '') + '|' + (r.category || '');
    if (key === last && Date.now() - at < 4000) return;
    last = key;
    at = Date.now();
    const cat = r.tool ? resolve(r.tool) : undefined;
    if (r.tool && cat) goToTool(cat, r.tool);
    else if (r.category) showCategory(r.category);
  });
}
