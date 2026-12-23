import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, type JSX, type ReactNode } from 'react';
import { useChatKey } from './chat-keys.ts';
import { useLayer } from './layers.ts';
import { cleanup, fire, mount, watchListeners } from './render.test-helper.ts';
import { useKeys, useQuietKeys } from './use-keys.ts';

const heard: string[] = [];
/** What a developer is told. */
const told: string[] = [];
const { warn } = console;
beforeEach(() => {
  console.warn = (...words: unknown[]) => void told.push(words.join(' '));
});
afterEach(() => {
  cleanup();
  // What a test left down is let go.
  fire(dom, new dom.Event('blur'));
  console.warn = warn;
  heard.length = 0;
  told.length = 0;
});

/** A chat of which only the key is there. */
function Chat({ name, keys = '⌘ J', children }: { name: string; keys?: string | false; children?: ReactNode }): JSX.Element {
  const root = useRef<HTMLDivElement | null>(null);
  useChatKey(keys, () => root.current, () => void heard.push(name));
  return h('div', { ref: root, id: name, className: 'pu-chat' }, h('button', { id: `${name}-field` }, name), children);
}

/** The key, pressed somewhere: true when nobody took it. */
function press(target: Element = dom.document.body, more: KeyboardEventInit & { isComposing?: boolean } = {}): boolean {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'j', code: 'KeyJ', metaKey: true, ...more });
  fire(target, event);
  return !event.defaultPrevented;
}
const mac = (): void => dom.document.documentElement.setAttribute('data-os', 'mac');
const at = (id: string): HTMLElement => dom.document.getElementById(id)!;

describe('the key of a chat', () => {
  it('is heard wherever the keyboard is in the page, and is then nobody else’s', () => {
    mac();
    mount(h('div', null, h('input', { id: 'other' }), h(Chat, { name: 'one' })));
    assert.equal(press(at('other')), false);
    assert.equal(press(), false);
    assert.deepEqual(heard, ['one', 'one']);
    assert.equal(press(dom.document.body, { key: 'k', code: 'KeyK' }), true);
    assert.equal(press(dom.document.body, { shiftKey: true }), true);
    assert.equal(heard.length, 2);
  });

  it('is answered once however many chats there are, by the one that was used last', () => {
    mac();
    mount(h('div', null, h(Chat, { name: 'one' }), h(Chat, { name: 'two' }), h(Chat, { name: 'three' })));
    press();
    assert.deepEqual(heard.splice(0), ['one'], 'the first of them before any was used');
    act(() => at('three-field').focus());
    press();
    fire(at('two-field'), new dom.PointerEvent('pointerdown', { bubbles: true }));
    press();
    act(() => at('three-field').blur());
    press();
    assert.deepEqual(heard, ['three', 'two', 'two']);
  });

  it('goes to the next one that could answer when the last is out of reach', () => {
    mac();
    const m = mount(h('div', null, h('div', { id: 'round' }, h(Chat, { name: 'one' })), h(Chat, { name: 'two' })));
    press();
    m.find('#round')!.setAttribute('inert', '');
    press();
    m.find('#round')!.removeAttribute('inert');
    press();
    assert.deepEqual(heard, ['one', 'two', 'one']);
  });

  it('leaves the key to a field that uses it itself, and to an input method that is composing', () => {
    mac();
    const m = mount(h('div', null, h(Chat, { name: 'one', children: h('input', { id: 'mine', onKeyDown: (event: KeyboardEvent) => event.preventDefault() } as never) })));
    press(m.find('#mine')!);
    assert.equal(press(at('one-field'), { isComposing: true }), true);
    assert.deepEqual(heard, []);
  });

  it('is one press while it is held down', () => {
    mac();
    mount(h(Chat, { name: 'one' }));
    press();
    assert.equal(press(dom.document.body, { repeat: true }), false, 'the rest is still not the page’s');
    assert.deepEqual(heard, ['one']);
  });

  /** Something open over the page; `keys`, it has them to itself, as a menu does. */
  function Over({ modal = false, keys = false, children }: { modal?: boolean; keys?: boolean; children?: ReactNode }): JSX.Element {
    const surface = useRef<HTMLDivElement | null>(null);
    useLayer(true, { modal, keys, holds: (node) => Boolean(surface.current?.contains(node)), surface: () => surface.current });
    return h('div', { ref: surface }, children);
  }

  it('is not heard behind a dialog, a menu or a list of choices, and is again when that has gone; a popover leaves it', () => {
    mac();
    const over: [string, ReactNode, boolean][] = [
      ['a dialog', h(Over, { modal: true }), false],
      ['a menu, or a list of choices', h(Over, { keys: true }), false],
      ['a popover, and the list of chats in one', h(Over, null, h('div', { role: 'listbox' })), true],
    ];
    for (const [what, open, answers] of over) {
      const m = mount(h('div', null, h(Chat, { name: 'one' }), open));
      assert.equal(press(), !answers, what);
      assert.deepEqual(heard.splice(0), answers ? ['one'] : [], what);
      m.render(h('div', null, h(Chat, { name: 'one' }), null));
      press();
      assert.deepEqual(heard.splice(0), ['one'], what);
      m.unmount();
    }
  });

  it('is quiet while what fills the page has the keys to itself', () => {
    mac();
    function Player(): null {
      useQuietKeys();
      return null;
    }
    const m = mount(h('div', null, h(Chat, { name: 'one' }), h(Player)));
    assert.equal(press(), true);
    m.render(h('div', null, h(Chat, { name: 'one' })));
    press();
    assert.deepEqual(heard, ['one']);
  });

  it('is no clash of keys however many chats have it; a developer is told of the page’s own with the same one', () => {
    mac();
    function Own(): null {
      useKeys([{ keys: '⌘ J', run: () => void heard.push('own'), name: 'duplicate' }]);
      return null;
    }
    const chats = [h(Chat, { key: 'one', name: 'one' }), h(Chat, { key: 'two', name: 'two' })];
    const m = mount(h('div', null, chats));
    assert.deepEqual(told, []);
    m.render(h('div', null, chats, h(Own)));
    assert.equal(told.length, 1);
    assert.match(told[0]!, /“⌘ J” is bound twice at the window: the chat and duplicate/);
  });

  it('is Ctrl J off a Mac, and ⌃ J is nobody’s on one', () => {
    dom.document.documentElement.setAttribute('data-os', 'windows');
    const m = mount(h(Chat, { name: 'one' }));
    assert.equal(press(dom.document.body, { metaKey: false, ctrlKey: true }), false);
    m.unmount();
    mac();
    mount(h(Chat, { name: 'one' }));
    assert.equal(press(dom.document.body, { metaKey: false, ctrlKey: true }), true);
    assert.deepEqual(heard, ['one']);
  });

  it('is the one it was given last, and none at all without one', () => {
    mac();
    const listening = watchListeners();
    const m = mount(h(Chat, { name: 'one', keys: false }));
    const before = listening.live();
    assert.equal(press(), true);
    m.render(h(Chat, { name: 'one', keys: '⌘ K' }));
    assert.equal(press(), true);
    assert.equal(press(dom.document.body, { key: 'k', code: 'KeyK' }), false);
    fire(dom.document.body, new dom.KeyboardEvent('keyup', { bubbles: true, key: 'k', code: 'KeyK' }));
    m.render(h(Chat, { name: 'one', keys: false }));
    assert.equal(listening.live(), before);
    m.unmount();
    listening.stop();
    assert.deepEqual(heard, ['one']);
  });

  it('leaves nothing behind it, and the chats that stay keep their order', () => {
    mac();
    const m = mount(h('div', null, h(Chat, { key: 'one', name: 'one' }), h(Chat, { key: 'two', name: 'two' })));
    act(() => at('two-field').focus());
    m.render(h('div', null, h(Chat, { key: 'one', name: 'one' })));
    press();
    m.render(h('div', null, h(Chat, { key: 'one', name: 'one' }), h(Chat, { key: 'three', name: 'three' })));
    press();
    assert.deepEqual(heard, ['one', 'one']);
  });
});
