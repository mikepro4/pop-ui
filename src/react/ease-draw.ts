// How the easing parts draw a curve: read from the model at every 1.5 px of the width it is drawn at, with every
// jump drawn upright (hold's at the end, each of steps(n), a curve's cuts), and the values it reaches worked out so a
// spring's overshoot stays inside the room kept for it. Pure functions: the glyph, the pad and the curve editor call
// them during a render and during a drag alike.
import { easeAt, kindOf } from '../time/ease.ts';
import { cutsOf, stretchesOf } from '../time/points.ts';
import type { Ease, TimeModel } from '../time/types.ts';

/** How an easing is read: the given model's easeAt, or the model's own. */
export type ReadEase = (ease: Ease, p: number, span?: number) => number;

export const readerOf = (model?: TimeModel): ReadEase => (model ? (e, p, s) => model.easeAt(e, p, s) : easeAt);

/** The pixels between two reads of a curve: fine enough that no overshoot falls between them. */
export const READ_EVERY = 1.5;

/** Where an easing jumps, as shares of its time: hold at its end, steps(n) at each step's end, a curve's cuts. */
export function jumpsOf(ease: Ease): number[] {
  const kind = kindOf(ease);
  if (kind === 'hold') return [1];
  if (kind === 'steps') {
    const n = Number(/^steps\((\d+)\)$/.exec(ease)?.[1] ?? 0);
    return Array.from({ length: n }, (_, i) => (i + 1) / n);
  }
  if (kind === 'points') {
    const stretches = stretchesOf(ease);
    return stretches ? cutsOf(stretches) : [];
  }
  return [];
}

/** Just before p: the side of a jump the curve comes from. */
const BEFORE = 1e-9;

export type Traced = { d: string; points: readonly (readonly [number, number])[] };

const px = (n: number): string => String(Math.round(n * 100) / 100);

/** Where a chord may stray from the curve before the stretch is read again in halves, in pixels, and how many times a
 *  stretch may be halved: a bouncy spring turns several times within 1.5 px of a small glyph. */
const STRAY = 0.25;
const HALVINGS = 4;

/**
 * The path of `ease` from x = left (p 0) to x = right (p 1), read every 1.5 px and, where a chord would stray more
 * than a quarter pixel from the curve, in halves again (at most four times), its height in pixels given by `y` of the
 * eased share. Jumps are two points at one x: the height it comes from, then the height it lands on. A read that is
 * not a finite number (a model of one's own) holds the last finite one: nothing but numbers is ever written.
 * `seen` draws only what stands between two x of its own (and the read either side), at the very same reads.
 */
export function traceEase(read: ReadEase, ease: Ease, left: number, right: number, y: (eased: number) => number, span?: number, seen?: readonly [number, number]): Traced {
  const width = right - left;
  const count = Math.max(2, Math.ceil(Math.abs(width) / READ_EVERY));
  const [first, last] = readsIn(left, right, count, seen);
  const jumps = jumpsOf(ease);
  let held = 0;
  const at = (p: number): number => {
    const v = read(ease, p, span);
    if (Number.isFinite(v)) held = v;
    return y(held);
  };
  const points: [number, number][] = [];
  const add = (x: number, py: number): void => {
    const last = points[points.length - 1];
    if (!last || last[0] !== x || last[1] !== py) points.push([x, py]);
  };
  // Between two reads with no jump between them: the middle read, and each half again while the chord strays.
  const refine = (pa: number, ya: number, pb: number, yb: number, depth: number): void => {
    if (depth >= HALVINGS) return;
    const pm = (pa + pb) / 2;
    const ym = at(pm);
    if (Math.abs(ym - (ya + yb) / 2) <= STRAY) return;
    refine(pa, ya, pm, ym, depth + 1);
    add(left + pm * width, ym);
    refine(pm, ym, pb, yb, depth + 1);
  };
  let next = 0;
  let prev: { p: number; y: number } | null = null;
  for (let i = first; i <= last; i++) {
    const p = i / count;
    let jumped = false;
    while (next < jumps.length && jumps[next]! <= p) {
      const j = jumps[next]!;
      const x = left + j * width;
      add(x, at(j - BEFORE));
      add(x, at(j));
      next++;
      jumped = true;
    }
    const py = at(p);
    if (prev && !jumped) refine(prev.p, prev.y, p, py, 0);
    add(left + p * width, py);
    prev = { p, y: py };
  }
  return { d: polyline(points), points };
}

/** Of a stretch's reads (0 to `count`, from x = left to x = right), the first and the last that `seen` needs. */
export function readsIn(left: number, right: number, count: number, seen?: readonly [number, number]): [number, number] {
  if (!seen || !(right > left)) return [0, count];
  const at = (x: number): number => ((x - left) / (right - left)) * count;
  return [Math.min(count, Math.max(0, Math.floor(at(seen[0])))), Math.max(0, Math.min(count, Math.ceil(at(seen[1]))))];
}

export function polyline(points: readonly (readonly [number, number])[]): string {
  let d = '';
  for (let i = 0; i < points.length; i++) d += `${i === 0 ? 'M' : 'L'}${px(points[i]![0])} ${px(points[i]![1])}`;
  return d;
}

/** The least and the most an easing reaches between 0 and 1, read as finely as it is drawn at 200 px. */
export function extentOf(read: ReadEase, ease: Ease, span?: number): [number, number] {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i <= 160; i++) {
    const v = read(ease, i / 160, span);
    if (Number.isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  for (const j of jumpsOf(ease)) {
    const v = read(ease, j - BEFORE, span);
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return [lo, hi];
}

/** The glyph's room inside its box, in pixels, and the values it always shows past 0 and 1. */
export const GLYPH_ROOM = 3;
const GLYPH_PAST = 0.08;
const GLYPH_MARGIN = 0.06;

export type GlyphLayout = Traced & { zero: number; one: number; low: number; high: number };

/**
 * The glyph's drawing in a box of w × h pixels: the curve and the heights of its two dashed ends. The values shown run
 * from the least of −0.08 and the curve's lowest less 0.06 to the most of 1.08 and its highest plus 0.06.
 */
export function glyphLayout(read: ReadEase, ease: Ease, w: number, h: number): GlyphLayout {
  const [lo, hi] = extentOf(read, ease);
  const low = Math.min(-GLYPH_PAST, lo - GLYPH_MARGIN);
  const high = Math.max(1 + GLYPH_PAST, hi + GLYPH_MARGIN);
  const top = GLYPH_ROOM;
  const bottom = h - GLYPH_ROOM;
  const y = (v: number): number => bottom - ((v - low) / (high - low)) * (bottom - top);
  const traced = traceEase(read, ease, GLYPH_ROOM, w - GLYPH_ROOM, y);
  return { ...traced, zero: y(0), one: y(1), low, high };
}

/**
 * The frames of a dot that runs along a drawing in 1,100 ms: 80% of the time moving (at the curve's own pace, since x
 * is time), then resting at the end. Positions are the dot's centre; `half` is its radius.
 */
export function runFrames(points: readonly (readonly [number, number])[], half: number): Keyframe[] {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return [];
  const span = last[0] - first[0] || 1;
  const step = Math.max(1, Math.floor(points.length / 48));
  const frames: Keyframe[] = [];
  for (let i = 0; i < points.length; i += step) {
    const [x, y] = points[i]!;
    frames.push({ offset: ((x - first[0]) / span) * 0.8, transform: `translate(${px(x - half)}px, ${px(y - half)}px)` });
  }
  const end = `translate(${px(last[0] - half)}px, ${px(last[1] - half)}px)`;
  frames.push({ offset: 0.8, transform: end }, { offset: 1, transform: end });
  // Offsets must not go back: two reads at one x (a jump) share an offset.
  for (let i = 1; i < frames.length; i++) if ((frames[i]!.offset as number) < (frames[i - 1]!.offset as number)) frames[i]!.offset = frames[i - 1]!.offset as number;
  return frames;
}

// ------------------------------------------------------------------------------------------ the size of a box

type Watch = { observer: ResizeObserver; heard: Map<Element, (w: number, h: number) => void> };
const watches = new WeakMap<Window, Watch>();

/**
 * Calls `heard` with an element's laid-out size (not as a transform draws it) now and whenever it changes, until the
 * returned function is called. One observer per window, shared by every part that draws to its own size.
 */
export function watchBox(element: HTMLElement, heard: (w: number, h: number) => void): () => void {
  const view = element.ownerDocument.defaultView;
  heard(element.offsetWidth, element.offsetHeight);
  const Observer = view?.ResizeObserver;
  if (!view || !Observer) return () => {};
  let watch = watches.get(view);
  if (!watch) {
    const heardBy = new Map<Element, (w: number, h: number) => void>();
    const observer = new Observer((entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        heardBy.get(el)?.(el.offsetWidth, el.offsetHeight);
      }
    });
    watch = { observer, heard: heardBy };
    watches.set(view, watch);
  }
  const w = watch;
  w.heard.set(element, heard);
  w.observer.observe(element);
  return () => {
    w.heard.delete(element);
    w.observer.unobserve(element);
  };
}

/** Whether the person asked for less motion, where the element is drawn. */
export function lessMotion(element: Element | null): boolean {
  const view = element?.ownerDocument.defaultView;
  return Boolean(view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}
