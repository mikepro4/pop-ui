// What is typed, and a press that takes hold of something before any click (typing.ts): a drag of a number's own letter
// or dial, of another control, of a handle, a key, a bar, a sheet; a picture and a strip, which hear a press as it lifts.
// The text is kept first, once, and drawn, so what begins begins from it: two steps, taken back one at a time. A press in
// the field itself, wherever it stands, keeps nothing, and neither does a finger's scroll, which no drag takes. (This DOM
// moves no focus by itself: the field has the keyboard all along, as where a page holds it or under a finger.)
import { dom, drawAt, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount, placeAt, sizeAll, typeKey } from './render.test-helper.ts';
import { CONSUMERS, inHold, newProbe, settle, typeInto, useConsumer, within, type Probe } from './consumers.test-helper.ts';
import type { Point } from './numbers.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { bezierOf } from '../time/ease.ts';
import { applyMoves } from '../time/moves.ts';
import type { KeyMove } from '../time/types.ts';
import { Angle } from './angle.ts';
import { BezierPad } from './bezier-pad.ts';
import { ColourPicker } from './colour-picker.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { CurveEditor, type CurveTrack } from './curve-editor.ts';
import { Dial, TYPE_WAIT_MS } from './dial.ts';
import { EaseRow } from './ease-row.ts';
import { FoldStrip } from './fold-strip.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { Layers } from './layer-tree.ts';
import { Lights } from './lights.ts';
import { ListItem } from './list-item.ts';
import { Pair } from './pair.ts';
import { Sheet } from './sheet.ts';
import { TextField, Textarea } from './text-field.ts';
import { Timeline, type TimelineRow } from './timeline.ts';
import type { Commit } from './types.ts';
import { useLongPress } from './use-long-press.ts';
import { usePointerDrag, type PointerDragOptions } from './use-pointer-drag.ts';
import { Value } from './value.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
let undo: (() => void)[] = [];
beforeEach((t) => {
  within.held = /inside <HoldCommits>/.test(t.name);
  heard = [];
});
afterEach(() => {
  cleanup();
  for (const fn of undo) fn();
  undo = [];
});

const doc = dom.document;
const $ = <E extends Element = HTMLElement>(selector: string): E => doc.querySelector<E>(selector)!;
/** What the application hears, in order. */
let heard: string[] = [];
const hears = (what: string) => (): void => void heard.push(what);

/**
 * A press at the first point, a move to each of the others and the release, as a browser sends them: the frame that hands
 * a move over comes after the page has drawn what the move did, or (`atOnce`) before it.
 */
async function drag(el: Element, [first, ...rest]: readonly Point[], more: { pointerType?: string; release?: boolean; atOnce?: boolean; tick?(): void } = {}): Promise<void> {
  const { pointerType = 'mouse', release = true, atOnce = false, tick } = more;
  const send = (type: string, [x, y]: Point): void => pointer(el, type, x, { y, pointerType });
  await act(async () => send('pointerdown', first!));
  for (const at of rest) {
    await act(async () => {
      send('pointermove', at);
      if (atOnce) await frame();
    });
    await frame();
    await act(async () => tick?.());
  }
  if (!release) return;
  // Held still first: a finger lifted with speed leaves a Dial's ruler running.
  if (rest.length) for (let i = 0; i < 8; i += 1) await frame();
  await act(async () => send('pointerup', rest.at(-1) ?? first!));
}

// ---------------------------------------------------------------------------------------- a number's own handles

type Events = Record<string, unknown>;
const NUMBER = { label: 'Width', step: 1, resetValue: 0, min: 0, max: 999 } as const;
type Own = {
  start: unknown;
  kept: unknown;
  draw(events: Events): ReactNode;
  field?(): HTMLInputElement;
  on(): HTMLElement;
  way: readonly Point[];
  /** Its next gesture begins from what is given, whatever was committed (commit-hold.ts): under a store that has not
   *  applied that, only <HoldCommits> has it go on from there. */
  given?: true;
};
const OWN: Record<string, Own> = {
  'the letter of a Value': { start: 4, kept: 55, draw: (e) => h(Value, { ...NUMBER, prefix: 'W', ...e } as never), on: () => $('.pu-value__prefix'), way: [[40, 10], [60, 10], [70, 10]] },
  'the name of a ValueRow': { start: 4, kept: 55, draw: (e) => h(ValueRow, { ...NUMBER, ...e } as never), on: () => $('.pu-value-row__name'), way: [[40, 10], [60, 10], [70, 10]] },
  'the ruler of a Dial': {
    start: 4,
    kept: 55,
    given: true,
    draw: (e) => h(Dial, { ...NUMBER, typing: 'keyboard', ...e } as never),
    field: () => {
      mock.timers.enable({ apis: ['setTimeout'] });
      act(() => $('.pu-dial__figure').click());
      act(() => mock.timers.tick(TYPE_WAIT_MS));
      mock.timers.reset();
      return $<HTMLInputElement>('.pu-dial__input');
    },
    on: () => (drawAt($('.pu-dial__ruler'), 1), $('.pu-dial__ruler')),
    way: [[70, 10], [50, 10], [40, 10]],
  },
  'the dial of an Angle': { start: 4, kept: 55, draw: (e) => h(Angle, { label: 'Turn', resetValue: 0, ...e } as never), on: () => (drawAt($('.pu-angle__dial'), 1, 20, 20), $('.pu-angle__dial')), way: [[50, 10], [45, 30], [30, 45]] },
  'the other letter of a Pair': { start: [4, 8], kept: [55, 8], given: true, draw: (e) => h(Pair, { label: 'Size', sides: [{ label: 'Width', prefix: 'W', step: 1, resetValue: 0 }, { label: 'Height', prefix: 'H', step: 1, resetValue: 0 }], ...e } as never), on: () => doc.querySelectorAll<HTMLElement>('.pu-value__prefix')[1]!, way: [[40, 10], [60, 10], [70, 10]] },
};

/** The part under a consumer. */
function App(props: { probe: Probe<unknown>; draw(events: Events): ReactNode }): ReactNode {
  return props.draw(useConsumer(props.probe, (v) => (Array.isArray(v) ? [...v] : v)));
}

for (const held of [false, true])
  for (const [what, { start, kept, draw, field, on, way, given }] of Object.entries(OWN))
    test(`a number typed, then ${what} dragged: two commits, the drag from what was typed, undone one at a time${held ? ', inside <HoldCommits>' : ''}`, async () => {
      for (const consumer of [...CONSUMERS, 'L', 'CL'] as const)
        for (const [pointerType, atOnce] of [['mouse', false], ['touch', false], ['touch', true]] as const) {
          if (given && !held && /N|L/.test(consumer)) continue;
          const probe = newProbe<unknown>(consumer, start);
          mount(inHold(h(App, { probe, draw })));
          const input = field?.() ?? $<HTMLInputElement>('.pu-value__input');
          act(() => input.focus());
          await typeInto(input, '55');
          await drag(on(), way, { pointerType, atOnce, tick: () => probe.tick() });
          const name = `${what}, ${consumer}, ${pointerType}${atOnce ? ', at once' : ''}`;
          const [one, two] = probe.commits as Commit<unknown>[];
          assert.deepEqual([probe.commits.length, probe.cancels.length], [2, 0], name);
          assert.deepEqual([one!.from, one!.value, two!.from], [start, kept, kept], name);
          assert.notDeepEqual(two!.value, kept, name);
          await settle(probe);
          if (consumer !== 'N') assert.deepEqual(probe.value(), two!.value, name);
          await act(async () => void probe.history().undo());
          await settle(probe);
          if (consumer !== 'N') assert.deepEqual(probe.value(), kept, `${name}: the drag taken back`);
          await act(async () => void probe.history().undo());
          await settle(probe);
          if (consumer !== 'N') assert.deepEqual(probe.value(), start, `${name}: and what was typed`);
          same(doc.activeElement, input, `${name}: the field goes on with the keyboard`);
          cleanup();
        }
    });

// ----------------------------------------------------------------------------------------- something else dragged

const LINEAR = 'linear';
const TRACKS: CurveTrack[] = [{ id: 'o', name: 'Opacity', unit: '%', keys: [{ id: 'a', t: 0, v: 0, ease: LINEAR }, { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.3, 0, 0.7, 1)' }, { id: 'c', t: 2, v: 0, ease: 'cubic-bezier(0.2, 0, 0.8, 1)' }] }];
const ROWS: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', hue: 1, from: 0.5, to: 3, open: true },
  { kind: 'track', id: 'o', name: 'Opacity', depth: 1, unit: '%', keys: [{ id: 'a', t: 0.5, v: 0, ease: LINEAR }, { id: 'b', t: 1, v: 100, ease: 'out' }] },
];
const timeline = (more: Events = {}): ReactNode =>
  h(Timeline, { length: 4, fps: 24, time: 0, rows: ROWS, selected: [], onSelect: hears('select'), onTime: hears('time'), onTimeInput: hears('time input'), onKeysInput: hears('keys'), onKeysCommit: hears('keys commit'), onBarCommit: hears('bar commit'), ...more } as never, [h(Timeline.Ruler, { key: 'r' }), h(Timeline.Playhead, { key: 'p' })]);
/** Where a time falls on the lanes of this small DOM (see timeline.test.ts). */
const xAt = (t: number): number => 200 + 12 + (t * (760 - 24)) / 4;
const keyEl = (id: string): HTMLElement => $(`[data-pu-key="${id}"]`);
const mark = (selector: string, nth = 0): Point => {
  const [, x, y] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(doc.querySelectorAll(selector)[nth]!.getAttribute('transform') ?? '')!;
  return [Number(x), Number(y)];
};
const from = ([x, y]: Point, dx: number, dy = 0): Point[] => [[x, y], [x + dx / 2, y + dy / 2], [x + dx, y + dy]];
const curves = (more: Events = {}): ReactNode => h(CurveEditor, { tracks: TRACKS, length: 2, fps: 24, onSelect: hears('select'), onInput: hears('keys'), onCommit: hears('keys commit'), ...more } as never);
const svg = (): HTMLElement => (drawAt($('.pu-curves__svg'), 1, 640, 240), $('.pu-curves__svg'));
const pad = (): HTMLElement => (drawAt($('.pu-bezierpad__pad'), 1, 200, 132), $('.pu-bezierpad__pad'));
const LIGHTS = { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 1.78, reading: 'sequence', sequence: [[0, '#000000'], [1, '#ffffff']], lights: [{ id: 'a', x: 0.6, y: 0.33, rx: 0.5, ry: 0.3, angle: 0, strength: 0.8 }] };
const lights = (more: Events = {}): ReactNode => (undo.push(sizeAll('pu-frame__picture', 400, 225)), h(Lights, { value: LIGHTS, onSelect: hears('select'), onInput: hears('lights'), onCommit: hears('lights commit'), ...more } as never));

/** An element of the application's own, dragged by the public hook. */
function Mine({ children, ...props }: PointerDragOptions & { children?: ReactNode }): ReactNode {
  const { ref } = usePointerDrag(props);
  return h('div', { id: 'mine', ref, style: { touchAction: 'none' } }, children);
}

type Thing = { draw(): ReactNode; on(): Element; way(): readonly Point[]; tells: string; by?: readonly ('mouse' | 'touch')[] };
const DRAGGED: Record<string, Thing> = {
  'another number’s letter': { draw: () => h(Value, { ...NUMBER, prefix: 'W', defaultValue: 4, onInput: hears('number'), onCommit() {} } as never), on: () => $('.pu-value__prefix'), way: () => from([40, 10], 20), tells: 'number' },
  'another number’s track': { draw: () => h(Value, { ...NUMBER, look: 'track', defaultValue: 4, onInput: hears('number'), onCommit() {} } as never), on: () => (drawAt($('.pu-value__well'), 1), $('.pu-value__well')), way: () => from([40, 10], 20), tells: 'number' },
  'a handle on a picture': { draw: () => (undo.push(sizeAll('pu-frame__picture', 400, 225)), h(Frame, { title: 'Picture', children: h(Handle, { kind: 'point', x: 0.5, y: 0.5, label: 'Glow', selected: true, onPress: hears('press'), onInput: hears('handle'), onCommit() {} }) } as never)), on: () => $('.pu-handle'), way: () => from([200, 110], 20), tells: 'press' },
  'a handle of an easing': { draw: () => h(BezierPad, { ease: 'cubic-bezier(0.2, 0, 0.8, 1)', onInput: hears('ease'), onCommit() {} } as never), on: pad, way: () => from(mark('.pu-bezierpad__handle'), 20, -20), tells: 'ease' },
  'a key of the curves': { draw: curves, on: svg, way: () => from(mark('.pu-curves__key', 1), 0, 30), tells: 'select' },
  'a key of the timeline': { draw: () => timeline(), on: () => keyEl('b'), way: () => from([xAt(1), 10], 60), tells: 'select', by: ['mouse'] },
  'a chosen key, by a finger': { draw: () => timeline({ selected: ['b'] }), on: () => keyEl('b'), way: () => from([xAt(1), 10], 60), tells: 'keys', by: ['touch'] },
  'a bar of the timeline': { draw: () => timeline(), on: () => $('[data-pu-bar="title"]'), way: () => from([xAt(1), 10], 60), tells: 'select', by: ['mouse'] },
  'the timeline’s ruler': { draw: () => timeline(), on: () => $('[data-pu-ruler]'), way: () => from([xAt(1), 10], 60), tells: 'time input' },
  'a strip of the length': { draw: () => h(FoldStrip, { length: 4, time: 0, fps: 24, onTime() {}, onTimeInput: hears('time input') }), on: () => (drawAt($('.pu-foldstrip'), 1), $('.pu-foldstrip')), way: () => from([40, 10], 30), tells: 'time input' },
  'a colour’s field': {
    draw: () => h(ColourPicker, { inline: true, open: true, onOpenChange() {}, value: { value: '#d2467a' }, onInput: hears('colour'), onCommit() {} } as never),
    on: () => (placeAt($('.pu-colourpicker__field'), { left: 0, top: 0, width: 224, height: 132 }), placeAt($('.pu-colourpicker__field .pu-colourpicker__area'), { left: 8, top: 8, width: 208, height: 116 }), $('.pu-colourpicker__field')),
    way: () => from([60, 60], 30),
    tells: 'colour',
  },
  'the whole of the lights': { draw: () => lights(), on: () => $('.pu-lights__ground'), way: () => from([390, 215], -40), tells: 'lights', by: ['mouse'] },
  'an element of the application’s': { draw: () => h(Mine, { onStart: hears('start'), onMove() {} }), on: () => $('#mine'), way: () => from([40, 10], 30), tells: 'start' },
};
/** A text typed, the thing beside it. */
async function typedBeside(thing: ReactNode): Promise<HTMLInputElement> {
  mount(h('div', null, h('div', { id: 'text' }, h(TextField, { label: 'Name', defaultValue: 'Title', onCommit: hears('text'), onCancel: hears('cancel') })), thing));
  const field = $<HTMLInputElement>('#text input');
  act(() => field.focus());
  await typeInto(field, 'Titles');
  return field;
}

for (const [what, { draw, on, way, tells, by = ['mouse', 'touch'] }] of Object.entries(DRAGGED))
  test(`a text typed, then ${what} dragged: the text is kept once, before the drag tells anything`, async () => {
    for (const pointerType of by) {
      const field = await typedBeside(draw());
      await drag(on(), way(), { pointerType });
      assert.deepEqual([heard[0], heard.filter((x) => x === 'text' || x === 'cancel').length], ['text', 1], `${pointerType}: ${heard.join(', ')}`);
      assert.ok(heard.includes(tells), `${pointerType}: ${heard.join(', ')}`);
      same(doc.activeElement, field, 'the field goes on with the keyboard');
      cleanup();
      heard = [];
    }
  });

// ---------------------------------------------------------------------------------------- a press in the field itself

const text = (part: typeof TextField | typeof Textarea = TextField): ReactNode => h(part as typeof TextField, { label: 'Name', defaultValue: 'Title', onCommit: hears('text') });
type Inside = {
  draw(): ReactNode;
  field?(): HTMLInputElement;
  /** Before it can be typed in. */
  open?(): void;
  /** What is pressed, when it is not the field but another part of the typing's own. */
  on?(): Element;
  way?: readonly Point[];
  typed?: string;
  /** What stands there once Esc has put it back. */
  back?(): string | null;
  was?: string;
};
/** The browser's own click after a press: trusted, as no event made here is by itself. */
const click = (el: Element): Promise<void> =>
  act(async () => {
    const event = new dom.MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1 });
    Object.defineProperty(event, 'isTrusted', { value: true });
    el.dispatchEvent(event);
  });
/** Fields in something that drags, or that hears a press as it lifts. */
const INSIDE: Record<string, Inside> = {
  'a layer’s name, in the layers': {
    draw: () => h(Layers, { nodes: [{ id: 'a', kind: 'text', name: 'Title' }], kinds: { text: { name: 'Text', icon: () => h('svg'), hue: 1 } }, selected: [], onSelect() {}, onMove() {}, onRename: hears('text') } as never),
    open: () => (act(() => $('[data-id="a"]').focus()), void typeKey($('[data-id="a"]'), 'F2')),
    field: () => $('.pu-layerrow__field'),
    back: () => $('.pu-layerrow__name').textContent,
  },
  'a field in an item of a list': { draw: () => h(ListItem.List, { label: 'Lights', order: ['a'], onMove() {}, children: h(ListItem, { id: 'a', label: 'Key', children: text() }) }) },
  'a field in an element of the application’s that drags': { draw: () => h(Mine, { onMove() {}, children: text() }) },
  'a field over a picture': { draw: () => h(Frame, { title: 'Picture', onPicture() {}, children: text() } as never) },
  'a field in a lane of the application’s': { draw: () => timeline({ renderRow: (row: TimelineRow) => (row.kind === 'bar' ? text(Textarea) : null) }), field: () => $('.pu-textarea__input') },
  'a number’s unit, in a sheet': {
    draw: () => h(Sheet, { title: 'S', defaultDetent: 'half', children: h(Value, { ...NUMBER, unit: 'px', defaultValue: 4, onCommit: hears('text') } as never) }),
    field: () => $('.pu-value__input'),
    on: () => $('.pu-value__unit'),
    way: from([40, 100], 0, 30),
    typed: '55',
    was: '4',
  },
};

for (const [what, { draw, field = () => $<HTMLInputElement>('.pu-textfield__input'), open, on = field, way = from([40, 10], 30), typed = 'Titles', back = () => field().value, was = 'Title' }] of Object.entries(INSIDE))
  test(`${what}: letters selected in it, or a press that only sets the caret, keep nothing, and Esc puts back what was there`, async () => {
    for (const pointerType of ['mouse', 'touch'])
      for (const points of [way, [way[0]!]]) {
        const how = `${pointerType}, ${points.length > 1 ? 'dragged' : 'pressed'}`;
        mount(draw());
        open?.();
        act(() => field().focus());
        await typeInto(field(), typed);
        await drag(on(), points, { pointerType });
        await click(on());
        assert.deepEqual([heard.includes('text'), field().value], [false, typed], how);
        typeKey(field(), 'Escape');
        assert.deepEqual([heard.includes('text'), back()], [false, was], how);
        cleanup();
        heard = [];
      }
  });

test('a press begun in a field over a picture and let go beside it keeps nothing; one begun beside it and let go in the field does', async () => {
  for (const begun of ['in', 'beside'] as const) {
    mount(h(Frame, { title: 'Picture', onPicture() {}, children: text() } as never));
    const [field, picture] = [$<HTMLInputElement>('.pu-textfield__input'), $('.pu-frame__picture')];
    act(() => field.focus());
    await typeInto(field, 'Titles');
    const [first, last] = begun === 'in' ? [field, picture] : [picture, field];
    await act(async () => pointer(first, 'pointerdown', 40));
    await act(async () => pointer(last, 'pointerup', 41));
    await click(picture);
    assert.deepEqual(heard, begun === 'in' ? [] : ['text']);
    cleanup();
    heard = [];
  }
});

// ---------------------------------------------------------------------------------- what a press was typed for

test('a number of the easing typed, then a handle pressed: the handle is taken from where the number left it, whichever it is', async () => {
  for (const nth of [0, 1]) {
    const probe = newProbe<unknown>('E', 'cubic-bezier(0.2, 0, 0.8, 1)');
    mount(h(App, { probe, draw: ({ value, ...events }) => h(BezierPad, { ease: value, ...events } as never) }));
    const field = $<HTMLInputElement>('.pu-value__input');
    act(() => field.focus());
    await typeInto(field, '0.5');
    await drag(pad(), from(mark('.pu-bezierpad__handle', nth), nth ? -20 : 20, nth ? 20 : -20));
    const [one, two] = probe.commits as Commit<string>[];
    assert.deepEqual([probe.commits.length, probe.cancels.length, one!.value, two!.from], [2, 0, 'cubic-bezier(0.5, 0, 0.8, 1)', 'cubic-bezier(0.5, 0, 0.8, 1)']);
    // The handle pressed goes to the pointer; the other stands where the number typed, or the easing, has it.
    const [x1, , x2] = bezierOf(two!.value as never)!;
    assert.deepEqual([x1 === 0.5, x2 === 0.8], nth ? [true, false] : [false, true]);
    cleanup();
  }
});

test('a number of a key’s easing typed, then another key pressed or dragged: the number is the first key’s', async () => {
  for (const by of ['pressed', 'dragged'] as const) {
    const to: (readonly KeyMove[])[] = [];
    const Page = (): ReactNode => {
      const [tracks, setTracks] = useState<readonly CurveTrack[]>(TRACKS);
      return curves({ tracks, defaultSelected: ['b'], onInput() {}, onCommit: (c: Commit<readonly KeyMove[]>) => (heard.push('keys commit'), to.push(c.value), setTracks((now) => applyMoves(now, c.value))) });
    };
    mount(h(Page));
    const field = $<HTMLInputElement>('.pu-curves__numbers .pu-value__input');
    act(() => field.focus());
    await typeInto(field, '0.5');
    const graph = svg();
    await drag(graph, by === 'pressed' ? [mark('.pu-curves__key', 2)] : from(mark('.pu-curves__key', 2), 0, -30));
    assert.deepEqual(heard.slice(0, 2), ['keys commit', 'select'], by);
    assert.deepEqual(to[0]!.map((m) => [m.key, m.ease]), [['b', 'cubic-bezier(0.5, 0, 0.7, 1)']], by);
    assert.equal(to.length, by === 'pressed' ? 1 : 2);
    if (by === 'dragged') assert.deepEqual(to[1]!.map((m) => m.key), ['c']);
    cleanup();
    heard = [];
  }
});

test('a number that makes the pad’s range taller, then the other handle dragged: both stand on the pad as it is then, the one dragged under the pointer', async () => {
  const probe = newProbe<unknown>('E', 'cubic-bezier(0.2, 0, 0.8, 1)');
  mount(h(App, { probe, draw: ({ value, ...events }) => h(BezierPad, { ease: value, ...events } as never) }));
  const field = doc.querySelectorAll<HTMLInputElement>('.pu-value__input')[1]!;
  act(() => field.focus());
  await typeInto(field, '1.9');
  // Away from the thirds and the level it would hold to.
  const way = from(mark('.pu-bezierpad__handle', 1), -36, 30);
  await drag(pad(), way, { release: false });
  const [first, second] = [mark('.pu-bezierpad__handle', 0), mark('.pu-bezierpad__handle', 1)];
  assert.ok(first[1] >= 0, `the first is on the pad: ${first}`);
  assert.deepEqual(second.map(Math.round), way.at(-1)!.map(Math.round));
});

test('a number of the graph typed, then a handle of it or a key dragged: they go on from where the number leaves them, on the range it makes', async () => {
  /** The second number typed, what is dragged by (30, −30), and what the drag makes; `first`: the number kept by ↵ before. */
  const run = async (nth: number, text: string, what: string, at: number, first: boolean): Promise<KeyMove[]> => {
    const to: (readonly KeyMove[])[] = [];
    const Page = (): ReactNode => {
      const [tracks, setTracks] = useState<readonly CurveTrack[]>(TRACKS);
      return curves({ tracks, defaultSelected: ['b'], onInput() {}, onCommit: (c: Commit<readonly KeyMove[]>) => (to.push(c.value), setTracks((now) => applyMoves(now, c.value))) });
    };
    mount(h(Page));
    const field = doc.querySelectorAll<HTMLInputElement>('.pu-curves__numbers .pu-value__input')[nth]!;
    act(() => field.focus());
    await typeInto(field, text);
    if (first) typeKey(field, 'Enter');
    await drag(svg(), from(mark(what, at), 30, -30));
    assert.equal(to.length, 2);
    cleanup();
    return to[1]!.map((m) => ({ ...m }));
  };
  for (const [nth, text, what, at] of [[0, '0.6', '.pu-curves__handle', 0], [1, '1.9', '.pu-curves__key', 2]] as const) assert.deepEqual(await run(nth, text, what, at, false), await run(nth, text, what, at, true), what);
});

test('a colour’s code typed, then its field pressed: two steps, the second from the code, and the keyboard is not taken from the code', async () => {
  const probe = newProbe<unknown>('E', { value: '#112233' });
  mount(h(App, { probe, draw: (events) => h(ColourPicker, { inline: true, open: true, onOpenChange() {}, ...events } as never) }));
  const code = $<HTMLInputElement>('.pu-colourpicker__code input');
  act(() => code.focus());
  await typeInto(code, '#00aa00');
  await drag(DRAGGED['a colour’s field']!.on(), from([60, 60], 30), { pointerType: 'touch' });
  const [one, two] = probe.commits as Commit<{ value: string }>[];
  assert.deepEqual([probe.commits.length, one!.value.value, two!.from.value], [2, '#00aa00', '#00aa00']);
  same(doc.activeElement, code);
});

// ----------------------------------------------------------------------------------------- pressed, and let go

test('what hears a press as it lifts, before any click, hears it after the text is kept: a picture, a strip, the timeline, an easing’s row, a sheet’s grabber', async () => {
  const things: Record<string, Pick<Thing, 'draw' | 'on' | 'tells' | 'by'> & { at: Point }> = {
    'a picture': { draw: () => h(Frame, { title: 'Picture', onPicture: hears('picture') } as never), on: () => $('.pu-frame__picture'), at: [40, 40], tells: 'picture' },
    'a strip': { draw: () => h(FoldStrip, { length: 4, time: 0, fps: 24, onTime: hears('time'), onTimeInput() {} }), on: DRAGGED['a strip of the length']!.on, at: [40, 10], tells: 'time' },
    'a key of the timeline': { draw: () => timeline(), on: () => keyEl('b'), at: [xAt(1), 10], tells: 'select' },
    'the timeline’s ruler': { draw: () => timeline(), on: () => $('[data-pu-ruler]'), at: [xAt(1), 10], tells: 'time' },
    'an easing’s row': { draw: () => h(EaseRow, { ease: 'ease-out', onCommit() {}, onOpenLibrary: hears('open') }), on: () => $('.pu-easerow__glyph'), at: [40, 10], tells: 'open', by: ['touch'] },
    'a sheet’s grabber': { draw: () => h(Sheet, { title: 'S', defaultDetent: 'half', onDetent: hears('detent'), children: h('p', null, 'x') }), on: () => $('.pu-sheet__grab'), at: [200, 100], tells: 'detent' },
  };
  for (const [name, { draw, on, at, tells, by = ['mouse', 'touch'] }] of Object.entries(things))
    for (const pointerType of by) {
      await typedBeside(draw());
      await drag(on(), [at], { pointerType });
      await frame();
      assert.deepEqual([heard[0], heard.includes(tells), heard.filter((x) => x === 'text').length], ['text', true, 1], `${name}, ${pointerType}: ${heard.join(', ')}`);
      cleanup();
      heard = [];
    }
});

test('a picture’s press is told to the page as what was kept has drawn it; a hold on what that takes away is over', async () => {
  const registry = defineMenus({ commands: { use: { label: 'Use', run() {} } }, menus: { thing: ['use'], window: ['use'] }, rules: [{ match: '#thing', menu: 'thing', name: '' }], window: 'window' });
  const Page = (): ReactNode => {
    const [text, setText] = useState('Title');
    const { handlers } = useLongPress(hears('held'));
    const held = text === 'Title' ? h('div', null, h('div', { id: 'own', style: { userSelect: 'none' }, ...handlers }), h('div', { id: 'thing' })) : null;
    return h(ContextMenuProvider, { registry, children: h('div', null, h(TextField, { label: 'Name', defaultValue: 'Title', onCommit: (c) => setText(c.value) }), h(Frame, { title: 'Picture', onPicture: hears(`picture of ${text}`) } as never), held) });
  };
  for (const on of ['.pu-frame__picture', '#own', '#thing']) {
    mount(h(Page));
    const field = $<HTMLInputElement>('input');
    act(() => field.focus());
    await typeInto(field, 'Titles');
    if (on === '.pu-frame__picture') await drag($(on), [[40, 40]], { pointerType: 'touch' });
    else {
      mock.timers.enable({ apis: ['setTimeout'] });
      await act(async () => pointer($(on), 'pointerdown', 40, { pointerType: 'touch' }));
      await act(async () => mock.timers.tick(500));
      mock.timers.reset();
      assert.ok($(on) === null && $('[role="menu"]') === null, on);
    }
    assert.deepEqual(heard, on === '.pu-frame__picture' ? ['picture of Titles'] : [], on);
    cleanup();
    heard = [];
  }
});

test('a picture of the application’s own that follows the pointer: by a mouse the text is kept as it travels, before it hears that move; by a finger as it lifts', async () => {
  const Picture = (): ReactNode => h('canvas', { id: 'own', onPointerMove: hears('move'), onPointerUp: hears('up') });
  await typedBeside(h(Picture));
  await drag($('#own'), [[40, 40], [42, 40], [44, 40]]);
  assert.deepEqual(heard, ['move', 'text', 'move', 'up']);
  cleanup();
  heard = [];
  await typedBeside(h(Picture));
  await drag($('#own'), [[40, 40], [50, 40], [70, 40]], { pointerType: 'touch' });
  assert.deepEqual(heard, ['move', 'move', 'text', 'up'], 'no click follows a finger that moved');
});

test('the time of a key typed beside the timeline, then that key pressed: the playhead goes to where the key then stands, and a drag goes on from there', async () => {
  for (const pointerType of ['mouse', 'touch'])
    for (const dragged of [false, true]) {
      const told: unknown[] = [];
      let tag: string | null = null;
      const Page = (): ReactNode => {
        const [rows, setRows] = useState<readonly TimelineRow[]>(ROWS);
        const at = rows.flatMap((r) => (r.kind === 'track' ? r.keys : [])).find((k) => k.id === 'b')!.t;
        const move = (t: number): void => setRows((now) => applyMoves(now, [{ row: 'o', key: 'b', t }]));
        // Under a finger a chosen key is dragged, and any other is chosen and gone to by a tap.
        const selected = dragged ? ['b'] : [];
        return h('div', null, h('div', { id: 'time' }, h(Value, { label: 'Time', value: at, step: 0.01, resetValue: 0, onCommit: (c) => move(c.value) })), timeline({ rows, selected, onTime: (t: number) => told.push(t), onKeysInput: () => (tag = $('[data-held] [data-pu-tag]').textContent), onKeysCommit: (c: Commit<readonly KeyMove[]>) => (told.push((c.from as readonly KeyMove[])[0]!.t, c.value[0]!.t), setRows((now) => applyMoves(now, c.value))) }));
      };
      mount(h(Page));
      const field = $<HTMLInputElement>('#time input');
      act(() => field.focus());
      await typeInto(field, '2');
      await drag(keyEl('b'), dragged ? from([xAt(1), 10], xAt(1.25) - xAt(1)) : [[xAt(1), 10]], { pointerType });
      await frame();
      assert.deepEqual([told, tag], dragged ? [[2, 2.25], '2.25 s'] : [[2], null], `${pointerType}${dragged ? ', dragged' : ''}`);
      cleanup();
    }
});

test('the beginning of a bar typed beside the timeline, then the bar dragged: it is carried from where it then stands', async () => {
  for (const pointerType of ['mouse', 'touch']) {
    const spans: number[][] = [];
    const Page = (): ReactNode => {
      const [rows, setRows] = useState<readonly TimelineRow[]>(ROWS);
      const begin = (from: number): void => setRows((now) => now.map((r) => (r.kind === 'bar' ? { ...r, from } : r)));
      return h('div', null, h('div', { id: 'time' }, h(Value, { label: 'From', defaultValue: 0.5, step: 0.01, resetValue: 0, onCommit: (c) => begin(c.value) })), timeline({ rows, selected: ['title'], onBarCommit: (c: Commit<{ from: number; to: number }>) => spans.push([c.from.from, c.value.from, c.value.to]) }));
    };
    mount(h(Page));
    const field = $<HTMLInputElement>('#time input');
    act(() => field.focus());
    await typeInto(field, '1.5');
    await drag($('[data-pu-bar="title"]'), from([xAt(2), 10], xAt(2.25) - xAt(2)), { pointerType });
    assert.deepEqual(spans, [[1.5, 1.75, 3.25]], pointerType);
    cleanup();
  }
});

test('the time of a key typed beside the timeline, then a bar’s end dragged near it: the end holds to where the key then stands', async () => {
  const spans: number[] = [];
  const Page = (): ReactNode => {
    const [rows, setRows] = useState<readonly TimelineRow[]>(ROWS);
    const move = (t: number): void => setRows((now) => applyMoves(now, [{ row: 'o', key: 'b', t }]));
    return h('div', null, h('div', { id: 'time' }, h(Value, { label: 'Time', defaultValue: 1, step: 0.01, resetValue: 0, onCommit: (c) => move(c.value) })), timeline({ rows, onBarCommit: (c: Commit<{ to: number }>) => spans.push(c.value.to) }));
  };
  mount(h(Page));
  const field = $<HTMLInputElement>('#time input');
  act(() => field.focus());
  await typeInto(field, '3.47');
  await drag($('[data-pu-bar="title"] [data-edge="end"]'), from([xAt(3), 10], 88));
  assert.deepEqual(spans, [3.47], 'not 3.4583, the frame under the pointer');
});

test('a hold and a right click act before any click: what is typed is kept first, so a menu made as it opens is made of it', async () => {
  const registry = defineMenus({ commands: { use: { label: () => `Use ${$('#thing').textContent}`, run() {} } }, menus: { thing: ['use'], window: ['use'] }, rules: [{ match: '#thing', menu: 'thing', name: '' }], window: 'window' });
  const Held = (props: { children: ReactNode }): ReactNode => {
    const { handlers } = useLongPress(() => heard.push(`held ${props.children}`));
    return h('div', { id: 'own', style: { userSelect: 'none' }, ...handlers }, props.children);
  };
  const Page = (): ReactNode => {
    const [text, setText] = useState('Title');
    return h(ContextMenuProvider, { registry, children: h('div', null, h(TextField, { label: 'Name', defaultValue: 'Title', onCommit: (c) => (heard.push('text'), setText(c.value)) }), h('div', { id: 'thing' }, text), h(Held, null, text)) });
  };
  const start = async (): Promise<void> => {
    mock.timers.enable({ apis: ['setTimeout'] });
    mount(h(Page));
    const field = $<HTMLInputElement>('input');
    act(() => field.focus());
    await typeInto(field, 'Titles');
  };
  const hold = async (el: Element): Promise<void> => {
    await act(async () => pointer(el, 'pointerdown', 40, { pointerType: 'touch' }));
    await act(async () => mock.timers.tick(500));
  };
  const lines = (): (string | null)[] => Array.from(doc.querySelectorAll('[role="menuitem"]'), (el) => el.textContent);
  await start();
  await hold($('#own'));
  assert.deepEqual(heard, ['text', 'held Titles']);
  cleanup();
  mock.timers.reset();
  heard = [];
  await start();
  await hold($('#thing'));
  assert.deepEqual([heard, lines()], [['text'], ['Use Titles']]);
  cleanup();
  mock.timers.reset();
  heard = [];
  await start();
  await act(async () => pointer($('#thing'), 'pointerdown', 40, { button: 2, buttons: 2 }));
  await act(async () => void $('#thing').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 10 })));
  assert.deepEqual([heard, lines()], [['text'], ['Use Titles']]);
});

// ------------------------------------------------------------------------------------------- nothing is taken

test('a finger’s scroll that a drag leaves to the browser keeps nothing: the timeline’s lanes, a sheet’s list, a picture of lights', async () => {
  const things: Record<string, Pick<Thing, 'draw' | 'on' | 'way'>> = {
    'a key not chosen': { draw: () => timeline(), on: () => keyEl('b'), way: () => from([xAt(1), 10], 60) },
    'a bar not chosen': { draw: () => timeline(), on: () => $('[data-pu-bar="title"]'), way: () => from([xAt(1), 10], 60) },
    'the lanes': { draw: () => timeline(), on: () => $('.pu-timeline__sheet'), way: () => from([xAt(3.5), 200], 60) },
    'a sheet’s list, pushed up at full': { draw: () => h(Sheet, { title: 'S', defaultDetent: 'full', children: h('p', null, 'x') }), on: () => $('.pu-sheet__body'), way: () => from([200, 400], 0, -60) },
    'a picture of lights': { draw: () => lights(), on: () => $('.pu-lights__ground'), way: () => from([390, 215], -40) },
  };
  for (const [name, { draw, on, way }] of Object.entries(things)) {
    const field = await typedBeside(draw());
    const el = on();
    const points = way();
    await drag(el, points, { pointerType: 'touch', release: false });
    // The browser takes the pointer for its scroll.
    await act(async () => pointer(el, 'pointercancel', points.at(-1)![0], { y: points.at(-1)![1], pointerType: 'touch' }));
    assert.deepEqual([heard, field.value], [[], 'Titles'], name);
    cleanup();
    heard = [];
  }
  // Pulled down it is the sheet that moves, and the text is kept.
  await typedBeside(h(Sheet, { title: 'S', defaultDetent: 'full', children: h('p', null, 'x') }));
  await drag($('.pu-sheet__grab'), from([200, 100], 0, 60), { pointerType: 'touch' });
  assert.deepEqual(heard, ['text']);
});

test('accept: asked once as the slop is passed, before anything; refused, the text stays as it is and nothing more is asked; taken, onStart reads what was kept', async () => {
  for (const takes of [true, false]) {
    const Page = (): ReactNode => {
      const [text, setText] = useState('Title');
      return h('div', null, h(TextField, { label: 'Name', value: text, onInput: setText, onCommit: (c) => (heard.push('text'), setText(`${c.value}!`)) }), h(Mine, { accept: () => (heard.push('accept'), takes), onStart: () => void heard.push(`start ${text}`), onMove: hears('move'), onEnd: hears('end'), onCancel: hears('cancel') }));
    };
    mount(h(Page));
    const field = $<HTMLInputElement>('input');
    act(() => field.focus());
    await typeInto(field, 'Titles');
    await drag($('#mine'), [[40, 10], [42, 10], [60, 10], [70, 10]], { pointerType: 'touch', release: takes });
    if (!takes) await act(async () => pointer($('#mine'), 'pointercancel', 70, { pointerType: 'touch' }));
    assert.deepEqual(heard, takes ? ['accept', 'text', 'start Titles!', 'move', 'move', 'end'] : ['accept']);
    cleanup();
    heard = [];
  }
  // A drag whose element what was kept takes away is over: it begins nothing.
  const Gone = (): ReactNode => {
    const [there, setThere] = useState(true);
    return h('div', null, h(TextField, { label: 'Name', defaultValue: '', onCommit: () => setThere(false) }), there ? h(Mine, { onStart: hears('start'), onMove: hears('move'), onEnd: hears('end') }) : null);
  };
  mount(h(Gone));
  act(() => $('input').focus());
  await typeInto($('input'), 'Titles');
  const mine = $('#mine');
  await drag(mine, [[40, 10], [60, 10], [70, 10]]);
  assert.deepEqual([heard, doc.querySelector('#mine') === null], [[], true]);
});
