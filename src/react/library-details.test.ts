// LibraryBrowser's details: where a thing is from and its bookmark, all that is said of it, the application's own part
// under that and its place among the live pictures, and what can be done with it at the foot's end, each with its key.
import { dom } from './dom.test-helper.ts';
import { all, field, got, item, key, Page, q, tile, type, type Got, type Props } from './library-page.test-helper.ts';
import { cleanup, focusByKeys, hover, leave, mount, press, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { BeforeAfter } from './before-after.ts';
import type { LibraryItem, LibraryPictureState, LibraryMoreState } from './library-browser.ts';
import type { MenuItem } from './menu-lines.ts';
import { Tiles } from './tiles.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

afterEach(() => {
  cleanup();
  mock.timers.reset();
});

const GLOW: LibraryItem = { ...item(1, 'soft'), text: 'A light laid round every edge.\nIt keeps your words legible.', facts: '12 looks' };
const PLAIN: LibraryItem = item(2, 'soft');
const FORMS = [['the window', {}], ['a popover', { form: 'popover' }], ['a sheet', { touch: true }], ['a popover’s sheet', { touch: true, form: 'popover' }]] as const;

/** The page with the details of a thing open. */
function open(g: Got, more: Props = {}, id = GLOW.id, touch = false): void {
  mount(h(Page, { got: g, touch, more: { items: [GLOW, PLAIN], ...more } }));
  press(tile(id).querySelector<HTMLElement>(touch ? '.pu-librarybrowser__well' : '.pu-librarybrowser__name')!);
  assert.ok(page() !== null, 'the details are open');
}
const page = (): HTMLElement | null => q('.pu-librarybrowser__details');
const acts = (): HTMLButtonElement[] => all('.pu-librarybrowser__foot .pu-librarybrowser__detailsfoot button') as HTMLButtonElement[];
const word = (b: Element | undefined): string | null | undefined => b?.querySelector('.pu-button__word')?.textContent;
const act_ = (name: string): HTMLButtonElement => acts().find((b) => word(b) === name)!;
const mark = (): HTMLElement | null => page()!.querySelector('.pu-librarybrowser__detailshead button:last-child:not(:first-child)');

test('the page says where a thing is from, and all that is said of it: its text, else its line of about', () => {
  open(got());
  assert.equal(page()!.querySelector('.pu-librarybrowser__crumb')!.textContent, 'Boxes / Soft', 'its kind, and its group in it');
  assert.equal(page()!.querySelector('.pu-librarybrowser__text')!.textContent, GLOW.text);
  assert.equal(page()!.querySelector('.pu-librarybrowser__facts')!.textContent, '12 looks');
  press(q('.pu-librarybrowser__detailshead button')!);
  assert.equal(tile(GLOW.id).querySelector('.pu-librarybrowser__about')!.textContent, 'Box 1', 'its tile keeps the short one');
  press(tile(PLAIN.id).querySelector<HTMLElement>('.pu-librarybrowser__name')!);
  assert.equal(page()!.querySelector('.pu-librarybrowser__text')!.textContent, 'Box 2');
  cleanup();
  open(got(), { items: [{ id: 'r', kind: 'rings', name: 'Ring' }], kind: 'rings' }, 'r');
  assert.equal(page()!.querySelector('.pu-librarybrowser__crumb')!.textContent, 'Rings', 'of no group');
  assert.equal(page()!.querySelector('.pu-librarybrowser__text'), null);
});

test('its bookmark is on the page, in the window and under a finger, and B is its key there', () => {
  for (const touch of [false, true]) {
    const asked: [string, boolean][] = [];
    const Marks = (): ReactNode => {
      const [on, setOn] = useState<ReadonlySet<string>>(new Set());
      return h(Page, { got: got(), touch, more: { items: [GLOW, PLAIN], bookmarks: on, onBookmark: (id, to) => { asked.push([id, to]); setOn(new Set(to ? [id] : [])); } } });
    };
    mount(h(Marks));
    press(tile(GLOW.id).querySelector<HTMLElement>(touch ? '.pu-librarybrowser__well' : '.pu-librarybrowser__name')!);
    assert.equal(mark()?.getAttribute('aria-label'), 'Bookmark');
    press(mark()!);
    assert.deepEqual([asked, mark()?.getAttribute('aria-pressed'), mark()?.getAttribute('aria-label')], [[[GLOW.id, true]], 'true', 'Bookmarked']);
    key(page()!, 'b');
    key(page()!, 'b', { repeat: true });
    assert.deepEqual(asked, [[GLOW.id, true], [GLOW.id, false]], 'held, it is one press');
    act(() => q('.pu-librarybrowser__detailshead button')!.focus());
    key(dom.document.activeElement!, 'B');
    key(page()!, 'b', { metaKey: true });
    assert.equal(asked.length, 3, 'from anywhere on the page; with ⌘ it is another key');
    cleanup();
  }
  open(got());
  assert.equal(mark(), null, 'an application that keeps none has no sign of it');
  assert.equal(key(page()!, 'b').defaultPrevented, false);
});

test('the application’s own part stands under the words, told whether it may play and whether it is under a finger; the large picture comes first', () => {
  for (const [most, larges, mores] of [[1, true, false], [2, true, true], [0, false, false]] as const) {
    for (const touch of [false, true]) {
      const told: { large?: LibraryPictureState; more?: LibraryMoreState } = {};
      open(got(), { liveMost: most, renderDetails: (_, state) => { told.large = state; return h('i'); }, renderMore: (it, state) => { told.more = state; return h('b', { id: 'more' }, it.name); } }, GLOW.id, touch);
      assert.deepEqual([told.large!.live, told.more!.live, told.more!.touch], [larges, mores, touch], `${most} at once`);
      const last = page()!.lastElementChild!;
      assert.equal(last.querySelector('#more')?.textContent, 'Item 1', 'after everything that is said of it');
      cleanup();
    }
  }
  open(got());
  assert.equal(q('.pu-librarybrowser__more'), null);
});

test('what can be done with it stands at the foot’s end, Add last: in every form, beside the consumer’s own; back in the grid the foot is as it was', () => {
  for (const [name, { touch = false, ...form }] of FORMS as readonly (readonly [string, Props & { touch?: boolean }])[]) {
    for (const foot of [undefined, 'Goes on the frame']) {
      const g = got();
      mount(h(Page, { got: g, touch, more: { items: [GLOW], ...form, ...(foot ? { foot } : {}), actions: (it) => [{ id: 'put', label: `Put ${it.name} on “Headline”` }, { id: 'swap', label: 'Replace' }] } }));
      const before = q('.pu-librarybrowser__foot')?.textContent;
      if (!foot && name !== 'the window') assert.equal(before, undefined, `${name}: no foot over the grid, with nothing to put in it`);
      press(tile(GLOW.id).querySelector<HTMLElement>(touch ? '.pu-librarybrowser__well' : '.pu-librarybrowser__name')!);
      assert.deepEqual(acts().map(word), ['Put Item 1 on “Headline”', 'Replace', 'Add'], name);
      assert.equal(acts().at(-1)!.getAttribute('data-tone'), 'chosen');
      assert.equal(q('.pu-librarybrowser__where')?.textContent ?? '', foot ?? '', `${name}: the consumer’s own stays`);
      assert.equal(q('.pu-librarybrowser__keys'), null, 'the buttons are there in the keys’ place');
      press(q('.pu-librarybrowser__detailshead button')!);
      assert.equal(q('.pu-librarybrowser__foot')?.textContent, before, `${name}: back in the grid`);
      cleanup();
    }
  }
});

test('one of the application’s own is done by its press and by its key, wherever the keyboard is on the page; held, once', () => {
  const done: string[] = [];
  const line = (id: string, label: string, more: Partial<MenuItem> = {}): MenuItem => ({ id, label, onSelect: () => void done.push(id), ...more });
  const g = got();
  open(g, {
    onLike: () => void done.push('like'),
    renderMore: () => h('input', { id: 'name', className: 'mine' }),
    actions: () => [line('put', 'Put on', { keys: 'P' }), line('swap', 'Replace', { keys: '⌥ ↵' }), line('copy', 'Copy', { keys: '⌃ ⌘ C', otherKeys: 'Ctrl C' }), line('go', 'Take away', { danger: true, keys: '⌘ ⌫' })],
  });
  press(act_('Put on'));
  assert.deepEqual(done, ['put']);
  assert.equal(act_('Take away').getAttribute('data-tone'), 'danger');
  assert.equal(act_('Put on').getAttribute('aria-keyshortcuts'), 'P');

  dom.document.documentElement.setAttribute('data-os', 'mac');
  done.length = 0;
  key(page()!, 'p');
  key(page()!, 'p', { repeat: true });
  act(() => q('.pu-librarybrowser__detailshead button')!.focus());
  key(dom.document.activeElement!, 'p');
  assert.deepEqual(done, ['put', 'put'], 'with the keyboard on Back too');
  key(page()!, 'Enter', { altKey: true });
  key(page()!, 'Backspace', { metaKey: true });
  key(page()!, 'c', { ctrlKey: true, metaKey: true });
  assert.deepEqual(done.slice(2), ['swap', 'go', 'copy']);
  assert.deepEqual(g.added, [], 'and none of them is Add’s');
  key(page()!, 'Enter', { metaKey: true });
  assert.equal(done.at(-1), 'like', 'the browser’s own keys are still its own');

  done.length = 0;
  key(q('#name')!, 'p');
  assert.deepEqual(done, [], 'in a field of the application’s it is a letter');
  key(q('#name')!, 'p', { metaKey: true });
  assert.deepEqual(done, []);

  dom.document.documentElement.setAttribute('data-os', 'windows');
  key(page()!, 'c', { ctrlKey: true });
  key(page()!, 'Backspace', { ctrlKey: true });
  assert.deepEqual(done, ['copy', 'go'], 'as they are written there');
});

test('off, it is not done, and its reason is said of it', () => {
  const done: string[] = [];
  open(got(), { actions: () => [{ id: 'put', label: 'Put on', keys: 'P', disabled: 'Choose a layer first', onSelect: () => void done.push('put') }, { id: 'x', label: 'Swap', keys: 'S', disabled: true, onSelect: () => void done.push('swap') }] });
  const put = act_('Put on');
  press(put);
  key(page()!, 'p');
  key(page()!, 's');
  assert.deepEqual(done, []);
  assert.equal(put.getAttribute('aria-disabled'), 'true');
  assert.equal(dom.document.getElementById(put.getAttribute('aria-describedby')!)?.textContent, 'Choose a layer first');
  assert.equal(act_('Swap').disabled, true);
});

test('a second quick press on one that closes the browser presses nothing under it; a toggle may be pressed again at once', () => {
  const g = got();
  const done: string[] = [];
  const at = { clientX: 500, clientY: 700 };
  let kept = false;
  const Kept = (): ReactNode => {
    const [on, setOn] = useState(false);
    kept = on;
    return h(Page, { got: g, more: { items: [GLOW], actions: () => [{ id: 'keep', label: 'Keep', checked: on, onSelect: () => setOn(!on) }, { id: 'swap', label: 'Replace', onSelect: () => void done.push('swap') }] } });
  };
  mount(h(Kept));
  press(tile(GLOW.id).querySelector<HTMLElement>('.pu-librarybrowser__name')!);
  press(act_('Keep'), at);
  assert.deepEqual([kept, act_('Keep').getAttribute('aria-pressed')], [true, 'true']);
  press(act_('Keep'), at);
  assert.equal(kept, false);
  press(act_('Replace'), at);
  press(q('#opener')!, at);
  assert.deepEqual([done, g.pressed], [['swap'], 0]);
});

test('↵ adds and Space goes back with the keyboard on a before and after, whose arrows move its line; on a look, ↵ adds and the rest is its own', () => {
  const g = got();
  const Looks = (): ReactNode => {
    const [look, setLook] = useState('a');
    return h(Page, {
      got: g,
      stays: true,
      more: {
        items: [GLOW],
        renderDetails: (it) => h(BeforeAfter, { label: it.name, before: h('i'), after: h('b') }),
        renderMore: () => h(Tiles, { label: 'Looks', value: look, onCommit: (commit) => setLook(commit.value), items: [{ id: 'a', name: 'Near' }, { id: 'b', name: 'Far' }] }),
      },
    });
  };
  mount(h(Looks));
  press(tile(GLOW.id).querySelector<HTMLElement>('.pu-librarybrowser__name')!);
  const line = (): HTMLElement => q('.pu-librarybrowser__large [role="slider"]')!;
  act(() => line().focus());
  typeKey(line(), 'ArrowRight');
  assert.equal(line().getAttribute('aria-valuenow'), '51');
  assert.ok(page() !== null);
  typeKey(line(), 'Enter');
  assert.deepEqual(g.added, [[GLOW.id, false]]);
  key(line(), 'Enter', { shiftKey: true });
  assert.deepEqual(g.added.at(-1), [GLOW.id, true], '⇧ ↵ keeps the browser open');

  const looks = (): HTMLElement[] => all('.pu-librarybrowser__more [role="radio"]');
  act(() => looks()[0]!.focus());
  typeKey(looks()[0]!, 'Enter');
  assert.equal(g.added.length, 3);
  key(looks()[0]!, ' ');
  assert.ok(page() !== null, 'Space chooses there');

  act(() => line().focus());
  typeKey(line(), ' ');
  assert.equal(page(), null);
  same(dom.document.activeElement, tile(GLOW.id), 'back in the grid, on its tile');
});

test('alone, the details have nothing over them that narrows the grid; back, it is there again', () => {
  const over = (): number => all('.pu-librarybrowser__groups').length;
  open(got());
  assert.equal(over(), 1);
  cleanup();
  open(got(), { detailsAlone: true });
  assert.equal(over(), 0);
  press(q('.pu-librarybrowser__detailshead button')!);
  assert.equal(over(), 1);
});

test('a tile rested on tells what it does not say itself: why it is not to be had, or what it is where that is not drawn', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const rest = (id: string): string | undefined => {
    hover(tile(id));
    act(() => mock.timers.tick(400));
    const said = dom.document.querySelector('[role="tooltip"]')?.textContent;
    leave(tile(id));
    return said;
  };
  const more: Props = { items: [GLOW, PLAIN], whyNot: (it) => (it.id === PLAIN.id ? 'Only for words' : null) };
  mount(h(Page, { got: got(), more }));
  assert.deepEqual([rest(GLOW.id), rest(PLAIN.id)], [undefined, 'Item 2Only for words']);
  cleanup();
  mount(h(Page, { got: got(), more: { ...more, defaultView: 'dense' } }));
  assert.equal(rest(GLOW.id), 'Item 1Box 1');
});

test('a pointer that leaves a tile by a button of its own has left it: come to by the keyboard, the tile tells what it is', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  mount(h(Page, { got: got(), more: { items: [GLOW], defaultView: 'large', whyNot: () => 'Only for words', onBookmark() {} } }));
  const told = (): string | undefined => dom.document.querySelector('[role="tooltip"]')?.textContent ?? undefined;
  const own = tile(GLOW.id).querySelector('.pu-librarybrowser__acts button')!;
  hover(tile(GLOW.id));
  hover(own);
  act(() => mock.timers.tick(400));
  assert.notEqual(told(), 'Item 1Only for words', 'on its button, the button’s name');
  leave(own);
  act(() => mock.timers.tick(1000));
  assert.equal(told(), undefined);
  key(dom.document.body, 'ArrowRight');
  focusByKeys(tile(GLOW.id));
  act(() => mock.timers.tick(400));
  assert.equal(told(), 'Item 1Only for words');
});

test('the switch of view stands where it stood while everything is searched: at the end of the line of groups', () => {
  mount(h(Page, { got: got() }));
  const views = q('.pu-librarybrowser__bar > .pu-librarybrowser__views')!;
  type(field(), 'i');
  assert.equal(all('.pu-librarybrowser__groups').length, 0, 'a search of every kind has no groups');
  same(q('.pu-librarybrowser__bar')!.lastElementChild, views);
  assert.equal(all('.pu-librarybrowser__views').length, 1);
  cleanup();
  mount(h(Page, { got: got(), touch: true, more: { defaultQuery: 'item' } }));
  assert.equal(all('.pu-librarybrowser__bar').length, 0, 'under a finger it is in the search’s line, and an empty line is not drawn');
});

test('the switch of view has no line to itself: with no groups and no tools it is in the search’s', () => {
  mount(h(Page, { got: got() }));
  assert.equal(all('.pu-librarybrowser__bar .pu-librarybrowser__views').length, 1);
  cleanup();
  mount(h(Page, { got: got(), startKind: 'rings' }));
  assert.deepEqual([all('.pu-librarybrowser__bar').length, all('.pu-librarybrowser__head .pu-librarybrowser__views').length], [0, 1]);
});

test('an empty kind has no sign of a filter over its words where nothing is filtered', () => {
  mount(h(Page, { got: got(), more: { kinds: [{ id: 'boxes', label: 'Boxes' }], items: [] } }));
  assert.deepEqual([all('.pu-librarybrowser__nothing').length, all('.pu-librarybrowser__emptyicon').length], [1, 0]);
});
