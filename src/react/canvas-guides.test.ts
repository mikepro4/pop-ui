// A picture's rulers and guides: the arithmetic by itself, and on a picture what a hand, a finger and the keys do to a guide,
// what is told of it, what lines up with it, and what the rulers mark.
import { dom, key } from './dom.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { useTestClock, wait } from './clock.test-helper.ts';
import { AREA, areaOf, down, drag, drawnAt, FRAME, layArea, move, onPage, press, up, type With } from './canvas.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { guideAt, guideSnapper, rulerSteps, type Guide } from './canvas-guides.ts';
import type { Box, Point } from './canvas-math.ts';
import type { SnapEdges, Snapper } from './canvas-snap.ts';
import { CanvasView, type CanvasViewProps } from './canvas-view.ts';
import { typeInto } from './consumers.test-helper.ts';
import { at, FINGER } from './selection.test-helper.ts';
import { createBoxHitTest } from './hit-test.ts';
import { SelectionBox } from './selection-box.ts';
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

// ------------------------------------------------------------------------------------------------ the arithmetic

test('a ruler’s numbers are whole ones of 1, 2 or 5 and its tens, and never nearer than a number is wide', () => {
  assert.deepEqual([0.1, 0.5, 1, 8].map((scale) => rulerSteps(scale)), [
    { number: 1000, mark: 100 },
    { number: 200, mark: 20 },
    { number: 100, mark: 10 },
    { number: 10, mark: 1 },
  ]);
  for (let scale = 0.05; scale < 90; scale *= 1.07) {
    const { number, mark } = rulerSteps(scale);
    assert.ok(number * scale >= 55.9 && Number.isInteger(number) && Number.isInteger(mark) && Number.isInteger(Math.round((number / mark) * 1e6) / 1e6), `${scale}: ${number}, ${mark}`);
  }
});

test('a guide in the hand is held by the picture’s edges and middle, else by whole units; free, by neither', () => {
  assert.deepEqual([4, 123.4, 955, 1917, 2100, -40].map((one) => guideAt(one, 1920, 0.5, false)), [0, 123, 960, 1920, 1920, 0]);
  assert.deepEqual([4.06, 955, 2100].map((one) => guideAt(one, 1920, 0.5, true)), [4.1, 955, 1920]);
});

test('a box goes to the nearest guide by its nearest edge, six pixels of the screen away and no more; what no guide holds is asked of the snapping round the picture', () => {
  const guides: Guide[] = [{ id: 'a', axis: 'x', at: 300 }, { id: 'b', axis: 'x', at: 310 }, { id: 'c', axis: 'y', at: 500 }];
  const all: SnapEdges = { x: ['start', 'middle', 'end'], y: ['start', 'middle', 'end'] };
  const box: Box = { x: 304, y: 200, w: 400, h: 100 };
  let shown: readonly string[] = [];
  const asked: SnapEdges[] = [];
  const outer: Snapper = { snap: (one, _, edges) => (asked.push(edges), { ...one, y: 210 }), clear() {} };
  const snapper = (scale: number, round: Snapper | null = null): Snapper => guideSnapper(() => ({ guides, scale, outer: round }), (ids) => (shown = ids));
  assert.deepEqual([snapper(1).snap(box, [], all, false), shown], [{ ...box, x: 300 }, ['a']]);
  assert.deepEqual([snapper(4).snap(box, [], all, false), shown], [box, []], 'four units are sixteen pixels');
  assert.deepEqual([snapper(1).snap(box, [], all, true), shown], [box, []], 'free');
  assert.deepEqual([snapper(1, outer).snap(box, [], all, false), asked], [{ ...box, x: 300, y: 210 }, [{ x: [], y: all.y }]]);
});

// ------------------------------------------------------------------------------------------------ on a picture

const GUIDES: readonly Guide[] = [{ id: 'up', axis: 'x', at: 1000 }, { id: 'flat', axis: 'y', at: 600 }];
const TITLE: Box = { x: 200, y: 200, w: 400, h: 100 };
type Stage = Partial<Omit<CanvasViewProps, 'onGuidesCommit'>> & { still?: boolean; take?: () => boolean };
type Told = { inputs: (readonly Guide[])[]; commits: Commit<readonly Guide[]>[]; cancels: (readonly Guide[])[]; now: readonly Guide[]; box: Box; chosen: readonly string[]; /** The application's own change. */ set(guides: readonly Guide[]): void; hush(): void };
/** An application that keeps the guides and one box. `take`: whether it takes a commit; `still`: it hears of none. */
function stage({ take = () => true, still, ...more }: Stage = {}): Told {
  const told: Told = { inputs: [], commits: [], cancels: [], now: GUIDES, box: TITLE, chosen: [], set: () => {}, hush: () => {} };
  function Page(): ReactNode {
    const [guides, setGuides] = useState(GUIDES);
    const [box, setBox] = useState(TITLE);
    const [chosen, setChosen] = useState<readonly string[]>(['title']);
    const [quiet, setQuiet] = useState(still);
    Object.assign(told, { now: guides, box, chosen, set: (next: readonly Guide[]) => act(() => setGuides(next)), hush: () => act(() => setQuiet(true)) });
    return h(CanvasView, {
      frame: FRAME,
      defaultView: { zoom: 1, x: 0.5, y: 0.5 },
      rulers: true,
      guides,
      onGuidesInput: (next) => (told.inputs.push(next), setGuides(next)),
      ...(quiet
        ? {}
        : {
            onGuidesCommit(c: Commit<readonly Guide[]>): void | false {
              told.commits.push(c);
              if (!take()) return false;
              setGuides(c.value);
            },
          }),
      onGuidesCancel: (from) => (told.cancels.push(from), setGuides(from)),
      ...more,
      children: h(SelectionBox, { hit: createBoxHitTest([{ id: 'title', box, name: 'Title' }]), selected: chosen, onSelect: setChosen, onInput: (t) => setBox(t.boxes!.title!), onCommit: (c) => setBox(c.value.boxes!.title!), onCancel: (_, back) => setBox(back.boxes!.title!) }),
    });
  }
  mount(h(Page));
  return told;
}
const line = (id: string): HTMLElement => dom.document.querySelector<HTMLElement>(`[data-guide="${id}"]`)!;
const ruler = (axis: 'x' | 'y'): HTMLElement => dom.document.querySelector<HTMLElement>(`.pu-rulers__ruler[data-axis="${axis}"]`)!;
/** A place on a ruler: its middle, beside or above a point of the picture. */
const onRuler = (axis: 'x' | 'y', of: Point): Point => (axis === 'x' ? { x: onPage(of).x, y: AREA.top + 10 } : { x: AREA.left + 10, y: onPage(of).y });
const places = (guides: readonly Guide[]): string[] => guides.map((one) => one.axis + one.at);
const active = (): Element | null => dom.document.activeElement;

test('pulled out of the left ruler comes an upright guide: inputs, one commit, and it has the keyboard', async () => {
  const told = stage();
  await drag([onRuler('y', at(0, 400)), onPage(at(300, 400)), onPage(at(700, 420))]);
  assert.deepEqual(told.inputs.map(places), [['x1000', 'y600', 'x300'], ['x1000', 'y600', 'x700']]);
  assert.deepEqual(told.commits.map((c) => [places(c.value), c.from, c.label]), [[['x1000', 'y600', 'x700'], GUIDES, 'Add a guide']]);
  assert.equal(new Set(told.commits[0]!.value.map((one) => one.id)).size, 3);
  assert.equal(active()?.getAttribute('data-guide'), told.now[2]!.id);
  assert.deepEqual(told.box, TITLE, 'what it passed over stays');
});

test('one let go of on its ruler again is taken away, by one step; a new one is nothing at all', async () => {
  const told = stage();
  await drag([onRuler('x', at(400, 0)), onPage(at(400, 300)), onRuler('x', at(420, 0))]);
  assert.deepEqual([told.now, told.commits, told.cancels], [GUIDES, [], [GUIDES]]);
  await drag([onPage(at(1000, 900)), onPage(at(500, 900)), onRuler('y', at(0, 900))]);
  assert.deepEqual([places(told.now), told.commits.map((c) => [c.from, c.label])], [['y600'], [[GUIDES, 'Take the guide away']]]);
});

test('moved it is one step; Esc on the way puts it back; a press on it is none', async () => {
  const told = stage();
  const from = onPage(at(1000, 900));
  await drag([from], {}, true);
  assert.deepEqual([told.commits, told.inputs, active()], [[], [], line('up')]);
  await drag([from, onPage(at(1100, 900))], {}, false);
  assert.equal(told.now[0]!.at, 1100);
  await press(dom.document.body, 'Escape');
  await up(onPage(at(1100, 900)));
  assert.deepEqual([told.now, told.commits.length, told.cancels.length], [GUIDES, 0, 1]);
  await drag([from, onPage(at(1100, 900))]);
  assert.deepEqual(told.commits.map((c) => [places(c.value), c.label]), [[['x1100', 'y600'], 'Move the guide']]);
});

test('an application that does not take a commit: the guide goes back to where it says', async () => {
  const told = stage({ take: () => false, onGuidesInput: () => {} });
  const was = line('up').style.translate;
  await drag([onPage(at(1000, 900)), onPage(at(1300, 900))]);
  assert.deepEqual([told.commits.length, told.now, line('up').style.translate], [1, GUIDES, was]);
});

test('its place is typed exactly, a sum too, and never outside the picture', async () => {
  const told = stage();
  for (const [text, to] of [['960/2', 480], ['12.25', 12.25], ['9000', 1920]] as const) {
    line('up').focus();
    await press(line('up'), 'Enter');
    const field = dom.document.querySelector<HTMLInputElement>('.pu-guide__field')!;
    assert.equal(active(), field);
    await typeInto(field, text);
    await press(field, 'Enter');
    assert.deepEqual([told.now[0]!.at, active()], [to, line('up')], text);
  }
  assert.equal(told.commits.length, 3);
});

test('the keys: arrows held are one step, the other two go to the next guide, ⌫ takes away one and no more', async () => {
  const told = stage();
  line('up').focus();
  for (const more of [{}, {}, { shiftKey: true }]) await press(line('up'), 'ArrowRight', more, false);
  await press(line('up'), 'ArrowRight');
  assert.deepEqual(told.commits.map((c) => places(c.value)), [['x1013', 'y600']]);
  await press(line('up'), 'ArrowDown');
  assert.equal(active(), line('flat'));
  await press(line('flat'), 'Backspace');
  assert.deepEqual([places(told.now), active()], [['x1013'], ruler('x')]);
  await press(active()!, 'Backspace');
  assert.equal(told.commits.length, 2);
});

test('a right click on a guide, or a hold on its end on the ruler, opens its menu, which takes it away', async () => {
  const told = stage();
  const lines = (): HTMLElement[] => [...dom.document.querySelectorAll<HTMLElement>('.pu-menu__line')];
  const on = onPage(at(1000, 900));
  rightClick(areaOf(), on.x, on.y);
  assert.deepEqual(lines().map((one) => one.querySelector('.pu-menu__word')?.textContent), ['Type its place', 'Take the guide away']);
  await act(async () => lines()[1]!.click());
  assert.deepEqual([places(told.now), told.commits.length], [['y600'], 1]);
  await wait(400);
  const end = onRuler('y', at(0, 600));
  await down(end, FINGER);
  await wait(600);
  await up(end, FINGER);
  assert.equal(lines().length, 2);
  assert.equal(told.commits.length, 1);
});

test('a guide over a thing is a mouse’s; a finger has the thing there, and the guide by its end on the ruler', async () => {
  const told = stage({ guides: [{ id: 'up', axis: 'x', at: 300 }] });
  const [from, to] = [onPage(at(300, 250)), onPage(at(300, 500))];
  await drag([from, { x: from.x + 40, y: from.y }]);
  assert.deepEqual([told.commits.length, told.box], [1, TITLE]);
  await drag([from, to], FINGER);
  assert.deepEqual([told.commits.length, told.box.x, told.box.y > 400], [1, 200, true]);
  const end = onRuler('x', at(300, 0));
  await drag([{ x: end.x + 9, y: end.y }, { x: end.x + 60, y: end.y }], FINGER);
  // It stays an upright one, moved along the ruler: no level one is pulled out.
  assert.deepEqual([told.commits.length, told.commits[1]!.value.length, told.commits[1]!.label], [2, 1, 'Move the guide']);
});

test('a thing that is moved lines up with a guide, which shows it; under ⌃ it does not; the rulers mark where it is meanwhile', async () => {
  const told = stage();
  /** Where the chosen extent begins on the ruler, to a pixel. */
  const marks = (x: number): boolean => Math.abs(parseFloat(dom.document.querySelector<HTMLElement>('.pu-rulers__chosen[data-axis="x"]')!.style.translate) - drawnAt().x - x * drawnAt().scale) < 1;
  assert.ok(marks(200));
  const go = async (to: number, more: With = {}): Promise<void> => {
    await down(onPage(at(300, 250)), more);
    for (const x of [300 + (to - 200) / 2, 300 + to - 200]) await move(onPage(at(x, 250)), more);
  };
  await go(596);
  assert.deepEqual([told.box.x, line('up').hasAttribute('data-holds'), marks(600)], [600, true, true], 'its far edge is at 1000');
  await press(dom.document.body, 'Escape');
  await up(onPage(at(696, 250)));
  assert.deepEqual([told.box, line('up').hasAttribute('data-holds'), marks(200)], [TITLE, false, true]);
  await go(596, { ctrlKey: true });
  assert.ok(told.box.x !== 600 && !line('up').hasAttribute('data-holds'));
  await up(onPage(at(696, 250)), { ctrlKey: true });
  assert.equal(told.commits.length, 0);
});

test('with nothing to tell, the guides are drawn and hold what is moved, and are no stop of the keyboard', async () => {
  const told = stage({ still: true });
  await drag([onPage(at(1000, 900)), onPage(at(1200, 900))]);
  await drag([onRuler('y', at(0, 900)), onPage(at(300, 900))]);
  assert.deepEqual([told.inputs, told.now, areaOf().querySelectorAll('.pu-rulers button, .pu-guide[tabindex="0"]').length], [[], GUIDES, 0]);
});

const OTHER: Guide = { id: 'other', axis: 'x', at: 50 };
const [UP, FLAT] = GUIDES as [Guide, Guide];

test('what the application changes while a guide is in the hand stays as it has it: one added is kept, one taken away does not come back', async () => {
  // One that draws the inputs, and one that waits for the commit.
  for (const more of [{}, { onGuidesInput: () => {} }]) {
    for (const [change, rest] of [[[UP, FLAT, OTHER], ['y600', 'x50']], [[UP], []]] as const) {
      const told = stage(more);
      await drag([onPage(at(1000, 900)), onPage(at(1100, 900))], {}, false);
      told.set(change);
      await move(onPage(at(1200, 900)));
      await up(onPage(at(1200, 900)));
      assert.deepEqual([places(told.commits[0]!.value), places(told.commits[0]!.from)], [['x1200', ...rest], ['x1000', ...rest]]);
      cleanup();
    }
  }
  const told = stage();
  await drag([onPage(at(1000, 900)), onPage(at(1100, 900))], {}, false);
  told.set([told.now[0]!, FLAT, OTHER]);
  await press(dom.document.body, 'Escape');
  await up(onPage(at(1100, 900)));
  assert.deepEqual(told.cancels, [[UP, FLAT, OTHER]]);
});

test('a guide the application takes away while it is moved, or the leave to move it, ends the gesture with one cancel', async () => {
  const told = stage();
  line('up').focus();
  for (let i = 0; i < 2; i += 1) await press(line('up'), 'ArrowRight', {}, false);
  told.set([FLAT]);
  assert.deepEqual([told.cancels, told.commits, dom.document.querySelector('[data-held]')], [[[FLAT]], [], null]);
  assert.equal(active(), ruler('y'), 'the keyboard is not lost with it');
  line('flat').focus();
  await press(line('flat'), 'ArrowDown');
  assert.deepEqual(told.commits.map((c) => places(c.value)), [['y601']]);
  cleanup();

  for (const end of ['set', 'hush'] as const) {
    const by = stage();
    line('up').focus();
    await drag([onPage(at(1000, 900)), onPage(at(1100, 900))], {}, false);
    if (end === 'set') by.set([FLAT]);
    else by.hush();
    await move(onPage(at(1200, 900)));
    await up(onPage(at(1200, 900)));
    assert.deepEqual([by.commits, by.cancels, dom.document.querySelector('[data-held]')], [[], [end === 'set' ? [FLAT] : GUIDES], null], end);
    assert.equal(active(), end === 'set' ? ruler('y') : line('up'), 'the keyboard is where it is after the arrows');
    cleanup();
  }
});

test('⌫ held, or pressed again, after a guide has gone is nobody else’s', async () => {
  const told = stage();
  let heard = 0;
  const hear = (): void => void (heard += 1);
  dom.addEventListener('keydown', hear);
  line('up').focus();
  await press(line('up'), 'Backspace', {}, false);
  for (let i = 0; i < 3; i += 1) await act(async () => key(active()!, 'keydown', 'Backspace', { repeat: true }));
  await act(async () => key(active()!, 'keyup', 'Backspace'));
  await press(active()!, 'Backspace');
  dom.removeEventListener('keydown', hear);
  assert.deepEqual([heard, places(told.now), told.commits.length], [0, ['y600'], 1]);
});
