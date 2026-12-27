// ChatButton: its name says what waits; one press for a double one, and a held key's repeats are none; the key it shows
// is for the page to answer; and what tells its state is in the button, beside an icon that stays.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, createRef, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { SearchIcon } from '../icons/icons.ts';
import { ChatButton, type ChatButtonProps, type ChatButtonState } from './chat-button.ts';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { pressOn, tidy } from './composer.test-helper.ts';
import { MessagesProvider } from './messages-provider.ts';
import { focusByKeys, hover, mountTree } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { SECOND_MS } from './second-press.ts';

const pass = (ms: number): void =>
  act(() => {
    for (let at = 0; at < ms; at += 16) runFrame();
    mock.timers.tick(ms);
  });
useTestClock();
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  dom.document.documentElement.setAttribute('data-os', 'mac');
});
afterEach(() => {
  tidy();
  pass(2 * SECOND_MS);
  mock.timers.reset();
});

const q = (selector: string): HTMLElement => dom.document.querySelector<HTMLElement>(selector)!;
const button = (): HTMLButtonElement => q('.pu-chatbutton') as HTMLButtonElement;
const draw = (props: ChatButtonProps = {}, round = (part: ReactNode): ReactNode => part) => {
  const t = mountTree(round(h(ChatButton, props)));
  return { ...t, set: (next: ChatButtonProps) => t.render(round(h(ChatButton, { ...props, ...next }))) };
};

test('its name says what it does and what waits, in the application’s words where there are any', () => {
  const { set } = draw();
  const names: Record<ChatButtonState, string> = { idle: 'Open the chat', working: 'Open the chat, working', unread: 'Open the chat, new answer' };
  for (const [state, name] of Object.entries(names)) {
    set({ state: state as ChatButtonState });
    assert.deepEqual([button().getAttribute('aria-label'), button().dataset['state']], [name, state]);
  }
  set({ state: 'unread', label: 'Ask Ada' });
  assert.equal(button().getAttribute('aria-label'), 'Ask Ada, new answer');
  tidy();
  draw({ state: 'working' }, (part) => h(MessagesProvider, { messages: { chat: { open: 'Chat öffnen', chatMarks: { working: 'arbeitet' } } } as never, children: part }));
  assert.equal(button().getAttribute('aria-label'), 'Chat öffnen, arbeitet');
});

test('it is one press for a double one, by the pointer and by a held key', () => {
  let presses = 0;
  draw({ onPress: () => (presses += 1) });
  pressOn(button());
  pressOn(button());
  assert.equal(presses, 1);
  pass(SECOND_MS);
  focusByKeys(button());
  const enter = (repeat: boolean): boolean => {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', repeat });
    act(() => void button().dispatchEvent(event));
    return event.defaultPrevented;
  };
  assert.deepEqual([enter(true), enter(false)], [true, false], 'a key held down presses no more than once');
  act(() => button().click());
  assert.equal(presses, 2);
});

test('its tooltip says its name and shows its key, which is the page’s to answer', () => {
  let presses = 0;
  const { set } = draw({ state: 'working', onPress: () => (presses += 1) });
  hover(button());
  pass(400);
  assert.equal(q('.pu-tooltip').textContent, 'Open the chat, working⌘J');
  assert.equal(button().getAttribute('aria-keyshortcuts'), 'Meta+J');
  act(() => void dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'j', code: 'KeyJ', metaKey: true })));
  assert.equal(presses, 0);
  set({ keys: '⌘ K' });
  assert.equal(button().getAttribute('aria-keyshortcuts'), 'Meta+K');
  set({ keys: false });
  assert.equal(button().hasAttribute('aria-keyshortcuts'), false);
});

test('what it says more stands in its tooltip and is its description, with or without the tooltip', () => {
  draw({ more: 'Drag it to another corner' });
  assert.equal(button().getAttribute('aria-description'), 'Drag it to another corner');
  hover(button());
  pass(400);
  assert.equal(q('.pu-tooltip__more').textContent, 'Drag it to another corner');
  assert.equal(button().getAttribute('aria-label'), 'Open the chat');
  tidy();
  draw();
  assert.equal(button().hasAttribute('aria-description'), false);
});

test('the ring of work and the dot of an answer come and go beside an icon that stays, and are not read', () => {
  const { set } = draw();
  const icon = q('.pu-chatbutton__icon');
  const drawn = (): boolean[] => ['.pu-spinner', '.pu-chatbutton__dot'].map((selector) => Boolean(q(selector)));
  assert.deepEqual(drawn(), [false, false]);
  set({ state: 'working' });
  assert.deepEqual(drawn(), [true, false]);
  assert.equal(q('.pu-spinner').getAttribute('aria-hidden'), 'true');
  set({ state: 'unread' });
  assert.deepEqual(drawn(), [false, true]);
  assert.equal(q('.pu-chatbutton__dot').getAttribute('aria-hidden'), 'true');
  same(q('.pu-chatbutton__icon'), icon);
  const own = button().querySelector('svg')!.innerHTML;
  set({ icon: SearchIcon });
  assert.notEqual(button().querySelector('svg')!.innerHTML, own);
});

test('it is a button wherever it stands: no form is sent by it, its element is given, and a server draws the same', () => {
  const ref = createRef<HTMLButtonElement>();
  let sent = 0;
  mountTree(h('form', { onSubmit: () => (sent += 1) }, h(ChatButton, { ref })));
  same(ref.current, button());
  pressOn(button());
  assert.equal(sent, 0);
  assert.match(renderToString(h(ChatButton, { state: 'unread' })), /^<button type="button" class="pu-chatbutton" tabindex="0" data-state="unread" aria-label="Open the chat, new answer"/);
});
