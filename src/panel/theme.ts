/**
 * Match After Effects' interface brightness (Preferences > Appearance). The host reports its
 * panel background; every surface colour is derived from it so Sahaj sits flush in any theme.
 */
import { onHostEvent, skin, THEME_CHANGED } from './host/cep.ts';

type RGB = [number, number, number];

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const shade = (c: RGB, d: number) => `rgb(${clamp(c[0] + d)}, ${clamp(c[1] + d)}, ${clamp(c[2] + d)})`;

export function applyTheme(): void {
  const bg = skin().panelBackground;
  const lum = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2];
  const light = lum > 128;
  const s = document.documentElement.style;
  const set = (k: string, v: string) => s.setProperty(k, v);
  set('--bg', shade(bg, 0));
  if (light) {
    set('--bg-sunken', shade(bg, 16));
    set('--surface', shade(bg, -10));
    set('--surface-hover', shade(bg, -18));
    set('--surface-active', shade(bg, -27));
    set('--border', shade(bg, -22));
    set('--border-strong', shade(bg, -36));
    set('--popover', shade(bg, 10));
    set('--text', '#1c1c1c');
    set('--text-muted', '#474747');
    set('--text-faint', '#6f6f6f');
    set('--shadow', '0 8px 24px rgba(0, 0, 0, 0.22), 0 1px 3px rgba(0, 0, 0, 0.2)');
    set('--accent-text', '#1f1305');
  } else {
    set('--bg-sunken', shade(bg, -9));
    set('--surface', shade(bg, 8));
    set('--surface-hover', shade(bg, 15));
    set('--surface-active', shade(bg, 22));
    set('--border', shade(bg, 16));
    set('--border-strong', shade(bg, 28));
    set('--popover', shade(bg, 10));
    set('--text', lum < 40 ? '#e4e4e4' : '#ececec');
    set('--text-muted', lum < 40 ? '#a3a3a3' : '#b4b4b4');
    set('--text-faint', lum < 40 ? '#727272' : '#8a8a8a');
    set('--shadow', '0 8px 24px rgba(0, 0, 0, 0.45), 0 1px 3px rgba(0, 0, 0, 0.4)');
  }
  document.documentElement.classList.toggle('theme-light', light);
}

/** Apply now and whenever the user changes After Effects' brightness. */
export function followTheme(): void {
  applyTheme();
  onHostEvent(THEME_CHANGED, applyTheme);
}
