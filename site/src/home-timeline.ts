'use client';
// The lower half of the first page's instrument: the layers as bars, the two keyed values of the one in hand as tracks, the
// playhead and Play. The heaviest part of the package, and so an island of its own (home-client.ts).
import { createElement as h, type ReactElement } from 'react';
import { Timeline, type BarSpan, type TimelineRow } from '../../src/react/index.ts';
import { applyMoves, type KeyMove } from '../../src/time/index.ts';
import { changed, editor, FPS, LENGTH, useEditor, type Doc, type Editor, type Keyed } from './home-store.ts';

const HUES = { text: 2, image: 3, shape: 7 } as const;
const VALUES = [['y', 'Y', 'px'], ['opacity', 'Opacity', '%']] as const;
/** A value as its track says it: in whole numbers, as the panel does. */
export const saidOf = (v: number, unit: string): string => `${Math.round(v)}${unit}`;

const rowsOf = (doc: Doc, open: readonly string[]): TimelineRow[] =>
  doc.layers.flatMap((one): TimelineRow[] => {
    const opened = open.includes(one.id);
    const bar: TimelineRow = { kind: 'bar', id: one.id, name: one.name, from: one.from, to: one.to, open: opened, hue: HUES[one.kind], locked: !!one.locked, hidden: !!one.hidden };
    return opened ? [bar, ...VALUES.map(([key, name, unit]): TimelineRow => ({ kind: 'track', id: `${one.id}:${key}`, name, unit, format: (v) => saidOf(v, unit), depth: 1, hue: HUES[one.kind], keys: one[key].keys }))] : [bar];
  });

/** Keys as a gesture leaves them, on whichever layers they are. */
const keysMoved = (doc: Doc, moves: readonly KeyMove[]): Doc => ({
  layers: doc.layers.map((one) => {
    const mine = moves.filter((move) => move.row.startsWith(`${one.id}:`));
    if (!mine.length) return one;
    const after = applyMoves(VALUES.map(([key]) => ({ id: `${one.id}:${key}`, keys: one[key].keys })), mine);
    const over = (key: Keyed) => ({ ...one[key], keys: after.find((track) => track.id === `${one.id}:${key}`)?.keys ?? [] });
    return { ...one, y: over('y'), opacity: over('opacity') };
  }),
});

/** A bar as a hand leaves it. Moved whole, it takes its keys along. */
const barMoved = (doc: Doc, { row, from, to, edge }: BarSpan): Doc =>
  changed(doc, row, (one) => {
    const by = edge === 'move' ? from - one.from : 0;
    const along = (key: Keyed) => ({ ...one[key], keys: one[key].keys.map((each) => ({ ...each, t: Math.min(LENGTH, Math.max(0, each.t + by)) })) });
    return { ...one, from, to, ...(by ? { y: along('y'), opacity: along('opacity') } : {}) };
  });

export function EditorTime({ one = editor }: { one?: Editor }): ReactElement {
  const { doc, rest, playing, picks, open } = useEditor(one);
  return h(Timeline, {
    length: LENGTH, fps: FPS, clock: one.clock, time: rest, flush: true, foldButton: false, namesWidth: 208,
    rows: rowsOf(doc, open), selected: picks,
    onTime: (t: number) => one.seek(t),
    onTimeInput: (t: number) => one.seek(t, false),
    onSelect: (ids: string[]) => {
      const layer = ids.map((id) => doc.layers.find((one) => one.id === id)).find((one) => one)?.id;
      one.set(layer ? { picks: ids, layer, open: [layer] } : { picks: ids });
    },
    onOpen: (row: string, on: boolean) => one.set({ open: on ? [...open, row] : open.filter((id) => id !== row) }),
    onKeysInput: (moves: readonly KeyMove[]) => one.draw((doc) => keysMoved(doc, moves)),
    onKeysCommit: (commit) => one.keep(commit.label, commit.gesture, (doc) => keysMoved(doc, commit.value)),
    onKeysCancel: one.putBack,
    onBarInput: (bar: BarSpan) => one.draw((doc) => barMoved(doc, bar)),
    onBarCommit: (commit) => one.keep(commit.label, commit.gesture, (doc) => barMoved(doc, commit.value)),
    onBarCancel: one.putBack,
    children: [
      h(Timeline.Ruler, { key: 'ruler' }),
      h(Timeline.Playhead, { key: 'playhead' }),
      h(Timeline.Transport, { key: 'transport', playing, onPlay: one.play }),
    ],
  } satisfies Parameters<typeof Timeline>[0]);
}
