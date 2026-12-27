// What is in hand, closely: a flag, an end or the span drawn by the hand alone where the page applies commits only, and
// laid again as it comes back; held only where it is, and never by itself; what each key does and what it leaves to
// others; the keyboard handed on by the order of now; names that take their room in the middle of a pinch.
import { dom, key, pointer, wheel } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { wait } from './clock.test-helper.ts';
import { cleanup, mount, readings, rightClick } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { Beats } from './beats.ts';
import { HoldCommits } from './commit-hold.ts';
import { Markers, type MarkersProps } from './markers.ts';
import { stageOf } from './markers-drawn.ts';
import { down, focused, FPS, laid, LENGTH, mark, move, open, PPS, ROWS, said, stood, strike, tap, up, xAt, type Page } from './markers.test-helper.ts';
import type { TimeBus } from './timeline-context.ts';
import { Timeline } from './timeline.ts';

afterEach(cleanup);

const frames = (n: number): number => Math.round((n / FPS) * 1e6) / 1e6;
const last = <T>(list: readonly T[]): T => list.at(-1)!;
const flag = (p: Page, id: string): HTMLElement => p.tab(id).parentElement!;
const chosen = (p: Page): string[] => p.m.all('.pu-markers__flag[data-chosen], .pu-workarea[data-chosen]').map((el) => el.dataset.puMarker ?? 'loop');
const ruler = (p: Page): HTMLElement => p.m.find('.pu-timeline__ruler')!;
const popover = (p: Page): boolean => p.m.find('.pu-markerpopover') !== null;
const moment = (p: Page): string => p.m.find('.pu-timeline__moment')!.textContent!;
const press = (el: Element, name: string, more: object = {}): Promise<void> => act(async () => key(el, 'keydown', name, more));
const release = (el: Element, name: string): Promise<void> => act(async () => key(el, 'keyup', name));
const esc = (): Promise<void> => press(dom.document.activeElement!, 'Escape');
/** Whether a keydown (or a keyup) on what has the focus was taken: a page's own shortcut hears it when it was not. */
const taken = async (name: string, more: object = {}, type = 'keydown'): Promise<boolean> => {
  const event = new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: name, ...more });
  await act(async () => void dom.document.activeElement!.dispatchEvent(event));
  return event.defaultPrevented;
};

// ------------------------------------------------------------------------------------------------- drawn by the hand

test('where only commits are applied, what is in hand is drawn by the hand alone, whatever the page draws meanwhile, and goes back whole', async () => {
  const p = open({ markers: [mark('a', 2, { name: 'Lands' }), mark('b', 1)], area: { from: 1, to: 2 }, applies: 'commits' });
  act(() => p.tab('a').focus());
  await press(p.tab('a'), 'ArrowRight');
  assert.deepEqual(p.drawn('a'), [frames(49), frames(49)], 'before the key comes up');
  p.set({ markers: [mark('a', 2.5, { name: 'Lands' }), mark('b', 1)] });
  assert.deepEqual(p.drawn('a'), [frames(49), frames(49)], 'its own moment changed under it: it stays in the hand');
  await esc();
  await release(p.tab('a'), 'ArrowRight');
  assert.deepEqual(p.drawn('a'), [2.5, 2.5]);
  // In the fields of its popover: the name as it is typed, the length as it grows out of none.
  await act(async () => p.acts.edit('a'));
  await typeInto(p.m.find('[data-pu-field="name"] input')!, 'Settles');
  assert.equal(p.tab('a').textContent, 'Settles');
  await esc();
  assert.equal(p.tab('a').textContent, 'Lands');
  await act(async () => p.acts.edit('a', 'long'));
  const field = p.m.find('[data-pu-field="long"] input')!;
  assert.ok(dom.document.activeElement === field, 'asked for while it is open, the field takes the keyboard');
  await press(field, 'ArrowUp');
  assert.ok(flag(p, 'a').hasAttribute('data-long'), 'its band is drawn');
  assert.equal(Number(flag(p, 'a').style.getPropertyValue('--pu-markers-long')), frames(1));
  await esc();
  assert.ok(!flag(p, 'a').hasAttribute('data-long'));
  await esc();
  // The loop.
  await down(p.loop('to'), xAt(2) + 2, { y: 20 });
  await move(xAt(3) + 2);
  assert.deepEqual(p.span(), [1, 2, 1, 3]);
  await esc();
  assert.deepEqual(p.span(), [1, 1, 1, 2]);
  await up(xAt(3) + 2);
  assert.equal(p.told.markers.length + p.told.areas.length, 0);
});

test('a name in the hand takes the room there is where it is, over the others, which stand as they would without it; let go of by Esc it stands as it stood', async () => {
  for (const applies of ['all', 'commits'] as const) {
    const p = open({ markers: [mark('a', 2.5), mark('b', 1), mark('c', 3)], applies, props: { snap: false } });
    const touched = new Set<string>();
    await down(p.tab('a'), xAt(2.5) + 4);
    await move(xAt(1.5) + 4);
    const seen = new dom.MutationObserver((records) => {
      for (const { target } of records) touched.add((target as Element).closest('[data-pu-marker]')!.getAttribute('data-pu-marker')!);
    });
    if (applies === 'commits') seen.observe(p.m.find('.pu-markers__flags')!, { attributes: true, subtree: true });
    await move(xAt(1.02) + 4);
    assert.ok(!flag(p, 'b').hasAttribute('data-nub'), 'the one under it keeps its name');
    assert.equal(flag(p, 'b').style.getPropertyValue('--pu-markers-room'), '2', 'and the room up to the one after');
    assert.deepEqual(p.m.all('.pu-markers__flag[data-held]').map((el) => el.dataset.puMarker), ['a']);
    await move(xAt(3.9) + 4);
    assert.ok(flag(p, 'a').hasAttribute('data-before'), 'by the end of the lanes it stands before its line');
    assert.deepEqual([...touched], applies === 'commits' ? ['a'] : [], 'a move writes to what moves, and to nothing else');
    seen.disconnect();
    await esc();
    assert.ok(!flag(p, 'a').hasAttribute('data-before'));
    assert.equal(p.m.all('[data-held]').length, 0);
    await up(xAt(3.9) + 4);
    p.m.unmount();
  }
});

test('a commit that a slow store has not given back is drawn everywhere: on the ruler, through the lanes and over them', async () => {
  const p = open({ markers: [mark('a', 2)], area: { from: 1, to: 2 }, applies: 'nothing', props: { snap: false }, wrap: (page) => h(HoldCommits, { ms: 600_000 }, page) });
  await down(p.tab('a'), xAt(2) + 4);
  await move(xAt(3) + 4);
  await up(xAt(3) + 4);
  await down(p.loop('to'), xAt(2) + 2, { y: 20 });
  await move(xAt(2.5) + 2);
  await up(xAt(2.5) + 2);
  assert.deepEqual([p.told.markers.length, p.told.areas.length], [1, 1]);
  assert.deepEqual(p.drawn('a'), [3, 3]);
  assert.deepEqual(p.span(), [1, 1.5, 1, 2.5]);
  // The lanes are told of what is new, and of nothing twice.
  const stage = stageOf({} as TimeBus);
  const markers = [mark('a', 1)];
  const again = (): void => {};
  let drawn = 0;
  const quiet = stage.hear(() => (drawn += 1));
  for (const now of [{ markers, area: null, chosen: null }, { markers, area: null, chosen: null }, { markers, area: null, chosen: 'a' }, { markers: [...markers], area: null, chosen: 'a' }, { markers, area: { from: 0, to: 1 }, chosen: 'a' }]) stage.tell({ ...now, again });
  assert.equal(drawn, 4);
  quiet();
  stage.tell({ markers, area: null, chosen: null, again });
  assert.equal(drawn, 4);
});

// ----------------------------------------------------------------------------------------------- where it is held

test('the loop in hand does not hold to itself, is not said to stand on itself, and shows the moment of the end that is moved', async () => {
  for (const applies of ['all', 'commits'] as const) {
    const p = open({ area: { from: 2, to: 3 }, markers: [mark('m', 3)], applies });
    await down(p.loop('from'), xAt(2) - 2, { y: 20 });
    await move(xAt(2.25) - 2);
    await move(xAt(2) - 2 + 5);
    assert.equal(p.guide(), 'none', 'not by where it stood');
    assert.equal(moment(p), '2.04 s');
    await move(xAt(3) - 2 + 1);
    assert.deepEqual(last(p.told.spans), { from: frames(71), to: 3 });
    assert.equal(p.guide(), 'none', 'the marker at the other end does not hold it: it is a frame before it');
    assert.equal(moment(p), '2.96 s');
    await move(xAt(3.5) - 2);
    assert.equal(moment(p), '3.50 s', 'turned about, the moment is still that of what is dragged');
    await esc();
    assert.deepEqual(p.span(), [2, 1, 2, 3]);
    await up(xAt(3.5) - 2);
    // The whole, gone on by its own length in one step: it does not stand on the end it had.
    p.set({ area: { from: 2, to: 2.25 } });
    await down(p.loop('area'), xAt(2.1), { y: 24 });
    await move(xAt(2.35), { y: 24 });
    assert.equal(moment(p), '2.25 s');
    await esc();
    await up(xAt(2.35), { y: 24 });
    // The whole, by the keys: at the end of its way nothing begins.
    p.set({ area: { from: 3, to: 4 } });
    act(() => p.loop('area').focus());
    const heard = p.told.spans.length + p.told.cancels.length;
    await strike('ArrowRight');
    assert.equal(p.told.spans.length + p.told.cancels.length, heard);
    // Loop from here, at the very moment it ends: it begins where it was asked to.
    p.set({ area: { from: 1, to: 2 }, time: 2 });
    act(() => ruler(p).focus());
    await strike('b');
    assert.deepEqual(last(p.told.areas).value, { from: 2, to: frames(49) });
    p.m.unmount();
  }
});

test('a long marker that runs past the length holds nothing out there, and its drag begins from where it stands; an end goes to a frame', async () => {
  const p = open({ markers: [mark('a', 3, { long: 1.02 }), mark('b', 1.75), mark('d', 2, { long: 0.5 })] });
  await down(p.tab('b'), xAt(1.75) + 4);
  await move(xAt(2.6) + 4);
  await move(xAt(4) + 4 + 4);
  assert.equal(p.guide(), 'end', 'by the end of the length, not by what lies past it');
  await esc();
  await up(xAt(4) + 8);
  await down(p.tab('a'), xAt(3) + 4);
  await move(xAt(3.4) + 4);
  assert.equal(last(p.told.inputs)[0]!.t, 3, 'no farther on than it stood');
  await move(xAt(2.75) + 4);
  assert.equal(last(p.told.inputs)[0]!.t, 2.75, 'and back as far as it is taken');
  await esc();
  await up(xAt(2.75) + 4);
  // One that runs far past it is not brought in by the first step of a drag either.
  p.set({ markers: [mark('a', 3, { long: 2 })] });
  await down(p.tab('a'), xAt(3) + 4);
  await move(xAt(2.75) + 4);
  assert.equal(last(p.told.inputs)[0]!.t, 2.75);
  await esc();
  await up(xAt(2.75) + 4);
  // A marker that others put between two frames holds an end of another; what is kept is a frame.
  p.set({ markers: [mark('d', 2, { long: 0.5 }), mark('off', 3.2)] });
  await down(p.end('d'), xAt(2.5) + 2);
  await move(xAt(2.9) + 2);
  await move(xAt(3.2) + 2 + 2);
  assert.equal(p.guide(), 'marker');
  await up(xAt(3.2) + 4);
  assert.equal(last(p.told.markers).value[0]!.long, Math.round((frames(77) - 2) * 1e6) / 1e6);
  // What has been moved is there for others to hold to, and to be named.
  p.set({ markers: [mark('d', 2, { name: 'Lands' })] });
  await down(p.tab('d'), xAt(2) + 4);
  await move(xAt(2.5) + 4);
  await up(xAt(2.5) + 4);
  await down(p.m.find('[data-pu-key="k"]')!, xAt(1), { y: 60 });
  await move(xAt(1.2), { y: 60 });
  await move(xAt(2.5) + 3, { y: 60 });
  assert.equal(p.m.find('[data-held] [data-pu-tag]')!.textContent, '2.50 s · at Lands');
  await esc();
  await up(xAt(2.5) + 3, { y: 60 });
});

// ------------------------------------------------------------------------------------------------------- the press

test('a flag is chosen as the press lands; a second press opens it only when it is quick, on the playhead’s flag as well, and a third is not another', async () => {
  const p = open({ markers: [mark('a', 1.5), mark('b', 2.5)], area: { from: 3, to: 3.5 } });
  await down(p.tab('a'), xAt(1.5) + 6);
  assert.deepEqual(chosen(p), ['a']);
  await up(xAt(1.5) + 6);
  await wait(520);
  await tap(p.tab('a'), xAt(1.5) + 6);
  assert.ok(!popover(p), 'half a second later it is a press of its own');
  // The playhead has come to it with the first press, and its flag is what the second lands on.
  await tap(p.m.find('.pu-timeline__flag')!, xAt(1.5) + 6);
  assert.ok(popover(p));
  await tap(p.tab('a'), xAt(1.5) + 6);
  await wait(10);
  assert.ok(!popover(p), 'the third is outside it');
  // Another button chooses what its menu is of, a grip of the loop too; on the ruler it leaves what is chosen.
  const other = (el: Element, x: number): void => {
    act(() => pointer(el, 'pointerdown', x, { button: 2, buttons: 2, y: 8 }));
    rightClick(el, x);
  };
  other(p.tab('b'), xAt(2.5) + 4);
  assert.deepEqual(chosen(p), ['b']);
  assert.deepEqual(p.m.all('.pu-markers__tab').map((el) => el.tabIndex), [-1, 0], '⇥ comes to what is chosen');
  await esc();
  other(ruler(p), xAt(1));
  assert.deepEqual(chosen(p), ['b']);
  await esc();
  other(p.loop('from'), xAt(3) - 2);
  assert.deepEqual(chosen(p), ['loop']);
  await esc();
  assert.equal(p.told.markers.length + p.told.areas.length + p.told.inputs.length, 0);
});

test('the other button in the middle of a drag opens the menu, and the drag is taken back by its one cancel', async () => {
  const p = open({ markers: [mark('a', 2)] });
  await down(p.tab('a'), xAt(2) + 6);
  await move(xAt(2.5) + 6);
  rightClick(p.tab('a'), xAt(2.5) + 6);
  assert.ok(p.m.find('[role="menu"]'));
  assert.deepEqual(p.told.cancels, [[mark('a', 2)]]);
  assert.ok(!p.root().hasAttribute('data-dragging'));
  await move(xAt(3) + 6);
  await up(xAt(3) + 6);
  assert.deepEqual([p.told.markers.length, p.told.cancels.length, p.drawn('a')], [0, 1, [2, 2]]);
});

test('a press by a screen reader, which names no pointer, is a press; the click a browser makes of the pointer’s own is not a second', async () => {
  const p = open({ markers: [mark('a', 1.5), mark('b', 2.5)] });
  const click = (el: Element, detail: number): Promise<void> => act(async () => void el.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail })));
  await click(p.tab('a'), 0);
  assert.deepEqual([p.told.times, chosen(p), popover(p)], [[[1.5, 'jump']], ['a'], false]);
  await click(p.tab('a'), 0);
  assert.ok(popover(p), 'the second opens it');
  await esc();
  await tap(p.tab('b'), xAt(2.5) + 6);
  await click(p.tab('b'), 1);
  assert.equal(p.told.times.length, 2);
  assert.ok(!popover(p));
});

// -------------------------------------------------------------------------------------------------------- the keys

test('Space is a press and then a second one; a letter held is one marker; what nothing here has a use for is left to the page', async () => {
  const p = open({ markers: [mark('a', 1.5, { name: 'Marker 3' }), mark('b', 2.5)] });
  act(() => p.tab('a').focus());
  assert.ok(!(await taken('Escape')), 'nothing chosen, and nothing in hand');
  assert.ok(await taken(' '));
  assert.ok(await taken(' ', {}, 'keyup'), 'and no click of the button as it comes up');
  assert.deepEqual([p.told.times, chosen(p), popover(p)], [[[1.5, 'jump']], ['a'], false]);
  await strike(' ');
  assert.ok(popover(p));
  await esc();
  assert.deepEqual(chosen(p), ['a'], 'closed, it is chosen still');
  assert.ok(await taken('Escape'));
  assert.deepEqual(chosen(p), []);
  // A repeat with no press of its own (it began in a field that has closed since) adds nothing.
  assert.ok(await taken('m', { repeat: true }));
  assert.equal(p.told.markers.length, 0);
  await strike('m');
  assert.equal(last(last(p.told.markers).value).name, 'Marker 4', 'past the number in use');
});

test('an arrow in hand is kept by the next key that does something, by the focus leaving and by a drag; Esc takes it back and leaves the flag chosen', async () => {
  const p = open({ markers: [mark('a', 1.5), mark('b', 2.5)], applies: 'commits', props: { snap: false } });
  await tap(p.tab('a'), xAt(1.5) + 6);
  await press(p.tab('a'), 'ArrowRight');
  await esc();
  await release(p.tab('a'), 'ArrowRight');
  assert.deepEqual([chosen(p), p.told.markers.length, p.told.cancels.length], [['a'], 0, 1]);
  // Space goes to where the arrow has brought it.
  await press(p.tab('b'), 'Shift');
  act(() => p.tab('b').focus());
  await press(p.tab('b'), 'ArrowRight');
  await strike(' ');
  assert.equal(last(p.told.times)[0], 61 / FPS);
  await release(p.tab('b'), 'ArrowRight');
  assert.deepEqual(p.told.markers.map((c) => c.value[1]!.t), [frames(61)]);
  // The focus leaves with the key still down: one commit, and its repeats move nothing.
  await press(p.tab('b'), 'ArrowRight');
  act(() => ruler(p).focus());
  assert.equal(p.told.markers.length, 2);
  act(() => p.tab('b').focus());
  await press(p.tab('b'), 'ArrowRight', { repeat: true });
  await release(p.tab('b'), 'ArrowRight');
  assert.equal(p.told.markers.length, 2);
  // A drag of another, with the key still down: two gestures, each whole.
  await press(p.tab('b'), 'ArrowRight');
  await act(async () => pointer(p.tab('a'), 'pointerdown', xAt(1.5) + 6, { y: 8 }));
  await move(xAt(1.75) + 6);
  await release(p.tab('b'), 'ArrowRight');
  await move(xAt(2) + 6);
  await up(xAt(2) + 6);
  assert.deepEqual(p.told.markers.slice(2).map((c) => [c.gesture.split(':')[0], c.value.map((m) => m.t)]), [['key', [1.5, frames(63)]], ['drag', [2, frames(63)]]]);
});

test('↑ and ↓ bring the flag they come to into view, and a refusal leaves what was chosen', async () => {
  const p = open({ markers: [mark('a', 1), mark('b', 2)], answers: () => false });
  const scrolls: unknown[] = [];
  const { focus } = dom.HTMLElement.prototype;
  p.tab('b').focus = function (this: HTMLElement, options?: FocusOptions) {
    scrolls.push(options?.preventScroll);
    focus.call(this, options);
  };
  await tap(p.tab('a'), xAt(1) + 6);
  await strike('ArrowDown');
  assert.equal(focused(), 'b');
  assert.deepEqual(scrolls, [false]);
  act(() => p.tab('a').focus());
  await strike('Delete');
  assert.deepEqual(chosen(p), ['a']);
  await strike('m');
  assert.deepEqual([p.told.markers.length, chosen(p)], [2, ['a']], 'neither one that stays nor one that never came changes it');
});

test('⌫ is of the chosen marker or of the chosen keys, whichever has the keyboard, and on the loop’s grips of neither', async () => {
  const p = open({ markers: [mark('a', 2)], area: { from: 2.5, to: 3 } });
  await tap(p.m.find('[data-pu-key="k"]')!, xAt(1), { y: 60 });
  act(() => p.loop('from').focus());
  await strike('Backspace');
  assert.ok(p.m.find('[data-pu-key="k"]'), 'on a grip it reaches nothing behind it');
  await tap(p.tab('a'), xAt(2) + 6);
  act(() => ruler(p).focus());
  await strike('Backspace');
  assert.deepEqual([p.told.markers.length, p.told.keys.length], [0, 1], 'both chosen, and the keyboard on neither: the keys');
  assert.ok(!p.m.find('[data-pu-key="k"]'));
  await strike('Backspace');
  assert.equal(p.told.markers.length, 1, 'and the marker, once no key is');
  p.m.unmount();
  const q = open({ markers: [mark('a', 2)], area: { from: 2.5, to: 3 } });
  await tap(q.tab('a'), xAt(2) + 6);
  for (const grip of ['from', 'to'] as const) {
    act(() => q.loop(grip).focus());
    assert.ok(await taken('Backspace'), 'and is not left to the page');
  }
  assert.deepEqual([q.told.markers.length, q.told.areas.length, chosen(q)], [0, 0, ['a']], 'nor the marker that is chosen');
});

test('drawn to be looked at only, it leaves the keys to others: the letters to the page, the arrows to the playhead', async () => {
  const p = open({ markers: [mark('a', 2, { long: 0.5 }), mark('b', 3)], area: { from: 1, to: 3 }, readonly: true });
  assert.ok(!p.m.find('.pu-markers__end'), 'the end of a long one is no slider');
  assert.ok(!p.tab('a').hasAttribute('aria-haspopup'));
  act(() => p.tab('a').focus());
  for (const letter of ['m', 'b', 'n']) assert.ok(!(await taken(letter)), letter);
  await strike('ArrowRight');
  assert.equal(last(p.told.times)[0], 1 / FPS);
  await act(async () => {
    p.acts.edit('b');
    p.acts.add(1);
    p.acts.remove('b');
  });
  assert.deepEqual([chosen(p), popover(p), p.m.all('.pu-markers__flag').length], [[], false, 2]);
  p.m.unmount();
  // Two long ones: the end of each comes after its flag, and both are one stop.
  const q = open({ markers: [mark('a', 1, { long: 0.5 }), mark('b', 2, { long: 0.5 })] });
  assert.equal(q.tab('a').getAttribute('aria-haspopup'), 'dialog');
  assert.deepEqual(q.m.all('.pu-markers__tab, .pu-markers__end').map((el) => el.tabIndex), [0, 0, -1, -1]);
});

// ------------------------------------------------------------------------------------- the keyboard, handed on by what goes

test('the keyboard goes to the neighbour of now, not of when it came; and to nobody when it had left', async () => {
  const three = [mark('a', 1), mark('b', 2), mark('c', 3)];
  const p = open({ markers: three });
  act(() => p.tab('b').focus());
  p.set({ markers: [mark('a', 1), mark('b', 2), mark('c', 0.5), mark('d', 3.5)] });
  p.set({ markers: [mark('a', 1), mark('c', 0.5), mark('d', 3.5)] });
  await wait(20);
  assert.equal(focused(), 'd');
  assert.deepEqual(p.m.all('.pu-markers__tab').map((el) => el.tabIndex), [-1, -1, 0]);
  // It left first: what goes later takes nothing with it.
  p.set({ markers: three });
  act(() => p.tab('b').focus());
  act(() => p.tab('b').blur());
  await wait(20);
  p.set({ markers: [three[0]!, three[2]!] });
  await wait(20);
  assert.ok(dom.document.activeElement === dom.document.body);
  assert.deepEqual(p.m.all('.pu-markers__tab').map((el) => el.tabIndex), [0, -1], '⇥ comes to the first: the one it stood on has gone');
  // A browser that tells of the focus lost as the element goes: the same as one that tells of nothing.
  p.set({ markers: three });
  act(() => p.tab('b').focus());
  act(() => p.tab('b').blur());
  p.set({ markers: [three[0]!, three[2]!] });
  await wait(20);
  assert.equal(focused(), 'c');
});

// ---------------------------------------------------------------------------------------------- the zoom, and the numbers

test('in the middle of a pinch the names take the room there is, and stand clear of the playhead’s flag at that scale', async (t) => {
  t.after(laid());
  const p = open({ markers: [mark('a', 1), mark('b', 1.15), mark('c', 3)], area: { from: 2, to: 2.5 }, time: 3.02 });
  const aside = (): number => Math.round(parseFloat(flag(p, 'c').style.getPropertyValue('--pu-markers-aside')) * 10) / 10;
  const scaleOf = (page: Page): number => parseFloat(page.m.find('.pu-timeline__sheet')!.style.getPropertyValue('--pu-timeline-pps'));
  const scale = (): number => scaleOf(p);
  await stood();
  assert.ok(flag(p, 'a').hasAttribute('data-nub'), '28 px to the next');
  assert.equal(aside(), 22.7);
  const pinch = (deltaY: number, times: number): Promise<void> =>
    act(async () => {
      for (let i = 0; i < times; i += 1) wheel(p.m.find('.pu-timeline__body')!, { ctrlKey: true, deltaY });
    });
  await pinch(-30, 3);
  assert.ok(scale() > 2 * PPS, String(scale()));
  assert.ok(!flag(p, 'a').hasAttribute('data-nub'), 'room for its name now');
  assert.equal(aside(), Math.round((19 + 0.02 * scale()) * 10) / 10);
  await wait(200);
  assert.ok(!flag(p, 'a').hasAttribute('data-nub'), 'and drawn the same as it is let go');
  // A press inside the loop goes to the moment under it at the scale of now.
  await tap(p.loop('area'), 212 + 2.25 * scale(), { y: 24 });
  assert.ok(Math.abs(last(p.told.times)[0] - 2.25) < 0.001, String(last(p.told.times)));
  p.m.unmount();
  // Zoomed by the keys, which React draws: the same.
  const q = open({ area: { from: 2, to: 2.5 } });
  act(() => ruler(q).focus());
  await strike('+');
  const pps = scaleOf(q);
  assert.ok(pps > PPS * 1.1);
  await tap(q.loop('area'), 212 + 2.25 * pps, { y: 24 });
  assert.ok(Math.abs(last(q.told.times)[0] - 2.25) < 0.001, String(last(q.told.times)));
  // And at the one a longer film brings.
  q.set({ length: 2 * LENGTH });
  assert.ok(scaleOf(q) < 0.6 * pps);
  await tap(q.loop('area'), 212 + 2.25 * scaleOf(q), { y: 24 });
  assert.ok(Math.abs(last(q.told.times)[0] - 2.25) < 0.001, String(last(q.told.times)));
});

test('while the playhead is on its way no name steps aside for it; before the end of the lanes one does so to its left', async (t) => {
  t.after(laid());
  const p = open({ markers: [mark('a', 2), mark('c', 3), mark('b', 3.95)], time: 2 });
  const aside = (id: string): string => flag(p, id).style.getPropertyValue('--pu-markers-aside');
  await stood();
  assert.equal(aside('a'), '19px');
  await down(ruler(p), xAt(2) + 8);
  assert.equal(aside('a'), '', 'as it leaves, and still over it');
  await move(xAt(1));
  await move(xAt(3) + 8);
  assert.equal(aside('c'), '', 'passing it');
  await up(xAt(3) + 8);
  assert.equal(Math.round(parseFloat(aside('c'))), 27, 'at rest beside it');
  p.set({ time: 3.9 });
  await stood();
  assert.ok(flag(p, 'b').hasAttribute('data-before'));
  assert.equal(Math.round(parseFloat(aside('b')) * 10) / 10, 28.2);
});

test('only a number that something lies over is hidden, of the seconds and of the bars, and none once the markers have gone from the timeline', async (t) => {
  t.after(laid());
  // The numbers of the seconds in the ruler's upper half, those of the bars on its foot, each in a box a little taller
  // than its figures, as a browser gives it.
  let top = 6;
  const range = dom.Range.prototype as unknown as { getBoundingClientRect(): DOMRect };
  const before = range.getBoundingClientRect;
  range.getBoundingClientRect = function (this: { startContainer?: Node }) {
    const el = this.startContainer as HTMLElement;
    const left = xAt(Number(/\* ([-\d.e]+)\)/.exec(el.style.left)![1]!)) + 3;
    const from = el.className === 'pu-timeline__measure' ? 14 : top;
    return { left, right: left + 12, top: from, bottom: from + 12, width: 12, height: 12 } as DOMRect;
  };
  t.after(() => void (range.getBoundingClientRect = before));
  const page = (given: Partial<MarkersProps> | null) =>
    h(Timeline, { length: LENGTH, fps: FPS, time: 0, tempo: 120, onTime: () => undefined, rows: ROWS }, h(Timeline.Ruler), h(Timeline.Playhead), h(Beats), given && h(Markers, { markers: [], onMarkersCommit: () => undefined, onWorkAreaCommit: () => undefined, ...given }));
  const covered = async (m: ReturnType<typeof mount>): Promise<string[]> => {
    await stood();
    return m.all('[data-covered]').map((el) => el.textContent!);
  };
  const m = mount(page({ markers: [mark('a', 1), mark('b', 2)] }));
  assert.deepEqual(await covered(m), ['1s', '2s'], 'a name covers the second under it, and not the bar on the foot');
  // The end of a long one stands on the foot: over the bar's number, not over the second's.
  m.render(page({ markers: [mark('a', 0.25, { long: 1.75 })] }));
  assert.deepEqual(await covered(m), ['bar 2']);
  // The grip of a loop under a finger is as tall as both.
  m.render(page({ workArea: { from: 0.5, to: 2 } }));
  assert.deepEqual(await covered(m), ['2s', 'bar 2']);
  // Other markers, and then none: the page is asked nothing in the middle of its drawing.
  const reads = readings();
  t.after(reads.stop);
  m.render(page({ markers: [mark('c', 1), mark('d', 3)], workArea: { from: 0.5, to: 2 } }));
  assert.deepEqual(reads.take(), []);
  assert.deepEqual(await covered(m), ['1s', '2s', '3s', 'bar 2']);
  assert.ok(reads.take().length > 0, 'where they stand is read once they do');
  m.render(page(null));
  assert.deepEqual([m.all('[data-covered]').length, reads.take()], [0, []]);
  await stood();
  assert.deepEqual(reads.take(), []);
  m.unmount();
  // Under a finger the names stand over the numbers, and cover none.
  top = 16;
  assert.deepEqual(await covered(mount(page({ markers: [mark('a', 1), mark('b', 2)] }))), []);
});

test('nothing is said of what did not happen, and each thing once', async () => {
  const p = open({ markers: [mark('a', 2, { name: 'Lands' })] });
  act(() => p.tab('a').focus());
  await strike('ArrowRight');
  assert.equal(said(), 'Move marker, 2.04 seconds', 'not that it stands on itself');
});
