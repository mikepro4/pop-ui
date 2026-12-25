// What the small editor of the first page works on: three layers, two values of each keyed over time, and one history. It is
// plain data with a way to change it, so that the picture, the layers and the timeline can be drawn, and loaded, apart.
import { useSyncExternalStore } from 'react';
import { createClock, valueAt, type Key } from '../../src/time/index.ts';
import type { Step } from '../../src/react/use-history.ts';

/** A value over time, or the value itself where no key stands. */
export type Over = { keys: readonly Key[]; still: number };
export type Kind = 'text' | 'shape' | 'image';
export type Layer = { id: string; kind: Kind; name: string; x: number; w: number; h: number; y: Over; opacity: Over; from: number; to: number; hidden?: boolean; locked?: boolean };
export type Doc = { /** The top one first. */ layers: readonly Layer[] };
export type Keyed = 'y' | 'opacity';

export const LENGTH = 4;
export const FPS = 30;
export const FRAME = { width: 1280, height: 720 };

const over = (still: number, ...keys: readonly [t: number, v: number, ease: string][]): Over => ({ still, keys: keys.map(([t, v, ease]) => ({ id: `${t}-${v}`, t, v, ease })) });

export const START: Doc = {
  layers: [
    { id: 'title', kind: 'text', name: 'First light', x: 330, w: 620, h: 132, from: 1, to: LENGTH, y: over(148, [1, 192, 'linear'], [2.2, 148, 'cubic-bezier(0.16, 1, 0.3, 1)']), opacity: over(100, [1, 0, 'linear'], [1.8, 100, 'out']) },
    { id: 'hills', kind: 'image', name: 'Hills', x: 0, w: 1280, h: 330, from: 0, to: LENGTH, y: over(390, [0, 440, 'linear'], [2, 390, 'cubic-bezier(0.16, 1, 0.3, 1)']), opacity: over(100) },
    { id: 'sun', kind: 'shape', name: 'Sun', x: 520, w: 240, h: 240, from: 0, to: LENGTH, y: over(300, [0.2, 520, 'linear'], [2.4, 300, 'cubic-bezier(0.33, 0, 0.2, 1)']), opacity: over(100, [0.2, 0, 'linear'], [1, 100, 'out']) },
  ],
};

export const valueOf = (one: Over, t: number): number => (one.keys.length ? valueAt({ id: 'value', keys: one.keys }, t) : one.still);

/** Two moments closer than half a frame are one. */
export const keyAt = (one: Over, t: number): Key | undefined => one.keys.find((key) => Math.abs(key.t - t) < 0.5 / FPS);

/** A new key, named by its moment, so that it is the same one in every input of a gesture. */
function withKey(one: Over, t: number, v: number): Over {
  let id = `at-${t.toFixed(3)}`;
  while (one.keys.some((key) => key.id === id)) id += '+';
  return { ...one, keys: [...one.keys, { id, t, v, ease: 'in-out' }].toSorted((a, b) => a.t - b.t) };
}

/** A value set at a moment: a key there moves, between keys one is added, and with none it is the value itself. */
export function setAt(one: Over, t: number, v: number): Over {
  if (!one.keys.length) return { ...one, still: v };
  const here = keyAt(one, t);
  if (here) return { ...one, keys: one.keys.map((key) => (key === here ? { ...key, v } : key)) };
  return withKey(one, t, v);
}

/** The diamond: a key put here with the value it has, or taken away. The last one leaves its value behind. */
export function toggleKey(one: Over, t: number): Over {
  const here = keyAt(one, t);
  if (here) return { still: here.v, keys: one.keys.filter((key) => key !== here) };
  return withKey(one, t, valueOf(one, t));
}

export const changed = (doc: Doc, id: string, change: (layer: Layer) => Layer): Doc => ({ layers: doc.layers.map((one) => (one.id === id ? change(one) : one)) });

export type State = {
  doc: Doc;
  /** The moment the picture shows, and where the playhead rests. */
  time: number;
  rest: number;
  playing: boolean;
  /** The layer in hand, and what is chosen on the timeline: its bar, or keys. */
  layer: string | null;
  picks: readonly string[];
  open: readonly string[];
  /** The layer whose name is being typed. */
  naming: string | null;
};

/** One editor. The page has one; the tests make their own. */
export function createEditor() {
  const first: State = { doc: START, time: 1.6, rest: 1.6, playing: false, layer: 'sun', picks: ['sun'], open: ['sun'], naming: null };
  let state = first;
  const heard = new Set<() => void>();
  const set = (some: Partial<State>): void => {
    state = { ...state, ...some };
    for (const one of [...heard]) one();
  };
  const clock = createClock({ length: LENGTH, fps: FPS, loop: true, at: first.time });
  clock.listen((time) => void (state.playing && set({ time })));
  clock.onStop((time) => set({ time, rest: time, playing: false }));

  /** The document as it was before the hand came: every input is drawn from it, and one step goes back to it. */
  let before: Doc | null = null;
  const record: { step?: (step: Step) => unknown } = {};

  return {
    first,
    now: (): State => state,
    listen(run: () => void): () => void {
      heard.add(run);
      return () => void heard.delete(run);
    },
    set,
    clock,
    /** Whoever keeps the history: `useHistory`, beside the picture. */
    record,
    choose: (id: string | null): void => set({ layer: id, picks: id ? [id] : [], open: id ? [id] : state.open }),
    /** An input: drawn, and nothing more. */
    draw(change: (doc: Doc) => Doc): void {
      before ??= state.doc;
      set({ doc: change(before) });
    },
    /** A commit: one step to undo. */
    keep(label: string, gesture: string, change: (doc: Doc) => Doc): void {
      const from = before ?? state.doc;
      const to = change(from);
      before = null;
      set({ doc: to });
      record.step?.({ label, gesture, undo: () => set({ doc: from }), redo: () => set({ doc: to }) });
    },
    /** Esc: as it was. */
    putBack(): void {
      if (before) set({ doc: before });
      before = null;
    },
    seek(time: number, rest = true): void {
      if (state.playing) clock.pause();
      clock.seek(time);
      set(rest ? { time, rest: time } : { time });
    },
    play(on: boolean): void {
      if (!on) return clock.pause();
      set({ playing: true });
      clock.play();
    },
  };
}
export type Editor = ReturnType<typeof createEditor>;

/** The first page's own. */
export const editor = createEditor();

/** The editor as it stands, drawn again as it changes. */
export const useEditor = (one: Editor): State => useSyncExternalStore(one.listen, one.now, () => one.first);
