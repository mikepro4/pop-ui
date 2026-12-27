// LibraryBrowser, left and come back to: a kind, a group and a search stand where they were left, with the tile that was in
// hand, also when their things come late; a search that is typed starts at its best match. And how it is closed: by Esc or
// Back, by its button, by a press outside, in every form.
import { dom } from './dom.test-helper.ts';
import { active, all, BOXES, field, got, heights, key, Page, q, RINGS, room, scroller, scrollTo, tile, type, watchedSizes, type Got, type Props } from './library-page.test-helper.ts';
import { cleanup, fire, mount, press, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import type { LibraryItem } from './library-browser.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

beforeEach(() => dom.document.documentElement.setAttribute('data-os', 'mac'));
afterEach(cleanup);

/** The page's boxes (two groups, no heads) and rings; `late`: the boxes come once `come` is called, each time. */
type Hand = Got & { kind(kind: string): void; come(items?: readonly LibraryItem[]): void };
function Two(props: { g: Hand; late?: boolean; more?: Props; touch?: boolean }): ReactNode {
  const { g } = props;
  const [kind, setKind] = useState('boxes');
  const [boxes, setBoxes] = useState<readonly LibraryItem[] | null>(BOXES);
  g.kind = (next) => act(() => {
    setKind(next);
    if (props.late) setBoxes(null);
  });
  g.come = (items = BOXES) => act(() => setBoxes(items));
  const there = kind === 'rings' ? RINGS : boxes;
  return h(Page, { got: g, touch: props.touch ?? false, more: { kind, onKind: (k) => g.kind(k), items: there ?? [], loading: there === null, ...props.more } });
}
const hand = (): Hand => ({ ...got(), kind: () => {}, come: () => {} });
/** The first thing of the row that is seen first, and how far that row stands over the grid's top. */
const seenFirst = (): [string | null, number] => {
  for (const row of all('.pu-librarybrowser__row[data-row="items"]')) {
    const top = parseFloat(row.style.top);
    if (top + row.offsetHeight > scroller().scrollTop) return [row.querySelector('[data-item]')!.getAttribute('data-item'), scroller().scrollTop - top];
  }
  return [null, 0];
};
const stop = (): string | null | undefined => q('.pu-librarybrowser__grid [data-item][tabindex="0"]')?.getAttribute('data-item');

test('a kind come back to stands where it was left, to the pixel, with the tile that was in hand; by the keys from a tile, that one has the keyboard', () => {
  const g = hand();
  mount(h(Two, { g }));
  typeKey(field(), 'ArrowDown');
  for (let i = 0; i < 9; i += 1) typeKey(active()!, 'ArrowDown');
  typeKey(active()!, 'ArrowRight');
  const its = active()!.getAttribute('data-item')!;
  scrollTo(scroller().scrollTop + 77);
  const [was, at] = [seenFirst(), scroller().scrollTop];
  assert.ok(at > 1000);
  typeKey(active()!, '2');
  assert.equal(scroller().scrollTop, 0);
  same(active(), tile('rings-1'));
  typeKey(active()!, 'ArrowRight');
  scrollTo(500);
  typeKey(active()!, '1');
  assert.deepEqual([scroller().scrollTop, seenFirst()], [at, was]);
  same(active(), tile(its));
  // And the other one, by a press on the rail, which keeps the keyboard.
  press(all('.pu-librarybrowser__kind')[1]!);
  assert.deepEqual([scroller().scrollTop, stop()], [500, 'rings-2']);
});

test('left with its details open, it stands behind them where it stood, that thing in hand', () => {
  const g = hand();
  mount(h(Two, { g }));
  scrollTo(2000);
  key(tile('boxes-37'), ' ');
  assert.ok(q('.pu-librarybrowser__details'));
  g.kind('rings');
  g.kind('boxes');
  assert.deepEqual([q('.pu-librarybrowser__details') === null, scroller().scrollTop, stop()], [true, 2000, 'boxes-37']);
});

test('a group and a search inside the kind are places too; a search typed starts at the top, and cleared the grid is where it was', () => {
  const g = got();
  mount(h(Page, { got: g, more: { searchIn: 'kind' } }));
  const chip = (i: number) => press(all('.pu-librarybrowser__bar .pu-chips__chip')[i]!);
  scrollTo(3000);
  chip(1);
  assert.equal(scroller().scrollTop, 0);
  scrollTo(1500);
  chip(0);
  assert.equal(scroller().scrollTop, 3000);
  chip(1);
  assert.equal(scroller().scrollTop, 1500);
  type(field(), 'item');
  assert.equal(scroller().scrollTop, 0);
  scrollTo(900);
  chip(0);
  assert.equal(scroller().scrollTop, 0, 'not seen with that word');
  chip(1);
  assert.equal(scroller().scrollTop, 900, 'the same words, come back to');
  type(field(), 'item 1');
  type(field(), 'item');
  assert.equal(scroller().scrollTop, 0, 'typed again');
  scrollTo(700);
  type(field(), '');
  assert.equal(scroller().scrollTop, 1500);
});

test('two sets of things under one kind that has no groups are two places by the group each is given', () => {
  const m = mount(h(Page, { got: got(), more: { kind: 'rings', group: 'gold', items: RINGS } }));
  const show = (group: string) => m.render(h(Page, { got: got(), more: { kind: 'rings', group, items: RINGS } }));
  scrollTo(700);
  show('silver');
  assert.equal(scroller().scrollTop, 0);
  scrollTo(400);
  show('gold');
  assert.equal(scroller().scrollTop, 700);
  show('silver');
  assert.equal(scroller().scrollTop, 400);
});

test('the tile in hand is each place’s own: a group left with none in hand has its first, whatever was in hand in another', () => {
  const g = got();
  mount(h(Page, { got: g }));
  // The keyboard is in the search: it takes no tile in hand anywhere.
  const chip = (i: number) => {
    act(() => field().focus());
    press(all('.pu-librarybrowser__bar .pu-chips__chip')[i]!);
  };
  act(() => tile('boxes-6').focus());
  chip(1);
  assert.equal(stop(), 'boxes-1');
  chip(2);
  assert.equal(stop(), 'boxes-101');
  chip(1);
  assert.equal(stop(), 'boxes-1', 'the sixth was in hand among all of them, not here');
  scrollTo(1500);
  chip(0);
  assert.equal(stop(), 'boxes-6');
  chip(1);
  assert.deepEqual([scroller().scrollTop, stop()], [1500, 'boxes-1'], 'what is seen first is not taken in hand by coming back');
});

test('come back to by the keys with no tile in hand there, or with that one gone, the keyboard is on the one seen first', () => {
  for (const late of [false, true]) {
    const g = hand();
    mount(h(Two, { g, late }));
    const back = (items: readonly LibraryItem[]) => {
      if (!late) g.come(items);
      g.kind('boxes');
      if (late) g.come(items);
    };
    scrollTo(2600);
    const [was] = seenFirst();
    g.kind('rings');
    act(() => tile('rings-1').focus());
    back(BOXES);
    assert.deepEqual([scroller().scrollTop, stop()], [2600, was], `late: ${late}`);
    same(active(), tile(was!), `late: ${late}`);
    scrollTo(4000);
    const [then] = seenFirst();
    g.kind('rings');
    back(BOXES.filter((x) => x.id !== was));
    same(active(), tile(then!), `late: ${late}, that one gone`);
    cleanup();
  }
});

test('what comes late is waited for: it stands there as it comes, unless a person has scrolled or taken a tile in hand meanwhile', () => {
  for (const meanwhile of ['nothing', 'a scroll', 'a tile'] as const) {
    const g = hand();
    mount(h(Two, { g, late: true }));
    g.come();
    typeKey(field(), 'ArrowDown');
    scrollTo(2600);
    act(() => tile('boxes-43').focus());
    g.kind('rings');
    g.kind('boxes');
    assert.equal(all('[data-item]').length, 0);
    // A first page of them, without the one it was left at.
    g.come(BOXES.slice(0, 24));
    assert.equal(scroller().scrollTop, 0, meanwhile);
    if (meanwhile === 'a scroll') scrollTo(120);
    if (meanwhile === 'a tile') act(() => tile('boxes-3').focus());
    g.come();
    assert.deepEqual([scroller().scrollTop, stop()], meanwhile === 'nothing' ? [2600, 'boxes-43'] : meanwhile === 'a scroll' ? [120, 'boxes-43'] : [0, 'boxes-3'], meanwhile);
    // The keyboard was on that tile, and waited for it on the grid.
    same(active(), tile(meanwhile === 'a tile' ? 'boxes-3' : 'boxes-43'), meanwhile);
    cleanup();
  }
});

test('come back to and passed by before its things have come, it is left as it was the last time, whoever goes on', () => {
  for (const who of ['the application', 'a person']) {
    const g = hand();
    mount(h(Two, { g, late: true }));
    const go = (k: number): void => (who === 'a person' ? press(all('.pu-librarybrowser__kind')[k]!) : g.kind(['boxes', 'rings'][k]!));
    g.come();
    act(() => tile('boxes-1').focus());
    scrollTo(2600);
    act(() => tile('boxes-43').focus());
    go(1);
    for (let i = 0; i < 2; i += 1) {
      go(0);
      assert.equal(all('[data-item]').length, 0);
      go(1);
    }
    go(0);
    g.come();
    assert.deepEqual([scroller().scrollTop, stop()], [2600, 'boxes-43'], who);
    cleanup();
  }
});

test('the grid that is scrolled by the browser itself, as less is there, lets go of no place; one left at its top shows what is new there', () => {
  const g = hand();
  mount(h(Two, { g, late: true }));
  g.come();
  scrollTo(2600);
  g.kind('rings');
  scrollTo(900);
  g.kind('boxes');
  // Nothing to scroll while they are on their way: the browser says that it has scrolled.
  act(() => void scroller().dispatchEvent(new dom.Event('scroll')));
  g.come();
  assert.equal(scroller().scrollTop, 2600);
  scrollTo(0);
  g.kind('rings');
  g.kind('boxes');
  g.come([...RINGS.slice(0, 5).map((x) => ({ ...x, kind: 'boxes' })), ...BOXES]);
  assert.equal(scroller().scrollTop, 0);
});

test('come back to in a narrower window, the row that was seen first is the one that holds its first thing', () => {
  const sizes = watchedSizes();
  const g = hand();
  mount(h(Two, { g }));
  scrollTo(3010);
  const [was] = seenFirst();
  const width = room.width;
  try {
    g.kind('rings');
    room.width = 700;
    sizes.changed();
    g.kind('boxes');
    const row = all('.pu-librarybrowser__row[data-row="items"]').find((x) => parseFloat(x.style.top) + x.offsetHeight > scroller().scrollTop)!;
    assert.ok(row.querySelector(`[data-item="${was}"]`) !== null, `${was} is in the first row`);
    assert.equal(scroller().scrollTop - parseFloat(row.style.top), 10, 'as far into it');
  } finally {
    room.width = width;
    sizes.stop();
  }
});

test('come back to in a view of lower rows, the grid stands no further than past the row that was seen first', () => {
  const g = hand();
  mount(h(Two, { g }));
  scrollTo(3200);
  const [was, into] = seenFirst();
  assert.ok(into > heights.list, `${into} px into a row`);
  g.kind('rings');
  fire(field(), new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '3', metaKey: true }));
  assert.equal(q('.pu-librarybrowser__grid')!.getAttribute('data-view'), 'list');
  g.kind('boxes');
  const row = tile(was!).closest<HTMLElement>('.pu-librarybrowser__row')!;
  assert.equal(scroller().scrollTop - parseFloat(row.style.top), heights.list);
});

test('left with the head of a group seen first, that head is seen first again, as far over the grid', () => {
  const g = hand();
  const groups = [{ id: 'soft', label: 'Soft' }, { id: 'hard', label: 'Hard' }];
  mount(h(Two, { g, more: { groups } }));
  const hard = () => parseFloat(all('.pu-librarybrowser__row[data-row="head"]').find((x) => x.textContent!.startsWith('Hard'))!.style.top);
  scrollTo(6000);
  scrollTo(hard() + 12);
  g.kind('rings');
  assert.equal(scroller().scrollTop, 0);
  g.kind('boxes');
  assert.equal(scroller().scrollTop, hard() + 12);
});

test('one whose first thing is gone starts at the top, and so do all of them in a browser opened anew', () => {
  const g = hand();
  mount(h(Two, { g, late: true }));
  g.come();
  scrollTo(3010);
  const [was] = seenFirst();
  g.kind('rings');
  g.kind('boxes');
  g.come(BOXES.filter((x) => x.id !== was));
  assert.equal(scroller().scrollTop, 0);
  scrollTo(3010);
  typeKey(field(), 'Escape');
  assert.ok(q('.pu-librarybrowser') === null);
  press(q('#opener')!);
  assert.equal(scroller().scrollTop, 0);
  g.kind('rings');
  g.kind('boxes');
  g.come();
  assert.equal(scroller().scrollTop, 0);
});

test('how it is closed: Esc, its button and a press outside over the window; in a popover the first two', () => {
  const told: unknown[][] = [];
  const onOpenChange = (...said: unknown[]) => void told.push(said);
  const show = (more: Props = {}, touch = false) => {
    cleanup();
    told.length = 0;
    mount(h(Page, { got: got(), touch, more: { onOpenChange, ...more } }));
  };
  const close = () => q('.pu-librarybrowser__head [aria-label="Close"], .pu-popover__head [aria-label="Close"]')!;
  show();
  typeKey(field(), 'Escape');
  assert.deepEqual(told, [[false, 'escape']]);
  show({ query: 'item' });
  typeKey(field(), 'Escape');
  assert.deepEqual(told, [], 'Esc cleared the search');
  show();
  press(close());
  assert.deepEqual(told, [[false, 'button']]);
  show();
  press(q('.pu-librarybrowser')!);
  assert.deepEqual(told, [[false, 'outside']]);
  for (const title of [undefined, 'Pick a box']) {
    const more: Props = { form: 'popover', ...(title ? { title } : {}) };
    show(more);
    typeKey(field(), 'Escape');
    assert.deepEqual(told, [[false, 'escape']]);
    show(more);
    press(close());
    assert.deepEqual(told, [[false, 'button']]);
  }
});

test('under a finger, in both forms: Back is Esc’s, and closes the details first; its other ways are its button’s', () => {
  const view = dom as unknown as { CloseWatcher?: unknown };
  const watchers: { onclose: (() => void) | null; gone: boolean }[] = [];
  view.CloseWatcher = class {
    onclose: (() => void) | null = null;
    gone = false;
    constructor() {
      watchers.push(this);
    }
    destroy() {
      this.gone = true;
    }
  };
  const goBack = () => act(() => {
    const top = watchers.findLast((w) => !w.gone)!;
    top.gone = true;
    top.onclose!();
  });
  try {
    for (const form of ['window', 'popover'] as const) {
      const told: unknown[][] = [];
      const show = () => {
        cleanup();
        told.length = 0;
        mount(h(Page, { got: got(), touch: true, more: { form, onOpenChange: (...said: unknown[]) => void told.push(said) } }));
      };
      show();
      press(tile('boxes-2').querySelector('.pu-librarybrowser__well')!);
      assert.ok(q('.pu-librarybrowser__details'), form);
      goBack();
      assert.deepEqual([q('.pu-librarybrowser__details') === null, told], [true, []], form);
      goBack();
      assert.deepEqual(told, [[false, 'escape']], form);
      // The application kept it open: the next way is told for what it is.
      press(q('.pu-sheet__scrim')!);
      assert.deepEqual(told.at(-1), [false, 'button'], form);
      show();
      typeKey(q('.pu-sheet__title')!, 'Escape');
      assert.deepEqual(told, [[false, 'escape']], form);
    }
  } finally {
    delete view.CloseWatcher;
  }
});
