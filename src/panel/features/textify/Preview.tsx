/**
 * Textify's preview: sample text playing the look the page describes (In from the start, a moment
 * held, Out by the end) from the same math as the expressions, src/core/textify-preview.ts. It plays
 * while the pointer is over the panel and rests on the settled text when it leaves, so a docked
 * panel costs nothing; a click plays it again from the start.
 */
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { TextifyPivot, TextifyRecipe } from '../../../core/textify.ts';
import { pieceAmounts, pieceLook, previewRanks, previewTiming, restLook, shiftChar, splitPreview, type PieceLook, type PreviewTiming } from '../../../core/textify-preview.ts';
import { IconButton } from '../../ui/Button.tsx';

const SAMPLE = 'Make it\neffortless';
const CHARS = splitPreview(SAMPLE, 'characters').chars;
const LINES = SAMPLE.split('\n').length;
/** The preview's type size; composition pixels are drawn as if the title were 100 px. */
const FONT = 26;
const K = FONT / 100;
/** Where the baseline sits in a character's box (After Effects turns and scales around it). */
const BASE = 0.8;
const REST = restLook();

declare global {
  interface Window {
    /** Set by the screenshot tool: draw this moment (seconds) and hold it. */
    __sahajTextifyAt?: number;
  }
}

interface Derived {
  pieces: number[];
  ranks: number[];
  timing: PreviewTiming;
  pivot: Exclude<TextifyPivot, 'auto'>;
}

function derive(r: TextifyRecipe, fps: number): Derived {
  const split = splitPreview(SAMPLE, r.basedOn);
  const pivot = r.pivot !== 'auto' ? r.pivot : r.basedOn === 'words' ? 'word' : r.basedOn === 'lines' ? 'line' : 'character';
  return { pieces: split.chars.map((c) => c.piece), ranks: previewRanks(r.order, split.pieces), timing: previewTiming(r, split.pieces, fps), pivot };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Each character's pivot, in its own box, for each grouping. */
function pivots(boxes: Box[]): { [k: string]: number[][] } {
  const span = (keyOf: (i: number) => number) => {
    const ext: { [k: number]: number[] } = {};
    CHARS.forEach((c, i) => {
      if (c.ch === ' ') return;
      const k = keyOf(i);
      const e = ext[k] || (ext[k] = [Infinity, -Infinity, Infinity, -Infinity]);
      e[0] = Math.min(e[0], boxes[i].x);
      e[1] = Math.max(e[1], boxes[i].x + boxes[i].w);
      e[2] = Math.min(e[2], boxes[i].y);
      e[3] = Math.max(e[3], boxes[i].y + boxes[i].h);
    });
    return ext;
  };
  const words = span((i) => CHARS[i].word);
  const lines = span((i) => CHARS[i].line);
  const all = span(() => 0)[0] || [0, 0, 0, 0];
  const out: { [k: string]: number[][] } = { character: [], word: [], line: [], all: [] };
  boxes.forEach((b, i) => {
    const base = b.h * BASE;
    const w = words[CHARS[i].word] || [b.x, b.x + b.w];
    const l = lines[CHARS[i].line] || [b.x, b.x + b.w];
    out.character.push([b.w / 2, base]);
    out.word.push([(w[0] + w[1]) / 2 - b.x, base]);
    out.line.push([(l[0] + l[1]) / 2 - b.x, base]);
    out.all.push([(all[0] + all[1]) / 2 - b.x, (all[2] + all[3]) / 2 - b.y]);
  });
  return out;
}

function rgb(css: string): number[] {
  const m = css.match(/[\d.]+/g);
  return m && m.length >= 3 ? [Number(m[0]), Number(m[1]), Number(m[2])] : [228, 228, 228];
}

export function TextifyPreview({ r, fps }: { r: TextifyRecipe; fps: number }) {
  const sample = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const phase = useRef<HTMLSpanElement>(null);
  const state = useRef({
    r,
    d: derive(r, fps),
    origins: null as { [k: string]: number[][] } | null,
    color: [228, 228, 228],
    shown: CHARS.map((c) => c.ch),
    start: 0,
    raf: 0,
    /** The pointer is over the panel. */
    over: true,
    /** The moment last drawn. */
    at: 0,
    /** When to play from the start again after a change (0: no change waiting). */
    restartAt: 0,
    mounted: false,
    replay: () => {},
  });

  /** Draws the moment t seconds into the layer. */
  const draw = (t: number) => {
    const s = state.current;
    const root = sample.current;
    s.at = t;
    if (!root || !s.origins) return;
    const { d } = s;
    const looks: PieceLook[] = d.ranks.map((rank) => {
      const [aIn, aOut] = pieceAmounts(rank, t, s.r, d.timing);
      return pieceLook(s.r, aIn, aOut);
    });
    const spans = root.querySelectorAll<HTMLElement>('.tx-ch');
    // Tracking adds room after each letter; the centred lines spread out both ways.
    const track = CHARS.map((_, i) => (d.pieces[i] >= 0 ? (looks[d.pieces[i]].tracking / 1000) * FONT : 0));
    const lineTotal: number[] = new Array(LINES).fill(0);
    CHARS.forEach((c, i) => (lineTotal[c.line] += track[i]));
    const lineRun: number[] = new Array(LINES).fill(0);
    const origins = s.origins[d.pivot];
    CHARS.forEach((c, i) => {
      const el = spans[i];
      if (!el) return;
      const L = d.pieces[i] >= 0 ? looks[d.pieces[i]] : REST;
      const shift = lineRun[c.line] - lineTotal[c.line] / 2;
      lineRun[c.line] += track[i];
      const tx = (L.x - L.anchorX) * K + shift;
      const ty = (L.y - L.anchorY + c.line * L.lineSpacing) * K;
      const o = origins[i];
      let tf = '';
      if (L.rotationX || L.rotationY) tf += 'perspective(700px) ';
      tf += `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px)`;
      if (L.rotation) tf += ` rotate(${L.rotation.toFixed(2)}deg)`;
      // After Effects' Z points into the screen, CSS's out of it: 3D turns go the other way.
      if (L.rotationY) tf += ` rotateY(${(-L.rotationY).toFixed(2)}deg)`;
      if (L.rotationX) tf += ` rotateX(${(-L.rotationX).toFixed(2)}deg)`;
      if (L.skew) tf += ` rotate(${L.skewAxis.toFixed(2)}deg) skewX(${(-L.skew).toFixed(2)}deg) rotate(${(-L.skewAxis).toFixed(2)}deg)`;
      if (L.scale !== 1) tf += ` scale(${L.scale.toFixed(4)})`;
      el.style.transformOrigin = `${(o[0] + L.anchorX * K).toFixed(2)}px ${(o[1] + L.anchorY * K).toFixed(2)}px`;
      el.style.transform = tf;
      el.style.opacity = L.opacity.toFixed(3);
      el.style.filter = L.blur * K > 0.05 ? `blur(${(L.blur * K).toFixed(2)}px)` : '';
      if (L.tint && L.tintAmount > 0) {
        const k = L.tintAmount;
        const mix = s.color.map((v, j) => Math.round(v + (L.tint![j] * 255 - v) * k));
        el.style.color = `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
      } else el.style.color = '';
      const ch = c.ch === ' ' ? ' ' : L.replace ? String.fromCharCode(L.replace) : shiftChar(c.ch, L.shift);
      if (s.shown[i] !== ch) {
        s.shown[i] = ch;
        el.textContent = ch;
      }
    });
    const { timing } = d;
    if (bar.current) bar.current.style.transform = `scaleX(${Math.max(0, Math.min(1, t / timing.loop)).toFixed(4)})`;
    const label = s.r.inProps.length && t < timing.inEnd ? 'In' : s.r.outProps.length && t >= timing.outStart && t < timing.length ? 'Out' : '';
    if (phase.current && phase.current.textContent !== label) phase.current.textContent = label;
  };

  /** The settled text, between In and Out. */
  const restTime = () => Math.max(0, state.current.d.timing.outStart - 0.05);

  const frame = (now: number) => {
    const s = state.current;
    s.raf = 0;
    if (typeof window.__sahajTextifyAt === 'number') {
      draw(window.__sahajTextifyAt);
      return;
    }
    // Nothing moves: the text as it is.
    if (!s.r.inProps.length && !s.r.outProps.length) {
      draw(0);
      return;
    }
    // A change plays from the start once the values stop changing (a slider let go).
    if (s.restartAt && now >= s.restartAt) {
      s.restartAt = 0;
      s.start = now;
    }
    let t = (now - s.start) / 1000;
    if (t >= s.d.timing.loop) {
      // Away from the panel: rest on the settled text once the pass is done.
      if (!s.over) {
        draw(restTime());
        return;
      }
      s.start = now;
      t = 0;
    }
    draw(t);
    s.raf = requestAnimationFrame(frame);
  };

  /** From the start. */
  const play = () => {
    const s = state.current;
    s.start = performance.now();
    s.restartAt = 0;
    if (!s.raf) s.raf = requestAnimationFrame(frame);
  };
  state.current.replay = play;

  const measure = () => {
    const root = sample.current;
    if (!root) return;
    const s = state.current;
    const spans = root.querySelectorAll<HTMLElement>('.tx-ch');
    const boxes: Box[] = [];
    spans.forEach((el) => boxes.push({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }));
    s.origins = pivots(boxes);
    s.color = rgb(getComputedStyle(root).color);
  };

  useLayoutEffect(() => {
    // Measured again when the panel's width or the font changes; a resting frame is drawn again.
    const remeasure = () => {
      measure();
      if (!state.current.raf) draw(state.current.at);
    };
    remeasure();
    const ro = new ResizeObserver(remeasure);
    if (sample.current) ro.observe(sample.current);
    document.fonts?.ready.then(remeasure);
    const root = document.documentElement;
    const enter = () => {
      state.current.over = true;
      if (!state.current.raf) play();
    };
    const leave = () => (state.current.over = false);
    root.addEventListener('mouseenter', enter);
    root.addEventListener('mouseleave', leave);
    return () => {
      ro.disconnect();
      root.removeEventListener('mouseenter', enter);
      root.removeEventListener('mouseleave', leave);
      cancelAnimationFrame(state.current.raf);
      state.current.raf = 0;
    };
  }, []);

  // A changed look shows at once, and plays from the start a moment after the last change.
  useEffect(() => {
    const s = state.current;
    s.r = r;
    s.d = derive(r, fps);
    if (!s.mounted) {
      s.mounted = true;
      play();
      return;
    }
    s.restartAt = performance.now() + 350;
    if (!s.raf) s.raf = requestAnimationFrame(frame);
  }, [r, fps]);

  return (
    <div class="tx-stage" onClick={() => state.current.replay()} data-tip="The look on sample text: click to play it again">
      <div class="tx-sample" ref={sample} aria-hidden="true">
        {SAMPLE.split('\n').map((_, l) => (
          <div class="tx-line" key={l}>
            {CHARS.filter((c) => c.line === l).map((c, i) => (
              <span class="tx-ch" key={i}>
                {c.ch}
              </span>
            ))}
          </div>
        ))}
      </div>
      <span class="tx-phase" ref={phase} />
      <span class="tx-bar">
        <span ref={bar} />
      </span>
      <span class="tx-replay">
        <IconButton icon="play" size="sm" label="Play again" onClick={() => state.current.replay()} />
      </span>
    </div>
  );
}
