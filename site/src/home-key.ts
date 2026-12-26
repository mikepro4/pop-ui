'use client';
// A card of the first page: a value and its keys on a timeline. The value at another moment is a key there.
import { createElement as h, useState, type ReactElement } from 'react';
import { Timeline, ValueRow } from '../../src/draft/index.ts';
import { applyMoves, type KeyMove } from '../../src/time/index.ts';
import type { Commit } from '../../src/react/types.ts';
import { FPS, keyAt, setAt, toggleKey, valueOf, type Over } from './home-store.ts';

const START: Over = { still: 0, keys: [{ id: 'low', t: 0.3, v: 10, ease: 'linear' }, { id: 'high', t: 1.5, v: 80, ease: 'in-out' }] };

export function KeyIt(): ReactElement {
  const [time, setTime] = useState(0.9);
  const [over, setOver] = useState(START);
  /** The keys as they stood when the hand came. */
  const [held, hold] = useState<Over | null>(null);
  const put = (value: number): Over => setAt(held ?? over, time, value);
  const draw = (next: Over): void => {
    if (!held) hold(over);
    setOver(next);
  };
  const keep = (next: Over): void => {
    hold(null);
    setOver(next);
  };
  const back = (): void => void (held && keep(held));
  const move = (moves: readonly KeyMove[]): Over => ({ still: over.still, keys: applyMoves([{ id: 'rise', keys: (held ?? over).keys }], moves)[0]?.keys ?? [] });
  return h('div', { className: 'home-key' },
    h('div', { className: 'home-light home-key__sky', 'aria-hidden': true }, h('span', { style: { translate: `0 ${(50 - valueOf(over, time)) * 0.8}px` } })),
    h(ValueRow, {
      label: 'Rise', look: 'track', dial: false, value: Math.round(valueOf(over, time)), min: 0, max: 100, step: 1, resetValue: 0, unit: '%',
      keyed: !over.keys.length ? 'none' : keyAt(over, time) ? 'here' : 'some',
      onKey: () => keep(toggleKey(over, time)),
      onInput: (value: number) => draw(put(value)),
      onCommit: (commit: Commit<number>) => keep(put(commit.value)),
      onCancel: back,
    }),
    h('div', { className: 'home-key__time' }, h(Timeline, {
      label: 'Two seconds', length: 2, fps: FPS, time, onTime: setTime, onTimeInput: setTime, flush: true, head: false, namesWidth: 64, cornerLength: false,
      rows: [{ kind: 'track', id: 'rise', name: 'Rise', unit: '%', keys: over.keys }],
      onKeysInput: (moves) => draw(move(moves)),
      onKeysCommit: (commit) => keep(move(commit.value)),
      onKeysCancel: back,
      children: [h(Timeline.Ruler, { key: 'ruler' }), h(Timeline.Playhead, { key: 'playhead' })],
    })));
}
