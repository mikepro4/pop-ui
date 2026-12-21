// DialField, the easing parts' number, rendered by React 19 over a small DOM: under a finger its readout opens the
// Dial in a sheet with the number's range and its cancel, focus going back to the readout; the name said once in that
// sheet; and no float noise in what a reader hears of a number (the field's, the readout's, the ruler's).
import { dom, key, pointer } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, createElement as h, useState } from 'react';
import type { Ease } from '../time/types.ts';
import { BezierPad } from './bezier-pad.ts';
import { DialField } from './dial-field.ts';
import { same } from './safe-assert.test-helper.ts';
import type { Commit } from './types.ts';
import type { ValueProps } from './value.ts';
import { mountTree } from './render.test-helper.ts';

const openSheet = () => dom.document.querySelector<HTMLElement>('.pu-sheet-layer:not([data-closing]) .pu-sheet');
const ruler = () => openSheet()!.querySelector<HTMLElement>('.pu-dial__ruler')!;

type Log = { commits: Commit<number>[]; cancels: number[] };

function touchField(more: Partial<ValueProps> = {}) {
  const log: Log = { commits: [], cancels: [] };
  const props: ValueProps = {
    label: 'Curve x1',
    value: 0.25,
    min: 0,
    max: 1,
    step: 0.01,
    resetValue: 0,
    onCommit: (c) => log.commits.push(c),
    onCancel: (from) => log.cancels.push(from),
    ...more,
  };
  const t = mountTree(h('div', { 'data-density': 'touch' }, h('button', { type: 'button', className: 'before' }, 'Before'), h(DialField, props)));
  return { log, ...t, readout: () => t.q('.pu-dialfield__readout') };
}

test('under a finger the readout opens the Dial with the number’s own range', async () => {
  const t = touchField({ min: -4, max: 4 });
  await act(async () => {});
  await act(async () => t.readout().click());
  assert.ok(openSheet(), 'the sheet');
  assert.equal(ruler().getAttribute('aria-valuemin'), '-4');
  assert.equal(ruler().getAttribute('aria-valuemax'), '4');
  t.unmount();
});

test('Esc during a turn of the Dial cancels it through the number’s own onCancel, nothing committed', async () => {
  const t = touchField();
  await act(async () => {});
  await act(async () => t.readout().click());
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  await act(async () => pointer(ruler(), 'pointermove', 440));
  await act(async () => key(ruler(), 'keydown', 'Escape'));
  assert.deepEqual(t.log.cancels, [0.25]);
  assert.equal(t.log.commits.length, 0);
  t.unmount();
});

test('the readout takes focus before the sheet opens, so closing the sheet gives focus back to it', async () => {
  const t = touchField();
  await act(async () => {});
  const before = t.q<HTMLButtonElement>('.before');
  await act(async () => before.focus());
  // A tap does not focus a button in every browser: the readout must take focus itself.
  await act(async () => t.readout().click());
  assert.ok(openSheet()!.contains(dom.document.activeElement), 'focus in the sheet');
  await act(async () => (openSheet()!.querySelector('.pu-sheet__done') as HTMLElement).click());
  assert.ok(openSheet() === null, 'closed');
  same(dom.document.activeElement, t.readout(), 'focus back on the readout');
  t.unmount();
});

test('the Dial’s sheet says the number’s name once: its title; the Dial’s own name is hidden there', async () => {
  const t = touchField();
  await act(async () => {});
  await act(async () => t.readout().click());
  const sheet = openSheet()!;
  assert.ok(sheet.classList.contains('pu-dialfield__sheet'));
  assert.equal(sheet.querySelector('.pu-sheet__title')!.textContent, 'Curve x1');
  assert.equal(sheet.getAttribute('aria-label'), 'Curve x1', 'the dialog is named by it');
  const css = readFileSync(new URL('../styles/components/bezier-pad.css', import.meta.url), 'utf8');
  assert.match(css, /\.pu-dialfield__sheet \.pu-dial__label \{\s*display: none;\s*\}/);
  t.unmount();
});

test('a number worked out with float noise is heard without it: the field, the readout and the ruler', async () => {
  const noisy = 80.00000000000001;
  assert.notEqual(String(noisy), '80');
  const desk = mountTree(h(DialField, { label: 'Out speed', value: noisy, step: 1, resetValue: 0, onCommit: () => {} }));
  const field = desk.q('input');
  assert.equal(field.getAttribute('aria-valuenow'), '80');
  desk.unmount();
  const t = touchField({ label: 'Out speed', value: 0.1 + 0.2, min: undefined, max: undefined, precision: 4 });
  await act(async () => {});
  assert.equal(t.readout().getAttribute('aria-label'), 'Out speed: 0.3');
  await act(async () => t.readout().click());
  assert.equal(ruler().getAttribute('aria-valuenow'), '0.3');
  t.unmount();
});

test('the pad’s numbers, given a curve spelled with float noise, are heard without it', async () => {
  function Pad() {
    const [ease, setEase] = useState<Ease>('cubic-bezier(0.30000000000000004, 0.1, 0.25, 1)');
    return h(BezierPad, { ease, onCommit: (c: Commit<Ease>) => setEase(c.value) });
  }
  const t = mountTree(h(Pad));
  const first = t.q('.pu-bezierpad__numbers input');
  assert.equal(first.getAttribute('aria-valuenow'), '0.3');
  assert.ok(!/0000000|9999999/.test(first.getAttribute('aria-valuetext') ?? ''), first.getAttribute('aria-valuetext') ?? '');
  t.unmount();
});
