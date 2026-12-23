// Composer: one message, once, whatever sends it and however the application answers; Stop never taken for Send, nor
// Send for Stop; held, it takes words and sends none; the keys of an input method its own; the chips and the lines that
// wait, and where the keyboard goes as they leave; its menus; the same elements in every housing; what the server
// sends of each state, made alive without a word.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { chat, pointerOn, pressOn, tidy as unmountAll, unheard, WAYS, type Given } from './composer.test-helper.ts';
import { ComposerHousingContext, type ComposerHousing } from './composer-housing.ts';
import { Composer, type ComposerProps } from './composer.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { rememberOpener, returnFocus } from './focus.ts';
import { fakeResize } from './frame.test-helper.ts';
import type { MenuEntry } from './menu.ts';
import { focusByKeys, placeAt, rightClick, sizeAll } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { SECOND_MS } from './second-press.ts';
import type { Attachment } from './talk-model.ts';

/** Time passes: the page's clock and its timers together. */
const pass = (ms: number): void =>
  act(() => {
    for (let at = 0; at < ms; at += 16) runFrame();
    mock.timers.tick(ms);
  });
/** The chat goes, and a moment passes: what a press left on the watch is off. */
const tidy = (): void => {
  unmountAll();
  pass(2 * SECOND_MS);
};
useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  tidy();
  mock.timers.reset();
});
const FILES: Attachment[] = [
  { id: 'a', label: 'bay.png', thumb: h('svg') },
  { id: 'b', label: 'Title', icon: h('svg') },
];
const ADD: MenuEntry[] = [
  { id: 'layer', label: 'A layer' },
  { id: 'file', label: 'A file' },
];
const words = (c: ReturnType<typeof chat>): string[] => c.heard.sent.map((m) => m.text);
const q = (selector: string): HTMLElement | null => dom.document.querySelector<HTMLElement>(selector);
const all = (selector: string): HTMLElement[] => Array.from(dom.document.querySelectorAll<HTMLElement>(selector));
/** What something is described by, in words. */
const described = (el: Element): string | null => {
  const id = el.getAttribute('aria-describedby');
  return id === null ? null : (dom.document.getElementById(id)?.textContent ?? 'NOTHING');
};
const HELD = 'Ada is away.';

// ------------------------------------------------------------------------------------------------ one message, once

test('↵ sends the text with its attachments, once; ⇧ ↵ and ⌥ ↵ make a line; the field is empty after it and keeps the keyboard', () => {
  for (const way of WAYS) {
    const c = chat({ attachments: FILES }, way);
    c.focus();
    c.type('one');
    c.key('Enter', { shiftKey: true });
    c.type('two');
    c.key('Enter', { altKey: true });
    c.type('three');
    assert.deepEqual([c.text(), c.heard.sent.length], ['one\ntwo\nthree', 0], way);
    c.key('Enter');
    assert.equal(c.heard.sent.length, 1, way);
    assert.deepEqual(c.heard.sent[0]!.text, 'one\ntwo\nthree');
    assert.deepEqual(c.heard.sent[0]!.attachments.map((a) => a.id), ['a', 'b']);
    c.tick();
    assert.equal(c.text(), '', way);
    assert.ok(dom.document.activeElement === c.field(), way);
    tidy();
  }
});

test('whatever presses twice sends one message: ↵ held, ↵ twice, a double press, ↵ and a press together, a press of another pointer', () => {
  const bursts: Record<string, (c: ReturnType<typeof chat>) => void> = {
    '↵ held': (c) => {
      c.key('Enter');
      for (let i = 0; i < 5; i += 1) c.key('Enter', { repeat: true });
    },
    '↵ twice': (c) => {
      c.key('Enter');
      c.key('Enter');
    },
    'a double press': (c) => {
      pressOn(c.button());
      pressOn(c.button(), { x: 41 });
    },
    '↵ and a press': (c) => {
      c.key('Enter');
      pressOn(c.button());
    },
    'a press and ↵': (c) => {
      pressOn(c.button());
      c.key('Enter');
    },
    'two fingers': (c) => {
      pointerOn(c.button(), 'down', { x: 30, pointerType: 'touch' });
      pointerOn(c.button(), 'down', { x: 50, pointerType: 'touch' });
      pointerOn(c.button(), 'click', { x: 30 });
      pointerOn(c.button(), 'click', { x: 50 });
    },
    '⌘ ↵ and ↵': (c) => {
      c.key('Enter', { metaKey: true });
      c.key('Enter');
    },
  };
  for (const way of WAYS)
    for (const [name, burst] of Object.entries(bursts)) {
      // The answer begins as the message is sent, as in a chat: Send becomes Stop under the second press.
      for (const answers of [false, true]) {
        const c = chat({ attachments: FILES, onSend: () => void (answers && c.set({ working: true })) }, way);
        c.focus();
        c.type('go');
        burst(c);
        c.tick();
        assert.deepEqual(words(c), ['go'], `${name}, ${way}, ${answers ? 'answered' : 'not answered'}`);
        assert.equal(c.heard.stops, 0, `${name}, ${way}: nothing is stopped`);
        tidy();
      }
    }
});

test('what sends presses nothing after it: not the second press of a double one on what has come under it, nor ↵ held on what the keyboard went to', () => {
  let pressed = 0;
  const c = chat({ onSend: () => void q('#beside')!.focus() }, 'at once', { beside: h('button', { id: 'beside', onClick: () => void (pressed += 1) }) });
  c.focus();
  c.type('go');
  pressOn(c.button());
  // (A chat that begins puts its field at the foot of the window: something else is where Send was.)
  pressOn(q('#beside')!);
  assert.deepEqual([words(c), pressed], [['go'], 0]);
  pass(SECOND_MS);
  pressOn(q('#beside')!);
  assert.equal(pressed, 1, 'half a second later it is a press of its own');
  c.focus();
  c.type('on');
  c.key('Enter');
  assert.ok(dom.document.activeElement === q('#beside'));
  assert.ok(c.key('Enter', { repeat: true }).defaultPrevented, 'a browser would press the button by it');
  act(() => void dom.dispatchEvent(new dom.KeyboardEvent('keyup', { key: 'Enter' })));
  assert.ok(!c.key('Enter').defaultPrevented);
});

test('↵ held as the field gets the keyboard sends nothing, and makes no line', () => {
  const c = chat({ value: 'half a line' });
  c.focus();
  assert.ok(c.key('Enter', { repeat: true }).defaultPrevented);
  assert.deepEqual([words(c), c.text()], [[], 'half a line']);
  c.key('Enter');
  assert.deepEqual(words(c), ['half a line']);
});

test('nothing to send is not sent: no text, a blank one; what goes with it is something by itself', () => {
  const c = chat();
  c.focus();
  for (const blank of ['', ' ', '\n ']) {
    c.set({ value: blank });
    assert.equal(c.button().getAttribute('aria-disabled'), 'true', JSON.stringify(blank));
    c.key('Enter');
    pressOn(c.button());
    pass(SECOND_MS);
  }
  assert.equal(c.heard.sent.length, 0);
  assert.equal(c.button().disabled, false, 'and it is still read, and says its name');
  c.set({ value: '', attachments: FILES });
  assert.equal(c.button().getAttribute('aria-disabled'), null);
  c.key('Enter');
  assert.deepEqual(c.heard.sent, [{ text: '', attachments: FILES }]);
});

test('⌘ ↵ sends in every scope, Ctrl ↵ off a Mac; with nothing to send it is the application’s', () => {
  for (const [os, held, said] of [['mac', { metaKey: true }, '⌘Enter'], ['windows', { ctrlKey: true }, '⌃Enter']] as const) {
    const c = chat({}, 'at once', { os, round: (n) => h('div', { 'data-density': 'touch' }, n) });
    c.focus();
    c.key('Enter', held);
    assert.deepEqual(c.heard.keys, [said], os);
    c.type('a');
    c.key('Enter', held);
    assert.deepEqual([words(c), c.heard.keys], [['a'], [said]], 'what the field answers, the application does not hear');
    tidy();
  }
});

test('under a finger ↵ makes a line and Send sends; the keyboard says so', () => {
  const c = chat({}, 'at once', { round: (n) => h('div', { 'data-density': 'touch' }, n) });
  assert.deepEqual([c.field().getAttribute('enterkeyhint'), c.button().getAttribute('aria-keyshortcuts')], ['enter', null]);
  c.focus();
  c.type('one');
  c.key('Enter');
  c.type('two');
  assert.deepEqual([c.text(), words(c)], ['one\ntwo', []]);
  assert.ok(pressOn(c.button(), { pointerType: 'touch' }), 'the press leaves the keyboard in the field, and a phone’s up');
  assert.deepEqual(words(c), ['one\ntwo']);
  tidy();
  const desk = chat();
  assert.deepEqual([desk.field().getAttribute('enterkeyhint'), desk.button().getAttribute('aria-keyshortcuts')], ['send', 'Enter']);
});

test('the keys of an input method are its own: ↵, Esc and the arrows do nothing here, nor in the application', () => {
  const c = chat({ working: true, onEditLast: () => 'last' });
  c.focus();
  c.compose(['に', 'にほ', 'にほん']);
  for (const name of ['Enter', 'Escape', 'ArrowUp', 'ArrowDown', 'Tab']) c.key(name, { isComposing: true });
  // As Safari sends the ↵ that ended the word: after it, as key 229.
  c.finish();
  c.key('Enter', { keyCode: 229 });
  assert.deepEqual([words(c), c.heard.stops, c.heard.keys, c.text()], [[], 0, [], 'にほん']);
  c.key('Enter');
  assert.deepEqual(words(c), ['にほん'], 'and the next one sends');
});

test('Send pressed at an input method’s word ends the word first, and the next ↵ sends the next message', () => {
  for (const way of WAYS) {
    const c = chat({}, way, { beside: h('button', { id: 'before' }) });
    act(() => q('#before')!.focus());
    c.focus();
    // The field is left for a moment, which ends the word; a browser says so as it is.
    const heard: string[] = [];
    c.field().addEventListener('blur', () => {
      heard.push('ended');
      c.finish();
    }, { once: true });
    c.compose(['か', 'かな']);
    pressOn(c.button());
    c.tick();
    assert.deepEqual([words(c), heard, c.text()], [['かな'], ['ended'], ''], way);
    assert.ok(dom.document.activeElement === c.field(), way);
    c.type('b');
    c.key('Enter');
    assert.deepEqual(words(c), ['かな', 'b'], way);
    c.tick();
    c.key('Escape');
    assert.ok(dom.document.activeElement === q('#before'), 'and what had the keyboard before the field is still known');
    tidy();
  }
});

test('a message that is not taken stays, or comes back before what was typed since', async () => {
  for (const way of WAYS) {
    const refused = chat({ onSend: (() => false) as never }, way);
    refused.focus();
    refused.type('no');
    refused.key('Enter');
    refused.tick();
    assert.deepEqual([refused.text(), words(refused)], ['no', ['no']], `${way}: false`);
    refused.key('Enter');
    assert.deepEqual(words(refused), ['no', 'no'], `${way}: and it can be sent again`);
    tidy();

    let fail: (why: unknown) => void = () => {};
    const slow = chat({ onSend: (() => new Promise((_, no) => (fail = no))) as never }, way);
    slow.focus();
    slow.type('one');
    slow.key('Enter');
    slow.tick();
    if (way === 'at once' || way === 'late') slow.set({ value: '' });
    assert.equal(slow.text(), '', `${way}: a promise is waited for`);
    slow.type('two');
    const lost = await unheard(() => fail('no line'));
    slow.tick();
    assert.equal(slow.text(), 'one\ntwo', `${way}: a promise that fails`);
    assert.deepEqual(lost, ['no line'], 'which stays the application’s to hear of');
    tidy();
  }
});

// ------------------------------------------------------------------------------------------------------ Send and Stop

test('while an answer is made, Send is Stop in the same place, and Send again with a text, which goes after the answer', () => {
  const c = chat();
  const button = c.button();
  assert.equal(c.is(), 'Send');
  c.set({ working: true });
  assert.deepEqual([c.is(), button.hasAttribute('data-stop'), button.getAttribute('aria-disabled')], ['Stop', true, null]);
  pass(SECOND_MS);
  pressOn(button);
  assert.deepEqual([c.heard.stops, words(c)], [1, []]);
  pass(SECOND_MS);
  c.focus();
  c.type('then this');
  assert.equal(c.is(), 'Send after this answer');
  pressOn(button, { x: 90 });
  assert.deepEqual([c.heard.stops, words(c)], [1, ['then this']]);
  assert.ok(c.button() === button, 'one element, whatever it says');
  c.set({ working: false });
  assert.ok(c.button() === button);
  assert.equal(c.is(), 'Send');
});

test('while a message that was sent still stands in the field nothing is typed there: Send is Stop, and ↑ asks for the last one', () => {
  // An application that empties its value once its server has answered, and it has not.
  const c = chat({ onSend: (() => (c.set({ working: true }), true)) as never, onEditLast: () => 'the last one' });
  c.focus();
  c.type('go');
  c.key('Enter');
  assert.deepEqual([c.text(), c.is(), c.button().getAttribute('aria-disabled')], ['go', 'Stop', null]);
  pass(SECOND_MS);
  pressOn(c.button());
  assert.deepEqual([c.heard.stops, words(c)], [1, ['go']]);
  c.type('o');
  assert.deepEqual([c.text(), c.is()], ['o', 'Send after this answer'], 'and what is typed is the next one');
  c.key('Backspace');
  c.type('on');
  c.key('Enter');
  c.key('ArrowUp');
  assert.equal(c.text(), 'the last one');
});

test('without onStop there is no Stop, and a text is sent after the answer', () => {
  const c = chat({ working: true, onStop: undefined });
  assert.deepEqual([c.is(), c.button().getAttribute('aria-disabled')], ['Send after this answer', 'true']);
  c.focus();
  c.type('x');
  c.key('Escape');
  assert.equal(c.heard.stops, 0);
});

test('a press aimed at Stop as the answer ends does not send what is in the field', () => {
  const c = chat({ working: true });
  // The answer ends, and something puts a text in the field, between the press and its release.
  pointerOn(c.button(), 'down');
  c.set({ working: false, value: 'a text' });
  assert.equal(c.is(), 'Send');
  pointerOn(c.button(), 'up');
  pointerOn(c.button(), 'click');
  assert.deepEqual([words(c), c.heard.stops], [[], 0]);
  // Or just before the press.
  c.set({ working: true, value: '' });
  pass(SECOND_MS);
  c.set({ working: false, value: 'a text' });
  pressOn(c.button());
  assert.deepEqual([words(c), c.heard.stops], [[], 0]);
  // By the keyboard, on the button.
  act(() => c.button().focus());
  c.key('Enter');
  act(() => void c.button().click());
  assert.deepEqual(words(c), []);
  pass(SECOND_MS);
  pressOn(c.button());
  assert.deepEqual(words(c), ['a text'], 'half a second later it is what it says');
});

test('a finger held on Stop as the answer ends sends nothing as it lifts, however long it was held', () => {
  const c = chat({ working: true });
  pass(SECOND_MS);
  pointerOn(c.button(), 'down', { pointerType: 'touch' });
  c.set({ working: false, value: 'a text' });
  pass(SECOND_MS);
  // (A finger leaves what it is on as it lifts, before the click.)
  pointerOn(c.button(), 'up', { pointerType: 'touch' });
  pointerOn(c.button(), 'leave', { pointerType: 'touch' });
  pointerOn(c.button(), 'click');
  assert.deepEqual([words(c), c.heard.stops], [[], 0]);
});

test('↵ held on a button of the composer presses it once: Send, a chip’s ×, Edit and the × of what waits, what is held', () => {
  const c = chat({ value: 'x', attachments: FILES, onRemoveAttachment: () => {}, waiting: [{ id: 'w', text: 'x' }], onWaiting: () => {}, held: HELD, heldAction: { label: 'Connect', onPress: () => {} } });
  const buttons = [q('.pu-composer__send')!, q('.pu-composer__chip button')!, ...all('.pu-composer__waiting button'), q('.pu-composer__held button')!];
  assert.equal(buttons.length, 5);
  for (const button of buttons) {
    focusByKeys(button);
    assert.ok(!c.key('Enter').defaultPrevented, button.textContent!);
    assert.ok(c.key('Enter', { repeat: true }).defaultPrevented, `${button.textContent} ${button.getAttribute('aria-label')}`);
    act(() => void dom.dispatchEvent(new dom.KeyboardEvent('keyup', { key: 'Enter' })));
  }
});

test('what the person has typed makes it Send at once; a press let go elsewhere, or taken by a scroll, is forgotten', () => {
  const c = chat({ working: true });
  pass(SECOND_MS);
  c.focus();
  c.type('x');
  pressOn(c.button());
  assert.deepEqual(words(c), ['x']);
  c.clear();
  for (const how of ['leave', 'cancel'] as const) {
    c.set({ working: true, value: '' });
    pass(SECOND_MS);
    pointerOn(c.button(), 'down');
    if (how === 'leave') pointerOn(c.button(), 'leave');
    else act(() => void c.button().dispatchEvent(new dom.PointerEvent('pointercancel', { bubbles: true, pointerId: 1, pointerType: 'touch' })));
    c.set({ working: false, value: how });
    pass(SECOND_MS);
    act(() => void c.button().click());
    assert.equal(words(c).at(-1), how, 'a click with no press of its own counts for what the button is');
  }
});

test('the second press of the one that sent does not stop the answer; one half a second later does', () => {
  const c = chat({ onSend: () => void c.set({ working: true }) });
  c.focus();
  c.type('go');
  pressOn(c.button());
  assert.equal(c.is(), 'Stop');
  // Somewhere else on the button, where the guard of a double press does not reach.
  pressOn(c.button(), { x: 90 });
  assert.equal(c.heard.stops, 0);
  pass(SECOND_MS);
  pressOn(c.button(), { x: 90 });
  assert.equal(c.heard.stops, 1);
});

test('Esc stops, once, from the field and from any button of the composer, and is never the application’s', () => {
  const tool = h('input', { id: 'tool', onKeyDown: (e: { key: string; preventDefault(): void }) => void (e.key === 'Escape' && e.preventDefault()) });
  const c = chat({ working: true, attachments: FILES, onRemoveAttachment: () => {}, addMenu: ADD, tools: tool });
  c.focus();
  c.type('kept');
  c.key('Escape');
  c.key('Escape', { repeat: true });
  assert.deepEqual([c.heard.stops, c.text(), c.heard.keys], [1, 'kept', []]);
  assert.ok(dom.document.activeElement === c.field(), 'and the keyboard stays');
  let stops = 1;
  for (const selector of ['.pu-composer__send', '.pu-composer__chip .pu-iconbutton', '.pu-composer__side .pu-iconbutton']) {
    focusByKeys(q(selector)!);
    c.key('Escape');
    c.key('Escape', { repeat: true });
    assert.equal(c.heard.stops, (stops += 1), selector);
  }
  focusByKeys(q('#tool')!);
  c.key('Escape');
  assert.equal(c.heard.stops, stops, 'one that a tool of the application’s has taken is that tool’s');
  c.set({ working: false });
  focusByKeys(c.button());
  // (The first puts away the button's own tooltip.)
  c.key('Escape');
  c.key('Escape');
  assert.deepEqual([c.heard.stops, c.heard.keys], [stops, ['Escape']], 'with nothing to stop, a button’s Esc is the application’s');
});

test('an Esc aimed at Stop as the answer ends, or the second of two, leaves the keyboard in the field; half a second later it leaves', () => {
  for (const by of ['itself', 'the first Esc'] as const) {
    const c = chat({ working: true }, 'at once', { beside: h('button', { id: 'before' }) });
    act(() => q('#before')!.focus());
    c.focus();
    if (by === 'the first Esc') c.key('Escape');
    c.set({ working: false });
    pass(SECOND_MS - 20);
    c.key('Escape');
    assert.ok(dom.document.activeElement === c.field(), by);
    c.type('no');
    assert.deepEqual([c.text(), c.heard.keys], ['no', []], 'what is typed next is the message’s');
    pass(20);
    c.key('Escape');
    assert.ok(dom.document.activeElement === q('#before'), by);
    tidy();
  }
});

test('an answer that could not be stopped ends no Stop: an Esc leaves the field at once after it', () => {
  const c = chat({ working: true, onStop: undefined }, 'at once', { beside: h('button', { id: 'before' }) });
  act(() => q('#before')!.focus());
  c.focus();
  c.set({ working: false });
  c.key('Escape');
  assert.ok(dom.document.activeElement === q('#before'));
});

test('the ↵ that sends and the Esc of the field go no further, not even as keys that have been taken', () => {
  const heard: string[] = [];
  const c = chat({ working: true }, 'at once', { round: (n) => h('div', { onKeyDown: (e: { key: string }) => void heard.push(e.key) }, n) });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.key('Escape');
  c.set({ working: false });
  c.key('Escape');
  assert.deepEqual([words(c), c.heard.stops, heard], [['go'], 1, []]);
});

test('nor does what the field keeps reach a page that listens where React does, as where its root is the document itself', () => {
  const c = chat({ working: true });
  const page: string[] = [];
  // (The root here is a box. What listens on that box, once it is drawn, stands where the page would.)
  c.host.addEventListener('keydown', (event) => page.push((event as KeyboardEvent).key));
  c.focus();
  c.type('go');
  c.key('ArrowLeft');
  c.key('に', { isComposing: true });
  c.key('z', { metaKey: true });
  c.key('Enter');
  c.key('Escape');
  act(() => c.button().focus());
  c.set({ working: true });
  c.key('Escape');
  assert.deepEqual(page, []);
  c.focus();
  c.key('k', { metaKey: true });
  assert.deepEqual(page, ['k'], 'and the rest is the application’s');
});

// --------------------------------------------------------------------------------------------------------------- held

test('held: it says why, sends nothing, and goes on taking words', () => {
  let connected = 0;
  const c = chat({ held: HELD, heldAction: { label: 'Connect', onPress: () => void (connected += 1) }, attachments: FILES });
  const button = c.button();
  assert.equal(q('.pu-composer__held .pu-composer__words')!.textContent, HELD);
  assert.deepEqual([button.getAttribute('aria-disabled'), described(button), described(c.field())], ['true', HELD, HELD]);
  c.focus();
  c.set({ attachments: [] });
  c.key('Enter');
  assert.equal(c.said(), '', 'with nothing to send there is nothing to say');
  c.set({ attachments: FILES });
  c.type('hello');
  assert.equal(c.value(), 'hello');
  c.key('Enter');
  c.key('Enter', { metaKey: true });
  pressOn(button);
  assert.deepEqual([words(c), c.text(), c.said()], [[], 'hello', HELD], 'and says it again to who cannot see it');
  const act1 = q('.pu-composer__held .pu-button')!;
  pressOn(act1, { x: 300 });
  pressOn(act1, { x: 301 });
  assert.equal(connected, 1, 'its button acts once');
  c.set({ held: undefined });
  assert.ok(q('.pu-composer__held') === null);
  assert.equal(described(button), null);
  c.key('Enter');
  assert.deepEqual(words(c), ['hello']);
});

test('held, Send leaves an input method at its word', () => {
  const c = chat({ held: HELD });
  c.focus();
  c.compose(['に']);
  let left = 0;
  c.field().addEventListener('blur', () => void (left += 1));
  pressOn(c.button());
  assert.deepEqual([left, words(c), c.text()], [0, [], 'に']);
});

test('held while an answer is made: Stop stops still', () => {
  const c = chat({ held: HELD, working: true });
  assert.deepEqual([c.is(), c.button().getAttribute('aria-disabled'), described(c.button())], ['Stop', null, null]);
  pass(SECOND_MS);
  pressOn(c.button());
  assert.equal(c.heard.stops, 1);
});

test('the button of what is held gives the keyboard to the field as it leaves', () => {
  const c = chat({ held: HELD, heldAction: { label: 'Connect', onPress: () => c.set({ held: undefined }) } });
  focusByKeys(q('.pu-composer__held .pu-button')!);
  act(() => void q('.pu-composer__held .pu-button')!.click());
  assert.ok(dom.document.activeElement === c.field());
});

test('what was opened from something of the composer’s that has gone gives the keyboard to the field as it closes', () => {
  const c = chat({ held: HELD, heldAction: { label: 'Connect', onPress: () => {} }, attachments: FILES, onRemoveAttachment: () => {} }, 'at once', { beside: h('button', { id: 'dialog' }) });
  for (const [selector, gone] of [['.pu-composer__held .pu-button', { held: undefined }], ['.pu-composer__chip .pu-iconbutton', { attachments: [] }]] as [string, Given][]) {
    focusByKeys(q(selector)!);
    const opener = rememberOpener(q(selector));
    focusByKeys(q('#dialog')!);
    c.set(gone);
    assert.ok(dom.document.activeElement === q('#dialog'), selector);
    act(() => returnFocus(dom.document, opener));
    assert.ok(dom.document.activeElement === c.field(), selector);
  }
});

test('the tooltip of Send says what it does, and its key; held, why it does nothing', () => {
  const says = (c: ReturnType<typeof chat>): [string | undefined, string | undefined] => {
    focusByKeys(c.button());
    pass(600);
    const tip = q('.pu-tooltip');
    return [tip?.children[0]?.textContent ?? undefined, tip?.querySelector('.pu-tooltip__keys')?.textContent ?? undefined];
  };
  const of = (props: Given): [string | undefined, string | undefined] => {
    const out = says(chat(props));
    tidy();
    return out;
  };
  assert.match(of({ value: 'x' })[0]!, /^Send/);
  assert.equal(of({ value: 'x' })[1], '↵');
  assert.match(of({ working: true })[0]!, /^Stop/);
  assert.equal(of({ working: true })[1], 'Esc');
  assert.match(of({ working: true, value: 'x' })[0]!, /^Send after this answer/);
  assert.deepEqual([of({ held: HELD, value: 'x' })[0], of({ held: HELD, value: 'x' })[1]], [HELD, undefined]);
});

// ---------------------------------------------------------------------------------------------------- keys of the field

test('Esc with nothing to stop gives the keyboard back to what had it, else to the talk, else to nothing', () => {
  const c = chat({}, 'at once', { beside: h('button', { id: 'before' }), housing: { folded: false, onOpen: () => {}, talk: () => q('#talk') }, round: (n) => h('div', null, h('div', { id: 'talk', tabIndex: 0 }), n) });
  act(() => q('#before')!.focus());
  c.focus();
  c.type('x');
  c.key('Escape');
  assert.ok(dom.document.activeElement === q('#before'));
  act(() => q('#before')!.blur());
  c.focus();
  c.key('Escape');
  assert.ok(dom.document.activeElement === q('#talk'));
  c.house(undefined);
  act(() => q('#talk')!.blur());
  c.focus();
  c.key('Escape');
  assert.ok(dom.document.activeElement !== c.field());
  assert.deepEqual([c.heard.keys, c.text()], [[], 'x'], 'never the application’s, and nothing is lost');
});

test('the window that loses the keyboard and gets it back has not left the field', () => {
  const c = chat({ addMenu: ADD }, 'at once', { beside: h('button', { id: 'before' }) });
  act(() => q('#before')!.focus());
  c.focus();
  c.type('/');
  // Another window comes before this one: the field stays the page's active element.
  act(() => void c.field().dispatchEvent(new dom.FocusEvent('focusout', { bubbles: true })));
  assert.ok(q('[role="listbox"]') !== null, 'what was open under "/" is open still');
  act(() => void c.field().dispatchEvent(new dom.FocusEvent('focusin', { bubbles: true })));
  c.key('Escape');
  c.key('Escape');
  assert.ok(dom.document.activeElement === q('#before'));
});

test('from one of the composer’s own buttons back to the field, Esc still leaves for what had the keyboard before both', () => {
  const c = chat({ value: 'x' }, 'at once', { beside: h('button', { id: 'before' }) });
  act(() => q('#before')!.focus());
  c.focus();
  act(() => c.button().focus());
  c.focus();
  c.key('Escape');
  assert.ok(dom.document.activeElement === q('#before'));
});

test('the draft is written as the field is left, however soon after the last letter', () => {
  const c = chat({ draftKey: 'k' });
  c.focus();
  c.type('half a line');
  act(() => c.field().blur());
  assert.equal(dom.sessionStorage.getItem('k'), 'half a line');
});

test('with nothing typed ↑ brings the last message back to be changed, the caret after it; with a text, or no such message, it is the caret’s', () => {
  let asked = 0;
  let last: string | null = 'Slower, please.';
  const c = chat({ onEditLast: () => ((asked += 1), last) });
  c.focus();
  assert.ok(c.key('ArrowUp').defaultPrevented);
  assert.deepEqual([c.text(), c.field().selectionStart, c.field().selectionEnd, c.value()], ['Slower, please.', 15, 15, 'Slower, please.']);
  assert.ok(c.key('ArrowUp', { repeat: true }).defaultPrevented, 'held, it does not go on up into the text');
  assert.ok(!c.key('ArrowUp').defaultPrevented);
  assert.equal(asked, 1, 'with a text in the field it is not asked');
  c.key('Enter');
  assert.deepEqual(words(c), ['Slower, please.']);
  last = null;
  assert.ok(!c.key('ArrowUp').defaultPrevented);
  assert.equal(c.text(), '');
  for (const more of [{ shiftKey: true }, { altKey: true }, { metaKey: true }]) c.key('ArrowUp', more);
  assert.equal(asked, 2, 'nor for ↑ with something held');
  assert.deepEqual(c.heard.keys, [], 'what moves the caret is not the application’s either');
});

test('what writes stays in the field; a chord of the application’s goes on', () => {
  const c = chat();
  c.focus();
  c.type('v v1');
  c.key('k', { metaKey: true });
  c.key('k', { ctrlKey: true });
  c.key('s', { ctrlKey: true });
  c.key('F6');
  assert.deepEqual([c.text(), c.heard.keys], ['v v1', ['⌘k', '⌃s', 'F6']], '⌃ K takes a line’s end away in a text of a Mac’s');
});

test('⌘ Z is the field’s while it has something to undo, and then the application’s', () => {
  const c = chat();
  c.focus();
  c.key('z', { metaKey: true });
  assert.deepEqual(c.heard.keys, ['⌘z'], 'nothing typed');
  c.type('ab');
  c.key('z', { metaKey: true });
  c.key('z', { metaKey: true });
  assert.deepEqual([c.text(), c.heard.keys], ['', ['⌘z']]);
  c.key('z', { metaKey: true });
  assert.deepEqual(c.heard.keys, ['⌘z', '⌘z']);
  c.key('z', { metaKey: true, shiftKey: true });
  assert.deepEqual([c.text(), c.heard.keys.length], ['a', 2], 'and ⇧ ⌘ Z brings the letter back');
  c.type('cd');
  c.key('Enter');
  c.key('z', { metaKey: true });
  assert.deepEqual([c.text(), c.heard.keys.length], ['', 3], 'a message that was sent is not undone here');
});

test('⌃ Y is redo on Windows and Linux, and the field’s while it has something to redo; on a Mac ⌘ Y is the application’s', () => {
  for (const [os, chord, heard] of [['windows', 'ctrlKey', []], ['mac', 'metaKey', ['⌘y']]] as const) {
    const c = chat({}, 'at once', { os });
    c.focus();
    c.type('a');
    c.key('z', { [chord]: true });
    c.key('y', { [chord]: true });
    assert.deepEqual(c.heard.keys, heard, os);
    c.type('b');
    c.key('y', { [chord]: true });
    assert.deepEqual(c.heard.keys, [...heard, os === 'mac' ? '⌘y' : '⌃y'], `${os}: with nothing to redo it is the application’s`);
    tidy();
  }
});

// --------------------------------------------------------------------------------------------------------------- menus

test('a right click on the text opens POP UI’s menu of a field, with Add’s lines under it; ⇧ F10 too; never the browser’s', () => {
  const lines = (): string[] => all('.pu-menu__word').map((el) => el.textContent ?? '');
  const c = chat({ addMenu: ADD, value: 'some words', attachments: FILES });
  assert.ok(rightClick(c.field()).defaultPrevented);
  assert.ok(lines().includes('Paste') && lines().includes('A layer'), lines().join());
  assert.ok(lines().indexOf('Paste') < lines().indexOf('A layer'));
  c.key('Escape');
  pass(400);
  c.focus();
  c.key('F10', { shiftKey: true });
  assert.ok(lines().includes('Select all'), lines().join());
  c.key('Escape');
  pass(400);
  for (const selector of ['.pu-composer__send', '.pu-composer__chip', '.pu-composer__box']) {
    assert.ok(rightClick(q(selector)!).defaultPrevented, selector);
    assert.equal(all('[role="menu"]').length, 0, selector);
  }
  // A finger's hold in a text is the system's own.
  const hold = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  Object.defineProperty(hold, 'pointerType', { value: 'touch' });
  act(() => void c.field().dispatchEvent(hold));
  assert.deepEqual([hold.defaultPrevented, all('[role="menu"]').length], [false, 0]);
});

test('in an application’s own provider the field’s menu is the provider’s, with the same lines and those it adds to a message’s', () => {
  const registry = defineMenus({ commands: { a: { label: 'Window line', run() {} }, b: { label: 'Its own', run() {} } }, menus: { w: ['a'] }, extend: { message: ['b'] }, window: 'w' });
  const c = chat({ addMenu: ADD, value: 'some words' }, 'at once', { round: (n) => h(ContextMenuProvider, { registry, children: n }) });
  rightClick(c.field());
  assert.equal(all('[role="menu"]').length, 1);
  const lines = all('.pu-menu__word').map((el) => el.textContent);
  assert.ok(lines.includes('Paste') && lines.includes('A layer') && lines.at(-1) === 'Its own' && !lines.includes('Window line'), lines.join());
  c.key('Escape');
  pass(400);
  c.focus();
  c.key('F10', { shiftKey: true });
  assert.equal(all('[role="menu"]').length, 1, 'one, by the keyboard too');
  assert.deepEqual(all('.pu-menu__word').map((el) => el.textContent), lines);
});

test('Add opens its menu over the box, from the box’s own edge, with the first line lit whatever pressed it, and gets the keyboard back', () => {
  const c = chat({ addMenu: ADD, tools: h('button', { id: 'tool', type: 'button' }) });
  const add = q('.pu-composer__side .pu-iconbutton')!;
  placeAt(q('.pu-composer__box')!, { left: 100, top: 500, width: 340, height: 90 });
  placeAt(add, { left: 110, top: 560, width: 24, height: 24 });
  const restore = sizeAll('pu-menu', 272, 120);
  focusByKeys(add);
  act(() => void add.click());
  assert.ok(dom.document.activeElement === all('.pu-menu__line')[0], 'the first line');
  assert.equal(q('.pu-menu')!.style.left, '100px');
  restore();
  c.key('Escape');
  assert.ok(dom.document.activeElement === add);
  pass(400);
  pressOn(add);
  assert.ok(dom.document.activeElement === all('.pu-menu__line')[0], 'by the pointer too');
  c.key('Escape');
  pass(400);
  assert.ok(q('#tool') !== null);
  c.set({ addMenu: [], tools: undefined });
  assert.ok(q('.pu-composer__side') === null, 'with neither there is no room kept for them');
});

// ------------------------------------------------------------------------------------------- what is carried and pasted

type Data = { types: string[]; files: File[]; items: unknown[]; dropEffect: string; getData(type: string): string };
const file = (name: string): File => new File(['x'], name, { type: 'image/png' });
const data = (files: File[], text: Record<string, string> = {}): Data => ({ types: [...(files.length ? ['Files'] : []), ...Object.keys(text)], files, items: [], dropEffect: '', getData: (type) => text[type] ?? '' });
function give(at: Element, type: string, what: Data): Event {
  const event = new dom.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, type === 'paste' ? 'clipboardData' : 'dataTransfer', { value: what });
  Object.defineProperty(event, 'relatedTarget', { value: null });
  act(() => void at.dispatchEvent(event));
  return event;
}

test('files let go anywhere on it, or pasted, are given once, all together', () => {
  const got: string[][] = [];
  const c = chat({ onFiles: (files) => void got.push(files.map((f) => f.name)), attachments: FILES, held: HELD, value: 'kept' });
  const two = (): Data => data([file('a.png'), file('b.png')]);
  for (const selector of ['.pu-composer__input', '.pu-composer__chip', '.pu-composer__send', '.pu-composer__held']) {
    assert.ok(give(q(selector)!, 'dragover', two()).defaultPrevented, selector);
    assert.equal(q('.pu-composer')!.getAttribute('data-over'), 'true', selector);
    assert.ok(give(q(selector)!, 'drop', two()).defaultPrevented, selector);
    assert.equal(q('.pu-composer')!.getAttribute('data-over'), null);
  }
  assert.ok(give(c.field(), 'paste', two()).defaultPrevented);
  assert.deepEqual(got, Array.from({ length: 5 }, () => ['a.png', 'b.png']));
  assert.equal(c.text(), 'kept');
  // A folder is not a file: let go alone it is nothing.
  const folder = file('Shots');
  const item = { kind: 'file', getAsFile: () => folder, webkitGetAsEntry: () => ({ isDirectory: true }) };
  give(c.field(), 'dragover', { ...data([folder]), items: [item] });
  assert.ok(give(c.field(), 'drop', { ...data([folder]), items: [item] }).defaultPrevented);
  give(c.field(), 'dragover', { ...data([folder, file('c.png')]), items: [item] });
  give(c.field(), 'drop', { ...data([folder, file('c.png')]), items: [item] });
  assert.deepEqual(got.slice(5), [['c.png']]);
  // A program may give a file's path with it: over the field it is a file all the same, and no words of the field's.
  const named = (): Data => data([file('d.png')], { 'text/plain': '/shots/d.png' });
  assert.ok(give(c.field(), 'dragover', named()).defaultPrevented);
  assert.ok(give(c.field(), 'drop', named()).defaultPrevented);
  assert.deepEqual([got.slice(6), c.text()], [[['d.png']], 'kept']);
});

test('a picture copied with its text, from an office program or a page, is a text; words and nothing else are the field’s', () => {
  const got: File[] = [];
  const c = chat({ onFiles: (files) => void got.push(...files) });
  assert.ok(!give(c.field(), 'paste', data([file('image.png')], { 'text/plain': 'A line of a slide', 'text/html': '<p>A line of a slide</p>' })).defaultPrevented);
  assert.ok(!give(c.field(), 'paste', data([], { 'text/plain': 'words' })).defaultPrevented);
  assert.equal(got.length, 0);
});

test('a picture copied by itself is a file, though a page gives its address with it, and the system’s windows its name', () => {
  const got: string[] = [];
  const c = chat({ onFiles: (files) => void got.push(files.map((f) => f.name).join()) });
  const address = 'https://example.com/shots/the%20bay.png';
  assert.ok(give(c.field(), 'paste', data([file('image.png')], { 'text/plain': address, 'text/html': `<meta charset="utf-8"><!-- one --><img src="${address}" alt="">` })).defaultPrevented);
  assert.ok(give(c.field(), 'paste', data([file('the bay.png')], { 'text/plain': address })).defaultPrevented);
  assert.ok(give(c.field(), 'paste', data([file('a.png'), file('b.png')], { 'text/plain': 'a.png\rb.png' })).defaultPrevented);
  assert.ok(!give(c.field(), 'paste', data([file('a.png')], { 'text/plain': 'a.png\nand more' })).defaultPrevented);
  assert.deepEqual([got, c.text()], [['image.png', 'the bay.png', 'a.png,b.png'], '']);
});

test('where it takes no files, nothing shows and the browser does not open them; let go beside it, nor then', () => {
  const c = chat();
  const over = data([file('a.png')]);
  assert.ok(give(c.field(), 'dragover', over).defaultPrevented);
  assert.deepEqual([over.dropEffect, q('.pu-composer')!.getAttribute('data-over')], ['none', null]);
  assert.ok(give(c.field(), 'drop', data([file('a.png')])).defaultPrevented);
  give(c.field(), 'dragover', data([file('a.png')]));
  assert.ok(give(dom.document.body, 'dragover', data([file('a.png')])).defaultPrevented);
  assert.ok(give(dom.document.body, 'drop', data([file('a.png')])).defaultPrevented, 'the page stays');
  assert.ok(!give(c.field(), 'paste', data([file('a.png')])).defaultPrevented, 'and a paste is let be');
});

test('a link or words let go beside the field, on the composer, go after what is typed there', () => {
  const c = chat({ value: 'Look at', attachments: FILES });
  give(q('.pu-composer__chips')!, 'dragover', data([], { 'text/uri-list': 'https://example.com/a' }));
  assert.equal(q('.pu-composer')!.getAttribute('data-over'), 'true');
  give(q('.pu-composer__chips')!, 'drop', data([], { 'text/uri-list': 'https://example.com/a' }));
  assert.deepEqual([c.text(), c.value()], ['Look at https://example.com/a', 'Look at https://example.com/a']);
  assert.ok(dom.document.activeElement === c.field());
  c.set({ value: 'And at ' });
  give(q('.pu-composer__chips')!, 'drop', data([], { 'text/plain': 'this' }));
  assert.equal(c.text(), 'And at this', 'with one space between');
  // On the field itself the browser shows where they would go, and puts them where they are let go.
  const held = data([], { 'text/plain': 'x' });
  assert.ok(!give(c.field(), 'dragover', held).defaultPrevented);
  assert.equal(held.dropEffect, '', 'nor are they refused');
  assert.ok(!give(c.field(), 'drop', data([], { 'text/plain': 'x' })).defaultPrevented);
  // Words of the field's own, taken up in it and let go beside it, are not put in a second time.
  const chips = q('.pu-composer__chips')!;
  act(() => void c.field().dispatchEvent(new dom.Event('dragstart', { bubbles: true })));
  give(chips, 'dragover', data([], { 'text/plain': 'this' }));
  assert.equal(q('.pu-composer')!.getAttribute('data-over'), null);
  give(chips, 'drop', data([], { 'text/plain': 'this' }));
  assert.equal(c.text(), 'And at this');
  act(() => void c.field().dispatchEvent(new dom.Event('dragend', { bubbles: true })));
  // A list of links says what it is in lines that are none.
  give(chips, 'drop', data([], { 'text/uri-list': '# from a page\r\nhttps://example.com/b\r\n' }));
  assert.equal(c.text(), 'And at this https://example.com/b');
});

test('a picture dragged out of another page is taken wherever on it it is let go, on the field too: as a file, else by its address', () => {
  const got: string[] = [];
  const c = chat({ value: 'Look at', attachments: FILES });
  const address = 'https://example.com/shots/bay.png';
  const picture = (at = address, files = [file('bay.png')]): Data => data(files, { 'text/uri-list': at, 'text/html': `<img src="${at}">` });
  const lets = (selector: string, what: () => Data): string => {
    assert.ok(give(q(selector)!, 'dragover', what()).defaultPrevented, selector);
    assert.equal(q('.pu-composer')!.getAttribute('data-over'), 'true');
    assert.ok(give(q(selector)!, 'drop', what()).defaultPrevented, selector);
    assert.equal(q('.pu-composer')!.getAttribute('data-over'), null);
    return c.text();
  };
  // It takes no files: the address, after what is typed.
  assert.equal(lets('.pu-composer__input', picture), `Look at ${address}`);
  // (One that holds the thing itself is no word.)
  assert.equal(lets('.pu-composer__input', () => picture('data:,bay')), `Look at ${address}`);
  c.set({ value: 'Look at', onFiles: (files) => void got.push(files.map((f) => f.name).join()) });
  for (const selector of ['.pu-composer__input', '.pu-composer__chips']) assert.equal(lets(selector, picture), 'Look at', selector);
  assert.deepEqual(got, ['bay.png', 'bay.png']);
  // A page may not give the file away.
  assert.equal(lets('.pu-composer__input', () => picture(address, [])), `Look at ${address}`);
  assert.equal(got.length, 2);
});

// ------------------------------------------------------------------------------------------ what goes with it, what waits

test('chips: a picture or an icon, a name whole in the button’s own, a × that takes out one', () => {
  const out: string[] = [];
  const c = chat({ attachments: FILES, onRemoveAttachment: (id) => void out.push(id) });
  assert.deepEqual(all('.pu-composer__name').map((el) => el.textContent), ['bay.png', 'Title']);
  assert.deepEqual(all('.pu-composer__thumb').map((el) => el.hasAttribute('data-icon')), [false, true]);
  assert.equal(q('.pu-composer__chips')!.getAttribute('aria-label'), 'Attached');
  const x = all('.pu-composer__chip .pu-iconbutton');
  assert.equal(x[0]!.getAttribute('aria-label'), 'Leave out bay.png');
  pressOn(x[0]!);
  // The next chip has come under the pointer.
  pressOn(x[1]!);
  assert.deepEqual(out, ['a'], 'the second press of a double one takes nothing more');
  c.set({ onRemoveAttachment: undefined });
  assert.equal(all('.pu-composer__chip .pu-iconbutton').length, 0, 'chips that cannot be taken out have none');
});

test('a chip’s name that is cut is whole in a tooltip; one that is whole has none', () => {
  chat({ attachments: FILES });
  const [whole, cut] = all('.pu-composer__name') as [HTMLElement, HTMLElement];
  const over = (el: Element, from: Element): void => act(() => void el.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', relatedTarget: from })));
  over(whole, dom.document.body);
  pass(600);
  assert.ok(q('.pu-tooltip') === null);
  Object.defineProperties(cut, { scrollWidth: { value: 200 }, clientWidth: { value: 90 } });
  act(() => void whole.dispatchEvent(new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: cut })));
  over(cut, whole);
  pass(600);
  assert.equal(q('.pu-tooltip')?.textContent, 'Title');
});

test('a chip taken out with the keyboard on it gives the keyboard to the next one’s ×, else the one before, else the field', () => {
  const three = [...FILES, { id: 'c', label: 'Third' }];
  const c = chat({ attachments: three, onRemoveAttachment: (id) => c.set({ attachments: three.filter((a) => a.id !== id && left.has(a.id)) }) });
  const left = new Set(['a', 'b', 'c']);
  const x = (): HTMLElement[] => all('.pu-composer__chip .pu-iconbutton');
  const at = (): string | null => dom.document.activeElement?.getAttribute('aria-label') ?? null;
  const drop = (id: string, i: number): void => {
    left.delete(id);
    act(() => void x()[i]!.click());
  };
  focusByKeys(x()[1]!);
  drop('b', 1);
  assert.equal(at(), 'Leave out Third');
  drop('c', 1);
  assert.equal(at(), 'Leave out bay.png');
  drop('a', 0);
  assert.ok(dom.document.activeElement === c.field());
});

test('odd data: the same id twice, no name, no text: all drawn, each by itself, and nothing is said in the console', () => {
  const said: unknown[] = [];
  const { error, warn } = console;
  console.error = console.warn = (...args: unknown[]) => void said.push(args[0]);
  try {
    const c = chat({ attachments: [{ id: 'a', label: 'one' }, { id: 'a', label: 'two' }, { id: '', label: '' }], onRemoveAttachment: () => {}, waiting: [{ id: 'w', text: 'first' }, { id: 'w', text: '' }], onWaiting: () => {}, working: true });
    assert.equal(all('.pu-composer__chip').length, 3);
    assert.deepEqual(all('.pu-composer__line .pu-composer__words').map((el) => el.textContent), ['Waiting: first', 'Waiting']);
    c.set({ attachments: [{ id: 'a', label: 'two' }] });
    assert.deepEqual(all('.pu-composer__name').map((el) => el.textContent), ['two']);
  } finally {
    Object.assign(console, { error, warn });
  }
  assert.deepEqual(said.map(String), []);
});

test('what waits is said over the field; Edit puts its text under what is typed, and × takes it out', () => {
  const asked: string[] = [];
  const c = chat({ working: true, waiting: [{ id: 'one', text: 'Then the dust' }], onWaiting: (id, what) => void asked.push(`${what} ${id}`) });
  assert.equal(c.said(), '', 'not what was there when the chat came');
  c.focus();
  c.type('Also');
  const [edit, remove] = all('.pu-composer__line button') as [HTMLElement, HTMLElement];
  assert.deepEqual([edit.textContent, remove.getAttribute('aria-label')], ['Edit', 'Do not send it']);
  assert.equal(described(edit), 'Waiting: Then the dust');
  assert.ok(pressOn(edit), 'the keyboard stays in the field');
  pressOn(edit);
  assert.deepEqual([c.text(), asked], ['Also\nThen the dust', ['edit one']], 'once, however quickly it is pressed again');
  pass(SECOND_MS);
  pressOn(remove);
  pressOn(remove);
  assert.deepEqual([c.text(), asked], ['Also\nThen the dust', ['edit one', 'remove one']], 'which is all × does');
  const list = q('.pu-composer__waiting')!;
  Object.defineProperty(list, 'scrollHeight', { value: 200 });
  c.set({ waiting: [{ id: 'one', text: 'Then the dust' }, { id: 'two', text: 'And a title' }] });
  assert.deepEqual([c.said(), list.scrollTop], ['Waiting: And a title', 200], 'a new one is said, once, and brought into view');
  c.set({ onWaiting: undefined });
  assert.equal(all('.pu-composer__line button').length, 0);
  // Under a text that ends in a new line there is no empty one between.
  c.set({ value: 'Also\n', onWaiting: () => {} });
  pass(SECOND_MS);
  pressOn(all('.pu-composer__line button')[0]!);
  assert.equal(c.text(), 'Also\nThen the dust');
});

test('a line that waited and is taken out with the keyboard on it gives the keyboard to the same button of the next', () => {
  const lines = [{ id: 'one', text: '1' }, { id: 'two', text: '2' }];
  const c = chat({ working: true, waiting: lines, onWaiting: () => {} });
  const buttons = (): HTMLElement[] => all('.pu-composer__line button');
  focusByKeys(buttons()[1]!);
  c.set({ waiting: [lines[1]!] });
  assert.ok(dom.document.activeElement === buttons()[1]);
  c.set({ waiting: [] });
  assert.ok(dom.document.activeElement === c.field());
});

// ------------------------------------------------------------------------------------------------- its box and its room

test('a press on the box’s ground puts the caret in the field; one on its buttons leaves the keyboard where it is', () => {
  const c = chat({ attachments: FILES, onRemoveAttachment: () => {}, addMenu: ADD, end: h('span', { id: 'who' }) });
  // (With the right button it opens a menu, or nothing.)
  const right = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 2 });
  act(() => void q('.pu-composer__row')!.dispatchEvent(right));
  assert.ok(!right.defaultPrevented && dom.document.activeElement !== c.field());
  assert.ok(pressOn(q('.pu-composer__row')!));
  assert.ok(dom.document.activeElement === c.field());
  act(() => c.field().blur());
  assert.ok(!pointerOn(c.button(), 'down'), 'with the keyboard elsewhere, a button takes it as any does');
  c.focus();
  for (const selector of ['.pu-composer__send', '.pu-composer__chip .pu-iconbutton']) assert.ok(pointerOn(q(selector)!, 'down'), selector);
});

test('a press that takes no focus sends nothing and loses nothing: the field keeps the keyboard, its text and its draft', () => {
  const c = chat({ draftKey: 'k' }, 'at once', { beside: h('div', { id: 'quiet', onMouseDown: (e: { preventDefault(): void }) => e.preventDefault() }) });
  c.focus();
  c.type('half a line');
  assert.ok(pressOn(q('#quiet')!, { x: 400 }));
  assert.ok(dom.document.activeElement === c.field());
  assert.deepEqual([c.text(), words(c)], ['half a line', []]);
  pass(300);
  assert.equal(dom.sessionStorage.getItem('k'), 'half a line');
});

test('where the browser does not size a field by its text it is measured, after each change and as its box changes size; where it does, it is let be', () => {
  let tall = 54;
  let grows = false;
  Object.defineProperty(dom, 'CSS', { configurable: true, value: { supports: () => grows } });
  const own = Object.getOwnPropertyDescriptor(dom.Element.prototype, 'scrollHeight');
  const resize = fakeResize();
  Object.defineProperty(dom.Element.prototype, 'scrollHeight', { configurable: true, get: () => tall });
  try {
    const c = chat({ lines: 8 });
    assert.equal(c.field().style.height, '', 'an empty field is a line');
    assert.equal(q('.pu-composer')!.style.getPropertyValue('--pu-composer-lines'), '8');
    c.focus();
    c.type('a');
    assert.equal(c.field().style.height, '54px');
    tall = 72;
    c.type('b');
    assert.equal(c.field().style.height, '72px');
    // A narrower chat breaks the same text into more lines.
    tall = 90;
    resize.fire(q('.pu-composer__box')!);
    assert.equal(c.field().style.height, '90px');
    c.key('Enter');
    assert.equal(c.field().style.height, '');
    tidy();
    grows = true;
    const other = chat({ value: 'some words' });
    assert.equal(other.field().style.height, '');
  } finally {
    resize.undo();
    delete (dom as unknown as Record<string, unknown>).CSS;
    if (own) Object.defineProperty(dom.Element.prototype, 'scrollHeight', own);
    else delete (dom.Element.prototype as unknown as Record<string, unknown>).scrollHeight;
  }
});

test('under a finger the box stands above the keyboard until that has gone; at a desk nothing lifts it', () => {
  const view = dom as unknown as { visualViewport?: unknown; innerHeight: number };
  const before = { visualViewport: view.visualViewport, innerHeight: view.innerHeight };
  const seen = Object.assign(new dom.EventTarget(), { height: 500, offsetTop: 0 });
  const up = (px: number): void => {
    seen.height = 800 - px;
    act(() => void seen.dispatchEvent(new dom.Event('resize')));
  };
  Object.defineProperty(dom, 'visualViewport', { configurable: true, value: seen });
  Object.defineProperty(dom, 'innerHeight', { configurable: true, writable: true, value: 800 });
  const { getBoundingClientRect } = dom.HTMLElement.prototype;
  const room = (): number => parseFloat(q('.pu-composer')?.style.getPropertyValue('--pu-above-keyboard') || '0');
  dom.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    return this.className === 'pu-composer__box' ? ({ bottom: 792 - room() } as DOMRect) : getBoundingClientRect.call(this);
  };
  try {
    for (const [density, lifted] of [['touch', 300], ['compact', 0]] as const) {
      const c = chat({ value: 'a long text' }, 'at once', { round: (n) => h('div', { 'data-density': density }, n) });
      Object.defineProperty(c.field(), 'scrollHeight', { value: 300 });
      const shown = (at: number): number => {
        act(() => c.field().setSelectionRange(at, at));
        c.field().scrollTop = 0;
        c.focus();
        return c.field().scrollTop;
      };
      assert.equal(room(), 0, density);
      assert.equal(shown(11), lifted, 'fewer lines are seen: the one with the caret is, at the end of a text');
      assert.equal(room(), lifted, density);
      act(() => c.field().blur());
      assert.equal(room(), lifted, 'left, it stays while the keyboard is up');
      act(() => c.field().focus());
      up(0);
      assert.equal(room(), 0, density);
      up(300);
      assert.equal(room(), lifted, density);
      act(() => c.field().blur());
      up(0);
      up(300);
      assert.equal(room(), 0, 'and once that has gone nothing lifts it');
      assert.equal(shown(3), 0, 'and in the middle of one it is where the browser puts it');
      tidy();
    }
  } finally {
    dom.HTMLElement.prototype.getBoundingClientRect = getBoundingClientRect;
    for (const [name, value] of Object.entries(before)) Object.defineProperty(dom, name, { configurable: true, writable: true, value });
  }
});

test('with a phone’s keyboard up, what is pressed beside the field is still there as the finger lifts', () => {
  const view = dom as unknown as { visualViewport?: unknown; innerHeight: number };
  const before = { visualViewport: view.visualViewport, innerHeight: view.innerHeight };
  const seen = Object.assign(new dom.EventTarget(), { height: 500, offsetTop: 0 });
  Object.defineProperty(dom, 'visualViewport', { configurable: true, value: seen });
  Object.defineProperty(dom, 'innerHeight', { configurable: true, writable: true, value: 800 });
  const { getBoundingClientRect } = dom.HTMLElement.prototype;
  const room = (): number => parseFloat(q('.pu-composer')?.style.getPropertyValue('--pu-above-keyboard') || '0');
  dom.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    return this.className === 'pu-composer__box' ? ({ bottom: 792 - room() } as DOMRect) : getBoundingClientRect.call(this);
  };
  const rooms: number[] = [];
  try {
    const c = chat({ addMenu: ADD, held: 'Not connected', heldAction: { label: 'Connect', onPress: () => {} }, tools: h('button', { id: 'tool' }), end: h('button', { id: 'who' }) }, 'at once', {
      beside: h('div', null, h('button', { id: 'beside' }), h('input', { id: 'other' })),
      round: (n) => h('div', { 'data-density': 'touch' }, n),
    });
    const take = (el: HTMLElement): void => {
      c.focus();
      assert.equal(room(), 300);
      act(() => el.focus());
      rooms.push(room());
    };
    for (const el of [q('.pu-composer__side button')!, q('#tool')!, q('#who')!, q('.pu-composer__held button')!, q('#beside')!]) take(el as HTMLElement);
    assert.deepEqual(rooms, [300, 300, 300, 300, 300]);
    take(q('#other') as HTMLElement);
    assert.equal(rooms.at(-1), 0, 'another field has the keyboard for itself');
  } finally {
    dom.HTMLElement.prototype.getBoundingClientRect = getBoundingClientRect;
    for (const [name, value] of Object.entries(before)) Object.defineProperty(dom, name, { configurable: true, writable: true, value });
  }
});

test('a text says which way it reads from its first letter on; until then the field reads as its page', () => {
  const c = chat();
  const dir = (): string | null => c.field().getAttribute('dir');
  assert.equal(dir(), null);
  c.focus();
  // (A browser takes a text with no letter for one that reads left to right.)
  for (const sign of '/ 12') c.type(sign);
  assert.deepEqual([c.text(), dir()], ['/ 12', null]);
  c.type('שלום');
  assert.equal(dir(), 'auto');
});

// ------------------------------------------------------------------------------------------------------- its housing

test('folded and unfolded it is the same elements: the field, its text, its caret, Send, and what goes with it', () => {
  let opened = 0;
  const housing = (folded: boolean): ComposerHousing => ({ folded, onOpen: () => void (opened += 1) });
  const c = chat({ attachments: FILES, onRemoveAttachment: () => {}, waiting: [{ id: 'w', text: 'x' }], onWaiting: () => {}, addMenu: ADD, value: 'half a line', working: true }, 'at once', { housing: housing(false) });
  const parts = (): Element[] => all('.pu-composer, .pu-composer *');
  const before = parts();
  c.focus();
  act(() => c.field().setSelectionRange(4, 6));
  c.house(housing(true));
  const after = parts();
  assert.equal(after.length, before.length);
  assert.ok(after.every((el, i) => el === before[i]), 'nothing is made again');
  assert.deepEqual([q('.pu-composer')!.getAttribute('data-housing'), c.text(), c.field().selectionStart, c.field().selectionEnd], ['folded', 'half a line', 4, 6]);
  assert.ok(dom.document.activeElement === c.field());
  assert.equal(q('.pu-composer__count')!.textContent, '2 attached', 'it says how many go with it');
  c.key('Enter');
  assert.deepEqual(c.heard.sent[0]!.attachments.map((a) => a.id), ['a', 'b']);
  assert.equal(q('.pu-composer__open')!.getAttribute('aria-label'), 'Open the chat');
  pressOn(q('.pu-composer__open')!);
  assert.equal(opened, 1);
  c.house(undefined);
  assert.ok(q('.pu-composer__open') === null, 'by itself it has nothing to open');
});

test('folded with the keyboard on something that no longer shows, the field takes it', () => {
  const show = { folded: false, onOpen: () => {} };
  const c = chat({ attachments: FILES, onRemoveAttachment: () => {}, addMenu: ADD, waiting: [{ id: 'w', text: 'x' }], onWaiting: () => {}, held: HELD, heldAction: { label: 'Go', onPress: () => {} }, end: h('button', { type: 'button' }) }, 'at once', { housing: show });
  for (const selector of ['.pu-composer__chip button', '.pu-composer__side button', '.pu-composer__waiting button', '.pu-composer__held button', '.pu-composer__end button']) {
    focusByKeys(q(selector)!);
    c.house({ ...show, folded: true });
    assert.ok(dom.document.activeElement === c.field(), selector);
    c.house(show);
  }
  focusByKeys(c.button());
  c.house({ ...show, folded: true });
  assert.ok(dom.document.activeElement === c.button(), 'Send shows still, and keeps it');
  c.house(show);
  assert.ok(dom.document.activeElement === c.button());
});

test('opened again by its button, which goes, the field has the keyboard; under a finger the talk, and no phone’s keyboard comes up', () => {
  for (const [density, wants] of [['compact', '.pu-composer__input'], ['touch', '#talk']] as const) {
    const show = { folded: true, onOpen: () => {}, talk: () => q('#talk') };
    const c = chat({}, 'at once', { housing: show, round: (n) => h('div', { 'data-density': density }, h('div', { id: 'talk', tabIndex: 0 }), n) });
    act(() => q('.pu-composer__open')!.focus());
    c.house({ ...show, folded: false });
    assert.ok(dom.document.activeElement === q(wants), density);
    tidy();
  }
});

// ----------------------------------------------------------------------------------------------- what a reader is told

/** The states a chat's field is drawn in. */
const STATES: Record<string, Given & { housing?: ComposerHousing }> = {
  rest: { placeholder: 'Tell Ada…' },
  words: { value: 'two\nlines' },
  own: { defaultValue: 'from the application' },
  chips: { attachments: FILES, onRemoveAttachment: () => {}, value: 'x' },
  tools: { addMenu: ADD, tools: h('button', { type: 'button', 'aria-label': 'Point' }), end: h('span', null, 'Ada') },
  working: { working: true, onStop: () => {} },
  'working, with words': { working: true, onStop: () => {}, value: 'x' },
  held: { held: HELD, heldAction: { label: 'Connect', onPress: () => {} }, value: 'x' },
  waiting: { working: true, onStop: () => {}, waiting: [{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }], onWaiting: () => {} },
  folded: { attachments: FILES, value: 'x', housing: { folded: true, onOpen: () => {} } },
  draft: { draftKey: 'chat 1' },
};
const drawn = ({ housing, ...props }: (typeof STATES)[string], density = 'compact'): ReactNode =>
  h('div', { 'data-density': density }, h(ComposerHousingContext, { value: housing ?? null }, h(Composer, { onSend: () => {}, onChange: () => {}, ...props } as unknown as ComposerProps)));

test('what the server sends of each state is made alive without a word, and a draft comes after', async () => {
  dom.sessionStorage.setItem('chat 1', 'kept');
  for (const density of ['compact', 'comfortable'])
    for (const [name, state] of Object.entries(STATES)) {
      const tree = drawn(state, density);
      const html = renderToString(tree);
      assert.doesNotMatch(html, /kept/, 'the server knows no draft');
      const host = dom.document.createElement('div');
      dom.document.body.append(host);
      host.innerHTML = html;
      const field = host.querySelector('textarea');
      const faults: string[] = [];
      const { error } = console;
      console.error = (...args: unknown[]) => void faults.push(String(args[0]));
      let root: Root | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(host, tree, { onRecoverableError: (why) => faults.push(String(why)) });
        });
        assert.deepEqual(faults, [], `${name}, ${density}`);
        assert.ok(host.querySelector('textarea') === field, `${name}: the server's own elements`);
        assert.equal(field!.value, name === 'draft' ? 'kept' : (state.value ?? state.defaultValue ?? ''), name);
      } finally {
        console.error = error;
        act(() => root?.unmount());
        host.remove();
      }
    }
});

test('in every state: a form with a name, a field with a name, buttons that say what they do, and nothing pointing nowhere', () => {
  for (const [name, state] of Object.entries(STATES)) {
    const { housing, ...props } = state;
    const c = chat(props, 'at once', housing ? { housing } : {});
    const root = q('.pu-composer')!;
    assert.deepEqual([root.getAttribute('role'), root.getAttribute('aria-label'), c.field().getAttribute('aria-label')], ['form', 'Message', 'Message'], name);
    for (const button of all('.pu-composer button')) {
      assert.ok((button.getAttribute('aria-label') ?? button.textContent)?.trim() || button.closest('#tool'), `${name}: a button with no name`);
      assert.equal(button.getAttribute('type'), 'button', `${name}: none sends the page's own form`);
      assert.ok(button.parentElement!.closest('button, a') === null, `${name}: a button in a button`);
    }
    for (const el of all('.pu-composer [aria-describedby], .pu-composer [aria-controls], .pu-composer [aria-labelledby]'))
      for (const attribute of ['aria-describedby', 'aria-controls', 'aria-labelledby'])
        for (const id of el.getAttribute(attribute)?.split(' ') ?? []) assert.ok(dom.document.getElementById(id), `${name}: ${attribute} ${id}`);
    for (const list of all('.pu-composer ul')) assert.ok(Array.from(list.children).every((el) => el.localName === 'li') && list.getAttribute('aria-label'), name);
    tidy();
  }
});

test('its words are the family’s, and an application’s own', () => {
  const c = chat({ label: 'Ask Ada', placeholder: 'Anything' });
  assert.deepEqual([c.field().getAttribute('aria-label'), q('.pu-composer')!.getAttribute('aria-label'), c.field().placeholder], ['Ask Ada', 'Ask Ada', 'Anything']);
});
