// LibraryBrowser under a finger on a tablet, and what a page says of how it opens: the window with the rail and as many
// cards in a row as fit, where a phone has the sheet; which of them is settled as it opens; the system's Back; what has the
// keyboard first; the bound of the low sheet; what stands under a kind that holds nothing; and the columns it tells of.
import { dom } from './dom.test-helper.ts';
import { act, createElement as h } from 'react';
import { afterEach, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { active, all, BOXES, field, got, item, key, Page, q, quiet, room, tile, type, watchedSizes, type Got, type Props } from './library-page.test-helper.ts';
import { pressDown, pressWhere } from './press-where.test-helper.ts';
import { cleanup, fire, mount, press, sizeWindow } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';

const [WIDTH, HEIGHT] = [dom.innerWidth, dom.innerHeight];
afterEach(() => {
  cleanup();
  quiet();
  sizeWindow(WIDTH, HEIGHT);
});

const show = (more: Props = {}, touch = true, g: Got = got()): Got => {
  mount(h(Page, { got: g, touch, more }));
  return g;
};
/** What it is drawn as. */
const drawn = (): string => (q('.pu-librarybrowser-sheet') ? 'a sheet' : q('.pu-popover') ? 'a popover' : q('.pu-librarybrowser') ? 'the window' : 'nothing');
const inRow = (): number => q('.pu-librarybrowser__row[data-row="items"]')!.querySelectorAll('[data-item]').length;
const grid = (): HTMLElement => q('.pu-librarybrowser__grid')!;

test('under a finger the browser is a sheet on a phone, upright and turned, and the window from 640 × 500 up; a popover is a sheet on both', () => {
  for (const [width, height, as] of [[390, 844, 'a sheet'], [844, 390, 'a sheet'], [639, 900, 'a sheet'], [900, 499, 'a sheet'], [640, 500, 'the window'], [834, 1194, 'the window'], [1194, 834, 'the window']] as const) {
    sizeWindow(width, height);
    show();
    assert.equal(drawn(), as, `${width} × ${height}`);
    cleanup();
    show({ form: 'popover' });
    assert.equal(drawn(), 'a sheet', `${width} × ${height}, a popover`);
    cleanup();
    show({}, false);
    assert.equal(drawn(), 'the window', `${width} × ${height}, at a desk`);
    cleanup();
  }
});

test('on a tablet it has the rail, and as many cards in a row as the room holds; a tap shows a thing’s details, with its Add under them', () => {
  sizeWindow(1194, 834);
  const g = show();
  assert.equal(all('.pu-librarybrowser__rail .pu-librarybrowser__kind').length, 2);
  assert.equal(q('.pu-chips[aria-label="Kinds"]'), null, 'no kinds as chips');
  assert.equal(inRow(), 4, `${room.width} px of cards 248 wide`);
  assert.ok(q('.pu-librarybrowser__body')!.hasAttribute('data-touch') && !q('.pu-librarybrowser__body')!.hasAttribute('data-sheet'));
  assert.ok(q('.pu-librarybrowser__head [aria-label^="Close"]'), 'its own Close: there is no sheet to have one');
  press(tile('boxes-3').querySelector('.pu-librarybrowser__well')!, { pointerType: 'touch' });
  assert.deepEqual([q('.pu-librarybrowser__details')?.getAttribute('aria-label'), g.added], ['Item 3', []]);
  press(all('.pu-librarybrowser__foot button').find((b) => b.textContent === 'Add')!, { pointerType: 'touch' });
  assert.deepEqual(g.added, [['boxes-3', false]]);
});

test('which of the two it is, is settled as it opens: a window made narrower takes away neither the browser nor what is typed; opened again, it is the other', () => {
  sizeWindow(1024, 768);
  show({ onAdd: () => undefined });
  type(field(), 'item 1');
  const before = q('.pu-librarybrowser');
  sizeWindow(507, 768);
  same(q('.pu-librarybrowser'), before);
  assert.equal(field().value, 'item 1');
  press(q('.pu-librarybrowser__head [aria-label^="Close"]')!);
  assert.equal(drawn(), 'nothing');
  press(q('#opener')!);
  assert.equal(drawn(), 'a sheet');
});

/** The system's Back, as a browser that has a watcher for it tells it: each is used once. */
function backs(t: TestContext): () => void {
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
  t.after(() => delete view.CloseWatcher);
  return () => act(() => {
    const top = watchers.findLast((w) => !w.gone);
    assert.ok(top, 'somebody listens');
    top.gone = true;
    top.onclose!();
  });
}

test('on a tablet the system’s Back closes the details, and then the window; at a desk nobody listens for it', (t) => {
  const back = backs(t);
  sizeWindow(1024, 768);
  const g = show();
  press(tile('boxes-2').querySelector('.pu-librarybrowser__well')!, { pointerType: 'touch' });
  back();
  assert.deepEqual([q('.pu-librarybrowser__details'), g.opens], [null, []]);
  same(active(), tile('boxes-2'));
  back();
  assert.deepEqual(g.opens, [false]);
  cleanup();
  show({}, false);
  assert.throws(back, /somebody listens/);
});

test('a finger beside a tablet’s window closes it by its tap, told once: not as it lands or swipes, nor held there, which brings no menu; nor does a mouse that went down in the window', () => {
  sizeWindow(1024, 768);
  const g = got();
  mount(h(Page, { got: g, touch: true, startOpen: false }));
  act(() => q('#opener')!.focus());
  press(q('#opener')!);
  const beside = q('.pu-librarybrowser')!;
  const tell = (type: string, on: Element = beside): Event => {
    const event = new dom.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 1 });
    fire(on, event);
    return event;
  };
  // A swipe is the browser's from its first pixels on, and ends in no click; nor does a hold.
  for (const goesOn of ['pointercancel', 'contextmenu']) {
    pressDown(beside, 'touch');
    const event = tell(goesOn);
    if (goesOn === 'contextmenu') assert.ok(event.defaultPrevented, 'no menu of the system’s');
    assert.deepEqual([drawn(), g.opens], ['the window', []], goesOn);
  }
  pressDown(field(), 'mouse');
  fire(beside, new dom.MouseEvent('click', { bubbles: true, detail: 1 }));
  assert.deepEqual([drawn(), g.opens], ['the window', []], 'text drawn over with a mouse, past the window’s edge');
  pressWhere(beside, 'touch');
  assert.deepEqual([drawn(), g.opens], ['nothing', [false]]);
  same(active(), q('#opener'));
});

test('as it opens the keyboard is in the search at a desk and on the grid under a finger, where the arrows walk at once; opensOn says otherwise, in every form', () => {
  sizeWindow(1024, 768);
  show({}, false);
  same(active(), field());
  cleanup();
  show();
  same(active(), grid());
  key(grid(), 'ArrowRight');
  same(active(), tile('boxes-1'));
  cleanup();
  show({ opensOn: 'search' });
  same(active(), field());
  cleanup();
  for (const form of ['window', 'popover'] as const) {
    show({ form, opensOn: 'grid' }, false);
    same(active(), grid(), `${form}, at a desk`);
    key(grid(), 'ArrowDown');
    same(active(), tile('boxes-1'), form);
    cleanup();
  }
  sizeWindow(390, 844);
  show();
  assert.ok(active()?.classList.contains('pu-sheet__title'), 'a phone’s sheet on its title');
  cleanup();
  show({ opensOn: 'search' });
  same(active(), field());
});

test('a phone’s sheet is low under 480 px of its own, or under what lowUnder says; a tablet’s window never is but over its keyboard, whatever lowUnder says', (t) => {
  const isLow = (): boolean => q('.pu-librarybrowser__body')!.hasAttribute('data-low');
  const low = (height: number, more: Props = {}): boolean => {
    sizeWindow(390, height);
    show(more);
    const is = isLow();
    cleanup();
    return is;
  };
  assert.deepEqual([low(491), low(492)], [true, false]);
  assert.deepEqual([low(411, { lowUnder: 400 }), low(412, { lowUnder: 400 }), low(700, { lowUnder: 720 })], [true, false, true]);
  sizeWindow(1024, 500);
  show({ lowUnder: 900 });
  assert.deepEqual([drawn(), isLow()], ['the window', false]);
  cleanup();

  // What a browser says of the screen's keyboard: the visual viewport is lower by it, the window as it was.
  const seen = Object.assign(new dom.EventTarget(), { height: 746, offsetTop: 0, width: 1180 });
  const had = Object.getOwnPropertyDescriptor(dom, 'visualViewport');
  Object.defineProperty(dom, 'visualViewport', { configurable: true, value: seen });
  t.after(() => (had ? Object.defineProperty(dom, 'visualViewport', had) : delete (dom as { visualViewport?: unknown }).visualViewport));
  const keyboard = (tall: number): void => act(() => {
    seen.height = 746 - tall;
    seen.dispatchEvent(new dom.Event('resize'));
  });
  sizeWindow(1180, 746);
  for (const touch of [true, false]) {
    seen.height = 746;
    show({ lowUnder: 100 }, touch);
    const typed = field();
    act(() => typed.focus());
    const said = touch ? 'under a finger' : 'at a desk';
    assert.equal(isLow(), false, said);
    keyboard(408);
    assert.deepEqual([drawn(), isLow(), all('.pu-librarybrowser__titlerow').length], ['the window', touch, 0], said);
    same(active(), typed, 'what is typed in is left as it was');
    keyboard(0);
    assert.equal(isLow(), false, said);
    same(active(), typed);
    cleanup();
  }
});

test('a kind that holds nothing shows what the page has for it, while nothing is typed and nothing of it is hidden by a choice; what is still coming is not nothing', () => {
  const asked: string[] = [];
  const emptyKind = (kind: string) => {
    asked.push(kind);
    return h('button', { id: 'first', type: 'button' }, 'Make the first');
  };
  const none = q.bind(null, '#first');
  const page = (more: Props = {}) => h(Page, { got: got(), more: { items: [], group: 'all', emptyKind, empty: () => h('button', { id: 'else', type: 'button' }, 'Look elsewhere'), ...more } });
  const m = mount(page());
  assert.ok(none()!.closest('.pu-librarybrowser__empty')!.textContent!.startsWith('Nothing here.'));
  assert.ok(asked.length && asked.every((kind) => kind === 'boxes'), asked.join());
  type(field(), 'glow');
  assert.deepEqual([none(), q('#else') !== null], [null, true], 'something is looked for');
  type(field(), '');
  assert.ok(none());
  m.render(page({ group: 'soft' }));
  assert.equal(none(), null, 'a group is chosen: the way back is to show all');
  m.render(page({ loading: true }));
  assert.equal(none(), null);
  m.render(page({ items: BOXES }));
  assert.equal(none(), null);
});

test('it tells how many tiles stand in a row as it opens, and again each time that is another, by the room or by the view', () => {
  const told: number[] = [];
  const sizes = watchedSizes();
  const { width } = room;
  try {
    const page = (more: Props = {}) => h(Page, { got: got(), more: { items: Array.from({ length: 30 }, (_, i) => item(i + 1)), onColumns: (count) => void told.push(count), ...more } });
    const m = mount(page());
    assert.deepEqual(told, [4]);
    m.render(page());
    sizes.changed();
    assert.deepEqual(told, [4], 'the same is not told again');
    room.width = 600;
    sizes.changed();
    assert.deepEqual(told, [4, 2]);
    assert.equal(inRow(), 2);
    m.render(page({ view: 'dense' }));
    assert.deepEqual(told, [4, 2, 3]);
    assert.equal(inRow(), 3);
  } finally {
    room.width = width;
    sizes.stop();
  }
});
