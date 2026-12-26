// DialField, a number in a place of its own, rendered by React 19 over a small DOM: at a desk it is the Value of its
// props; under a finger its readout opens the Dial in a sheet with all the number has (its range, its way of being
// written, its keys, its cancel), focus going back to the readout; the name said once in that sheet; how the readout
// writes and says its number, mixed and off among them; and no float noise in what a reader hears of it (the field's,
// the readout's, the ruler's).
import { dom, key, pointer } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, createElement as h, useState } from 'react';
import type { Ease } from '../time/types.ts';
import { BezierPad } from './bezier-pad.ts';
import { DialField, type DialFieldProps } from './dial-field.ts';
import { same } from './safe-assert.test-helper.ts';
import type { Commit } from './types.ts';
import { mountTree } from './render.test-helper.ts';

const openSheet = () => dom.document.querySelector<HTMLElement>('.pu-sheet-layer:not([data-closing]) .pu-sheet');
const ruler = () => openSheet()!.querySelector<HTMLElement>('.pu-dial__ruler')!;

type Log = { commits: Commit<number>[]; cancels: number[] };

function touchField(more: Partial<DialFieldProps> = {}) {
  const log: Log = { commits: [], cancels: [] };
  const props = {
    label: 'Curve x1',
    value: 0.25,
    min: 0,
    max: 1,
    step: 0.01,
    resetValue: 0,
    onCommit: (c: Commit<number>) => log.commits.push(c),
    onCancel: (from: number) => log.cancels.push(from),
    ...more,
  } as DialFieldProps;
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
  const css = readFileSync(new URL('../styles/components/dial-field.css', import.meta.url), 'utf8');
  assert.match(css, /\.pu-dialfield__sheet \.pu-dial__label \{\s*display: none;\s*\}/);
  t.unmount();
});

test('at a desk it is the Value of the same props, and nothing round it: its letter, its look, its reason', () => {
  const desk = mountTree(h(DialField, { label: 'Width', prefix: 'W', value: 40, min: 0, max: 100, step: 1, resetValue: 0, unit: 'px', disabled: 'It follows its words', onCommit: () => {} }));
  assert.equal(desk.host.querySelector('.pu-dialfield__readout'), null);
  assert.equal(desk.q('.pu-dialfield').children.length, 1);
  assert.equal(desk.q('.pu-dialfield > .pu-value').getAttribute('data-state'), 'disabled');
  assert.match(desk.q('.pu-value').textContent!, /^W.*px/);
  assert.match(desk.q('.pu-value').textContent!, /It follows its words/);
  desk.unmount();
  const track = mountTree(h(DialField, { label: 'Opacity', look: 'track', value: 40, min: 0, max: 100, step: 1, resetValue: 100, onCommit: () => {} }));
  assert.equal(track.q('.pu-value').getAttribute('data-look'), 'track');
  track.unmount();
});

/** The readout as it is seen (its letter, its figure, its unit) and as it is said. */
async function read(more: Partial<DialFieldProps>): Promise<[string, string]> {
  const t = touchField({ label: 'Size', ...more });
  await act(async () => {});
  const all = [[...t.readout().children].map((el) => el.textContent).join('|'), t.readout().getAttribute('aria-label')!] as [string, string];
  t.unmount();
  return all;
}

test('the readout writes its number short, with the decimals it has; its unit is said in words', async () => {
  assert.deepEqual(await read({ value: 0.3, step: 0.1, prefix: 'X' }), ['X|0.3', 'Size: 0.3']);
  assert.deepEqual(await read({ value: 80, step: 1, unit: '%' }), ['80|%', 'Size: 80 percent']);
  assert.deepEqual(await read({ value: 80, step: 1, unit: 'pt' }), ['80|pt', 'Size: 80 pt'], 'a unit there is no word for');
  // Two decimals, or one more than the step has where that is more; those of `precision` where it is given.
  assert.deepEqual(await read({ value: 0.12345, step: 1 }), ['0.12', 'Size: 0.12']);
  assert.deepEqual(await read({ value: 0.12345, step: 0.001 }), ['0.1235', 'Size: 0.1235']);
  assert.deepEqual(await read({ value: 0.12345, step: 0.001, precision: 1 }), ['0.1', 'Size: 0.1']);
  assert.deepEqual(await read({ value: 1.5, step: 0.5, unit: 's', format: (n) => `${n * 2} halves` }), ['3 halves|s', 'Size: 3 halves seconds'], 'written in its own way');
  assert.deepEqual(await read({ value: Number.NaN, step: 1 }), ['–', 'Size: –']);
});

test('the readout writes in the page’s language, as the field does', async () => {
  const page = dom.document.documentElement;
  const was = page.getAttribute('lang');
  page.setAttribute('lang', 'de');
  try {
    assert.deepEqual(await read({ value: 0.25, step: 0.01 }), ['0,25', 'Size: 0,25']);
  } finally {
    if (was === null) page.removeAttribute('lang');
    else page.setAttribute('lang', was);
  }
});

test('several numbers that differ: the word on the readout, with no unit, and on the Dial until its first move', async () => {
  assert.deepEqual(await read({ mixed: true, unit: '%', prefix: 'S' }), ['S|Mixed', 'Size: Mixed']);
  const t = touchField({ mixed: true });
  await act(async () => {});
  assert.ok(t.readout().hasAttribute('data-mixed'));
  await act(async () => t.readout().click());
  assert.equal(ruler().getAttribute('aria-valuetext'), 'Mixed');
  t.unmount();
});

test('all that a Dial knows of a number goes to it: how it is written, its unit, its keys', async () => {
  const t = touchField({ value: 0.5, unit: 's', keyed: 'some', format: (n) => n.toFixed(3) });
  await act(async () => {});
  assert.equal(t.readout().getAttribute('data-keyed'), 'some');
  await act(async () => t.readout().click());
  assert.equal(ruler().getAttribute('aria-valuetext'), '0.500 seconds');
  assert.equal(openSheet()!.querySelector('.pu-dial')!.getAttribute('data-keyed'), 'some');
  t.unmount();
});

test('off, a press opens nothing; its reason is said with its name', async () => {
  for (const [disabled, why] of [[true, null], ['It follows its words', 'It follows its words']] as const) {
    const t = touchField({ disabled });
    await act(async () => {});
    await act(async () => t.readout().click());
    assert.equal(openSheet(), null);
    assert.deepEqual([t.readout().getAttribute('aria-disabled'), t.readout().getAttribute('aria-description')], ['true', why]);
    t.unmount();
  }
  const on = touchField();
  await act(async () => {});
  assert.deepEqual([on.readout().getAttribute('aria-disabled'), on.readout().getAttribute('aria-description')], [null, null]);
  on.unmount();
});

test('a number worked out with float noise is heard without it: the field, the readout and the ruler', async () => {
  const noisy = 80.00000000000001;
  assert.notEqual(String(noisy), '80');
  const desk = mountTree(h(DialField, { label: 'Out speed', value: noisy, step: 1, resetValue: 0, onCommit: () => {} }));
  const field = desk.q('input');
  assert.equal(field.getAttribute('aria-valuenow'), '80');
  desk.unmount();
  const t = touchField({ label: 'Out speed', value: 0.1 + 0.2, precision: 4 });
  await act(async () => {});
  assert.equal(t.readout().getAttribute('aria-label'), 'Out speed: 0.3');
  await act(async () => t.readout().click());
  assert.equal(ruler().getAttribute('aria-valuenow'), '0.3');
  t.unmount();
});

test('a long number is heard as whole as a Value keeps it: a moment in milliseconds, its last digit too', () => {
  const at = 1766800000123;
  for (const density of ['compact', 'touch']) {
    const t = mountTree(h('div', { 'data-density': density }, h(DialField, { label: 'Moment', value: at, step: 1, min: 0, max: 2e12, resetValue: 0, onCommit() {} })));
    const heard = t.host.querySelector('[role="spinbutton"]')?.getAttribute('aria-valuenow') ?? t.q('.pu-dialfield__readout').getAttribute('aria-label')!;
    assert.equal(heard.replace(/\D/g, ''), String(at), density);
    t.unmount();
  }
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
