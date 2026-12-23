// AnswererChip: the name in every state, before anything else and never without it; one sign in one box; a sheet that
// opens from the chip and gives the keyboard back to it, or no press at all; a change of the state said once; and the
// chip beside a message being written, which it neither sends, nor loses, nor stops.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, createRef, StrictMode, type ReactNode } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { AnswererChip, type AnswererChipProps, type AnswererState } from './answerer-chip.ts';
import { CHAT_MESSAGES } from './chat-messages.ts';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { chat, pressOn, tidy as unmountAll } from './composer.test-helper.ts';
import { MessagesProvider } from './messages-provider.ts';
import { focusByKeys, mountTree, placeAt, sizeAll } from './render.test-helper.ts';
import { SECOND_MS } from './second-press.ts';

const pass = (ms: number): void =>
  act(() => {
    for (let at = 0; at < ms; at += 16) runFrame();
    mock.timers.tick(ms);
  });
useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  unmountAll();
  pass(2 * SECOND_MS);
  mock.timers.reset();
});

const STATES: readonly AnswererState[] = ['connected', 'working', 'connecting', 'not-connected', 'update', 'offline'];
const all = (selector: string): HTMLElement[] => Array.from(dom.document.querySelectorAll<HTMLElement>(selector));
const q = (selector: string): HTMLElement | null => all(selector)[0] ?? null;
const chip = (): HTMLElement => q('.pu-answerer')!;
const is = (el: Element | null): boolean => dom.document.activeElement === el;
const region = (): string => q('[data-pop-ui-announcer]')?.textContent ?? '';
const said = (): string => {
  pass(200);
  const words = region();
  const at = q('[data-pop-ui-announcer]');
  if (at) at.textContent = '';
  return words;
};

type Given = Partial<AnswererChipProps>;
const draw = (more: Given = {}): ReactNode => h(AnswererChip, { name: 'Ada', state: 'connected', detail: 'Large · High', ...more });
const show = (more: Given = {}, density = 'compact') => {
  const t = mountTree(h('div', { 'data-density': density }, draw(more)));
  return { ...t, set: (next: Given) => t.render(h('div', { 'data-density': density }, draw({ ...more, ...next }))) };
};
const sheet = h('button', { id: 'inside' }, 'Another model');

/** A key on what has the keyboard, with what a browser does of it: ↵ and Space press a button. */
function key(name: string, more: { repeat?: boolean } = {}): KeyboardEvent {
  const el = dom.document.activeElement as HTMLElement;
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, key: name, ...more });
  act(() => {
    el.dispatchEvent(event);
    if (name === 'Enter' && !event.defaultPrevented && el.localName === 'button') el.click();
  });
  return event;
}
const lift = (name: string): void =>
  act(() => {
    const el = dom.document.activeElement as HTMLElement;
    const event = new dom.KeyboardEvent('keyup', { bubbles: true, cancelable: true, key: name });
    el.dispatchEvent(event);
    if (name === ' ' && !event.defaultPrevented && el.localName === 'button') el.click();
  });

// ------------------------------------------------------------------------------------------------- what is drawn

test('in every state the name comes first, whole, after one sign; the detail follows it while it can answer, else the word of the state', () => {
  const t = show();
  const drawn = STATES.map((state) => {
    t.set({ state });
    assert.deepEqual(Array.from(chip().children).map((el) => el.className), ['pu-answerer__sign', 'pu-answerer__name', 'pu-answerer__after'], state);
    assert.equal(chip().dataset.state, state);
    assert.equal(q('.pu-answerer__name')!.textContent, 'Ada');
    return [state, q('.pu-answerer__after')!.textContent, chip().getAttribute('aria-label')];
  });
  assert.deepEqual(drawn, [
    ['connected', '·Large · High', 'Ada, Large · High: Connected'],
    ['working', '·Large · High', 'Ada, Large · High: Working'],
    ['connecting', '·Connecting…', 'Ada: Connecting…'],
    ['not-connected', '·Not connected', 'Ada: Not connected'],
    ['update', '·Update needed', 'Ada: Update needed'],
    ['offline', '·Offline', 'Ada: Offline'],
  ]);
});

test('its sign is decoration: a dot the stylesheet draws, or the whole ring of the Spinner while it works', () => {
  const t = show();
  for (const state of STATES) {
    t.set({ state });
    const sign = q('.pu-answerer__sign')!;
    assert.equal(sign.getAttribute('aria-hidden'), 'true');
    assert.deepEqual(Array.from(sign.children).map((el) => el.className), state === 'working' ? ['pu-spinner'] : [], state);
  }
});

test('with no detail nothing follows the name, no dot between them either; a state it does not know draws the name alone, and says nothing', () => {
  const t = show({ detail: '' });
  assert.deepEqual([chip().textContent, chip().getAttribute('aria-label')], ['Ada', 'Ada: Connected']);
  t.set({ state: 'asleep' as AnswererState });
  assert.deepEqual([chip().textContent, chip().getAttribute('aria-label')], ['Ada', 'Ada']);
  assert.equal(said(), '');
  t.set({ state: 'offline' });
  pass(200);
  const offline = region();
  t.set({ state: 'asleep' as AnswererState });
  pass(200);
  assert.deepEqual([Boolean(offline), region()], [true, offline], 'nor does it take back what was said');
});

test('the words are the chat’s, any of them replaced; in none of its own is the one who answers called an agent', () => {
  const named = (name: string, _detail: string | undefined, state: string): string => `${name} (${state})`;
  const t = mountTree(h(MessagesProvider, { messages: { chat: { answerer: { offline: 'Hors ligne' }, answererNamed: named } } } as never, draw({ state: 'offline' })));
  assert.deepEqual([chip().textContent, chip().getAttribute('aria-label')], ['Ada·Hors ligne', 'Ada (Hors ligne)']);
  t.render(h(MessagesProvider, { messages: { chat: { answerer: { offline: 'Hors ligne' } } } } as never, draw({ state: 'update' })));
  assert.equal(chip().textContent, 'Ada·Update needed', 'the other states keep theirs');
  const words = Object.values(CHAT_MESSAGES).flatMap((word) => (typeof word === 'string' ? [word] : typeof word === 'object' ? Object.values(word) : [String(word)]));
  assert.ok(words.length > 40 && !words.some((word) => /agent/i.test(String(word))));
});

test('without a sheet it is a status and no more: not a button, not on ⇥’s way, nothing is opened, and what it says is not said a second time by it', () => {
  const t = show({ more: 'Answers on this computer.' });
  assert.deepEqual([chip().localName, chip().getAttribute('role'), chip().getAttribute('aria-live'), chip().tabIndex, chip().getAttribute('aria-haspopup')], ['span', 'status', 'off', -1, null]);
  assert.equal(q('.pu-answerer__opens'), null);
  pressOn(chip());
  assert.equal(q('[role="dialog"]'), null);
  assert.equal(dom.document.getElementById(chip().getAttribute('aria-describedby')!)?.textContent, 'Answers on this computer.');
  t.set({ sheet: null });
  assert.equal(chip().localName, 'span', 'no sheet is no sheet');
  t.set({ sheet });
  assert.deepEqual([chip().localName, chip().getAttribute('type'), chip().getAttribute('role')], ['button', 'button', null]);
  assert.ok(q('.pu-answerer__opens'));
});

test('what a server draws of each state comes up in the browser without a word', async () => {
  for (const state of STATES) {
    for (const given of [{}, { sheet, more: 'Answers on this computer.' }]) {
      const tree = h(StrictMode, null, draw({ state, ...given }));
      const host = dom.document.createElement('div');
      host.innerHTML = renderToString(tree);
      assert.match(host.textContent ?? '', /^Ada·/);
      dom.document.body.append(host);
      const faults: unknown[] = [];
      let root: Root | undefined;
      await act(async () => {
        root = hydrateRoot(host, tree, { onRecoverableError: (fault) => faults.push(String(fault)) });
      });
      act(() => root!.unmount());
      host.remove();
      assert.deepEqual(faults, [], state);
    }
  }
  assert.equal(said(), '', 'and says nothing: that is how it stood');
});

// ------------------------------------------------------------------------------------------------- what it opens

test('a press opens its sheet, named Who answers, and the keyboard goes into it; Esc takes both back', () => {
  const heard: boolean[] = [];
  const own = createRef<HTMLElement>();
  show({ sheet, onOpenChange: (open) => heard.push(open), ref: own, state: 'not-connected' });
  assert.ok(own.current === chip(), 'the ref is the chip');
  assert.deepEqual([chip().getAttribute('aria-haspopup'), chip().getAttribute('aria-expanded'), chip().getAttribute('aria-controls')], ['dialog', 'false', null]);
  act(() => chip().focus());
  pressOn(chip());
  const dialog = q('[role="dialog"]')!;
  assert.deepEqual([dialog.getAttribute('aria-label'), dialog.querySelector('.pu-popover__title')?.textContent], ['Who answers', 'Who answers']);
  assert.ok(is(q('#inside')));
  assert.deepEqual([chip().getAttribute('aria-expanded'), chip().getAttribute('aria-controls')], ['true', dialog.id]);
  assert.equal(chip().dataset.state, 'not-connected', 'its state is the answerer’s, not the sheet’s');
  key('Escape');
  assert.equal(q('[role="dialog"]'), null);
  assert.ok(is(chip()));
  assert.deepEqual(heard, [true, false]);
});

test('↵ and Space open it; ↵ held opens it once and presses nothing in it', () => {
  let inside = 0;
  show({ sheet: h('button', { id: 'inside', onClick: () => (inside += 1) }, 'Another model') });
  act(() => chip().focus());
  key('Enter');
  assert.ok(is(q('#inside')));
  key('Enter', { repeat: true });
  key('Enter', { repeat: true });
  assert.equal(inside, 0);
  lift('Enter');
  key('Escape');
  key(' ');
  lift(' ');
  assert.ok(q('[role="dialog"]') && is(q('#inside')));
});

test('opened from outside, it opens when it is told to; told nothing back, it stays as it is given', () => {
  const heard: boolean[] = [];
  const t = show({ sheet, open: false, onOpenChange: (open) => heard.push(open) });
  pressOn(chip());
  assert.deepEqual([heard, q('[role="dialog"]')], [[true], null]);
  t.set({ open: true });
  assert.ok(q('[role="dialog"]'));
  t.unmount();
  show({ sheet, defaultOpen: true });
  assert.ok(q('[role="dialog"]'));
});

test('its sheet stands over it, or on the side it is given', () => {
  const undo = sizeAll('pu-popover', 260, 120);
  try {
    for (const side of [undefined, 'top', 'bottom'] as const) {
      const t = show({ sheet, ...(side ? { side } : {}) });
      placeAt(chip(), { left: 300, top: 400, width: 100, height: 24 });
      pressOn(chip());
      assert.equal(q('.pu-popover')!.getAttribute('data-side'), side ?? 'top');
      t.unmount();
    }
  } finally {
    undo();
  }
});

test('under a finger what it opens comes up from the foot of the page, with the same name over it', () => {
  show({ sheet }, 'touch');
  pressOn(chip(), { pointerType: 'touch' });
  pass(600);
  assert.equal(q('.pu-popover'), null);
  assert.equal(q('.pu-sheet [role="heading"], .pu-sheet__title')?.textContent, 'Who answers');
  assert.ok(q('.pu-sheet #inside'));
});

// ---------------------------------------------------------------------------------------------- what is shown of it

test('its tooltip says the name and the state in words, and its sentence; not over its open sheet', () => {
  show({ sheet, more: 'Answers on this computer.' });
  const over = (): void => act(() => void chip().dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerId: 1, pointerType: 'mouse' })));
  over();
  pass(300);
  assert.equal(q('[role="tooltip"]'), null, 'after a rest');
  pass(100);
  assert.deepEqual(all('.pu-tooltip__name, .pu-tooltip__more').map((el) => el.textContent), ['Ada · Connected', 'Answers on this computer.']);
  pressOn(chip());
  over();
  pass(800);
  assert.equal(q('[role="tooltip"]'), null);
});

test('what is cut of the detail is the tooltip’s to say, found as the pointer or the keyboard comes to it', () => {
  show({ sheet, detail: 'A model with a long name', more: 'Answers on this computer.' });
  const after = q('.pu-answerer__after')!;
  Object.defineProperties(after, { scrollWidth: { value: 120, configurable: true }, clientWidth: { value: 60, configurable: true } });
  focusByKeys(chip());
  pass(50);
  assert.deepEqual(all('.pu-tooltip__more').map((el) => el.textContent), ['A model with a long name', 'Answers on this computer.']);
});

// --------------------------------------------------------------------------------------------------- what is said

test('a new state is announced, once and in its turn; not the state it came with, nor another detail', () => {
  const t = show();
  assert.equal(said(), '');
  t.set({ detail: 'Small' });
  assert.equal(said(), '');
  const told = (['not-connected', 'connecting', 'connected', 'update', 'offline', 'connected'] as const).map((state) => {
    t.set({ state });
    const first = said();
    t.set({ state, detail: 'Again' });
    assert.equal(said(), '', 'once');
    return first;
  });
  assert.deepEqual(told, ['Ada, not connected', 'Ada, connecting…', 'Ada, connected', 'Ada, update needed', 'Ada, offline', 'Ada, connected']);
  assert.equal(q('[data-pop-ui-announcer]')!.getAttribute('aria-live'), 'polite');
});

test('work is said as it starts, not as it ends, nor each time it goes on within one answer; the next answer’s is said', () => {
  const t = show();
  t.set({ state: 'working' });
  assert.equal(said(), 'Ada, working');
  for (const rest of [16, 900, 2400]) {
    t.set({ state: 'connected' });
    assert.equal(said(), '', 'what it answered says that it has');
    pass(rest);
    t.set({ state: 'working' });
    assert.equal(said(), '', `on again after ${rest} ms`);
  }
  t.set({ state: 'connected' });
  pass(5000);
  t.set({ state: 'working' });
  assert.equal(said(), 'Ada, working');
  t.set({ state: 'offline' });
  assert.equal(said(), 'Ada, offline', 'an end that is not one is said');
  t.set({ state: 'working' });
  assert.equal(said(), 'Ada, working', 'and that it goes on');
});

// ----------------------------------------------------------------------------------------- beside a message being written

test('beside a message: its sheet opens and closes with the text, the caret and the files as they were; nothing is sent, and its Esc stops no answer', () => {
  const c = chat({ value: 'Slower', end: draw({ sheet }), working: true, attachments: [{ id: 'a', label: 'bay.png' }] });
  c.focus();
  c.field().setSelectionRange(2, 2);
  pressOn(chip());
  assert.ok(is(q('#inside')));
  key('Escape');
  assert.equal(q('[role="dialog"]'), null);
  assert.ok(is(chip()));
  assert.deepEqual([c.text(), c.field().selectionStart, c.heard.sent.length, c.heard.stops], ['Slower', 2, 0, 0]);
  key('Escape');
  assert.equal(c.heard.stops, 1, 'with the sheet closed, Esc is the chat’s again');
});

test('beside a message, with nothing to open, a press on it is a press on the box: the field takes the keyboard', () => {
  const c = chat({ value: 'Slower', end: draw() });
  pressOn(q('.pu-answerer__name')!);
  assert.ok(is(c.field()));
});

test('what is typed, pasted or let go in its sheet is the sheet’s: the message hears none of it', () => {
  const files: string[] = [];
  const c = chat({ value: 'Slower', working: true, onFiles: (given) => files.push(...given.map((file) => file.name)), end: draw({ sheet: h('input', { id: 'inside' }) }) });
  pressOn(chip());
  const field = q('#inside')!;
  const carried = { files: [new dom.File(['x'], 'bay.png', { type: 'image/png' })], items: [], types: ['Files'], getData: () => '' };
  for (const type of ['paste', 'drop']) {
    const event = new dom.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, type === 'paste' ? 'clipboardData' : 'dataTransfer', { value: carried });
    act(() => void field.dispatchEvent(event));
  }
  key('Enter');
  assert.deepEqual([files, c.text(), c.heard.sent.length, c.heard.stops], [[], 'Slower', 0, 0]);
});
