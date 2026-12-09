/**
 * Beat Markers: finding the beats in a track's loudness, one value per frame (the "Both
 * Channels" slider After Effects' Convert Audio to Keyframes writes). A beat is where the
 * loudness jumps up sharply compared with the jumps around it. ES3-safe.
 */

export interface BeatOptions {
  /** 0 to 100: higher finds quieter beats. */
  sensitivity: number;
  /** The shortest time between two beats, in frames (1 or more). */
  minGap: number;
}

/**
 * The frames where beats start, ascending. `amp` holds one loudness value per frame and `fps`
 * is the frame rate (it sets how far around a jump the comparison looks).
 */
export function findBeats(amp: number[], fps: number, o: BeatOptions): number[] {
  const n = amp.length;
  if (n < 3) return [];
  const s = Math.max(0, Math.min(100, typeof o.sensitivity === 'number' ? o.sensitivity : 50)) / 100;
  const gap = Math.max(1, Math.round(typeof o.minGap === 'number' ? o.minGap : 1));

  // How much louder each frame is than the one before (only rises count).
  const rise: number[] = [0];
  let top = 0;
  for (let i = 1; i < n; i++) {
    const d = amp[i] - amp[i - 1];
    rise.push(d > 0 ? d : 0);
    if (d > top) top = d;
  }
  if (!(top > 0)) return [];

  // A jump counts when it stands out from the jumps in the second around it, and from the
  // loudest jump of the whole track. Higher sensitivity lowers both bars.
  const factor = 1 + 3 * (1 - s);
  const floor = top * (0.05 + 0.35 * (1 - s));
  const half = Math.max(2, Math.round((fps > 0 ? fps : 30) * 0.5));
  const sums: number[] = [0];
  for (let i = 0; i < n; i++) sums.push(sums[i] + rise[i]);

  const found: number[] = [];
  for (let i = 1; i < n; i++) {
    const r = rise[i];
    if (r < floor) continue;
    const a = Math.max(0, i - half);
    const b = Math.min(n - 1, i + half);
    const mean = (sums[b + 1] - sums[a]) / (b - a + 1);
    if (r <= factor * mean) continue;
    // The strongest rise within two frames either side (the first of equals).
    let peak = true;
    for (let j = Math.max(1, i - 2); j <= Math.min(n - 1, i + 2) && peak; j++) {
      if (j !== i && (rise[j] > r || (rise[j] === r && j < i))) peak = false;
    }
    if (peak) found.push(i);
  }

  // Keep the strongest of beats closer than the gap.
  const order = found.slice(0).sort((x, y) => rise[y] - rise[x] || x - y);
  const kept: number[] = [];
  for (let k = 0; k < order.length; k++) {
    let near = false;
    for (let m = 0; m < kept.length && !near; m++) if (Math.abs(kept[m] - order[k]) < gap) near = true;
    if (!near) kept.push(order[k]);
  }
  return kept.sort((x, y) => x - y);
}
