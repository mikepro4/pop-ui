// A press outside a popover (or its sheet, or a modal sheet's scrim) that has a field being typed in: the field is left
// before it is taken away, as the same press leaves it in a panel, so what was typed is kept by one commit, under every
// kind of consumer. Esc still takes it back. What floats out of the popover keeps its own rules.
import { dom, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, fire, mount, typeKey } from './render.test-helper.ts';
import { CONSUMERS, holds, inHold, judge, newProbe, typeInto, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { ColourPicker } from './colour-picker.ts';
import type { LinkedColour } from './palette-context.ts';
import { Popover } from './popover.ts';
import { Select } from './select.ts';
import { Sheet } from './sheet.ts';
import { TextField } from './text-field.ts';
import { Value } from './value.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
beforeEach((t) => {
  within.held = /inside <HoldCommits>/.test(t.name);
});
afterEach(cleanup);

const doc = dom.document;
type Kind = 'Value' | 'ValueRow' | 'TextField' | 'TextField in a row';
const NUMBER = { label: 'Width', step: 1, resetValue: 0, min: 0, max: 999 } as const;

/** The application stands outside what closes, its history with it. */
function App(props: { probe: Probe<unknown>; children: (c: Record<string, unknown>) => ReactNode }): ReactNode {
  return props.children(useConsumer(props.probe) as never as Record<string, unknown>);
}
function Part(props: { kind: Kind; c: Record<string, unknown> }): ReactNode {
  const { c } = props;
  if (props.kind === 'Value') return h(Value, { ...NUMBER, ...c } as never);
  if (props.kind === 'ValueRow') return h(ValueRow, { ...NUMBER, ...c } as never);
  const text = h(TextField, { label: 'Name', ...c } as never);
  return props.kind === 'TextField' ? text : h(ValueRow.Custom, { label: 'Name', children: text });
}
function open(kind: Kind, consumer: Consumer, touch = false) {
  const text = kind.startsWith('TextField');
  const probe = newProbe<unknown>(consumer, text ? 'Title' : 4);
  const trigger = h('button', { type: 'button', id: 'open' });
  mount(
    inHold(
      h(App, { probe, children: (c) => h('div', touch ? { 'data-density': 'touch' } : null, h('p', { id: 'page' }), h(Popover, { label: 'P', defaultOpen: true, trigger, children: h('div', null, h('button', { id: 'first', type: 'button' }), h(Part, { kind, c })) })) }),
    ),
  );
  return { probe, end: text ? 'Titles' : 55, typed: text ? 'Titles' : '55' };
}
const field = () => doc.querySelector<HTMLInputElement>('[data-pu-popover] input')!;
const outside = (el: Element = doc.getElementById('page')!): void => {
  fire(el, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1 }));
};

for (const held of [false, true])
  for (const kind of ['Value', 'ValueRow', 'TextField', 'TextField in a row'] as const)
    test(`${kind} in a popover, typed, then a press outside: one commit, whatever the application does${held ? ', inside <HoldCommits>' : ''}`, async () => {
      for (const consumer of CONSUMERS) {
        const { probe, end, typed } = open(kind, consumer);
        act(() => field().focus());
        await typeInto(field(), typed);
        await act(async () => probe.tick());
        outside();
        await frame();
        assert.ok(doc.querySelector('.pu-popover') === null, 'it closes');
        assert.deepEqual(probe.commits.map((c) => c.value), [end], `${consumer}: what was typed`);
        assert.equal(probe.cancels.length, 0, consumer);
        holds(await judge(probe, { reference: end }), `${kind}, ${consumer}`);
        cleanup();
      }
    });

test('Esc takes the typing back and leaves the popover; nothing typed, a press outside sends nothing', async () => {
  for (const kind of ['ValueRow', 'TextField'] as const) {
    const { probe, typed } = open(kind, 'E');
    act(() => field().focus());
    await typeInto(field(), typed);
    typeKey(field(), 'Escape');
    assert.equal(probe.commits.length, 0, kind);
    outside();
    await frame();
    assert.equal(probe.commits.length, 0, kind);
    assert.ok(doc.querySelector('.pu-popover') === null);
    cleanup();
  }
});

test('under a finger, the popover’s sheet: a press outside keeps the typing too', async () => {
  const { probe, typed } = open('TextField', 'E', true);
  assert.ok(doc.querySelector('.pu-sheet'));
  act(() => field().focus());
  await typeInto(field(), typed);
  outside();
  assert.deepEqual(probe.commits.map((c) => c.value), ['Titles']);
});

test('a popover whose sheet stays while the page is touched: a press outside neither closes it nor takes the keyboard from its field', async () => {
  const probe = newProbe<string>('E', 'Title');
  mount(h(App, { probe: probe as never, children: (c) => h('div', { 'data-density': 'touch' }, h('p', { id: 'page' }), h(Popover, { label: 'P', defaultOpen: true, stays: true, trigger: h('button', { type: 'button' }), children: h(Part, { kind: 'TextField', c }) })) }));
  act(() => field().focus());
  await typeInto(field(), 'Titles');
  outside();
  await frame();
  assert.ok(doc.querySelector('.pu-sheet'));
  assert.ok(doc.activeElement === field(), 'where it goes is the press’s own matter');
  assert.deepEqual([probe.commits.length, probe.cancels.length], [0, 0]);
});

test('a ColourPicker: the code typed is kept once by a press outside, though the picker leaves its field too', async () => {
  const kept: unknown[] = [];
  const Page = (): ReactNode => {
    const [open, setOpen] = useState(true);
    const [value, setValue] = useState<LinkedColour>({ value: '#112233' });
    const at = useRef<HTMLButtonElement | null>(null);
    return h('div', null, h('p', { id: 'page' }), h('button', { type: 'button', ref: at }), h(ColourPicker, { value, open, onOpenChange: setOpen, anchor: at, onCommit: (c) => (kept.push(c.value), setValue(c.value)) }));
  };
  mount(h(Page));
  const code = doc.querySelector<HTMLInputElement>('.pu-popover input[type="text"], .pu-popover input:not([type])')!;
  act(() => code.focus());
  await typeInto(code, '#ff0000');
  outside();
  await frame();
  assert.ok(doc.querySelector('.pu-popover') === null);
  assert.equal(kept.length, 1);
});

test('a modal sheet: its scrim, its Done and a pull that closes it keep the typing', async () => {
  for (const [how, want] of [['.pu-sheet__scrim', ['Titles']], ['.pu-sheet__done', ['Titles']], ['.pu-sheet__grab', ['Titles']]] as const) {
    const probe = newProbe<string>('E', 'Title');
    const Page = (): ReactNode => {
      const [at, setAt] = useState<'half' | 'closed'>('half');
      return h(App, { probe: probe as never, children: (c) => h(Sheet, { modal: true, closable: true, title: 'S', detent: at, onDetent: (d) => setAt(d === 'closed' ? 'closed' : 'half'), children: h(Part, { kind: 'TextField', c }) }) });
    };
    mount(h(Page));
    const input = doc.querySelector<HTMLInputElement>('.pu-sheet input')!;
    act(() => input.focus());
    await typeInto(input, 'Titles');
    const on = doc.querySelector(how)!;
    if (how === '.pu-sheet__grab') {
      await act(async () => pointer(on, 'pointerdown', 200, { y: 100, pointerType: 'touch', pointerId: 7 }));
      for (const y of [200, 400, 700]) {
        await act(async () => pointer(on, 'pointermove', 200, { y, pointerType: 'touch', pointerId: 7 }));
        await frame();
      }
      await act(async () => pointer(on, 'pointerup', 200, { y: 700, pointerType: 'touch', pointerId: 7, buttons: 0 }));
    } else fire(on, new dom.MouseEvent('click', { bubbles: true }));
    assert.deepEqual(probe.commits.map((c) => c.value), want, how);
    assert.equal(probe.cancels.length, 0);
    cleanup();
  }
});

test('a Select open inside: a press outside both is the list’s cancel, once, and no commit', async () => {
  const heard: string[] = [];
  const Page = (): ReactNode =>
    h('div', null, h('p', { id: 'page' }), h(Popover, { label: 'P', defaultOpen: true, trigger: h('button', { type: 'button' }), children: h(Select<string>, { label: 'Fit', value: 'a', options: ['a', 'b'].map((value) => ({ value, label: value })), onInput: (v: string | null) => void heard.push(`input ${v}`), onCommit: () => void heard.push('commit'), onCancel: (v: string | null) => void heard.push(`cancel ${v}`) }) }));
  mount(h(Page));
  const combo = doc.querySelector<HTMLElement>('[role="combobox"]')!;
  act(() => combo.focus());
  typeKey(combo, 'ArrowDown');
  typeKey(doc.activeElement!, 'ArrowDown');
  await frame();
  await frame();
  outside();
  await frame();
  assert.ok(doc.querySelector('.pu-popover') === null && doc.querySelector('.pu-select__list') === null);
  assert.deepEqual(heard, ['input b', 'cancel a']);
});
