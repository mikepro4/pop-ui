// The sheet and the safe areas: detents controlled and not, the drag (slop, speed, ends, closing, a tap on the
// grabber), the grabber's keys, modal focus and inertness, Esc, the scrim, drive, the stack, the visual viewport.
import { dom, frame, pointer, watchWindowListeners } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, same, typeKey, wait } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState } from 'react';
import { detentHeights, settle, Sheet, useSheetStack, type Detent } from './sheet.ts';
import { SafeArea, useSafeArea, type Insets } from './safe-area.ts';
import { layersOpen } from './layers.ts';

afterEach(cleanup);

const sheet = () => dom.document.querySelector<HTMLElement>('.pu-sheet');
const grab = () => dom.document.querySelector<HTMLElement>('[data-pu-grab]');
const height = () => sheet()!.style.getPropertyValue('--pu-sheet-h');
const H = detentHeights({ viewport: dom.innerHeight, safeTop: 0, bottom: 0, modal: false, fit: dom.innerHeight });

test('the detents’ heights: from the visual viewport, under the safe top and a top bar, the picture keeping a strip', () => {
  assert.deepEqual(detentHeights({ viewport: 844, safeTop: 47, bottom: 0, modal: false, fit: 300 }), { peek: 120, half: 377, full: 633, fit: 300 });
  assert.equal(detentHeights({ viewport: 844, safeTop: 47, bottom: 0, modal: true, fit: 900 }).full, 785);
  assert.equal(detentHeights({ viewport: 844, safeTop: 47, bottom: 0, modal: true, fit: 900 }).fit, 785, 'fit is at most full');
  assert.equal(detentHeights({ viewport: 844, safeTop: 47, bottom: 83, modal: false, fit: 0 }).half, 335);
  assert.equal(detentHeights({ viewport: 844, safeTop: 0, bottom: 0, modal: false, given: { peek: 90 }, fit: 0 }).peek, 90);
});

test('a release lands on the detent nearest to where it would be 160 ms later', () => {
  const heightOf = (d: Detent | 'closed') => ({ closed: 0, peek: 120, half: 400, full: 700, fit: 300 })[d];
  const places = ['peek', 'half', 'full'] as const;
  assert.equal(settle({ height: 380, speed: 0, places, heightOf }), 'half');
  assert.equal(settle({ height: 380, speed: 2, places, heightOf }), 'full', 'a flick up goes on');
  assert.equal(settle({ height: 380, speed: -1.6, places, heightOf }), 'peek');
  assert.equal(settle({ height: 100, speed: -1, places: [...places, 'closed'], heightOf }), 'closed');
});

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

async function dragGrab(from: number, moves: number[], gap = 0) {
  const g = grab()!;
  await act(async () => pointer(g, 'pointerdown', 200, { y: from, pointerType: 'touch', pointerId: 7 }));
  for (const y of moves) {
    await act(async () => {
      pointer(g, 'pointermove', 200, { y, pointerType: 'touch', pointerId: 7 });
      await frame();
    });
    if (gap) await wait(gap);
  }
  await act(async () => pointer(g, 'pointerup', 200, { y: moves[moves.length - 1] ?? from, pointerType: 'touch', pointerId: 7, buttons: 0 }));
}

test('controlled and uncontrolled; its height written on it; onDetent on every change', () => {
  const log: string[] = [];
  const m = mount(h(Controlled, { log }));
  assert.equal(sheet()!.getAttribute('data-detent'), 'half');
  assert.equal(height(), `${H.half}px`);
  assert.equal(sheet()!.getAttribute('role'), 'region');
  assert.equal(sheet()!.getAttribute('aria-label'), 'Glow');
  typeKey(grab()!, 'ArrowUp');
  assert.equal(sheet()!.getAttribute('data-detent'), 'full');
  assert.equal(height(), `${H.full}px`);
  assert.deepEqual(log.filter((x) => x !== 'render'), ['full']);
  m.unmount();
  mount(h(Sheet, { defaultDetent: 'peek', title: 'Size', children: h('p', null, 'x') }));
  assert.equal(sheet()!.getAttribute('data-detent'), 'peek');
  typeKey(grab()!, 'ArrowUp');
  assert.equal(sheet()!.getAttribute('data-detent'), 'half');
});

test('the drag: under 8 px nothing; a slow drag lands nearest; a flick goes on; a tap on the grabber goes up one', async () => {
  const log: string[] = [];
  mount(h(Controlled, { log }));
  await dragGrab(500, [503, 505]);
  assert.equal(sheet()!.getAttribute('data-detent'), 'full', 'under the slop it was a tap: up one');
  await dragGrab(200, [300, 400, 500], 150);
  assert.equal(sheet()!.getAttribute('data-detent'), 'half', 'a slow drag of 300 px from full lands on half');
  await dragGrab(500, [480, 420, 300]);
  assert.equal(sheet()!.getAttribute('data-detent'), 'full', 'a quick flick up goes on to full');
  assert.deepEqual(log.filter((x) => x !== 'render'), ['full', 'half', 'full']);
});

test('while dragged it follows exactly, gives at a quarter past the ends, and drives the picture without a render', async () => {
  const log: string[] = [];
  mount(h(Controlled, { log, drive: true }));
  const picture = dom.document.getElementById('picture')!;
  assert.equal(picture.style.getPropertyValue('--pu-sheet-under'), `${H.half}px`);
  const g = grab()!;
  await act(async () => pointer(g, 'pointerdown', 200, { y: 400, pointerType: 'touch', pointerId: 7 }));
  const before = log.length;
  for (const y of [380, 350, 300]) {
    await act(async () => {
      pointer(g, 'pointermove', 200, { y, pointerType: 'touch', pointerId: 7 });
      await frame();
    });
  }
  assert.equal(log.length, before, 'no render while it moves');
  assert.ok(sheet()!.hasAttribute('data-dragging'));
  assert.equal(height(), `${H.half + 100}px`);
  assert.equal(picture.style.getPropertyValue('--pu-sheet-under'), `${H.half + 100}px`);
  await act(async () => {
    pointer(g, 'pointermove', 200, { y: 400 - (H.full - H.half) - 100, pointerType: 'touch', pointerId: 7 });
    await frame();
  });
  assert.equal(height(), `${H.full + 25}px`, 'a quarter past the top');
  await act(async () => pointer(g, 'pointercancel', 200, { y: 0, pointerType: 'touch', pointerId: 7 }));
  assert.equal(height(), `${H.half}px`, 'a cancel puts it back');
  assert.ok(!sheet()!.hasAttribute('data-dragging'));
});

test('below its lowest detent it closes only when closable', async () => {
  const log: string[] = [];
  const m = mount(h(Controlled, { log, start: 'peek' }));
  await dragGrab(600, [650, 700, 760], 150);
  assert.equal(sheet()!.getAttribute('data-detent'), 'peek');
  m.unmount();
  mount(h(Controlled, { log, start: 'peek', closable: true }));
  await dragGrab(600, [650, 700, 760], 150);
  same(sheet(), null, 'closed');
});

test('the grabber is a slider through the detents, said by name', () => {
  mount(h(Controlled, { log: [] }));
  const g = grab()!;
  assert.equal(g.getAttribute('role'), 'slider');
  assert.equal(g.getAttribute('aria-label'), 'Resize the sheet');
  assert.equal(g.getAttribute('aria-valuetext'), 'half');
  typeKey(g, 'ArrowDown');
  assert.equal(g.getAttribute('aria-valuetext'), 'peek');
  typeKey(g, 'ArrowDown');
  assert.equal(g.getAttribute('aria-valuetext'), 'peek', 'not closable: it stays');
});

test('Esc lowers a sheet that is not modal to its lowest detent', () => {
  mount(h(Controlled, { log: [], start: 'full' }));
  typeKey(dom.document.getElementById('field')!, 'Escape');
  assert.equal(sheet()!.getAttribute('data-detent'), 'peek');
});

test('modal: a dialog, focus moved in and held over an inert page; Esc closes and gives focus back; the scrim closes', () => {
  function Opened() {
    const [d, setD] = useState<Detent | 'closed'>('closed');
    return h(
      'div',
      null,
      h('button', { type: 'button', id: 'opener', onClick: () => setD('fit') }, 'open'),
      h(Sheet, { modal: true, closable: true, detents: ['fit'], title: 'Size', detent: d, onDetent: setD, children: h('input', { id: 'field' }) }),
    );
  }
  const n = mount(h(Opened));
  const o = dom.document.getElementById('opener')!;
  same(sheet(), null);
  act(() => o.focus());
  press(o);
  assert.equal(sheet()!.getAttribute('role'), 'dialog');
  assert.equal(sheet()!.getAttribute('aria-modal'), 'true');
  same(dom.document.activeElement, dom.document.getElementById('field'));
  assert.ok(n.host.hasAttribute('inert'));
  typeKey(dom.document.getElementById('field')!, 'Escape');
  same(sheet(), null);
  same(dom.document.activeElement, o);
  assert.ok(!n.host.hasAttribute('inert'));
  press(o);
  fire(dom.document.querySelector('.pu-sheet__scrim')!, new dom.MouseEvent('click', { bubbles: true }));
  same(sheet(), null);
});

test('the head: Done lowers it, Back calls back, both named', () => {
  let backs = 0;
  mount(h(Sheet, { defaultDetent: 'half', title: 'Glow', onBack: () => (backs += 1), children: h('p') }));
  press(dom.document.querySelector('.pu-sheet__back')!);
  assert.equal(backs, 1);
  assert.equal(dom.document.querySelector('.pu-sheet__back')!.getAttribute('aria-label'), 'Back');
  assert.equal(dom.document.querySelector('.pu-sheet__done')!.textContent, 'Done');
  press(dom.document.querySelector('.pu-sheet__done')!);
  assert.equal(sheet()!.getAttribute('data-detent'), 'peek');
});

test('the stack: push drills in with Back in the head, pop comes back', () => {
  function Rows() {
    const stack = useSheetStack();
    return h('button', { type: 'button', id: 'drill', onClick: () => stack.push({ id: 'colour', title: 'Colour', body: h('p', { id: 'inside' }, 'hue') }) }, 'Colour');
  }
  const root = { id: 'values', title: 'Glow', body: h(Rows) };
  mount(h(Sheet, { defaultDetent: 'full', children: h(Sheet.Stack, { root }) }));
  assert.equal(dom.document.querySelector('.pu-sheet__title')!.textContent, 'Glow');
  same(dom.document.querySelector('.pu-sheet__back'), null);
  press(dom.document.getElementById('drill')!);
  assert.equal(dom.document.querySelector('.pu-sheet__title')!.textContent, 'Colour');
  assert.ok(dom.document.getElementById('inside'));
  assert.equal(dom.document.querySelector('.pu-sheet__page')!.getAttribute('data-moving'), 'in');
  press(dom.document.querySelector('.pu-sheet__back')!);
  assert.equal(dom.document.querySelector('.pu-sheet__title')!.textContent, 'Glow');
  assert.ok(dom.document.getElementById('drill'));
});

test('render: peek, half, full and fit, modal and not, turned', () => {
  for (const detent of ['peek', 'half', 'full', 'fit'] as const)
    for (const modal of [false, true]) {
      const m = mount(h(Sheet, { detent, detents: ['peek', 'half', 'full', 'fit'], modal, title: 'Glow', children: h('p', null, 'rows') }));
      assert.equal(sheet()!.getAttribute('data-detent'), detent);
      assert.equal(sheet()!.getAttribute('role'), modal ? 'dialog' : 'region');
      m.unmount();
    }
  mount(h(Sheet, { side: true, title: 'Glow', children: h('p') }));
  assert.equal(sheet()!.getAttribute('data-side'), 'end');
  same(grab(), null, 'no grabber at the side');
});

function fakeViewport(height: number, offsetTop = 0) {
  const target = new dom.EventTarget() as EventTarget & { height: number; offsetTop: number; width: number };
  target.height = height;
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

test('safe areas: the device’s insets measured; the keyboard and the visual viewport written on <html>', () => {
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

test('with the keyboard up the detents are counted from the visual viewport, so they hold above it', () => {
  const vv = fakeViewport(844);
  mount(h(Sheet, { defaultDetent: 'half', children: h('input') }));
  assert.equal(height(), `${detentHeights({ viewport: 844, safeTop: 0, bottom: 0, modal: false, fit: 844 }).half}px`);
  vv.set(400);
  assert.equal(height(), `${detentHeights({ viewport: 400, safeTop: 0, bottom: 0, modal: false, fit: 400 }).half}px`);
  cleanup();
  vv.stop();
});

test('a server and the first render agree: zeros, no measured values', async () => {
  const { renderToString } = await import('react-dom/server');
  let seen: Insets | null = null;
  function Probe() {
    seen = useSafeArea();
    return h(SafeArea, { edges: ['bottom'], children: 'x' });
  }
  const html = renderToString(h(Probe));
  assert.equal(html, '<div class="pu-safe-area" data-pu-safe="bottom">x</div>');
  assert.deepEqual(seen, { top: 0, right: 0, bottom: 0, left: 0, keyboard: 0, height: 0 });
});

test('unmounted mid-drag, modal and open: no listener, no layer, no inert left', async () => {
  const watch = watchWindowListeners();
  const m = mount(h(Sheet, { modal: true, closable: true, defaultDetent: 'half', title: 'Glow', children: h('input') }));
  await act(async () => pointer(grab()!, 'pointerdown', 200, { y: 400, pointerType: 'touch', pointerId: 9 }));
  await act(async () => {
    pointer(grab()!, 'pointermove', 200, { y: 300, pointerType: 'touch', pointerId: 9 });
    await frame();
  });
  assert.equal(layersOpen(dom.document), 1);
  m.unmount();
  assert.equal(layersOpen(dom.document), 0);
  assert.equal(dom.document.querySelectorAll('[inert]').length, 0);
  assert.equal(watch.live(), 0);
  watch.stop();
});
