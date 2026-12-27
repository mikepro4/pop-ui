// Other people's pointers: where they are written over a picture and over a box, that nothing is drawn again for them, how they go
// on between two tellings, and who stands at the edge.
import { dom, pointer } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, StrictMode, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { runFrames, useTestClock, wait } from './clock.test-helper.ts';
import { AREA, drawnAt, FRAME, layArea, turnWheel } from './canvas.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { toPixels } from './canvas-math.ts';
import { CanvasView, type CanvasViewProps } from './canvas-view.ts';
import type { Person } from './people.ts';
import { createPresencePlaces, PresenceCursors, type PresenceCursorsProps } from './presence-cursors.ts';
import { cleanup, mount, press, sizeAll } from './render.test-helper.ts';

useTestClock();
let laid: ReturnType<typeof layArea>;
let resize: ReturnType<typeof fakeResize>;
const undo: (() => void)[] = [];
beforeEach(() => {
  resize = fakeResize();
  laid = layArea();
});
afterEach(() => {
  cleanup();
  for (const back of undo.splice(0)) back();
  laid.undo();
  resize.undo();
});

const PEOPLE: readonly Person[] = [{ id: 'ana', name: 'Ana Reyes' }, { id: 'ben', name: 'Ben Okafor' }, { id: 'chiyo', name: 'Chiyo Tanaka', away: true }];
const over = (props: Partial<PresenceCursorsProps> & Pick<PresenceCursorsProps, 'places'>, more: Partial<CanvasViewProps> = {}): ReactNode => h(CanvasView, { frame: FRAME, label: 'Picture', ...more }, h(PresenceCursors, { people: PEOPLE, ...props }));

const part = (name: string): HTMLElement => dom.document.querySelector<HTMLElement>(`[data-pu-part="${name}"]`)!;
const isSeen = (name: string): boolean => part(name).hasAttribute('data-seen');
/** Where one's arrow is written, in the area's pixels. */
const at = (id: string): [number, number] => /translate\((.*)px, (.*)px\)/.exec(part(`at ${id}`).style.transform)!.slice(1).map(Number) as [number, number];
/** A place of the frame in the area's pixels, as the picture is drawn now. */
const drawn = (x: number, y: number): [number, number] => {
  const px = toPixels({ x, y }, drawnAt());
  return [px.x, px.y];
};
const near = (a: readonly number[], b: readonly number[], by = 0.02): void => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]!) <= by, `${a.join(', ')} is not ${b.join(', ')}`));
const frames = (ms: number): void => act(() => runFrames(ms));

test('each stands where it was first told to be, in the frame’s units, with the name under it; no pointer for you, nor for who has no place', () => {
  const places = createPresencePlaces();
  places.tell('ana', { x: 100, y: 100 });
  places.tell('ben', { x: 960, y: 540 });
  mount(over({ places, you: 'ana' }));
  assert.equal(part('at ana'), null);
  near(at('ben'), drawn(960, 540));
  assert.deepEqual(['at ben', 'name ben', 'at chiyo', 'name chiyo', 'edge ben'].map(isSeen), [true, true, false, false, false]);
  const [x, y] = at('ben');
  assert.equal(part('name ben').style.transform, `translate(clamp(4px, ${x + 11}px, calc(1000px - 100% - 4px)), ${y + 15}px)`);
  assert.equal(part('name ben').textContent, 'Ben Okafor');
  assert.ok(part('at ben').closest('[aria-hidden="true"]'));
  assert.equal(part('at chiyo').hasAttribute('data-away'), true);
});

test('told of a new place it goes there over some frames, never past, and React draws nothing for it', () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 200, y: 200 });
  let draws = 0;
  mount(h(Profiler, { id: 'all', onRender: () => (draws += 1) }, over({ places })));
  const before = draws;
  const from = at('ben');
  act(() => places.tell('ben', { x: 1200, y: 200 }));
  near(at('ben'), from);
  let last = from[0];
  for (let i = 0; i < 6; i += 1) {
    frames(16);
    assert.ok(at('ben')[0] > last && at('ben')[0] < drawn(1200, 200)[0], `${at('ben')[0]}`);
    last = at('ben')[0];
  }
  frames(600);
  near(at('ben'), drawn(1200, 200), 0.02);
  assert.equal(draws, before);
});

test('with less motion asked for it stands where it is told to be in the next frame', () => {
  const had = Object.getOwnPropertyDescriptor(dom, 'matchMedia');
  Object.defineProperty(dom, 'matchMedia', { configurable: true, value: (query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {} }) });
  undo.push(() => (had ? Object.defineProperty(dom, 'matchMedia', had) : void delete (dom as unknown as Record<string, unknown>)['matchMedia']));
  const places = createPresencePlaces();
  places.tell('ben', { x: 200, y: 200 });
  mount(over({ places }));
  act(() => places.tell('ben', { x: 1200, y: 700 }));
  frames(16);
  near(at('ben'), drawn(1200, 700));
});

test('as the view moves they go with the picture in the same frame', async () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 960, y: 540 });
  mount(over({ places }, { defaultView: { zoom: 2, x: 0.5, y: 0.5 } }));
  const [x, y] = at('ben');
  turnWheel({ deltaX: 60, deltaY: 40 });
  frames(16);
  near(at('ben'), [x - 60, y - 40]);
  await wait(300);
});

test('a place that is null, or no number, is no pointer; told again it stands there at once', () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 960, y: 540 });
  mount(over({ places }));
  for (const nowhere of [null, { x: Number.NaN, y: 3 }]) {
    act(() => places.tell('ben', nowhere));
    frames(16);
    assert.deepEqual([isSeen('at ben'), isSeen('name ben'), isSeen('edge ben')], [false, false, false]);
    act(() => places.tell('ben', { x: 400, y: 300 }));
    frames(16);
    near(at('ben'), drawn(400, 300));
    assert.equal(isSeen('at ben'), true);
  }
});

test('names “moving” go two seconds after the hand has come to rest, and are back as it moves; “never” has none', async () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 960, y: 540 });
  const m = mount(over({ places, names: 'moving' }));
  frames(32);
  const still = (): boolean => part('name ben').hasAttribute('data-still');
  assert.equal(still(), false);
  await wait(200);
  assert.equal(still(), false);
  await wait(1900);
  assert.equal(still(), true);
  act(() => places.tell('ben', { x: 900, y: 540 }));
  assert.equal(still(), false);
  m.render(over({ places, names: 'never' }));
  assert.equal(part('name ben'), null);
  assert.equal(isSeen('at ben'), true);
});

test('who is outside the view is a disc at the edge with its point on the way out, one press from being gone to', () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 960, y: 5000 });
  const picked: string[] = [];
  mount(over({ places, onPick: (id) => picked.push(id) }));
  assert.deepEqual([isSeen('at ben'), isSeen('name ben'), isSeen('edge ben')], [false, false, true]);
  const edge = part('edge ben');
  assert.equal(edge.style.transform, `translate(500px, ${AREA.height - 19}px)`);
  assert.equal(edge.style.getPropertyValue('--pu-person-way'), '90deg');
  assert.deepEqual([edge.localName, edge.getAttribute('tabindex')], ['button', '-1']);
  press(edge);
  assert.deepEqual(picked, ['ben']);
  act(() => places.tell('ben', { x: 960, y: 540 }));
  frames(800);
  assert.deepEqual([isSeen('at ben'), isSeen('edge ben')], [true, false]);
});

test('a press on a disc at the edge is not the picture’s: the view does not take it, nor what is chosen', () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 4000, y: 540 });
  let pressed = 0;
  mount(h('div', { onPointerDown: () => (pressed += 1) }, over({ places, onPick: () => {} })));
  act(() => pointer(part('edge ben'), 'pointerdown', AREA.left + AREA.width - 19, { y: AREA.top + 300 }));
  assert.equal(dom.document.querySelector('.pu-canvas')!.hasAttribute('data-viewing'), false);
  assert.equal(pressed, 1);
});

test('many on one side: four discs and the count of the others; without `edges` nobody is told of', () => {
  const places = createPresencePlaces();
  const people = Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, name: `Person ${i}` }));
  for (const [i, { id }] of people.entries()) places.tell(id, { x: 6000, y: 200 + i * 20 });
  const m = mount(h(CanvasView, { frame: FRAME, label: 'Picture' }, h(PresenceCursors, { people, places })));
  assert.equal(people.filter(({ id }) => isSeen(`edge ${id}`)).length, 4);
  assert.deepEqual([isSeen('more right'), part('more right').textContent, isSeen('more left')], [true, '+26', false]);
  m.render(h(CanvasView, { frame: FRAME, label: 'Picture' }, h(PresenceCursors, { people, places, edges: false })));
  assert.equal(dom.document.querySelectorAll('[data-edge]').length, 0);
});

test('under a finger that can press them they stand 48 px apart and 24 from the edge, as many as there is room for', () => {
  const places = createPresencePlaces();
  const people = Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, name: `Person ${i}` }));
  for (const [i, { id }] of people.entries()) places.tell(id, { x: 6000, y: 500 + i });
  const under = (more: Partial<PresenceCursorsProps>): ReactNode => h('div', { 'data-density': 'touch' }, h(CanvasView, { frame: FRAME, label: 'Picture' }, h(PresenceCursors, { people, places, ...more })));
  const stand = (): [number, number][] => [...dom.document.querySelectorAll<HTMLElement>('[data-edge][data-seen]')].map((el) => /translate\((.*)px, (.*)px\)/.exec(el.style.transform)!.slice(1).map(Number) as [number, number]).sort((a, b) => a[1] - b[1]);
  const steps = (): number[] => stand().flatMap(([, y], i, all) => (i ? [Math.round(y - all[i - 1]![1])] : []));
  const m = mount(under({ onPick: () => {} }));
  assert.deepEqual([steps(), new Set(stand().map(([x]) => x))], [[48, 48, 48, 48], new Set([AREA.width - 24])]);
  // With nothing to press there is no need of it.
  m.render(under({}));
  assert.deepEqual([steps(), new Set(stand().map(([x]) => x))], [[32, 32, 32, 32], new Set([AREA.width - 19])]);
});

/** A pointer comes on a disc, from another or from elsewhere, or leaves it. */
const goes = (type: 'pointerover' | 'pointerout', on: HTMLElement, other: Element = dom.document.body, pointerType = 'mouse'): void =>
  act(() => void on.dispatchEvent(new dom.PointerEvent(type, { bubbles: true, pointerType, relatedTarget: other as never })));

test('under a pointer the discs at the edge hold still, all of them, and go on as it leaves', () => {
  const places = createPresencePlaces();
  places.tell('ana', { x: 4000, y: 100 });
  places.tell('ben', { x: 4000, y: 540 });
  mount(over({ places, onPick: () => {} }));
  const [ana, ben] = [part('edge ana'), part('edge ben')];
  const stand = (): string[] => [ana, ben].map((one) => one.style.transform);
  const stood = stand();
  goes('pointerover', ben.querySelector<HTMLElement>('.pu-people__pin')!);
  act(() => places.tell('ben', { x: 4000, y: 2000 }));
  act(() => places.tell('ana', { x: -4000, y: 100 }));
  frames(600);
  assert.deepEqual(stand(), stood);
  // From one to the next it has not left them.
  goes('pointerout', ben, ana);
  assert.deepEqual(stand(), stood);
  goes('pointerout', ana);
  assert.ok(stand().every((now, i) => now !== stood[i]));
});

test('a finger has left a disc as it lifts, though a browser still has the one it tapped as hovered: the view goes to whom it stood for, and who is out of it now is told of', () => {
  const places = createPresencePlaces();
  places.tell('ana', { x: 960, y: 540 });
  places.tell('ben', { x: 9000, y: 540 });
  mount(over({ places, onPick: () => places.tell('ben', { x: 960, y: 540 }) }));
  assert.deepEqual([isSeen('edge ana'), isSeen('edge ben')], [false, true]);
  const edge = part('edge ben');
  const query = dom.HTMLElement.prototype.querySelector;
  dom.HTMLElement.prototype.querySelector = function (this: HTMLElement, selector: string) {
    return selector.endsWith(':hover') ? edge : query.call(this, selector);
  } as typeof query;
  undo.push(() => (dom.HTMLElement.prototype.querySelector = query));
  goes('pointerover', edge, undefined, 'touch');
  act(() => places.tell('ana', { x: -9000, y: 540 }));
  frames(600);
  assert.equal(isSeen('edge ana'), false, 'while it is down none of them moves');
  goes('pointerout', edge, undefined, 'touch');
  assert.equal(isSeen('edge ana'), false, 'nor as it lifts: its press is for what stands there');
  act(() => edge.click());
  frames(600);
  assert.deepEqual([isSeen('edge ana'), isSeen('edge ben'), isSeen('at ben')], [true, false, true]);
});

test('a finger that leaves a disc without a press lets them go on a little later, and a pointer that comes on one holds them again', async () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 4000, y: 540 });
  mount(over({ places, onPick: () => {} }));
  const edge = part('edge ben');
  const stood = edge.style.transform;
  goes('pointerover', edge, undefined, 'touch');
  act(() => places.tell('ben', { x: 4000, y: 2000 }));
  frames(600);
  goes('pointerout', edge, undefined, 'touch');
  assert.equal(edge.style.transform, stood);
  await wait(320);
  const gone = edge.style.transform;
  assert.notEqual(gone, stood);
  goes('pointerover', edge);
  act(() => places.tell('ben', { x: 4000, y: 540 }));
  frames(600);
  assert.equal(edge.style.transform, gone);
});

test('a disc takes no keyboard as it is pressed: it goes as they come into view, and the picture’s keys would go with it', () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 4000, y: 540 });
  mount(over({ places, onPick: () => {} }));
  const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  act(() => void part('edge ben').dispatchEvent(down));
  assert.equal(down.defaultPrevented, true);
});

test('who leaves while a pointer is on their disc holds the others no longer', () => {
  const places = createPresencePlaces();
  places.tell('ana', { x: 4000, y: 100 });
  places.tell('ben', { x: 4000, y: 540 });
  const m = mount(over({ places }));
  goes('pointerover', part('edge ben'));
  m.render(over({ places, people: PEOPLE.filter(({ id }) => id !== 'ben') }));
  const stood = part('edge ana').style.transform;
  act(() => places.tell('ana', { x: -4000, y: 100 }));
  frames(600);
  assert.notEqual(part('edge ana').style.transform, stood);
});

test('the rulers of a picture are no place for them', () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 960, y: -4000 });
  mount(over({ places }, { rulers: true }));
  assert.match(part('edge ben').style.transform, /, 39px\)$/);
});

test('over a box that is no picture a place is in the box’s pixels', () => {
  undo.push(sizeAll('pu-people', 400, 300));
  const places = createPresencePlaces();
  places.tell('ana', { x: 120, y: 80 });
  places.tell('ben', { x: 120, y: 900 });
  mount(h('div', { style: { position: 'relative' } }, h(PresenceCursors, { people: PEOPLE, places })));
  resize.fire();
  assert.deepEqual(at('ana'), [120, 80]);
  assert.deepEqual([isSeen('at ana'), isSeen('at ben'), isSeen('edge ben')], [true, false, true]);
});

test('a record of places does for what seldom moves, and is walked to as a store’s are', () => {
  const m = mount(over({ places: { ben: { x: 200, y: 200 } } }));
  near(at('ben'), drawn(200, 200));
  m.render(over({ places: { ben: { x: 1200, y: 200 }, ana: { x: 10, y: 10 } } }));
  near(at('ben'), drawn(200, 200));
  frames(700);
  near(at('ben'), drawn(1200, 200), 0.02);
  near(at('ana'), drawn(10, 10));
  m.render(over({ places: {} }));
  frames(16);
  assert.equal(isSeen('at ben'), false);
});

test('who leaves is forgotten, and once the part has gone nothing runs on', () => {
  const places = createPresencePlaces();
  for (const { id } of PEOPLE) places.tell(id, { x: 300, y: 300 });
  const m = mount(h(StrictMode, null, over({ places, names: 'moving' })));
  m.render(h(StrictMode, null, over({ places, names: 'moving', people: PEOPLE.slice(1) })));
  assert.equal(part('at ana'), null);
  act(() => places.tell('ana', { x: 900, y: 300 }));
  act(() => places.tell('ben', { x: 900, y: 300 }));
  m.unmount();
  places.tell('ben', { x: 1000, y: 300 });
  runFrames(64);
});

test('a server draws who there is and nowhere', () => {
  const places = createPresencePlaces();
  places.tell('ben', { x: 10, y: 10 });
  const html = renderToString(h(PresenceCursors, { people: PEOPLE, places }));
  assert.match(html, /^<div class="pu-people" data-names="always" aria-hidden="true">/);
  assert.doesNotMatch(html, /data-seen|translate/);
});
