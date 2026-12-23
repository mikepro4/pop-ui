// The keyboard in a list whose things come and go: what is left of the very thing, the next that stays, the last before
// it; also when it was in a menu meanwhile.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useLayoutEffect, useRef, type JSX } from 'react';
import { rememberOpener, returnFocus } from './focus.ts';
import { useKeyboardPlace } from './keyboard-place.ts';

afterEach(cleanup);

/** A list of things by their names; one written in capitals has nothing in it to press. */
function List({ things, keep = '' }: { things: readonly string[]; keep?: string }): JSX.Element {
  const box = useRef<HTMLDivElement | null>(null);
  const place = useKeyboardPlace(box, things, (thing) => thing.querySelector('button'));
  return h(
    'div',
    { id: 'list', ...place },
    h('div', { ref: box }, things.map((name) => h('div', { key: name, id: name }, name === name.toUpperCase() ? null : h('button', { key: keep.includes(name) ? 'other' : 'own', type: 'button' }, name)))),
  );
}
const on = (): string => dom.document.activeElement?.textContent ?? '';
const button = (name: string): HTMLButtonElement => dom.document.querySelector<HTMLButtonElement>(`#${name} button`)!;

test('what is left of the very thing, else the next that stays and can take it, else the last before', () => {
  const m = mount(h(List, { things: ['a', 'b', 'c', 'd'] }));
  act(() => button('b').focus());
  // Its button is another element now: the thing itself is still in its place.
  m.render(h(List, { things: ['a', 'b', 'c', 'd'], keep: 'b' }));
  assert.equal(on(), 'b');
  // It leaves, and the one after it with it: the next that stays.
  m.render(h(List, { things: ['a', 'd', 'e'] }));
  assert.equal(on(), 'd');
  // What stands after it was not there when it got the keyboard: the order is that of just before it left.
  m.render(h(List, { things: ['a', 'e'] }));
  assert.equal(on(), 'e');
  m.render(h(List, { things: ['x', 'a'] }));
  assert.equal(on(), 'a', 'nothing after it: the last before');
  // Things with nothing to press are passed over, on both sides.
  m.render(h(List, { things: ['x', 'a', 'B', 'C'] }));
  m.render(h(List, { things: ['x', 'B', 'C'] }));
  assert.equal(on(), 'x');
  m.render(h(List, { things: ['B'] }));
  assert.ok(dom.document.activeElement === dom.document.body);
});

test('the next is by the order the list had last, not by the one it had when the keyboard came', () => {
  const m = mount(h(List, { things: ['a', 'b', 'c'] }));
  act(() => button('b').focus());
  m.render(h(List, { things: ['a', 'b', 'x', 'c'] }));
  assert.equal(on(), 'b');
  m.render(h(List, { things: ['a', 'x', 'c'] }));
  assert.equal(on(), 'x');
});

test('a thing that leaves as something else is given the keyboard leaves it there', () => {
  const Field = ({ take }: { take: boolean }): JSX.Element => {
    const el = useRef<HTMLInputElement | null>(null);
    useLayoutEffect(() => {
      if (take) el.current!.focus();
    }, [take]);
    return h('input', { ref: el, id: 'field' });
  };
  const page = (things: readonly string[], take: boolean): JSX.Element => h('div', null, h(Field, { take }), h(List, { things }));
  const m = mount(page(['a', 'b'], false));
  act(() => button('a').focus());
  m.render(page(['b'], true));
  assert.ok(dom.document.activeElement === dom.document.getElementById('field'));
});

test('a keyboard that is elsewhere is left there, and one that left by itself is not fetched back', () => {
  const m = mount(h(List, { things: ['a', 'b'] }));
  const field = dom.document.createElement('input');
  m.host.after(field);
  act(() => button('a').focus());
  act(() => field.focus());
  m.render(h(List, { things: ['b'] }));
  assert.ok(dom.document.activeElement === field);
  act(() => button('b').focus());
  act(() => button('b').blur());
  m.render(h(List, { things: ['c'] }));
  assert.ok(dom.document.activeElement === dom.document.body);
  field.remove();
});

test('what was opened from a thing that has gone gives the keyboard to what stands in its place: by a key and by a press', () => {
  const m = mount(h(List, { things: ['a', 'b', 'c'] }));
  const menu = dom.document.createElement('button');
  dom.document.body.append(menu);
  const openedFrom = (name: string): (() => void) => {
    const opener = rememberOpener(button(name));
    act(() => menu.focus());
    return () => act(() => returnFocus(dom.document, opener));
  };
  act(() => button('b').focus());
  const close = openedFrom('b');
  m.render(h(List, { things: ['a', 'c'] }));
  close();
  assert.equal(on(), 'c');
  // Pressed, with the keyboard on another thing: it is the pressed one's place.
  m.render(h(List, { things: ['a', 'b', 'c', 'd'] }));
  act(() => button('d').focus());
  act(() => pointer(button('a'), 'pointerdown', 10));
  const closed = openedFrom('a');
  m.render(h(List, { things: ['b', 'c', 'd'] }));
  closed();
  assert.equal(on(), 'b');
  // Nothing in its place can take it: the list says so, and does not guess.
  const again = openedFrom('b');
  m.render(h(List, { things: ['A'] }));
  again();
  assert.notEqual(on(), 'A');
  menu.remove();
});
