/**
 * Adobe Swatch Exchange (.ase) reading and writing, for palettes shared with Illustrator,
 * Photoshop, InDesign and Adobe Color. Panel-side only (uses typed arrays).
 *
 * Layout (big-endian): "ASEF", version 1.0, block count, then blocks of
 *   uint16 type (0xC001 group start, 0xC002 group end, 0x0001 color), uint32 length, payload.
 * A color payload is a UTF-16 name (length in code units, with the closing null), a 4-character
 * model ("RGB ", "CMYK", "LAB ", "Gray"), float32 channels and a uint16 type (global/spot/normal).
 */
import type { RGB } from './color.ts';

export interface AseSwatch {
  name: string;
  rgb: RGB;
}

export interface AseGroup {
  name: string;
  swatches: AseSwatch[];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** CIE Lab (D50, as ASE stores it) to sRGB, via XYZ. */
function labToRgb(L: number, a: number, b: number): RGB {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const f = (t: number) => (t * t * t > 0.008856 ? t * t * t : (t - 16 / 116) / 7.787);
  // D50 white, then Bradford to D65.
  const X50 = 0.9642 * f(fx);
  const Y50 = 1 * f(fy);
  const Z50 = 0.8249 * f(fz);
  const X = 0.9555766 * X50 - 0.0230393 * Y50 + 0.0631636 * Z50;
  const Y = -0.0282895 * X50 + 1.0099416 * Y50 + 0.0210077 * Z50;
  const Z = 0.0122982 * X50 - 0.020483 * Y50 + 1.3299098 * Z50;
  const lin = [3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z, -0.969266 * X + 1.8760108 * Y + 0.041556 * Z, 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z];
  const g = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - 0.055);
  return [clamp01(g(lin[0])), clamp01(g(lin[1])), clamp01(g(lin[2]))];
}

export function parseAse(bytes: Uint8Array): AseGroup[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'ASEF') throw new Error('Not an Adobe Swatch Exchange file.');
  const count = v.getUint32(8);
  let p = 12;
  const groups: AseGroup[] = [];
  let current: AseGroup | null = null;
  const loose: AseGroup = { name: '', swatches: [] };
  const readName = (at: number): { name: string; next: number } => {
    const len = v.getUint16(at);
    let s = '';
    for (let i = 0; i < len; i++) {
      const c = v.getUint16(at + 2 + i * 2);
      if (c) s += String.fromCharCode(c);
    }
    return { name: s, next: at + 2 + len * 2 };
  };
  for (let b = 0; b < count && p + 6 <= bytes.length; b++) {
    const type = v.getUint16(p);
    const len = v.getUint32(p + 2);
    const start = p + 6;
    if (type === 0xc001) {
      current = { name: len ? readName(start).name : '', swatches: [] };
      groups.push(current);
    } else if (type === 0xc002) {
      current = null;
    } else if (type === 0x0001) {
      const n = readName(start);
      let q = n.next;
      const model = String.fromCharCode(bytes[q], bytes[q + 1], bytes[q + 2], bytes[q + 3]);
      q += 4;
      const f = (i: number) => v.getFloat32(q + i * 4);
      let rgb: RGB | null = null;
      if (model === 'RGB ') rgb = [clamp01(f(0)), clamp01(f(1)), clamp01(f(2))];
      else if (model === 'CMYK') {
        const k = f(3);
        rgb = [(1 - f(0)) * (1 - k), (1 - f(1)) * (1 - k), (1 - f(2)) * (1 - k)];
      } else if (model === 'LAB ') rgb = labToRgb(f(0) * 100, f(1), f(2));
      else if (model === 'Gray') rgb = [clamp01(f(0)), clamp01(f(0)), clamp01(f(0))];
      if (rgb) (current || loose).swatches.push({ name: n.name, rgb });
    }
    p = start + len;
  }
  if (loose.swatches.length) groups.unshift(loose);
  return groups.filter((g) => g.swatches.length);
}

export function writeAse(groups: AseGroup[]): Uint8Array {
  const chunks: number[] = [];
  const u16 = (n: number) => chunks.push((n >> 8) & 255, n & 255);
  const u32 = (n: number) => chunks.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  const f32 = (x: number) => {
    const b = new DataView(new ArrayBuffer(4));
    b.setFloat32(0, x);
    for (let i = 0; i < 4; i++) chunks.push(b.getUint8(i));
  };
  const nameBytes = (s: string): number[] => {
    const out: number[] = [];
    const len = s.length + 1;
    out.push((len >> 8) & 255, len & 255);
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      out.push((c >> 8) & 255, c & 255);
    }
    out.push(0, 0);
    return out;
  };
  let blocks = 0;
  for (const g of groups) blocks += g.swatches.length + (g.name ? 2 : 0);
  'ASEF'.split('').forEach((ch) => chunks.push(ch.charCodeAt(0)));
  u16(1);
  u16(0);
  u32(blocks);
  for (const g of groups) {
    if (g.name) {
      const nb = nameBytes(g.name);
      u16(0xc001);
      u32(nb.length);
      chunks.push(...nb);
    }
    for (const s of g.swatches) {
      const nb = nameBytes(s.name);
      u16(0x0001);
      u32(nb.length + 4 + 12 + 2);
      chunks.push(...nb);
      'RGB '.split('').forEach((ch) => chunks.push(ch.charCodeAt(0)));
      f32(clamp01(s.rgb[0]));
      f32(clamp01(s.rgb[1]));
      f32(clamp01(s.rgb[2]));
      u16(2);
    }
    if (g.name) {
      u16(0xc002);
      u32(0);
    }
  }
  return new Uint8Array(chunks);
}

