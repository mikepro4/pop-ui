// The lines over LibraryBrowser's grid: every count written by one word of the family, the same on the rail, the chips,
// the heads and the lists; the list of every group, only where the chips do not all fit; the kind's filters, a row each,
// cutting whatever group is chosen, in one row under a finger; the switch of view in one well, in the search's row under
// a finger; and a low sheet, where all of it but the search scrolls away with the grid.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, mount, placeAt, press, sizeAll, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { GridIcon, ListIcon } from '../icons/icons.ts';
import { LibraryBrowser, type LibraryBrowserProps, type LibraryFilter, type LibraryItem, type LibraryKind } from './library-browser.ts';
import { LOOKING_MESSAGES } from './looking-messages.ts';
import { MessagesProvider } from './messages-provider.ts';
import { TextField } from './text-field.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

// What this DOM does not lay out: chips 60 px wide and 4 apart, on a line of `line.room`; the grid's room and height.
const line = { room: 1000, rtl: false, chip: 60 };
const grid = { width: 1132, height: 600 };
const proto = dom.HTMLElement.prototype;
const placeOf = (el: Element): number => [...(el.parentElement?.children ?? [])].indexOf(el);
for (const [name, read] of [
  ['clientWidth', (el: HTMLElement) => (el.classList.contains('pu-librarybrowser__scroll') ? grid.width : el.classList.contains('pu-librarybrowser__groups') ? line.room : undefined)],
  ['clientHeight', (el: HTMLElement) => (el.matches('.pu-librarybrowser__scroll, .pu-librarybrowser__main') ? grid.height : undefined)],
  ['offsetWidth', (el: HTMLElement) => (el.classList.contains('pu-chips__chip') ? line.chip : undefined)],
  ['offsetLeft', (el: HTMLElement) => (el.classList.contains('pu-chips__chip') ? (line.rtl ? -1 : 1) * (line.chip + 4) * placeOf(el) + 16 : undefined)],
] as const) {
  let owner: object | null = proto;
  while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
  const had = owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
  Object.defineProperty(proto, name, {
    configurable: true,
    get(this: HTMLElement) {
      return read(this) ?? (had?.get ? had.get.call(this) : 0);
    },
  });
}
afterEach(() => cleanup());

const MADE: LibraryFilter = { id: 'made', label: 'Made of', options: [{ id: 'any', label: 'Anything', count: 1714 }, { id: 'words', label: 'Words', count: 345 }] };
const LINE: LibraryFilter = { id: 'line', label: 'Line', options: [{ id: 'any', label: 'Any line', count: 133155 }, { id: 'thin', label: 'Thin', count: 52758 }] };
const groups = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `g${i}`, label: i ? `Group ${i}` : 'All', count: i ? 1000 + i : 1714 }));
const kinds = (n = 5, filters: readonly LibraryFilter[] = [MADE]): LibraryKind[] => [
  { id: 'boxes', label: 'Boxes', count: 133155, groups: groups(n), ...(filters.length ? { filters } : {}) },
  { id: 'rings', label: 'Rings', count: 2839, filters: [LINE] },
];
const ITEMS: LibraryItem[] = Array.from({ length: 1200 }, (_, i) => ({ id: `b${i + 1}`, kind: 'boxes', name: `Item ${i + 1}`, about: 'A box', group: 'g1' }));

type Got = { groups: string[]; filters: [string, string][]; views: string[]; opens: boolean[] };
const got = (): Got => ({ groups: [], filters: [], views: [], opens: [] });
type Props = Partial<LibraryBrowserProps<LibraryItem>>;
/** `keeps`: what is chosen in the filters is the browser's to keep. */
function Page(props: { got?: Got; more?: Props; touch?: boolean; keeps?: boolean }): ReactNode {
  const g = props.got ?? got();
  const [kind, setKind] = useState('boxes');
  const [group, setGroup] = useState('g0');
  const [by, setBy] = useState<Readonly<Record<string, string>>>({});
  const opener = useRef<HTMLButtonElement | null>(null);
  return h(
    'div',
    props.touch ? { 'data-density': 'touch' } : null,
    h('button', { ref: opener, type: 'button' }, 'Add'),
    h(LibraryBrowser<LibraryItem>, {
      ...(props.more?.form === 'popover' ? { anchor: opener } : {}),
      open: true,
      onOpenChange: (next) => void g.opens.push(next),
      kinds: kinds(),
      kind,
      onKind: setKind,
      group,
      onGroup: (x) => { g.groups.push(x); setGroup(x); },
      ...(props.keeps ? {} : { filterBy: by }),
      onFilterBy: (filter, option) => { g.filters.push([filter, option]); setBy((was) => ({ ...was, [filter]: option })); },
      onView: (v) => void g.views.push(v),
      items: ITEMS,
      groups: [{ id: 'g1', label: 'Group 1' }],
      renderPicture: () => h('i'),
      onAdd() {},
      ...props.more,
    }),
  );
}

const q = <E extends Element = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector);
const all = (selector: string, within: ParentNode = dom.document) => [...within.querySelectorAll<HTMLElement>(selector)];
const text = (list: Iterable<Element>) => [...list].map((x) => x.textContent);
const rows = () => all('.pu-librarybrowser__filters [role="radiogroup"]');
const chips = (row: Element) => all('.pu-chips__chip', row);
const chosen = (row: Element) => q<HTMLElement>(`#${row.id || (row.id = `row-${Math.random().toString(36).slice(2)}`)} [aria-checked="true"] .pu-chips__word`)?.textContent;
const every = () => q('.pu-librarybrowser__every [role="combobox"]');
const field = () => q<HTMLInputElement>('.pu-librarybrowser__field')!;
const tiles = () => all('[data-item]').length;
const scroller = () => q('.pu-librarybrowser__scroll')!;

// ------------------------------------------------------------------------------------------------------ the counts

test('a count is grouped as a person reads it, and short from a hundred thousand, never more than there are', () => {
  const { count } = LOOKING_MESSAGES;
  for (const [n, said] of [[0, '0'], [999, '999'], [1000, '1,000'], [2839, '2,839'], [99999, '99,999'], [100000, '100k'], [133155, '133k'], [999999, '999k'], [1000000, '1M'], [1290000, '1.2M'], [12500000, '12.5M'], [1234567890, '1234.5M']] as const) assert.equal(count(n), said);
});

test('the rail, the chips, the heads and the lists are written by that one word; a reader hears a chip’s number itself', () => {
  const inUse = (says?: (n: number) => string) => {
    line.room = 100;
    const browser = h(Page, {});
    mount(says ? h(MessagesProvider, { messages: { looking: { count: says } }, children: browser }) : browser);
    press(every()!);
    const said = [
      text(all('.pu-librarybrowser__kind .pu-librarybrowser__count')).join(),
      chips(q('.pu-librarybrowser__groups')!)[0]!.textContent,
      chips(rows()[0]!)[0]!.textContent,
      text(all('.pu-librarybrowser__group .pu-librarybrowser__count')).join(),
      all('[role="option"] .pu-menu__hint')[1]!.textContent,
    ];
    line.room = 1000;
    return said;
  };
  assert.deepEqual(inUse(), ['133k,2,839', 'All1,714', 'Anything1,714', '1,200', '1,001']);
  assert.equal(chips(q('.pu-librarybrowser__groups')!)[0]!.getAttribute('aria-label'), 'All, 1714');
  assert.deepEqual(all('.pu-chips').map((row) => row.getAttribute('data-counts')), ['inline', 'inline'], 'each after its word');
  cleanup();
  assert.deepEqual(inUse((n) => `~${n}`), ['~133155,~2839', 'All~1714', 'Anything~1714', '~1200', '~1001']);
});

// -------------------------------------------------------------------------------------------------- every group

test('the chips that do not all fit have the list of every group at the end of their line, before the consumer’s control', () => {
  const g = got();
  line.room = 5 * 64 - 5;
  mount(h(Page, { got: g, more: { tools: h('b', { id: 'sort' }) } }));
  const button = every()!;
  assert.ok(button !== null, 'five chips are 316 px, the line 315');
  const bar = [...q('.pu-librarybrowser__bar')!.children];
  assert.ok(bar[0]!.contains(button) && bar[0]!.lastElementChild!.contains(button) && bar[1]!.contains(q('#sort')));
  assert.ok(!q('.pu-chips')!.contains(button), 'not one of what scrolls');
  assert.equal(button.getAttribute('aria-label'), 'All groups, All');
  press(button);
  const options = all('[role="option"]');
  assert.deepEqual(text(options), ['All1,714', 'Group 11,001', 'Group 21,002', 'Group 31,003', 'Group 41,004']);
  assert.deepEqual(options.map((o) => o.getAttribute('aria-selected')), ['true', 'false', 'false', 'false', 'false']);
  assert.ok(q('[data-pu-select] input') === null, 'few enough to read');
  press(options[3]!);
  assert.deepEqual(g.groups, ['g3']);
  assert.equal(q('.pu-librarybrowser__groups [aria-checked="true"] .pu-chips__word')!.textContent, 'Group 3');
  line.room = 1000;
});

test('groups under headings are under them in that list too; those after the last of a heading are parted from it, and under none', () => {
  line.room = 100;
  const under = [{ id: 'g0', label: 'All' }, { id: 'g1', label: 'Tall', under: 'Shapes' }, { id: 'g2', label: 'Wide', under: 'Shapes' }, { id: 'g3', label: 'Dark', under: 'Tones' }, { id: 'g4', label: 'The rest' }];
  mount(h(Page, { more: { kinds: [{ id: 'boxes', label: 'Boxes', groups: under, filters: [{ id: 'made', label: 'Made of', options: under }] }] } }));
  press(every()!);
  const list = q('[role="listbox"]')!;
  const named = (option: Element) => {
    const its = option.closest('[role="group"]')?.getAttribute('aria-labelledby');
    return its ? dom.document.getElementById(its)!.textContent : null;
  };
  assert.deepEqual(all('[role="option"]', list).map((o) => [o.querySelector('.pu-menu__word')!.textContent, named(o)]), [['All', null], ['Tall', 'Shapes'], ['Wide', 'Shapes'], ['Dark', 'Tones'], ['The rest', null]]);
  assert.equal(all('.pu-menu__separator', list).length, 1);
  assert.deepEqual(text(all('.pu-chips__under', rows()[0]!)), ['Shapes', 'Tones', ''], 'a filter’s options as well');
  line.room = 1000;
});

test('where they all fit there is no list; it comes and goes with the room, and has a search past twelve groups', async () => {
  const told = new Set<() => void>();
  const view = dom as unknown as { ResizeObserver?: unknown };
  const had = view.ResizeObserver;
  view.ResizeObserver = class {
    changed: () => void;
    constructor(changed: () => void) {
      this.changed = changed;
    }
    observe() {
      told.add(this.changed);
    }
    disconnect() {
      told.delete(this.changed);
    }
  };
  const room = (px: number) => {
    line.room = px;
    act(() => [...told].forEach((changed) => changed()));
  };
  try {
    line.room = 13 * 64 - 4;
    mount(h(Page, { more: { kinds: kinds(13) } }));
    assert.ok(every() === null, 'thirteen chips are 828 px, the line too');
    room(827);
    assert.ok(every() !== null);
    press(every()!);
    assert.ok(q('[data-pu-select] input') !== null, 'thirteen: with a search');
    typeKey(dom.document.activeElement!, 'Escape');
    // The list is heard to close once the key has been heard.
    await act(async () => void (await Promise.resolve()));
    room(828);
    assert.ok(every() === null, 'the room it had itself is not asked for');
    // A line that reads right to left: its last chip stands at the left.
    line.rtl = true;
    room(827);
    assert.ok(every() !== null, 'right to left, one pixel short');
    room(828);
    assert.ok(every() === null, 'right to left, the same room');
  } finally {
    view.ResizeObserver = had;
    line.room = 1000;
    line.rtl = false;
  }
});

test('groups that come or go while the browser is open, or are written in other words, bring the list or take it away', () => {
  line.room = 5 * 64 - 4;
  try {
    // Each the same one from one drawing to the next, but for what changes.
    const five = { kinds: kinds(5) };
    const six = { kinds: kinds(6) };
    const plain = {};
    const wordy = { looking: { count: (n: number) => `${n} things` } };
    const page = (more: Props, messages: object) => h(MessagesProvider, { messages, children: h(Page, { more }) });
    const m = mount(page(five, plain));
    assert.ok(every() === null, 'five fit');
    m.render(page(six, plain));
    assert.ok(every() !== null, 'a sixth does not');
    m.render(page(five, plain));
    assert.ok(every() === null);
    // Each chip is wider for it.
    line.chip = 90;
    m.render(page(five, wordy));
    assert.ok(every() !== null);
  } finally {
    line.room = 1000;
    line.chip = 60;
  }
});

test('what a group and a kind bring is drawn on the lines: an icon on a group’s chip and in the list of them all, a hue on a kind’s chip', () => {
  line.room = 200;
  try {
    const drawn: LibraryKind[] = [
      { id: 'boxes', label: 'Boxes', hue: 3, groups: groups(5).map((g, i) => ({ ...g, ...(i === 1 ? { icon: GridIcon } : i === 2 ? { icon: h('b', { className: 'own' }) } : {}) })) },
      { id: 'rings', label: 'Rings', icon: ListIcon },
    ];
    mount(h(Page, { more: { kinds: drawn } }));
    const icons = (list: readonly Element[], icon: string) => list.map((el) => el.querySelector(`${icon} > *`)?.className.toString().includes('own') ?? null);
    const pictures = [null, false, true, null, null];
    assert.deepEqual(icons(chips(q('.pu-librarybrowser__groups')!), '.pu-chips__icon'), pictures);
    press(every()!);
    assert.deepEqual(icons(all('[role="option"]'), '.pu-menu__icon'), pictures);
    cleanup();
    mount(h(Page, { touch: true, more: { kinds: drawn } }));
    assert.deepEqual(chips(q('.pu-chips[aria-label="Kinds"]')!).map((c) => [c.getAttribute('data-pu-kind-hue'), c.querySelector('.pu-chips__icon') === null]), [['3', true], [null, true]], 'a word with its count: the icons are the rail’s');
  } finally {
    line.room = 1000;
  }
});

test('the button at the end of the line says what it opens, and its list ends where it does', () => {
  line.room = 200;
  // A desk's window: there is room for the list before the button's end.
  dom.innerWidth = 1024;
  const undo = sizeAll('pu-select__list', 220, 200);
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    mount(h(Page, {}));
    const button = every()!;
    fire(button, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    act(() => mock.timers.tick(400));
    assert.equal(q('.pu-tooltip')?.textContent, 'All groups');
    placeAt(button, { left: 700, top: 100, width: 28, height: 28 });
    press(button);
    assert.equal(q('.pu-select__list')!.style.left, `${728 - 220}px`);
  } finally {
    dom.innerWidth = 390;
    mock.timers.reset();
    undo();
    line.room = 1000;
  }
});

test('the list’s button has the keyboard, and all the chips fit now: the chip it had chosen takes it; an open list stays until it is closed', async () => {
  const told = new Set<() => void>();
  const view = dom as unknown as { ResizeObserver?: unknown };
  const had = view.ResizeObserver;
  view.ResizeObserver = class {
    changed: () => void;
    constructor(changed: () => void) {
      this.changed = changed;
    }
    observe() {
      told.add(this.changed);
    }
    disconnect() {
      told.delete(this.changed);
    }
  };
  const room = (px: number) => {
    line.room = px;
    act(() => [...told].forEach((changed) => changed()));
  };
  const inHand = () => dom.document.activeElement?.querySelector('.pu-chips__word')?.textContent;
  try {
    // Under a finger, where a phone is turned with the list open (at a desk a window's new size closes it).
    line.room = 200;
    const still = kinds();
    mount(h(Page, { touch: true, more: { kinds: still } }));
    act(() => every()!.focus());
    room(1000);
    assert.ok(every() === null);
    assert.equal(inHand(), 'All');
    room(200);
    press(every()!);
    assert.equal(all('.pu-sheet [role="option"]').length, 5);
    room(1000);
    assert.equal(all('.pu-sheet [role="option"]').length, 5, 'nothing is taken from under the finger');
    press(all('.pu-sheet [role="option"]')[2]!);
    // Told by a MutationObserver, once this has run.
    await act(async () => {});
    assert.ok(every() === null, 'chosen, and all of them fit');
    assert.equal(inHand(), 'Group 2');
  } finally {
    view.ResizeObserver = had;
    line.room = 1000;
  }
});

// ---------------------------------------------------------------------------------------------------- the filters

test('a kind’s filters stand under its groups, a row each: a quiet name, then its options as chips with their counts, the first chosen', () => {
  mount(h(Page, { more: { kinds: kinds(5, [MADE, LINE]) } }));
  const place = q('.pu-librarybrowser__filters')!;
  same(q('.pu-librarybrowser__bar')!.nextElementSibling, place);
  assert.deepEqual(text(all('.pu-librarybrowser__filtername', place)), ['Made of', 'Line']);
  assert.ok(all('.pu-librarybrowser__filtername', place).every((name) => name.getAttribute('aria-hidden') === 'true'), 'read once, as the row’s name');
  assert.deepEqual(rows().map((r) => [r.getAttribute('aria-label'), r.hasAttribute('data-scroll'), text(chips(r)), chosen(r)]), [
    ['Made of', true, ['Anything1,714', 'Words345'], 'Anything'],
    ['Line', true, ['Any line133k', 'Thin52,758'], 'Any line'],
  ]);
});

test('another option is told with its filter, and the group stays; the browser starts at the top and closes the details', () => {
  const g = got();
  mount(h(Page, { got: g }));
  press(chips(q('.pu-librarybrowser__groups')!)[2]!);
  typeKey(field(), 'ArrowDown');
  typeKey(dom.document.activeElement!, 'End');
  assert.ok(scroller().scrollTop > 0);
  press(chips(rows()[0]!)[1]!);
  assert.deepEqual([g.filters, g.groups], [[['made', 'words']], ['g2']]);
  assert.equal(chosen(rows()[0]!), 'Words');
  assert.equal(scroller().scrollTop, 0);
  assert.equal(q('.pu-librarybrowser__groups [aria-checked="true"] .pu-chips__word')!.textContent, 'Group 2');
  typeKey(field(), 'ArrowDown');
  typeKey(dom.document.activeElement!, ' ');
  assert.ok(q('[role="region"]') !== null);
  press(chips(rows()[0]!)[0]!);
  assert.ok(q('[role="region"]') === null && !q('[role="grid"]')!.hidden, 'the grid is seen');
});

test('left to itself the browser keeps the group and what is chosen in the filters, one at a time, of each kind: while another is open, and while it is closed', () => {
  for (const [touch, form] of [[false, 'window'], [true, 'window'], [false, 'popover']] as const) {
    const g = got();
    const where = `${form}${touch ? ', a finger' : ''}`;
    // Under a finger one filter stands as its chips; a popover's are the consumer's to draw.
    const [boxes, rings] = kinds(5, touch ? [MADE] : [MADE, LINE]) as [LibraryKind, LibraryKind];
    const more = { form, group: undefined as never, kinds: [boxes, { ...rings, groups: groups(4) }] };
    const kept = () => [chosen(q('.pu-librarybrowser__groups')!), ...rows().map(chosen)];
    const kind = (i: number) => press(all(touch || form === 'popover' ? '.pu-chips[aria-label="Kinds"] .pu-chips__chip' : '.pu-librarybrowser__kind')[i]!);
    const m = mount(h(Page, { got: g, keeps: true, touch, more }));
    press(chips(q('.pu-librarybrowser__groups')!)[2]!);
    if (form === 'window') press(chips(rows()[0]!)[1]!);
    if (form === 'window' && !touch) press(chips(rows()[1]!)[1]!);
    const inBoxes = form === 'popover' ? ['Group 2'] : touch ? ['Group 2', 'Words'] : ['Group 2', 'Words', 'Thin'];
    assert.deepEqual(kept(), inBoxes, where);
    assert.deepEqual([g.groups, g.filters], [['g2'], form === 'popover' ? [] : touch ? [['made', 'words']] : [['made', 'words'], ['line', 'thin']]], where);
    kind(1);
    assert.deepEqual(kept(), form === 'popover' ? ['All'] : ['All', 'Any line'], `${where}: another kind’s are its own`);
    press(chips(q('.pu-librarybrowser__groups')!)[3]!);
    if (form === 'window') press(chips(rows()[0]!)[1]!);
    const inRings = form === 'popover' ? ['Group 3'] : ['Group 3', 'Thin'];
    kind(0);
    assert.deepEqual(kept(), inBoxes, `${where}: the first kind again`);
    m.render(h(Page, { got: g, keeps: true, touch, more: { ...more, open: false } }));
    assert.ok(q('.pu-librarybrowser__body') === null, where);
    m.render(h(Page, { got: g, keeps: true, touch, more }));
    assert.deepEqual(kept(), inBoxes, `${where}: opened again`);
    kind(1);
    assert.deepEqual(kept(), inRings, `${where}: and the other kind`);
    cleanup();
  }
});

test('nothing there with nothing typed: it says so, of the group and the options chosen, and one press lets them all go; the consumer’s own word is for a search', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const asked: string[] = [];
    const told: string[] = [];
    // A consumer that keeps all of it as one thing, and writes each change over what it last drew.
    const Whole = (props: { more?: Props; touch?: boolean }): ReactNode => {
      const [at, set] = useState<{ group: string; by: Readonly<Record<string, string>> }>({ group: 'g0', by: {} });
      const left = at.group === 'g3' && at.by.made === 'words' ? [] : ITEMS;
      return h('div', props.touch ? { 'data-density': 'touch' } : null, h(LibraryBrowser<LibraryItem>, {
        open: true,
        onOpenChange() {},
        kinds: kinds(5, [MADE, LINE]),
        kind: 'boxes',
        onKind() {},
        group: at.group,
        onGroup: (group) => { told.push(group); set({ ...at, group }); },
        filterBy: at.by,
        onFilterBy: (filter, option) => { told.push(`${filter}: ${option}`); set({ ...at, by: { ...at.by, [filter]: option } }); },
        items: left,
        renderPicture: () => h('i'),
        onAdd() {},
        empty: (query) => { asked.push(query); return h('b', { id: 'make' }, 'Make it'); },
        ...props.more,
      }));
    };
    const nothing = () => q('.pu-librarybrowser__nothing')?.textContent;
    const said = () => q('[data-pop-ui-announcer]')?.textContent;
    const showAll = () => all('.pu-librarybrowser__empty button').find((b) => b.textContent === 'Show all');
    mount(h(Whole));
    press(chips(q('.pu-librarybrowser__groups')!)[3]!);
    assert.equal(nothing(), undefined, 'its things are there');
    act(() => chips(rows()[0]!)[1]!.focus());
    press(chips(rows()[0]!)[1]!);
    assert.equal(nothing(), 'Nothing here with “Group 3” and “Words” chosen.');
    act(() => mock.timers.tick(499));
    assert.notEqual(said(), nothing(), 'not said while a person goes on choosing');
    act(() => mock.timers.tick(1));
    assert.equal(said(), nothing());
    assert.deepEqual([asked, q('#make') === null], [[], true]);
    assert.ok(q('[role="grid"]') !== null, 'the grid is there for what may come');
    act(() => showAll()!.focus());
    told.length = 0;
    press(showAll()!);
    assert.deepEqual(told, ['g0', 'made: any'], 'what stands at the first of its line is not told');
    assert.deepEqual([nothing(), chosen(q('.pu-librarybrowser__groups')!), ...rows().map(chosen)], [undefined, 'All', 'Anything', 'Any line']);
    assert.ok(tiles() > 0);
    same(dom.document.activeElement, field(), 'the button gone, the search has the keyboard');
    cleanup();
    // Nothing chosen: nothing to let go. More coming: nothing is said to be missing. Under a finger all of it too.
    for (const touch of [false, true]) {
      mount(h(Whole, { touch, more: { items: [] } }));
      assert.deepEqual([nothing(), showAll() === undefined], ['Nothing here.', true]);
      cleanup();
      mount(h(Whole, { touch, more: { items: [], loading: true } }));
      assert.equal(nothing(), undefined);
      cleanup();
      mount(h(Whole, { touch, more: { items: [], group: 'g1' } }));
      assert.deepEqual([nothing(), showAll() !== undefined], ['Nothing here with “Group 1” chosen.', true]);
      cleanup();
      mount(h(Whole, { touch, more: { items: [], group: 'g1', filterBy: { made: 'words', line: 'thin' } } }));
      assert.equal(nothing(), 'Nothing here with “Group 1”, “Words” and “Thin” chosen.');
      cleanup();
    }
    assert.deepEqual(asked, []);
    mount(h(Whole, { more: { items: [], group: 'g1', query: 'glow' } }));
    assert.deepEqual([nothing(), q('#make') !== null, showAll() === undefined], ['Nothing is called “glow”.', true, true], 'a search’s are its own');
  } finally {
    mock.timers.reset();
  }
});

test('a search of every kind has no filters; inside the kind they stand; a kind with none has no row, and the popover leaves them to its foot', () => {
  mount(h(Page, { more: { query: 'item' } }));
  assert.equal(rows().length, 0);
  cleanup();
  mount(h(Page, { more: { query: 'item', searchIn: 'kind' } }));
  assert.equal(rows().length, 1);
  cleanup();
  mount(h(Page, { more: { kinds: kinds(5, []) } }));
  assert.ok(q('.pu-librarybrowser__filters') === null);
  cleanup();
  mount(h(Page, { more: { form: 'popover' } }));
  assert.equal(rows().length, 0);
});

test('under a finger the filters have one row: one as its chips, several side by side, each a field that opens its list', () => {
  const g = got();
  mount(h(Page, { got: g, touch: true }));
  assert.equal(rows().length, 1);
  assert.equal(text(chips(rows()[0]!)).join(), 'Anything1,714,Words345');
  cleanup();
  mount(h(Page, { got: g, touch: true, more: { kinds: kinds(5, [MADE, LINE]) } }));
  assert.equal(rows().length, 0);
  const fields = all('.pu-librarybrowser__filters[data-folded] [role="combobox"]');
  assert.deepEqual(fields.map((f) => f.getAttribute('aria-label')), ['Made of, Anything', 'Line, Any line']);
  press(fields[1]!);
  assert.deepEqual(text(all('.pu-sheet [role="option"]')), ['Any line133k', 'Thin52,758']);
  press(all('.pu-sheet [role="option"]')[1]!);
  assert.deepEqual(g.filters, [['line', 'thin']]);
});

test('the one row of several filters says by its end’s fade that there is more, until it is swiped there', () => {
  const told = new Set<() => void>();
  const view = dom as unknown as { ResizeObserver?: unknown };
  const had = view.ResizeObserver;
  view.ResizeObserver = class {
    changed: () => void;
    constructor(changed: () => void) {
      this.changed = changed;
    }
    observe(el: Element) {
      if (el.classList.contains('pu-librarybrowser__filters')) told.add(this.changed);
    }
    disconnect() {
      told.delete(this.changed);
    }
  };
  const sizes = { clientWidth: 328, scrollWidth: 474 };
  const undo = (['clientWidth', 'scrollWidth'] as const).map((name) => {
    const was = Object.getOwnPropertyDescriptor(proto, name) ?? Object.getOwnPropertyDescriptor(dom.Element.prototype, name)!;
    Object.defineProperty(proto, name, {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains('pu-librarybrowser__filters') ? sizes[name] : was.get!.call(this);
      },
    });
    return () => Object.defineProperty(proto, name, was);
  });
  try {
    // One filter is its chips; the others come while the browser is open.
    const page = (filters: LibraryFilter[]) => h(Page, { touch: true, more: { kinds: kinds(5, filters) } });
    sizes.scrollWidth = 328;
    const m = mount(page([MADE]));
    m.render(page([MADE, LINE]));
    const row = q('.pu-librarybrowser__filters')!;
    assert.ok(row.hasAttribute('data-end'), 'two fit');
    sizes.scrollWidth = 474;
    m.render(page([MADE, LINE, { ...MADE, id: 'third' }]));
    same(q('.pu-librarybrowser__filters'), row);
    const swiped = (to: number) => act(() => {
      row.scrollLeft = to;
      row.dispatchEvent(new dom.Event('scroll'));
    });
    assert.ok(!row.hasAttribute('data-end'), '146 px more');
    swiped(146);
    assert.ok(row.hasAttribute('data-end'));
    swiped(40);
    assert.ok(!row.hasAttribute('data-end'));
    sizes.clientWidth = 474;
    act(() => [...told].forEach((changed) => changed()));
    assert.ok(row.hasAttribute('data-end'), 'turned, all of it fits');
  } finally {
    cleanup();
    undo.forEach((back) => back());
    view.ResizeObserver = had;
  }
});

test('a chip that goes with its kind leaves the keyboard on the first tile of the next one, never to the page; the search’s own button leaves it in the search', () => {
  for (const [place, name] of [['.pu-librarybrowser__groups', 'a group'], ['.pu-librarybrowser__filters', 'an option']] as const) {
    mount(h(Page, {}));
    const chip = chips(q(place)!)[1]!;
    act(() => chip.focus());
    press(chip);
    typeKey(chip, '2');
    assert.ok(!chip.isConnected);
    assert.equal(dom.document.activeElement?.getAttribute('data-item'), 'b1', name);
    cleanup();
  }
  // Though the next kind's have the same ids: each kind's lines are its own.
  const alike = (id: string, label: string) => ({ id, label, groups: groups(5), filters: [MADE] });
  for (const place of ['.pu-librarybrowser__groups', '.pu-librarybrowser__filters']) {
    mount(h(Page, { more: { kinds: [alike('boxes', 'Boxes'), alike('rings', 'Rings')] } }));
    const chip = chips(q(place)!)[0]!;
    act(() => chip.focus());
    typeKey(chip, '2');
    assert.ok(!chip.isConnected && q(place) !== null, place);
    assert.equal(dom.document.activeElement?.getAttribute('data-item'), 'b1', place);
    cleanup();
  }
  mount(h(Page, { more: { defaultQuery: 'item' } }));
  const clear = q('.pu-librarybrowser__search button')!;
  act(() => clear.focus());
  press(clear);
  assert.equal(field().value, '');
  same(dom.document.activeElement, field());
});

test('the list of every group open, and the application opens another kind or looks something up: the list goes, and the keyboard in it is on the first tile, never on the page; closed by Esc or by a choice it is on its button', () => {
  line.room = 200;
  try {
    for (const touch of [false, true])
      for (const now of [{ kind: 'rings' }, { query: 'item' }] as const) {
        const m = mount(h(Page, { touch, more: { kinds: kinds(20) } }));
        const at = () => dom.document.activeElement;
        const listed = () => at()!.closest('[data-pu-select]') !== null;
        const where = `${touch ? 'a finger' : 'a desk'}, ${JSON.stringify(now)}`;
        press(every()!);
        assert.ok(listed(), `${where}: the keyboard is in the list`);
        typeKey(at()!, 'Escape');
        same(at(), every(), where);
        press(every()!);
        press(all('[role="option"]')[3]!);
        same(at(), every(), where);
        press(every()!);
        assert.ok(listed(), where);
        m.render(h(Page, { touch, more: { kinds: kinds(20), ...now } }));
        assert.ok(q('[data-pu-select]') === null, `${where}: the list has gone`);
        // Under a finger the list is a sheet, which gives it to the browser's own as it goes.
        if (touch) assert.ok(at()!.closest('.pu-librarybrowser-sheet') !== null, where);
        else assert.equal(at()?.getAttribute('data-item'), 'b1', where);
        cleanup();
      }
    // Left before that by itself, it is nobody's, and is not taken back.
    const m = mount(h(Page, { more: { kinds: kinds(20) } }));
    press(every()!);
    act(() => (dom.document.activeElement as HTMLElement).blur());
    m.render(h(Page, { more: { kinds: kinds(20), kind: 'rings' } }));
    same(dom.document.activeElement, dom.document.body);
  } finally {
    line.room = 1000;
  }
});

// --------------------------------------------------------------------------------------------- the switch of view

test('the views are three signs in one well, a radio group: at the end of the line at a desk, in the search’s row under a finger', () => {
  const g = got();
  dom.document.documentElement.setAttribute('data-os', 'mac');
  mount(h(Page, { got: g }));
  same(q('.pu-librarybrowser__bar')!.lastElementChild, q('.pu-librarybrowser__views'));
  const well = q('.pu-librarybrowser__views .pu-segmented__track')!;
  assert.equal(well.getAttribute('aria-label'), 'View');
  const signs = all('[role="radio"]', well);
  assert.deepEqual(signs.map((s) => [s.getAttribute('aria-label'), s.getAttribute('aria-checked'), s.getAttribute('aria-keyshortcuts')]), [['Large', 'true', 'Meta+1'], ['Dense', 'false', 'Meta+2'], ['A list', 'false', 'Meta+3']]);
  press(signs[1]!);
  assert.deepEqual([g.views, q('[role="grid"]')!.getAttribute('data-view')], [['dense'], 'dense']);
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    fire(signs[2]!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    act(() => mock.timers.tick(400));
    assert.equal(q('.pu-tooltip')!.textContent, 'A list⌘3', 'its name with its key');
  } finally {
    mock.timers.reset();
  }
  cleanup();
  mount(h(Page, { got: g, touch: true }));
  assert.equal(all('.pu-librarybrowser__views').length, 1);
  same(q('.pu-librarybrowser__search')!.nextElementSibling, q('.pu-librarybrowser__views'));
  cleanup();
  mount(h(Page, { touch: true, more: { kinds: [{ id: 'boxes', label: 'Boxes' }] } }));
  assert.ok(q('.pu-librarybrowser__bar') === null, 'nothing else to say: no row for it alone');
  cleanup();
  mount(h(Page, { more: { form: 'popover' } }));
  assert.ok(q('.pu-librarybrowser__views') === null);
});

// --------------------------------------------------------------------------------------------------- a low sheet

/** A phone's window this tall, upright or turned, for as long as `run`; `set` makes it another height and tells the page. */
function tall(px: number, run: (set: (next: number) => void) => void): void {
  const had = Object.getOwnPropertyDescriptor(dom, 'innerHeight');
  dom.innerWidth = px < 500 ? 844 : 390;
  const put = (next: number) => Object.defineProperty(dom, 'innerHeight', { configurable: true, value: next });
  put(px);
  try {
    run((next) => {
      put(next);
      act(() => void dom.dispatchEvent(new dom.Event('resize')));
    });
  } finally {
    cleanup();
    dom.innerWidth = 390;
    if (had) Object.defineProperty(dom, 'innerHeight', had);
  }
}

test('in a low sheet the title, the kinds and the lines are in what scrolls with the grid; the search and the foot stay', () => {
  for (const form of ['window', 'popover'] as const)
    tall(390, () => {
      const g = got();
      mount(h(Page, { got: g, touch: true, more: { form, title: 'Pick a box', foot: 'Goes here' } }));
      const body = q('.pu-librarybrowser__body')!;
      const main = q('.pu-librarybrowser__main')!;
      assert.ok(body.hasAttribute('data-low'), form);
      assert.ok(q('.pu-sheet__head') === null, 'the sheet has no head of its own');
      assert.deepEqual(text(all('.pu-sheet__title')), ['Pick a box']);
      same(main.firstElementChild, q('.pu-librarybrowser__titlerow'));
      same(dom.document.activeElement, q('.pu-sheet__title'), `${form}: it opens on its title`);
      for (const part of ['.pu-librarybrowser__groups', '.pu-librarybrowser__head', '.pu-librarybrowser__scroll', '.pu-librarybrowser__foot']) assert.ok(main.contains(q(part)), `${form}: ${part}`);
      assert.equal(q('.pu-sheet')!.getAttribute('aria-label'), 'Library');
      const done = q('.pu-sheet__done');
      assert.ok(done, `${form}: closed by its Done, as every sheet is`);
      assert.equal(q('.pu-sheet')!.getAttribute('data-side'), form === 'popover' ? 'end' : null, 'a popover stands at the side');
      press(done);
      assert.deepEqual(g.opens, [false]);
    });
  for (const form of ['window', 'popover'] as const)
    tall(844, () => {
      const g = got();
      mount(h(Page, { got: g, touch: true, more: { form } }));
      assert.ok(!q('.pu-librarybrowser__body')!.hasAttribute('data-low'));
      assert.ok(q('.pu-sheet__head') !== null && q('.pu-librarybrowser__titlerow') === null);
      const done = q('.pu-sheet__head .pu-sheet__done');
      assert.ok(done, `${form}: its Done is in the head`);
      press(done);
      assert.deepEqual(g.opens, [false]);
    });
});

test('a sheet is low by the room it has: under 480 px, with the safe top and the 12 px over it taken off; at a desk nothing is', () => {
  const low = () => q('.pu-librarybrowser__body')!.hasAttribute('data-low');
  const under = (px: number, props: Parameters<typeof Page>[0], safeTop = 0): boolean => {
    let is = false;
    const before = dom.getComputedStyle;
    (dom as unknown as { getComputedStyle: typeof before }).getComputedStyle = ((el: Element) => (el.hasAttribute('data-pu-safe-probe') ? ({ paddingTop: `${safeTop}px`, paddingRight: '0px', paddingBottom: '0px', paddingLeft: '0px' } as CSSStyleDeclaration) : before.call(dom, el))) as typeof before;
    try {
      tall(px, () => {
        mount(h(Page, props));
        is = low();
      });
    } finally {
      (dom as unknown as { getComputedStyle: typeof before }).getComputedStyle = before;
    }
    return is;
  };
  assert.deepEqual([under(491, { touch: true }), under(492, { touch: true })], [true, false]);
  assert.deepEqual([under(530, { touch: true }, 47), under(539, { touch: true }, 47)], [true, false], 'under a phone’s 47 px of clock');
  for (const form of ['window', 'popover'] as const) assert.equal(under(400, { more: { form, title: 'Pick a box' } }), false, `${form}, at a desk`);
  tall(400, () => {
    mount(h(Page, { more: { form: 'popover', title: 'Pick a box' } }));
    assert.equal(q('.pu-popover__head')!.textContent, 'Pick a box', 'it keeps its head');
  });
});

test('a sheet turned low by a phone’s keyboard leaves that keyboard in the search it was raised for', () => {
  tall(844, (set) => {
    mount(h(Page, { touch: true }));
    act(() => field().focus());
    set(390);
    assert.ok(q('.pu-librarybrowser__titlerow') !== null);
    same(dom.document.activeElement, field());
    set(844);
    same(dom.document.activeElement, field());
  });
});

test('turned with the keyboard on its title, the sheet gives it to the title it has now', () => {
  for (const more of [{}, { form: 'popover', title: 'Pick a box' }, { form: 'popover' }] as const)
    tall(844, (set) => {
      mount(h(Page, { touch: true, more }));
      const upright = q('.pu-sheet__title');
      same(dom.document.activeElement, upright);
      set(390);
      const turned = q('.pu-librarybrowser__titlerow .pu-sheet__title');
      assert.ok(turned !== null && turned !== upright);
      same(dom.document.activeElement, turned);
      set(844);
      assert.ok(q('.pu-librarybrowser__titlerow') === null);
      same(dom.document.activeElement, q('.pu-sheet__title'));
    });
});

test('the Done of a low sheet keeps what is being typed in the foot, as the sheet’s own does', () => {
  tall(390, () => {
    const g = got();
    const kept: string[] = [];
    const Foot = (): ReactNode => {
      const [name, setName] = useState('Title');
      return h(TextField, { label: 'Name', value: name, onCommit: (c) => { kept.push(c.value); setName(c.value); } });
    };
    const hows: unknown[] = [];
    function Closes(): ReactNode {
      const [open, setOpen] = useState(true);
      return h(Page, { got: g, touch: true, more: { form: 'popover', title: 'Pick a box', foot: h(Foot), open, onOpenChange: (next, how) => { hows.push(how); setOpen(next); } } });
    }
    mount(h(Closes));
    const typed = q<HTMLInputElement>('.pu-librarybrowser__foot input')!;
    act(() => typed.focus());
    act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(typed), 'value')!.set!.call(typed, 'Titles');
      typed.dispatchEvent(new dom.Event('input', { bubbles: true }));
    });
    press(q('.pu-librarybrowser__titlerow .pu-sheet__done')!);
    assert.deepEqual(kept, ['Titles']);
    assert.ok(q('.pu-librarybrowser__body') === null, 'and it closes');
    assert.deepEqual(hows, ['button']);
  });
});

/** Lays out a low sheet: 250 px of title, kinds and lines stand over the grid; the search is 60 px of it, the foot 50.
 *  What is said of nothing there takes `emptyHeight`. */
function lowLayout(emptyHeight = 137): () => void {
  const rect = proto.getBoundingClientRect;
  const heightOf = Object.getOwnPropertyDescriptor(proto, 'offsetHeight')!;
  const isMain = (el: Element) => el.classList.contains('pu-librarybrowser__main');
  proto.getBoundingClientRect = function (this: HTMLElement) {
    if (isMain(this)) return { top: 40, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 40, toJSON() {} } as DOMRect;
    if (this.classList.contains('pu-librarybrowser__scroll')) {
      const y = 40 + 250 - this.parentElement!.scrollTop;
      return { top: y, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y, toJSON() {} } as DOMRect;
    }
    return rect.call(this);
  };
  Object.defineProperty(proto, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) {
      if (this.classList.contains('pu-librarybrowser__head')) return 60;
      if (this.classList.contains('pu-librarybrowser__foot')) return 50;
      if (this.classList.contains('pu-librarybrowser__empty')) return emptyHeight;
      if (this.dataset?.row) return this.dataset.row === 'head' ? 40 : 200;
      return heightOf.get!.call(this);
    },
  });
  return () => {
    proto.getBoundingClientRect = rect;
    Object.defineProperty(proto, 'offsetHeight', heightOf);
  };
}

test('in a low sheet the details open right under the search, from the very top too, and as a phone is turned with them open; back from them the sheet stands where it stood', () => {
  const undo = lowLayout();
  grid.height = 340;
  try {
    tall(390, (set) => {
      mount(h(Page, { touch: true, more: { foot: 'Goes here' } }));
      const main = q('.pu-librarybrowser__main')!;
      const scrolled = (to: number) => act(() => {
        main.scrollTop = to;
        main.dispatchEvent(new dom.Event('scroll'));
      });
      const back = () => press(q('.pu-librarybrowser__detailshead button')!);
      for (const at of [0, 100, 190, 700]) {
        scrolled(at);
        // Whatever is seen first of the grid there.
        press(q(`[data-item="b${at > 190 ? 5 : 1}"]`)!);
        assert.ok(q('.pu-librarybrowser__details') !== null);
        // 250 px of title, kinds and lines are over the grid, 60 of them the search.
        assert.equal(main.scrollTop, 190, `from ${at}`);
        back();
        assert.equal(main.scrollTop, at, `back at ${at}`);
      }
      scrolled(0);
      press(q('[data-item="b1"]')!);
      set(844);
      assert.equal(scroller().scrollTop, 0, 'turned upright: from their top');
      main.scrollTop = 0;
      set(390);
      assert.equal(main.scrollTop, 190, 'and turned back');
    });
  } finally {
    undo();
    grid.height = 600;
  }
});

test('in a low sheet a kind come back to stands where it was left, what is over the grid still scrolled away', () => {
  const undo = lowLayout();
  grid.height = 340;
  try {
    tall(390, () => {
      mount(h(Page, { touch: true }));
      const main = q('.pu-librarybrowser__main')!;
      const scrolled = (to: number) => act(() => {
        main.scrollTop = to;
        main.dispatchEvent(new dom.Event('scroll'));
      });
      const kind = (i: number) => press(all('.pu-chips[aria-label="Kinds"] .pu-chips__chip')[i]!);
      scrolled(1430);
      kind(1);
      assert.equal(main.scrollTop, 190, 'another starts right under the search');
      scrolled(90);
      kind(0);
      assert.equal(main.scrollTop, 1430);
      kind(1);
      assert.equal(main.scrollTop, 190, 'the lines over the grid are not brought back');
    });
  } finally {
    undo();
    grid.height = 600;
  }
});

test('in a low sheet what is said of nothing there is seen whole as it comes: what stands over it goes as far as that takes, and a person may bring it back', () => {
  grid.height = 340;
  // 230 px are seen between the search and the foot: 93 of what stands over the grid stay, or none.
  for (const [height, at] of [[137, 97], [231, 190]] as const) {
    const undo = lowLayout(height);
    try {
      tall(390, (set) => {
        const page = (more: Props) => h(Page, { touch: true, keeps: true, more: { foot: 'Goes here', ...more } });
        const m = mount(page({}));
        const main = q('.pu-librarybrowser__main')!;
        const scrolled = (to: number) => act(() => {
          main.scrollTop = to;
          main.dispatchEvent(new dom.Event('scroll'));
        });
        const nothing = () => q('.pu-librarybrowser__nothing') !== null;
        press(chips(q('.pu-librarybrowser__groups')!)[1]!);
        assert.equal(main.scrollTop, 0);
        m.render(page({ loading: true, items: [] }));
        assert.deepEqual([nothing(), main.scrollTop], [false, 0], 'more is coming');
        m.render(page({ items: [] }));
        assert.deepEqual([nothing(), main.scrollTop], [true, at]);
        scrolled(0);
        m.render(page({ items: [] }));
        assert.equal(main.scrollTop, 0, 'drawn again it does not move under the finger');
        press(chips(q('.pu-librarybrowser__groups')!)[2]!);
        assert.equal(main.scrollTop, at, 'another group that leaves nothing');
        scrolled(180);
        press(chips(q('.pu-librarybrowser__groups')!)[3]!);
        assert.equal(main.scrollTop, Math.max(180, at), 'seen already');
        set(844);
        assert.equal(scroller().scrollTop, 0);
        main.scrollTop = 0;
        set(390);
        assert.equal(main.scrollTop, at, 'a phone turned');
        scrolled(0);
        m.render(page({ items: ITEMS, query: 'glow' }));
        assert.deepEqual([nothing(), main.scrollTop], [true, at], 'nothing found');
      });
    } finally {
      undo();
    }
  }
  grid.height = 600;
});

test('in a low sheet the grid is walked, drawn and shown under the search that stays over it', () => {
  const undo = lowLayout();
  grid.height = 340;
  try {
    tall(390, (set) => {
      mount(h(Page, { touch: true, more: { foot: 'Goes here' } }));
      const main = q('.pu-librarybrowser__main')!;
      const at = (id: string) => parseFloat(q(`[data-item="${id}"]`)!.closest<HTMLElement>('.pu-librarybrowser__row')!.style.top);
      // What is seen: 340 less the search and the foot, from 60 px under the top; the grid begins at 250.
      const seen = () => ({ from: main.scrollTop + 60 - 250, to: main.scrollTop + 60 - 250 + 230 });
      typeKey(field(), 'ArrowDown');
      for (let i = 0; i < 12; i += 1) typeKey(dom.document.activeElement!, 'ArrowDown');
      const id = dom.document.activeElement!.getAttribute('data-item')!;
      assert.equal(id, 'b25');
      assert.ok(at(id) >= seen().from && at(id) + 200 <= seen().to, `its row at ${at(id)}, seen ${JSON.stringify(seen())}`);
      act(() => {
        main.scrollTop = 60000;
        main.dispatchEvent(new dom.Event('scroll'));
      });
      const drawn = all('.pu-librarybrowser__row').map((r) => parseFloat(r.style.top)).filter((y) => y > 5000);
      assert.ok(Math.min(...drawn) <= seen().from && Math.max(...drawn) + 200 >= seen().to, `${Math.min(...drawn)} to ${Math.max(...drawn)}`);
      // Another group starts at the grid's first row, right under the search: what is over it is not brought back.
      press(chips(q('.pu-librarybrowser__groups')!)[1]!);
      assert.equal(main.scrollTop, 250 - 60);
      act(() => {
        main.scrollTop = 30;
        main.dispatchEvent(new dom.Event('scroll'));
      });
      press(chips(q('.pu-librarybrowser__groups')!)[2]!);
      assert.equal(main.scrollTop, 30, 'its first row in view already: nothing moves under the finger');
      // Turned upright it is the grid alone that scrolls, from where it was; and turned back.
      act(() => {
        main.scrollTop = 4000;
        main.dispatchEvent(new dom.Event('scroll'));
      });
      const from = seen().from;
      set(844);
      assert.equal(scroller().scrollTop, from);
      set(390);
      assert.equal(seen().from, from);
    });
  } finally {
    undo();
    grid.height = 600;
  }
});
