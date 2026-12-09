// Test audio for the Beat Markers cases: a 4 s, 44.1 kHz, 16-bit mono WAV over quiet noise,
// with a loud kick every half second (0.5 ... 3.5 s) and one quiet hit at 1.8 s.
import fs from 'node:fs';

export const KICKS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5];
export const QUIET = 1.8;

export function writeBeatsWav(file) {
  const rate = 44100;
  const n = rate * 4;
  const data = Buffer.alloc(n * 2);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  const hits = KICKS.map((t) => [t, 0.85]).concat([[QUIET, 0.25]]);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    let s = 0.02 * rnd();
    for (const [k, gain] of hits) {
      const d = t - k;
      if (d >= 0 && d < 0.4) s += gain * Math.sin(2 * Math.PI * 70 * d) * Math.exp(-d / 0.08);
    }
    data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(s * 32767))), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}
