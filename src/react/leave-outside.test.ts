// A press outside a popover (or its sheet, or a modal sheet's scrim) that has a field being typed in: the field is left
// before it is taken away, as the same press leaves it in a panel, so what was typed is kept by one commit, under every
// kind of consumer. Esc still takes it back. What floats out of the popover keeps its own rules.
import { dom, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, fire, mount, rightClick, typeKey } from './render.test-helper.ts';
import { CONSUMERS, holds, inHold, judge, newProbe, typeInto, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ColourPicker } from './colour-picker.ts';
import type { LinkedColour } from './palette-context.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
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

// Between two listeners of one real event a browser runs the microtasks, and React draws there what the first of them
// asked for: a popover, and the field in it, may be gone by the time the field's own listener hears the same press. An
// event that a script sends has no such pause, so each of the document's listeners for a press is followed by one here.
const own = { add: doc.addEventListener, remove: doc.removeEventListener };
const paused = new Map<unknown, EventListener>();
before(() => {
  doc.addEventListener = function (this: Document, type: string, listener: EventListener, options?: boolean | AddEventListenerOptions) {
    if (type !== 'pointerdown') return own.add.call(doc, type, listener, options);
    const withPause = (event: Event): void => {
      listener.call(doc, event);
      flushSync(() => undefined);
    };
    paused.set(listener, withPause);
    own.add.call(doc, type, withPause, options);
  } as typeof doc.addEventListener;
  doc.removeEventListener = function (this: Document, type: string, listener: EventListener, options?: boolean | EventListenerOptions) {
    own.remove.call(doc, type, (type === 'pointerdown' && paused.get(listener)) || listener, options);
  } as typeof doc.removeEventListener;
});
after(() => {
  doc.addEventListener = own.add;
  doc.removeEventListener = own.remove;
});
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
function open(kind: Kind, consumer: Consumer, touch = false, around: (page: ReactNode) => ReactNode = (page) => page) {
  const text = kind.startsWith('TextField');
  const probe = newProbe<unknown>(consumer, text ? 'Title' : 4);
  const trigger = h('button', { type: 'button', id: 'open' });
  mount(
    inHold(
      around(h(App, { probe, children: (c) => h('div', touch ? { 'data-density': 'touch' } : null, h('p', { id: 'page' }), h(Popover, { label: 'P', defaultOpen: true, trigger, children: h('div', null, h('button', { id: 'first', type: 'button' }), h(Part, { kind, c })) })) })),
    ),
  );
  return { probe, end: text ? 'Titles' : 55, typed: text ? 'Titles' : '55' };
}
const field = () => doc.querySelector<HTMLInputElement>('[data-pu-popover] input')!;
const outside = (el: Element = doc.getElementById('page')!): void => {
  const event = new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1 });
  // The event under way, by which React knows a press from a change that can wait.
  Object.defineProperty(dom, 'event', { configurable: true, value: event });
  fire(el, event);
  Object.defineProperty(dom, 'event', { configurable: true, value: undefined });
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

test('a number typed, a provider’s menu open over it, then a press outside both: one commit, though its field was left as the menu opened', async () => {
  const registry = defineMenus({ commands: { undo: { label: 'Undo', run() {} } }, menus: { window: ['undo'] }, window: 'window' });
  for (const kind of ['Value', 'ValueRow'] as const)
    for (const consumer of CONSUMERS) {
      const { probe, end, typed } = open(kind, consumer, false, (page) => h(ContextMenuProvider, { registry, children: page }));
      act(() => field().focus());
      await typeInto(field(), typed);
      await act(async () => probe.tick());
      rightClick(field());
      assert.ok(doc.querySelector('[role="menu"]')?.contains(doc.activeElement), 'the menu has the keyboard');
      outside();
      await frame();
      assert.ok(doc.querySelector('.pu-popover') === null);
      assert.equal(probe.cancels.length, 0, `${kind}, ${consumer}`);
      holds(await judge(probe, { reference: end }), `${kind}, ${consumer}`);
      cleanup();
    }
});

test('a text’s larger field open in a popover, typed, its menu open or not: a press outside them all is one commit', async () => {
  for (const menu of [false, true]) {
    const { probe } = open('TextField in a row', 'E');
    act(() => field().focus());
    typeKey(field(), 'Enter', { shiftKey: true });
    const large = doc.querySelector<HTMLTextAreaElement>('.pu-textfield__large textarea')!;
    act(() => large.focus());
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(large), 'value')!.set!.call(large, 'Titles');
      large.dispatchEvent(new dom.Event('input', { bubbles: true }));
    });
    if (menu) {
      rightClick(large);
      assert.ok(doc.querySelector('[role="menu"]')?.contains(doc.activeElement));
    }
    outside();
    await frame();
    assert.ok(doc.querySelector('.pu-popover') === null);
    assert.equal(probe.cancels.length, 0);
    holds(await judge(probe, { reference: 'Titles' }), menu ? 'its menu open' : 'alone');
    cleanup();
  }
});

for (const held of [false, true])
  for (const kind of ['TextField', 'TextField in a row'] as const)
    test(`${kind} in a popover, typed, its own menu open, then a press outside both: one commit${held ? ', inside <HoldCommits>' : ''}`, async () => {
      for (const consumer of CONSUMERS) {
        const { probe, end, typed } = open(kind, consumer);
        act(() => field().focus());
        await typeInto(field(), typed);
        await act(async () => probe.tick());
        rightClick(field());
        assert.ok(doc.querySelector('[role="menu"]')?.contains(doc.activeElement), 'the menu has the keyboard');
        assert.equal(probe.commits.length, 0, 'and the typing goes on under it');
        outside();
        await frame();
        assert.ok(doc.querySelector('.pu-popover') === null && doc.querySelector('[role="menu"]') === null);
        assert.equal(probe.cancels.length, 0, consumer);
        holds(await judge(probe, { reference: end }), `${kind}, ${consumer}`);
        cleanup();
      }
    });

test('the same with a provider’s menu, and through a popover in a popover', async () => {
  const registry = defineMenus({ commands: { undo: { label: 'Undo', run() {} } }, menus: { window: ['undo'] }, window: 'window' });
  for (const nested of [false, true]) {
    const probe = newProbe<string>('E', 'Title');
    const Page = (): ReactNode =>
      h(App, {
        probe: probe as never,
        children: (c) => {
          const text = h(Part, { kind: 'TextField', c });
          const inner = nested ? h(Popover, { label: 'Q', defaultOpen: true, trigger: h('button', { type: 'button' }), children: text }) : text;
          return h('div', null, h('p', { id: 'page' }), h(Popover, { label: 'P', defaultOpen: true, trigger: h('button', { type: 'button' }), children: inner }));
        },
      });
    mount(h(ContextMenuProvider, { registry, children: h(Page) }));
    act(() => field().focus());
    await typeInto(field(), 'Titles');
    rightClick(field());
    assert.ok(doc.querySelector('[role="menu"]')?.contains(doc.activeElement));
    outside();
    await frame();
    assert.ok(doc.querySelector('.pu-popover') === null);
    holds(await judge(probe, { reference: 'Titles' }), nested ? 'nested' : 'a provider');
    cleanup();
  }
});

test('what was opened from inside the popover and goes with it: the field of a sheet that no press outside closes by itself, its menu open or not', async () => {
  for (const menu of [false, true]) {
    const probe = newProbe<string>('E', 'Title');
    mount(h(App, { probe: probe as never, children: (c) => h('div', null, h('p', { id: 'page' }), h(Popover, { label: 'P', defaultOpen: true, trigger: h('button', { type: 'button' }), children: h('div', null, h('button', { type: 'button' }), h(Sheet, { title: 'S', defaultDetent: 'half', children: h(Part, { kind: 'TextField', c }) })) })) }));
    const input = doc.querySelector<HTMLInputElement>('.pu-sheet input')!;
    act(() => input.focus());
    await typeInto(input, 'Titles');
    if (menu) rightClick(input);
    outside();
    await frame();
    assert.ok(doc.querySelector('.pu-popover') === null && doc.querySelector('.pu-sheet') === null);
    assert.equal(probe.cancels.length, 0);
    holds(await judge(probe, { reference: 'Titles' }), menu ? 'its menu open' : 'alone');
    cleanup();
  }
});

test('a field of the consumer’s own hears that it is left for nothing, as a press outside leaves it', () => {
  const heard: unknown[] = [];
  mount(h('div', null, h('p', { id: 'page' }), h(Popover, { label: 'P', defaultOpen: true, trigger: h('button', { type: 'button' }), children: h('input', { id: 'in', onBlur: (event: { relatedTarget: unknown }) => void heard.push(event.relatedTarget === null) }) })));
  act(() => doc.getElementById('in')!.focus());
  outside();
  assert.deepEqual(heard, [true]);
});

test('a menu opened from outside the popover is not its own: closing takes no focus into it', () => {
  const heard: string[] = [];
  mount(h('div', null, h('p', { id: 'page' }), h('input', { id: 'out', onBlur: () => void heard.push('out left') }), h(Popover, { label: 'P', defaultOpen: true, initialFocus: 'none', trigger: h('button', { type: 'button' }), children: h('input', { id: 'in', onFocus: () => void heard.push('in'), onBlur: () => void heard.push('in left') }) })));
  act(() => doc.getElementById('out')!.focus());
  outside();
  assert.deepEqual(heard, []);
  assert.equal(doc.activeElement!.id, 'out');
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
    const opener = doc.createElement('button');
    doc.body.append(opener);
    opener.focus();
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
    assert.ok(doc.activeElement === opener, `${how}: the keyboard goes back to what opened it, though the field was left first`);
    cleanup();
    opener.remove();
  }
});

test('two texts in one sheet: going from one to the other keeps the first, and so does pressing the scrim under its open menu', async () => {
  for (const [how, modal] of [['the other field', true], ['the other field', false], ['the scrim, its menu open', true]] as const) {
    const probe = newProbe<string>('E', 'Title');
    mount(h(App, { probe: probe as never, children: (c) => h(Sheet, { modal, closable: true, title: 'S', defaultDetent: 'half', children: h('div', null, h(Part, { kind: 'TextField', c }), h(TextField, { label: 'Other', defaultValue: '', onCommit: () => undefined })) }) }));
    const [first, other] = Array.from(doc.querySelectorAll<HTMLInputElement>('.pu-sheet input'));
    act(() => first!.focus());
    await typeInto(first!, 'Titles');
    if (how === 'the other field') act(() => other!.focus());
    else {
      rightClick(first!);
      assert.ok(doc.querySelector('[role="menu"]')?.contains(doc.activeElement));
      const scrim = doc.querySelector('.pu-sheet__scrim')!;
      outside(scrim);
      fire(scrim, new dom.MouseEvent('click', { bubbles: true }));
    }
    assert.deepEqual([probe.commits.map((c) => c.value), probe.cancels.length], [['Titles'], 0], `${how}, modal ${modal}`);
    cleanup();
  }
});

test('a text left for any sheet that is not a menu’s is left: one beside it, and the one its popover was opened from', async () => {
  for (const where of ['a page beside a sheet', 'another sheet', 'a popover opened from a sheet'] as const) {
    const probe = newProbe<string>('C', 'Title');
    const sheet = (children: ReactNode, name: string): ReactNode => h(Sheet, { key: name, modal: false, title: name, defaultDetent: 'half', children });
    const next = h('button', { type: 'button', id: 'next' });
    mount(
      h(App, {
        probe: probe as never,
        children: (c) => {
          const text = h(Part, { kind: 'TextField', c });
          if (where === 'a page beside a sheet') return h('div', null, text, sheet(next, 'S'));
          if (where === 'another sheet') return h('div', null, sheet(text, 'T'), sheet(next, 'S'));
          return sheet(h('div', null, h(Popover, { label: 'P', defaultOpen: true, trigger: h('button', { type: 'button' }), children: text }), next), 'S');
        },
      }),
    );
    const input = doc.querySelector<HTMLInputElement>('input')!;
    act(() => input.focus());
    await typeInto(input, 'Titles');
    act(() => doc.getElementById('next')!.focus());
    assert.deepEqual([probe.commits.map((c) => c.value), probe.cancels.length], [['Titles'], 0], where);
    cleanup();
    await frame();
    assert.deepEqual([probe.commits.length, probe.cancels.length], [1, 0], `${where}, all of it gone: nothing more`);
  }
});

test('typed, a submenu of its menu open, then a press outside them all: one commit', async () => {
  const probe = newProbe<string>('E', 'Title');
  const menu = [{ id: 'size', label: 'Size', items: [{ id: 'auto', label: 'Auto', onSelect() {} }] }];
  mount(
    h(App, {
      probe: probe as never,
      children: (c) =>
        h('div', null, h('p', { id: 'page' }), h(Popover, { label: 'P', defaultOpen: true, trigger: h('button', { type: 'button' }), children: h(ValueRow.Custom, { label: 'Name', menu, children: h(TextField, { label: 'Name', ...c } as never) }) })),
    }),
  );
  act(() => field().focus());
  await typeInto(field(), 'Titles');
  rightClick(field());
  const line = doc.querySelector<HTMLElement>('[data-pu-line="size"]')!;
  fire(line, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  act(() => line.focus());
  typeKey(line, 'ArrowRight');
  assert.equal(doc.activeElement?.closest('[data-pu-menu-level]')?.getAttribute('data-pu-menu-level'), '1', 'the submenu has the keyboard');
  outside();
  await frame();
  assert.ok(doc.querySelector('.pu-popover') === null && doc.querySelector('[role="menu"]') === null);
  assert.equal(probe.cancels.length, 0);
  holds(await judge(probe, { reference: 'Titles' }), 'a submenu open');
});

test('an application that keeps a sheet open though its scrim was pressed keeps the keyboard in it, the typing kept', async () => {
  const probe = newProbe<string>('E', 'Title');
  mount(h(App, { probe: probe as never, children: (c) => h(Sheet, { modal: true, closable: true, title: 'S', detent: 'half', onDetent: () => undefined, children: h(Part, { kind: 'TextField', c }) }) }));
  const input = doc.querySelector<HTMLInputElement>('.pu-sheet input')!;
  act(() => input.focus());
  await typeInto(input, 'Titles');
  fire(doc.querySelector('.pu-sheet__scrim')!, new dom.MouseEvent('click', { bubbles: true }));
  assert.deepEqual(probe.commits.map((c) => c.value), ['Titles']);
  assert.ok(doc.querySelector('.pu-sheet')!.contains(doc.activeElement), 'the page round it is inert: the keyboard is not left on nothing');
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
