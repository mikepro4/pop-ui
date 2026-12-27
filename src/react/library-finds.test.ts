// LibraryBrowser's ways round what it holds: what a search of every kind finds stands in the order it is given; every kind
// is reached by a key on the rail; and what is looked for while its kind is still coming is found as it comes.
import { dom } from './dom.test-helper.ts';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { active, all, BOXES, field, got, key, Page, q, quiet, said, tile, type, type Got, type Props } from './library-page.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import type { LibraryItem, LibraryKind } from './library-browser.ts';

afterEach(() => {
  cleanup();
  quiet();
  mock.timers.reset();
});

const named = (kind: string, n: number): LibraryItem[] => Array.from({ length: n }, (_, i) => ({ id: `${kind}-${i + 1}`, kind, name: `Glow ${i + 1}` }));
const MANY: LibraryKind[] = ['icons', 'shapes', 'motions', 'sounds'].map((id) => ({ id, label: id }));
const heads = (): string[] => all('.pu-librarybrowser__groupname').map((el) => el.textContent!);

test('what a search of every kind finds stands in the order given for it, the kinds not named after them as on the rail; the arrows begin there', () => {
  const items = [...named('icons', 3), ...named('sounds', 1), ...named('shapes', 1), ...named('motions', 2)];
  const show = (more: Props): void => void mount(h(Page, { got: got(), startKind: 'icons', more: { kinds: MANY, items, ...more } }));
  show({ query: 'glow' });
  assert.deepEqual(heads(), ['icons', 'shapes', 'motions', 'sounds'], 'as on the rail');
  cleanup();
  show({ query: 'glow', searchOrder: ['motions', 'gone', 'shapes'] });
  assert.deepEqual(heads(), ['motions', 'shapes', 'icons', 'sounds']);
  assert.deepEqual(all('.pu-librarybrowser__kind').map((el) => el.getAttribute('aria-label')), MANY.map((k) => k.label), 'the rail is as it was');
  act(() => field().focus());
  key(field(), 'ArrowDown');
  same(active(), tile('motions-1'));
  cleanup();
  show({ query: 'glow', searchIn: 'kind', searchOrder: ['motions'], groups: [{ id: 'b', label: 'B' }, { id: 'a', label: 'A' }], items: named('icons', 4).map((x, i) => ({ ...x, group: i % 2 ? 'a' : 'b' })) });
  assert.deepEqual(heads(), ['B', 'A'], 'inside the kind the groups have their own');
});

test('an order written anew each time is no new order: nothing is looked through again', () => {
  let read = 0;
  let again: () => void = () => {};
  const filter = (): boolean => ((read += 1), true);
  function Again(): ReactNode {
    const [query, setQuery] = useState('glow');
    const [, setTurn] = useState(0);
    again = () => act(() => setTurn((n) => n + 1));
    return h(Page, { got: got(), startKind: 'icons', more: { kinds: MANY, items: MINE, filter, query, onQuery: setQuery, searchOrder: ['motions'] } });
  }
  const MINE = [...named('icons', 3), ...named('motions', 3)];
  mount(h(Again));
  const once = read;
  assert.ok(once >= 6);
  again();
  again();
  assert.equal(read, once);
  type(field(), 'glo');
  assert.ok(read > once, 'a letter is');
});

const TWELVE: LibraryKind[] = Array.from({ length: 12 }, (_, i) => ({ id: `k${i + 1}`, label: `Kind ${i + 1}` }));
const rail = (): HTMLElement[] => all('.pu-librarybrowser__kind');
const railed = (more: Props = {}): Got => {
  const g = got();
  mount(h(Page, { got: g, startKind: 'k1', more: { kinds: TWELVE, items: BOXES, ...more } }));
  return g;
};
const openNow = (): string | null | undefined => rail().find((el) => el.getAttribute('aria-current') === 'true')?.getAttribute('aria-label');

test('the rail is one stop, on the open kind; ↑ ↓, Home and End open the next, the tenth and after too, and the keyboard goes with them', () => {
  const g = railed();
  const stops = (): (string | null)[] => rail().filter((el) => el.tabIndex === 0).map((el) => el.getAttribute('aria-label'));
  assert.deepEqual(stops(), ['Kind 1']);
  act(() => rail()[0]!.focus());
  const go = (name: string, to: string): void => {
    const event = key(active()!, name);
    assert.ok(event.defaultPrevented, `${name} does not scroll the rail`);
    assert.deepEqual([openNow(), stops(), active()?.getAttribute('aria-label')], [to, [to], to], name);
  };
  go('ArrowUp', 'Kind 1');
  assert.deepEqual(g.kinds, [], 'there is none before the first');
  go('ArrowDown', 'Kind 2');
  go('End', 'Kind 12');
  go('ArrowDown', 'Kind 12');
  go('ArrowUp', 'Kind 11');
  go('ArrowUp', 'Kind 10');
  go('Home', 'Kind 1');
  assert.deepEqual(g.kinds, ['k2', 'k12', 'k11', 'k10', 'k1'], 'each asked for once');
  key(active()!, '9');
  assert.equal(openNow(), 'Kind 9', '1 to 9 still open the first nine');
  go('ArrowDown', 'Kind 10');
  for (const more of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }]) assert.ok(!key(active()!, 'ArrowDown', more).defaultPrevented);
  assert.ok(!key(active()!, 'ArrowRight').defaultPrevented);
  assert.equal(openNow(), 'Kind 10');
});

test('a rail with none of its kinds open has its first as its stop; an application that keeps the kind keeps the stop, the keyboard goes on', () => {
  const g = railed({ kind: 'other' });
  assert.deepEqual(rail().map((el) => el.tabIndex), [0, ...Array.from({ length: 11 }, () => -1)]);
  act(() => rail()[0]!.focus());
  key(active()!, 'ArrowDown');
  assert.deepEqual(g.kinds, ['k1'], 'the first is the next there is');
  cleanup();
  const kept = railed({ kind: 'k3' });
  act(() => rail()[2]!.focus());
  key(active()!, 'ArrowDown');
  assert.deepEqual([kept.kinds, openNow(), active()?.getAttribute('aria-label')], [['k4'], 'Kind 3', 'Kind 4']);
  assert.deepEqual(rail().filter((el) => el.tabIndex === 0).map((el) => el.getAttribute('aria-label')), ['Kind 3']);
});

test('looked for while its kind is still coming, a thing is found as it comes: nothing said to be missing before, the keyboard still in the search, the browser never closed', () => {
  for (const more of [{}, { searchIn: 'kind' as const }, { form: 'popover' as const }]) {
    const name = JSON.stringify(more);
    const g = got();
    let come: () => void = () => {};
    let part: () => void = () => {};
    mock.timers.enable({ apis: ['setTimeout'] });
    function Late(): ReactNode {
      const [items, setItems] = useState<readonly LibraryItem[]>([]);
      const [loading, setLoading] = useState(true);
      part = () => act(() => setItems(BOXES.slice(0, 3)));
      come = () => act(() => { setItems(BOXES); setLoading(false); });
      return h(Page, { got: g, more: { ...more, items, loading } });
    }
    mount(h(Late));
    const rest = (): void => act(() => mock.timers.tick(1000));
    act(() => field().focus());
    quiet();
    type(field(), 'item 77');
    rest();
    type(field(), 'item 7');
    type(field(), 'item 77');
    rest();
    part();
    rest();
    assert.deepEqual([said(), q('.pu-librarybrowser__empty'), all('[data-item]').length], ['', null, 0], `${name}: nothing is said of it yet`);
    assert.ok(all('.pu-librarybrowser__tile--coming').length > 0);
    come();
    assert.deepEqual(all('[data-item]').map((el) => el.dataset.item), ['boxes-77', 'boxes-177'], name);
    same(active(), field());
    assert.equal(said(), '');
    rest();
    assert.equal(said(), '2 found', name);
    assert.deepEqual(g.opens, []);
    cleanup();
    quiet();
    mock.timers.reset();
  }
});

test('↵ in the search takes the first of what is found, where the page asks for that: its tile is marked, and it is said', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const g = got();
  mount(h(Page, { got: g, stays: true, more: { enterTakesFirst: true } }));
  const first = (): (string | undefined)[] => all('[data-first]').map((el) => el.closest<HTMLElement>('[data-item]')?.dataset.item);
  act(() => field().focus());
  key(field(), 'Enter');
  assert.deepEqual([g.added, first()], [[], []], 'nothing is looked for yet');
  quiet();
  type(field(), 'item 7');
  assert.deepEqual(first(), ['boxes-7']);
  act(() => mock.timers.tick(1000));
  assert.equal(said(), '38 found, Item 7 first');
  assert.ok(key(field(), 'Enter', { repeat: true }).defaultPrevented);
  assert.deepEqual(g.added, [], 'a key held down from before takes nothing');
  key(field(), 'Enter', { shiftKey: true });
  assert.deepEqual([g.added, active() === field(), g.opens], [[['boxes-7', true]], true, []], '⇧ ↵ adds it and stays');
  type(field(), 'nothing of that name');
  key(field(), 'Enter');
  assert.deepEqual([g.added.length, first()], [1, []]);
  type(field(), 'item 7');
  key(field(), 'Enter');
  assert.deepEqual(g.added.at(-1), ['boxes-7', false]);
});

test('not asked for, ↵ in the search takes nothing; nor under a finger, whose keyboard ↵ puts away, nor with one thing large', () => {
  for (const page of [{ more: {} }, { more: { enterTakesFirst: true }, touch: true }] as const) {
    const g = got();
    mount(h(Page, { got: g, ...page }));
    type(field(), 'item 7');
    key(field(), 'Enter');
    assert.deepEqual([g.added, all('[data-first]').length], [[], 0]);
    cleanup();
  }
  const g = got();
  mount(h(Page, { got: g, more: { enterTakesFirst: true } }));
  type(field(), 'item 7');
  act(() => tile('boxes-77').focus());
  key(active()!, ' ');
  assert.ok(q('.pu-librarybrowser__details'));
  assert.equal(all('[data-first]').length, 0);
});

test('a kind whose own things come late, with nothing looked for, says nothing there is only once they have not come', () => {
  let come: () => void = () => {};
  mock.timers.enable({ apis: ['setTimeout'] });
  function Late(): ReactNode {
    const [loading, setLoading] = useState(true);
    come = () => act(() => setLoading(false));
    return h(Page, { got: got(), more: { items: [], loading } });
  }
  mount(h(Late));
  quiet();
  act(() => mock.timers.tick(1000));
  assert.deepEqual([said(), q('.pu-librarybrowser__empty')], ['', null]);
  come();
  act(() => mock.timers.tick(1000));
  assert.equal(said(), 'Nothing here.');
  assert.ok(dom.document.querySelector('.pu-librarybrowser__empty') !== null);
});
