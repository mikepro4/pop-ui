// What a Minimap draws of a length, as a few filled shapes: scenes as parts of one band, each act in its tone, or bars
// as threads on their rows, each in its hue. Parts begin and end on whole pixels with one of the ground between two,
// so nothing of them is ever a blur; what is too short for a part of its own is drawn with the one beside it. Pure
// functions, safe on a server.
import type { KindSlot } from '../styles/kinds.ts';

/**
 * A span drawn on the map, in seconds: a scene, or a bar as a thread on its row. Spans with no `row` are the parts of
 * one band, in their order; `group` is what several of them are in together (an act), drawn in one tone.
 */
export type MinimapSpan = { id: string; from: number; to: number; hue?: KindSlot | 1 | 2 | 3 | 4 | 5 | 6 | 7; row?: number; group?: number };

/** A shape filled in one tone: 'a' and 'b' by turns along a band, 'open', a bar's hue ("1" to "7", "group"), or 'rest', the rows drawn together. */
export type MapShape = { tone: string; dim: boolean; d: string };

/** How high the shapes are drawn: a band's parts, and at most this many threads. */
export const BAND_TALL = 8;
export const ROWS_TALL = 12;
export const ROWS_MOST = 8;
const THREAD = 1.5;
/** How far apart threads stand, top to top: 1.5 px of ground between two while they are few, touching at the most. */
const PITCHES = [3, 2.5, 2, THREAD];

type Drawn = { open?: string | undefined; dim: ReadonlySet<string> };
type Shapes = Map<string, MapShape>;

const add = (to: Shapes, tone: string, dim: boolean, d: string): void => {
  const key = `${tone}|${dim}`;
  const shape = to.get(key);
  if (shape) shape.d += d;
  else to.set(key, { tone, dim, d });
};
const box = (x: number, y: number, w: number, h: number): string => `M${x} ${y}h${w}v${h}h${-w}z`;

/** A stretch of the band: spans side by side drawn as one. */
type Part = { from: number; to: number; tone: 0 | 1; dim: boolean; group: number | undefined };

/**
 * Spans side by side as the parts of one band; `at` is where a moment stands on it, in px. Tones take turns: from one
 * group to the next, or from span to span where there are no groups. `joined` draws each group as one part.
 */
export function bandShapes(spans: readonly MinimapSpan[], at: (t: number) => number, { open, dim, joined }: Drawn & { joined: boolean }): MapShape[] {
  const parts: Part[] = [];
  let opened: MinimapSpan | undefined;
  for (const span of spans) {
    const from = Math.round(at(span.from));
    const to = Math.round(at(span.to));
    const dimmed = dim.has(span.id);
    if (span.id === open) opened = span;
    const last = parts[parts.length - 1];
    const together = last !== undefined && last.group === span.group;
    /** Under a pixel once the ground beside it is left: drawn with its neighbour. */
    const short = last !== undefined && (to - from < 2 || last.to - last.from < 2);
    if (together && last.dim === dimmed && (short || (joined && span.group !== undefined))) last.to = Math.max(last.to, to);
    else parts.push({ from, to, tone: !last ? 0 : together && span.group !== undefined ? last.tone : last.tone ? 0 : 1, dim: dimmed, group: span.group });
  }
  const shapes: Shapes = new Map();
  parts.forEach((part, i) => {
    const next = parts[i + 1];
    const ground = !next ? 0 : joined && next.group !== part.group ? 2 : 1;
    const wide = part.to - part.from - ground;
    if (wide >= 1) add(shapes, part.tone ? 'b' : 'a', part.dim, box(part.from, 0, wide, BAND_TALL));
  });
  // Last, over the part it is in, and never too short to be found.
  if (opened) {
    const from = Math.round(at(opened.from));
    const wide = Math.max(2, Math.round(at(opened.to)) - from - 1);
    const end = Math.round(at(spans.reduce((most, { to }) => Math.max(most, to), 0)));
    add(shapes, 'open', dim.has(opened.id), box(Math.max(0, Math.min(from, end - wide)), 0, wide, BAND_TALL));
  }
  return [...shapes.values()];
}

/** To half a pixel: whole on a screen of two to one, where threads of 1.5 px are as well. */
const half = (n: number): number => Math.round(n * 2) / 2;

/** Bars as threads, a row under a row; of more than ROWS_MOST rows, the last ones are drawn together on the last. */
export function threadShapes(spans: readonly MinimapSpan[], at: (t: number) => number, { open, dim }: Drawn): MapShape[] {
  const numbers = [...new Set(spans.map((span) => span.row ?? 0))].sort((a, b) => a - b);
  const count = Math.min(ROWS_MOST, numbers.length);
  const rowOf = new Map(numbers.map((n, i) => [n, Math.min(i, count - 1)]));
  const many = numbers.length > ROWS_MOST;
  const pitch = PITCHES.find((p) => (count - 1) * p + THREAD <= ROWS_TALL) ?? THREAD;
  const top = half((ROWS_TALL - (count - 1) * pitch - THREAD) / 2);
  const shapes: Shapes = new Map();
  const rest: { from: number; to: number }[] = [];
  let opened = '';
  for (const span of [...spans].sort((a, b) => a.from - b.from)) {
    const row = rowOf.get(span.row ?? 0)!;
    const from = half(at(span.from));
    const to = Math.max(from + 1, half(at(span.to)));
    const d = box(from, top + row * pitch, to - from, THREAD);
    if (span.id === open) opened += d;
    if (!many || row < count - 1) {
      add(shapes, String(span.hue ?? 'group'), dim.has(span.id), d);
      continue;
    }
    const last = rest[rest.length - 1];
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else rest.push({ from, to });
  }
  for (const { from, to } of rest) add(shapes, 'rest', false, box(from, top + (count - 1) * pitch, to - from, THREAD));
  if (opened) add(shapes, 'open', false, opened);
  return [...shapes.values()];
}
