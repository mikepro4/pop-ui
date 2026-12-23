// Scrollbars: the script a server sends, run as a page runs it (which system, what the address asks, the page's nonce);
// taken over without a word and then gone; a page a browser drew alone. And the wheel over a strip that only scrolls
// sideways: where, how far, how it gets there, and when the turn is the page's.
import { dom, wheel } from './dom.test-helper.ts';
import { cleanup, hover, mount } from './render.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { takenOver } from './server.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { Scrollbars, type ScrollbarsProps } from './scrollbars.ts';

useTestClock();
let undo: (() => void)[] = [];
const go = (url: string) => (dom as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(url);
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  go('http://localhost/');
});

// ---------------------------------------------------------------------------------------------------- the script

const WINDOWS = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0', platform: 'Win32', userAgentData: { platform: 'Windows' }, maxTouchPoints: 0 };
const MAC = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', platform: 'MacIntel', maxTouchPoints: 0 };

/** Runs what the server sends in a page of its own, and gives the mark its <html> has then. */
function marked(navigator: object, search = '', had?: string): string | undefined {
  const page = new Map(had === undefined ? [] : [['data-os', had]]);
  const document = { documentElement: { getAttribute: (name: string) => page.get(name) ?? null, setAttribute: (name: string, value: string) => page.set(name, value) } };
  const [, script] = /<script[^>]*>(.*)<\/script>/s.exec(renderToString(h(Scrollbars)))!;
  new Function('document', 'location', 'navigator', script!)(document, { search }, navigator);
  return page.get('data-os');
}

test('the page is marked with its system as it is read, with the browser’s hints or without them', () => {
  assert.equal(marked(WINDOWS), 'windows');
  assert.equal(marked({ ...WINDOWS, userAgentData: undefined }), 'windows');
  assert.equal(marked({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0', platform: 'Linux x86_64' }), 'linux');
  assert.equal(marked(MAC), 'mac');
  assert.equal(marked({ ...MAC, maxTouchPoints: 5 }), 'ios', 'an iPad says it is a Mac');
});

test('?os= in the address shows a page as another system has it, whatever stands on it; nothing else in an address does', () => {
  assert.deepEqual(['?os=windows', '?a=1&os=linux', '?os=windows&b=2'].map((search) => marked(MAC, search)), ['windows', 'linux', 'windows']);
  assert.equal(marked(WINDOWS, '?os=mac'), 'mac');
  assert.equal(marked(MAC, '?os=windows', 'mac'), 'windows', 'a server’s own mark');
  assert.deepEqual(['?pos=windows', '?os=windowsphone', '?os=', '?os=<b>', '?q=os=windows'].map((search) => marked(MAC, search)), ['mac', 'mac', 'mac', 'mac', 'mac']);
});

test('a mark the server has written stays; a page that gives nothing to read is left as it is, and nothing is thrown', () => {
  assert.equal(marked(MAC, '', 'windows'), 'windows');
  assert.doesNotThrow(() => marked(undefined as unknown as object));
});

test('the script carries the page’s nonce, is taken over without a word, and is gone then', async () => {
  const tree = h('div', null, h(Scrollbars, { nonce: 'abc' }), 'page');
  assert.match(renderToString(tree), /<script nonce="abc">/);
  const { host, said, unmount } = await takenOver(tree);
  assert.deepEqual([said, host.querySelector('script') === null, host.textContent], [[], true, 'page']);
  unmount();
});

test('a page that a browser drew alone is marked by the part, by the address first', () => {
  mount(h(Scrollbars));
  assert.ok(dom.document.documentElement.getAttribute('data-os'));
  assert.ok(!dom.document.querySelector('script'), 'and no script is drawn that would not run');
  cleanup();
  go('http://localhost/?os=windows');
  mount(h(Scrollbars));
  assert.equal(dom.document.documentElement.getAttribute('data-os'), 'windows');
});

// ----------------------------------------------------------------------------------------------------- the wheel

type Strip = HTMLElement & { moves: ScrollToOptions[]; heard: string[] };
/** A strip 300 px wide that holds 1,000, with the pointer over it, on a page of that system. */
function strip(more: { os?: string; dir?: string; wheel?: ScrollbarsProps['wheel']; style?: object; mark?: object; inside?: ReactNode; over?: string } = {}): Strip {
  const { os = 'windows', dir, style, mark = { 'data-wheel': 'x' }, inside, over = 'mouse' } = more;
  dom.document.documentElement.setAttribute('data-os', os);
  mount(h('div', { dir }, h(Scrollbars, more.wheel === undefined ? {} : { wheel: more.wheel }), h('div', { id: 'strip', style, ...mark }, h('i', { id: 'in' }), inside)));
  const el = dom.document.getElementById('strip') as unknown as Strip;
  let left = 0;
  const [least, most] = dir === 'rtl' ? [-700, 0] : [0, 700];
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: 300 });
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: 1000 });
  Object.defineProperty(el, 'scrollLeft', { configurable: true, get: () => left, set: (to: number) => void (left = Math.min(most, Math.max(least, to))) });
  el.moves = [];
  el.scrollBy = ((move: ScrollToOptions) => void el.moves.push(move)) as typeof el.scrollBy;
  el.heard = [];
  const { addEventListener } = el;
  el.addEventListener = ((...listener: Parameters<typeof addEventListener>) => (el.heard.push(listener[0]), addEventListener.apply(el, listener))) as typeof addEventListener;
  hover(dom.document.getElementById('in')!, over);
  return el;
}
const inIt = () => dom.document.getElementById('in')!;
/** Turns the wheel over the strip, and says whether the page was kept from scrolling by it. */
const turn = (deltaY: number, more: Parameters<typeof wheel>[1] = {}, on: Element = inIt()) => wheel(on, { deltaY, ...more }).defaultPrevented;
/** The same, at that moment (ms) by the events' own clock. */
const turnAt = (at: number, deltaY: number, on: Element = inIt(), more: WheelEventInit = {}) => {
  const event = new dom.WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY, ...more });
  // happy-dom's has no keys of its own (it is no MouseEvent there).
  for (const [name, value] of Object.entries({ timeStamp: at, ...more })) Object.defineProperty(event, name, { value });
  on.dispatchEvent(event);
  return event.defaultPrevented;
};
const frames = async (n: number) => {
  for (let i = 0; i < n; i += 1) await frame();
};

test('a notch of the wheel moves the strip along by as much, gliding there, and the page stays', async () => {
  const el = strip();
  assert.ok(turn(100));
  assert.equal(el.scrollLeft, 0, 'from the next frame on');
  const seen: number[] = [];
  for (let i = 0; i < 25; i += 1) {
    await frame();
    seen.push(el.scrollLeft);
  }
  assert.ok(seen.every((left, i) => i === 0 || left >= seen[i - 1]!), 'forward all the way');
  assert.ok(seen[0]! > 20 && seen[0]! < 50, `at once under the finger: ${seen[0]}`);
  assert.ok(seen[7]! > 90, `there in an eighth of a second: ${seen[7]}`);
  assert.equal(seen.at(-1), 100);
  assert.ok(turn(-60));
  await frames(25);
  assert.equal(el.scrollLeft, 40);
});

test('notch upon notch adds up; at its end the turn is the page’s, but not before the strip has arrived', async () => {
  const el = strip();
  for (let i = 0; i < 3; i += 1) assert.ok(turn(100));
  await frames(30);
  assert.equal(el.scrollLeft, 300);
  assert.ok(turn(600));
  await frames(2);
  assert.ok(el.scrollLeft < 700);
  assert.ok(turn(100), 'still on its way');
  await frames(40);
  assert.equal(el.scrollLeft, 700);
  assert.equal(turn(100), false);
  assert.ok(turn(-100), 'and back');
});

test('at its start a turn up is the page’s; so is any over a strip with no more than its room', () => {
  const el = strip();
  assert.equal(turn(-100), false);
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: 300 });
  assert.equal(turn(100), false);
});

test('small turns, one after another (a touchpad), move it as they come', () => {
  const el = strip();
  for (let i = 0; i < 5; i += 1) assert.ok(turn(12));
  assert.equal(el.scrollLeft, 60);
});

test('a wheel that counts in lines or in pages is read in pixels', async () => {
  const el = strip();
  turn(3, { deltaMode: 1 });
  await frames(30);
  assert.equal(el.scrollLeft, 120);
  turn(1, { deltaMode: 2 });
  await frames(30);
  assert.equal(el.scrollLeft, 420);
});

test('what asks for something else is left alone: a key held, a turn that goes sideways itself, one that another part has had', () => {
  const el = strip();
  for (const held of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { deltaX: 100 }]) assert.equal(turn(100, held), false, JSON.stringify(held));
  inIt().addEventListener('wheel', (event) => event.preventDefault());
  turn(100);
  assert.equal(el.scrollLeft, 0);
});

test('a list in the strip that scrolls up and down has the turn while it can, and for as long as the wheel turns on; then the strip has it', async () => {
  const el = strip({ inside: h('div', { id: 'list', style: { overflowY: 'auto' } }, h('b', { id: 'row' })) });
  const list = dom.document.getElementById('list')!;
  for (const [name, value] of [['clientHeight', 100], ['scrollHeight', 160]] as const) Object.defineProperty(list, name, { configurable: true, value });
  const row = dom.document.getElementById('row')!;
  assert.equal(turnAt(0, 100, row), false);
  list.scrollTop = 60;
  assert.equal(turnAt(100, 100, row), false, 'the board does not set off as the list comes to its end');
  assert.ok(turnAt(300, 100, row));
  await frames(30);
  assert.equal(el.scrollLeft, 100);
  assert.equal(turnAt(400, -100, row), false, 'up again: the list first');
  list.style.overflowY = 'hidden';
  assert.ok(turnAt(600, -100, row), 'one that only holds more than it shows is no list');
});

test('a wheel that has begun on the page stays the page’s while it turns on: a strip that comes under the pointer does not take it; after a pause it does', () => {
  const el = strip();
  assert.equal(turnAt(0, 100, dom.document.body), false);
  // Each soon after the one before, whatever else is asked between them.
  for (const at of [60, 250, 449]) {
    assert.equal(turnAt(at, 100), false, `${at} ms`);
    for (const more of [{ ctrlKey: true }, { deltaX: 300 }]) assert.equal(turnAt(at, 100, inIt(), more), false);
  }
  assert.ok(turnAt(649, 100), 'a fifth of a second after');
  // It has the wheel now: what the page had before is over.
  assert.ok(turnAt(660, 100));
  assert.ok(el.heard.length === 1);
});

test('a zoom over the page, or a turn that goes sideways, is no scroll that a strip could break into: it has the next turn', () => {
  for (const more of [{ ctrlKey: true }, { deltaX: 300 }]) {
    strip();
    turnAt(0, 100, dom.document.body, more);
    assert.ok(turnAt(10, 100), JSON.stringify(more));
    cleanup();
  }
});

test('turned the other way it is a new ask: a strip just come to its end goes back at once; and once it has the wheel, it has it both ways', () => {
  const el = strip();
  el.scrollLeft = 700;
  assert.equal(turnAt(0, 100), false, 'past its end');
  assert.ok(turnAt(50, -100));
  assert.ok(turnAt(100, 100));
});

test('a turn that can no longer be prevented is of a scroll the browser has begun: the strip does not move with the page', async () => {
  const el = strip();
  turnAt(0, 100, inIt(), { cancelable: false });
  await frames(5);
  assert.equal(el.scrollLeft, 0);
});

test('right to left, a turn down goes toward the row’s end', async () => {
  const el = strip({ dir: 'rtl' });
  assert.equal(turn(-100), false);
  assert.ok(turn(100));
  await frames(30);
  assert.equal(el.scrollLeft, -100);
});

test('something else that moves the strip on its way has it: the glide is over', async () => {
  const el = strip();
  turn(300);
  await frames(2);
  el.scrollLeft = 650;
  await frames(30);
  assert.equal(el.scrollLeft, 650);
  turn(-100);
  await frames(30);
  assert.equal(el.scrollLeft, 550);
});

test('with less motion it is there at once', () => {
  const { matchMedia } = dom;
  dom.matchMedia = ((query: string) => ({ matches: /reduced-motion/.test(query), addEventListener() {}, removeEventListener() {} })) as unknown as typeof dom.matchMedia;
  undo.push(() => void (dom.matchMedia = matchMedia));
  const el = strip();
  assert.ok(turn(100));
  assert.equal(el.scrollLeft, 100);
});

test('a strip that snaps is told which way, and finds its own resting place', () => {
  const el = strip({ style: { scrollSnapType: 'x mandatory' } });
  assert.ok(turn(100));
  assert.deepEqual(el.moves, [{ left: 100, behavior: 'smooth' }]);
});

test('only where bars are classic: on a Mac, or under a finger, the wheel is nobody’s but the browser’s', () => {
  for (const os of ['mac', 'ios', 'android', 'chromeos', 'other']) {
    const { heard } = strip({ os });
    assert.deepEqual([turn(100), heard], [false, []], `${os}: nothing that a scroll would wait for`);
    cleanup();
  }
  const { heard } = strip({ os: 'linux' });
  assert.deepEqual([turn(100), heard], [true, ['wheel']]);
  dom.document.documentElement.setAttribute('data-os', 'mac');
  assert.equal(turn(100), false, 'on a page that shows one system after another');
  cleanup();
  strip({ over: 'touch' });
  assert.equal(turn(100), false);
});

test('only the strips that are marked, or that the page’s own selector finds; with false, none', () => {
  strip({ mark: {} });
  assert.equal(turn(100), false);
  cleanup();
  strip({ mark: { className: 'mine' }, wheel: '.mine' });
  assert.ok(turn(100));
  cleanup();
  strip({ wheel: false });
  assert.equal(turn(100), false);
});

test('taken away, it leaves nothing listening: not on the page, not on a strip it had met', () => {
  const heard = attachedListeners();
  undo.push(heard.stop);
  const before = heard.byType();
  const { addEventListener } = dom.document;
  const passive: unknown[] = [];
  dom.document.addEventListener = ((...args: Parameters<typeof addEventListener>) => {
    if (args[0] === 'wheel') passive.push((args[2] as AddEventListenerOptions).passive);
    return addEventListener.apply(dom.document, args);
  }) as typeof addEventListener;
  const el = strip();
  dom.document.addEventListener = addEventListener;
  assert.equal(heard.byType()['document pointerover'], (before['document pointerover'] ?? 0) + 1);
  assert.deepEqual([heard.byType()['document wheel'], passive], [1, [true]], 'on the page only what nothing waits for');
  cleanup();
  assert.deepEqual(heard.byType(), before);
  dom.document.documentElement.setAttribute('data-os', 'windows');
  dom.document.body.append(el);
  assert.equal(turn(100, {}, el), false);
  el.remove();
});

test('drawn twice by mistake, a notch is still one notch', async () => {
  dom.document.documentElement.setAttribute('data-os', 'windows');
  const el = strip();
  mount(h(Scrollbars));
  hover(inIt());
  assert.ok(turn(100));
  await frames(30);
  assert.equal(el.scrollLeft, 100);
});
