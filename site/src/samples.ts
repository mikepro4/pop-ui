'use client';
// A few of POP UI's parts as they stand in a panel, to show what a density, an accent or a font does to them. They are drawn
// and not live here: each is live on its own page.
import { createElement as h, type ReactElement } from 'react';
import { Segmented, Switch, ValueRow } from '../../src/draft/index.ts';
import { Button } from '../../src/react/button.ts';

const still = (): void => undefined;

export function Samples(): ReactElement {
  return h('div', { className: 'doc-sample__rows' },
    h(ValueRow, { label: 'Size', value: 48, min: 0, max: 100, step: 1, resetValue: 48, unit: 'px', look: 'track', keyed: 'here', onInput: still, onCommit: still, onKey: still }),
    h(Segmented, { label: 'Fit', options: ['Fill', 'Fit', 'Stretch'], value: 'Fit', onCommit: still }),
    h(Switch, { label: 'Snap to guides', labelFirst: true, value: true, onCommit: still }),
    h('div', { className: 'doc-sample__acts' }, h(Button, { children: 'Cancel' }), h(Button, { tone: 'chosen', children: 'Save' })));
}
