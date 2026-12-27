// The sheet and the safe areas: the detents' heights and a release's landing, controlled and uncontrolled, the drag
// (slop, ends, closing, a tap on the grabber, drive without a render), the grabber's keys, Esc, modal focus and
// inertness, the scrim, the system's Back, the head and the stack, the scope it is opened in, the visual viewport and
// the insets, a server's markup, and nothing left behind: no listener at rest, nothing in the body after it closes.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, sizeAll, typeKey, watchListeners } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { afterEach, test } from 'node:test';

import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState } from 'react';
import { detentHeights, landing, MODAL_GAP, PEEK, Sheet, useSheetStack, type Detent } from './sheet.ts';
import { SafeArea, useSafeArea, type Insets } from './safe-area.ts';
import { layersOpen } from './layers.ts';

useTestClock();

afterEach(cleanup);

const sheet = () => dom.document.querySelector<HTMLElement>('.pu-sheet');
const grab = () => dom.document.querySelector<HTMLElement>('.pu-sheet__grab');
const strip = () => dom.document.querySelector<HTMLElement>('.pu-sheet__strip');
const head = () => dom.document.querySelector<HTMLElement>('.pu-sheet__head');
const height = () => sheet()?.style.getPropertyValue('--pu-sheet-h') ?? '';
const said = (log: string[]) => log.filter((x) => x !== 'render');
const H = detentHeights({ viewport: dom.innerHeight, safeTop: 0, safeBottom: 0, bottom: 0, modal: false, fit: dom.innerHeight });

/** Less motion asked for: a closing sheet leaves at once (the tests need not wait out its close). */
function stillMotion(): () => void {
  const before = dom.matchMedia;
  (dom as unknown as { matchMedia: unknown }).matchMedia = (query: string) =>
    ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  return () => {
    (dom as unknown as { matchMedia: unknown }).matchMedia = before;
  };
}

function Controlled(props: { start?: Detent | 'closed'; log: string[]; closable?: boolean; drive?: boolean }) {
  const [detent, setDetent] = useState<Detent | 'closed'>(props.start ?? 'half');
  const picture = useRef<HTMLDivElement | null>(null);
  props.log.push('render');
  return h(
    'div',
    null,
    h('div', { id: 'picture', ref: picture }),
    h(Sheet, {
      title: 'Glow',
      detent,
      onDetent: (d: Detent | 'closed') => {
        props.log.push(d);
        setDetent(d);
      },
      ...(props.closable ? { closable: true } : {}),
      ...(props.drive ? { drive: picture } : {}),
      children: h('input', { id: 'field' }),
    }),
  );
}

/** A finger on `on` at y = from, moved through `moves`, one frame each, and lifted. */
async function drag(on: Element, from: number, moves: number[], lift = true) {
  await act(async () => pointer(on, 'pointerdown', 200, { y: from, pointerType: 'touch', pointerId: 7 }));
  for (const y of moves) {
    await act(async () => {
      pointer(on, 'pointermove', 200, { y, pointerType: 'touch', pointerId: 7 });
      await frame();
    });
  }
  if (lift) await act(async () => pointer(on, 'pointerup', 200, { y: moves[moves.length - 1] ?? from, pointerType: 'touch', pointerId: 7, buttons: 0 }));
}

test('the detents’ heights: from the visual viewport, under the safe top and a top bar, the peek over the home strip', () => {
  assert.deepEqual(detentHeights({ viewport: 844, safeTop: 47, safeBottom: 34, bottom: 0, modal: false, fit: 300 }), { peek: PEEK + 34, half: 377, full: 633, fit: 300 });
  const modal = detentHeights({ viewport: 844, safeTop: 47, safeBottom: 34, bottom: 0, modal: true, fit: 900 });
  assert.equal(modal.full, 844 - 47 - MODAL_GAP, 'modal: all but 12 px');
  assert.equal(modal.fit, modal.full, 'fit is at most full');
  assert.equal(detentHeights({ viewport: 844, safeTop: 47, safeBottom: 0, bottom: 83, modal: false, fit: 0 }).half, 335, 'above a tab bar');
  assert.equal(detentHeights({ viewport: 844, safeTop: 0, safeBottom: 0, bottom: 0, modal: false, given: { peek: 90 }, fit: 0 }).peek, 90);
});

test('a release lands on the place nearest to where it would be 160 ms later; closed is a place only when closable', () => {
  const heights: Record<string, number> = { closed: 0, peek: 154, half: 377, full: 633 };
  const heightOf = (d: string) => heights[d] ?? 0;
  const places = ['peek', 'half', 'full'] as const;
  assert.equal(landing({ height: 380, speed: 0, places, heightOf }), 'half');
  assert.equal(landing({ height: 380, speed: 2, places, heightOf }), 'full', 'a flick up goes on');
  assert.equal(landing({ height: 380, speed: -1.6, places, heightOf }), 'peek');
  assert.equal(landing({ height: 100, speed: -1, places, heightOf }), 'peek', 'not closable: the lowest holds');
  assert.equal(landing({ height: 100, speed: -1, places: [...places, 'closed'], heightOf }), 'closed');
});

test('controlled and uncontrolled; its height written on it; onDetent on every change', () => {
  const log: string[] = [];
  mount(h(Controlled, { log }));
  assert.equal(height(), `${H.half}px`);
  assert.equal(sheet()?.getAttribute('data-detent'), 'half');
  typeKey(grab()!, 'ArrowUp');
  assert.deepEqual(log.filter((x) => x !== 'render'), ['full']);
  assert.equal(height(), `${H.full}px`);
  cleanup();
  mount(h(Sheet, { defaultDetent: 'peek', children: 'x' }));
  assert.equal(sheet()?.getAttribute('data-detent'), 'peek');
  typeKey(grab()!, 'ArrowUp');
  assert.equal(sheet()?.getAttribute('data-detent'), 'half', 'uncontrolled: it keeps its own');
});

test('the drag: under 8 px nothing; a slow drag lands nearest; a tap on the grabber goes up one, and from the top to half', async () => {
  const log: string[] = [];
  mount(h(Controlled, { log }));
  await drag(head()!, 400, [404, 405]);
  assert.deepEqual(log.filter((x) => x !== 'render'), [], 'under the slop: nothing');
  await drag(grab()!, 400, [380, 300, 160]);
  await wait(120);
  await act(async () => pointer(grab()!, 'pointerup', 200, { y: 160, pointerType: 'touch', pointerId: 7, buttons: 0 }));
  assert.equal(said(log).at(-1), 'full', 'dragged up and rested: the nearest');
  log.length = 0;
  await act(async () => {
    pointer(grab()!, 'pointerdown', 200, { y: 300, pointerType: 'touch', pointerId: 7 });
    pointer(grab()!, 'pointerup', 200, { y: 300, pointerType: 'touch', pointerId: 7, buttons: 0 });
  });
  assert.deepEqual(log.filter((x) => x !== 'render'), ['half'], 'a tap at the top goes back to half');
});

test('the strip beside the grabber is dragged as the grabber is, and a tap there is none: Done stands under it', async () => {
  const log: string[] = [];
  mount(h(Controlled, { log }));
  await act(async () => {
    pointer(strip()!, 'pointerdown', 340, { y: 300, pointerType: 'touch', pointerId: 7 });
    pointer(strip()!, 'pointerup', 340, { y: 300, pointerType: 'touch', pointerId: 7, buttons: 0 });
  });
  assert.deepEqual(said(log), [], 'a tap: nothing');
  await drag(strip()!, 400, [380, 300, 160]);
  await wait(120);
  await act(async () => pointer(strip()!, 'pointerup', 200, { y: 160, pointerType: 'touch', pointerId: 7, buttons: 0 }));
  assert.equal(said(log).at(-1), 'full', 'a drag: the sheet goes with it');
});

test('dragged, it follows exactly, gives at a quarter past the top, and drives the picture without a render', async () => {
  const log: string[] = [];
  mount(h(Controlled, { log, drive: true }));
  const picture = dom.document.getElementById('picture')!;
  assert.equal(picture.style.getPropertyValue('--pu-sheet-under'), `${H.half}px`);
  const renders = log.length;
  await drag(grab()!, 500, [480, 400], false);
  assert.equal(height(), `${H.half + 100}px`);
  assert.ok(sheet()?.hasAttribute('data-dragging'));
  assert.equal(picture.style.getPropertyValue('--pu-sheet-under'), `${H.half + 100}px`);
  assert.equal(log.length, renders, 'no render while it moves');
  await act(async () => {
    pointer(grab()!, 'pointermove', 200, { y: 500 - (H.full - H.half) - 100, pointerType: 'touch', pointerId: 7 });
    await frame();
  });
  assert.equal(height(), `${H.full + 25}px`, 'a quarter of the travel past the top');
  await act(async () => pointer(grab()!, 'pointercancel', 200, { pointerType: 'touch', pointerId: 7 }));
  assert.equal(height(), `${H.half}px`, 'a cancel puts it back');
  assert.ok(!sheet()?.hasAttribute('data-dragging'));
});

test('pulled below its lowest detent it closes only when closable; a drag back to where it was still says so', async () => {
  const log: string[] = [];
  mount(h(Controlled, { log, start: 'peek' }));
  await drag(grab()!, 600, [620, 700, 760]);
  assert.equal(said(log).at(-1), 'peek', 'not closable: back to the lowest, and onDetent hears it');
  cleanup();
  const log2: string[] = [];
  mount(h(Controlled, { log: log2, start: 'peek', closable: true }));
  await drag(grab()!, 600, [620, 700, 760]);
  assert.equal(said(log2).at(-1), 'closed');
});

test('a drag in the body: below full it moves the sheet; at full a scrolled list, or a push up, is the browser’s', async () => {
  const log: string[] = [];
  mount(h(Controlled, { log }));
  const body = () => dom.document.querySelector<HTMLElement>('.pu-sheet__body')!;
  await drag(body(), 500, [480, 300]);
  assert.equal(said(log).at(-1), 'full');
  log.length = 0;
  body().scrollTop = 40;
  await drag(body(), 300, [320, 400]);
  assert.deepEqual(log.filter((x) => x !== 'render'), [], 'a scrolled list keeps the drag');
  body().scrollTop = 0;
  await drag(body(), 400, [380, 300]);
  assert.deepEqual(log.filter((x) => x !== 'render'), [], 'up at full scrolls the list');
  await drag(body(), 300, [320, 450], false);
  await wait(120);
  await act(async () => pointer(body(), 'pointerup', 200, { y: 450, pointerType: 'touch', pointerId: 7, buttons: 0 }));
  assert.equal(said(log).at(-1), 'half', 'at the top of the list a pull down moves the sheet');
});

test('a pull down in a list inside a scrolled one is still a scroll; in a box that only a script can move it is the sheet’s', async () => {
  const log: string[] = [];
  mount(h(Sheet, { detent: 'full', onDetent: (d) => void log.push(d), title: 'Glow', children: h('div', { id: 'outer' }, h('div', { id: 'inner' }, h('p', { id: 'line' }, 'A line of it'))) }));
  const [outer, inner, line] = ['outer', 'inner', 'line'].map((id) => dom.document.getElementById(id)!) as [HTMLElement, HTMLElement, HTMLElement];
  outer.scrollTop = 40;
  await drag(line, 300, [320, 500]);
  assert.deepEqual(log, [], 'the outer list’s');
  outer.scrollTop = 0;
  inner.scrollTop = 40;
  inner.style.overflowY = 'hidden';
  await drag(line, 300, [320, 500]);
  assert.equal(log.length, 1);
});

test('a swipe over a line of the body that scrolls sideways is that line’s, however far the finger drops on its way; a pull down is the sheet’s, however far it slants, and stays so wherever the finger goes then', async () => {
  mount(h(Sheet, { detent: 'full', title: 'Glow', children: h('div', { id: 'chips' }, h('button', { id: 'chip' }, 'Soft')) }));
  const chip = dom.document.getElementById('chip')!;
  /** The browser's own move of the finger, by so much from where it went down: whether the sheet took it. */
  const moved = (on: Element, x: number, y: number): boolean => {
    const move = new dom.Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(move, 'touches', { value: [{ clientX: 200 + x, clientY: 300 + y }] });
    act(() => void on.dispatchEvent(move));
    return move.defaultPrevented;
  };
  const cancel = (on: Element) => act(async () => pointer(on, 'pointercancel', 200, { pointerType: 'touch', pointerId: 7 }));
  const taken = async (x: number, y: number): Promise<boolean> => {
    await act(async () => pointer(chip, 'pointerdown', 200, { y: 300, pointerType: 'touch', pointerId: 7 }));
    const it = moved(chip, x, y);
    await cancel(chip);
    return it;
  };
  for (const [x, y] of [[-30, 0], [-30, 1], [-30, 5], [-150, 80], [30, 12], [-30, -5]] as const) assert.equal(await taken(x, y), false, `${x}, ${y}`);
  for (const [x, y] of [[0, 1], [5, 30], [-5, 30], [90, 200]] as const) assert.equal(await taken(x, y), true, `${x}, ${y}`);
  for (const on of [chip, head()!]) {
    await drag(on, 300, [320, 330], false);
    assert.ok(sheet()!.hasAttribute('data-dragging'));
    assert.ok(moved(on, 90, 30), 'dragged, and then across');
    assert.ok(moved(on, 90, -5), 'and up again');
    await cancel(on);
    assert.ok(!moved(on, 0, 30), 'let go');
  }
});

test('a list with a scroll of its own in the body: scrolled, a pull down is its scroll, and its touch is not taken; from its top the pull is the sheet’s', async () => {
  const log: string[] = [];
  mount(h(Sheet, { detent: 'full', onDetent: (d) => void log.push(d), title: 'Glow', children: h('div', { id: 'list' }, h('p', { id: 'line' }, 'A line of it')) }));
  const list = dom.document.getElementById('list')!;
  const line = dom.document.getElementById('line')!;
  /** The browser's own move of the finger from y = 300 to 330: whether the sheet took it. */
  const taken = (): boolean => {
    const move = new dom.Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(move, 'touches', { value: [{ clientX: 200, clientY: 330 }] });
    act(() => void line.dispatchEvent(move));
    return move.defaultPrevented;
  };
  list.scrollTop = 40;
  await act(async () => pointer(line, 'pointerdown', 200, { y: 300, pointerType: 'touch', pointerId: 7 }));
  assert.equal(taken(), false, 'the list scrolls back');
  await act(async () => pointer(line, 'pointercancel', 200, { pointerType: 'touch', pointerId: 7 }));
  await drag(line, 300, [320, 500]);
  assert.deepEqual(log, [], 'and the sheet stays');
  assert.equal(height(), `${H.full}px`);
  list.scrollTop = 0;
  await act(async () => pointer(line, 'pointerdown', 200, { y: 300, pointerType: 'touch', pointerId: 7 }));
  assert.equal(taken(), true, 'at its top there is nothing to scroll back');
  await act(async () => pointer(line, 'pointercancel', 200, { pointerType: 'touch', pointerId: 7 }));
  await drag(line, 300, [320, 500], false);
  await wait(120);
  await act(async () => pointer(line, 'pointerup', 200, { y: 500, pointerType: 'touch', pointerId: 7, buttons: 0 }));
  assert.equal(log.at(-1), 'half');
});

test('the grabber is a slider through the detents, said by name, stepped by ↑ and ↓', () => {
  mount(h(Sheet, { defaultDetent: 'half', closable: true, children: 'x' }));
  const g = grab()!;
  assert.equal(g.getAttribute('role'), 'slider');
  assert.equal(g.getAttribute('aria-label'), 'Resize the sheet');
  assert.equal(g.getAttribute('aria-valuetext'), 'half');
  assert.equal(g.getAttribute('aria-orientation'), 'vertical');
  typeKey(g, 'ArrowDown');
  assert.equal(grab()?.getAttribute('aria-valuetext'), 'peek');
  typeKey(grab()!, 'ArrowDown');
  assert.equal(sheet()?.getAttribute('data-detent'), null, 'from the lowest, closable: closed');
});

test('Esc lowers a sheet that is not modal to its lowest detent, and from there is left to the page', () => {
  let heard = 0;
  const listen = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) heard += 1;
  };
  dom.addEventListener('keydown', listen);
  mount(h(Sheet, { defaultDetent: 'full', children: h('button', { id: 'b' }, 'b') }));
  typeKey(dom.document.body, 'Escape');
  assert.equal(sheet()?.getAttribute('data-detent'), 'peek');
  assert.equal(heard, 0);
  typeKey(dom.document.body, 'Escape');
  assert.equal(sheet()?.getAttribute('data-detent'), 'peek');
  assert.equal(heard, 1, 'at its lowest it does not keep Esc');
  dom.removeEventListener('keydown', listen);
});

test('modal: a dialog; focus moves in and is held over an inert page; Esc closes and gives focus back; so does the scrim', async () => {
  const restore = stillMotion();
  function Page() {
    const [open, setOpen] = useState(false);
    return h(
      'div',
      { id: 'page' },
      h('button', { id: 'opener', onClick: () => setOpen(true) }, 'Open'),
      h(Sheet, {
        modal: true,
        closable: true,
        title: 'Glow',
        detent: open ? 'half' : 'closed',
        onDetent: (d: Detent | 'closed') => setOpen(d !== 'closed'),
        children: [h('input', { key: 'a', id: 'first' }), h('button', { key: 'b', id: 'last' }, 'Last')],
      }),
    );
  }
  mount(h(Page));
  const opener = dom.document.getElementById('opener')!;
  act(() => opener.focus());
  fire(opener, new dom.MouseEvent('click', { bubbles: true }));
  const s = sheet()!;
  assert.equal(s.getAttribute('role'), 'dialog');
  assert.equal(s.getAttribute('aria-modal'), 'true');
  assert.equal(s.getAttribute('aria-labelledby') === null ? s.getAttribute('aria-label') : null, 'Glow', 'named by its title');
  assert.equal(dom.document.activeElement?.id, 'first', 'its first control');
  assert.ok(dom.document.getElementById('page')?.closest('[inert]'), 'the page is inert');
  assert.equal(layersOpen(dom.document), 1);
  // ⇥ from the last control comes round to the first one (the grabber, then the head's Done, then the body's).
  const done = dom.document.querySelector<HTMLElement>('.pu-sheet__done')!;
  act(() => dom.document.getElementById('last')!.focus());
  typeKey(dom.document.getElementById('last')!, 'Tab');
  assert.equal(dom.document.activeElement?.className, 'pu-sheet__grab', 'held inside');
  same(done.closest('.pu-sheet'), s);
  typeKey(dom.document.activeElement!, 'Escape');
  await wait(5);
  assert.equal(layersOpen(dom.document), 0);
  assert.equal(dom.document.querySelectorAll('[inert]').length, 0, 'the page is given back');
  assert.equal(dom.document.activeElement?.id, 'opener', 'focus back to what opened it');
  assert.ok(sheet() === null, 'gone once closed');
  fire(opener, new dom.MouseEvent('click', { bubbles: true }));
  const scrim = dom.document.querySelector<HTMLElement>('.pu-sheet__scrim')!;
  const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  fire(scrim, down);
  assert.ok(down.defaultPrevented, 'a press on the scrim moves no focus');
  fire(scrim, new dom.MouseEvent('click', { bubbles: true }));
  await wait(5);
  assert.ok(sheet() === null, 'the scrim closes it');
  assert.equal(dom.document.activeElement?.id, 'opener');
  restore();
});

test('two modal sheets: Esc closes the top one only, even after the lower one renders with new callbacks', async () => {
  const restore = stillMotion();
  const closed: string[] = [];
  function Two(props: { n: number }) {
    return h(
      'div',
      null,
      h(Sheet, { modal: true, closable: true, title: 'Lower', defaultDetent: 'half', onDetent: (d: string) => closed.push(`lower ${d} ${props.n}`), children: h('input') }),
      h(Sheet, { modal: true, closable: true, title: 'Upper', defaultDetent: 'fit', detents: ['fit'], onDetent: (d: string) => closed.push(`upper ${d}`), children: h('input') }),
    );
  }
  const m = mount(h(Two, { n: 1 }));
  m.render(h(Two, { n: 2 }));
  typeKey(dom.document.activeElement ?? dom.document.body, 'Escape');
  assert.deepEqual(closed, ['upper closed']);
  restore();
});

test('the system’s Back: a close watcher where there is one closes the sheet, and is let go', async () => {
  const restore = stillMotion();
  const made: { onclose: (() => void) | null; destroyed: boolean }[] = [];
  class Watcher {
    onclose: (() => void) | null = null;
    destroyed = false;
    constructor() {
      made.push(this);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher = Watcher;
  const m = mount(h(Sheet, { modal: true, closable: true, defaultDetent: 'half', title: 'Glow', children: h('input') }));
  assert.equal(made.length, 1);
  act(() => made[0]?.onclose?.());
  await wait(5);
  assert.ok(sheet() === null, 'Back closed it');
  assert.equal(made[0]?.destroyed, true);
  m.unmount();
  delete (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher;
  restore();
});

test('the head: Done lowers it, Back calls back, both named; peek keeps the grabber', () => {
  let backs = 0;
  mount(h(Sheet, { defaultDetent: 'full', title: 'Glow', onBack: () => (backs += 1), children: 'x' }));
  const back = dom.document.querySelector<HTMLElement>('.pu-sheet__back')!;
  assert.equal(back.getAttribute('aria-label'), 'Back');
  fire(back, new dom.MouseEvent('click', { bubbles: true }));
  assert.equal(backs, 1);
  const done = dom.document.querySelector<HTMLElement>('.pu-sheet__done')!;
  assert.equal(done.textContent, 'Done');
  fire(done, new dom.MouseEvent('click', { bubbles: true }));
  assert.equal(sheet()?.getAttribute('data-detent'), 'peek', 'not closable: Done lowers it');
  assert.ok(grab(), 'the grabber at peek');
});

test('the stack: push drills in with Back in the head, pop comes back', () => {
  function Rows() {
    const stack = useSheetStack();
    return h('button', { id: 'more', onClick: () => stack.push({ id: 'deep', title: 'Spread', body: h('p', { id: 'deep-body' }, 'deep') }) }, `depth ${stack.depth}`);
  }
  mount(h(Sheet, { defaultDetent: 'full', children: h(Sheet.Stack, { root: { id: 'root', title: 'Glow', body: h(Rows) } }) }));
  assert.equal(dom.document.querySelector('.pu-sheet__title')?.textContent, 'Glow');
  assert.ok(dom.document.querySelector('.pu-sheet__back') === null, 'no Back at the root');
  fire(dom.document.getElementById('more')!, new dom.MouseEvent('click', { bubbles: true }));
  assert.equal(dom.document.querySelector('.pu-sheet__title')?.textContent, 'Spread');
  assert.equal(dom.document.querySelector('.pu-sheet__page')?.getAttribute('data-moving'), 'in');
  fire(dom.document.querySelector('.pu-sheet__back')!, new dom.MouseEvent('click', { bubbles: true }));
  assert.equal(dom.document.querySelector('.pu-sheet__title')?.textContent, 'Glow');
  assert.equal(dom.document.querySelector('.pu-sheet__page')?.getAttribute('data-moving'), 'out');
});

test('render: peek, half, full and fit (its content measured), modal and not, turned', () => {
  for (const d of ['peek', 'half', 'full'] as const) {
    mount(h(Sheet, { defaultDetent: d, title: 'Glow', children: 'x' }));
    assert.equal(sheet()?.getAttribute('data-detent'), d);
    assert.equal(height(), `${H[d]}px`, d);
    assert.equal(sheet()?.getAttribute('role'), 'region');
    cleanup();
  }
  const undo = sizeAll('pu-sheet__inner', 300, 200);
  mount(h(Sheet, { modal: true, detents: ['fit'], defaultDetent: 'fit', title: 'Glow', children: 'x' }));
  assert.equal(height(), `${200 + 16 + 44 + 8 + 8}px`, 'fit: its content, the grabber, the head and the padding');
  assert.ok(sheet()?.hasAttribute('data-modal'));
  assert.ok(dom.document.querySelector('.pu-sheet__scrim'));
  cleanup();
  undo();
  mount(h(Sheet, { side: true, title: 'Glow', children: h('p') }));
  assert.equal(sheet()?.getAttribute('data-side'), 'end');
  same(grab(), null, 'turned: no grabber');
});

test('a fitted sheet rises at its own height, the home strip in it: no other is ever written on it, the second time neither', async () => {
  const undo = sizeAll('pu-sheet__inner', 300, 200);
  const strip = fakeInsets(0, 34);
  const written: string[] = [];
  const proto = dom.CSSStyleDeclaration.prototype as unknown as { setProperty(name: string, value: string): void };
  const { setProperty } = proto;
  proto.setProperty = function (name: string, value: string) {
    if (name === '--pu-sheet-h') written.push(value);
    setProperty.call(this, name, value);
  };
  // As focus moves in, the sheet is laid out: the height it has then is the one it would move from.
  const laid: string[] = [];
  const onFocus = () => void laid.push(sheet()?.hasAttribute('data-unmeasured') ? 'its content’s' : height());
  const tree = (detent: 'fit' | 'closed') => h(Sheet, { modal: true, detents: ['fit'], detent, onDetent() {}, title: 'Glow', children: h('button', { onFocus }, 'x') });
  const m = mount(tree('fit'));
  assert.deepEqual([...new Set(written)], [`${200 + 16 + 44 + 8 + 8 + 34}px`]);
  assert.deepEqual(laid, ['its content’s']);
  assert.equal(sheet()!.hasAttribute('data-unmeasured'), false, 'and its own from then on');
  m.render(tree('closed'));
  await wait(400);
  same(sheet(), null);
  undo();
  const now = sizeAll('pu-sheet__inner', 300, 90);
  written.length = 0;
  m.render(tree('fit'));
  assert.deepEqual([...new Set(written)], [`${90 + 16 + 44 + 8 + 8 + 34}px`], 'what it holds is measured anew');
  proto.setProperty = setProperty;
  strip();
  now();
});

test('drawn at the end of the body with the theme, density, direction and language of where it stands, and kept', () => {
  const m = mount(h('div', { id: 'region', 'data-theme': 'light', 'data-density': 'touch', dir: 'rtl', lang: 'he' }, h(Sheet, { defaultDetent: 'half', children: 'x' })));
  const layer = dom.document.querySelector<HTMLElement>('.pu-sheet-layer')!;
  assert.ok(!m.host.contains(layer), 'outside the region');
  assert.equal(layer.getAttribute('data-theme'), 'light');
  assert.equal(layer.getAttribute('data-density'), 'touch');
  assert.equal(layer.getAttribute('dir'), 'rtl');
  assert.equal(layer.getAttribute('lang'), 'he');
});

test('closed, it listens to nothing; 200 opens and closes leave nothing in the body', async () => {
  const restore = stillMotion();
  const watch = watchListeners();
  const kids = dom.document.body.children.length;
  function Toggle(props: { open: boolean }) {
    return h(Sheet, { modal: true, closable: true, title: 'Glow', detent: props.open ? 'half' : 'closed', children: h('input') });
  }
  const m = mount(h(Toggle, { open: false }));
  const atRest = watch.live();
  assert.equal(atRest, 0, 'no listener while closed');
  for (let i = 0; i < 200; i += 1) {
    m.render(h(Toggle, { open: true }));
    m.render(h(Toggle, { open: false }));
  }
  await wait(10);
  assert.equal(watch.live(), 0, 'every listener taken away');
  assert.equal(dom.document.body.children.length, kids + 1, 'only the mounted host is left');
  assert.equal(dom.document.querySelectorAll('.pu-sheet, .pu-sheet-layer, [data-pu-safe-probe]').length, 0);
  assert.equal(dom.document.querySelectorAll('[inert]').length, 0);
  assert.equal(layersOpen(dom.document), 0);
  m.unmount();
  watch.stop();
  restore();
});

function fakeViewport(heightPx: number, offsetTop = 0) {
  const target = new dom.EventTarget() as EventTarget & { height: number; offsetTop: number; width: number };
  target.height = heightPx;
  target.offsetTop = offsetTop;
  target.width = dom.innerWidth;
  Object.defineProperty(dom, 'visualViewport', { configurable: true, value: target });
  return {
    set(next: number) {
      target.height = next;
      act(() => {
        target.dispatchEvent(new dom.Event('resize'));
      });
    },
    stop() {
      Object.defineProperty(dom, 'visualViewport', { configurable: true, value: undefined });
    },
  };
}

function fakeInsets(top: number, bottom: number): () => void {
  const before = dom.getComputedStyle;
  (dom as unknown as { getComputedStyle: typeof before }).getComputedStyle = ((el: Element) => {
    const real = before.call(dom, el);
    if (!(el as HTMLElement).hasAttribute?.('data-pu-safe-probe')) return real;
    return { paddingTop: `${top}px`, paddingRight: '0px', paddingBottom: `${bottom}px`, paddingLeft: '0px' } as CSSStyleDeclaration;
  }) as typeof before;
  return () => {
    (dom as unknown as { getComputedStyle: typeof before }).getComputedStyle = before;
  };
}

test('safe areas: insets of 47 and 34 measured; a visual viewport of 400 over 844 is a keyboard of 444, written on <html>', () => {
  const vv = fakeViewport(dom.innerHeight);
  const restore = fakeInsets(47, 34);
  let seen: Insets | null = null;
  function Probe() {
    seen = useSafeArea();
    return h(SafeArea, { edges: ['top', 'bottom'], keyboard: true, children: h('input', { className: 'pu-type-field' }) });
  }
  const m = mount(h(Probe));
  assert.deepEqual(seen, { top: 47, right: 0, bottom: 34, left: 0, keyboard: 0, height: dom.innerHeight });
  const box = m.host.querySelector('.pu-safe-area')!;
  assert.equal(box.getAttribute('data-pu-safe'), 'top bottom');
  assert.equal(box.getAttribute('data-keyboard'), 'true');
  const probe = dom.document.querySelector<HTMLElement>('[data-pu-safe-probe]')!;
  assert.match(probe.style.cssText, /var\(--pu-safe-top/, 'the probe measures the token a page may set');
  vv.set(dom.innerHeight - 444);
  assert.equal(dom.document.documentElement.style.getPropertyValue('--pu-keyboard'), '444px');
  assert.equal(dom.document.documentElement.style.getPropertyValue('--pu-viewport-h'), `${dom.innerHeight - 444}px`);
  assert.equal((seen as Insets | null)?.keyboard, 444);
  m.unmount();
  assert.equal(dom.document.documentElement.style.getPropertyValue('--pu-keyboard'), '', 'taken away when nothing listens');
  assert.equal(dom.document.querySelectorAll('[data-pu-safe-probe]').length, 0);
  restore();
  vv.stop();
});

test('with the keyboard up the detents are counted from the visual viewport, and a focused field is kept in view', () => {
  const vv = fakeViewport(844);
  let scrolled = 0;
  const before = dom.HTMLElement.prototype.scrollIntoView;
  dom.HTMLElement.prototype.scrollIntoView = function () {
    scrolled += 1;
  };
  mount(h(Sheet, { defaultDetent: 'half', children: h('input', { id: 'field' }) }));
  assert.equal(height(), `${detentHeights({ viewport: 844, safeTop: 0, safeBottom: 0, bottom: 0, modal: false, fit: 844 }).half}px`);
  act(() => dom.document.getElementById('field')!.focus());
  vv.set(400);
  assert.equal(height(), `${detentHeights({ viewport: 400, safeTop: 0, safeBottom: 0, bottom: 0, modal: false, fit: 400 }).half}px`, 'the detent holds');
  assert.equal(sheet()?.getAttribute('data-detent'), 'half');
  assert.ok(scrolled > 0, 'the field is brought into view');
  // Its height then moves to the new room over its transition: once that ends, the field is brought into view again.
  const once = scrolled;
  act(() => {
    const moved = new dom.Event('transitionend') as Event & { propertyName?: string };
    Object.defineProperty(moved, 'propertyName', { value: 'height' });
    sheet()!.dispatchEvent(moved);
  });
  assert.equal(scrolled, once + 1, 'again after the height moved');
  dom.HTMLElement.prototype.scrollIntoView = before;
  cleanup();
  vv.stop();
});

test('a server and the first render agree: zeros, nothing measured, a sheet draws only its place', async () => {
  const { renderToString } = await import('react-dom/server');
  let seen: Insets | null = null;
  function Probe() {
    seen = useSafeArea();
    return h(SafeArea, { edges: ['bottom'], children: 'x' });
  }
  assert.equal(renderToString(h(Probe)), '<div class="pu-safe-area" data-pu-safe="bottom">x</div>');
  assert.deepEqual(seen, { top: 0, right: 0, bottom: 0, left: 0, keyboard: 0, height: 0 });
  assert.equal(renderToString(h(Sheet, { defaultDetent: 'half', title: 'Glow', children: 'x' })), '<span hidden="" data-pu-sheet-home=""></span>');
});

test('unmounted mid-drag, modal and open: no listener, no layer, no inert left', async () => {
  const watch = watchListeners();
  const m = mount(h(Sheet, { modal: true, closable: true, defaultDetent: 'half', title: 'Glow', children: h('input') }));
  await drag(grab()!, 400, [300], false);
  assert.equal(layersOpen(dom.document), 1);
  m.unmount();
  assert.equal(layersOpen(dom.document), 0);
  assert.equal(dom.document.querySelectorAll('[inert]').length, 0);
  assert.equal(watch.live(), 0);
  watch.stop();
});

test('a modal sheet with no scrim leaves the page as it is, and a press beside it still closes it', async () => {
  const log: string[] = [];
  mount(h(Sheet, { title: 'Light', modal: true, scrim: false, detent: 'half', onDetent: (d) => void log.push(d), children: 'x' }));
  const beside = dom.document.querySelector<HTMLElement>('.pu-sheet__scrim')!;
  assert.equal(beside.hasAttribute('data-clear'), true);
  await act(async () => beside.click());
  assert.deepEqual(log, ['closed']);
});
