// The line that says what was done: how long it stays and what stops its time, the undo of its own act and of no other,
// three at most, where the keyboard goes and comes back to, what a press on it does to what is open under it, what a
// reader hears, and where it stands. What only a browser shows is modelled as a browser does it.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, hover, leave, mount, press, rightClick, type Mounted } from './render.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, StrictMode, useEffect, useState, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { Dialog } from './dialog.ts';
import { MessagesProvider } from './messages-provider.ts';
import { Popover } from './popover.ts';
import { Button } from './button.ts';
import { Sheet } from './sheet.ts';
import { TextField } from './text-field.ts';
import { TIP_CLEARS } from './tooltip.ts';
import { Toaster, useToast, type ToastOptions, type Toasts } from './toast.ts';
import { liftOver } from './toast-place.ts';
import { toastStack } from './toast-stack.ts';
import { useHistory, type History } from './use-history.ts';

useTestClock();
const START = 1_000_000;
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START }));
afterEach(() => {
  cleanup();
  // The guards of a test's last press rest: a timer left over would be taken from the next test's clock.
  mock.timers.tick(10_000);
  mock.timers.reset();
});

const all = <E extends Element = HTMLElement>(selector: string): E[] => [...dom.document.querySelectorAll<E>(selector)];
const q = <E extends Element = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector) as E;
const active = () => dom.document.activeElement as HTMLElement;
/** Time passing a millisecond at a time (a second, when it is long): in one long tick a timer reads the end of it as now. */
const pass = (ms: number) =>
  act(async () => {
    const step = ms > 20_000 ? 1000 : 1;
    for (let at = 0; at < ms; at += step) mock.timers.tick(Math.min(step, ms - at));
  });
const frames = () => act(async () => runFrame());
/** What is shown, the oldest first; and what is still drawn as it goes. */
const lines = (): string[] => all('.pu-toast[data-state="open"] .pu-toast__line').map((el) => el.textContent!);
const going = (): string[] => all('.pu-toast[data-state="closed"] .pu-toast__line').map((el) => el.textContent!);
const line = (title: string): HTMLElement => all('.pu-toast[data-state="open"]').find((el) => el.querySelector('.pu-toast__line')!.textContent === title)!;
const undoOf = (title: string): HTMLElement => line(title).querySelector<HTMLElement>('.pu-toast__act')!;
const closeOf = (title: string): HTMLElement => line(title).querySelector<HTMLElement>('.pu-iconbutton')!;
/** What a reader finds in the lines. */
const heard = (): string[] => all('.pu-toast__line').flatMap((el) => [...el.querySelectorAll('span:not([aria-hidden])')].map((words) => words.textContent!));

type KeyMore = { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; repeat?: boolean };
function typed(target: Element, name: string, more: KeyMore = {}): KeyboardEvent {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, key: name, ...more });
  fire(target, event);
  return event;
}
const undoKey = (target: Element = dom.document.body, more: KeyMore = {}) => typed(target, 'z', { metaKey: true, ...more });
const letGo = () => fire(dom.document.body, new dom.KeyboardEvent('keyup', { bubbles: true, key: 'z' }));
/** What a press or a key throws is the browser's to report, not the test's: runs, and gives what was reported. */
function reported(run: () => void): string[] {
  const found: string[] = [];
  const report = (event: Event) => {
    event.preventDefault();
    found.push(String((event as ErrorEvent).error?.message ?? (event as ErrorEvent).message));
  };
  dom.addEventListener('error', report);
  const { error } = console;
  console.error = () => {};
  try {
    run();
  } finally {
    console.error = error;
    dom.removeEventListener('error', report);
  }
  return found;
}
/** A finger's press at one place: it goes down on one thing and its click comes to what is there as it lifts. */
const finger = { bubbles: true, cancelable: true, clientX: 200, clientY: 820, pointerId: 5, pointerType: 'touch', isPrimary: true };
const goesDown = (on: Element) => fire(on, new dom.PointerEvent('pointerdown', { ...finger, buttons: 1 }));
const lifts = (on: Element) => {
  fire(on, new dom.PointerEvent('pointerup', finger));
  fire(on, new dom.PointerEvent('click', { ...finger, detail: 1 }));
};
/** A point of a drag, and the frame that hands it over. */
const drag = (type: string, y: number, target: Element, pointerType = 'touch') =>
  act(() => {
    pointer(target, type, 200, { y, pointerType });
    runFrame();
  });

type Stage = Mounted & { toasts: Toasts; history: History; show(given: ToastOptions | string): string; dismiss(id?: string): void };
/** A Toaster round a page with two buttons, a field and a history that hears its keys. */
function stage(more: { keys?: boolean; bottom?: number; end?: number; lines?: 1 | 2; label?: string; strict?: boolean; page?: ReactNode; wrap?: (node: ReactNode) => ReactNode } = {}): Stage {
  const seen = {} as { toasts: Toasts; history: History };
  dom.document.documentElement.setAttribute('data-os', 'mac');
  function Page() {
    seen.toasts = useToast();
    seen.history = useHistory({ keys: more.keys ?? false });
    return h(Fragment, null, h('button', { id: 'one' }, 'One'), h('button', { id: 'two' }, 'Two'), h('input', { id: 'field' }), more.page);
  }
  const { bottom, end, lines, label } = more;
  const toaster = h(Toaster, { ...(bottom === undefined ? {} : { bottom }), ...(end === undefined ? {} : { end }), ...(lines === undefined ? {} : { lines }), ...(label === undefined ? {} : { label }), children: h(Page) });
  const tree = more.wrap ? more.wrap(toaster) : toaster;
  const m = mount(more.strict ? h(StrictMode, null, tree) : tree);
  return Object.assign(m, {
    get toasts() {
      return seen.toasts;
    },
    get history() {
      return seen.history;
    },
    show(given: ToastOptions | string) {
      let id = '';
      act(() => void (id = seen.toasts.show(given)));
      return id;
    },
    dismiss: (id?: string) => act(() => seen.toasts.dismiss(id)),
  }) as Stage;
}

// ------------------------------------------------------------------------------------------------------------ its time

test('a line stays 5 s; 8 s with an undo, an action or a failure in it; its own time where one is given', async () => {
  const cases: [string, ToastOptions, number][] = [
    ['words alone', { title: 'A' }, 5000],
    ['an undo', { title: 'A', undo() {} }, 8000],
    ['an action', { title: 'A', action: { label: 'Show', run() {} } }, 8000],
    ['a failure', { title: 'A', tone: 'danger' }, 8000],
    ['a warning', { title: 'A', tone: 'warning' }, 5000],
    ['a given time', { title: 'A', undo() {}, duration: 2000 }, 2000],
  ];
  const t = stage();
  for (const [name, options, ms] of cases) {
    t.show(options);
    await pass(ms - 1);
    assert.deepEqual(lines(), ['A'], `${name}: still there`);
    await pass(1);
    assert.deepEqual([lines(), going()], [[], ['A']], `${name}: it goes`);
  assert.deepEqual([q('.pu-toast').inert, q('.pu-toast').hasAttribute('data-late')], [false, true], 'and is there for a press on its way to it');
    await pass(100);
    assert.equal(all('.pu-toasts').length, 0, `${name}: and nothing of it is left`);
  }
});

test('one given 0 ms stays until it is closed, one at work until its result comes, and no time that is not one ends it at once', async () => {
  const t = stage();
  t.show({ title: 'Stays', duration: 0 });
  t.show({ id: 'export', title: 'Exporting', loading: true });
  t.show({ title: 'Odd', duration: Number.NaN });
  await pass(600_000);
  assert.deepEqual(lines(), ['Stays', 'Exporting', 'Odd']);
  assert.equal(line('Exporting').querySelectorAll('.pu-spinner').length, 1);
  assert.equal(line('Exporting').hasAttribute('data-loading'), true);
  t.show({ id: 'export', title: 'Exported', tone: 'success' });
  assert.deepEqual(lines(), ['Stays', 'Exported', 'Odd'], 'in the same place');
  assert.equal(line('Exported').querySelectorAll('.pu-spinner').length, 0);
  await pass(5000);
  assert.deepEqual(lines(), ['Stays', 'Odd'], 'and its result has a time of its own');
  t.dismiss();
  assert.deepEqual(lines(), []);
});

test('its time stands still under a pointer, and there are 1.5 s at least once that has gone', async () => {
  const t = stage();
  t.show('Copied');
  await pass(1000);
  hover(line('Copied'));
  await pass(60_000);
  assert.deepEqual(lines(), ['Copied'], 'as long as the pointer rests on it');
  leave(line('Copied'));
  await pass(3999);
  assert.deepEqual(lines(), ['Copied'], 'the 4 s it had left');
  await pass(1);
  assert.deepEqual(lines(), []);
  await pass(100);
  t.show('Copied');
  await pass(4900);
  hover(line('Copied'));
  await pass(5000);
  leave(line('Copied'));
  await pass(1499);
  assert.deepEqual(lines(), ['Copied'], '0.1 s was left: it has 1.5');
  await pass(1);
  assert.deepEqual(lines(), []);
});

test('one that came under a pointer lying still is not pointed at; when the pointer moves it is, until the keys are used elsewhere', async () => {
  const t = stage();
  t.show('First');
  hover(line('First'));
  await pass(5000);
  assert.deepEqual(lines(), [], 'it goes in its time');
  await pass(100);
  t.show('Second');
  hover(line('Second'));
  act(() => pointer(line('Second'), 'pointermove', 0, { y: 0, buttons: 0 }));
  await pass(5000);
  assert.deepEqual(lines(), [], 'a move that goes nowhere (the page moved under it) is none');
  await pass(100);
  t.show('Third');
  hover(line('Third'));
  act(() => pointer(line('Third'), 'pointermove', 4, { y: 0, buttons: 0 }));
  await pass(60_000);
  assert.deepEqual(lines(), ['Third']);
  typed(q('#one'), 'a');
  await pass(5000);
  assert.deepEqual(lines(), [], 'the hand is on the keys: a pointer left lying there holds nothing');
});

test('its time stands still under a finger held on it, for the keyboard in it, and while the page is out of sight', async () => {
  const t = stage();
  t.show('Copied');
  await pass(4000);
  act(() => pointer(line('Copied'), 'pointerdown', 100, { pointerType: 'touch' }));
  await pass(60_000);
  assert.deepEqual(lines(), ['Copied'], 'under a finger');
  act(() => pointer(dom.document.body, 'pointerup', 100, { pointerType: 'touch' }));
  await pass(300 + 1499);
  assert.deepEqual(lines(), ['Copied']);
  await pass(1);
  assert.deepEqual(lines(), []);
  await pass(100);

  t.show('Again');
  await pass(4000);
  typed(dom.document.body, 'F6');
  same(active(), closeOf('Again'));
  await pass(60_000);
  assert.deepEqual(lines(), ['Again'], 'with the keyboard in it');
  typed(active(), 'F6');
  await pass(1500);
  assert.deepEqual(lines(), []);
  await pass(100);

  t.show('Hidden');
  await pass(4000);
  const state = Object.getOwnPropertyDescriptor(dom.document, 'visibilityState');
  Object.defineProperty(dom.document, 'visibilityState', { configurable: true, value: 'hidden' });
  fire(dom.document, new dom.Event('visibilitychange'));
  await pass(600_000);
  assert.deepEqual(lines(), ['Hidden'], 'nobody was there to read it');
  t.show('While away');
  assert.deepEqual(lines(), ['Hidden', 'While away'], 'what is said meanwhile is there when they come back');
  await pass(600_000);
  Object.defineProperty(dom.document, 'visibilityState', { configurable: true, value: 'visible' });
  fire(dom.document, new dom.Event('visibilitychange'));
  await pass(1499);
  assert.deepEqual(lines(), ['Hidden', 'While away']);
  await pass(1);
  assert.deepEqual(lines(), ['While away']);
  await pass(3500);
  assert.deepEqual(lines(), [], 'each with the time it had');
  if (state) Object.defineProperty(dom.document, 'visibilityState', state);
  else delete (dom.document as unknown as Record<string, unknown>).visibilityState;
});

// ---------------------------------------------------------------------------------------------------------- how many

test('three at most, the newest nearest the edge; the oldest leaves for a fourth, one that stays until it is closed last', async () => {
  const t = stage();
  t.show({ title: 'Stays', duration: 0 });
  t.show('One');
  t.show('Two');
  assert.deepEqual(lines(), ['Stays', 'One', 'Two']);
  const place = (title: string) => line(title).style.getPropertyValue('--pu-toast-place');
  assert.deepEqual(['Stays', 'One', 'Two'].map(place), ['2', '1', '0']);
  assert.equal(q('.pu-toasts__list').style.getPropertyValue('--pu-toasts'), '3');
  t.show('Three');
  assert.deepEqual([lines(), going()], [['Stays', 'Two', 'Three'], ['One']]);
  await pass(100);
  assert.deepEqual(going(), []);
  t.show({ title: 'Four', duration: 0 });
  t.show({ title: 'Five', duration: 0 });
  assert.deepEqual(lines(), ['Stays', 'Four', 'Five']);
  t.show('Six');
  assert.deepEqual(lines(), ['Four', 'Five', 'Six'], 'with none but such the oldest of them goes');
});

test('a hundred acts at once are three lines, and never more than four drawn', async () => {
  const t = stage();
  const undone: number[] = [];
  let most = 0;
  for (let i = 1; i <= 100; i += 1) {
    t.show({ title: `Layer ${i} deleted`, undo: () => void undone.push(i) });
    most = Math.max(most, all('.pu-toast').length);
  }
  assert.deepEqual(lines(), ['Layer 98 deleted', 'Layer 99 deleted', 'Layer 100 deleted']);
  assert.equal(most, 4, 'three and the one that is leaving');
  await pass(100);
  assert.equal(all('.pu-toast').length, 3);
  // All in one go, before the page is drawn.
  act(() => {
    for (let i = 101; i <= 200; i += 1) t.toasts.show(`Line ${i}`);
  });
  assert.deepEqual(lines(), ['Line 198', 'Line 199', 'Line 200']);
  assert.ok(all('.pu-toast').length <= 4);
  await pass(5000);
  assert.deepEqual(lines(), []);
  assert.deepEqual(undone, [], 'one that gave way undid nothing');
});

test('one act, one line: the same id, the same words with nothing to press, the same undo; other acts have their own', async () => {
  const t = stage();
  const id = t.show({ id: 'save', title: 'Saving' });
  assert.equal(id, 'save');
  t.show('Between');
  await pass(3000);
  t.show({ id: 'save', title: 'Saved', tone: 'success' });
  assert.deepEqual(lines(), ['Saved', 'Between'], 'in its place');
  await pass(2000);
  assert.deepEqual(lines(), ['Saved'], 'and its time over again');
  t.dismiss();
  await pass(100);
  for (const more of [{}, { duration: 3000 }, { undo() {} }]) {
    const ms = more.duration ?? (more.undo ? 8000 : 5000);
    t.show({ id: 'save', title: 'Saved', ...more });
    await pass(ms - 100);
    t.show({ id: 'save', title: 'Saved', ...more });
    await pass(ms - 100);
    assert.deepEqual(lines(), ['Saved'], 'in the same words too, from the moment it is said again');
    await pass(200);
    assert.deepEqual(lines(), []);
  }

  const first = t.show('Copied');
  await pass(4000);
  assert.equal(t.show('Copied'), first, 'ten copies are one line');
  await pass(4999);
  assert.deepEqual(lines(), ['Copied']);
  await pass(101);
  assert.deepEqual(lines(), []);

  const undo = () => {};
  t.show({ title: 'Size 24', undo });
  t.show({ title: 'Size 25', undo });
  assert.deepEqual(lines(), ['Size 25'], 'one gesture, one undo, one line');
  t.show({ title: 'Layer deleted', undo() {} });
  t.show({ title: 'Layer deleted', undo() {} });
  assert.deepEqual(lines(), ['Size 25', 'Layer deleted', 'Layer deleted'], 'two layers deleted are two acts');
  t.show('Layer deleted');
  assert.deepEqual(lines(), ['Layer deleted', 'Layer deleted', 'Layer deleted'], 'and the same words with no undo are written over neither');
  assert.equal(all('.pu-toast[data-state="open"] .pu-toast__act').length, 2);
});

test('nothing comes in, nor moves, while the stack is held: what is said meanwhile comes after, the last three of it', async () => {
  const t = stage();
  t.show('Held');
  await pass(400);
  hover(line('Held'));
  for (const n of [1, 2, 3, 4, 5]) t.show({ title: `Later ${n}`, undo() {} });
  assert.deepEqual(lines(), ['Held']);
  t.dismiss('nothing of that id');
  leave(line('Held'));
  assert.deepEqual(lines(), ['Later 3', 'Later 4', 'Later 5']);
  assert.deepEqual(going(), ['Held'], 'what is seen to leave had been there');
  await pass(7999);
  assert.equal(lines().length, 3, 'each with its whole time');
  await pass(1);
  assert.deepEqual(lines(), []);
});

test('an act whose line still waits for its turn to be shown is the last one all the same: ⌘ Z is its own', () => {
  const t = stage();
  const log: string[] = [];
  t.show({ title: 'A', undo: () => void log.push('A') });
  focusByKeys(q('#one'));
  typed(active(), 'F6');
  t.show({ title: 'B', undo: () => void log.push('B') });
  assert.deepEqual(lines(), ['A']);
  undoKey(active());
  letGo();
  assert.deepEqual([log, lines()], [['B'], ['A']]);
  undoKey(active());
  assert.deepEqual([log, lines()], [['B', 'A'], []], 'and the line of what is undone never comes');
});

test('a line closed under a pointer lets the others go on: what was under it is not there now', async () => {
  const t = stage();
  t.show('One');
  t.show('Two');
  await pass(400);
  hover(line('Two'));
  press(closeOf('Two'));
  assert.deepEqual(lines(), ['One']);
  t.show('Three');
  await pass(300);
  assert.deepEqual(lines(), ['One', 'Three'], 'the press has ended, and the pointer rests on nothing it pointed at');
  await pass(5000);
  assert.deepEqual(lines(), []);
});

test('a time longer than a timer can wait is waited for in parts: a browser would call one that long at once, and over and over', () => {
  const stack = toastStack(() => 100, () => []);
  const stop = stack.run();
  const waits: unknown[] = [];
  const real = globalThis.setTimeout;
  globalThis.setTimeout = ((run: () => void, ms?: number) => (waits.push(ms), real(run, ms))) as typeof setTimeout;
  try {
    stack.show({ title: 'A', duration: 2 ** 31 });
  } finally {
    globalThis.setTimeout = real;
  }
  stop();
  assert.deepEqual(waits, [2 ** 31 - 1]);
});

test('the clock turns for what comes next and no more: not under a hold, nor once the Toaster has gone', () => {
  const stack = toastStack(() => 100, () => []);
  const stop = stack.run();
  stack.show('A');
  stack.hold('keyboard', true);
  const held = stack.version();
  mock.timers.tick(60_000);
  assert.equal(stack.version(), held, 'nothing is drawn anew');
  stack.hold('keyboard', false);
  stop();
  const gone = stack.version();
  mock.timers.tick(60_000);
  assert.equal(stack.version(), gone);
  assert.equal(stack.lines().length, 1);
});

// -------------------------------------------------------------------------------------------------------------- undo

test('Undo undoes its act once and closes the line, however it is pressed; an action the same', async () => {
  const t = stage();
  const log: string[] = [];
  t.show({ title: 'Glow deleted', undo: () => void log.push('undo') });
  await pass(400);
  const button = undoOf('Glow deleted');
  assert.equal(button.textContent, 'Undo');
  assert.equal(dom.document.getElementById(button.getAttribute('aria-describedby')!)!.textContent, 'Glow deleted', 'it says of what');
  let under = 0;
  q('#one').addEventListener('click', () => void (under += 1));
  press(button, { clientX: 700, clientY: 850 });
  press(button, { clientX: 700, clientY: 850 });
  press(q('#one'), { clientX: 700, clientY: 850 });
  assert.equal(under, 0, 'the second press of a double press is not one of what lay under it');
  act(() => button.click());
  assert.deepEqual([log, lines()], [['undo'], []], 'nor by a script, as it goes');
  const stack = toastStack(() => 100, () => []);
  stack.show({ title: 'A', undo: () => void log.push('A') });
  const [first] = stack.lines();
  assert.deepEqual([stack.press(first!), stack.press(first!)], [true, true]);
  assert.deepEqual(log.splice(1), ['A'], 'nor by anything else once it has closed');
  await pass(500);
  t.show({ title: 'Exported', action: { label: 'Show', run: () => void log.push('show') } });
  assert.equal(undoOf('Exported').textContent, 'Show');
  assert.equal(dom.document.getElementById(undoOf('Exported').getAttribute('aria-describedby')!)!.textContent, 'Exported');
  await pass(400);
  press(undoOf('Exported'));
  assert.deepEqual([log, lines()], [['undo', 'show'], []]);
  await pass(500);
  t.show('Copied');
  await pass(400);
  press(closeOf('Copied'), { clientX: 720, clientY: 850 });
  press(q('#one'), { clientX: 720, clientY: 850 });
  assert.equal(under, 0, 'nor after its close button');
});

test('an undo that throws has undone nothing: its line stays, says so and has nothing left to press; the error is the application’s to hear', async () => {
  const t = stage();
  let runs = 0;
  t.show({
    title: 'Glow deleted',
    undo() {
      runs += 1;
      throw new Error('the store has gone');
    },
  });
  await pass(400);
  const button = undoOf('Glow deleted');
  const found = reported(() => press(button));
  assert.deepEqual([runs, lines(), all('.pu-toast__act').length], [1, ['It can no longer be undone'], 0]);
  assert.ok(found.length > 0 && found.every((message) => message.includes('the store has gone')), String(found));
  await pass(5000 + 300);
  assert.deepEqual(lines(), []);
});

for (const how of ['throws', 'answers false', 'is of a step its history let go of'] as const)
  test(`⌘ Z is the last act’s also where its undo ${how}: no older act goes in its place, the line says that it can no longer be undone, and the next press is for the act before`, async () => {
    const t = stage({ keys: true });
    const applied: string[] = [];
    const record = (label: string) => t.history.record({ value: `${label} on`, from: `${label} off`, gesture: label, label }, (v) => void applied.push(v));
    const undos: Record<typeof how, () => unknown> = {
      throws: () => {
        throw new Error('the store has gone');
      },
      'answers false': () => false,
      'is of a step its history let go of': () => {},
    };
    act(() => {
      undos['is of a step its history let go of'] = record('Act');
      t.history.clear();
      record('Older');
    });
    t.show({ title: 'Act done', undo: undos[how] });
    let event!: KeyboardEvent;
    reported(() => void (event = undoKey()));
    assert.equal(event.defaultPrevented, true);
    assert.deepEqual([applied, lines(), all('.pu-toast__act').length], [[], ['It can no longer be undone'], 0]);
    assert.equal(q('.pu-toast').getAttribute('data-tone'), 'warning');
    letGo();
    undoKey();
    assert.deepEqual([applied, lines()], [['Older off'], ['It can no longer be undone']]);
  });

test('an undo that answers later is waited for: its line stays with its button at work, pressed no second time, and ⌘ Z is taken and does nothing; done, it goes', async () => {
  const t = stage({ keys: true });
  const applied: string[] = [];
  act(() => void t.history.record({ value: 'on', from: 'off', gesture: 'older', label: 'Older' }, (v) => void applied.push(v)));
  let runs = 0;
  let done!: (said?: unknown) => void;
  const undo = () => {
    runs += 1;
    return new Promise((resolve) => void (done = resolve));
  };
  t.show({ title: 'Glow deleted', undo });
  await pass(7000);
  press(undoOf('Glow deleted'));
  assert.deepEqual([undoOf('Glow deleted').getAttribute('aria-busy'), undoOf('Glow deleted').getAttribute('aria-keyshortcuts')], ['true', null]);
  await pass(700);
  press(undoOf('Glow deleted'));
  act(() => undoOf('Glow deleted').click());
  assert.equal(undoKey().defaultPrevented, true);
  letGo();
  assert.deepEqual([runs, applied], [1, []]);
  await pass(60_000);
  assert.deepEqual(lines(), ['Glow deleted'], 'its time stands while it runs');
  // Others come meanwhile: it gives way after those that have a time.
  for (const n of [1, 2, 3]) t.show(`Words ${n}`);
  assert.deepEqual(lines(), ['Glow deleted', 'Words 2', 'Words 3']);
  await act(async () => done());
  assert.deepEqual(lines(), ['Words 2', 'Words 3']);
  assert.ok(going().includes('Glow deleted'));

  // By the key, with the keyboard in it: it goes back as the line goes.
  focusByKeys(q('#one'));
  t.show({ title: 'Fill deleted', undo });
  typed(active(), 'F6');
  undoKey(active());
  letGo();
  same(active(), undoOf('Fill deleted'));
  await act(async () => done(true));
  assert.equal(runs, 2);
  same(active(), q('#one'));
});

test('an undo that is never done keeps ⌘ Z from the act before its own, not from a later one, toast or not; nor from anything for more than 8 s', async () => {
  const t = stage({ keys: true });
  const applied: string[] = [];
  const step = (label: string) => act(() => void t.history.record({ value: 'on', from: 'off', gesture: label, label }, (v) => void applied.push(`${label} ${v}`)));
  const taken = (): boolean => {
    const { defaultPrevented } = undoKey();
    letGo();
    return defaultPrevented;
  };
  const begin = async () => {
    t.show({ title: 'Sent', undo: () => new Promise(() => {}) });
    await pass(400);
    taken();
    assert.equal(undoOf('Sent').getAttribute('aria-busy'), 'true');
  };
  step('Older');
  let first = 0;
  t.show({ title: 'First', duration: 0, undo: () => void (first += 1) });
  await begin();
  assert.deepEqual([taken(), applied], [true, []]);
  step('Newer');
  taken();
  assert.deepEqual([applied, lines()], [['Newer off'], ['First', 'Sent']]);
  taken();
  assert.deepEqual([applied, first], [['Newer off', 'Older off'], 0], 'its own is being undone');
  // One done again is a later one too.
  t.dismiss();
  await pass(400);
  await begin();
  undoKey(dom.document.body, { shiftKey: true });
  taken();
  assert.deepEqual(applied.slice(2), ['Older on', 'Older off']);
  // Of a history that is not ours nothing is known: the key goes on to it after a while. (What the application undoes
  // by itself meanwhile is no later act.)
  t.dismiss();
  await pass(400);
  act(() => void t.history.redo());
  await begin();
  act(() => void t.history.undo());
  await pass(7999);
  assert.equal(taken(), true);
  await pass(1);
  assert.equal(taken(), false);
  assert.deepEqual(lines(), ['Sent']);
});

test('an undo that answers later with false, or fails, has undone nothing: the line says so; one closed or written over meanwhile says nothing more', async () => {
  const t = stage();
  let done!: (said?: unknown) => void;
  let fails!: (error: Error) => void;
  // A promise as it is read, whose failure the test hears itself.
  const undo = () => ({ then: (yes: typeof done, no: typeof fails) => void ((done = yes), (fails = no)) });
  const begin = async (title: string) => {
    t.show({ id: title, title, undo });
    // (The press before holds the stack for 300 ms, and the line comes then.)
    await pass(700);
    press(undoOf(title));
    assert.equal(undoOf(title).getAttribute('aria-busy'), 'true');
  };
  await begin('A');
  act(() => done(false));
  assert.deepEqual([lines(), all('.pu-toast__act').length], [['It can no longer be undone'], 0]);
  press(closeOf('It can no longer be undone'));
  assert.equal(lines().length, 1, 'a press on its way as it came was for what stood there');
  await pass(5000 + 300);
  assert.deepEqual(lines(), []);
  await begin('B');
  act(() => assert.throws(() => fails(new Error('the store has gone')), /the store has gone/, 'and the error is the application’s to hear'));
  assert.deepEqual(lines(), ['It can no longer be undone']);
  t.dismiss();
  await begin('C');
  await pass(600);
  press(closeOf('C'));
  act(() => done(false));
  assert.deepEqual([lines(), going()], [[], ['C']]);
  await pass(600);
  await begin('D');
  t.show({ id: 'D', title: 'D is back' });
  act(() => done(false));
  assert.deepEqual(lines(), ['D is back']);
});

test('what an undo came to is said on its own line alone: the time of the others passes as it did', async () => {
  const t = stage();
  t.show({ id: 'sent', title: 'Sent', undo: () => false });
  t.show('Words');
  await pass(4000);
  undoKey();
  letGo();
  assert.deepEqual(lines(), ['It can no longer be undone', 'Words']);
  await pass(999);
  assert.equal(lines().length, 2);
  await pass(1);
  assert.deepEqual(lines(), ['It can no longer be undone']);
  // Another act under the same id says its own words, and can be undone.
  t.show({ id: 'sent', title: 'Sent to Ada', undo() {} });
  assert.deepEqual([lines(), undoOf('Sent to Ada').textContent, q('.pu-toast').getAttribute('data-tone')], [['Sent to Ada'], 'Undo', 'neutral']);
});

test('⌘ Z is the newest act’s Undo while its line shows, once a press, and not the history’s step too; then it is the history’s again', async () => {
  const t = stage({ keys: true });
  const log: string[] = [];
  act(() => {
    for (const n of [1, 2]) t.history.record({ value: n, from: n - 1, gesture: `s${n}`, label: 'Size' }, (v) => void log.push(`size ${v}`));
  });
  t.show({ title: 'A', undo: () => void log.push('undo A') });
  t.show({ title: 'B', undo: () => void log.push('undo B') });
  t.show('Words');
  assert.equal(undoOf('B').getAttribute('aria-keyshortcuts'), 'Meta+Z');
  assert.equal(undoOf('A').getAttribute('aria-keyshortcuts'), null, 'written on the one it presses');
  // An application's own ⌘ Z that asks nobody whether the key was taken.
  const own = () => void log.push('the application');
  dom.document.addEventListener('keydown', own);
  const event = undoKey();
  assert.equal(event.defaultPrevented, true);
  assert.deepEqual([log, lines()], [['undo B'], ['A', 'Words']]);
  dom.document.removeEventListener('keydown', own);
  undoKey(dom.document.body, { repeat: true });
  assert.deepEqual(log, ['undo B'], 'a key held down is one press');
  letGo();
  assert.equal(undoOf('A').getAttribute('aria-keyshortcuts'), 'Meta+Z');
  undoKey();
  assert.deepEqual([log, lines()], [['undo B', 'undo A'], ['Words']]);
  letGo();
  undoKey();
  assert.deepEqual(log, ['undo B', 'undo A', 'size 1'], 'a line with nothing to undo leaves it to the application');
});

test('resting on an Undo tells its key where that is its own, and nothing where it is another act’s', async () => {
  const t = stage();
  for (const title of ['A', 'B']) t.show({ title, undo() {} });
  await pass(400);
  hover(undoOf('A'));
  await pass(1000);
  assert.equal(all('[role="tooltip"]').length, 0);
  leave(undoOf('A'));
  hover(undoOf('B'));
  await pass(1000);
  assert.equal(q('[role="tooltip"]').textContent, 'Undo⌘Z');
});

test('the last act is the last one said, wherever its line stands: ⌘ Z is the Undo of one written over in its place', () => {
  const t = stage();
  const log: string[] = [];
  t.show({ id: 'eye', title: 'Layer 1 hidden', undo: () => void log.push('layer 1') });
  t.show({ title: 'Renamed', undo: () => void log.push('name') });
  t.show({ id: 'eye', title: 'Layer 2 hidden', undo: () => void log.push('layer 2') });
  assert.deepEqual(lines(), ['Layer 2 hidden', 'Renamed']);
  assert.deepEqual([undoOf('Layer 2 hidden'), undoOf('Renamed')].map((el) => el.getAttribute('aria-keyshortcuts')), ['Meta+Z', null]);
  undoKey();
  letGo();
  assert.deepEqual([log, lines()], [['layer 2'], ['Renamed']]);
  undoKey();
  assert.deepEqual([log, lines()], [['layer 2', 'name'], []]);
});

test('Ctrl Z on Windows, where ⌘ Z is nothing', () => {
  const t = stage();
  dom.document.documentElement.setAttribute('data-os', 'windows');
  let undone = 0;
  t.show({ title: 'A', undo: () => void (undone += 1) });
  undoKey();
  assert.equal(undone, 0);
  typed(dom.document.body, 'z', { ctrlKey: true, shiftKey: true });
  assert.equal(undone, 0, 'nor is redo');
  typed(dom.document.body, 'z', { ctrlKey: true, repeat: true });
  assert.equal(undone, 0, 'nor a key held since before the line came');
  typed(dom.document.body, 'z', { ctrlKey: true });
  assert.equal(undone, 1);
});

test('⌘ Z stays the words’ own in a field that is typed in, and a dialog’s in a dialog opened since', async () => {
  function Page() {
    const [open, setOpen] = useState(false);
    return h(Fragment, null, h('button', { id: 'open', onClick: () => setOpen(true) }, 'Open'), h(Dialog, { open, onClose: () => setOpen(false), title: 'New preset', children: h('button', { id: 'in' }, 'In it') }));
  }
  const t = stage({ page: h(Page) });
  let undone = 0;
  t.show({ title: 'A', undo: () => void (undone += 1) });
  act(() => q('#field').focus());
  assert.equal(undoKey(q('#field')).defaultPrevented, false);
  assert.equal(undone, 0);
  press(q('#open'));
  await frames();
  undoKey(q('#in'));
  assert.equal(undone, 0, 'the dialog was opened after it');
  t.show({ title: 'B', undo: () => void (undone += 10) });
  undoKey(q('#in'));
  assert.equal(undone, 10, 'this one was shown in it');
});

test('the Undo of a step in a history undoes that step alone, and says why when others stand over it', async () => {
  const t = stage({ keys: true });
  const applied: string[] = [];
  const record = (label: string) => t.history.record({ value: `${label} on`, from: `${label} off`, gesture: label, label }, (v) => void applied.push(v));
  let undo!: () => boolean;
  act(() => void (undo = record('A')));
  t.show({ id: 'a', title: 'A done', undo });
  act(() => void record('B'));
  await pass(400);
  press(undoOf('A done'));
  assert.deepEqual(applied, [], 'B is not undone in its place');
  assert.deepEqual(lines(), ['Undo the later changes first']);
  assert.equal(q('.pu-toast').getAttribute('data-tone'), 'warning');
  assert.equal(undoOf('Undo the later changes first').getAttribute('aria-keyshortcuts'), null, 'the key is another act’s');

  // By the key it is not even tried: the newest act goes back, which is what the key means.
  undoKey();
  assert.deepEqual(applied, ['B off']);
  assert.deepEqual(lines(), ['A done'], 'its own act is still done, and nothing stands over it: it says so again');
  letGo();
  undoKey();
  assert.deepEqual([applied, lines()], [['B off', 'A off'], []], 'and now it is its turn');
});

test('three acts undone the oldest first: each that has later ones over it says so and keeps its Undo, for when they are undone', async () => {
  const t = stage();
  const applied: string[] = [];
  const record = (label: string) => t.history.record({ value: `${label} on`, from: `${label} off`, gesture: label, label }, (v) => void applied.push(v));
  act(() => {
    for (const name of ['A', 'B', 'C']) t.toasts.show({ title: `${name} done`, undo: record(name) });
  });
  const later = 'Undo the later changes first';
  const undoAt = async (at: number) => {
    await pass(600);
    press(all('.pu-toast[data-state="open"]')[at]!.querySelector('.pu-toast__act')!);
  };
  await undoAt(0);
  await undoAt(1);
  assert.deepEqual([lines(), applied], [[later, later, 'C done'], []]);
  await pass(1000);
  await undoAt(0);
  assert.deepEqual(heard(), [later, 'C done'], 'said again as it is pressed again');
  await pass(500);
  assert.deepEqual(heard(), [later, later, 'C done']);
  await undoAt(2);
  assert.deepEqual([lines(), applied], [[later, 'B done'], ['C off']], 'the one on top now can be');
  await undoAt(1);
  assert.deepEqual([lines(), applied], [['A done'], ['C off', 'B off']]);
  await undoAt(0);
  assert.deepEqual([lines(), applied], [[], ['C off', 'B off', 'A off']]);
});

test('a line that has to wait for the later ones stays 8 s from then, or its own time where that is longer', async () => {
  const t = stage();
  const record = (label: string) => t.history.record({ value: 1, from: 0, gesture: label, label }, () => {});
  for (const [duration, ms] of [[2000, 8000], [20_000, 20_000]] as const) {
    act(() => {
      t.toasts.show({ title: 'A done', undo: record(`A ${ms}`), duration });
      record(`B ${ms}`);
    });
    await pass(400);
    press(undoOf('A done'));
    // It is held by the press until 300 ms after it.
    await pass(300);
    await pass(ms - 1);
    assert.deepEqual(lines(), ['Undo the later changes first']);
    await pass(1);
    assert.deepEqual(lines(), []);
    await pass(100);
  }
});

test('a line whose act was undone some other way goes with it; one that can no longer be undone says so', async () => {
  const t = stage();
  const undos: (() => boolean)[] = [];
  act(() => void undos.push(t.history.record({ value: 1, from: 0, gesture: 'a', label: 'A' }, () => {})));
  t.show({ title: 'A done', undo: undos[0]! });
  act(() => void t.history.undo());
  assert.deepEqual(lines(), [], 'the application’s own Undo');
  await pass(100);
  act(() => {
    for (const label of ['Under', 'Over']) t.toasts.show({ title: label, undo: t.history.record({ value: 1, from: 0, gesture: label, label }, () => {}) });
  });
  await pass(500);
  act(() => void t.history.undo());
  assert.deepEqual([lines(), heard().includes('Under')], [['Under'], true], 'and the one under it, that never had to wait, is not said again');
  t.dismiss();
  await pass(100);
  let undoB!: () => boolean;
  act(() => void (undoB = t.history.record({ value: 1, from: 0, gesture: 'b', label: 'B' }, () => {})));
  t.show({ id: 'b', title: 'B done', undo: undoB });
  t.show({ id: 'b', title: 'B sent' });
  act(() => void t.history.undo());
  assert.deepEqual(lines(), ['B sent'], 'what was written over it is another matter');
  t.dismiss();
  await pass(100);
  t.show({ title: 'Sent', undo: () => false });
  await pass(400);
  press(undoOf('Sent'));
  assert.deepEqual(lines(), ['It can no longer be undone']);
  await pass(300 + 5000);
  assert.deepEqual(lines(), []);
});

test('a server told in the step’s own undo and redo hears of every way back: Undo, ⌘ Z after a later change, ⌘ Z once the line has gone, and ⇧ ⌘ Z', async () => {
  const t = stage({ keys: true });
  let told: string[] = [];
  const gone = (): void => void told.push('gone');
  const back = (): void => void told.push('back');
  const remove = async (): Promise<void> => {
    told = [];
    gone();
    act(() => void t.toasts.show({ title: 'Layer deleted', undo: t.history.push({ label: 'Delete', undo: back, redo: gone }) }));
    await pass(400);
  };
  const undoes = (more: KeyMore = {}): void => (undoKey(dom.document.body, more), letGo());

  await remove();
  press(undoOf('Layer deleted'));
  assert.deepEqual(told, ['gone', 'back'], 'by the toast');

  await remove();
  act(() => void t.history.push({ label: 'Move', undo() {}, redo() {} }));
  undoes();
  assert.deepEqual(told, ['gone'], 'the later change first');
  undoes();
  assert.deepEqual(told, ['gone', 'back'], 'then this one');
  await pass(100);
  assert.deepEqual(lines(), [], 'and its line has nothing left to say');

  await remove();
  await pass(8000);
  assert.deepEqual(lines(), []);
  undoes();
  assert.deepEqual(told, ['gone', 'back'], 'once the line has gone');
  undoes({ shiftKey: true });
  assert.deepEqual(told, ['gone', 'back', 'gone'], 'and done again');
});

test('an undo that writes its answer under the same id keeps the line it wrote', async () => {
  const t = stage();
  t.show({ id: 'x', title: 'Glow deleted', undo: () => void t.toasts.show({ id: 'x', title: 'Glow is back' }) });
  await pass(400);
  press(undoOf('Glow deleted'));
  assert.deepEqual(lines(), ['Glow is back']);
  await pass(300 + 5000);
  assert.deepEqual(lines(), []);
  await pass(100);
  // One that takes its time, and says so itself: that line is not the one that is waited for.
  t.show({ id: 'x', title: 'Dust deleted', undo: () => (t.toasts.show({ id: 'x', title: 'Dust comes back', undo() {} }), new Promise(() => {})) });
  await pass(400);
  press(undoOf('Dust deleted'));
  assert.deepEqual([lines(), undoOf('Dust comes back').getAttribute('aria-busy')], [['Dust comes back'], null]);
  await pass(300 + 8000);
  assert.deepEqual(lines(), []);
});

test('two Toasters keep two stacks, and one ⌘ Z is one undo', () => {
  const log: string[] = [];
  const seen: Toasts[] = [];
  function In({ at }: { at: number }) {
    seen[at] = useToast();
    return null;
  }
  dom.document.documentElement.setAttribute('data-os', 'mac');
  mount(h(Fragment, null, h(Toaster, { label: 'Left', children: h(In, { at: 0 }) }), h(Toaster, { label: 'Right', children: h(In, { at: 1 }) })));
  act(() => {
    seen[0]!.show({ title: 'Left', undo: () => void log.push('left') });
    seen[1]!.show({ title: 'Right', undo: () => void log.push('right') });
  });
  assert.equal(all('.pu-toasts').length, 2);
  undoKey();
  assert.equal(log.length, 1);
  act(() => seen[0]!.dismiss());
  assert.equal(lines().length <= 1, true);
});

// ------------------------------------------------------------------------------------------------------ the keyboard

test('F6 goes to the newest line from anywhere and back again; whatever closes it, the keyboard is where it was', async () => {
  const t = stage();
  focusByKeys(q('#two'));
  t.show({ title: 'A', undo() {} });
  same(active(), q('#two'));
  await pass(400);
  t.show('B');
  same(active(), q('#two'), 'one that comes takes nothing');
  assert.equal(typed(active(), 'F6').defaultPrevented, true);
  same(active(), closeOf('B'));
  typed(active(), 'F6');
  same(active(), q('#two'), 'F6 again');
  typed(active(), 'F6');
  typed(active(), 'Escape');
  assert.deepEqual(lines(), ['A'], 'Esc closes the one it is in');
  same(active(), q('#two'));
  typed(active(), 'F6');
  same(active(), undoOf('A'), 'its Undo first');
  await pass(400);
  // At once, in the press itself: what comes next (a key, a surface that opens) finds it there.
  act(() => {
    active().click();
    same(active(), q('#two'), 'Undo');
  });
  await pass(600);
  t.show('C');
  typed(active(), 'F6');
  await pass(400);
  act(() => {
    active().click();
    same(active(), q('#two'), 'its close button');
  });
  assert.deepEqual(lines(), []);
});

test('Tab goes from one control to the next, and past the last, or before the first, back to where the keyboard was', async () => {
  const t = stage();
  focusByKeys(q('#one'));
  t.show({ title: 'A', undo() {} });
  typed(active(), 'F6');
  same(active(), undoOf('A'));
  assert.equal(typed(active(), 'Tab').defaultPrevented, false, 'the browser goes on to the next');
  act(() => closeOf('A').focus());
  assert.equal(typed(active(), 'Tab').defaultPrevented, true);
  same(active(), q('#one'));
  typed(active(), 'F6');
  assert.equal(typed(active(), 'Tab', { shiftKey: true }).defaultPrevented, true);
  same(active(), q('#one'));
  assert.deepEqual(lines(), ['A'], 'and the line is still there');
});

test('a line written over, or taken away, with the keyboard in it', async () => {
  const t = stage();
  focusByKeys(q('#one'));
  t.show({ id: 'x', title: 'Deleting', undo() {} });
  typed(active(), 'F6');
  same(active(), undoOf('Deleting'));
  t.show({ id: 'x', title: 'Deleted' });
  same(active(), closeOf('Deleted'), 'its next control has it');
  await pass(60_000);
  assert.deepEqual(lines(), ['Deleted'], 'and its time stands still');
  t.dismiss('x');
  same(active(), q('#one'));
  await pass(100);
  assert.equal(all('.pu-toasts').length, 0);
  same(active(), q('#one'));
  // With nowhere to go back to: the page, and the time goes on.
  act(() => q('#one').blur());
  t.show('Alone');
  typed(dom.document.body, 'F6');
  same(active(), closeOf('Alone'));
  typed(active(), 'F6');
  same(active(), dom.document.body);
  await pass(5000);
  assert.deepEqual(lines(), []);
});

test('Esc in it is its own: nothing under it hears it; Esc elsewhere is not the line’s', async () => {
  let closed = 0;
  const t = stage({ page: h(Popover, { label: 'Options', title: 'Options', open: true, onOpenChange: () => void (closed += 1), trigger: h(Button, { children: 'Options' }), children: h('p', null, 'Its content') }) });
  let windowHeard = 0;
  const listener = (event: KeyboardEvent) => void (event.key === 'Escape' && (windowHeard += 1));
  dom.addEventListener('keydown', listener);
  t.show('A');
  typed(dom.document.body, 'F6');
  // Its button's tooltip, which would hear the Esc too, is gone.
  fire(dom, new dom.Event('resize'));
  assert.equal(all('[role="tooltip"]').length, 0);
  typed(active(), 'Escape');
  assert.deepEqual([lines(), closed, windowHeard], [[], 0, 0]);
  for (let i = 0; i < 3; i += 1) typed(active(), 'Escape', { repeat: true });
  assert.deepEqual([closed, windowHeard], [0, 0], 'nor the same key, held');
  fire(active(), new dom.KeyboardEvent('keyup', { bubbles: true, key: 'Escape' }));
  t.show('B');
  // The first is the tooltip's of the button the popover gave the keyboard to.
  for (let i = 0; i < 2; i += 1) typed(q('#one'), 'Escape');
  assert.deepEqual([lines(), closed], [['B'], 1]);
  dom.removeEventListener('keydown', listener);
});

// --------------------------------------------------------------------------------------------- what a press on it does

test('a press on it closes nothing that is open, presses nothing under it and takes the keyboard from nothing', async () => {
  let closed = 0;
  let pressed = 0;
  const onClick = () => void (pressed += 1);
  function Page() {
    return h(Popover, { label: 'Options', title: 'Options', open: true, onOpenChange: () => void (closed += 1), trigger: h(Button, { children: 'Options' }), children: h('input', { id: 'inner' }) });
  }
  const t = stage({ page: h(Page), wrap: (node) => h('div', { onClick, onPointerDown: onClick }, node) });
  // A layer of the application's own, that closes at a press beside it.
  const beside = ['pointerdown', 'mousedown', 'touchstart', 'click'];
  const heardOutside: string[] = [];
  const outside = (event: Event) => void heardOutside.push(event.type);
  for (const type of beside) dom.document.addEventListener(type, outside);
  act(() => q('#inner').focus());
  let undone = 0;
  t.show({ title: 'A', undo: () => void (undone += 1) });
  await pass(400);
  const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  fire(undoOf('A'), down);
  assert.equal(down.defaultPrevented, true, 'a mouse takes no focus with it');
  fire(undoOf('A'), new dom.Event('touchstart', { bubbles: true, cancelable: true }));
  press(undoOf('A'));
  assert.deepEqual([undone, closed, pressed], [1, 0, 0]);
  assert.deepEqual(heardOutside, []);
  for (const type of beside) dom.document.removeEventListener(type, outside);
  same(active(), q('#inner'));
  // A press beside both still closes the popover.
  press(q('#one'));
  assert.equal(closed, 1);
});

test('a press on its way as a line came, or as the lines moved, was meant for something else', async () => {
  const t = stage();
  let undone = 0;
  t.show({ title: 'A', undo: () => void (undone += 1) });
  press(undoOf('A'));
  assert.deepEqual([undone, lines()], [0, ['A']], 'it came under the pointer');
  await pass(349);
  press(undoOf('A'));
  assert.equal(undone, 0);
  // The stack was held by the press: it goes on 300 ms after the lift.
  await pass(300);
  press(undoOf('A'));
  assert.equal(undone, 1);
});

test('as one closes and another stands in its place, a press on its way does nothing there', async () => {
  const t = stage();
  let undone = 0;
  t.show({ title: 'A', undo: () => void (undone += 1) });
  const b = t.show({ title: 'B' });
  await pass(400);
  t.dismiss(b);
  press(undoOf('A'));
  assert.deepEqual([undone, lines()], [0, ['A']]);
  await pass(700);
  press(undoOf('A'));
  assert.equal(undone, 1);
});

test('each line knows for itself when it moved: as one comes, neither it nor those it moved up are pressed at once; as one goes, a line that stood still is', async () => {
  const t = stage();
  const undone: string[] = [];
  const said = (title: string) => t.show({ title, undo: () => void undone.push(title) });
  const [, b] = [said('A'), said('B')];
  await pass(400);
  said('C');
  press(undoOf('C'));
  press(undoOf('B'));
  assert.deepEqual([undone, lines()], [[], ['A', 'B', 'C']]);
  await pass(700);
  t.dismiss(b);
  press(undoOf('A'));
  press(undoOf('C'));
  assert.deepEqual([undone, lines()], [['C'], ['A']], 'A moved down, and C did not');
});

test('a line written over as its work goes on is pressed all the while; not where the press would do something else by then, or put away unread how it ended', async () => {
  const t = stage();
  const done: string[] = [];
  const cancel = () => ({ label: 'Cancel', run: () => void done.push('cancelled') });
  const [undo, nothing] = [() => {}, () => false];
  const work: ToastOptions = { id: 'x', title: 'Exporting 10%', loading: true, action: cancel() };
  const cases: [string, ToastOptions, ToastOptions, boolean][] = [
    ['further on', work, { ...work, title: 'Exporting 20%', action: cancel() }, true],
    ['its words alone', { id: 'x', title: '3 left', duration: 0 }, { id: 'x', title: '2 left', duration: 0 }, true],
    ['another thing to press', work, { ...work, action: { label: 'Show', run() {} } }, false],
    ['done', work, { ...work, loading: false }, false],
    ['a failure', { id: 'x', title: 'Saving', duration: 0 }, { id: 'x', title: 'Not saved', duration: 0, tone: 'danger' }, false],
    ['another act', { id: 'x', title: 'A deleted', undo }, { id: 'x', title: 'B deleted', undo() {} }, false],
    ['the same act once more, whose undo undid nothing', { id: 'x', title: 'A deleted', undo: nothing }, { id: 'x', title: 'A deleted', undo: nothing }, false],
  ];
  for (const [name, before, after, taken] of cases) {
    t.show(before);
    await pass(700);
    if (before.undo === nothing) undoKey();
    letGo();
    await pass(700);
    t.show(after);
    press(closeOf(after.title));
    assert.equal(lines().length, taken ? 0 : 1, name);
    t.dismiss();
    await pass(700);
  }
  t.show(work);
  await pass(400);
  t.show({ ...work, title: 'Exporting 20%', action: cancel() });
  press(undoOf('Exporting 20%'));
  assert.deepEqual(done, ['cancelled']);
});

test('a finger already down as a line comes under it presses nothing there as it lifts, however long it was down, nor where the lines moved meanwhile; a reader’s press, which names no pointer, does', async () => {
  const t = stage();
  let undone = 0;
  const undo = () => void (undone += 1);
  goesDown(q('#one'));
  await pass(50);
  t.show({ title: 'A', undo });
  await pass(700);
  lifts(undoOf('A'));
  lifts(closeOf('A'));
  assert.deepEqual([undone, lines()], [0, ['A']]);
  await pass(400);
  const b = t.show('B');
  await pass(400);
  goesDown(closeOf('B'));
  await pass(100);
  t.dismiss(b);
  lifts(undoOf('A'));
  assert.deepEqual([undone, lines()], [0, ['A']], 'B was under it');
  await pass(700);
  goesDown(undoOf('A'));
  await pass(100);
  lifts(undoOf('A'));
  assert.equal(undone, 1);
  await pass(700);
  t.show({ title: 'C', undo });
  const reader = (on: Element) => fire(on, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  reader(undoOf('C'));
  assert.equal(undone, 2);
  // A press that slid off them and ended elsewhere is over, and says nothing of the next one.
  t.show({ title: 'D', undo });
  goesDown(undoOf('D'));
  fire(q('#one'), new dom.PointerEvent('pointerup', finger));
  await pass(300);
  t.show('E');
  reader(undoOf('D'));
  assert.equal(undone, 3);
});

test('a key pressed on it at once does what it says, that hand went there; held, it presses nothing after it', () => {
  const t = stage();
  let undone = 0;
  focusByKeys(q('#one'));
  t.show({ title: 'A', undo: () => void (undone += 1) });
  typed(active(), 'F6');
  assert.equal(typed(active(), 'Enter').defaultPrevented, false);
  // The browser's click from ↵ has no pointer in it.
  fire(active(), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
  assert.equal(undone, 1);
  same(active(), q('#one'));
  assert.equal(typed(active(), 'Enter', { repeat: true }).defaultPrevented, true, 'the key held is not a press of what the keyboard came back to');
});

test('a finger pulls a line down and away; a short pull, one that goes up, and a mouse leave it', async () => {
  const t = stage();
  t.show('A');
  const li = line('A');
  await pass(400);
  drag('pointerdown', 700, li);
  drag('pointermove', 706, li);
  drag('pointermove', 716, li);
  assert.equal(li.style.getPropertyValue('--pu-toast-pull'), '16px', 'it follows');
  drag('pointerup', 716, li);
  assert.equal(li.style.getPropertyValue('--pu-toast-pull'), '0px', 'and goes back');
  await pass(400);
  drag('pointerdown', 700, li);
  drag('pointermove', 690, li);
  drag('pointermove', 600, li);
  assert.equal(li.style.getPropertyValue('--pu-toast-pull'), '0px');
  drag('pointerup', 600, li);
  assert.deepEqual(lines(), ['A'], 'up is not away');
  await pass(400);
  drag('pointerdown', 700, li, 'mouse');
  drag('pointermove', 720, li, 'mouse');
  drag('pointermove', 760, li, 'mouse');
  drag('pointerup', 760, li, 'mouse');
  assert.deepEqual(lines(), ['A'], 'a mouse has the close button');
  await pass(400);
  drag('pointerdown', 700, li);
  drag('pointermove', 710, li);
  drag('pointermove', 721, li);
  drag('pointerup', 721, li);
  assert.deepEqual(lines(), []);
  assert.equal(li.style.getPropertyValue('--pu-toast-pull'), '21px', 'it goes on from where the finger left it');
});

test('a pull that ends over Undo undoes nothing, and one the system takes away puts the line back', async () => {
  const t = stage();
  let undone = 0;
  t.show({ title: 'A', undo: () => void (undone += 1) });
  await pass(400);
  const li = line('A');
  drag('pointerdown', 700, undoOf('A'));
  drag('pointermove', 706, undoOf('A'));
  drag('pointermove', 712, undoOf('A'));
  drag('pointerup', 712, undoOf('A'));
  fire(undoOf('A'), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 200, clientY: 712 }));
  assert.deepEqual([undone, lines()], [0, ['A']]);
  await pass(400);
  drag('pointerdown', 700, li);
  drag('pointermove', 706, li);
  drag('pointermove', 760, li);
  drag('pointercancel', 760, li);
  assert.deepEqual([lines(), li.style.getPropertyValue('--pu-toast-pull')], [['A'], '0px']);
});

test('a right click is the application’s menu, never the browser’s; a finger’s hold opens none', async () => {
  const t = stage();
  t.show('A');
  await pass(400);
  assert.equal(rightClick(line('A')).defaultPrevented, true);
  const held = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'touch', clientX: 10, clientY: 10 });
  fire(line('A'), held);
  assert.equal(held.defaultPrevented, true);
  cleanup();
  const registry = defineMenus({ commands: { paste: { label: 'Paste', run() {} } }, menus: { window: ['paste'] }, window: 'window' });
  const u = stage({ wrap: (node) => h(ContextMenuProvider, { registry, children: node }) });
  u.show('B');
  await pass(400);
  rightClick(line('B'));
  assert.equal(all('[role="menuitem"]').some((el) => el.textContent!.includes('Paste')), true);
  typed(active(), 'Escape');
  await pass(1000);
  // The page's own hold, which opens its menu under a finger beside it.
  u.show('C');
  await pass(400);
  goesDown(line('C'));
  await pass(1000);
  assert.equal(all('[role="menuitem"]').length, 0);
  lifts(line('C'));
  goesDown(u.host);
  await pass(1000);
  assert.ok(all('[role="menuitem"]').length > 0);
});

// ------------------------------------------------------------------------------------------------------- what is said

test('a reader hears a line once, a moment after it has come: a failure at once, the rest when there is room', async () => {
  const t = stage();
  t.show('Copied');
  const said = q('.pu-toast__line');
  assert.equal(said.getAttribute('role'), 'status');
  assert.equal(said.getAttribute('aria-atomic'), 'true');
  assert.deepEqual(heard(), [], 'the element first');
  await pass(99);
  assert.deepEqual(heard(), []);
  await pass(1);
  assert.deepEqual(heard(), ['Copied'], 'then its words');
  let changes = 0;
  const watch = new dom.MutationObserver((records) => void (changes += records.length));
  watch.observe(said, { attributes: true, childList: true, characterData: true, subtree: true });
  await pass(400);
  hover(line('Copied'));
  await pass(1000);
  leave(line('Copied'));
  t.show({ title: 'Export failed', tone: 'danger' });
  await pass(1000);
  watch.disconnect();
  assert.equal(changes, 0, 'nothing about it is said again');
  assert.equal(line('Export failed').querySelector('.pu-toast__line')!.getAttribute('role'), 'alert');
  assert.deepEqual(heard(), ['Copied', 'Export failed']);
});

test('a line said again, or written over, is heard once more after a rest; a rush of it is heard once', async () => {
  const t = stage();
  t.show('Copied');
  await pass(200);
  for (let i = 0; i < 10; i += 1) {
    t.show('Copied');
    await pass(100);
    assert.deepEqual(heard(), [], 'not while it goes on');
  }
  await pass(400);
  assert.deepEqual(heard(), ['Copied']);
});

test('a line that becomes a failure is another kind of saying: an element with that role from the start', async () => {
  const t = stage();
  t.show({ id: 'x', title: 'Exporting', loading: true });
  await pass(200);
  const before = q('.pu-toast__line');
  t.show({ id: 'x', title: 'Export failed', tone: 'danger' });
  assert.ok(q('.pu-toast__line') !== before);
  assert.equal(q('.pu-toast__line').getAttribute('role'), 'alert');
  assert.deepEqual(heard(), []);
  await pass(500);
  assert.deepEqual(heard(), ['Export failed']);
});

test('a place of the page with a name, a list of lines, controls with names; the names are the application’s to change', async () => {
  const t = stage();
  t.show({ title: 'A', undo() {} });
  const region = q('.pu-toasts');
  assert.deepEqual([region.getAttribute('role'), region.getAttribute('aria-label'), region.getAttribute('aria-keyshortcuts')], ['region', 'Notifications', 'F6']);
  same(region.parentElement, dom.document.body);
  assert.equal(q('.pu-toasts__list').getAttribute('role'), 'list');
  assert.equal(closeOf('A').getAttribute('aria-label'), 'Dismiss');
  same(q(`[id="${closeOf('A').getAttribute('aria-describedby')}"]`), q('.pu-toast__line'));
  cleanup();
  const u = stage({ label: 'Messages', wrap: (node) => h(MessagesProvider, { messages: { overlays: { undo: 'Annuler', dismiss: 'Fermer' } }, children: node }) });
  u.show({ title: 'B', undo() {} });
  assert.deepEqual([q('.pu-toasts').getAttribute('aria-label'), undoOf('B').textContent, closeOf('B').getAttribute('aria-label')], ['Messages', 'Annuler', 'Fermer']);
});

test('every tone has its picture and its role, and a line cut short is shown whole under a pointer or a finger', async () => {
  const t = stage();
  for (const tone of ['neutral', 'success', 'info', 'warning', 'danger'] as const) {
    t.show({ id: 'x', title: tone, tone });
    assert.equal(q('.pu-toast').getAttribute('data-tone'), tone);
    assert.equal(all('.pu-toast__icon svg').length, tone === 'neutral' ? 0 : 1, tone);
    assert.equal(q('.pu-toast__line').getAttribute('role'), tone === 'danger' ? 'alert' : 'status');
  }
  t.dismiss();
  await pass(100);
  const long = 'The picture Evening on the bay was replaced by a much larger one';
  t.show(long);
  await pass(400);
  const words = q('.pu-toast__line');
  hover(words);
  await pass(1000);
  assert.equal(all('[role="tooltip"]').length, 0, 'one that is whole needs no more');
  leave(words);
  let ticks = 0;
  const { vibrate } = dom.window.navigator;
  Object.defineProperty(dom.window.navigator, 'vibrate', { configurable: true, value: () => (ticks += 1) > 0 });
  const held = async () => {
    ticks = 0;
    act(() => pointer(words, 'pointerdown', 100, { pointerType: 'touch' }));
    await pass(600);
    return [all('[role="tooltip"]').map((tip) => tip.textContent), ticks];
  };
  const lifted = () => act(() => pointer(dom.document.body, 'pointerup', 100, { pointerType: 'touch' }));
  assert.deepEqual(await held(), [[], 0], 'nor a finger held on it: nothing is shown, and no tick says that something is');
  lifted();
  Object.defineProperty(words, 'scrollWidth', { configurable: true, value: 600 });
  Object.defineProperty(words, 'clientWidth', { configurable: true, value: 300 });
  await pass(1000);
  hover(words);
  await pass(1000);
  assert.equal(q('[role="tooltip"]').textContent, long);
  assert.ok(words.closest(`[${TIP_CLEARS}]`), 'over the whole line, not on its edge');
  leave(words);
  await pass(1000);
  assert.equal(all('[role="tooltip"]').length, 0);
  assert.deepEqual(await held(), [[long], 1], 'a finger held on it');
  lifted();
  Object.defineProperty(dom.window.navigator, 'vibrate', { configurable: true, value: vibrate });
  await pass(2400);
  assert.equal(all('[role="tooltip"]').length, 0);
  assert.deepEqual(lines(), [long]);
});

// ---------------------------------------------------------------------------------------------------- where it stands

test('a stack is raised to the lowest place that covers nothing, and not at all where there is none', () => {
  assert.equal(liftOver(800, 48, 60, []), 0);
  assert.equal(liftOver(800, 48, 60, [{ top: 500, bottom: Infinity }]), 308, 'the keyboard: 8 px over it');
  assert.equal(liftOver(800, 48, 60, [{ top: 820, bottom: 900 }]), 0, 'under it is no matter');
  assert.equal(liftOver(800, 48, 60, [{ top: 100, bottom: 700 }]), 0, 'nor is what stands over it');
  assert.equal(liftOver(800, 48, 60, [{ top: 700, bottom: 900 }, { top: 640, bottom: 680 }]), 168, 'between two, no room; over both');
  assert.equal(liftOver(800, 48, 60, [{ top: 700, bottom: 900 }, { top: 400, bottom: 600 }]), 108, 'between two that leave room');
  assert.equal(liftOver(800, 48, 60, [{ top: 90, bottom: 900 }]), null, 'a thing as tall as the window');
});

type Box = readonly [left: number, top: number, width: number, height: number];
/** Gives a place in the window to whatever matches each selector; `drawn` is where it is drawn meanwhile, on its way. */
function placed(boxes: Record<string, Box>, drawn: Record<string, Box> = {}): () => void {
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
  const before = proto.getBoundingClientRect;
  const boxOf = (el: Element, from = boxes) => Object.entries(from).find(([selector]) => el.matches(selector))?.[1];
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const box = boxOf(this, drawn) ?? boxOf(this);
    if (!box) return before.call(this);
    const [left, top, width, height] = box;
    return { left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON() {} } as DOMRect;
  };
  const laid = { offsetTop: 1, offsetHeight: 3 } as const;
  const had = Object.keys(laid).map((name) => [name, Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, name)] as const);
  for (const [name, at] of Object.entries(laid)) Object.defineProperty(dom.HTMLElement.prototype, name, { configurable: true, get(this: HTMLElement) { return boxOf(this)?.[at] ?? 0; } });
  return () => {
    proto.getBoundingClientRect = before;
    for (const [name, was] of had) {
      if (was) Object.defineProperty(dom.HTMLElement.prototype, name, was);
      else delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>)[name];
    }
  };
}
const lift = () => q('.pu-toasts').style.getPropertyValue('--pu-toast-lift');

test('it stands over an open sheet, over the field that is typed in, and goes back down when they have gone', async () => {
  const boxes: Record<string, Box> = { '.pu-toasts': [0, 836, 400, 0], '.pu-toasts__list': [0, 788, 400, 48], '.pu-toast': [100, 788, 200, 48], '.pu-sheet': [0, 500, 400, 344], '#field': [20, 780, 360, 44], '#one': [20, 780, 360, 44] };
  const undo = placed(boxes);
  function Page() {
    const [at, setAt] = useState<string>('closed');
    return h(Fragment, null, h('button', { id: 'sheet', onClick: () => setAt('fit') }, 'Sheet'), h('button', { id: 'shut', onClick: () => setAt('closed') }, 'Shut'), h(Sheet, { title: 'Glow', detents: ['fit'], detent: at as 'fit', onDetent: setAt as never, children: 'Its content' }));
  }
  const t = stage({ page: h(Page) });
  t.show({ title: 'A', duration: 0 });
  assert.equal(lift(), '0px');
  press(q('#sheet'));
  await frames();
  assert.equal(lift(), '344px', '8 px over the sheet');
  press(q('#shut'));
  await pass(1000);
  await frames();
  assert.equal(lift(), '0px');
  act(() => q('#field').focus());
  await frames();
  assert.equal(lift(), '64px', 'a field typed in stays in sight');
  act(() => q('#one').focus());
  await frames();
  assert.equal(lift(), '0px', 'a button under it is no work it hides');
  boxes['#field'] = [20, 780, 80, 44];
  act(() => q('#field').focus());
  await frames();
  assert.equal(lift(), '0px', 'nor is a field beside it');
  undo();
});

test('a surface still on its way is read where it will rest: a sheet as risen, a dialog as grown, with what is typed in it', async () => {
  const boxes: Record<string, Box> = { '.pu-toasts': [0, 876, 1000, 0], '.pu-toasts__list': [0, 840, 1000, 36], '.pu-toast': [400, 840, 200, 36], '.pu-sheet': [200, 500, 600, 400] };
  const drawn: Record<string, Box> = { '.pu-sheet': [200, 844, 600, 400] };
  const undo = placed(boxes, drawn);
  const t = stage({ page: h(Sheet, { title: 'Glow', detents: ['fit'], detent: 'fit', onDetent() {}, children: h('input', { id: 'typed' }) }) });
  t.show({ title: 'A', duration: 0 });
  assert.equal(lift(), '384px', '8 px over 500, with 344 px of its way still to come');
  t.dismiss();
  await pass(100);
  drawn['.pu-sheet'] = [260, 540, 480, 320];
  t.show({ title: 'B', duration: 0 });
  assert.equal(lift(), '384px', 'and drawn at 0.8 of its size, from its middle');
  t.dismiss();
  await pass(100);
  // It fills the window, so its words are covered; the field typed in is not, and moves with it as it grows.
  boxes['.pu-sheet'] = [200, -10, 600, 1000];
  drawn['.pu-sheet'] = [260, 90, 480, 800];
  drawn['#typed'] = [260, 750, 480, 24];
  act(() => q('#typed').focus());
  t.show({ title: 'C', duration: 0 });
  assert.equal(lift(), '69px', '8 px over 815: (750 - 90) / 0.8 under a top that will be at -10');
  undo();
});

test('as the stack is raised, a press on its way does nothing on it', async () => {
  const undo = placed({ '.pu-toasts': [0, 836, 400, 0], '.pu-toasts__list': [0, 788, 400, 48], '.pu-toast': [100, 788, 200, 48], '#field': [20, 780, 360, 44] });
  const t = stage();
  let undone = 0;
  t.show({ title: 'A', undo: () => void (undone += 1) });
  await pass(400);
  act(() => q('#field').focus());
  await frames();
  press(undoOf('A'));
  assert.deepEqual([lift(), undone], ['64px', 0]);
  await pass(700);
  press(undoOf('A'));
  assert.equal(undone, 1);
  undo();
});

test('it does not move under a pointer that rests on it', async () => {
  const undo = placed({ '.pu-toasts': [0, 836, 400, 0], '.pu-toasts__list': [0, 788, 400, 48], '.pu-toast': [100, 788, 200, 48], '#field': [20, 780, 360, 44] });
  const t = stage();
  t.show({ title: 'A', duration: 0 });
  await pass(400);
  hover(line('A'));
  act(() => q('#field').focus());
  await frames();
  assert.equal(lift(), '0px');
  leave(line('A'));
  await frames();
  assert.equal(lift(), '64px', 'once it has gone');
  undo();
});

test('it is drawn over a modal surface and its scrim and is live in it, and under what is opened over that', async () => {
  function Page() {
    const [open, setOpen] = useState(false);
    return h(
      Fragment,
      null,
      h('button', { id: 'open', onClick: () => setOpen(true) }, 'Open'),
      h(Dialog, { open, onClose: () => setOpen(false), title: 'New preset', children: h(Popover, { label: 'More', title: 'More', trigger: h(Button, { id: 'more', children: 'More' }), children: 'Its content' }) }),
    );
  }
  const t = stage({ page: h(Page) });
  t.show({ title: 'A', duration: 0 });
  const region = q('.pu-toasts');
  assert.equal(region.style.zIndex, '', 'its own place in the order');
  press(q('#open'));
  await frames();
  assert.equal(region.style.zIndex, 'calc(var(--pu-z-modal) + 2)');
  assert.equal(region.inert, false, 'the page is out of reach, and it is not');
  press(q('#more'));
  await frames();
  assert.equal(region.style.zIndex, 'calc(var(--pu-z-modal) + 2)', 'under the popover, whose layer is 3');
  assert.equal(q('.pu-popover').style.getPropertyValue('--pu-layer'), '1');
});

test('a press on its action over an open dialog or sheet runs it and closes neither; one whose time ran out as the press came, too', async () => {
  const undoBoxes = placed({ '.pu-toast': [100, 788, 200, 48] });
  const closed: string[] = [];
  function Page() {
    return h(
      Fragment,
      null,
      h(Dialog, { open: true, onClose: (why) => void closed.push(why), title: 'New preset' }),
      h(Sheet, { modal: true, title: 'Glow', detents: ['fit'], detent: 'fit', onDetent: (to) => void closed.push(to), children: 'Its content' }),
    );
  }
  const t = stage({ page: h(Page) });
  await frames();
  let run = 0;
  const action = { label: 'Show it', run: () => void (run += 1) };
  const both = [q('.pu-dialog__scrim'), q('.pu-sheet__scrim')];
  t.show({ title: 'A', action });
  await pass(400);
  press(undoOf('A'));
  assert.deepEqual([run, closed], [1, []]);
  await pass(700);

  // On its way out, it stands again for the press: a finger's too, which stays down for longer than it was to be drawn.
  t.show({ title: 'B', action });
  await pass(8050);
  assert.deepEqual([lines(), going()], [[], ['B']]);
  const act$ = q('.pu-toast__act');
  goesDown(act$);
  assert.deepEqual(lines(), ['B']);
  await pass(300);
  assert.ok(act$.isConnected);
  lifts(act$);
  assert.deepEqual([run, closed], [2, []]);
  await pass(700);
  assert.deepEqual([lines(), going()], [[], []]);

  // One caught beside its button has 1.5 s from the lift, and goes.
  t.show({ title: 'C', action });
  await pass(8050);
  goesDown(all('.pu-toast').at(-1)!);
  lifts(all('.pu-toast').at(-1)!);
  await pass(1700);
  assert.deepEqual(lines(), ['C']);
  await pass(300);
  assert.deepEqual([lines(), going()], [[], []]);

  // Gone a moment ago: the press lands on what stood under it, and does nothing there. Then it is a press as any other.
  t.show({ title: 'D', action });
  await pass(8200);
  assert.equal(q('.pu-toast'), null);
  for (const scrim of both) {
    goesDown(scrim);
    lifts(scrim);
  }
  assert.deepEqual([run, closed], [2, []]);
  await pass(500);
  goesDown(both[1]!);
  lifts(both[1]!);
  assert.deepEqual([run, closed], [2, ['closed']]);
  undoBoxes();
});

test('a press that begins just after one has gone is stopped to its end, however long it is held, and nothing listens once it is over', async () => {
  const undoBoxes = placed({ '.pu-toast': [100, 788, 200, 48] });
  const heardOn: string[] = [];
  const t = stage({ page: h('button', { id: 'under' }) });
  const under = q('#under');
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick']) under.addEventListener(type, () => void heardOn.push(type));
  const watch = attachedListeners();
  const goes = async () => {
    t.show({ title: 'A' });
    await pass(5100);
    assert.equal(q('.pu-toast'), null);
  };
  for (const pointerType of ['mouse', 'touch']) {
    const by = { ...finger, pointerType };
    const send = (type: string, more: object = {}) => fire(under, new dom.PointerEvent(type, { ...by, detail: 1, ...more }));

    // Down before the end of the 350 ms, up after it.
    await goes();
    await pass(240);
    send('pointerdown', { buttons: 1 });
    await pass(150);
    for (const type of ['pointerup', 'mouseup', 'click', 'dblclick']) send(type);
    assert.deepEqual(heardOn, [], `${pointerType}: nothing of it`);
    await pass(1);
    assert.deepEqual(watch.byType(), {});
    for (const type of ['pointerdown', 'pointerup', 'click']) send(type);
    assert.deepEqual(heardOn.splice(0), ['pointerdown', 'pointerup', 'click'], 'the next is a press as any other');

    // Up before the end, its click after it.
    await goes();
    await pass(200);
    send('pointerdown', { buttons: 1 });
    await pass(40);
    send('pointerup');
    await pass(120);
    send('click');
    assert.deepEqual(heardOn, []);
    await pass(1);
    assert.deepEqual(watch.byType(), {});

    // One that lifts and makes no click is waited for a moment; one the system takes away, not at all.
    await goes();
    await pass(240);
    send('pointerdown', { buttons: 1 });
    await pass(150);
    send('pointerup');
    await pass(290);
    assert.notDeepEqual(watch.byType(), {});
    await pass(20);
    assert.deepEqual(watch.byType(), {});
    await goes();
    await pass(240);
    send('pointerdown', { buttons: 1 });
    await pass(150);
    assert.notDeepEqual(watch.byType(), {});
    send('pointercancel');
    assert.deepEqual([watch.byType(), heardOn], [{}, []]);
  }
  watch.stop();
  undoBoxes();
});

test('a press stopped where one stood is stopped wherever it is let go; the next one is its own', async () => {
  const undoBoxes = placed({ '.pu-toast': [100, 788, 200, 48] });
  let pressed = 0;
  const t = stage({ page: h('button', { id: 'under', onClick: () => void (pressed += 1) }) });
  const under = q('#under');
  for (const pointerType of ['mouse', 'touch']) {
    const send = (type: string, clientY: number, more: object = {}) => fire(under, new dom.PointerEvent(type, { ...finger, pointerType, detail: 1, clientY, ...more }));
    for (const late of [0, 400]) {
      t.show({ title: 'A' });
      await pass(5200);
      send('pointerdown', 820, { buttons: 1 });
      await pass(late);
      for (const type of ['pointerup', 'mouseup', 'click']) send(type, 600);
      assert.equal(pressed, 0, `${pointerType}, held ${late} ms`);
      // At once, beside the place.
      for (const type of ['pointerdown', 'pointerup', 'click']) send(type, 600);
      assert.equal(pressed, 1);
      pressed = 0;
      await pass(1000);
    }
  }
  undoBoxes();
});

test('a finger stopped there whose lift is never heard stops no later press: a new touch ends it, a second finger does not', async () => {
  const undoBoxes = placed({ '.pu-toast': [100, 788, 200, 48] });
  let pressed = 0;
  const t = stage({ page: h('button', { id: 'under', onClick: () => void (pressed += 1) }) });
  const send = (type: string, more: object = {}) => fire(q('#under'), new dom.PointerEvent(type, { ...finger, detail: 1, ...more }));
  for (const late of [0, 400]) {
    pressed = 0;
    t.show({ title: 'A' });
    await pass(5200);
    send('pointerdown', { buttons: 1 });
    await pass(late);
    send('pointerdown', { buttons: 1, pointerId: 6, isPrimary: false, clientY: 600 });
    send('click');
    assert.equal(pressed, 0, `beside it, after ${late} ms`);
    // Neither has a pointerup, nor a pointercancel.
    for (const type of ['pointerdown', 'pointerup', 'click']) send(type, { pointerId: 7, clientY: 600 });
    assert.equal(pressed, 1, `anew, after ${late} ms`);
    await pass(1000);
  }
  undoBoxes();
});

test('a text under the title is said with it, is part of what is the same line, and makes a toast as tall as it is', async () => {
  const sizes = Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, 'offsetHeight');
  Object.defineProperty(dom.HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return this.matches('.pu-toast') ? (this.hasAttribute('data-text') ? 50 : 36) : 0; } });
  const t = stage();
  const under = () => all('.pu-toast[data-state="open"]').map((el) => el.style.getPropertyValue('--pu-toast-under'));
  const tall = () => q('.pu-toasts__list').style.getPropertyValue('--pu-toasts-tall');
  t.show({ title: 'A', duration: 0 });
  t.show({ title: 'B', duration: 0 });
  assert.deepEqual([under(), tall(), q('.pu-toast').hasAttribute('data-text')], [['', ''], '', false], 'with none, a count of lines');
  const c = t.show({ title: 'C', text: 'More of it', duration: 0 });
  assert.deepEqual([under(), tall()], [['102px', '58px', '0px'], '138px']);
  assert.equal(line('CMore of it').querySelector('.pu-toast__text')!.textContent, 'More of it');
  await pass(200);
  assert.ok(heard().includes('More of it'));
  t.show({ title: 'C', text: 'Something else', duration: 0 });
  assert.equal(lines().length, 3);
  assert.deepEqual(lines().slice(-2), ['CMore of it', 'CSomething else'], 'the same title over another text is another line');
  t.dismiss(c);
  t.dismiss();
  await pass(200);
  t.show({ title: 'D', duration: 0 });
  assert.deepEqual([under(), tall()], [[''], '']);
  if (sizes) Object.defineProperty(dom.HTMLElement.prototype, 'offsetHeight', sizes);
});

test('the end side and a second line are written on the region only where they are asked for', () => {
  stage().show('A');
  assert.deepEqual([q('.pu-toasts').style.getPropertyValue('--pu-toast-end'), q('.pu-toasts').hasAttribute('data-lines')], ['', false]);
  cleanup();
  stage({ end: 320, lines: 2 }).show('A');
  assert.deepEqual([q('.pu-toasts').style.getPropertyValue('--pu-toast-end'), q('.pu-toasts').getAttribute('data-lines')], ['320px', '2']);
});

test('one that was put away, not one whose time ran out, is not caught again; nor is one whose act was undone meanwhile', async () => {
  const t = stage({ keys: true });
  const id = t.show({ title: 'A', undo: () => {} });
  await pass(400);
  t.dismiss(id);
  assert.equal(q('.pu-toast').inert, true);
  goesDown(q('.pu-toast'));
  assert.deepEqual([lines(), going()], [[], ['A']]);
  lifts(q('.pu-toast'));
  await pass(700);
  let at = 1;
  act(() => void t.show({ title: 'B', undo: t.history.push({ label: 'B', undo: () => void (at = 0), redo: () => void (at = 1) }) as () => unknown }));
  await pass(8050);
  assert.deepEqual(going(), ['B']);
  act(() => void t.history.undo());
  goesDown(q('.pu-toast'));
  assert.deepEqual([at, lines(), going()], [0, [], ['B']]);
});

test('it clears what the application keeps at the foot, in the scope it was put in from the first moment it is measured', () => {
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
  const before = proto.getBoundingClientRect;
  const measured: (string | null)[] = [];
  proto.getBoundingClientRect = function (this: HTMLElement) {
    if (this.matches('.pu-toast')) measured.push(this.closest('[data-density]')?.getAttribute('data-density') ?? null);
    return before.call(this);
  };
  const t = stage({ bottom: 180, wrap: (node) => h('div', { 'data-theme': 'light', 'data-density': 'touch', dir: 'rtl' }, node) });
  t.show('A');
  proto.getBoundingClientRect = before;
  assert.equal(measured[0], 'touch');
  const region = q('.pu-toasts');
  assert.equal(region.style.getPropertyValue('--pu-toast-foot'), '180px');
  assert.deepEqual([region.getAttribute('data-theme'), region.getAttribute('data-density'), region.getAttribute('dir')], ['light', 'touch', 'rtl']);
});

// ------------------------------------------------------------------------------------------------ what it leaves behind

test('with nothing to show it listens to nothing, and an application unmounted leaves nothing', async () => {
  const watch = attachedListeners();
  const t = stage();
  const rest = watch.byType();
  assert.deepEqual(rest, {});
  t.show({ title: 'A', undo() {} });
  assert.notDeepEqual(watch.byType(), {});
  await pass(8100);
  assert.equal(all('.pu-toasts').length, 0);
  assert.deepEqual(watch.byType(), {});
  t.show({ title: 'B', undo() {} });
  focusByKeys(q('#one'));
  typed(active(), 'F6');
  t.unmount();
  assert.deepEqual(watch.byType(), {});
  watch.stop();
  assert.equal(all('.pu-toasts, .pu-toast').length, 0);
  let ran = false;
  assert.doesNotThrow(() => act(() => void t.toasts.show({ title: 'C', undo: () => void (ran = true) })), 'a late answer finds nobody, and says nothing');
  await pass(10_000);
  assert.equal(ran, false);
});

test('a line said as the page mounts is shown, once in StrictMode too, and has its time', async () => {
  function Early() {
    const toasts = useToast();
    useEffect(() => void toasts.show('Saved here'), []);
    useEffect(() => void toasts.show({ id: 'welcome', title: 'Welcome back', undo() {} }), []);
    return null;
  }
  stage({ strict: true, page: h(Early) });
  // A page mounted twice says both twice: the same words are one line, and so is the same id.
  assert.deepEqual(lines(), ['Saved here', 'Welcome back']);
  await pass(4999);
  assert.deepEqual(lines(), ['Saved here', 'Welcome back']);
  await pass(1);
  assert.deepEqual(lines(), ['Welcome back']);
  await pass(3100);
  assert.equal(all('.pu-toasts').length, 0);
});

test('useToast gives one object for good, and outside a Toaster says what is missing', () => {
  const t = stage();
  const { toasts } = t;
  t.show('A');
  assert.ok(t.toasts === toasts);
  cleanup();
  const { error } = console;
  console.error = () => {};
  function Lost() {
    useToast();
    return null;
  }
  assert.throws(() => mount(h(Lost)), /has no Toaster over it/);
  console.error = error;
});

test('an undo and an action together: the Undo alone, and a word to the developer', () => {
  const { warn } = console;
  const warned: string[] = [];
  console.warn = (words: string) => void warned.push(words);
  const t = stage();
  t.show({ title: 'Both of them', undo() {}, action: { label: 'Show', run() {} } });
  t.show({ title: 'Both of them', undo() {}, action: { label: 'Show', run() {} } });
  console.warn = warn;
  assert.equal(undoOf('Both of them').textContent, 'Undo');
  assert.equal(warned.length, 1);
  assert.match(warned[0]!, /one thing to press/);
});

test('the server’s markup is the page and one hidden element, and takes it up without a word', async () => {
  const tree = () => h(Toaster, { children: h('main', null, 'The page') });
  const html = renderToString(tree());
  assert.equal(html, '<main>The page</main><span hidden="" data-pu-toaster-home=""></span>');
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const { error } = console;
  const said: unknown[] = [];
  console.error = (...words: unknown[]) => void said.push(words);
  let root!: ReturnType<typeof hydrateRoot>;
  await act(async () => void (root = hydrateRoot(host, tree())));
  console.error = error;
  assert.deepEqual(said, []);
  act(() => root.unmount());
  host.remove();
});

test('a field of a dialog that says it was saved: the line stands over the page as the dialog goes, and holds nothing back', async () => {
  function Page() {
    const [open, setOpen] = useState(false);
    const toasts = useToast();
    return h(
      Fragment,
      null,
      h('button', { id: 'open', onClick: () => setOpen(true) }, 'Open'),
      h(Dialog, {
        open,
        onClose: () => setOpen(false),
        title: 'New preset',
        children: h(TextField, { label: 'Name', value: 'Glow', onCommit() {} }),
        footer: h(Button, { id: 'save', onClick: () => { setOpen(false); toasts.show('Saved'); }, children: 'Save' }),
      }),
    );
  }
  stage({ page: h(Page) });
  focusByKeys(q('#open'));
  press(q('#open'));
  await frames();
  await pass(600);
  press(q('#save'));
  await pass(200);
  await frames();
  assert.deepEqual(lines(), ['Saved']);
  same(active(), q('#open'), 'the keyboard is where the dialog was opened from');
  assert.equal(q('.pu-toasts').style.zIndex, '');
});
