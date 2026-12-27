// Markers and the span that loops, by the pointer and by the keys: added, moved, chosen and taken away, each one gesture
// and one commit, cancelled whole and refused without a trace; two of one name told apart; what every drag of the
// timeline holds to; the span set by its ends, dragged by them and whole, turned about, a frame long and cleared; the
// keyboard handed on by what goes; a server's page hydrated in silence.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, wait } from './clock.test-helper.ts';
import { CONSUMERS, judge, judgeTwo, newProbe, settle, typeInto, useConsumer, type Probe } from './consumers.test-helper.ts';
import { cleanup, hover, mount, rightClick } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, createRef, Fragment, StrictMode, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { HoldCommits } from './commit-hold.ts';
import { Markers, type Marker, type MarkersActs, type MarkersProps, type WorkArea } from './markers.ts';
import { MessagesProvider } from './messages-provider.ts';
import { down, focused, FPS, laid, LENGTH, mark, move, open, PPS, ROWS, said, stood, strike, tap, up, xAt, type Given } from './markers.test-helper.ts';
import { Timeline } from './timeline.ts';
import { type } from './typist.test-helper.ts';
import { useKeys } from './use-keys.ts';

afterEach(cleanup);

const frames = (n: number): number => Math.round((n / FPS) * 1e6) / 1e6;
const last = <T>(list: readonly T[]): T => list.at(-1)!;

test('M adds a marker at the playhead, on its frame, and opens its popover with its name chosen; one commit', async () => {
  const p = open({ time: 1.37 });
  act(() => p.m.find('.pu-timeline__ruler')!.focus());
  await strike('m');
  assert.equal(p.told.markers.length, 1);
  assert.equal(p.told.inputs.length, 0);
  const c = p.told.markers[0]!;
  assert.deepEqual([c.label, c.value, c.from], ['Add marker', [{ id: 'new1', t: 1.375, name: 'Marker 1' }], []]);
  assert.equal(said(), 'Add marker, 1.38 seconds');
  const field = p.m.find<HTMLInputElement>('.pu-markerpopover input')!;
  assert.ok(dom.document.activeElement === field, 'its name has the keyboard');
  assert.deepEqual([field.value, field.selectionStart, field.selectionEnd], ['Marker 1', 0, 8]);
  // Held, it is one marker.
  await act(async () => key(p.m.find('.pu-timeline__ruler')!, 'keydown', 'm'));
  for (let i = 0; i < 3; i += 1) await act(async () => key(p.m.find('.pu-timeline__ruler')!, 'keydown', 'm', { repeat: true }));
  assert.deepEqual(last(p.told.markers).value.map((m) => m.name), ['Marker 1', 'Marker 2']);
  assert.equal(p.told.markers.length, 2);
});

test('while it plays, M and the act add and choose, and open no name: the next M is another marker, not a letter in a field', async () => {
  const clock = (playing: boolean) => ({ now: () => 0, listen: () => () => undefined, playing });
  const transport = (playing: boolean) => h(Timeline.Transport, { playing, onPlay: () => undefined, time: 0, length: LENGTH });
  // It is known by the Timeline's clock, or by the Transport in it.
  for (const [how, given] of [
    ['the clock', (playing: boolean) => ({ timeline: { clock: clock(playing) } })],
    ['the transport', (playing: boolean) => ({ beside: transport(playing) })],
  ] as const) {
    const p = open({ time: 1, ...given(true) });
    const ruler = p.m.find('.pu-timeline__ruler')!;
    const chosen = (): (string | null)[] => p.m.all('.pu-markers__flag[data-chosen]').map((el) => el.getAttribute('data-pu-marker'));
    act(() => ruler.focus());
    for (const t of [1, 1.5, 2]) {
      p.set({ time: t });
      await strike('m');
    }
    assert.deepEqual(last(p.told.markers).value.map((m) => [m.t, m.name]), [[1, 'Marker 1'], [1.5, 'Marker 2'], [2, 'Marker 3']], how);
    assert.equal(p.told.markers.length, 3);
    assert.ok(!p.m.find('.pu-markerpopover') && dom.document.activeElement === ruler, 'the keyboard stays where it was');
    assert.deepEqual(chosen(), ['new3']);
    await strike('Backspace');
    assert.deepEqual(last(p.told.markers).value.map((m) => m.id), ['new1', 'new2'], 'a slip is taken back by one key');
    await act(async () => p.acts.add(3));
    assert.ok(!p.m.find('.pu-markerpopover') && chosen()[0] === 'new4');
    // A line of the menu is asked for one marker: it opens the name, as at rest.
    rightClick(ruler, xAt(3.5));
    await act(async () => p.m.all('[role="menuitem"]').find((el) => el.textContent!.includes('Add a marker here'))!.click());
    await wait(20);
    assert.ok(p.m.find('.pu-markerpopover'));
    p.m.unmount();
    const q = open({ time: 1, ...given(false) });
    act(() => q.m.find('.pu-timeline__ruler')!.focus());
    await strike('m');
    assert.ok(q.m.find('.pu-markerpopover'), `at rest, ${how}`);
    q.m.unmount();
  }
});

test('B and N set the ends of the loop at the playhead, turned about where they cross; Clear takes it away: each one commit', async () => {
  const p = open({ time: 2.6 });
  act(() => p.m.find('.pu-timeline__ruler')!.focus());
  await strike('b');
  // The other end is the length's own, as there was none.
  assert.deepEqual(last(p.told.areas).value, { from: frames(62), to: 4 });
  assert.equal(last(p.told.areas).label, 'Loop from here');
  assert.equal(said(), 'Loops from 2.58 to 4.00 seconds');
  p.set({ area: null, time: 0 });
  p.set({ area: { from: 2.583333, to: 3 }, time: 0.4 });
  await strike('n');
  assert.deepEqual(last(p.told.areas).value, { from: frames(10), to: 2.583333 }, 'past its start: turned about');
  assert.equal(said(), 'Loops from 0.42 to 2.58 seconds');
  assert.equal(p.told.areas.length, 2);
  rightClick(p.m.find('.pu-timeline__ruler')!, xAt(3));
  const clear = p.m.all('[role="menuitem"]').find((el) => /Clear the loop range/.test(el.textContent!))!;
  await act(async () => clear.click());
  assert.ok(last(p.told.areas).value === null);
  assert.equal(p.told.areas.length, 3);
  assert.equal(said(), 'Clear the loop range');
  assert.ok(!p.m.find('.pu-workarea') && !p.m.find('.pu-workarea__shade'));
  assert.equal(p.told.spans.length, 0, 'no moves: each is one step');
});

test('a flag dragged holds to a key 5 px off, ⌃ lets it go, Esc brings it back; let go it is one commit, drawn everywhere without React', async () => {
  for (const applies of ['all', 'commits'] as const) {
    const p = open({ markers: [mark('a', 2.5, { hue: 4 }), mark('b', 3.5)], applies });
    await down(p.tab('a'), xAt(2.5) + 6);
    await move(xAt(2.5) + 4);
    assert.ok(!p.root().hasAttribute('data-dragging'), 'three pixels of slop');
    await move(xAt(1) + 6 + 5);
    assert.equal(p.root().getAttribute('data-dragging'), 'marker');
    assert.equal(p.guide(), 'key');
    assert.equal(last(p.told.inputs)[0]!.t, 1);
    assert.deepEqual(p.drawn('a'), [1, 1], 'on the ruler and through the lanes');
    assert.equal(p.m.find('.pu-timeline__moment')!.textContent, '1.00 s');
    await move(xAt(1) + 6 + 15, { ctrlKey: true });
    assert.equal(p.guide(), 'none');
    assert.deepEqual(p.drawn('a'), [frames(26), frames(26)], 'on a frame wherever it is');
    // Esc: back where it was, nothing kept.
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    assert.deepEqual(p.drawn('a'), [2.5, 2.5]);
    assert.equal(p.told.markers.length, 0);
    assert.deepEqual(p.told.cancels, [[mark('a', 2.5, { hue: 4 }), mark('b', 3.5)]]);
    assert.ok(!p.root().hasAttribute('data-dragging') && !p.root().hasAttribute('data-drag'));
    await move(xAt(3));
    await up(xAt(3));
    assert.equal(p.told.markers.length + p.told.areas.length + p.told.times.length, 0, 'the rest of the travel is nobody’s');
    // Past another, and let go.
    await down(p.tab('a'), xAt(2.5) + 6);
    await move(xAt(3) + 6);
    await move(xAt(3.75) + 6);
    await up(xAt(3.75) + 6);
    assert.equal(p.told.markers.length, 1);
    const c = last(p.told.markers);
    assert.deepEqual([c.label, c.value.map((m) => m.t), c.from.map((m) => m.t)], ['Move marker', [3.75, 3.5], [2.5, 3.5]]);
    assert.equal(said(), 'Move marker, 3.75 seconds');
    assert.deepEqual(p.drawn('a'), [3.75, 3.75]);
    assert.equal(p.told.times.length, 0, 'the playhead stays');
    assert.equal(focused(), 'a');
    p.m.unmount();
  }
});

test('a press chooses a marker and brings the playhead to it; a second press, or ↵, opens its popover; Esc and a press on the ruler let it go', async () => {
  const p = open({ markers: [mark('a', 1.5), mark('b', 2.5)] });
  await tap(p.tab('a'), xAt(1.5) + 6);
  assert.deepEqual(p.told.times, [[1.5, 'jump']]);
  assert.equal(p.told.markers.length + p.told.inputs.length + p.told.cancels.length, 0);
  assert.ok(p.m.all('[data-pu-marker="a"]').every((el) => el.hasAttribute('data-chosen')), 'its flag and its line');
  assert.equal(p.tab('a').getAttribute('aria-current'), 'true');
  assert.equal(focused(), 'a');
  await tap(p.tab('b'), xAt(2.5) + 6);
  assert.equal(p.m.all('.pu-markers__flag[data-chosen]').length, 1);
  assert.ok(!p.m.find('.pu-markerpopover'), 'two presses on two flags are no double press');
  await tap(p.tab('b'), xAt(2.5) + 6);
  assert.ok(p.m.find('.pu-markerpopover'));
  assert.deepEqual(p.told.times, [[1.5, 'jump'], [2.5, 'jump']], 'the second press opens, and moves nothing');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  assert.ok(!p.m.find('.pu-markerpopover'));
  assert.equal(focused(), 'b');
  await strike('Enter');
  assert.ok(p.m.find('.pu-markerpopover'), '↵ on the chosen one');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await strike('Escape');
  assert.equal(p.m.all('[data-chosen]').length, 0);
  await tap(p.tab('a'), xAt(1.5) + 6);
  await tap(p.m.find('.pu-timeline__ruler')!, xAt(3));
  assert.equal(p.m.all('[data-chosen]').length, 0);
  assert.equal(p.told.markers.length, 0, 'none of this is a change');
});

test('a mouse beside a marker takes the nearest, as far as the scope asks of a target; past that, and below it, the press is the ruler’s', async (t) => {
  t.after(laid());
  const p = open({ markers: [mark('a', 1.5), mark('b', 1.6)], area: { from: 3, to: 3.5 } });
  p.m.find('.pu-markers')!.style.setProperty('--pu-target', '20px');
  /** A press on the ruler far from them all, which lets go, so that none is the second of a double press; and one there. */
  const beside = async (x: number, y: number): Promise<string> => {
    await tap(p.m.find('.pu-timeline__ruler-lane')!, xAt(4.5), { y: 8 });
    await tap(p.m.find('.pu-timeline__ruler-lane')!, x, { y });
    return p.m.all('.pu-markers__flag[data-chosen]').map((el) => el.dataset.puMarker).join(' ');
  };
  const [first, second] = [p.tab('a').getBoundingClientRect(), p.tab('b').getBoundingClientRect()];
  const middle = (box: DOMRect): number => box.left + box.width / 2;
  assert.equal(await beside(middle(first) - 9.5, 8), 'a', 'a name drawn 16 px wide is reached for 10 px from its middle');
  assert.deepEqual(last(p.told.times), [1.5, 'jump']);
  assert.equal(await beside(middle(first) - 11, 8), '');
  assert.equal(await beside(middle(second) + 9.5, 18), 'b', 'under its drawing too, 20 px from the ruler’s top');
  assert.equal(await beside(middle(second) + 9.5, 22), '');
  assert.equal(await beside((first.right + second.left) / 2 - 3, 8), 'a', 'between two, the one within reach');
  assert.equal(await beside((first.right + second.left) / 2 + 5, 8), 'b');
  // An end of the loop is reached from the ruler's foot.
  await tap(p.m.find('.pu-timeline__ruler-lane')!, xAt(3.5) + 3 + 9.5, { y: 20 });
  assert.deepEqual(last(p.told.times), [3.5, 'jump']);
  assert.equal(p.told.markers.length + p.told.areas.length, 0, 'none of this is a change');
});

test('two markers of one name, in one frame, are two: each commit tells them by their ids', async () => {
  const twin = (id: string): Marker => ({ id, t: 2, name: 'Alike' });
  const p = open({ markers: [twin('x'), twin('y')] });
  const alike = p.m.all('.pu-markers__tab');
  assert.equal(alike.length, 2);
  assert.ok(alike.every((el) => el.getAttribute('aria-label') === 'Alike, marker at 2.00 seconds'));
  await down(p.tab('y'), xAt(2) + 12);
  await move(xAt(2.5) + 12);
  await up(xAt(2.5) + 12);
  assert.deepEqual(last(p.told.markers).value, [twin('x'), { ...twin('y'), t: 2.5 }]);
  assert.deepEqual([p.drawn('x'), p.drawn('y')], [[2, 2], [2.5, 2.5]]);
  act(() => p.tab('x').focus());
  await strike('Delete');
  assert.deepEqual(last(p.told.markers).value.map((m) => m.id), ['y']);
});

test('by the keys: ← and → a frame, ⇧ ten, a held key one commit as it comes up; Esc takes it back; ↑ and ↓ go from flag to flag', async () => {
  const p = open({ markers: [mark('b', 2.5), mark('a', 1)] });
  act(() => p.tab('b').focus());
  await strike('ArrowRight');
  assert.deepEqual(last(p.told.markers).value.map((m) => m.t), [frames(61), 1]);
  assert.equal(said(), 'Move marker, 2.54 seconds');
  await strike('ArrowLeft', { shiftKey: true });
  assert.equal(last(p.told.markers).value[0]!.t, frames(51));
  assert.equal(p.told.markers.length, 2);
  // Held: every repeat a move, one commit.
  const inputs = p.told.inputs.length;
  await act(async () => key(p.tab('b'), 'keydown', 'ArrowRight'));
  for (let i = 0; i < 4; i += 1) await act(async () => key(p.tab('b'), 'keydown', 'ArrowRight', { repeat: true }));
  assert.equal(p.told.inputs.length, inputs + 5);
  assert.equal(p.told.markers.length, 2);
  assert.deepEqual(p.drawn('b'), [frames(56), frames(56)]);
  await act(async () => key(p.tab('b'), 'keyup', 'ArrowRight'));
  assert.equal(p.told.markers.length, 3);
  assert.deepEqual([last(p.told.markers).value[0]!.t, last(p.told.markers).from[0]!.t], [frames(56), frames(51)]);
  // Taken back in the middle: what the key still repeats is nothing.
  await act(async () => key(p.tab('b'), 'keydown', 'ArrowLeft'));
  await act(async () => key(p.tab('b'), 'keydown', 'Escape'));
  await act(async () => key(p.tab('b'), 'keydown', 'ArrowLeft', { repeat: true }));
  await act(async () => key(p.tab('b'), 'keyup', 'ArrowLeft'));
  assert.equal(p.told.markers.length, 3);
  assert.equal(p.told.cancels.length, 1);
  assert.deepEqual(p.drawn('b'), [frames(56), frames(56)]);
  // The flags in the order of their moments, whatever the list's.
  await strike('ArrowUp');
  assert.equal(focused(), 'a');
  await strike('ArrowUp');
  assert.equal(focused(), 'a', 'no farther');
  await strike('ArrowDown');
  assert.equal(focused(), 'b');
  assert.deepEqual(p.m.all('.pu-markers__tab').map((el) => el.tabIndex), [-1, 0], 'one stop for ⇥');
  // The application's own shortcuts are left alone.
  await strike('ArrowLeft', { metaKey: true });
  assert.equal(p.told.markers.length, 3);
  assert.equal(p.told.times.length, 0, 'none of them moved the playhead');
  // At the end of its way nothing begins.
  p.set({ markers: [mark('b', 4)] });
  await strike('ArrowRight');
  assert.equal(p.told.markers.length + p.told.cancels.length, 4);
});

test('a long marker: its end is a slider, dragged and stepped; the whole goes by its flag, held by either end, and stays inside the length', async () => {
  const p = open({ markers: [mark('a', 2, { long: 1 }), mark('b', 0.5)] });
  const end = p.end('a');
  assert.deepEqual(['role', 'aria-label', 'aria-valuemin', 'aria-valuenow', 'aria-valuemax', 'aria-valuetext'].map((n) => end.getAttribute(n)), ['slider', 'A, its end', '2', '3', '4', '1.00 seconds long']);
  assert.ok(!p.m.find('[data-pu-marker="b"] .pu-markers__end'), 'a moment has none');
  await down(end, xAt(3) + 2);
  await move(xAt(3.5) + 2);
  assert.equal(p.root().getAttribute('data-dragging'), 'marker');
  assert.equal(p.m.find('.pu-timeline__moment')!.textContent, '3.50 s', 'the moment of what is dragged');
  await up(xAt(3.5) + 2);
  assert.deepEqual(last(p.told.markers).value[0], mark('a', 2, { long: 1.5 }));
  assert.equal(last(p.told.markers).label, 'Change marker length');
  assert.equal(said(), 'Change marker length, 1.50 seconds long');
  // Down to its own moment it is a moment again, with no length of nought; its flag has the keyboard then.
  await down(p.end('a'), xAt(3.5) + 2);
  await move(xAt(1) + 2);
  await up(xAt(1) + 2);
  assert.deepEqual(last(p.told.markers).value[0], mark('a', 2));
  assert.ok(!('long' in last(p.told.markers).value[0]!));
  assert.equal(focused(), 'a');
  assert.ok(dom.document.activeElement === p.tab('a'));

  p.set({ markers: [mark('a', 1, { long: 1 }), mark('b', 3)] });
  act(() => p.end('a').focus());
  await strike('ArrowUp');
  assert.equal(last(p.told.markers).value[0]!.long, frames(25));
  await strike('Home');
  assert.deepEqual(last(p.told.markers).value[0], mark('a', 1));
  // Whole: its end comes to the other marker first, and that holds it.
  p.set({ markers: [mark('a', 1, { long: 1 }), mark('b', 3.2)] });
  await down(p.tab('a'), xAt(1) + 4);
  await move(xAt(1.5) + 4);
  await move(xAt(2.2) + 4 + 5);
  assert.equal(p.guide(), 'marker');
  assert.equal(last(p.told.inputs)[0]!.t, frames(53), '3.2 is no frame: the nearest to it');
  assert.equal(p.m.find('.pu-timeline__moment')!.textContent, '2.21 s');
  await move(xAt(3.9) + 4);
  assert.equal(last(p.told.inputs)[0]!.t, 3, 'its end stops at the length’s');
  await up(xAt(3.9) + 4);
  assert.deepEqual(last(p.told.markers).value[0], mark('a', 3, { long: 1 }));
});

test('the loop dragged by its ends and by its foot, turned about past the other end, never under a frame; by the keys the same', async () => {
  const p = open({ area: { from: 1, to: 2 } });
  assert.deepEqual(p.span(), [1, 1, 1, 2], 'the band, and the lanes shaded to its start and from its end');
  await down(p.loop('from'), xAt(1) - 2, { y: 20 });
  await move(xAt(1.75) - 2);
  assert.equal(p.root().getAttribute('data-dragging'), 'work-start');
  assert.deepEqual(p.span(), [1.75, 0.25, 1.75, 2]);
  await move(xAt(2) - 2);
  assert.deepEqual(last(p.told.spans), { from: frames(47), to: 2 }, 'at the other end: a frame before it');
  await move(xAt(3) - 2);
  assert.deepEqual(last(p.told.spans), { from: 2, to: 3 });
  assert.equal(p.root().getAttribute('data-dragging'), 'work-end', 'it is the end now');
  await up(xAt(3) - 2);
  assert.equal(p.told.areas.length, 1);
  assert.deepEqual([last(p.told.areas).label, last(p.told.areas).value, last(p.told.areas).from], ['Loop start', { from: 2, to: 3 }, { from: 1, to: 2 }]);
  assert.equal(said(), 'Loops from 2.00 to 3.00 seconds');
  assert.equal(dom.document.activeElement?.getAttribute('data-pu-moment'), 'to', 'the keyboard is on the end it has become');
  // Whole, by its foot: as long as it was, held by the end that is nearer, and stopped at the length's.
  await down(p.loop('area'), xAt(2.5), { y: 24 });
  await move(xAt(1.5));
  await move(xAt(1) + 4);
  assert.equal(p.root().getAttribute('data-dragging'), 'work');
  assert.deepEqual(last(p.told.spans), { from: 0.5, to: 1.5 }, 'on the bar, by both its ends');
  assert.equal(p.guide(), 'edge');
  await move(xAt(0));
  assert.deepEqual(last(p.told.spans), { from: 0, to: 1 });
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.deepEqual(last(p.told.cancels), { from: 2, to: 3 });
  assert.deepEqual(p.span(), [2, 1, 2, 3]);
  await up(xAt(0));
  assert.equal(p.told.areas.length, 1);
  // The keys: an end past the other is the other, and so goes on.
  p.set({ area: { from: 1, to: frames(26) } });
  act(() => p.loop('from').focus());
  for (let i = 0; i < 4; i += 1) await act(async () => key(p.loop('from'), 'keydown', 'ArrowRight', { repeat: i > 0 }));
  await act(async () => key(p.loop('from'), 'keyup', 'ArrowRight'));
  assert.deepEqual(last(p.told.areas).value, { from: frames(26), to: frames(28) });
  assert.equal(dom.document.activeElement?.getAttribute('data-pu-moment'), 'to');
  await strike('ArrowUp');
  assert.deepEqual(last(p.told.areas).value, { from: frames(26), to: frames(29) });
  act(() => p.loop('area').focus());
  await strike('PageDown');
  assert.deepEqual(last(p.told.areas).value, { from: frames(50), to: frames(53) });
  await strike('End');
  assert.deepEqual(last(p.told.areas).value, { from: frames(93), to: 4 });
  const [from, to, area] = (['from', 'to', 'area'] as const).map((piece) => ['role', 'aria-label', 'aria-valuenow', 'aria-valuetext'].map((n) => p.loop(piece).getAttribute(n)));
  assert.deepEqual(from, ['slider', 'Loop from', '3.875', '3.88 seconds, frame 93']);
  assert.deepEqual(to, ['slider', 'Loop to', '4', '4.00 seconds, frame 96']);
  assert.deepEqual(area, ['slider', 'Move the loop range', '3.875', 'Loops from 3.88 to 4.00 seconds']);
  await strike('Backspace');
  assert.ok(p.m.find('.pu-workarea'), '⌫ is not for the span, nor for the keys behind it');
});

test('the rest of the band is the ruler’s: a press inside the loop scrubs, and moves nothing of it', async (t) => {
  t.after(laid());
  const p = open({ area: { from: 1, to: 3 } });
  await down(p.m.find('.pu-timeline__ruler')!, xAt(2));
  await move(xAt(2.5));
  await up(xAt(2.5));
  assert.deepEqual(p.told.times, [[2.5, 'scrub']]);
  assert.equal(p.told.spans.length + p.told.areas.length, 0);
  // A press on its foot that goes nowhere chooses it, and brings the playhead under the pointer.
  await tap(p.loop('area'), xAt(1.5), { y: 24 });
  assert.deepEqual(last(p.told.times), [1.5, 'scrub']);
  assert.ok(p.m.find('.pu-workarea')!.hasAttribute('data-chosen'));
  await tap(p.loop('to'), xAt(3) + 2, { y: 24 });
  assert.deepEqual(last(p.told.times), [3, 'jump'], 'and on a grip, to its moment');
  assert.equal(p.told.areas.length, 0);
});

test('keys, bars and the playhead hold to markers, to the end of a long one and to the loop’s ends; with snap false to none of them', async () => {
  const given = { markers: [mark('a', 2, { name: 'Lands' }), mark('c', 2.5, { long: 0.3 })], area: { from: 3.2, to: 3.7 } };
  /** Drags a key to 5 px from a moment, and says where it is held and what the drag says. */
  const held = async (p: ReturnType<typeof open>, t: number): Promise<[string, string]> => {
    await down(p.m.find('[data-pu-key="k"]')!, xAt(1), { y: 60 });
    await move(xAt(1.2), { y: 60 });
    await move(xAt(t) + 5, { y: 60 });
    const seen: [string, string] = [p.guide(), p.m.find('[data-held] [data-pu-tag]')!.textContent!];
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    await up(xAt(t) + 5, { y: 60 });
    return seen;
  };
  const p = open(given);
  assert.deepEqual(await held(p, 2), ['marker', '2.00 s · at Lands']);
  assert.deepEqual(await held(p, 2.8), ['marker', '2.79 s'], 'a long one by its end too');
  assert.deepEqual(await held(p, 3.2), ['work-area', '3.21 s · at the loop start']);
  assert.deepEqual(await held(p, 3.7), ['work-area', '3.71 s · at the loop end']);
  // The bar, whole; and the playhead, scrubbed.
  await down(p.m.find('[data-pu-bar="title"]')!, xAt(0.75), { y: 40 });
  await move(xAt(1), { y: 40 });
  await move(xAt(2.25) - 4, { y: 40 });
  assert.equal(p.guide(), 'marker', 'its start, four pixels before 2');
  await up(xAt(2.25) - 4, { y: 40 });
  assert.deepEqual(p.told.bars, [2]);
  await down(p.m.find('.pu-timeline__ruler')!, xAt(3));
  await move(xAt(2) - 5);
  assert.equal(p.guide(), 'marker');
  assert.equal(last(p.told.scrubs), 2);
  await up(xAt(2) - 5);
  p.m.unmount();
  const off = open({ ...given, props: { snap: false } });
  assert.equal((await held(off, 2))[0], 'none');
  assert.equal((await held(off, 3.2))[0], 'none');
});

test('a marker holds to the playhead, to keys and to the others, never to itself, nor to its own end', async () => {
  const p = open({ time: 3, markers: [mark('a', 2, { long: 0.5 }), mark('b', 3.5)], area: { from: 0.2, to: 0.3 } });
  await down(p.tab('a'), xAt(2) + 6);
  await move(xAt(2) + 6 + 5);
  assert.equal(p.guide(), 'none', 'not to where it stood');
  for (const [t, kind] of [[3, 'playhead'], [3.5, 'marker'], [1, 'key'], [0.5, 'edge'], [0, 'end']] as const) {
    await move(xAt(t) + 6 + 3);
    assert.equal(p.guide(), kind, `at ${t}`);
    assert.equal(last(p.told.inputs)[0]!.t, t);
  }
  await move(xAt(2.6) + 6, { shiftKey: true });
  assert.equal(p.guide(), 'none');
  await move(xAt(2.5) + 6 + 3, { shiftKey: true });
  assert.equal(p.guide(), 'playhead', '⇧: the playhead alone, by its far end');
  assert.equal(last(p.told.inputs)[0]!.t, 2.5);
  await up(xAt(2.5) + 6 + 3);
});

// ------------------------------------------------------------------------------------- what goes, and what is refused

test('a marker that leaves with the keyboard on it hands it to the next, else to the one before, else to the ruler, whoever takes it out', async () => {
  const three = [mark('a', 1), mark('b', 2), mark('c', 3)];
  const p = open({ markers: three });
  act(() => p.tab('b').focus());
  await strike('Backspace');
  assert.deepEqual([last(p.told.markers).label, last(p.told.markers).value.map((m) => m.id)], ['Delete marker', ['a', 'c']]);
  assert.equal(said(), 'Delete marker, B');
  assert.equal(focused(), 'c');
  await strike('Backspace');
  assert.equal(focused(), 'a', 'none after it: the one before');
  await strike('Backspace');
  assert.ok(dom.document.activeElement === p.m.find('.pu-timeline__ruler'), 'the last: the ruler');
  // By its menu, opened with the keys.
  p.set({ markers: three });
  act(() => p.tab('b').focus());
  await strike('F10', { shiftKey: true });
  const line = (name: string): HTMLElement => p.m.all('[role="menuitem"]').find((el) => el.textContent!.includes(name))!;
  await act(async () => line('Delete marker').click());
  await wait(20);
  assert.equal(focused(), 'c');
  // By the bin of its popover.
  await strike('Enter');
  assert.ok(p.m.find('.pu-markerpopover'));
  await act(async () => p.m.find('.pu-popover button[aria-label="Delete marker"]')!.click());
  await wait(20);
  assert.ok(!p.m.find('.pu-markerpopover'), 'the popover goes with it');
  assert.equal(focused(), 'a');
  // By the application: under the keyboard, with its menu open, and with its popover open.
  p.set({ markers: three });
  act(() => p.tab('b').focus());
  p.set({ markers: [three[0]!, three[2]!] });
  await wait(20);
  assert.equal(focused(), 'c');
  p.set({ markers: three });
  act(() => p.tab('b').focus());
  await strike('F10', { shiftKey: true });
  p.set({ markers: [three[0]!, three[2]!] });
  await wait(20);
  assert.ok(!p.m.find('[role="menu"]'), 'its menu goes with it');
  assert.equal(focused(), 'c');
  // With its menu open by the other button, while another had the keyboard: the one in its place, not that one.
  const four = [...three, mark('d', 3.5)];
  p.set({ markers: four });
  act(() => p.tab('d').focus());
  rightClick(p.tab('b'), xAt(2) + 6, 8);
  assert.ok(p.m.find('[role="menu"]'));
  p.set({ markers: [four[0]!, four[2]!, four[3]!] });
  await wait(20);
  assert.equal(focused(), 'c');
  p.set({ markers: three });
  act(() => p.tab('b').focus());
  await strike('Enter');
  p.set({ markers: [three[0]!, three[2]!] });
  await wait(20);
  assert.ok(!p.m.find('.pu-markerpopover'));
  assert.equal(focused(), 'c');
  // One that goes elsewhere takes no focus with it.
  p.set({ markers: three });
  act(() => p.m.find('.pu-timeline__ruler')!.focus());
  p.set({ markers: [three[0]!] });
  await wait(20);
  assert.ok(dom.document.activeElement === p.m.find('.pu-timeline__ruler'));
});

test('a marker that comes back has the keyboard it went with, however many went and however they were deleted: ⌫ takes the one that is drawn as chosen', async () => {
  const three = [mark('a', 1), mark('b', 2), mark('c', 3)];
  const p = open({ markers: three });
  const ids = (): string[] => last(p.told.markers).value.map((m) => m.id);
  const chosen = (): (string | null)[] => p.m.all('.pu-markers__flag[data-chosen]').map((el) => el.getAttribute('data-pu-marker'));
  await tap(p.tab('a'), xAt(1) + 6);
  await strike('Backspace');
  assert.deepEqual([focused(), chosen()], ['b', []]);
  p.set({ markers: three });
  assert.deepEqual([focused(), chosen()], ['a', ['a']]);
  await strike('Backspace');
  assert.deepEqual(ids(), ['b', 'c'], 'the one that is drawn as chosen');
  // Two deleted come back one after the other, each as it went.
  await strike('Backspace');
  assert.deepEqual([ids(), focused()], [['c'], 'c']);
  p.set({ markers: three.slice(1) });
  assert.equal(focused(), 'b');
  p.set({ markers: three });
  assert.deepEqual([focused(), chosen()], ['a', ['a']]);
  // Both at once: it is as it was before either went, and the keyboard comes by no other.
  await strike('Backspace');
  await strike('Backspace');
  assert.deepEqual([ids(), focused()], [['c'], 'c']);
  const came: unknown[] = [];
  const hear = (event: Event): void => void came.push((event.target as Element).closest('[data-pu-marker]')?.getAttribute('data-pu-marker'));
  p.root().addEventListener('focusin', hear);
  p.set({ markers: three });
  p.root().removeEventListener('focusin', hear);
  assert.deepEqual([came, focused(), chosen()], [['a'], 'a', ['a']]);
  // By its menu, whatever had the keyboard before, and by the bin of its popover.
  act(() => p.tab('c').focus());
  await down(p.tab('a'), xAt(1) + 6, { button: 2 });
  await act(async () => p.tab('a').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: xAt(1) + 6, clientY: 8 })));
  await up(xAt(1) + 6);
  await act(async () => p.m.all('[role="menuitem"]').find((el) => el.textContent!.includes('Delete marker'))!.click());
  await wait(20);
  assert.deepEqual([ids(), focused()], [['b', 'c'], 'b'], 'the next to the one that went');
  p.set({ markers: three });
  assert.deepEqual([focused(), chosen()], ['a', ['a']]);
  await strike('Enter');
  await act(async () => p.m.find('.pu-popover button[aria-label="Delete marker"]')!.click());
  await wait(20);
  assert.equal(focused(), 'b');
  p.set({ markers: three });
  assert.deepEqual([focused(), chosen()], ['a', ['a']]);
});

test('what comes back takes the keyboard from nobody who has gone on: to another flag, there and back, to one chosen since, or to the ruler', async () => {
  const three = [mark('a', 1), mark('b', 2), mark('c', 3)];
  const p = open({ markers: three });
  /** The first is chosen and deleted, and the second has the keyboard. */
  const without = async (): Promise<void> => {
    p.set({ markers: three });
    await wait(520);
    await tap(p.tab('a'), xAt(1) + 6);
    await strike('Backspace');
    assert.deepEqual([last(p.told.markers).value.map((m) => m.id), focused()], [['b', 'c'], 'b']);
  };
  await without();
  await strike('ArrowDown');
  assert.equal(focused(), 'c');
  p.set({ markers: three });
  assert.equal(focused(), 'c');
  await without();
  await strike('ArrowDown');
  await strike('ArrowUp');
  p.set({ markers: three });
  assert.equal(focused(), 'b');
  // Chosen where the keyboard was already.
  await without();
  await tap(p.tab('b'), xAt(2) + 6);
  p.set({ markers: three });
  assert.equal(focused(), 'b');
  await strike('Backspace');
  assert.deepEqual(last(p.told.markers).value.map((m) => m.id), ['a', 'c']);
  // The last one went, and the ruler had it: that is a control of its own, which may be in use since.
  p.set({ markers: [three[0]!] });
  await tap(p.tab('a'), xAt(1) + 6);
  await strike('Backspace');
  const ruler = p.m.find('.pu-timeline__ruler')!;
  assert.ok(dom.document.activeElement === ruler);
  p.set({ markers: [three[0]!] });
  assert.ok(dom.document.activeElement === ruler);
  await strike('Backspace');
  assert.deepEqual(last(p.told.markers).value, [], 'the one that is drawn as chosen, from there too');
  // It was handed on once: left for nothing, the keyboard is not taken again by what is drawn next.
  act(() => ruler.blur());
  p.set({ time: 2 });
  await wait(20);
  assert.ok(dom.document.activeElement === dom.document.body);
});

test('a chosen marker answers ⌫ and Esc from anywhere in the timeline, unless keys are chosen: then those do', async () => {
  const p = open({ markers: [mark('a', 2)] });
  await tap(p.tab('a'), xAt(2) + 6);
  act(() => p.m.find('.pu-timeline__ruler')!.focus());
  await strike('Delete');
  assert.deepEqual(last(p.told.markers).value, []);
  p.m.unmount();
  const q = open({ markers: [mark('a', 2)] });
  await tap(q.tab('a'), xAt(2) + 6);
  await tap(q.m.find('[data-pu-key="k"]')!, xAt(1), { y: 60 });
  act(() => q.m.find('.pu-timeline__ruler')!.focus());
  await strike('Delete');
  assert.equal(q.told.markers.length, 0);
  assert.ok(q.told.keys.length === 1 && !q.m.find('[data-pu-key="k"]'), 'the key, which was chosen since');
});

test('refused, a change leaves nothing of itself: neither a drag, nor the keys, nor a new marker, nor one deleted', async () => {
  const before = [mark('a', 2, { hue: 3 }), mark('b', 3)];
  const p = open({ markers: before, area: { from: 0.5, to: 1.5 }, answers: () => false });
  await down(p.tab('a'), xAt(2) + 6);
  await move(xAt(2.5) + 6);
  await up(xAt(2.5) + 6);
  assert.equal(p.told.markers.length, 1);
  assert.deepEqual(p.drawn('a'), [2, 2]);
  act(() => p.tab('a').focus());
  await strike('ArrowRight');
  assert.deepEqual(p.drawn('a'), [2, 2]);
  await strike('Delete');
  assert.equal(focused(), 'a', 'the keyboard stays where it was');
  await strike('m');
  assert.equal(p.told.markers.length, 4);
  assert.equal(p.m.all('.pu-markers__flag').length, 2);
  await wait(20);
  assert.ok(!p.m.find('.pu-markerpopover'), 'no popover for one that is not there');
  await strike('b');
  await strike('n');
  await down(p.loop('to'), xAt(1.5) + 2, { y: 20 });
  await move(xAt(2) + 2);
  await up(xAt(2) + 2);
  assert.equal(p.told.areas.length, 3);
  assert.deepEqual(p.span(), [0.5, 1, 0.5, 1.5]);
  assert.equal(said(), '', 'nothing is said of what did not happen');
  assert.deepEqual(p.now(), { markers: before, area: { from: 0.5, to: 1.5 }, time: 0 });
  assert.ok(!p.root().hasAttribute('data-dragging') && !p.root().hasAttribute('data-drag'));
});

test('one outside a scene made shorter is neither drawn nor held to, and stays in the list through every change', async () => {
  const far = mark('far', 3.5);
  const p = open({ markers: [mark('a', 1), far], area: { from: 2.5, to: 3.8 } });
  act(() => p.tab('far').focus());
  p.set({ length: 2 });
  await wait(20);
  assert.equal(p.m.all('.pu-markers__flag').length, 1);
  assert.ok(!p.m.find('.pu-workarea') && !p.m.find('.pu-workarea__shade'), 'nor a loop that is all outside');
  assert.equal(focused(), 'a');
  await strike('ArrowRight');
  assert.deepEqual(last(p.told.markers).value[1], far);
  // N at 0 sets the end of a loop that begins at 0, as there is none here: a frame at least.
  await strike('n');
  assert.deepEqual(last(p.told.areas).value, { from: 0, to: frames(1) });
  p.set({ length: LENGTH });
  assert.deepEqual(p.drawn('far'), [3.5, 3.5]);
});

test('without its commits it is drawn and held to only: no drag, no keys, no lines of its own; a press still goes to a marker', async () => {
  const p = open({ markers: [mark('a', 2)], area: { from: 1, to: 3 }, readonly: true });
  await down(p.tab('a'), xAt(2) + 6);
  await move(xAt(2.5) + 6);
  await up(xAt(2.5) + 6);
  assert.deepEqual(p.drawn('a'), [2, 2]);
  assert.deepEqual(last(p.told.times)[1], 'scrub', 'its travel is the ruler’s');
  await tap(p.tab('a'), xAt(2) + 6);
  assert.deepEqual(last(p.told.times), [2, 'jump']);
  assert.ok(p.m.find('.pu-markers__flag')!.hasAttribute('data-chosen'));
  await tap(p.tab('a'), xAt(2) + 6);
  for (const name of ['m', 'b', 'n', 'Delete', 'Enter', 'ArrowRight']) await strike(name);
  assert.ok(!p.m.find('.pu-markerpopover') && !p.m.find('.pu-markers__end') && !p.m.find('.pu-workarea [role="slider"]'));
  assert.equal(p.m.find('.pu-workarea')!.getAttribute('role'), 'img');
  assert.equal(p.m.find('.pu-workarea')!.getAttribute('aria-label'), 'Loops from 1.00 to 3.00 seconds');
  for (const el of [p.tab('a'), p.m.find('.pu-timeline__ruler')!]) {
    rightClick(el, xAt(2));
    const lines = p.m.all('[role^="menuitem"]').map((line) => line.textContent!);
    assert.ok(lines.length > 0 && !lines.some((line) => /marker|loop|Rename/i.test(line)), lines.join());
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  }
  assert.equal(p.m.all('.pu-markers__flag').length, 1);
  assert.equal(p.now().markers.length, 1);
});

// ------------------------------------------------------------------------------------------- menus, words and acts

test('a marker’s menu is one, by a right click, by ⇧ F10 and held under a finger; the ruler’s has a marker and the loop at the moment under it', async () => {
  const p = open({ markers: [mark('a', 2, { name: 'Lands' }), mark('b', 3)] });
  const words = (): string[] => p.m.all('[role="menuitem"] .pu-menu__word').map((el) => el.textContent!);
  const own = ['Rename', 'Colour', 'Long…', 'Delete marker'];
  rightClick(p.tab('a'));
  assert.deepEqual(words(), own);
  assert.equal(p.m.find('[role="menu"]')!.getAttribute('aria-label'), 'Lands · 2.00 s');
  assert.ok(p.m.find('.pu-markers__flag[data-pu-marker="a"]')!.hasAttribute('data-chosen'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  act(() => p.tab('b').focus());
  await strike('F10', { shiftKey: true });
  assert.deepEqual(words(), own);
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await wait(10);
  assert.equal(focused(), 'b');
  // On the ruler: at the moment under the pointer, whatever the playhead's.
  const line = async (at: number, name: string): Promise<void> => {
    rightClick(p.m.find('.pu-timeline__ruler')!, xAt(at));
    await act(async () => p.m.all('[role="menuitem"]').find((el) => el.textContent!.includes(name))!.click());
  };
  rightClick(p.m.find('.pu-timeline__ruler')!, xAt(1));
  assert.deepEqual(words().slice(0, 4), ['Add a marker here', 'Loop from here', 'Loop to here', 'Clear the loop range']);
  assert.equal(p.m.all('[role="menuitem"]')[3]!.getAttribute('aria-disabled'), 'true', 'there is none to clear');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await line(1.5, 'Loop from here');
  await line(2.5, 'Loop to here');
  assert.deepEqual(p.told.areas.map((c) => c.value), [{ from: 1.5, to: 4 }, { from: 1.5, to: 2.5 }]);
  await line(3.5, 'Add a marker here');
  assert.deepEqual(last(p.told.markers).value[2], { id: 'new1', t: 3.5, name: 'Marker 3' });
  assert.equal(p.told.times.length, 0, 'the playhead stays where it is');
  await wait(20);
  assert.equal(p.m.find<HTMLInputElement>('.pu-markerpopover input')!.value, 'Marker 3');
  // A grip of the loop has the ruler's menu, at its own moment.
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  rightClick(p.loop('from'), xAt(1.5));
  assert.equal(words()[0], 'Add a marker here');
});

test('its acts, for keys of the application’s own: at the playhead or anywhere, folded and without a ruler too', async () => {
  const p = open({ time: 1.37, markers: [mark('a', 3)] });
  await act(async () => p.acts.add());
  assert.equal(last(p.told.markers).value[1]!.t, 1.375);
  assert.ok(p.m.find('.pu-markerpopover'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await act(async () => p.acts.add(NaN));
  assert.equal(last(p.told.markers).value[2]!.t, 1.375, 'no moment at all: the playhead’s');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await act(async () => {
    // Two in one event: the second goes on from the first.
    p.acts.loopTo(2);
    p.acts.loopFrom(1);
  });
  assert.deepEqual(p.told.areas.map((c) => [c.from, c.value]), [[null, { from: 0, to: 2 }], [{ from: 0, to: 2 }, { from: 1, to: 2 }]]);
  await act(async () => p.acts.clearLoop());
  await act(async () => p.acts.clearLoop());
  assert.equal(p.told.areas.length, 3, 'nothing to clear is no commit');
  await act(async () => p.acts.edit('a', 'long'));
  assert.ok(dom.document.activeElement?.closest('[data-pu-field="long"]'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await act(async () => p.acts.remove('a'));
  await act(async () => p.acts.remove('gone'));
  assert.deepEqual(last(p.told.markers).value.map((m) => m.id), ['new1', 'new2']);
  assert.equal(p.told.markers.length, 3);
  await wait(20);
  assert.ok(!p.m.find('.pu-markerpopover'));
  p.m.unmount();

  const folded = open({ time: 1, timeline: { folded: true } });
  await act(async () => folded.acts.add());
  assert.equal(last(folded.told.markers).value.length, 1);
  assert.ok(!folded.m.find('.pu-markerpopover') && !folded.m.find('.pu-markers'), 'there is no flag to open it beside');
  await act(async () => folded.acts.loopFrom(2));
  assert.deepEqual(last(folded.told.areas).value, { from: 2, to: 4 });
});

test('an application’s own M, B and ⌫, bound on the page: a press is heard once, by the timeline that has the keyboard or by the page, and in a name by neither', async () => {
  const heard: string[] = [];
  const Keys = (): ReactNode => {
    useKeys([
      { keys: 'M', run: () => (heard.push('M'), p.acts.add()) },
      { keys: 'B', run: () => (heard.push('B'), p.acts.loopFrom()) },
      { keys: '⌫', run: () => void heard.push('⌫') },
    ]);
    return h('button', { id: 'beside', type: 'button' }, 'Beside');
  };
  const p = open({ time: 1, markers: [mark('a', 2)], area: { from: 0.5, to: 3 }, wrap: (page) => h(Fragment, null, page, h(Keys)) });
  const counts = (): number[] => [p.told.markers.length, p.told.areas.length, heard.length];
  const on = (selector: string): HTMLElement => {
    const el = p.m.find(selector)!;
    act(() => el.focus());
    return el;
  };
  type(on('.pu-timeline__ruler'), ['', 'm', 'KeyM', 77]);
  assert.deepEqual(counts(), [1, 0, 0], 'the timeline’s');
  await wait(20);
  const name = p.m.find('[data-pu-field="name"] input')!;
  assert.ok(dom.document.activeElement === name);
  type(name, ['', 'm', 'KeyM', 77]);
  type(name, ['', 'Backspace', 'Backspace']);
  assert.deepEqual(counts(), [1, 0, 0], 'a letter of the name');
  type(name, ['', 'Escape', 'Escape']);
  await wait(520);
  // Where a Russian keyboard has ь: M all the same.
  type(on('.pu-timeline__ruler'), ['', 'ь', 'KeyM', 77]);
  assert.deepEqual(counts(), [2, 0, 0]);
  await wait(20);
  type(dom.document.activeElement!, ['', 'Escape', 'Escape']);
  await wait(520);
  type(on('#beside'), ['', 'b', 'KeyB', 66]);
  assert.deepEqual([counts(), p.now().area], [[2, 1, 1], { from: 1, to: 3 }], 'the page’s');
  type(on('#beside'), ['', 'Backspace', 'Backspace']);
  assert.deepEqual(counts(), [2, 1, 2], 'a chosen marker is not taken away from outside the timeline');
  type(on('#beside'), ['', 'm', 'KeyM', 77]);
  assert.deepEqual(counts(), [3, 1, 3]);
  await wait(20);
  type(dom.document.activeElement!, ['', 'Escape', 'Escape']);
  await wait(520);
  act(() => p.tab('a').focus());
  type(p.tab('a'), ['', 'Backspace', 'Backspace']);
  assert.deepEqual([counts(), p.now().markers.some((m) => m.id === 'a')], [[4, 1, 3], false], 'and inside it, by the timeline alone');
});

test('folded, nothing of them is seen: M, B and N are the page’s, ⌫ takes none away, the strip’s menu has none of their lines, and the acts go on', async () => {
  const heard: string[] = [];
  const Keys = (): ReactNode => {
    useKeys(['M', 'B', 'N'].map((keys) => ({ keys, run: () => void heard.push(keys) })));
    return null;
  };
  const p = open({ time: 1, markers: [mark('a', 2)], area: { from: 0.5, to: 3 }, wrap: (page) => h(Fragment, null, page, h(Keys)) });
  const counts = (): number[] => [p.told.markers.length, p.told.areas.length, heard.length];
  const fold = p.m.find('.pu-timeline__fold')!;
  act(() => fold.focus());
  type(fold, ['', 'b', 'KeyB', 66]);
  assert.deepEqual(counts(), [0, 1, 0], 'the timeline’s, while its lanes are drawn');
  await act(async () => fold.click());
  assert.ok(!p.m.find('.pu-timeline__body'), 'folded');
  type(fold, ['', 'm', 'KeyM', 77]);
  type(fold, ['', 'b', 'KeyB', 66]);
  type(fold, ['', 'n', 'KeyN', 78]);
  assert.deepEqual([counts(), heard], [[0, 1, 3], ['M', 'B', 'N']]);
  // One chosen by an act is not taken away unseen.
  await act(async () => p.acts.edit('a'));
  type(fold, ['', 'Backspace', 'Backspace']);
  assert.deepEqual(counts(), [0, 1, 3]);
  rightClick(p.m.find('[data-pu-strip]')!);
  const lines = p.m.all('[role^="menuitem"]').map((el) => el.textContent!);
  assert.ok(lines.length && !lines.some((line) => /marker|loop/i.test(line)), lines.join());
  act(() => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await act(async () => p.acts.add(3));
  await act(async () => p.acts.loopTo(2));
  assert.deepEqual([p.now().markers.map((m) => m.t), p.now().area], [[2, 3], { from: 1, to: 2 }], 'what the application asks for is done');
  // The lanes again: what was added stands there, and the keys are the timeline’s.
  await act(async () => fold.click());
  assert.equal(p.m.all('.pu-markers__tab').length, 2);
  act(() => fold.focus());
  type(fold, ['', 'n', 'KeyN', 78]);
  assert.deepEqual(counts(), [1, 3, 3]);
});

test('each flag is a button named with its moment, in a group; what it says of itself is under it after a rest, and no peek over it', async () => {
  const p = open({ markers: [mark('a', 0.9, { name: 'Lands', long: 0.5, hue: 4 }), mark('b', 2)], area: { from: 0.4, to: 2.6 } });
  const tab = p.tab('a');
  assert.equal(tab.tagName, 'BUTTON');
  assert.equal(tab.getAttribute('aria-label'), 'Lands, marker at 0.90 seconds');
  assert.equal(dom.document.getElementById(tab.getAttribute('aria-describedby')!)!.textContent, '0.90 seconds, frame 22, 0.50 seconds long');
  assert.equal(p.m.find('.pu-markers__flags')!.getAttribute('role'), 'group');
  assert.equal(p.m.find('.pu-markers__flags')!.getAttribute('aria-label'), 'Markers');
  const flag = tab.closest('.pu-markers__flag')!;
  assert.deepEqual([flag.getAttribute('data-hue'), flag.getAttribute('data-pu-kind-hue'), flag.hasAttribute('data-long')], ['4', '4', true]);
  assert.deepEqual(['data-hue', 'data-long'].map((name) => p.tab('b').closest('.pu-markers__flag')!.hasAttribute(name)), [false, false]);
  assert.deepEqual(p.loop('to').getAttribute('aria-valuetext'), '2.60 seconds, frame 62');
  assert.equal(p.m.find('.pu-workarea')!.getAttribute('aria-label'), 'Loop range');
  // The pointer over a name: no peek line, whose time would lie on it; after a rest, what it is.
  const over = (el: Element, x: number): Promise<void> => act(async () => pointer(el, 'pointermove', x, { buttons: 0 }));
  await over(p.m.find('.pu-timeline__ruler')!, xAt(3));
  assert.ok(p.root().hasAttribute('data-peek'));
  await over(tab, xAt(0.9) + 6);
  assert.ok(!p.root().hasAttribute('data-peek'));
  hover(tab);
  await wait(380);
  const tip = (): string[] => p.m.all('.pu-tooltip__name, .pu-tooltip__more').map((el) => el.textContent!);
  assert.deepEqual(tip(), ['Lands', 'At 0.90 s', 'Long 0.50 s']);
  hover(p.loop('from'));
  await wait(380);
  assert.deepEqual(tip(), ['Loop from', 'At 0.40 s']);
});

test('the ruler’s value says what the playhead rests on as it is now: from the first, and through every change under it', async () => {
  const p = open({ markers: [mark('a', 2)], time: 2 });
  const value = (): string | null => p.m.find('.pu-timeline__ruler')!.getAttribute('aria-valuetext');
  const plain = '2.00 seconds, frame 48';
  assert.equal(value(), `${plain}, at A`);
  p.set({ markers: [mark('a', 2, { name: 'Lands' })] });
  assert.equal(value(), `${plain}, at Lands`);
  p.set({ markers: [mark('a', 1)] });
  assert.equal(value(), plain);
  p.set({ area: { from: 2, to: 3 } });
  assert.equal(value(), `${plain}, at the loop start`);
  p.set({ area: null });
  assert.equal(value(), plain);
  await act(async () => p.acts.add());
  assert.equal(value(), `${plain}, at Marker 2`);
  p.m.unmount();
  // The ruler's element kept from one drawing to the next, as a compiler that keeps them does it: nothing else draws it.
  const [ruler, playhead] = [h(Timeline.Ruler), h(Timeline.Playhead)];
  const onTime = (): void => undefined;
  const page = (markers: readonly Marker[]) => h(Timeline, { length: LENGTH, fps: FPS, time: 2, onTime, rows: ROWS }, ruler, playhead, h(Markers, { markers }));
  const m = mount(page([mark('a', 2)]));
  for (const [t, name, says] of [[2, 'Lands', ', at Lands'], [1, 'Lands', ''], [2, 'Goes', ', at Goes']] as const) {
    m.render(page([mark('a', t, { name })]));
    assert.equal(m.find('.pu-timeline__ruler')!.getAttribute('aria-valuetext'), plain + says);
  }
});

test('its words are the page’s, whole sentences with the name and the number where that language has them', async () => {
  const p = open({
    markers: [mark('a', 1, { name: 'Landung' })],
    area: { from: 1, to: 2 },
    wrap: (page) => h(MessagesProvider, { messages: { moments: { markerAt: (name, t) => `Marke bei ${t}: ${name}`, markerNamed: (n) => `Marke ${n}`, addMarker: 'Marke setzen', loops: (from, to) => `Schleife ${from} bis ${to}` } }, children: page }),
  });
  assert.equal(p.tab('a').getAttribute('aria-label'), 'Marke bei 1.00: Landung');
  assert.equal(p.loop('area').getAttribute('aria-valuetext'), 'Schleife 1.00 bis 2.00');
  assert.equal(p.loop('area').getAttribute('aria-label'), 'Move the loop range', 'what is left out stays');
  await act(async () => p.acts.add(2));
  assert.deepEqual([last(p.told.markers).label, last(p.told.markers).value[1]!.name], ['Marke setzen', 'Marke 2']);
});

// --------------------------------------------------------------------------------------------- beside the playhead

test('a name stands clear of the playhead’s flag while it rests there, and against its line again once it has gone; a covered number is not drawn', async (t) => {
  t.after(laid());
  // A number is as wide as its text, 3 px from its mark, in the ruler's upper half.
  const range = dom.Range.prototype as unknown as { getBoundingClientRect(): DOMRect; startContainer: Node };
  const before = range.getBoundingClientRect;
  range.getBoundingClientRect = function (this: { startContainer: Node }) {
    const el = this.startContainer as HTMLElement;
    const at = Number(/\* ([-\d.e]+)\)/.exec(el.style.left)![1]!);
    const left = xAt(at) + 3;
    return { left, right: left + 12, top: 7, bottom: 17, width: 12, height: 10 } as DOMRect;
  };
  t.after(() => void (range.getBoundingClientRect = before));
  const p = open({ time: 1, markers: [mark('a', 1, { name: 'Lands' }), mark('b', 3), mark('c', 3.1)] });
  const aside = (id: string): string => p.tab(id).parentElement!.style.getPropertyValue('--pu-markers-aside');
  const covered = (): string[] => p.m.all('.pu-timeline__count[data-covered]').map((el) => el.textContent!);
  const set = (more: Given): Promise<void> => {
    p.set(more);
    return stood();
  };
  await stood();
  assert.equal(aside('a'), '19px', 'half of the flag, and two pixels');
  assert.equal(aside('b'), '');
  assert.deepEqual(covered(), ['3s'], 'under the mark of the one at 3');
  await set({ time: 1.05 });
  assert.equal(Math.round(parseFloat(aside('a')) * 10) / 10, 28.2, 'and farther as the playhead stands past it');
  await set({ time: 2 });
  assert.equal(aside('a'), '');
  assert.deepEqual(covered(), ['1s', '3s']);
  // On one with no room left beside it, it is a mark; it is a name again after.
  await set({ markers: [mark('a', 1, { name: 'Lands' }), mark('b', 1.25)], time: 1 });
  assert.ok(p.tab('a').parentElement!.hasAttribute('data-nub'));
  await set({ time: 2 });
  assert.ok(!p.tab('a').parentElement!.hasAttribute('data-nub'));
  // Under the pointer it stands against its line, and the others as they were.
  await set({ markers: [mark('a', 1), mark('b', 1.05), mark('c', 2.5)], time: 1 });
  assert.ok(aside('b') !== '');
  await down(p.tab('c'), xAt(2.5) + 6);
  await move(xAt(1.5) + 6);
  await move(xAt(1.04) + 6);
  assert.equal(aside('c'), '');
  assert.ok(aside('b') !== '');
  await up(xAt(1.04) + 6);
  // Its name typed there is seen as it is typed.
  p.set({ markers: [mark('a', 1)], time: 1 });
  await act(async () => p.acts.edit('a'));
  await typeInto(p.m.find('.pu-markerpopover input')!, 'Lan');
  assert.equal(aside('a'), '19px');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await set({ markers: [] });
  assert.deepEqual(covered(), [], 'and every number is there again');
});

// -------------------------------------------------------------------------------------- beside what others do of it

test('what others change while a flag is dragged stays; its own marker taken away ends the drag, and does not come back', async () => {
  const p = open({ markers: [mark('a', 2), mark('b', 3)] });
  await down(p.tab('a'), xAt(2) + 6);
  await move(xAt(2.5) + 6);
  p.set({ markers: [...p.now().markers.map((m) => (m.id === 'b' ? { ...m, name: 'Theirs', t: 3.5 } : m)), mark('c', 1)] });
  assert.deepEqual(p.drawn('a'), [2.5, 2.5], 'drawn anew under it, it stays in the hand');
  await move(xAt(2.75) + 6);
  await up(xAt(2.75) + 6);
  const c = last(p.told.markers);
  assert.deepEqual(c.value, [mark('a', 2.75), mark('b', 3.5, { name: 'Theirs' }), mark('c', 1)]);
  assert.deepEqual(c.from, [mark('a', 2), mark('b', 3.5, { name: 'Theirs' }), mark('c', 1)], 'an undo takes back this one alone');
  await down(p.tab('a'), xAt(2.75) + 6);
  await move(xAt(2.25) + 6);
  p.set({ markers: [mark('b', 3.5), mark('c', 1)] });
  assert.ok(!p.root().hasAttribute('data-dragging') && !p.root().hasAttribute('data-drag'));
  assert.ok(p.m.find('.pu-timeline__moment')!.hidden);
  await move(xAt(2) + 6);
  await up(xAt(2) + 6);
  assert.equal(p.told.markers.length, 1);
  assert.deepEqual(p.told.cancels, [[mark('b', 3.5), mark('c', 1)]]);
  assert.deepEqual(p.now().markers.map((m) => m.id), ['b', 'c']);
});

test('one key deletes a marker in the middle of its drag, and the drag is over; the loop cleared under a drag of it the same', async () => {
  const p = open({ markers: [mark('a', 2), mark('b', 3)], area: { from: 1, to: 2 } });
  await down(p.tab('a'), xAt(2) + 6);
  await move(xAt(2.5) + 6);
  await act(async () => p.acts.remove('a'));
  assert.deepEqual(p.told.markers.map((c) => [c.label, c.value.map((m) => m.t), c.from.map((m) => m.t)]), [
    ['Move marker', [2.5, 3], [2, 3]],
    ['Delete marker', [3], [2.5, 3]],
  ], 'two gestures, each whole: the drag ends where it was');
  assert.ok(!p.root().hasAttribute('data-dragging'));
  await up(xAt(2.5) + 6);
  assert.equal(p.told.markers.length, 2);
  await down(p.loop('to'), xAt(2) + 2, { y: 20 });
  await move(xAt(2.5) + 2);
  p.set({ area: null });
  await move(xAt(2.6) + 2);
  await up(xAt(2.6) + 2);
  assert.ok(p.now().area === null && p.told.areas.length === 0);
  assert.ok(!p.root().hasAttribute('data-dragging'));
});

test('taken off the page in the middle of a drag, it hands back what it had, once, and leaves the timeline as it was', async () => {
  const p = open({ markers: [mark('a', 2)] });
  await down(p.tab('a'), xAt(2) + 6);
  await move(xAt(2.5) + 6);
  p.m.unmount();
  assert.deepEqual(p.told.cancels, [[mark('a', 2)]]);
  await up(xAt(2.5) + 6);
  assert.equal(p.told.markers.length, 0);
  // The markers alone go, and the timeline stays.
  const cancels: unknown[] = [];
  const tree = (there: boolean) => h(Timeline, { length: LENGTH, fps: FPS, time: 0, onTime: () => undefined, rows: ROWS }, h(Timeline.Ruler), h(Timeline.Playhead), there && h(Markers, { markers: [mark('a', 2)], onMarkersCommit: () => undefined, onMarkersCancel: (from) => void cancels.push(from) }));
  const m = mount(tree(true));
  await act(async () => pointer(m.find('.pu-markers__tab')!, 'pointerdown', xAt(2) + 6, { y: 8 }));
  await move(xAt(2.5) + 6);
  assert.equal(m.find('.pu-timeline')!.getAttribute('data-dragging'), 'marker');
  m.render(tree(false));
  assert.equal(cancels.length, 1);
  const root = m.find('.pu-timeline')!;
  assert.ok(!root.hasAttribute('data-dragging') && !root.hasAttribute('data-drag'));
  assert.ok(!m.find('.pu-timeline__moment:not([hidden])') && !m.find('.pu-markers__lane') && !m.find('.pu-workarea__shade'));
  await up(xAt(2.5) + 6);
  await tap(m.find('.pu-timeline__ruler')!, xAt(1));
});

test('from a server: every hue and none, long ones, the loop at the ends and in the middle, hydrated in silence; outside a Timeline, nothing', async () => {
  const hues = [undefined, 1, 2, 3, 4, 5, 6, 7] as const;
  const markers = hues.map((hue, i) => mark(`m${i}`, i / 2, { ...(hue && { hue }), ...(i % 3 === 0 && { long: 0.25 }) }));
  const page = (area: { from: number; to: number } | null, more: object = {}) =>
    h(Timeline, { length: LENGTH, fps: FPS, time: 1, onTime: () => undefined, rows: ROWS, ...more }, h(Timeline.Ruler), h(Timeline.Playhead), h(Markers, { markers, workArea: area, onMarkersCommit: () => undefined, onWorkAreaCommit: () => undefined }));
  const error = console.error;
  for (const [area, more] of [[null, {}], [{ from: 0, to: 1 }, {}], [{ from: 1.5, to: 2 }, { folded: true }], [{ from: 3, to: 4 }, { defaultZoom: 3 }]] as const) {
    const html = renderToString(h(StrictMode, null, page(area, more)));
    if (!('folded' in more)) {
      assert.equal([...html.matchAll(/class="pu-markers__flag"/g)].length, 8);
      assert.equal([...html.matchAll(/class="pu-markers__lane"/g)].length, 8, 'the lines through the lanes are the server’s too');
      assert.equal([...html.matchAll(/class="pu-workarea__shade"/g)].length, area ? 2 : 0);
    }
    const host = dom.document.createElement('div');
    host.innerHTML = html;
    dom.document.body.append(host);
    const errors: string[] = [];
    console.error = (...parts: unknown[]) => void errors.push(parts.map(String).join(' ').slice(0, 300));
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      await act(async () => {
        root = hydrateRoot(host, h(StrictMode, null, page(area, more)), { onRecoverableError: (e) => void errors.push(String(e)) });
      });
      await frame();
    } finally {
      console.error = error;
    }
    assert.deepEqual(errors, []);
    act(() => root!.unmount());
    host.remove();
  }
  assert.equal(renderToString(h(Markers, { markers: [mark('a', 1)] })), '');
});

// ------------------------------------------------------------------------------------- one gesture, one step of undo

/** The gestures of a list and of a span, each done on a page that is what its consumer is. */
const GESTURES: Record<string, (p: { tab(id: string): HTMLElement; loop(piece: string): HTMLElement; find(selector: string): HTMLElement | null; acts: MarkersActs }) => Promise<void>> = {
  'a flag dragged': async (p) => {
    await down(p.tab('a'), xAt(2) + 6);
    for (const t of [2.1, 2.4, 2.75]) await move(xAt(t) + 6);
    await up(xAt(2.75) + 6);
  },
  'a flag stepped by a held key': async (p) => {
    act(() => p.tab('a').focus());
    for (let i = 0; i < 5; i += 1) await act(async () => key(p.tab('a'), 'keydown', 'ArrowRight', { repeat: i > 0 }));
    await act(async () => key(p.tab('a'), 'keyup', 'ArrowRight'));
  },
  'one deleted': async (p) => {
    act(() => p.tab('a').focus());
    await strike('Delete');
  },
  'one added': (p) => act(async () => p.acts.add(1.5)),
  'one named': async (p) => {
    await act(async () => p.acts.edit('a'));
    const field = (): HTMLInputElement => p.find('.pu-markerpopover input') as HTMLInputElement;
    for (const text of ['L', 'Land', 'Lands']) await typeInto(field(), text);
    await act(async () => key(field(), 'keydown', 'Enter'));
    await wait(10);
  },
  'one coloured': async (p) => {
    await act(async () => p.acts.edit('a', 'hue'));
    await act(async () => p.find('.pu-markerpopover__hues [aria-label="Green"]')!.click());
  },
};
const LOOPS: typeof GESTURES = {
  'the loop’s end dragged past its start': async (p) => {
    await down(p.loop('to'), xAt(2) + 2, { y: 20 });
    for (const t of [1.8, 1.2, 0.5]) await move(xAt(t) + 2);
    await up(xAt(0.5) + 2);
  },
  'the loop moved whole': async (p) => {
    await down(p.loop('area'), xAt(1.5), { y: 24 });
    for (const t of [1.7, 2.1]) await move(xAt(t));
    await up(xAt(2.1));
  },
  'the loop cleared': (p) => act(async () => p.acts.clearLoop()),
  'the loop set from here': (p) => act(async () => p.acts.loopFrom(1.5)),
};

/** A page whose list (or span) is a consumer's of the helper. */
function under<T>(probe: Probe<T>, held: boolean, props: (c: ReturnType<typeof useConsumer<T>>) => Partial<MarkersProps>) {
  const acts = createRef<MarkersActs>();
  const Page = () => {
    const c = useConsumer(probe, structuredClone as (v: T) => T);
    const page = h(Timeline, { length: LENGTH, fps: FPS, time: 0, onTime: () => undefined, rows: ROWS }, h(Timeline.Ruler), h(Timeline.Playhead), h(Markers, { ref: acts, markers: [], newId: () => 'new', ...props(c) }));
    return held ? h(HoldCommits, { ms: 600_000 }, page) : page;
  };
  const m = mount(h(Page));
  return {
    m,
    find: (selector: string) => m.find(selector),
    tab: (id: string) => m.find(`[data-pu-marker="${id}"] .pu-markers__tab`)!,
    loop: (piece: string) => m.find(`.pu-workarea [data-pu-moment="${piece}"]`)!,
    get acts() {
      return acts.current!;
    },
  };
}

for (const held of [false, true])
  test(`each change is one step of undo, exactly back and exactly forth, whatever the application does with what it is told${held ? ', and in a scope that holds its commits' : ''}`, async () => {
    const faults: string[] = [];
    const run = async <T>(what: string, gesture: (typeof GESTURES)[string], start: T, props: (c: ReturnType<typeof useConsumer<T>>) => Partial<MarkersProps>): Promise<void> => {
      let reference: T | undefined;
      for (const consumer of [...CONSUMERS, ...(held ? (['L', 'CL'] as const) : [])]) {
        const probe = newProbe<T>(consumer, start);
        const p = under(probe, held, props);
        await gesture(p);
        await settle(probe);
        if (consumer === 'C') reference = probe.commits.at(-1)?.value;
        faults.push(...(await judge(probe, { reference })).map((fault) => `${what}, ${consumer}: ${fault}`));
        p.m.unmount();
      }
    };
    const markers: readonly Marker[] = [mark('a', 2, { hue: 3 }), mark('b', 3, { long: 0.5 })];
    for (const [what, gesture] of Object.entries(GESTURES)) await run<readonly Marker[]>(what, gesture, markers, (c) => ({ markers: c.value, onMarkersInput: c.onInput, onMarkersCommit: c.onCommit as never, onMarkersCancel: c.onCancel }));
    for (const [what, gesture] of Object.entries(LOOPS)) await run<WorkArea | null>(what, gesture, { from: 1, to: 2 }, (c) => ({ workArea: c.value, onWorkAreaInput: c.onInput, onWorkAreaCommit: c.onCommit as never, onWorkAreaCancel: c.onCancel }));
    assert.deepEqual(faults, []);
  });

test('a change begun before the last one’s commit has come back goes on from it: two steps, each its own', async () => {
  for (const consumer of ['L', 'CL'] as const) {
    const probe = newProbe<readonly Marker[]>(consumer, [mark('a', 2), mark('b', 3)]);
    const p = under(probe, true, (c) => ({ markers: c.value, onMarkersInput: c.onInput, onMarkersCommit: c.onCommit as never, onMarkersCancel: c.onCancel }));
    await GESTURES['a flag dragged']!(p);
    await GESTURES['a flag stepped by a held key']!(p);
    assert.deepEqual(probe.commits.map((c) => c.value[0]!.t), [2.75, frames(71)], consumer);
    assert.deepEqual(await judgeTwo(probe), [], consumer);
    p.m.unmount();
  }
});
