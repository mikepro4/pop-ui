// keepEdits, by which an application that is about to act by itself asks for what a person has done and nothing has ended
// yet: what is typed, and what a Dial goes on with. Where it may be called, what it does where it may not, and what it
// leaves alone. (Which thing a number goes to, on each kind of page, is dial-another-thing.test.ts and dial-goes-on.test.ts.)
import { dom, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, fire, mount } from './render.test-helper.ts';
import { pressWhere } from './press-where.test-helper.ts';
import { after, afterEach, before, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Window } from 'happy-dom';
import { Dial, STEP_RUN_MS } from './dial.ts';
import { keepEdits } from './index.ts';
import { TextField } from './text-field.ts';
import type { Commit } from './types.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
before(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
after(() => mock.timers.reset());
beforeEach(() => {
  told = [];
});
afterEach(cleanup);

/** Time passing on the file's clock: a frame every 16 ms, and the timers due in that time. */
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    await frame();
    await act(async () => mock.timers.tick(Math.min(16, left)));
  }
}
const LATER = STEP_RUN_MS + 100;
const doc = dom.document;
const $ = <E extends Element = HTMLElement>(selector: string): E => doc.querySelector<E>(selector)!;
const running = (): boolean => doc.querySelector('.pu-dial[data-running]') !== null;
const shown = (): string => $('.pu-dial__number').textContent;

/** All that the application hears: 'in 51', 'kept 50 to 61', 'back to 50'. */
let told: string[] = [];
const ends = (): string[] => told.filter((one) => !one.startsWith('in'));
/** The number the page has, and one Dial for it. `also` is done with every input, once the page has it. */
let value = 0;
function Glow({ also }: { also?: (v: number) => void }): ReactNode {
  const [glow, setGlow] = useState(50);
  value = glow;
  return h(Dial, {
    label: 'Glow',
    step: 1,
    min: 0,
    max: 100,
    resetValue: 0,
    value: glow,
    onInput: (v: number) => {
      told.push(`in ${v}`);
      setGlow(v);
      also?.(v);
    },
    onCommit: (c: Commit<number>) => {
      told.push(`kept ${c.from} to ${c.value}`);
      setGlow(c.value);
    },
    onCancel: (from: number) => {
      told.push(`back to ${from}`);
      setGlow(from);
    },
  });
}
const onPhone = (...children: ReactNode[]): ReactNode => h('div', { 'data-density': 'touch' }, ...children);

const FINGER = { pointerType: 'touch', pointerId: 2 };
async function drag(): Promise<void> {
  const ruler = $('.pu-dial__ruler');
  await act(async () => pointer(ruler, 'pointerdown', 600, FINGER));
  for (const x of [590, 570, 550, 530]) {
    await act(async () => pointer(ruler, 'pointermove', x, FINGER));
    await frame();
  }
}
const lift = (): Promise<void> => act(async () => pointer($('.pu-dial__ruler'), 'pointerup', 530, { ...FINGER, buttons: 0 })) as Promise<void>;
const GOES_ON: Readonly<Record<string, () => Promise<void>>> = {
  'a flick': async () => {
    await drag();
    await lift();
  },
  'plus pressed twice': async () => {
    for (let i = 0; i < 2; i += 1) pressWhere(doc.querySelectorAll('.pu-dial__step')[1]!, 'touch');
  },
};

/** Letters typed in a field, as React hears them. `building`: by an input method, still at the word. */
function type(field: HTMLInputElement, text: string, building = false): void {
  const input = new dom.InputEvent('input', { bubbles: true });
  Object.defineProperty(input, 'isComposing', { value: building });
  act(() => {
    if (doc.activeElement !== field) field.focus();
    Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!.call(field, text);
    field.dispatchEvent(input);
  });
}
function Typed(): ReactNode {
  const [blur, setBlur] = useState(4);
  const [name, setName] = useState('Sky');
  const note = <T,>(set: (v: T) => void) => (c: Commit<T>): void => {
    told.push(`kept ${String(c.from)} to ${String(c.value)}`);
    set(c.value);
  };
  return h('div', { id: 'typed' }, h(ValueRow, { label: 'Blur', step: 1, resetValue: 0, value: blur, onCommit: note(setBlur) }), h(TextField, { label: 'Name', value: name, onCommit: note(setName) } as never));
}
const number = (): HTMLInputElement => $('#typed .pu-value input');

// ----------------------------------------------------------------------------------------------------- what it keeps

test('what is typed and what a Dial goes on with are kept, each as one commit, told and drawn by the time it returns', async () => {
  for (const [what, goOn] of Object.entries(GOES_ON)) {
    mount(h('div', null, onPhone(h(Glow)), h(Typed)));
    await wait(32);
    type(number(), '9');
    // The number typed is kept by the finger that lands on the Dial. So it is typed again.
    await goOn();
    type(number(), '12');
    await wait(32);
    const stands = shown();
    const before = told.length;
    act(() => {
      keepEdits(doc);
      assert.deepEqual([value, shown(), running(), number().value], [Number(stands), stands, false, '12'], `${what}: as it returns`);
    });
    assert.deepEqual(told.slice(before).sort(), [`kept 50 to ${stands}`, 'kept 9 to 12'], what);
    act(() => keepEdits(doc));
    await wait(LATER);
    act(() => number().blur());
    assert.equal(told.length, before + 2, `${what}: and once`);
    cleanup();
    told = [];
  }
});

test('with nothing going on, asked twice, or with no page to ask in (a server, a document of no window): nothing', async () => {
  mount(h('div', null, onPhone(h(Glow)), h(Typed)));
  await wait(32);
  act(() => number().focus());
  keepEdits();
  keepEdits();
  await GOES_ON['plus pressed twice']!();
  keepEdits({ defaultView: null } as Document);
  const here = Object.getOwnPropertyDescriptor(globalThis, 'document')!;
  delete (globalThis as { document?: Document }).document;
  try {
    assert.equal(typeof document, 'undefined');
    keepEdits();
  } finally {
    Object.defineProperty(globalThis, 'document', here);
  }
  assert.deepEqual(ends(), []);
  act(() => keepEdits());
  assert.deepEqual(ends(), ['kept 50 to 52'], 'and with one it is the page’s own');
});

test('it asks in the one page it is given: a window of the page’s own, beside it, has its own', async () => {
  const other = new Window() as unknown as typeof dom;
  const inside = other.document;
  mount(h('div', null, onPhone(h(Glow)), createPortal(h(Typed), inside.body)));
  await wait(32);
  await GOES_ON['plus pressed twice']!();
  const field = inside.querySelector<HTMLInputElement>('#typed .pu-value input')!;
  act(() => {
    field.focus();
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, '9');
    field.dispatchEvent(new other.InputEvent('input', { bubbles: true }));
  });
  assert.deepEqual(ends(), []);
  act(() => keepEdits(inside));
  assert.deepEqual(ends(), ['kept 4 to 9']);
  act(() => keepEdits(doc));
  assert.deepEqual(ends(), ['kept 4 to 9', 'kept 50 to 52']);
});

test('what a hand still holds goes on, and a word an input method is building is kept as it ends', async () => {
  mount(h('div', null, onPhone(h(Glow)), h(Typed)));
  await wait(32);
  await drag();
  act(() => keepEdits(doc));
  assert.deepEqual([ends(), $('.pu-dial__ruler').hasAttribute('data-dragging')], [[], true]);
  await act(async () => pointer($('.pu-dial__ruler'), 'pointermove', 526, FINGER));
  // A finger that rests before it lifts leaves nothing running.
  for (let i = 0; i < 10; i += 1) {
    await act(async () => pointer($('.pu-dial__ruler'), 'pointermove', 526, FINGER));
    await frame();
  }
  await lift();
  assert.deepEqual(ends(), [`kept 50 to ${shown()}`]);

  told = [];
  type(number(), '9', true);
  act(() => keepEdits(doc));
  assert.deepEqual(told, []);
  fire(number(), new dom.CompositionEvent('compositionend', { bubbles: true }));
  assert.deepEqual(told, ['kept 4 to 9']);
});

test('a Dial waits for no word: thrown while an input method is still at one in a field, it is kept as it is asked, and the word as it ends', async () => {
  mount(h('div', null, onPhone(h(Glow)), h(Typed)));
  await wait(32);
  type(number(), '9', true);
  // A finger's drag leaves the keyboard, and the word, where they are.
  await GOES_ON['a flick']!();
  await wait(32);
  const stands = shown();
  assert.deepEqual([ends(), running()], [[], true]);
  act(() => keepEdits(doc));
  assert.deepEqual([ends(), running()], [[`kept 50 to ${stands}`], false], 'as it returns');
  fire(number(), new dom.CompositionEvent('compositionend', { bubbles: true }));
  assert.deepEqual(ends(), [`kept 50 to ${stands}`, 'kept 4 to 9'], 'as the word ends');
});

// ----------------------------------------------------------------------------------------------- where it is called

/** Runs `act`, and gives what React said against it. */
function complaints(act: () => void): string[] {
  const was = console.error;
  const said: string[] = [];
  console.error = (first: unknown) => void said.push(String(first).split('.')[0]!);
  try {
    act();
  } finally {
    console.error = was;
  }
  return said;
}

test('in a handler of React’s it is drawn as it returns, and React says nothing against it', async () => {
  for (const [what, goOn] of Object.entries(GOES_ON)) {
    let read = '';
    const Page = (): ReactNode => onPhone(h(Glow), h('button', { type: 'button', id: 'next', onClick: () => (keepEdits(doc), (read = `${value} ${shown()}`)) }, 'Next'));
    mount(h(Page));
    await wait(32);
    await goOn();
    await wait(32);
    const stands = shown();
    // A click that no press made: a press has the Dial keep it by itself.
    const said = complaints(() => fire($('#next'), new dom.MouseEvent('click', { bubbles: true, detail: 0 })));
    assert.deepEqual([read, ends(), said], [`${stands} ${stands}`, [`kept 50 to ${stands}`], []], what);
    cleanup();
    told = [];
  }
});

test('in an effect or a render, where React cannot draw: told at once all the same, drawn when that is over, and React says so', async () => {
  const WHERE: Readonly<Record<string, (asks: () => void, n: number) => void>> = {
    'an effect': (asks, n) => useEffect(() => void (n && asks()), [n]),
    'a layout effect': (asks, n) => useLayoutEffect(() => void (n && asks()), [n]),
    'a render': (asks, n) => void (n && asks()),
  };
  for (const [where, at] of Object.entries(WHERE))
    for (const [what, goOn] of Object.entries(GOES_ON)) {
      const on = `${what}, in ${where}`;
      let turn!: (n: number) => void;
      let heard: string[] = [];
      const Asks = ({ n }: { n: number }): null => {
        at(() => (keepEdits(doc), (heard = ends())), n);
        return null;
      };
      const Page = (): ReactNode => {
        const [n, setN] = useState(0);
        turn = setN;
        return onPhone(h(Asks, { n }), h(Glow));
      };
      mount(h(Page));
      await wait(32);
      await goOn();
      await wait(32);
      const stands = shown();
      const said = complaints(() => act(() => turn(1)));
      assert.deepEqual(heard, [`kept 50 to ${stands}`], on);
      assert.ok(said.some((one) => one.startsWith('flushSync was called from inside a lifecycle method')), `${on}: ${said.join()}`);
      assert.deepEqual([value, shown(), running()], [Number(stands), stands, false], on);
      await wait(LATER);
      assert.equal(ends().length, 1, on);
      cleanup();
      told = [];
    }
});

test('a page that asks with every number it hears, or that takes the Dial away as it hears one: nothing breaks, and one commit at most for each', async () => {
  for (const [what, goOn] of Object.entries(GOES_ON)) {
    mount(onPhone(h(Glow, { also: () => keepEdits(doc) })));
    await goOn();
    await wait(LATER);
    // Asked under the finger nothing has ended yet; asked as the scale runs, it stands there. Each press on plus is one.
    assert.deepEqual([ends(), running()], [what === 'a flick' ? [`kept 50 to ${value}`] : ['kept 50 to 51', 'kept 51 to 52'], false], what);
    assert.equal(told.at(-1), ends().at(-1), `${what}: and nothing after it`);
    cleanup();
    told = [];

    const Page = (): ReactNode => {
      const [there, stay] = useState(true);
      return there && onPhone(h(Glow, { also: () => (running() || !$('[data-dragging]')) && flushSync(() => stay(false)) }));
    };
    mount(h(Page));
    if (what === 'a flick') await goOn();
    else pressWhere(doc.querySelectorAll('.pu-dial__step')[1]!, 'touch');
    await wait(LATER);
    assert.ok($('.pu-dial') === null, what);
    assert.deepEqual(ends(), [], what);
    cleanup();
    told = [];
  }
});

test('a run of plus that the page has kept is over: the next one has its own time', async () => {
  mount(onPhone(h(Glow, { also: (v) => v === 51 && keepEdits(doc) })));
  const plus = (): void => pressWhere(doc.querySelectorAll('.pu-dial__step')[1]!, 'touch');
  plus();
  await wait(STEP_RUN_MS - 100);
  plus();
  await wait(200);
  assert.deepEqual(ends(), ['kept 50 to 51']);
  plus();
  await wait(LATER);
  assert.deepEqual(ends(), ['kept 50 to 51', 'kept 51 to 53']);
});

test('a page that asks as it hears a commit, or with every step typed: once each', async () => {
  const Page = (): ReactNode => {
    const [blur, setBlur] = useState(4);
    const hear = (said: string, v: number): void => {
      told.push(said);
      setBlur(v);
      keepEdits(doc);
    };
    return h('div', { id: 'typed' }, h(ValueRow, { label: 'Blur', step: 1, resetValue: 0, value: blur, onInput: (v: number) => hear(`in ${v}`, v), onCommit: (c: Commit<number>) => hear(`kept ${c.from} to ${c.value}`, c.value), onCancel: (v: number) => hear(`back to ${v}`, v) }));
  };
  mount(h(Page));
  type(number(), '9');
  act(() => keepEdits(doc));
  assert.deepEqual(told, ['kept 4 to 9']);
  for (let i = 0; i < 3; i += 1) fire(number(), new dom.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
  act(() => number().blur());
  const kept = ends().slice(1);
  assert.equal(kept.at(-1)!.split(' ').at(-1), '12');
  // Each begins where the one before ended.
  let at = '9';
  for (const one of kept) {
    const [, from, , to] = one.split(' ');
    assert.equal(from, at);
    at = to!;
  }
});
