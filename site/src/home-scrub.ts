'use client';
// A card of the first page: one value under a hand, and what it tells the application, counted.
import { createElement as h, useState, type ReactElement } from 'react';
import { ValueRow } from '../../src/draft/index.ts';
import type { Commit } from '../../src/react/types.ts';

const count = (n: number, one: string, many: string): ReactElement => h('div', null, h('dd', null, n), h('dt', null, n === 1 ? one : many));

export function Scrub(): ReactElement {
  const [glow, setGlow] = useState(36);
  const [told, setTold] = useState({ inputs: 0, commits: 0 });
  const row = h(ValueRow, {
    label: 'Glow', look: 'track', dial: false, value: glow, min: 0, max: 100, step: 1, resetValue: 36, unit: 'px',
    onInput: (value: number) => {
      setGlow(value);
      setTold((was) => ({ ...was, inputs: was.inputs + 1 }));
    },
    onCommit: (commit: Commit<number>) => {
      setGlow(commit.value);
      setTold((was) => ({ ...was, commits: was.commits + 1 }));
    },
    onCancel: setGlow,
  });
  return h('div', { className: 'home-scrub' },
    h('div', { className: 'home-light', 'aria-hidden': true }, h('span', { style: { boxShadow: `0 0 ${glow * 0.7}px ${glow * 0.22}px rgb(255 190 120 / ${0.1 + glow * 0.005})` } })),
    h('dl', { className: 'home-counts' }, count(told.inputs, 'input', 'inputs'), count(told.commits, 'commit', 'commits')),
    row);
}
