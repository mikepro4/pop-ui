// What the others have chosen: a line round each thing in the colour of whoever chose it, one round the other and round your own
// box, and their names at the first of them.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, type ReactNode } from 'react';
import { runFrames, useTestClock, wait } from './clock.test-helper.ts';
import { drawnAt, FITTED, FRAME, layArea, turnWheel } from './canvas.test-helper.ts';
import { box, BOXES } from './selection.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { CanvasView, type CanvasViewProps } from './canvas-view.ts';
import { createBoxHitTest } from './hit-test.ts';
import { personColours, type Person } from './people.ts';
import { PresenceSelections, type PresenceSelectionsProps } from './presence-selections.ts';
import { cleanup, mount } from './render.test-helper.ts';

useTestClock();
let laid: ReturnType<typeof layArea>;
let resize: ReturnType<typeof fakeResize>;
beforeEach(() => {
  resize = fakeResize();
  laid = layArea();
});
afterEach(() => {
  cleanup();
  laid.undo();
  resize.undo();
});

const PEOPLE: readonly Person[] = [{ id: 'you', name: 'Ana Reyes' }, { id: 'ben', name: 'Ben Okafor' }, { id: 'chiyo', name: 'Chiyo Tanaka' }];
const hit = createBoxHitTest(BOXES);
const over = (props: Partial<PresenceSelectionsProps> & Pick<PresenceSelectionsProps, 'chosen'>, more: Partial<CanvasViewProps> = {}): ReactNode => h(CanvasView, { frame: FRAME, label: 'Picture', ...more }, h(PresenceSelections, { people: PEOPLE, you: 'you', boxOf: hit.boxOf, ...props }));

const path = (id: string): string => dom.document.querySelector(`.pu-people__lines path[data-id="${id}"]`)?.getAttribute('d') ?? '';
/** The extent of what one's line is drawn by, in the area's pixels, thing by thing. */
function extents(id: string): number[][] {
  return path(id).split(/(?=M)/).filter(Boolean).map((one) => {
    const all = [...one.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)] as const);
    return [Math.min(...all.map(([x]) => x)), Math.min(...all.map(([, y]) => y)), Math.max(...all.map(([x]) => x)), Math.max(...all.map(([, y]) => y))];
  });
}
const names = (): string[] => [...dom.document.querySelectorAll<HTMLElement>('.pu-people__names')].map((one) => `${one.dataset.at}: ${[...one.children].map((name) => name.textContent).join(' + ')}${one.hidden ? ' (hidden)' : ''}`);
/** How far out of a thing a line's middle is, at its left side. */
const outOf = (id: string, thing: string, i = 0): number => drawnAt().x + hit.boxOf(thing)!.x * drawnAt().scale - extents(id)[i]![0]!;
const near = (a: number, b: number, by = 0.51): void => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('a line round each thing somebody has chosen, in their colour, and the name at the first of them', () => {
  mount(over({ chosen: { ben: ['title', 'photo'] } }));
  assert.equal(extents('ben').length, 2);
  near(outOf('ben', 'title'), 0.75);
  assert.deepEqual(names(), ['title: Ben Okafor']);
  const colour = personColours(PEOPLE).get('ben');
  for (const one of ['.pu-people__lines path', '.pu-people__name']) assert.equal(dom.document.querySelector<HTMLElement>(one)!.style.getPropertyValue('--pu-person'), colour, one);
  assert.ok(dom.document.querySelector('.pu-people')!.closest('[aria-hidden="true"]'));
});

test('several on one thing stand one round the other, outside your own box, with their names side by side', () => {
  const m = mount(over({ chosen: { ben: ['title'], chiyo: ['title'] } }));
  const first = outOf('ben', 'title');
  near(outOf('chiyo', 'title') - first, 2.5, 0.01);
  assert.deepEqual(names(), ['title: Ben Okafor + Chiyo Tanaka']);
  m.render(over({ chosen: { you: ['title'], ben: ['title'], chiyo: ['title'] } }));
  near(outOf('ben', 'title') - first, 1.5, 0.01);
  near(outOf('chiyo', 'title') - first, 4, 0.01);
  assert.equal(path('you'), '', 'your box is the SelectionBox’s');
  assert.deepEqual(names(), ['title: Ben Okafor + Chiyo Tanaka']);
});

test('a thing that is not there has no line and no name: the name is at the next', () => {
  const m = mount(over({ chosen: { ben: ['gone', 'photo'], chiyo: ['gone'] } }));
  assert.equal(extents('ben').length, 1);
  assert.equal(path('chiyo'), '');
  assert.deepEqual(names(), ['photo: Ben Okafor']);
  m.render(over({ chosen: { ben: [] } }));
  assert.equal(dom.document.querySelectorAll('.pu-people__lines path').length, 0);
  m.render(over({ chosen: { ben: ['photo'] }, names: false }));
  assert.deepEqual([names(), extents('ben').length], [[], 1]);
});

test('as the view moves they go with the picture in the same frame, and React draws nothing for it', async () => {
  let draws = 0;
  mount(h(Profiler, { id: 'all', onRender: () => (draws += 1) }, over({ chosen: { ben: ['title'] } }, { defaultView: { zoom: 2, x: 0.3, y: 0.3 } })));
  const [[x, y] = []] = extents('ben');
  const before = draws;
  turnWheel({ deltaX: 50, deltaY: 30 });
  act(() => runFrames(16));
  near(extents('ben')[0]![0]!, x! - 50, 1);
  near(extents('ben')[0]![1]!, y! - 30, 1);
  assert.equal(draws, before);
  await wait(300);
});

test('a thing that moves takes its line with it; out of view it has no name, partly in view its name is kept inside', () => {
  const things = (x: number): PresenceSelectionsProps['boxOf'] => (id) => (id === 'one' ? box(x, 400, 300, 200) : null);
  const m = mount(over({ chosen: { ben: ['one'] }, boxOf: things(100) }));
  const [[x] = []] = extents('ben');
  m.render(over({ chosen: { ben: ['one'] }, boxOf: things(300) }));
  near(extents('ben')[0]![0]! - x!, 200 * FITTED, 1);
  assert.match(dom.document.querySelector<HTMLElement>('.pu-people__names')!.style.transform, /^translate\(clamp\(4px, .*px, calc\(1000px - 100% - 4px\)\), clamp\(4px, calc\(.*px - 100%\), calc\(600px - 100% - 4px\)\)\)$/);
  m.render(over({ chosen: { ben: ['one'] }, boxOf: things(-900) }));
  assert.deepEqual(names(), ['one: Ben Okafor (hidden)']);
  m.render(over({ chosen: { ben: ['one'] }, boxOf: things(-200) }));
  assert.deepEqual(names(), ['one: Ben Okafor']);
});

test('the names stand inside the rulers of the picture, and past the square of your own box', () => {
  const where = (): string => dom.document.querySelector<HTMLElement>('.pu-people__names')!.style.transform;
  const m = mount(over({ chosen: { ben: ['title'] } }, { rulers: true }));
  assert.match(where(), /^translate\(clamp\(24px, [\d.]+px, calc\(1000px - 100% - 4px\)\), clamp\(24px, /);
  m.render(over({ chosen: { you: ['title'], ben: ['title'] } }, { rulers: true }));
  assert.match(where(), /^translate\(clamp\(24px, calc\([\d.]+px \+ var\(--pu-selection-handle\) \/ 2 \+ 2px\), /);
});
