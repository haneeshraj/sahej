/**
 * Color math (ES3-safe: shared by the host and the panel). Colors are [r, g, b] with channels
 * 0..1, as After Effects stores them. Perceptual work (distances, harmonies, ramps) happens in
 * OKLab / OKLCH; quick adjustments in HSB, which matches After Effects' own color picker.
 */

export type RGB = number[];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function hexToRgb(hex: string): RGB | null {
  let h = String(hex).replace(/^#/, '').replace(/\s+/g, '');
  if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex(c: RGB): string {
  let s = '#';
  for (let i = 0; i < 3; i++) {
    const v = Math.round(clamp01(c[i]) * 255);
    s += (v < 16 ? '0' : '') + v.toString(16);
  }
  return s;
}

/** Hue 0..360, saturation and brightness 0..1. */
export function rgbToHsb(c: RGB): number[] {
  const r = clamp01(c[0]);
  const g = clamp01(c[1]);
  const b = clamp01(c[2]);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 1e-9) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

export function hsbToRgb(hsb: number[]): RGB {
  let h = hsb[0] % 360;
  if (h < 0) h += 360;
  const s = clamp01(hsb[1]);
  const v = clamp01(hsb[2]);
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [r + m, g + m, b + m];
}

/** Shift hue (degrees) and scale saturation / brightness by percentages (-100..100). */
export function adjustHsb(c: RGB, hue: number, sat: number, bri: number): RGB {
  const hsb = rgbToHsb(c);
  const scale = (v: number, p: number) => (p >= 0 ? v + (1 - v) * (p / 100) : v * (1 + p / 100));
  return hsbToRgb([hsb[0] + hue, scale(hsb[1], sat), scale(hsb[2], bri)]);
}

// ---- OKLab -------------------------------------------------------------------------------------

function toLinear(v: number): number {
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function fromLinear(v: number): number {
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

function cbrt(v: number): number {
  return v < 0 ? -Math.pow(-v, 1 / 3) : Math.pow(v, 1 / 3);
}

export function rgbToOklab(c: RGB): number[] {
  const r = toLinear(clamp01(c[0]));
  const g = toLinear(clamp01(c[1]));
  const b = toLinear(clamp01(c[2]));
  const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab to sRGB, unclamped (channels outside 0..1 mean out of gamut). */
export function oklabToRgbRaw(lab: number[]): RGB {
  const l = Math.pow(lab[0] + 0.3963377774 * lab[1] + 0.2158037573 * lab[2], 3);
  const m = Math.pow(lab[0] - 0.1055613458 * lab[1] - 0.0638541728 * lab[2], 3);
  const s = Math.pow(lab[0] - 0.0894841775 * lab[1] - 1.291485548 * lab[2], 3);
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

export function rgbToOklch(c: RGB): number[] {
  const lab = rgbToOklab(c);
  const C = Math.sqrt(lab[1] * lab[1] + lab[2] * lab[2]);
  let h = (Math.atan2(lab[2], lab[1]) * 180) / Math.PI;
  if (h < 0) h += 360;
  return [lab[0], C, h];
}

function inGamut(c: RGB): boolean {
  return c[0] >= -1e-4 && c[0] <= 1.0001 && c[1] >= -1e-4 && c[1] <= 1.0001 && c[2] >= -1e-4 && c[2] <= 1.0001;
}

/** OKLCH to sRGB, reducing chroma until the color fits (keeps lightness and hue). */
export function oklchToRgb(lch: number[]): RGB {
  const L = Math.max(0, Math.min(1, lch[0]));
  const h = (lch[2] * Math.PI) / 180;
  let lo = 0;
  let hi = Math.max(0, lch[1]);
  let C = hi;
  let rgb = oklabToRgbRaw([L, C * Math.cos(h), C * Math.sin(h)]);
  if (!inGamut(rgb)) {
    for (let i = 0; i < 24; i++) {
      C = (lo + hi) / 2;
      rgb = oklabToRgbRaw([L, C * Math.cos(h), C * Math.sin(h)]);
      if (inGamut(rgb)) lo = C;
      else hi = C;
    }
    rgb = oklabToRgbRaw([L, lo * Math.cos(h), lo * Math.sin(h)]);
  }
  return [clamp01(rgb[0]), clamp01(rgb[1]), clamp01(rgb[2])];
}

/** Perceptual distance (OKLab delta E; about 0.02 is a just-visible difference). */
export function distance(a: RGB, b: RGB): number {
  const p = rgbToOklab(a);
  const q = rgbToOklab(b);
  const dl = p[0] - q[0];
  const da = p[1] - q[1];
  const db = p[2] - q[2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

export function nearest(c: RGB, list: RGB[]): number {
  let best = -1;
  let bd = Infinity;
  for (let i = 0; i < list.length; i++) {
    const d = distance(c, list[i]);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

/** Colors that differ by less than `tolerance` count as one (first seen wins). */
export function dedupe(colors: RGB[], tolerance: number): RGB[] {
  const out: RGB[] = [];
  for (let i = 0; i < colors.length; i++) {
    let dup = false;
    for (let j = 0; j < out.length; j++) {
      if (distance(colors[i], out[j]) <= tolerance) {
        dup = true;
        break;
      }
    }
    if (!dup) out.push([colors[i][0], colors[i][1], colors[i][2]]);
  }
  return out;
}

export type Harmony = 'complementary' | 'analogous' | 'triadic' | 'split' | 'tetradic' | 'square' | 'shades' | 'tints';

export const HARMONIES: { id: Harmony; name: string }[] = [
  { id: 'complementary', name: 'Complementary' },
  { id: 'analogous', name: 'Analogous' },
  { id: 'triadic', name: 'Triadic' },
  { id: 'split', name: 'Split complementary' },
  { id: 'tetradic', name: 'Tetradic' },
  { id: 'square', name: 'Square' },
  { id: 'shades', name: 'Shades' },
  { id: 'tints', name: 'Tints' },
];

/** A palette built around one color, with hue steps in OKLCH so lightness stays even. */
export function harmony(base: RGB, kind: Harmony, count: number): RGB[] {
  const lch = rgbToOklch(base);
  const at = (dh: number, dl = 0) => oklchToRgb([lch[0] + dl, lch[1], lch[2] + dh]);
  const n = Math.max(2, Math.min(12, Math.round(count) || 5));
  if (kind === 'complementary') return [at(0), at(0, -0.12), at(180), at(180, 0.12), at(180, -0.12)].slice(0, Math.max(2, n));
  if (kind === 'analogous') {
    const out: RGB[] = [];
    for (let i = 0; i < n; i++) out.push(at((i - (n - 1) / 2) * 30));
    return out;
  }
  if (kind === 'triadic') return [at(0), at(120), at(240)];
  if (kind === 'split') return [at(0), at(150), at(210)];
  if (kind === 'tetradic') return [at(0), at(60), at(180), at(240)];
  if (kind === 'square') return [at(0), at(90), at(180), at(270)];
  const out: RGB[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    const L = kind === 'shades' ? lch[0] * (1 - t * 0.8) : lch[0] + (0.97 - lch[0]) * t;
    out.push(oklchToRgb([L, lch[1] * (kind === 'tints' ? 1 - t * 0.85 : 1 - t * 0.3), lch[2]]));
  }
  return out;
}

/** Deterministic pseudo-random sequence (same LCG as the stagger planner). */
export function seeded(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 4294967296 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Readable text color (black or white) on a background, by OKLab lightness. */
export function contrastText(bg: RGB): string {
  return rgbToOklab(bg)[0] > 0.68 ? '#111111' : '#ffffff';
}
