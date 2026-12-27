// The tooltip: after a rest, at once from the keyboard, never on a touch; one wait along a row; Esc closes it and
// nothing else; placed and flipped by the window; label or description; the scope of where it was opened.
import { dom, hearEsc } from './dom.test-helper.ts';
import { fingerScreen, fire, focusByKeys, hover, leave, mount, placeAt, press, sizeAll, sizeWindow, typeKey, wait, watchListeners, cleanup } from './render.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { same } from './safe-assert.test-helper.ts';
import { act, createElement as h } from 'react';
import { typeInto } from './consumers.test-helper.ts';
import { Menu } from './menu.ts';
import { TIP_CLEARS, Tooltip, WhyTooltip } from './tooltip.ts';
import { layersOpen } from './layers.ts';

afterEach(cleanup);

const tip = () => dom.document.querySelector<HTMLElement>('[role="tooltip"]');

function row(props: Partial<Parameters<typeof Tooltip>[0]> = {}) {
  return mount(
    h(
      'div',
      null,
      h(Tooltip, { label: 'Add a keyframe', keys: 'K', more: 'Keeps this value at this moment.', delay: 30, ...props, children: h('button', { type: 'button', id: 'one' }, 'A') }),
      h(Tooltip, { label: 'Delete', delay: 30, children: h('button', { type: 'button', id: 'two' }, 'B') }),
    ),
  );
}

test('opens after its rest, and not before; closes at once when the pointer leaves', async () => {
  // The rest is the test's own timer (mocked), so a busy machine's slow loop cannot open it before the check.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const m = row({ delay: 300 });
    const one = m.find('#one')!;
    hover(one);
    same(tip(), null);
    act(() => mock.timers.tick(299));
    same(tip(), null, 'not before the rest');
    act(() => mock.timers.tick(1));
    assert.ok(tip(), 'open after the rest');
    assert.equal(tip()!.textContent, 'Add a keyframeKKeeps this value at this moment.');
    leave(one);
    same(tip(), null);
    m.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('the default rest is 350 ms', async () => {
  await wait(450); // past the warm passage of the test before
  // The rest is the test's own timer (mocked), so the "not yet" moment is exact however busy the machine is.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const m = mount(h(Tooltip, { label: 'Snap', children: h('button', { type: 'button', id: 'b' }, 'S') }));
    hover(m.find('#b')!);
    act(() => mock.timers.tick(349));
    same(tip(), null, 'not before 350 ms');
    act(() => mock.timers.tick(1));
    assert.ok(tip(), 'at 350 ms');
    m.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('never on a touch; at once on focus from the keyboard; a press on its control closes it', async () => {
  await wait(450);
  const m = row();
  const one = m.find('#one')!;
  hover(one, 'touch');
  await wait(60);
  same(tip(), null, 'a finger has no hover');
  focusByKeys(one);
  assert.ok(tip(), 'keyboard focus: at once');
  press(one);
  same(tip(), null);
  m.unmount();
});

test('moving to the next control while one shows opens the next at once', async () => {
  const m = row();
  hover(m.find('#one')!);
  await wait(50);
  assert.ok(tip());
  leave(m.find('#one')!);
  hover(m.find('#two')!);
  assert.equal(tip()?.textContent, 'Delete', 'no second wait');
  leave(m.find('#two')!);
  m.unmount();
});

test('Esc closes it and nothing else: a window Esc listener does not hear it', async () => {
  const esc = hearEsc();
  const m = row();
  const one = m.find('#one')!;
  focusByKeys(one);
  assert.ok(tip());
  typeKey(one, 'Escape');
  same(tip(), null);
  assert.equal(esc.count(), 0);
  typeKey(one, 'Escape');
  assert.equal(esc.count(), 1, 'with nothing open, Esc is the application’s');
  esc.stop();
  m.unmount();
});

test('kind description joins the control by aria-describedby while it shows; kind label is hidden', () => {
  const m = row();
  const one = m.find('#one')!;
  assert.equal(one.getAttribute('aria-describedby'), null);
  focusByKeys(one);
  assert.equal(one.getAttribute('aria-describedby'), tip()!.id);
  assert.equal(tip()!.getAttribute('aria-hidden'), null);
  m.unmount();
  const n = mount(h(Tooltip, { label: 'Undo', kind: 'label', children: h('button', { type: 'button', id: 'u', 'aria-label': 'Undo' }) }));
  focusByKeys(n.find('#u')!);
  assert.equal(tip()!.getAttribute('aria-hidden'), 'true');
  assert.equal(n.find('#u')!.getAttribute('aria-describedby'), null);
  n.unmount();
});

test('sides: right of a control at the window’s right edge flips to the left; each side is written on it', () => {
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const m = mount(h(Tooltip, { label: 'Size', side, children: h('button', { type: 'button', id: 'b' }) }));
    placeAt(m.find('#b')!, { left: 400, top: 300, width: 24, height: 24 });
    focusByKeys(m.find('#b')!);
    assert.equal(tip()!.getAttribute('data-side'), side);
    assert.ok(tip()!.hasAttribute('data-placed'));
    m.unmount();
  }
  const m = mount(h(Tooltip, { label: 'Size', side: 'right', children: h('button', { type: 'button', id: 'b' }) }));
  placeAt(m.find('#b')!, { left: dom.innerWidth - 30, top: 300, width: 24, height: 24 });
  const restore = sizeAll('pu-tooltip', 120, 23);
  focusByKeys(m.find('#b')!);
  assert.equal(tip()!.getAttribute('data-side'), 'left');
  assert.equal(tip()!.style.left, `${dom.innerWidth - 30 - 8 - 120}px`);
  restore();
  m.unmount();
});

test('it takes the theme, density, direction and language of the place its control sits in', () => {
  const m = mount(
    h('div', { 'data-theme': 'light', 'data-density': 'comfortable', dir: 'rtl', lang: 'ar' }, h(Tooltip, { label: 'Size', children: h('button', { type: 'button', id: 'b' }) })),
  );
  focusByKeys(m.find('#b')!);
  const box = tip()!;
  assert.deepEqual(
    ['data-theme', 'data-density', 'dir', 'lang'].map((name) => box.getAttribute(name)),
    ['light', 'comfortable', 'rtl', 'ar'],
  );
  m.unmount();
  const n = mount(h(Tooltip, { label: 'Size', children: h('button', { type: 'button', id: 'b' }) }));
  focusByKeys(n.find('#b')!);
  assert.equal(tip()!.getAttribute('data-theme'), null, 'nothing set where nothing is');
  n.unmount();
});

test('disabled never opens; open forces it; a scroll that moves its control closes it, one elsewhere does not', async () => {
  const m = mount(h(Tooltip, { label: 'Off', disabled: true, children: h('button', { type: 'button', id: 'b' }) }));
  focusByKeys(m.find('#b')!);
  same(tip(), null);
  m.render(h(Tooltip, { label: 'On', open: true, children: h('button', { type: 'button', id: 'b' }) }));
  assert.equal(tip()?.textContent, 'On');
  m.unmount();
  const n = row();
  placeAt(n.find('#one')!, { left: 100, top: 300, width: 24, height: 24 });
  focusByKeys(n.find('#one')!);
  tip()!.style.left = '5px';
  for (const what of [n.host, dom.document, dom]) fire(what, new dom.Event('scroll'));
  assert.equal(tip()?.style.left, '5px', 'nothing moved: it stays, and is not placed again');
  placeAt(n.find('#one')!, { left: 100, top: 298, width: 24, height: 24 });
  fire(dom, new dom.Event('scroll'));
  same(tip(), null);
  n.unmount();
});

test('a change of the window’s size closes it; on a phone the browser’s bar or its keyboard takes it along with its control', () => {
  const m = row();
  focusByKeys(m.find('#one')!);
  assert.ok(tip());
  sizeWindow(dom.innerWidth, dom.innerHeight);
  same(tip(), null);
  m.unmount();
  const off = fingerScreen();
  const sized = sizeAll('pu-tooltip', 120, 23);
  try {
    const n = row();
    const one = n.find('#one')!;
    placeAt(one, { left: 100, top: 300, width: 24, height: 24 });
    focusByKeys(one);
    assert.equal(tip()!.style.top, `${300 - 8 - 23}px`);
    placeAt(one, { left: 100, top: 180, width: 24, height: 24 });
    sizeWindow(dom.innerWidth, dom.innerHeight - 300);
    assert.equal(tip()?.style.top, `${180 - 8 - 23}px`);
    n.unmount();
  } finally {
    sized();
    off();
  }
});

test('the child keeps its own handlers and ref', () => {
  let entered = 0;
  let ref: HTMLElement | null = null;
  const m = mount(
    h(Tooltip, {
      label: 'Size',
      children: h('button', { type: 'button', id: 'b', onPointerEnter: () => (entered += 1), ref: (el: HTMLElement | null) => (ref = el) }),
    }),
  );
  hover(m.find('#b')!);
  assert.equal(entered, 1);
  same(ref, m.find('#b'));
  m.unmount();
});

test('unmounted while shown: no listener on the window or the document and no layer left behind', () => {
  const watch = watchListeners();
  const m = row();
  focusByKeys(m.find('#one')!);
  assert.equal(layersOpen(dom.document), 1);
  m.unmount();
  assert.equal(layersOpen(dom.document), 0);
  assert.equal(watch.live(), 0);
  watch.stop();
  same(tip(), null);
});

test('lines under the name, each with its keys if it has them', () => {
  const m = mount(
    h(Tooltip, { label: 'Glow', more: [{ words: 'Add a keyframe', keys: 'K' }, 'How far the light reaches.', 'Locked by the brand'], children: h('button', { type: 'button', id: 'b' }) }),
  );
  focusByKeys(m.find('#b')!);
  assert.deepEqual([...tip()!.children].map((line) => line.textContent), ['Glow', 'Add a keyframeK', 'How far the light reaches.', 'Locked by the brand']);
  assert.equal(tip()!.children[1]!.querySelector('.pu-tooltip__keys')?.textContent, 'K');
  m.unmount();
});

test('the pointer moving onto a child of its control is not a leave', async () => {
  const m = mount(h(Tooltip, { label: 'Size', delay: 0, children: h('button', { type: 'button', id: 'b' }, h('span', { id: 'inner' }, 'S')) }));
  hover(m.find('#b')!);
  await wait(20);
  assert.ok(tip());
  fire(m.find('#b')!, new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: m.find('#inner') }));
  assert.ok(tip(), 'still shown');
  leave(m.find('#b')!);
  same(tip(), null);
  m.unmount();
});

test('forced open, Esc does not close it, and it leaves the Esc to the application', () => {
  const esc = hearEsc();
  const m = mount(h(Tooltip, { label: 'Glow', open: true, children: h('button', { type: 'button', id: 'b' }) }));
  assert.ok(tip());
  typeKey(m.find('#b')!, 'Escape');
  assert.ok(tip(), 'still shown');
  assert.equal(esc.count(), 1, 'the application heard its Esc');
  esc.stop();
  m.unmount();
});

test('a fallback side in place of the side facing the one asked for', () => {
  const restore = sizeAll('pu-tooltip', 160, 40);
  const m = mount(h(Tooltip, { label: 'Glow', side: 'left', fallback: 'bottom', align: 'start', children: h('button', { type: 'button', id: 'b' }) }));
  placeAt(m.find('#b')!, { left: 20, top: 300, width: 60, height: 20 });
  focusByKeys(m.find('#b')!);
  assert.equal(tip()!.getAttribute('data-side'), 'bottom', 'no room on the left: below, not on the right');
  m.unmount();
  const n = mount(h(Tooltip, { label: 'Glow', side: 'left', fallback: 'bottom', align: 'start', children: h('button', { type: 'button', id: 'b' }) }));
  placeAt(n.find('#b')!, { left: 400, top: 300, width: 60, height: 20 });
  focusByKeys(n.find('#b')!);
  assert.equal(tip()!.getAttribute('data-side'), 'left');
  restore();
  n.unmount();
});

test('along rows on their way after a drop the next one waits as the first does, one having just shown or not', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const m = row();
    const [one, two] = [m.find('#one')!, m.find('#two')!];
    hover(one);
    act(() => mock.timers.tick(30));
    assert.ok(tip());
    leave(one);
    two.setAttribute('data-settling', '');
    hover(two);
    same(tip(), null, 'it only goes by');
    act(() => mock.timers.tick(30));
    assert.equal(tip()?.textContent, 'Delete', 'the pointer has rested on it');
    leave(two);
    two.removeAttribute('data-settling');
    hover(one);
    assert.ok(tip(), 'at once, as ever');
    m.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('what comes under a pointer that has only pressed says nothing; pointed at, it does', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const m = row();
    const [one, two] = [m.find('#one')!, m.find('#two')!];
    // As the browser tells it: a thing that moves under a pointer at rest is told of at the pointer's place.
    const told = (el: Element, type: string, clientX: number): void => {
      const event = new dom.PointerEvent(type, { bubbles: true, pointerType: 'mouse', pointerId: 1, clientX, clientY: 20, relatedTarget: type === 'pointerout' ? dom.document.body : null });
      Object.defineProperty(event, 'isTrusted', { value: true });
      fire(el, event);
    };
    told(one, 'pointerover', 30);
    act(() => mock.timers.tick(30));
    assert.ok(tip(), 'it shows, so that the next would without a wait');
    told(one, 'pointerdown', 40);
    // A window opens there: the one pressed has gone from under the pointer, and another is where it was.
    told(one, 'pointerout', 40);
    told(two, 'pointerover', 40);
    same(tip(), null);
    act(() => mock.timers.tick(1000));
    same(tip(), null, 'nor after a rest');
    told(two, 'pointerout', 60);
    told(two, 'pointerover', 40);
    act(() => mock.timers.tick(30));
    assert.equal(tip()?.textContent, 'Delete', 'left and come back to, wherever that is');
    m.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('in a bar that asks for it a tooltip over a control clears the whole bar, and stays over the control', () => {
  const restore = sizeAll('pu-tooltip', 80, 24);
  const at = (side: 'top' | 'bottom' | 'right') => {
    const m = mount(h('div', { id: 'bar', [TIP_CLEARS]: '' }, h(Tooltip, { label: 'Undo', side, children: h('button', { type: 'button', id: 'b' }) })));
    placeAt(m.find('#bar')!, { left: 300, top: 294, width: 300, height: 36 });
    placeAt(m.find('#b')!, { left: 500, top: 296, width: 40, height: 24 });
    focusByKeys(m.find('#b')!);
    const { left, top } = tip()!.style;
    m.unmount();
    return [left, top];
  };
  assert.deepEqual(at('top'), ['480px', '262px'], '8 px over the bar');
  assert.deepEqual(at('bottom'), ['480px', '338px'], '8 px under it');
  assert.deepEqual(at('right'), ['548px', '296px'], 'to the side it is the control’s own');
  restore();
});

test('gone by Esc it does not come back by itself: not as what is under the pointer is drawn anew, nor as the keyboard is given back', async () => {
  await wait(450);
  const m = row({ delay: 0 });
  const one = m.find('#one')!;
  hover(one);
  await wait(10);
  assert.ok(tip());
  typeKey(one, 'Escape');
  hover(one);
  await wait(10);
  same(tip(), null, 'the pointer is told to come to what it never left');
  leave(one);
  hover(one);
  await wait(10);
  assert.ok(tip(), 'left and come back to');
  leave(one);
  m.unmount();
  // A menu opened from the keyboard, closed by Esc: its button has the keyboard again, and says nothing.
  const n = mount(h(Tooltip, { label: 'More', children: h(Menu, { items: [{ id: 'a', label: 'Copy' }], trigger: h('button', { type: 'button', id: 'b' }) }) }));
  const button = n.find('#b')!;
  focusByKeys(button);
  act(() => button.click());
  typeKey(dom.document.activeElement!, 'Escape');
  same(dom.document.activeElement, button);
  same(tip(), null);
  n.unmount();
});

/** Two texts, each with a tooltip: a text shows the ring of the keyboard however it got the focus. */
const texts = (Tip = Tooltip) =>
  mount(h('div', null, ...['one', 'two'].map((id) => h(Tip, { key: id, label: id, delay: 0, children: h('input', { id, defaultValue: '' }) }))));

/** A press as a browser tells it: a mouse has given the focus before it is let go, a finger once it is lifted. */
const pressInto = (el: HTMLElement, pointerType = 'mouse'): void => {
  const tell = (name: string) => fire(el, new dom.PointerEvent(name, { bubbles: true, pointerType, clientX: 5, clientY: 5 }));
  tell('pointerdown');
  if (pointerType === 'touch') for (const name of ['pointerup', 'pointerout']) tell(name);
  focusByKeys(el);
  if (pointerType === 'mouse') tell('pointerup');
  fire(el, new dom.MouseEvent('click', { bubbles: true, detail: 1 }));
};

test('a text says nothing as it is pressed, nor as it is given the keyboard after ↵ or Esc in one; come to by a key, it does', async () => {
  const m = texts();
  const [one, two] = [m.find<HTMLInputElement>('#one')!, m.find<HTMLInputElement>('#two')!];
  for (const by of ['mouse', 'touch']) {
    pressInto(one, by);
    same(tip(), null, `pressed to be typed in, by ${by}`);
    typeKey(one, 'Tab');
    focusByKeys(two);
    assert.equal(tip()?.textContent, 'two');
    typeKey(two, 'Tab', { shiftKey: true });
    focusByKeys(one);
    assert.equal(tip()?.textContent, 'one', 'the press is over');
    typeKey(one, 'Tab');
    focusByKeys(two);
  }
  for (const end of ['Enter', 'Escape']) {
    await typeInto(two, `and ${end}`);
    typeKey(two, end);
    focusByKeys(one);
    same(tip(), null, `after ${end}`);
    typeKey(one, 'Tab');
    focusByKeys(two);
    assert.equal(tip()?.textContent, 'two');
  }
  m.unmount();
});

test('the first thing typed in its control sends it away, until the control is left and come back to', async () => {
  const m = texts();
  const one = m.find<HTMLInputElement>('#one')!;
  focusByKeys(one);
  assert.ok(tip());
  await typeInto(one, 'a');
  same(tip(), null);
  // (Something in the control is drawn anew under a pointer that rests there.)
  hover(one);
  await wait(10);
  same(tip(), null);
  leave(one);
  hover(one);
  await wait(10);
  assert.ok(tip());
  m.unmount();
});

test('why a control is wrong is said for as long as it has the focus: pressed, typed in, and after its ↵', async () => {
  const m = texts(WhyTooltip);
  const one = m.find<HTMLInputElement>('#one')!;
  pressInto(one);
  assert.equal(tip()?.textContent, 'one');
  await typeInto(one, 'a');
  typeKey(one, 'Enter');
  assert.equal(tip()?.textContent, 'one');
  act(() => one.blur());
  focusByKeys(one);
  assert.equal(tip()?.textContent, 'one');
  m.unmount();
});

test('a control moved by no scroll takes it along; one no longer drawn takes it away, and nothing goes on looking', () => {
  type Eye = { told(entries: { intersectionRatio: number }[]): void; ask: IntersectionObserverInit };
  const eyes = new Set<Eye>();
  const had = Object.getOwnPropertyDescriptor(dom, 'IntersectionObserver');
  const value = class {
    eye: Eye;
    constructor(told: Eye['told'], ask: IntersectionObserverInit) {
      this.eye = { told, ask };
    }
    observe = () => void eyes.add(this.eye);
    disconnect = () => void eyes.delete(this.eye);
  };
  Object.defineProperty(dom, 'IntersectionObserver', { configurable: true, writable: true, value });
  const look = (intersectionRatio: number) => act(() => [...eyes][0]!.told([{ intersectionRatio }]));
  const root = dom.document.documentElement;
  Object.defineProperty(root, 'clientWidth', { configurable: true, value: 1000 });
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: 700 });
  const sized = sizeAll('pu-tooltip', 120, 23);
  try {
    const m = row();
    const one = m.find('#one')!;
    one.getClientRects = () => [one.getBoundingClientRect()] as unknown as DOMRectList;
    placeAt(one, { left: 100.4, top: 300.4, width: 24, height: 24 });
    typeKey(one, 'Tab');
    focusByKeys(one);
    assert.equal(eyes.size, 1);
    assert.equal([...eyes][0]!.ask.rootMargin, '-300px -875px -375px -100px', 'a frame it just fills');
    look(1);
    assert.equal(tip()!.style.top, '269px');
    // Half of it is under the edge of what it scrolls in: looked at by that half.
    look(0.5);
    assert.equal([...eyes][0]!.ask.threshold, 0.5);
    look(0.5);
    placeAt(one, { left: 100.4, top: 420.4, width: 24, height: 24 });
    look(0);
    assert.equal(tip()!.style.top, '389px');
    assert.equal([...eyes][0]!.ask.rootMargin, '-420px -875px -255px -100px');
    one.getClientRects = () => [] as unknown as DOMRectList;
    placeAt(one, { left: 0, top: 0, width: 0, height: 0 });
    look(0);
    same(tip(), null);
    assert.equal(eyes.size, 0);
    m.unmount();
  } finally {
    sized();
    if (had) Object.defineProperty(dom, 'IntersectionObserver', had);
    else delete (dom as unknown as { IntersectionObserver?: unknown }).IntersectionObserver;
    for (const name of ['clientWidth', 'clientHeight']) delete (root as unknown as Record<string, unknown>)[name];
  }
});
