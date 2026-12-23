// A row whose things come and go: the keyboard on one that leaves goes to what has taken its place, and never anywhere
// when it was somewhere else.
import { dom } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { rememberOpener, returnFocus } from './focus.ts';
import { useInPlace } from './in-place.ts';
import { cleanup, focusByKeys, mountTree } from './render.test-helper.ts';
import { keysOf } from './talk-model.ts';

afterEach(cleanup);

/** A part of the application's that takes the keyboard as the things of the row change. */
function Takes({ to, now }: { to: string; now: string }): ReactNode {
  const was = useRef(now);
  useLayoutEffect(() => {
    if (was.current !== now) dom.document.getElementById(to)!.focus();
    was.current = now;
  }, [now]);
  return null;
}

function setup(first: string[], { home = false, buttons = 2, takes = '' } = {}) {
  let set: (ids: string[]) => void = () => {};
  function Row(): ReactNode {
    const [ids, setIds] = useState(first);
    set = (next) => act(() => setIds(next));
    const row = useRef<HTMLDivElement | null>(null);
    const keys = keysOf(ids.map((id) => ({ id })));
    const place = useInPlace(row, keys, home ? () => dom.document.getElementById('home') : undefined);
    const thing = (id: string, i: number): ReactNode =>
      buttons === 1
        ? h('button', { key: keys[i], 'data-key': keys[i], id: keys[i] })
        : h('span', { key: keys[i], 'data-key': keys[i] }, h('i', null, id), Array.from({ length: buttons }, (_, n) => h('button', { key: n, id: `${keys[i]} ${n}` })));
    return h('div', null, h('button', { id: 'before' }), h('button', { id: 'home' }), h('div', { ...place, ref: row, id: 'row' }, ids.map(thing)), takes && h(Takes, { to: takes, now: ids.join() }));
  }
  mountTree(h(Row));
  return { set: (ids: string[]) => set(ids), at: (): string | undefined => dom.document.activeElement?.id, on: (id: string) => focusByKeys(dom.document.getElementById(id)!) };
}

test('the keyboard goes to the next thing, and to the same button of it; with none after, to the one before', () => {
  const r = setup(['a', 'b', 'c']);
  r.on('b 1');
  r.set(['a', 'c']);
  assert.equal(r.at(), 'c 1');
  r.set(['a']);
  assert.equal(r.at(), 'a 1');
  const one = setup(['x', 'y', 'z'], { buttons: 1 });
  one.on('y');
  one.set(['x', 'z', 'w']);
  assert.equal(one.at(), 'z', 'things that are buttons themselves');
});

test('several at once: the nearest that is still there, however the row has been put meanwhile', () => {
  const r = setup(['a', 'b', 'c', 'd', 'e']);
  r.on('c 0');
  r.set(['e', 'd', 'c', 'b', 'a']);
  assert.equal(r.at(), 'c 0', 'a new order moves nothing');
  r.set(['e', 'd', 'a']);
  assert.equal(r.at(), 'a 0', 'the next in the order it left');
});

test('with none left: where the row says, else what had the keyboard before the row', () => {
  const home = setup(['a'], { home: true });
  home.on('a 0');
  home.set([]);
  assert.equal(home.at(), 'home');
  cleanup();
  const r = setup(['a', 'b']);
  r.on('before');
  r.on('a 0');
  r.set(['b']);
  assert.equal(r.at(), 'b 0');
  r.set([]);
  assert.equal(r.at(), 'before');
});

test('a keyboard that is somewhere else is left there, though it was here before', () => {
  const r = setup(['a', 'b'], { home: true });
  r.on('a 0');
  r.on('before');
  r.set(['b']);
  assert.equal(r.at(), 'before');
  // Moved by the very change that takes the thing out.
  r.on('b 0');
  act(() => {
    dom.document.getElementById('home')!.focus();
  });
  r.set([]);
  assert.equal(r.at(), 'home');
});

test('given to something else as the thing goes, before the row hears of it, the keyboard stays there', () => {
  const r = setup(['a', 'b'], { takes: 'before' });
  r.on('a 0');
  r.set(['b']);
  assert.equal(r.at(), 'before');
});

test('a window that loses the keyboard has not left the thing', () => {
  const r = setup(['a', 'b']);
  r.on('a 1');
  act(() => void dom.document.getElementById('a 1')!.dispatchEvent(new dom.FocusEvent('focusout', { bubbles: true, relatedTarget: null })));
  r.set(['b']);
  assert.equal(r.at(), 'b 1');
});

test('a menu opened from a thing that has gone asks for its place as it closes', () => {
  const r = setup(['a', 'b']);
  r.on('a 0');
  const opener = rememberOpener(dom.document.getElementById('a 0'));
  const menu = dom.document.createElement('button');
  dom.document.body.append(menu);
  // The keyboard is in the menu, outside the row; the thing goes.
  act(() => menu.focus());
  r.set(['b']);
  assert.ok(dom.document.activeElement === menu, 'and the menu keeps the keyboard');
  act(() => returnFocus(dom.document, opener));
  menu.remove();
  assert.equal(r.at(), 'b 0');
});

test('come back from a menu of its own, a thing still knows what had the keyboard before the row', () => {
  const r = setup(['a']);
  const menu = dom.document.createElement('button');
  dom.document.body.append(menu);
  r.on('before');
  r.on('a 0');
  act(() => menu.focus());
  r.on('a 0');
  menu.remove();
  r.set([]);
  assert.equal(r.at(), 'before');
});
