// The rulers and guides over a picture an application draws and moves itself: drawn as a CanvasView draws them, by a view that
// is told; what a mouse, a finger and the keys do to a guide there; and what is left to the picture under them.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { useTestClock, wait } from './clock.test-helper.ts';
import { AREA, down, drawnAt, FRAME, layArea, move, onPage, press, up, type With } from './canvas.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import type { Guide } from './canvas-guides.ts';
import type { Box, FramePlace, Point } from './canvas-math.ts';
import { CanvasRulers, type CanvasRulersProps } from './canvas-rulers-alone.ts';
import { CanvasView } from './canvas-view.ts';
import { typeInto } from './consumers.test-helper.ts';
import { FINGER } from './selection.test-helper.ts';
import type { Commit } from './types.ts';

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
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
});

const LOOK: FramePlace = { scale: 0.5, x: 20, y: 30 };
const GUIDES: readonly Guide[] = [{ id: 'up', axis: 'x', at: 1000 }, { id: 'flat', axis: 'y', at: 600 }];
type Told = {
  inputs: string[][];
  commits: Commit<readonly Guide[]>[];
  cancels: (readonly Guide[])[];
  now: readonly Guide[];
  /** What the application round it hears of its presses. */
  heard: string[];
  look(next: FramePlace): Promise<void>;
};
/** An application with a zoom of its own, which hears presses round its picture as well. */
function stage(more: Partial<CanvasRulersProps> = {}): Told {
  const told: Told = { inputs: [], commits: [], cancels: [], now: GUIDES, heard: [], look: async () => {} };
  function Page(): ReactNode {
    const [look, setLook] = useState(LOOK);
    const [guides, setGuides] = useState(GUIDES);
    Object.assign(told, { now: guides, look: (next: FramePlace) => act(async () => setLook(next)) });
    const hear = (event: { type: string }): void => void told.heard.push(event.type);
    return h(
      'div',
      { className: 'app', onPointerDown: hear, onMouseDown: hear, onClick: hear, onDoubleClick: hear },
      h('i', { className: 'picture' }),
      h(CanvasRulers, {
        frame: FRAME,
        place: look,
        guides,
        onGuidesInput: (next) => (told.inputs.push(places(next)), setGuides(next)),
        onGuidesCommit: (c) => (told.commits.push(c), setGuides(c.value)),
        onGuidesCancel: (from) => (told.cancels.push(from), setGuides(from)),
        ...more,
      }),
    );
  }
  mount(h(Page));
  return told;
}
const places = (guides: readonly Guide[]): string[] => guides.map((one) => one.axis + one.at);
const own = (): HTMLElement => dom.document.querySelector<HTMLElement>('.pu-canvas-rulers')!;
const strip = (axis: 'x' | 'y'): HTMLElement => dom.document.querySelector<HTMLElement>(`.pu-canvas-rulers__strip[data-axis="${axis}"]`)!;
const line = (id: string): HTMLElement => dom.document.querySelector<HTMLElement>(`[data-guide="${id}"]`)!;
const at = (x: number, y: number, look: FramePlace = LOOK): Point => onPage({ x, y }, AREA, look);
const onRuler = (axis: 'x' | 'y', of: number): Point => (axis === 'x' ? { x: at(of, 0).x, y: AREA.top + 10 } : { x: AREA.left + 10, y: at(0, of).y });
/** A press on one element, and wherever the hand goes with it then. */
async function drag(on: Element, to: readonly Point[], more: With = {}, release = true): Promise<void> {
  await down(to[0]!, more, on);
  for (const one of to.slice(1)) await move(one, more, own());
  if (release) await up(to.at(-1)!, more, own());
}

test('told the same view, it draws what a CanvasView draws', () => {
  const chosen: Box = { x: 200, y: 200, w: 400, h: 100 };
  mount(h(CanvasView, { frame: FRAME, defaultView: { zoom: 1.7, x: 0.4, y: 0.6 }, rulers: true, guides: GUIDES, selection: chosen, onGuidesCommit() {} }));
  const [look, drawn] = [drawnAt(), dom.document.querySelector('.pu-rulers')!.innerHTML];
  cleanup();
  mount(h(CanvasRulers, { frame: FRAME, place: look, guides: GUIDES, selection: chosen, onGuidesCommit() {} }));
  assert.equal(dom.document.querySelector('.pu-rulers')!.innerHTML, drawn);
  assert.ok(own().hasAttribute('data-placed'));
});

test('a guide pulled out by a mouse or a finger: inputs, one commit, held by the middle and the edges, never out of the frame; the application hears no press', async () => {
  for (const by of [{}, FINGER]) {
    const told = stage();
    await drag(strip('y'), [onRuler('y', 400), at(300, 400), at(955, 420)], by);
    await drag(strip('x'), [onRuler('x', 400), at(400, 300), at(400, 1079), at(400, 1140)], by);
    assert.deepEqual(told.commits.map((c) => [places(c.value).slice(2), c.label]), [[['x960'], 'Add a guide'], [['x960', 'y1080'], 'Add a guide']]);
    assert.deepEqual(told.inputs.map((one) => one.at(-1)), ['x300', 'x960', 'y300', 'y1080']);
    assert.deepEqual([told.heard, told.commits[1]!.from.length], [[], 3]);
    cleanup();
  }
});

test('a guide is moved by its line, or by its end on the ruler, and goes when it is let go of there; Esc puts it back', async () => {
  const told = stage();
  await drag(line('up'), [at(1000, 500), at(1100, 500)]);
  await drag(strip('y'), [onRuler('y', 600), { ...at(0, 700), x: AREA.left + 10 }], FINGER);
  assert.deepEqual(places(told.now), ['x1100', 'y700']);
  await drag(line('up'), [at(1100, 500), at(1200, 500)], {}, false);
  await press(dom.document.body, 'Escape');
  await up(at(1200, 500), {}, own());
  assert.deepEqual([places(told.now), told.commits.length, told.cancels.length], [['x1100', 'y700'], 2, 1]);
  await drag(line('flat'), [at(500, 700), onRuler('x', 500)]);
  assert.deepEqual([places(told.now), told.commits[2]!.label, dom.document.activeElement === own()], [['x1100'], 'Take the guide away', true]);
});

test('as the application moves its picture, the rulers and the guides are where it says in the same drawing, under a hand too', async () => {
  const told = stage();
  assert.equal(line('up').style.translate, '520px 0');
  await told.look({ scale: 1, x: -400, y: 0 });
  assert.equal(line('up').style.translate, '600px 0');
  await drag(line('up'), [at(1000, 500, { scale: 1, x: -400, y: 0 }), at(1100, 500, { scale: 1, x: -400, y: 0 })], {}, false);
  await told.look({ scale: 1, x: -450, y: 0 });
  assert.deepEqual([places(told.now), line('up').style.translate], [['x1150', 'y600'], '700px 0'], 'the hand has not moved');
  await up(at(1100, 500, { scale: 1, x: -400, y: 0 }), {}, own());
  assert.deepEqual(told.commits.map((c) => places(c.value)), [['x1150', 'y600']]);
  laid.now.width = 720;
  resize.fire();
  assert.ok(line('up').hasAttribute('data-end'), 'its number stands on the other side, by the area’s new end');
});

test('what is chosen is marked on both rulers, and nothing is where nothing is', () => {
  const bands = (): (string | null)[] => [...dom.document.querySelectorAll<HTMLElement>('.pu-rulers__chosen')].map((one) => (one.hidden ? null : one.style.translate + ' ' + (one.style.width || one.style.height)));
  const root = mount(h(CanvasRulers, { frame: FRAME, place: LOOK, selection: { x: 200, y: 100, w: 400, h: 60 } }));
  assert.deepEqual(bands(), ['120px 0 200px', '0 80px 30px']);
  root.render(h(CanvasRulers, { frame: FRAME, place: LOOK }));
  assert.deepEqual(bands(), [null, null]);
});

test('a right click on a guide and a finger’s hold on its end open its menu; its place is typed; the ruler’s own right click is let by', async () => {
  const told = stage();
  const lines = (): HTMLElement[] => [...dom.document.querySelectorAll<HTMLElement>('.pu-menu__line')];
  const by = at(1000, 500);
  rightClick(line('up'), by.x, by.y);
  assert.equal(lines().length, 2);
  await act(async () => lines()[0]!.click());
  const field = dom.document.querySelector<HTMLInputElement>('.pu-guide__field')!;
  await typeInto(field, '9000');
  await press(field, 'Enter');
  assert.deepEqual([places(told.now), dom.document.activeElement === line('up')], [['x1920', 'y600'], true]);
  await wait(400);
  const end = onRuler('y', 600);
  await down(end, FINGER, strip('y'));
  await wait(600);
  await up(end, FINGER, strip('y'));
  assert.equal(lines().length, 2);
  await press(lines()[0]!, 'Escape');
  await wait(400);
  rightClick(strip('x'), AREA.left + 100, AREA.top + 10);
  assert.equal(lines().length, 0);
});

test('with rulers={false} the guides stand alone; with nothing to tell, they are lines and no stop of the keyboard', async () => {
  const told = stage({ rulers: false, onGuidesCommit: undefined as never });
  assert.deepEqual([dom.document.querySelectorAll('.pu-canvas-rulers__strip, .pu-rulers__ruler, .pu-guide[tabindex="0"]').length, line('up').getAttribute('aria-disabled')], [0, 'true']);
  await drag(line('up'), [at(1000, 500), at(1100, 500)]);
  assert.deepEqual([told.inputs, told.now], [[], GUIDES]);
});

test('a drag given up by Esc leaves no click behind, wherever it is let go of and however late; the next press has its own', async () => {
  for (const by of [{}, FINGER])
    for (const inView of [false, true]) {
      let clicks = 0;
      const guides = { guides: GUIDES, onGuidesCommit() {} };
      mount(
        h('div', { className: 'app', onClick: () => void (clicks += 1) }, h('i', { className: 'picture' }), inView ? h(CanvasView, { frame: FRAME, defaultView: { zoom: 1, x: 0.5, y: 0.5 }, rulers: true, ...guides }) : h(CanvasRulers, { frame: FRAME, place: LOOK, ...guides })),
      );
      const on = inView ? dom.document.querySelector<HTMLElement>('.pu-canvas')! : own();
      const round = dom.document.querySelector<HTMLElement>('.app')!;
      const to = at(700, 500);
      /** The click a browser makes of a release elsewhere than the press: on what is round both. */
      const click = (more: { detail?: number } = { detail: 1 }): void => act(() => void round.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, clientX: to.x, clientY: to.y, ...more })));
      const from = { x: AREA.left + 18, y: to.y };
      await down(from, by, inView ? on : strip('y'));
      for (const one of [at(300, 500), to]) await move(one, by, on);
      await press(dom.document.body, 'Escape');
      await wait(2000);
      click({ detail: 0 });
      assert.equal(clicks, 1, 'the keyboard’s goes on');
      await up(to, by, dom.document.querySelector('.picture')!);
      click();
      assert.equal(clicks, 1, 'the release’s own is nobody’s');
      await wait(10);
      await down(to, by, dom.document.querySelector('.picture')!);
      await up(to, by, dom.document.querySelector('.picture')!);
      click();
      assert.equal(clicks, 2, 'the next press has its own');
      cleanup();
    }
});
