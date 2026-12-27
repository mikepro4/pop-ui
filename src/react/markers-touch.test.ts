// Markers and the span that loops under a finger, which reaches farther than what it touches is wide: a tap is of the
// nearest thing, a drag takes what is chosen, or a grip, and on anything else it is the playhead's; a hold opens the menu
// a right click does; and what a browser makes of a tap afterwards takes the keyboard nowhere.
import { dom, key, pointer } from './dom.test-helper.ts';
import { wait } from './clock.test-helper.ts';
import { cleanup } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { down, focused, FPS, laid, mark, move, open, PPS, said, stood, strike, tap, up, xAt, type Given, type Page } from './markers.test-helper.ts';

let relay: (() => void) | null = null;
afterEach(() => {
  relay?.();
  relay = null;
  cleanup();
});

const touch = { pointerType: 'touch' };
/** Below the ruler, 28 px tall here, and still within a finger's reach of it. */
const UNDER = { ...touch, y: 40 };
const last = <T>(list: readonly T[]): T => list.at(-1)!;
const scope = (page: ReactNode): ReactNode => h('div', { 'data-density': 'touch' }, page);
/** A page under a finger, with everything on its ruler laid out. */
async function phone(given: Given = {}): Promise<Page> {
  relay = laid();
  const p = open({ wrap: scope, ...given });
  await wait(5);
  return p;
}
const ruler = (p: Page): HTMLElement => p.m.find('.pu-timeline__ruler')!;
const lane = (p: Page): HTMLElement => p.m.find('[data-pu-lane="opacity"]')!;
const chosen = (p: Page): string[] => p.m.all('.pu-markers__flag[data-chosen], .pu-workarea[data-chosen]').map((el) => el.dataset.puMarker ?? 'loop');
const sheet = (p: Page): boolean => p.m.find('.pu-sheet .pu-markerpopover') !== null;
const words = (): string[] => [...dom.document.querySelectorAll('.pu-sheetmenu__word')].map((el) => el.textContent!);
/** The browser's own touch move, which comes after the pointer's: whether the page is kept from scrolling with it. */
const kept = (el: Element, x: number, y: number): boolean => {
  const event = new dom.Event('touchmove', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { value: [{ clientX: x, clientY: y }] });
  el.dispatchEvent(event);
  return event.defaultPrevented;
};
const drag = async (el: Element, from: number, to: number, more: object = touch): Promise<void> => {
  await down(el, from, more);
  await move((from + to) / 2, more);
  await move(to, more);
  await up(to, more);
};

test('a tap chooses a flag and brings the playhead to it; a tap on the one that is chosen opens its sheet', async () => {
  const p = await phone({ markers: [mark('a', 1, { name: 'Lands' }), mark('b', 2.5)] });
  const rings: unknown[] = [];
  const focus = p.tab('a').focus;
  p.tab('a').focus = function (this: HTMLElement, options?: FocusOptions) {
    rings.push((options as { focusVisible?: boolean }).focusVisible);
    focus.call(this, options);
  };
  await tap(p.tab('a'), xAt(1) + 6, touch);
  assert.deepEqual(rings, [false], 'and no ring for a hand, though nothing had the focus before');
  assert.deepEqual(chosen(p), ['a']);
  assert.deepEqual(p.told.times, [[1, 'jump']]);
  assert.equal(focused(), 'a');
  assert.ok(!sheet(p));
  // Its name stands beside the playhead's flag now; a finger on the name opens it.
  await wait(520);
  assert.deepEqual(words(), [], 'a finger that has lifted holds nothing: no menu comes of it');
  await tap(p.tab('a'), xAt(1) + 34, touch);
  assert.ok(sheet(p));
  assert.equal(p.told.times.length, 1, 'and moves nothing');
  assert.equal(p.told.markers.length + p.told.inputs.length, 0);
});

test('two quick taps in one place open the flag that was there: the playhead that came to it is not what the second one is of', async () => {
  const p = await phone({ markers: [mark('a', 1, { name: 'Lands' }), mark('b', 2.5)], timeline: { defaultZoom: 2 } });
  const zoom = (): number => parseFloat(p.m.find('.pu-timeline__sheet')!.style.getPropertyValue('--pu-timeline-pps'));
  const was = zoom();
  await tap(p.tab('a'), xAt(1) + 6, touch);
  await tap(p.m.find('.pu-timeline__flag')!, xAt(1) + 8, touch);
  assert.ok(sheet(p));
  assert.equal(p.told.times.length, 1);
  assert.ok(was > 0 && zoom() === was, 'nor a double tap of the lanes, which would fit them');
  p.m.unmount();
  // Two taps on two flags are one on each, however near each other they are.
  const q = await phone({ markers: [mark('a', 1), mark('b', 1.1)] });
  await tap(q.tab('a'), xAt(1) + 3, touch);
  await tap(q.tab('b'), xAt(1.1) + 24, touch);
  assert.deepEqual(chosen(q), ['b']);
  assert.ok(!sheet(q));
});

test('after a tap the mouse events a browser makes of it take the focus nowhere: it stays on the flag, or in the sheet that opened', async () => {
  const lift = (el: Element, cancelable: boolean): Event => {
    const event = new dom.Event('touchend', { bubbles: true, cancelable });
    el.dispatchEvent(event);
    return event;
  };
  const click = (el: Element): Event => {
    const event = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    el.dispatchEvent(event);
    return event;
  };
  const p = await phone({ markers: [mark('a', 1), mark('b', 2.5)] });
  await tap(p.tab('a'), xAt(1) + 6, touch);
  await act(async () => assert.ok(lift(p.tab('a'), true).defaultPrevented, 'stopped at its source'));
  // Where the browser lets nothing be stopped, the click is, and the focus put back.
  await tap(p.tab('b'), xAt(2.5) + 6, touch);
  await act(async () => {
    lift(p.tab('b'), false);
    (dom.document.activeElement as HTMLElement).blur();
    assert.ok(click(p.m.find('.pu-timeline__flag')!).defaultPrevented);
  });
  assert.equal(focused(), 'b');
  assert.equal(p.told.times.length, 2);
  await wait(520);
  await tap(p.tab('b'), xAt(2.5) + 34, touch);
  assert.ok(sheet(p));
  await act(async () => {
    lift(p.tab('b'), false);
    click(p.tab('b'));
  });
  await wait(20);
  assert.ok(sheet(p), 'the click does not fall on what is behind it');
  assert.ok(dom.document.activeElement!.closest('.pu-sheet'));
});

test('a drag moves only the flag that is chosen, with its time in the loupe; from any other it scrubs the playhead', async () => {
  const p = await phone({ markers: [mark('a', 1), mark('b', 2.5)], time: 0, props: { snap: false } });
  await drag(p.tab('a'), xAt(1) + 6, xAt(1.5) + 6);
  assert.equal(p.told.markers.length + p.told.inputs.length, 0);
  assert.deepEqual(p.told.times.map(([, how]) => how), ['scrub']);
  assert.deepEqual(chosen(p), [], 'and chooses nothing');

  await tap(p.tab('b'), xAt(2.5) + 6, touch);
  p.set({ time: 0 });
  await down(p.tab('b'), xAt(2.5) + 6, touch);
  await move(xAt(2.5) + 6 + 5, touch);
  assert.equal(p.told.inputs.length, 0, 'eight pixels of slop');
  await move(xAt(2.5) + 6 + PPS / 2, touch);
  const loupe = p.m.find('.pu-timeline__loupe')!;
  assert.ok(!loupe.hidden);
  assert.equal(loupe.textContent, '3.00 s');
  await up(xAt(2.5) + 6 + PPS / 2, touch);
  assert.ok(loupe.hidden);
  assert.deepEqual(p.told.markers.map((c) => [c.label, c.value.map((m) => m.t)]), [['Move marker', [1, 3]]]);
  assert.equal(said(), 'Move marker, 3.00 seconds');
});

test('of flags whose targets overlap a tap is of the nearest, and of the playhead’s own flag when that is it: then the press is the ruler’s', async () => {
  const p = await phone({ markers: [mark('a', 1), mark('b', 1.125), mark('c', 3)], time: 3.9 });
  // Two marks, 23 px apart: each has 44 px to the touch, and the one drawn last lies over the other's.
  await tap(p.tab('b'), xAt(1) + 11, touch);
  assert.deepEqual(chosen(p), ['a']);
  p.set({ time: 3.9 });
  await tap(p.tab('a'), xAt(1.125) - 4, touch);
  assert.deepEqual(chosen(p), ['b']);
  assert.deepEqual(p.told.times, [[1, 'jump'], [1.125, 'jump']]);
  // The playhead 12 px before c, whose target reaches under its flag.
  p.set({ time: 3 - 12 / PPS });
  await wait(520);
  await tap(p.m.find('.pu-timeline__flag')!, xAt(3) - 4, touch);
  assert.equal(last(p.told.times)[1], 'scrub');
  assert.deepEqual(chosen(p), []);
  // Where it lies on a name the finger is on it, and not on the name under it, however near the middle of that is.
  p.set({ time: 3, markers: [mark('c', 3, { name: 'Lands' })] });
  await wait(520);
  await tap(p.m.find('.pu-timeline__flag')!, xAt(3) + 14, touch);
  assert.equal(last(p.told.times)[1], 'scrub');
  assert.deepEqual(chosen(p), []);
  assert.equal(p.told.markers.length, 0);
});

test('where a name lies over another’s grip, a tap is of the one the finger is on: the name above, the grip at the ruler’s foot', async () => {
  const p = await phone({ markers: [mark('a', 1, { long: 1.05 }), mark('b', 2, { name: 'The end card' })], time: 3.9 });
  const grip = xAt(2.05) + 2.5;
  await tap(p.tab('b'), grip, { ...touch, y: 9 });
  assert.deepEqual(chosen(p), ['b']);
  p.set({ time: 3.9 });
  await wait(520);
  await tap(p.end('a'), grip, { ...touch, y: 22 });
  assert.deepEqual(chosen(p), ['a']);
  // On neither, under the ruler or over the grip beside the name, it is the nearer one, as ever.
  p.set({ time: 3.9 });
  await wait(520);
  await tap(lane(p), xAt(2) + 30, UNDER);
  assert.deepEqual(chosen(p), ['b']);
  p.set({ time: 3.9, markers: [mark('a', 1, { long: 0.95 }), mark('b', 2)] });
  await wait(520);
  await tap(ruler(p), xAt(1.95) + 2.5, { ...touch, y: 9 });
  assert.deepEqual(chosen(p), ['a']);
});

test('a grip of the loop is taken as it is, within 28 px of it; one under a name is still in reach: a tap is of the name, a drag of the grip', async () => {
  const p = await phone({ area: { from: 1, to: 2 }, props: { snap: false } });
  // Eleven pixels to the left of a grip 6 px wide.
  await drag(ruler(p), xAt(1) - 3 - 11, xAt(0.5) - 3 - 11);
  assert.deepEqual(p.told.areas.map((c) => [c.label, c.value]), [['Loop start', { from: 0.5, to: 2 }]]);
  await drag(ruler(p), xAt(2) + 3 + 11, xAt(2.5) + 3 + 11);
  assert.deepEqual(last(p.told.areas).value, { from: 0.5, to: 2.5 });
  // Farther off, it is the ruler's.
  await drag(ruler(p), xAt(2.5) + 3 + 30, xAt(3) + 33);
  assert.equal(p.told.areas.length, 2);
  assert.equal(p.told.times.length, 1);
  p.m.unmount();

  const q = await phone({ area: { from: 1, to: 2 }, markers: [mark('a', 2, { name: 'Lands' })], props: { snap: false } });
  await drag(q.tab('a'), xAt(2) + 8, xAt(2.5) + 8);
  assert.deepEqual(q.told.areas.map((c) => c.value), [{ from: 1, to: 2.5 }]);
  assert.equal(q.told.markers.length, 0, 'the name over it was not chosen');
  q.set({ area: { from: 1, to: 2 } });
  await tap(q.tab('a'), xAt(2) + 8, touch);
  assert.deepEqual(chosen(q), ['a']);
  // Chosen, the name is the nearer of the two.
  q.set({ time: 0 });
  await stood();
  await drag(q.tab('a'), xAt(2) + 8, xAt(3) + 8);
  assert.deepEqual(q.told.markers.map((c) => c.value[0]!.t), [3]);
});

test('the whole loop goes with a finger by its foot, once a tap there or on a grip has chosen it; the rest of the band is the ruler’s, chosen or not', async () => {
  const p = await phone({ area: { from: 1, to: 3 }, props: { snap: false } });
  const foot = p.loop('area');
  await drag(foot, xAt(2), xAt(2.5));
  assert.equal(p.told.areas.length, 0);
  assert.deepEqual(p.told.times.map(([, how]) => how), ['scrub']);
  p.set({ time: 2 });
  await tap(foot, xAt(2), touch);
  assert.deepEqual(chosen(p), [], 'under the playhead’s own flag the press is the ruler’s');
  p.set({ time: 0 });
  // The tap brings the playhead, whose flag then stands over that very place: a drag from there is the loop's all the same.
  await tap(foot, xAt(2), touch);
  assert.deepEqual([chosen(p), last(p.told.times)], [['loop'], [2, 'scrub']]);
  await drag(foot, xAt(2), xAt(2.5));
  assert.deepEqual(p.told.areas.map((c) => [c.label, c.value]), [['Move the loop range', { from: 1.5, to: 3.5 }]]);
  // Near an end it is that end's, and under a name the name's.
  await drag(foot, xAt(3.5) - 10, xAt(3.25) - 10);
  assert.deepEqual([last(p.told.areas).label, last(p.told.areas).value], ['Loop end', { from: 1.5, to: 3.25 }]);
  await tap(p.loop('from'), xAt(1.5) - 3, touch);
  assert.deepEqual([chosen(p), last(p.told.times)[0]], [['loop'], 1.5]);
  const areas = p.told.areas.length;
  await drag(ruler(p), xAt(2), xAt(2.5));
  assert.equal(p.told.areas.length, areas, 'over its foot a finger scrubs, from the loop’s start too');
  assert.equal(last(p.told.times)[1], 'scrub');
  assert.deepEqual(chosen(p), [], 'and lets go of it, as a press on the ruler does');
  p.set({ markers: [mark('a', 2.5)], time: 0 });
  await tap(foot, xAt(2.5) + 6, touch);
  assert.deepEqual(chosen(p), ['a']);
});

test('where a tap has brought the playhead to a marker its flag is that marker’s, all of it: the finger that chose it moves it, or opens it', async () => {
  const p = await phone({ markers: [mark('a', 1), mark('b', 2.5)], time: 0, props: { snap: false } });
  const pill = p.m.find('.pu-timeline__flag')!;
  await tap(p.tab('b'), xAt(2.5) + 6, touch);
  await wait(520);
  await drag(pill, xAt(2.5) - 10, xAt(3) - 10);
  assert.deepEqual(p.told.markers.map((c) => c.value[1]!.t), [3]);
  assert.equal(p.told.times.length, 1, 'the playhead stays');
  // The marker has left it: it is the playhead's own again.
  await drag(pill, xAt(2.5), xAt(2));
  assert.deepEqual([p.told.markers.length, last(p.told.times)[1], chosen(p)], [1, 'scrub', []]);
  // A slow second tap in one place is a second tap.
  p.set({ time: 0 });
  await tap(p.tab('a'), xAt(1) + 6, touch);
  await wait(520);
  await tap(pill, xAt(1) + 6, touch);
  assert.ok(sheet(p));
});

test('a finger reaches a flag from under the ruler too, over a lane with nothing on it: only then is the page kept from scrolling', async () => {
  const p = await phone({ markers: [mark('a', 2.5), mark('k', 1)], props: { snap: false } });
  const x = xAt(2.5) + 6;
  await down(lane(p), x, UNDER);
  assert.ok(!kept(lane(p), x + 3, 40), 'nothing chosen: a drag there scrolls, from its first move');
  await move(x + 20, UNDER);
  assert.ok(!kept(lane(p), x + 20, 40));
  await up(x + 20, UNDER);
  await tap(lane(p), x, UNDER);
  assert.deepEqual(chosen(p), ['a']);
  p.set({ time: 0 });
  await wait(520);
  await down(lane(p), x, UNDER);
  assert.ok(!kept(lane(p), x, 40), 'which way it goes is not known yet');
  assert.ok(kept(lane(p), x + 3, 41), 'some browsers settle whose a finger is by its first move, before a drag begins: it goes along');
  await move(xAt(3) + 6, UNDER);
  assert.ok(kept(lane(p), xAt(3) + 6, 40), 'a drag there moves it');
  await move(xAt(3) + 6, { ...touch, y: 240 });
  assert.ok(kept(lane(p), xAt(3) + 6, 240), 'and goes on moving it, wherever the finger strays');
  await up(xAt(3) + 6, UNDER);
  assert.deepEqual(p.told.markers.map((c) => c.value[0]!.t), [3]);
  assert.equal(p.told.times.length, 1);
  assert.ok(!kept(lane(p), xAt(3) + 60, 40), 'once it is over nothing is kept');
  // One that is not chosen: a finger that sets out from there is the page's, and scrubs nothing. Nor where the browser
  // gives the press to the flag, for the finger is under the ruler all the same.
  for (const from of [lane(p), p.tab('k')]) {
    await drag(from, xAt(1) + 6, xAt(1.5) + 6, UNDER);
    assert.deepEqual([p.told.times.length, p.told.scrubs.length, p.told.markers.length], [1, 0, 1]);
  }
  // Seventeen pixels under it, and on a key, a finger is the lane's.
  await tap(p.tab('k'), xAt(1) + 6, touch);
  p.set({ time: 0 });
  await wait(520);
  for (const [el, y] of [[lane(p), 45], [p.m.find('[data-pu-key="k"]')!, 40]] as const) {
    await down(el, xAt(1) + 6, { ...touch, y });
    await move(xAt(1) + 26, { ...touch, y });
    assert.ok(!kept(el, xAt(1) + 26, y), `at ${y}`);
    await up(xAt(1) + 26, { ...touch, y });
  }
  assert.equal(p.told.markers.length, 1);
  // And with a mouse the lane is the lane's.
  await tap(p.tab('a'), xAt(3) + 6);
  await tap(lane(p), xAt(1) + 6, { y: 34 });
  assert.ok(!chosen(p).includes('k'));
});

test('a finger that goes up or down takes nothing, wherever it sets out: from a flag and under the ruler it scrolls the rows, from the ruler it is the playhead’s', async () => {
  const p = await phone({ markers: [mark('a', 2.5, { long: 0.5 })], area: { from: 0.5, to: 3.5 }, props: { snap: false } });
  await tap(p.tab('a'), xAt(2.5) + 6, touch);
  p.set({ time: 0 });
  await wait(520);
  const changes = (): number => p.told.markers.length + p.told.inputs.length + p.told.areas.length + p.told.spans.length + p.told.cancels.length;
  const times = p.told.times.length;
  const swipe = async (from: Element, x: number, y: number, way: number, what: string): Promise<void> => {
    await down(from, x, { ...touch, y });
    // It wavers to the side, less than it goes; and once it is the page's it stays the page's.
    for (const [dx, dy] of [[3, 4], [7, 9], [16, 60], [90, 70]] as const) {
      await move(x + dx, { ...touch, y: y + way * dy });
      assert.ok(dx > dy || !kept(from, x + dx, y + way * dy), `${what}: the page scrolls`);
    }
    assert.ok(!kept(from, x + 90, y + way * 70), `${what}: and goes on scrolling`);
    await up(x + 90, { ...touch, y: y + way * 70 });
  };
  const flags = { 'the flag': [p.tab('a'), xAt(2.5) + 6], 'the end of the long one': [p.end('a'), xAt(3) + 2], 'the loop’s start': [p.loop('from'), xAt(0.5) - 3], 'the loop’s end': [p.loop('to'), xAt(3.5) + 3] } as const;
  for (const [what, [piece, x]] of Object.entries(flags)) {
    for (const way of [-1, 1]) {
      await swipe(lane(p), x, 40, way, what);
      await swipe(piece, x, 20, way, `${what} itself`);
      // Some browsers give the press to the flag it is near.
      await swipe(piece, x, 40, way, `${what}, near it`);
    }
    assert.deepEqual([changes(), p.told.times.length, p.told.scrubs.length], [0, times, 0], what);
  }
  // From the ruler beside them, which the browser leaves alone, it scrubs.
  await down(ruler(p), xAt(2.5) + 30, touch);
  await move(xAt(2.5) + 35, { ...touch, y: 40 });
  await up(xAt(2.5) + 35, { ...touch, y: 40 });
  assert.deepEqual([changes(), p.told.times.length], [0, times + 1]);
  // As far along as down it is a drag; and a mouse is not asked, for it scrolls nothing.
  await down(lane(p), xAt(3.5) + 3, UNDER);
  await move(xAt(3.5) + 3 - 10, { ...touch, y: 50 });
  await move(xAt(3) + 3, { ...touch, y: 50 });
  await up(xAt(3) + 3, { ...touch, y: 50 });
  assert.deepEqual(p.told.areas.map((c) => c.value), [{ from: 0.5, to: 3 }]);
  await down(p.loop('to'), xAt(3) + 3);
  await move(xAt(3) + 4, { y: 30 });
  await move(xAt(3.5) + 3, { y: 30 });
  await up(xAt(3.5) + 3, { y: 30 });
  assert.deepEqual(last(p.told.areas).value, { from: 0.5, to: 3.5 });
});

test('a finger that came to nothing, taken back or landed at the edge of the screen, keeps the page from no other finger', async () => {
  const p = await phone({ markers: [mark('a', 2.5)] });
  await tap(p.tab('a'), xAt(2.5) + 6, touch);
  p.set({ time: 0 });
  await wait(520);
  await down(lane(p), xAt(2.5) + 6, UNDER);
  assert.ok(kept(lane(p), xAt(2.5) + 16, 40));
  await act(async () => pointer(dom, 'pointercancel', xAt(2.5) + 6, UNDER));
  assert.ok(!kept(p.root(), xAt(2.5) + 16, 40), 'a control of the timeline is pressed as any other');
  const width = Object.getOwnPropertyDescriptor(dom, 'innerWidth')!;
  Object.defineProperty(dom, 'innerWidth', { configurable: true, value: xAt(2.5) + 12 });
  await down(lane(p), xAt(2.5) + 6, UNDER);
  Object.defineProperty(dom, 'innerWidth', width);
  assert.ok(!kept(lane(p), xAt(2.5) - 14, 40), 'nor there, where the system’s swipe begins');
  await up(xAt(2.5) + 6, UNDER);
});

test('what a tap was of goes with the finger from the same place, though the playhead has come over it; where the playhead stands otherwise its flag is its own', async () => {
  const p = await phone({ markers: [mark('a', 1, { long: 0.5 })], area: { from: 2, to: 3 }, props: { snap: false } });
  const own = (): HTMLElement => p.m.find('.pu-timeline__flag')!;
  const low = { ...touch, y: 12 };
  // The end of a long marker.
  await tap(p.end('a'), xAt(1.5) + 3, low);
  assert.deepEqual([chosen(p), p.now().time], [['a'], 1.5]);
  await wait(520);
  await drag(own(), xAt(1.5) + 3, xAt(2) + 3, low);
  assert.deepEqual([last(p.told.markers).value[0]!.t, last(p.told.markers).value[0]!.long], [1, 1]);
  // A grip of the loop.
  await tap(p.loop('to'), xAt(3) + 3, low);
  assert.deepEqual([chosen(p), p.now().time], [['loop'], 3]);
  await wait(520);
  await drag(own(), xAt(3) + 3, xAt(3.25) + 3, low);
  assert.deepEqual(last(p.told.areas).value, { from: 2, to: 3.25 });
  // The playhead over the loop's other end, where no tap has brought it.
  p.set({ time: 2 });
  await wait(520);
  await drag(own(), xAt(2) - 3, xAt(2.25), low);
  assert.equal(p.told.areas.length, 1);
  assert.equal(last(p.told.times)[1], 'scrub');
});

test('a name steps aside as the playhead comes to it: a finger in the place of its tap is on it still, whatever stands there now', async (t) => {
  // Near the end of the lanes a name stands before its line, in half of the gap; the end of a long marker lies under it.
  const [from, end, t2] = [86 / FPS, 91 / FPS, 95 / FPS];
  const p = await phone({ markers: [mark('a', from, { long: end - from }), mark('b', t2, { name: 'The end card' })] });
  const under = (el: Element, x: number): boolean => {
    const box = el.getBoundingClientRect();
    return x >= box.left && x < box.right;
  };
  const x = xAt(end) + 2;
  const high = { ...touch, y: 9 };
  assert.ok(under(p.tab('b'), x) && under(p.end('a'), x));
  await tap(p.tab('b'), x, high);
  assert.deepEqual([chosen(p), p.now().time], [['b'], t2]);
  assert.ok(!under(p.tab('b'), x) && !under(p.m.find('.pu-timeline__flag')!, x) && under(p.end('a'), x), 'only the end of the other is there now');
  // A finger's wavering away, slowly: a tap on what is chosen.
  await wait(520);
  await tap(p.end('a'), x + 1, { ...touch, y: 16 });
  assert.deepEqual([sheet(p), chosen(p)], [true, ['b']]);
  await strike('Escape');
  await wait(520);
  assert.equal(sheet(p), false);
  // Lower down, at the ruler's foot, it is another place.
  await tap(p.end('a'), x, { ...touch, y: 26 });
  assert.deepEqual([chosen(p), p.now().time], [['a'], end]);
  // And the playhead has gone on since: the finger is on what it is on.
  p.set({ time: 0.5 });
  await tap(p.tab('b'), x, high);
  assert.deepEqual(chosen(p), ['b']);
  p.set({ time: 0.5 });
  await wait(520);
  await tap(p.end('a'), x, { ...touch, y: 16 });
  assert.deepEqual(chosen(p), ['a']);

  // The lanes are scrolled: at that height of the window stands another.
  const q = await phone({ markers: [mark('a', 1), mark('c', 1.5)] });
  await tap(q.tab('a'), xAt(1) + 8, high);
  const proto = dom.HTMLElement.prototype;
  const was = proto.getBoundingClientRect;
  t.mock.method(proto, 'getBoundingClientRect', function (this: HTMLElement) {
    const box = was.call(this as never);
    return { ...box, left: box.left - PPS / 2, right: box.right - PPS / 2, top: box.top, bottom: box.bottom, width: box.width, height: box.height } as DOMRect;
  });
  await wait(520);
  await tap(q.tab('c'), xAt(1) + 8, high);
  assert.deepEqual([chosen(q), sheet(q)], [['c'], false]);
});

test('a second finger gives a drag up: one cancel, and nothing kept of it', async () => {
  const p = await phone({ markers: [mark('a', 2)], area: { from: 1, to: 1.5 }, time: 0, props: { snap: false } });
  await drag(p.loop('to'), xAt(1.5) + 3, xAt(1.5) + 3);
  await down(p.loop('to'), xAt(1.5) + 3, touch);
  await move(xAt(2.5) + 3, touch);
  assert.equal(last(p.told.spans)!.to, 2.5);
  await act(async () => pointer(ruler(p), 'pointerdown', xAt(3), { ...touch, pointerId: 2 }));
  assert.deepEqual(p.told.cancels, [{ from: 1, to: 1.5 }]);
  assert.deepEqual(p.now().area, { from: 1, to: 1.5 });
  assert.ok(!p.root().hasAttribute('data-dragging'));
  await move(xAt(3.5), touch);
  await act(async () => pointer(dom, 'pointerup', xAt(3), { ...touch, pointerId: 2 }));
  await up(xAt(3.5), touch);
  assert.equal(p.told.areas.length + p.told.markers.length, 0);
  assert.equal(p.told.cancels.length, 1);
});

test('a second finger is the view’s: one that lands on a flag chooses nothing, and brings the playhead nowhere', async () => {
  const p = await phone({ markers: [mark('a', 2)] });
  await down(lane(p), xAt(1), { ...touch, y: 60 });
  await act(async () => pointer(p.tab('a'), 'pointerdown', xAt(2) + 6, { ...touch, pointerId: 2, y: 8 }));
  await act(async () => pointer(p.tab('a'), 'pointerup', xAt(2) + 6, { ...touch, pointerId: 2, y: 8 }));
  await up(xAt(1), { ...touch, y: 60 });
  assert.deepEqual([chosen(p), p.told.times.length, sheet(p)], [[], 0, false]);
});

test('a finger held beside a flag, or under it, has the menu of the nearest; one deleted by it leaves the keyboard to the next', async () => {
  const p = await phone({ markers: [mark('a', 1), mark('b', 1.125), mark('c', 3)] });
  const title = (): string => p.m.find('.pu-sheet__title')!.textContent!;
  const hold = async (el: Element, x: number, more: { y?: number } = {}): Promise<void> => {
    await down(el, x, { ...touch, ...more });
    await wait(480);
    await up(x, { ...touch, ...more });
  };
  // On the target of b, which lies over that of a, and nearer to a.
  await hold(p.tab('b'), xAt(1) + 11);
  assert.match(title(), /^A · 1\.00/);
  await act(async () => p.m.find<HTMLElement>('.pu-sheet__done')!.click());
  await wait(400);
  // Asked for by the keys on the very element that was pressed, the menu is its own.
  act(() => p.tab('b').focus());
  await act(async () => key(p.tab('b'), 'keydown', 'F10', { shiftKey: true }));
  assert.match(title(), /^B · 1\.13/);
  await act(async () => p.m.find<HTMLElement>('.pu-sheet__done')!.click());
  await wait(400);
  p.m.unmount();
  const q = await phone({ markers: [mark('a', 1), mark('b', 2), mark('c', 3)] });
  assert.ok(dom.document.activeElement === dom.document.body, 'nothing has the keyboard');
  await hold(lane(q), xAt(2) + 6, { y: 40 });
  assert.match(q.m.find('.pu-sheet__title')!.textContent!, /^B · 2\.00/, 'from under the ruler too');
  await act(async () => q.m.find<HTMLElement>('.pu-sheet__done')!.click());
  await wait(400);
  await hold(q.tab('b'), xAt(2) + 6);
  await act(async () => q.m.all('.pu-sheetmenu__line').find((el) => el.textContent!.includes('Delete marker'))!.click());
  await wait(500);
  assert.deepEqual(last(q.told.markers).value.map((m) => m.id), ['a', 'c']);
  assert.equal(focused(), 'c');
});

test('a finger held on a flag opens the menu a right click does, chooses it and moves nothing; on the ruler it adds a marker there', async () => {
  const p = await phone({ markers: [mark('a', 2, { name: 'Lands' })], area: { from: 0.5, to: 1 }, time: 0 });
  await down(p.tab('a'), xAt(2) + 6, touch);
  await wait(480);
  assert.deepEqual(words(), ['Rename', 'Colour', 'Long…', 'Delete marker']);
  assert.deepEqual(chosen(p), ['a']);
  await move(xAt(3), touch);
  await up(xAt(3), touch);
  assert.deepEqual(words(), ['Rename', 'Colour', 'Long…', 'Delete marker'], 'the menu stays');
  assert.equal(p.told.times.length + p.told.markers.length + p.told.inputs.length + p.told.scrubs.length, 0);
  // Rename asks for the name: its field has the keyboard, and the phone's comes up.
  await act(async () => (p.m.all('.pu-sheetmenu__line')[0] as HTMLElement).click());
  await wait(500);
  assert.ok(sheet(p));
  assert.ok(dom.document.activeElement === p.m.find('[data-pu-field="name"] input'));
  await act(async () => p.m.find<HTMLElement>('.pu-sheet__done')!.click());
  await wait(400);
  assert.equal(focused(), 'a');

  await act(async () => pointer(ruler(p), 'pointerdown', xAt(3), touch));
  await wait(480);
  assert.deepEqual(words().slice(0, 4), ['Add a marker here', 'Loop from here', 'Loop to here', 'Clear the loop range']);
  await act(async () => pointer(dom, 'pointerup', xAt(3), touch));
  await act(async () => (p.m.all('.pu-sheetmenu__line')[0] as HTMLElement).click());
  assert.deepEqual(last(p.told.markers).value.map((m) => m.t), [2, 3]);
});

test('drawn to be looked at only, a finger on a flag brings the playhead to it, and a drag from it scrubs', async () => {
  const p = await phone({ markers: [mark('a', 2)], area: { from: 1, to: 1.5 }, readonly: true });
  await tap(p.tab('a'), xAt(2) + 6, touch);
  assert.deepEqual(p.told.times, [[2, 'jump']]);
  await wait(520);
  await tap(p.tab('a'), xAt(2) + 34, touch);
  assert.ok(!sheet(p));
  p.set({ time: 0 });
  await drag(p.tab('a'), xAt(2) + 6, xAt(3));
  assert.deepEqual(last(p.told.times), [3, 'scrub']);
  assert.equal(p.told.inputs.length + p.told.spans.length, 0);
});
