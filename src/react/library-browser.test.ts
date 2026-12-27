// LibraryBrowser: a modal layer over the window (focus in the search, the page inert, Esc one thing at a time, focus
// back to the opener); a press adds, ⇧ ↵ adds and stays, Space shows the details and Esc comes back to the same tile;
// columns from the grid's own room; the arrows by rows as laid out, groups of unequal length too; search in memory;
// a long list draws only the rows near the view; at most three live pictures; the popover form; a finger's sheet.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState } from 'react';
import { readFileSync } from 'node:fs';
import { focusables } from './focus.ts';
import { LibraryBrowser, byWords, columnsFor, rowsOf, sectionsOf, walk, type LibraryItem, type LibraryKind } from './library-browser.ts';
import type { PictureState } from './live-limit.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

// ⌘ is pressed here: the page is a Mac's.
beforeEach(() => dom.document.documentElement.setAttribute('data-os', 'mac'));
afterEach(() => cleanup());

// The grid's scroller has a size here (this DOM lays nothing out): its width decides the columns, its height the window.
const room = { width: 1100, height: 600 };
for (const [name, read] of [['clientWidth', () => room.width], ['clientHeight', () => room.height]] as const) {
  const proto = dom.HTMLElement.prototype as unknown as Record<string, unknown>;
  let owner: object | null = dom.HTMLElement.prototype;
  while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
  const had = owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
  Object.defineProperty(proto, name, {
    configurable: true,
    get(this: HTMLElement) {
      if (this.classList?.contains('pu-librarybrowser__scroll')) return read();
      return had?.get ? had.get.call(this) : 0;
    },
  });
}

const KINDS: LibraryKind[] = [
  { id: 'boxes', label: 'Boxes', count: 9, hue: 1 },
  { id: 'rings', label: 'Rings', count: 3, hue: 4 },
];
const item = (i: number, kind = 'boxes', group?: string): LibraryItem => ({ id: `${kind}-${i}`, kind, name: `Item ${i}`, about: `A plain box number ${i}`, ...(group ? { group } : {}) });
const BOXES = Array.from({ length: 9 }, (_, i) => item(i + 1));

type Heard = { added: [string, boolean][]; liked: string[]; marks: [string, boolean][]; opens: boolean[]; kinds: string[]; views: string[] };
const heard = (): Heard => ({ added: [], liked: [], marks: [], opens: [], kinds: [], views: [] });
const pictures = new Map<string, PictureState & { large: boolean }>();

function Page(props: { heard: Heard; items?: LibraryItem[]; groups?: { id: string; label: string }[]; startOpen?: boolean; form?: 'window' | 'popover'; touch?: boolean }) {
  const [open, setOpen] = useState(props.startOpen ?? false);
  const [kind, setKind] = useState('boxes');
  const opener = useRef<HTMLButtonElement | null>(null);
  return h(
    'div',
    props.touch ? { 'data-density': 'touch' } : null,
    h('button', { id: 'opener', ref: opener, type: 'button', onClick: () => setOpen(true) }, 'Add'),
    h('p', { id: 'page' }, 'The page'),
    h(LibraryBrowser<LibraryItem>, {
      open,
      onOpenChange: (next: boolean) => {
        props.heard.opens.push(next);
        setOpen(next);
      },
      kinds: KINDS,
      kind,
      onKind: (k: string) => {
        props.heard.kinds.push(k);
        setKind(k);
      },
      items: props.items ?? BOXES,
      ...(props.groups ? { groups: props.groups } : {}),
      renderPicture: (it: LibraryItem, state: PictureState & { large: boolean }) => {
        pictures.set(it.id + (state.large ? ':large' : ''), state);
        return h('i', { className: 'box' });
      },
      onAdd: (it: LibraryItem, keepOpen: boolean) => {
        props.heard.added.push([it.id, keepOpen]);
        if (!keepOpen) setOpen(false);
      },
      onLike: (it: LibraryItem) => props.heard.liked.push(it.id),
      bookmarks: new Set(['boxes-2']),
      onBookmark: (id: string, on: boolean) => props.heard.marks.push([id, on]),
      onView: (v: string) => props.heard.views.push(v),
      menu: () => [{ id: 'own', label: 'Copy its name', onSelect() {} }],
      ...(props.form ? { form: props.form, anchor: opener } : {}),
    }),
  );
}

const q = <E extends Element = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector);
const tile = (id: string) => q(`[data-item="${id}"]`)!;
const field = () => q<HTMLInputElement>('.pu-librarybrowser__field')!;
const active = () => dom.document.activeElement;
function openFromOpener(): void {
  const opener = q<HTMLButtonElement>('#opener')!;
  act(() => opener.focus());
  press(opener);
}
function type(text: string): void {
  const input = field();
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, text);
    input.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
}

test('the grid’s rule: columns from the room, at least 248 px (184 dense), never more than six (eight dense)', () => {
  assert.equal(columnsFor(1368, 248, 12, 6), 5);
  assert.equal(columnsFor(2400, 248, 12, 6), 6);
  assert.equal(columnsFor(1368, 184, 8, 8), 7);
  assert.equal(columnsFor(247, 248, 12, 6), 1);
  assert.equal(columnsFor(0, 248, 12, 6), 1);
  assert.equal(columnsFor(508, 248, 12, 6), 2, 'two cards of 248 and their gap are 508');
  assert.equal(columnsFor(507, 248, 12, 6), 1);
});

test('search in memory: every word typed, in the name or the about, case and accents aside; by kind, the best match first', () => {
  assert.ok(byWords({ id: 'x', kind: 'k', name: 'Écru paper', about: 'Warm and plain' }, 'ecru WARM'));
  assert.ok(!byWords({ id: 'x', kind: 'k', name: 'Écru paper' }, 'ecru blue'));
  const items = [item(1, 'rings'), { ...item(2), name: 'Big Item 2' }, item(3)];
  const sections = sectionsOf(items, 'item', KINDS, undefined, byWords);
  assert.deepEqual(sections.map((s) => [s.label, s.items.map((i) => i.id)]), [['Boxes', ['boxes-3', 'boxes-2']], ['Rings', ['rings-1']]]);
});

test('arrows walk rows as laid out: across groups of unequal length, ↓ to the same column or the shorter row’s last', () => {
  const sections = sectionsOf([item(1, 'boxes', 'a'), item(2, 'boxes', 'a'), item(3, 'boxes', 'a'), item(4, 'boxes', 'a'), item(5, 'boxes', 'b'), item(6, 'boxes', 'b')], '', KINDS, [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], byWords);
  const rows = rowsOf(sections, 3);
  assert.deepEqual(rows.map((r) => (r.kind === 'head' ? `#${r.section.label}` : r.items.map((i) => i.id.slice(6)).join(','))), ['#A', '1,2,3', '4', '#B', '5,6']);
  assert.equal(walk(rows, 'boxes-3', 'ArrowDown', false), 'boxes-4', 'the row below is shorter: its last');
  assert.equal(walk(rows, 'boxes-4', 'ArrowDown', false), 'boxes-5', 'over the group’s head');
  assert.equal(walk(rows, 'boxes-6', 'ArrowUp', false), 'boxes-4');
  assert.equal(walk(rows, 'boxes-2', 'ArrowUp', false), 'boxes-2', 'nothing above the first row');
  assert.equal(walk(rows, 'boxes-3', 'ArrowRight', false), 'boxes-4', '→ goes on into the next row');
  assert.equal(walk(rows, 'boxes-3', 'ArrowLeft', true), 'boxes-4', 'right to left: ← is forward');
  const two = rowsOf(sectionsOf([item(1), item(2), item(3), item(4), item(5)], '', KINDS, undefined, byWords), 3);
  assert.equal(walk(two, 'boxes-3', 'ArrowDown', false), 'boxes-5', 'a row of two under the third column: its last, not its first');
  assert.equal(walk(rows, 'boxes-5', 'Home', false), 'boxes-1');
  assert.equal(walk(rows, 'boxes-1', 'End', false), 'boxes-6');
});

test('opens as a modal dialog over the page: focus in the search, the page inert, the tiles a grid of gridcells', () => {
  mount(h(Page, { heard: heard() }));
  openFromOpener();
  const dialog = q('.pu-librarybrowser__sheet')!;
  assert.equal(dialog.getAttribute('role'), 'dialog');
  assert.equal(dialog.getAttribute('aria-modal'), 'true');
  assert.equal(dialog.getAttribute('aria-label'), 'Library');
  assert.ok(active() === field(), 'the search has the keyboard');
  assert.equal(field().getAttribute('aria-label'), 'Search boxes');
  assert.ok(q('#page')!.closest('[inert]'), 'the page under it is inert');
  const grid = q('[role="grid"]')!;
  assert.equal(grid.getAttribute('aria-label'), 'Boxes');
  assert.equal(grid.getAttribute('aria-colcount'), '4', '1100 px less the padding holds four of 248');
  assert.equal(grid.querySelectorAll('[role="gridcell"]').length, 9);
  assert.equal(tile('boxes-1').getAttribute('tabindex'), '0');
  assert.equal(q('.pu-librarybrowser__kind[aria-current="true"]')?.textContent?.startsWith('Boxes'), true);
});

test('Esc: the details, then the search, then the browser, one at a time; focus back to what opened it', () => {
  const h1 = heard();
  mount(h(Page, { heard: h1 }));
  openFromOpener();
  type('item');
  typeKey(field(), 'ArrowDown');
  assert.ok(active() === tile('boxes-1'), '↓ from the search into the grid');
  typeKey(tile('boxes-1'), ' ');
  assert.ok(q('[role="region"][aria-label="Item 1"]'), 'the details, a region named by the thing');
  typeKey(active()!, 'Escape');
  assert.ok(q('[role="region"]') === null);
  assert.ok(active() === tile('boxes-1'), 'back to its tile');
  typeKey(active()!, 'Escape');
  assert.equal(field().value, '', 'then the search is cleared');
  assert.deepEqual(h1.opens, []);
  typeKey(active()!, 'Escape');
  assert.deepEqual(h1.opens, [false]);
  assert.ok(q('.pu-librarybrowser__sheet') === null);
  assert.equal(active()?.id, 'opener', 'focus goes back to the opener');
  assert.ok(q('#page')!.closest('[inert]') === null);
});

test('a press adds and closes; ↵ adds, ⇧ ↵ adds and stays open, ⌘ ↵ asks for more like it, B bookmarks', () => {
  const h1 = heard();
  mount(h(Page, { heard: h1 }));
  openFromOpener();
  typeKey(field(), 'ArrowDown');
  typeKey(tile('boxes-1'), 'Enter', { shiftKey: true });
  assert.deepEqual(h1.added, [['boxes-1', true]]);
  assert.ok(tile('boxes-1').hasAttribute('data-added'), 'the tick shows on the added tile');
  typeKey(tile('boxes-1'), 'b');
  typeKey(tile('boxes-1'), 'ArrowRight');
  assert.ok(active() === tile('boxes-2'));
  typeKey(tile('boxes-2'), 'B');
  assert.deepEqual(h1.marks, [['boxes-1', true], ['boxes-2', false]]);
  fire(tile('boxes-2'), new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', metaKey: true }));
  assert.deepEqual(h1.liked, ['boxes-2']);
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, 'Item 1 added');
  press(tile('boxes-3'));
  assert.deepEqual(h1.added.at(-1), ['boxes-3', false]);
  assert.deepEqual(h1.opens, [], 'a press adds; the consumer closes it (its onAdd)');
  assert.ok(q('.pu-librarybrowser__sheet') === null);
});

test('the arrows walk the laid-out columns: ↓ is four on at four across', () => {
  mount(h(Page, { heard: heard() }));
  openFromOpener();
  typeKey(field(), 'ArrowDown');
  typeKey(tile('boxes-1'), 'ArrowDown');
  assert.ok(active() === tile('boxes-5'));
  typeKey(tile('boxes-5'), 'ArrowDown');
  assert.ok(active() === tile('boxes-9'), 'the last row holds one: ↓ lands on it');
  typeKey(tile('boxes-9'), 'Home');
  assert.ok(active() === tile('boxes-1'));
  typeKey(tile('boxes-1'), 'End');
  assert.ok(active() === tile('boxes-9'));
  assert.equal(tile('boxes-9').getAttribute('aria-selected'), 'true');
  assert.equal(tile('boxes-9').getAttribute('tabindex'), '0');
});

test('search: typing filters on each key; nothing found says so with the query and the consumer’s way to make it', async () => {
  // The 500 ms the count waits for typing to rest run on the test's own timers.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    mount(h(Page, { heard: heard() }));
    openFromOpener();
    type('item 1');
    assert.equal(q('[role="grid"]')!.querySelectorAll('[role="gridcell"]').length, 1);
    type('zzz');
    assert.equal(q('.pu-librarybrowser__nothing')?.textContent, 'Nothing is called “zzz”.');
    type('item');
    act(() => mock.timers.tick(499));
    assert.notEqual(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, '9 found', 'not while typing may go on');
    act(() => mock.timers.tick(1));
    assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, '9 found', 'the count is said once typing rests');
  } finally {
    mock.timers.reset();
  }
});

test('keys 1 to 9 change the kind, ⌘ 1 to ⌘ 3 the view; the view switch is three radios', () => {
  const h1 = heard();
  mount(h(Page, { heard: h1 }));
  openFromOpener();
  typeKey(field(), 'ArrowDown');
  typeKey(tile('boxes-1'), '2');
  assert.deepEqual(h1.kinds, ['rings']);
  fire(active()!, new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '2', metaKey: true }));
  assert.deepEqual(h1.views, ['dense']);
  const radios = Array.from(dom.document.querySelectorAll('.pu-librarybrowser__views [role="radio"]'));
  assert.deepEqual(radios.map((r) => [r.getAttribute('aria-label'), r.getAttribute('aria-checked')]), [['Large', 'false'], ['Dense', 'true'], ['A list', 'false']]);
  assert.equal(q('[role="grid"]')?.getAttribute('data-view'), 'dense');
});

test('a right click on a tile: its menu (Add, Add and keep open, Details, Bookmark, then the consumer’s), never the browser’s', () => {
  mount(h(Page, { heard: heard() }));
  openFromOpener();
  const event = rightClick(tile('boxes-2'));
  assert.ok(event.defaultPrevented);
  const words = Array.from(dom.document.querySelectorAll('[role="menu"] [role^="menuitem"] .pu-menu__word')).map((w) => w.textContent);
  assert.deepEqual(words, ['Add', 'Add and keep open', 'Details', 'Bookmarked', 'Copy its name']);
});

test('a long list draws only the rows near the view, over a box as tall as all of them; the rows follow the scroll', () => {
  const many = Array.from({ length: 2000 }, (_, i) => item(i + 1));
  mount(h(Page, { heard: heard(), items: many }));
  openFromOpener();
  const grid = q('[role="grid"]')!;
  assert.equal(grid.getAttribute('aria-rowcount'), '500', '2000 at four a row');
  const drawn = () => grid.querySelectorAll('[role="row"]').length;
  assert.ok(drawn() < 30, `${drawn()} rows drawn`);
  const scroller = q('.pu-librarybrowser__scroll')!;
  const height = parseFloat(grid.style.height);
  assert.ok(height > 500 * 150, `the box is as tall as all the rows: ${height}`);
  act(() => {
    scroller.scrollTop = height / 2;
    scroller.dispatchEvent(new dom.Event('scroll'));
  });
  const rows = Array.from(grid.querySelectorAll('[role="row"]')).map((r) => Number(r.getAttribute('aria-rowindex')));
  const seen = rows.filter((r) => r !== 1);
  assert.ok(rows.length < 30 && Math.min(...seen) > 200, `rows ${rows.join(' ')}`);
  // What is seen (600 px) and 240 px either side, in rows of the measured height, and the row of the tab stop.
  const most = Math.ceil((room.height + 2 * 240) / (height / 500)) + 1;
  assert.ok(seen.length <= most, `${seen.length} rows near the view, at most ${most}`);
  assert.ok(grid.querySelector('[data-item="boxes-1"]'), 'the grid’s tab stop (the tile in hand) stays drawn far from the view');
});

test('live: hovering tiles in turn leaves at most three live; a tile far from the view is never asked to draw', () => {
  const many = Array.from({ length: 400 }, (_, i) => item(i + 1));
  pictures.clear();
  mount(h(Page, { heard: heard(), items: many }));
  openFromOpener();
  for (let i = 1; i <= 6; i += 1) {
    fire(tile(`boxes-${i}`), new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: null }));
    fire(tile(`boxes-${i}`), new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body }));
  }
  const live = [...dom.document.querySelectorAll('[data-item][data-live]')].map((t) => t.getAttribute('data-item'));
  assert.deepEqual(live, ['boxes-4', 'boxes-5', 'boxes-6']);
  assert.ok(!pictures.has('boxes-400'), 'the last tile, far below, was never asked for a picture');
});

test('the details: the thing large and live, Add there; Space again goes back to the grid', () => {
  const h1 = heard();
  mount(h(Page, { heard: h1 }));
  openFromOpener();
  typeKey(field(), 'ArrowDown');
  typeKey(tile('boxes-1'), ' ');
  assert.deepEqual(pictures.get('boxes-1:large'), { live: true, near: true, large: true, playing: false });
  const region = q('[role="region"]')!;
  assert.ok(active() === region);
  typeKey(region, ' ');
  assert.ok(q('[role="region"]') === null);
  assert.ok(active() === tile('boxes-1'));
  typeKey(tile('boxes-1'), ' ');
  const add = Array.from(dom.document.querySelectorAll<HTMLButtonElement>('.pu-librarybrowser__detailsfoot button')).find((b) => b.textContent?.startsWith('Add'))!;
  press(add);
  assert.deepEqual(h1.added, [['boxes-1', false]]);
});

test('as a popover: picks one thing and closes, focus back to what opened it', async () => {
  const h1 = heard();
  mount(h(Page, { heard: h1, form: 'popover' }));
  openFromOpener();
  const surface = q('.pu-popover')!;
  assert.equal(surface.getAttribute('aria-label'), 'Library');
  assert.ok(active() === field(), 'the search has the keyboard');
  typeKey(field(), 'ArrowDown');
  typeKey(active()!, 'Enter');
  assert.deepEqual(h1.added, [['boxes-1', false]]);
  assert.ok(q('.pu-popover') === null);
  assert.equal(active()?.id, 'opener');
});

test('under a finger: a full sheet, the kinds a row of chips, two a row; a tap shows the details and Add is there', () => {
  const h1 = heard();
  mount(h(Page, { heard: h1, touch: true }));
  openFromOpener();
  assert.ok(q('.pu-sheet.pu-librarybrowser-sheet'));
  assert.equal(q('[role="grid"]')?.getAttribute('aria-colcount'), '2');
  assert.equal(dom.document.querySelectorAll('.pu-chips__chip').length, 2);
  press(tile('boxes-3'), { pointerType: 'touch' });
  assert.deepEqual(h1.added, [], 'a tap does not add');
  assert.ok(q('[role="region"][aria-label="Item 3"]'));
  const add = Array.from(dom.document.querySelectorAll<HTMLButtonElement>('.pu-librarybrowser__detailsfoot button')).find((b) => b.textContent?.startsWith('Add'))!;
  press(add, { pointerType: 'touch' });
  assert.deepEqual(h1.added, [['boxes-3', false]]);
});

test('while the grid scrolls at a desk, and 120 ms after, it is marked: a tile under the pointer is not hovered, but a press still adds', async () => {
  // The part's 120 ms run on the test's own timers, never on the machine's speed.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const h1 = heard();
    mount(h(Page, { heard: h1, items: Array.from({ length: 200 }, (_, i) => item(i + 1)) }));
    openFromOpener();
    const scroller = q('.pu-librarybrowser__scroll')!;
    assert.equal(scroller.hasAttribute('data-scrolling'), false);
    act(() => {
      scroller.scrollTop = 400;
      scroller.dispatchEvent(new dom.Event('scroll'));
    });
    assert.equal(scroller.hasAttribute('data-scrolling'), true);
    act(() => mock.timers.tick(119));
    assert.equal(scroller.hasAttribute('data-scrolling'), true, 'still within 120 ms of the scroll');
    act(() => mock.timers.tick(1));
    assert.equal(scroller.hasAttribute('data-scrolling'), false, 'gone at 120 ms');
    act(() => {
      scroller.scrollTop = 500;
      scroller.dispatchEvent(new dom.Event('scroll'));
    });
    const under = tile('boxes-3');
    fire(under, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: null }));
    assert.ok(!under.hasAttribute('data-hot'), 'what passes under a resting pointer while it scrolls is not hovered');
    press(under);
    assert.deepEqual(h1.added, [['boxes-3', false]], 'a press during the scroll still lands');
    const css = (await import('node:fs')).readFileSync(new URL('../styles/components/library-browser.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/data-scrolling\][^{]*\{[^}]*pointer-events:\s*none/.test(css), 'nothing takes the pointer away');
    assert.ok(css.includes('.pu-librarybrowser__scroll:not([data-scrolling]) .pu-librarybrowser__tile:hover'), 'the hover look waits for the scroll to end');
  } finally {
    mock.timers.reset();
  }
});

test('a press outside the sheet, on the dimmed page, closes the browser', () => {
  const h1 = heard();
  mount(h(Page, { heard: h1 }));
  openFromOpener();
  const dim = q('.pu-librarybrowser__dim')!;
  fire(dim, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, button: 0 }));
  assert.deepEqual(h1.opens, [false]);
  assert.ok(q('.pu-librarybrowser__sheet') === null);
});

// --------------------------------------------------------------------------------- the review's faults, each pinned

const line = (word: string) => Array.from(dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')).find((l) => l.querySelector('.pu-menu__word')?.textContent === word)!;

for (const how of ['mouse', 'keys'] as const)
  test(`each line of a tile's menu does its one thing by ${how}: nothing else is added, nothing else closes`, () => {
    const cases: [string, (h1: Heard) => void][] = [
      ['Add', (h1) => assert.deepEqual([h1.added, h1.marks], [[['boxes-2', false]], []])],
      ['Add and keep open', (h1) => assert.deepEqual([h1.added, h1.marks], [[['boxes-2', true]], []])],
      ['Details', (h1) => {
        assert.deepEqual([h1.added, h1.opens], [[], []]);
        assert.ok(q('[role="region"][aria-label="Item 2"]'), 'the details are open');
      }],
      ['Bookmarked', (h1) => assert.deepEqual([h1.added, h1.marks], [[], [['boxes-2', false]]])],
      ['Copy its name', (h1) => assert.deepEqual([h1.added, h1.marks, h1.opens], [[], [], []])],
    ];
    for (const [word, check] of cases) {
      const h1 = heard();
      mount(h(Page, { heard: h1 }));
      openFromOpener();
      rightClick(tile('boxes-2'));
      const it = line(word);
      if (how === 'mouse') press(it);
      else {
        // From the menu itself (a right click lands there), ↓ to the line, then ↵.
        const lines = Array.from(dom.document.querySelectorAll('[role="menu"] [role^="menuitem"]'));
        for (let i = 0; i <= lines.indexOf(it); i += 1) typeKey(dom.document.activeElement!, 'ArrowDown');
        assert.ok(dom.document.activeElement === it, `↓ reaches ${word}`);
        typeKey(it, 'Enter');
      }
      check(h1);
      cleanup();
    }
  });

test('↓ from the search moves focus to the tile at once, even when it was already the one in hand; typing stays in the search', () => {
  mount(h(Page, { heard: heard() }));
  openFromOpener();
  typeKey(field(), 'ArrowDown');
  assert.ok(active() === tile('boxes-1'));
  act(() => field().focus());
  typeKey(field(), 'ArrowDown');
  assert.ok(active() === tile('boxes-1'), 'the tile in hand already: focus moves now, not at some later render');
  act(() => field().focus());
  type('i');
  type('it');
  assert.ok(active() === field(), 'nothing pending pulls focus out of the search as the person types');
  assert.equal(field().value, 'it');
});

test('a changed search starts at the top; coming back from the details keeps the place', () => {
  mount(h(Page, { heard: heard(), items: Array.from({ length: 400 }, (_, i) => item(i + 1)) }));
  openFromOpener();
  const scroller = q('.pu-librarybrowser__scroll')!;
  act(() => {
    scroller.scrollTop = 8000;
    scroller.dispatchEvent(new dom.Event('scroll'));
  });
  typeKey(field(), 'ArrowDown');
  act(() => {
    scroller.scrollTop = 8000;
    scroller.dispatchEvent(new dom.Event('scroll'));
  });
  typeKey(active()!, ' ');
  typeKey(active()!, 'Escape');
  assert.equal(scroller.scrollTop, 8000, 'back from the details: the same place');
  act(() => field().focus());
  type('item 3');
  assert.equal(scroller.scrollTop, 0);
});

test('the view and the details are written on the dialog', () => {
  mount(h(Page, { heard: heard() }));
  openFromOpener();
  const dialog = q('.pu-librarybrowser__sheet')!;
  assert.equal(dialog.getAttribute('data-view'), 'large');
  assert.ok(!dialog.hasAttribute('data-details'));
  typeKey(field(), 'ArrowDown');
  typeKey(tile('boxes-1'), ' ');
  assert.ok(dialog.hasAttribute('data-details'));
  assert.ok(!q('.pu-librarybrowser__body')!.hasAttribute('data-view'));
});

test('⇥ is held inside: past the last stop to the first, before the first to the last', () => {
  mount(h(Page, { heard: heard() }));
  openFromOpener();
  const dialog = q('.pu-librarybrowser__sheet')!;
  const stops = focusables(dialog);
  assert.ok(stops.length > 2);
  act(() => stops.at(-1)!.focus());
  typeKey(stops.at(-1)!, 'Tab');
  assert.ok(active() === stops[0], 'the last to the first');
  fire(stops[0]!, new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Tab', shiftKey: true }));
  assert.ok(active() === stops.at(-1), 'the first to the last');
});

test('the page under the browser does not scroll with it (its layer contains its overscroll)', () => {
  const css = readFileSync(new URL('../styles/components/library-browser.css', import.meta.url), 'utf8');
  const rule = /\n  \.pu-librarybrowser \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(rule, /overscroll-behavior: contain/);
  assert.match(rule, /overflow: hidden/);
});

class FakeWatcher {
  static made: FakeWatcher[] = [];
  onclose: (() => void) | null = null;
  destroyed = false;
  constructor() {
    FakeWatcher.made.push(this);
  }
  destroy() {
    this.destroyed = true;
  }
}

test('under a finger the system’s Back closes the details only; the next Back closes the browser', () => {
  FakeWatcher.made = [];
  (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher = FakeWatcher;
  try {
    const h1 = heard();
    mount(h(Page, { heard: h1, touch: true }));
    openFromOpener();
    press(tile('boxes-3'), { pointerType: 'touch' });
    assert.ok(q('[role="region"][aria-label="Item 3"]'));
    const back = () => act(() => FakeWatcher.made.filter((w) => !w.destroyed).at(-1)?.onclose?.());
    back();
    assert.ok(q('[role="region"]') === null, 'the details closed');
    assert.deepEqual(h1.opens, [], 'the browser stays');
    back();
    assert.deepEqual(h1.opens, [false], 'the second Back closes it');
  } finally {
    delete (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher;
  }
});

test('End to a tile far below, not yet drawn: it is drawn and takes focus before the key’s handler returns', () => {
  mount(h(Page, { heard: heard(), items: Array.from({ length: 400 }, (_, i) => item(i + 1)) }));
  openFromOpener();
  typeKey(field(), 'ArrowDown');
  assert.ok(!q('[data-item="boxes-400"]'), 'not drawn yet');
  typeKey(tile('boxes-1'), 'End');
  assert.ok(active() === tile('boxes-400'));
});

test('under a finger the sheet keeps the height it is dragged to, and opens full again', () => {
  const h1 = heard();
  mount(h(Page, { heard: h1, touch: true }));
  openFromOpener();
  const sheet = () => q('.pu-librarybrowser-sheet')!;
  assert.equal(sheet().getAttribute('data-detent'), 'full');
  const grab = q('.pu-librarybrowser-sheet .pu-sheet__grab')!;
  typeKey(grab, 'ArrowDown');
  assert.equal(sheet().getAttribute('data-detent'), 'half', 'the grabber steps it down and it stays');
});

test('under a finger the details take the whole sheet, in both forms, so Add is in reach; coming back, the sheet is at the height it had', () => {
  for (const form of ['window', 'popover'] as const) {
    const h1 = heard();
    mount(h(Page, { heard: h1, touch: true, form }));
    openFromOpener();
    const sheet = () => q('.pu-librarybrowser-sheet')!;
    typeKey(q('.pu-librarybrowser-sheet .pu-sheet__grab')!, 'ArrowDown');
    assert.equal(sheet().getAttribute('data-detent'), 'half');
    press(tile('boxes-3'), { pointerType: 'touch' });
    assert.ok(q('[role="region"][aria-label="Item 3"]'), 'the details');
    assert.equal(sheet().getAttribute('data-detent'), 'full', `${form}: the details at full`);
    typeKey(active()!, 'Escape');
    assert.ok(q('[role="region"]') === null, 'back to the grid');
    assert.equal(sheet().getAttribute('data-detent'), 'half', 'half again, as it was');
    // Opened at full, the details leave it full, and so does coming back.
    typeKey(q('.pu-librarybrowser-sheet .pu-sheet__grab')!, 'ArrowUp');
    assert.equal(sheet().getAttribute('data-detent'), 'full');
    press(tile('boxes-4'), { pointerType: 'touch' });
    assert.equal(sheet().getAttribute('data-detent'), 'full');
    typeKey(active()!, 'Escape');
    assert.equal(sheet().getAttribute('data-detent'), 'full');
    assert.deepEqual(h1.opens, [], 'the browser stays open throughout');
    cleanup();
  }
});

test('under a finger the height before the details is forgotten when the browser closes: reopened, it is where a person leaves it', () => {
  const h1 = heard();
  mount(h(Page, { heard: h1, touch: true }));
  openFromOpener();
  const sheet = () => q('.pu-librarybrowser-sheet:not([data-closing])');
  typeKey(q('.pu-librarybrowser-sheet .pu-sheet__grab')!, 'ArrowDown');
  assert.equal(sheet()?.getAttribute('data-detent'), 'half');
  press(tile('boxes-3'), { pointerType: 'touch' });
  assert.equal(sheet()?.getAttribute('data-detent'), 'full', 'the details at full');
  // Closed from the details (its scrim), then opened again: full, as it opens.
  press(q('.pu-sheet__scrim')!);
  assert.deepEqual(h1.opens, [false], 'closed');
  openFromOpener();
  assert.equal(sheet()?.getAttribute('data-detent'), 'full', 'opens full');
  press(tile('boxes-4'), { pointerType: 'touch' });
  assert.ok(q('[role="region"][aria-label="Item 4"]'), 'the details');
  typeKey(active()!, 'Escape');
  assert.ok(q('[role="region"]') === null, 'back to the grid');
  assert.equal(sheet()?.getAttribute('data-detent'), 'full', 'still full: the half before the browser closed is forgotten');
});
