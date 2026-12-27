// What a SelectionBox chooses, draws and says; what a hand does to the things is selection-gestures.test.ts.
import { dom, key } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { useTestClock, wait } from './clock.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { areaOf, click, composed, down, drag, drawnAt, FRAME, layArea, move, onPage, press, said, up, type With } from './canvas.test-helper.ts';
import { at, box, BOXES, boxSeen, FINGER, focused, group, handlesSeen, linesSeen, mountPicture, NEST, pull, readout, RINGS, ringsOf } from './selection.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import type { Point } from './canvas-math.ts';
import { CanvasView } from './canvas-view.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { createBoxHitTest } from './hit-test.ts';
import { SelectionBox } from './selection-box.ts';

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

const inTouch = (node: ReactNode): ReactNode => h('div', { 'data-density': 'touch' }, node);
/** Places of BOXES: on one thing each, where two lie, on the locked ground, and on it inside the box of title and photo. */
const TITLE = at(300, 220);
const PHOTO = at(900, 300);
const BOTH = at(1150, 450);
const GROUND = at(100, 900);
const BETWEEN = at(700, 250);

// ------------------------------------------------------------------------------------------------ the table of the press

type Row = {
  what: string;
  selected: readonly string[];
  at: Point;
  keys?: With;
  /** Chosen as it is pressed, and once it is let go where it was. */
  pressed: readonly string[];
  released: readonly string[];
  /** What a drag of it moves; null for nothing. */
  moved: readonly string[] | null;
};
const SHIFT = { shiftKey: true };
const COMMAND = { metaKey: true };

const MOUSE: readonly Row[] = [
  { what: 'a thing not chosen', selected: ['photo'], at: TITLE, pressed: ['title'], released: ['title'], moved: ['title'] },
  { what: 'a thing not chosen, with ⇧', selected: ['photo'], at: TITLE, keys: SHIFT, pressed: ['photo', 'title'], released: ['photo', 'title'], moved: ['photo', 'title'] },
  { what: 'the one thing chosen', selected: ['title'], at: TITLE, pressed: ['title'], released: ['title'], moved: ['title'] },
  { what: 'one of several chosen', selected: ['title', 'photo'], at: TITLE, pressed: ['title', 'photo'], released: ['title'], moved: ['title', 'photo'] },
  { what: 'one of several chosen, with ⇧', selected: ['title', 'photo'], at: TITLE, keys: SHIFT, pressed: ['title', 'photo'], released: ['photo'], moved: ['title', 'photo'] },
  { what: 'the top one where two lie', selected: [], at: BOTH, pressed: ['badge'], released: ['badge'], moved: ['badge'] },
  { what: 'the ground', selected: ['photo'], at: GROUND, pressed: ['photo'], released: [], moved: null },
  { what: 'the ground, with ⇧', selected: ['photo'], at: GROUND, keys: SHIFT, pressed: ['photo'], released: ['photo'], moved: null },
  { what: 'the ground inside the box of what is chosen', selected: ['title', 'photo'], at: BETWEEN, pressed: ['title', 'photo'], released: [], moved: ['title', 'photo'] },
  { what: 'the ground inside that box, with ⇧', selected: ['title', 'photo'], at: BETWEEN, keys: SHIFT, pressed: ['title', 'photo'], released: ['title', 'photo'], moved: null },
];
const FINGERS: readonly Row[] = [
  { what: 'a thing not chosen', selected: ['photo'], at: TITLE, pressed: ['photo'], released: ['title'], moved: null },
  { what: 'the one thing chosen', selected: ['title'], at: TITLE, pressed: ['title'], released: ['title'], moved: ['title'] },
  { what: 'one of several chosen', selected: ['title', 'photo'], at: at(300, 240), pressed: ['title', 'photo'], released: ['title'], moved: ['title', 'photo'] },
  { what: 'the ground', selected: ['photo'], at: GROUND, pressed: ['photo'], released: [], moved: null },
  { what: 'the ground inside the box of what is chosen', selected: ['title', 'photo'], at: BETWEEN, pressed: ['title', 'photo'], released: [], moved: ['title', 'photo'] },
];

for (const [by, rows, pointer] of [
  ['a mouse', MOUSE, {}],
  ['a pen', MOUSE, { pointerType: 'pen', pointerId: 5 }],
  ['a finger', FINGERS, FINGER],
] as const)
  test(`the table of the press, by ${by}: chosen at the press, at the release, and what a drag moves`, async () => {
    for (const row of rows) {
      const more = { ...pointer, ...row.keys };
      const p = mountPicture('E', { selected: row.selected });
      const from = onPage(row.at);
      await down(from, more);
      assert.deepEqual(p.selected(), row.pressed, `${row.what}: at the press`);
      await up(from, more);
      assert.deepEqual(p.selected(), row.released, `${row.what}: let go`);
      assert.equal(p.inputs.length + p.commits.length + p.cancels.length, 0, `${row.what}: a press changes nothing`);
      cleanup();

      const q = mountPicture('E', { selected: row.selected });
      await drag([from, at(from.x + 30, from.y), at(from.x + 60, from.y + 20)], more);
      assert.deepEqual(q.commits[0]?.value.ids ?? null, row.moved, `${row.what}: dragged`);
      assert.equal(q.commits.length, row.moved ? 1 : 0, `${row.what}: one commit`);
      cleanup();
    }
  });

test('how it was chosen is told, and the whole selection each time', async () => {
  const p = mountPicture('E');
  await click(onPage(TITLE));
  await click(onPage(PHOTO), SHIFT);
  await click(onPage(TITLE), SHIFT);
  await click(onPage(GROUND));
  assert.deepEqual(p.chosen, [
    [['title'], 'replace'],
    [['title', 'photo'], 'toggle'],
    [['photo'], 'toggle'],
    [[], 'replace'],
  ]);
  // Nothing is chosen: the ground once more says it again, and nothing of the kind is a step of history.
  assert.equal(p.probe.history().steps.length, 0);
});

test('⌘ takes the thing itself through its groups, and pressed there again the one under it, down to the last and round', async () => {
  const p = mountPicture('E', {}, { things: NEST });
  const dot = createBoxHitTest(NEST).boxOf('dot')!;
  const on = onPage(at(dot.x + dot.w / 2, dot.y + dot.h / 2));
  await click(on);
  assert.deepEqual(p.selected(), ['page'], 'without ⌘, the outermost group');
  await click(on, COMMAND);
  assert.deepEqual(p.selected(), ['dot']);
  // A press without ⌘ on a chosen thing deep in its groups stays with it, and moves it.
  await drag([on, at(on.x + 20, on.y)]);
  assert.deepEqual(p.commits.at(-1)?.value.ids, ['dot']);
  cleanup();

  const q = mountPicture('E');
  await click(onPage(BOTH), COMMAND);
  assert.deepEqual(q.selected(), ['badge']);
  await click(onPage(BOTH), COMMAND);
  assert.deepEqual(q.selected(), ['photo'], 'the one under it');
  await click(onPage(BOTH), COMMAND);
  assert.deepEqual(q.selected(), ['badge'], 'and round: the locked ground is not in the pile');
  await click(onPage(at(1180, 480)), COMMAND);
  assert.deepEqual(q.selected(), ['badge'], 'elsewhere it begins anew');
  await click(onPage(at(1180, 480)));
  await click(onPage(at(1180, 480)), COMMAND);
  assert.deepEqual(q.selected(), ['badge'], 'and after any press without it');
});

test('a pile is taken apart with ⌘ held: where the top one has been dragged away, or moved by the arrows, a press is on what lies there now', async () => {
  const p = mountPicture('E');
  await click(onPage(BOTH), COMMAND);
  assert.deepEqual(p.selected(), ['badge']);
  await pull(p, [BOTH, at(1250, 450), at(1450, 450)], COMMAND);
  assert.equal(p.boxOf('badge').x, 1400);
  await click(onPage(BOTH), COMMAND);
  assert.deepEqual(p.selected(), ['photo']);
  await pull(p, [BOTH, at(1170, 450), at(1200, 450)], COMMAND);
  assert.deepEqual([p.boxOf('photo').x, p.boxOf('badge').x], [850, 1400], 'and what is dragged from there');
  cleanup();
  const q = mountPicture('C');
  await click(onPage(BOTH), COMMAND);
  for (let i = 0; i < 21; i += 1) await press(group(), 'ArrowRight', SHIFT);
  await click(onPage(BOTH), COMMAND);
  assert.deepEqual([q.boxOf('badge').x, q.selected()], [1310, ['photo']]);
});

test('⌘ pressed again acts as it is let go: what it chose can be dragged with it', async () => {
  const p = mountPicture('E');
  const on = onPage(BOTH);
  await click(on, COMMAND);
  await click(on, COMMAND);
  assert.deepEqual(p.selected(), ['photo']);
  await drag([on, at(on.x + 30, on.y)], COMMAND);
  assert.deepEqual(p.selected(), ['photo']);
  assert.deepEqual(p.commits.map((c) => c.value.ids), [['photo']]);
});

test('on Windows it is Ctrl', async () => {
  const p = mountPicture('E', {}, { things: NEST, os: 'windows' });
  const dot = createBoxHitTest(NEST).boxOf('dot')!;
  await click(onPage(at(dot.x + dot.w / 2, dot.y + dot.h / 2)), { ctrlKey: true });
  assert.deepEqual(p.selected(), ['dot']);
});

test('a group is never chosen beside a thing in it', async () => {
  const p = mountPicture('E', { selected: ['dot'] }, { things: NEST });
  const page = createBoxHitTest(NEST).boxOf('title')!;
  // Without ⌘ this is the page, which holds the dot.
  await click(onPage(at(page.x + page.w / 2, page.y + page.h / 2)), SHIFT);
  assert.deepEqual(p.selected(), ['page']);
});

test('what an application makes of its own shapes is asked: through the hole of a ring a press is on what lies under it', async () => {
  const p = mountPicture('E', {}, { things: RINGS, hit: ringsOf });
  await click(onPage(at(1250, 520)));
  assert.deepEqual(p.selected(), ['small'], 'on the small ring');
  await click(onPage(at(620, 500)));
  assert.deepEqual(p.selected(), ['big']);
  await click(onPage(at(1250, 650)));
  assert.deepEqual(p.selected(), [], 'through its hole');
  // Chosen, its box is still its whole: the hole inside it moves it.
  await click(onPage(at(1250, 520)));
  await drag([onPage(at(1250, 650)), onPage(at(1290, 650))]);
  assert.deepEqual(p.commits.map((c) => [c.value.ids, c.value.dx]), [[['small'], 40]]);
});

test('a locked thing is the ground to a press and a hidden one is not there', async () => {
  const things = BOXES.map((one) => (one.id === 'badge' ? { ...one, hidden: true } : one.id === 'title' ? { ...one, locked: true } : one));
  const p = mountPicture('E', { selected: ['dot'] }, { things });
  await click(onPage(BOTH));
  assert.deepEqual(p.selected(), ['photo'], 'under a hidden one');
  await click(onPage(TITLE));
  assert.deepEqual(p.selected(), []);
});

test('what is chosen and too small to be found keeps the room between its squares, whatever lies over it', async () => {
  const things = [{ id: 'speck', box: box(960, 540, 8, 8) }, { id: 'lid', box: box(800, 400, 300, 300) }];
  for (const pointer of [{}, FINGER]) {
    const p = mountPicture('E', { selected: ['speck'] }, { things });
    const middle = onPage(at(964, 544));
    await drag([middle, at(middle.x + 30, middle.y), at(middle.x + 40, middle.y)], pointer);
    assert.deepEqual(p.commits.map((c) => [c.label, c.value.ids]), [['Move', ['speck']]]);
    cleanup();
  }
  // Out of that room, or with ⌘, a press is on what is seen there; and one that can be found has no such room.
  for (const [selected, on, keys] of [['speck', at(1024, 544), {}], ['speck', at(964, 544), COMMAND], ['wide', at(964, 544), {}]] as const) {
    const p = mountPicture('E', { selected: [selected] }, { things: [{ id: 'wide', box: box(900, 500, 128, 88) }, ...things] });
    await click(onPage(on), keys);
    assert.deepEqual(p.selected(), ['lid']);
    cleanup();
  }
});

test('an application that refuses a selection has nothing moved by the press that made it', async () => {
  const p = mountPicture('E', { selected: ['photo'] }, { choose: () => false });
  await drag([onPage(TITLE), onPage(at(400, 220))]);
  assert.deepEqual([p.selected(), p.inputs.length, p.commits.length], [['photo'], 0, 0]);
  cleanup();
  // One that takes something else than what was pressed: that is what moves.
  const q = mountPicture('E', { selected: [] }, { choose: (_, take) => take(['title', 'photo']) });
  await drag([onPage(TITLE), onPage(at(400, 220))]);
  assert.deepEqual(q.commits.map((c) => c.value.ids), [['title', 'photo']]);
});

test('a selection an application takes its time over ends nothing that has begun: what was pressed is what moves', async () => {
  for (const before of [[], ['photo']]) {
    const late: (() => void)[] = [];
    const p = mountPicture('C', { selected: before }, { choose: (ids, take) => void late.push(() => take(ids)) });
    const from = onPage(TITLE);
    await down(from);
    await move(at(from.x + 10, from.y));
    await act(async () => late.shift()?.());
    assert.deepEqual(p.selected(), ['title']);
    await move(at(from.x + 20, from.y));
    await up(at(from.x + 20, from.y));
    assert.deepEqual([p.commits.map((c) => [c.value.ids, c.value.dx]), p.cancels.length], [[[['title'], 40]], 0], `${before} before`);
    cleanup();
  }
});

// ------------------------------------------------------------------------------------------------ what is drawn

test('the box stands on its thing: at any zoom, turned as it is, in the pixels of the area', () => {
  const p = mountPicture('E', { selected: ['title'] });
  assert.deepEqual(boxSeen(), { x: 120, y: 130, w: 200, h: 50 });
  p.select(['photo']);
  assert.deepEqual(boxSeen(), { x: 420, y: 130, w: 200, h: 150 });
  p.select([]);
  assert.equal(boxSeen(), null);
  cleanup();
  mountPicture('E', { selected: ['page'] }, { things: NEST });
  assert.deepEqual(boxSeen(), { x: 270, y: 130, w: 400, h: 300, turn: 20 });
});

test('every edge of an upright box is on a whole pixel of the screen, at any zoom', () => {
  for (const [density, zoom] of [[1, 0.731], [2, 0.731], [1.25, 1.37]] as const) {
    Object.defineProperty(dom, 'devicePixelRatio', { configurable: true, value: density });
    mountPicture('E', { selected: ['title'] }, { view: { zoom, x: 0.31, y: 0.42 } });
    const seen = boxSeen()!;
    for (const edge of [40 + seen.x, 20 + seen.y, 40 + seen.x + seen.w, 20 + seen.y + seen.h]) {
      const px = edge * density;
      assert.ok(Math.abs(px - Math.round(px)) < 0.05, `${edge} at ${density}`);
    }
    cleanup();
  }
  Object.defineProperty(dom, 'devicePixelRatio', { configurable: true, value: 1 });
});

test('several are one box with a line round each; the locked ones among them have their own and no part in the box', () => {
  const p = mountPicture('E', { selected: ['title', 'photo'] });
  assert.deepEqual(boxSeen(), { x: 120, y: 130, w: 500, h: 150 });
  assert.deepEqual([linesSeen(), linesSeen(true)], [2, 0]);
  p.change('photo', { locked: true });
  assert.deepEqual([boxSeen(), linesSeen(), linesSeen(true)], [{ x: 120, y: 130, w: 200, h: 50 }, 0, 1]);
  const [ground, line] = Array.from(dom.document.querySelectorAll('.pu-selection__lines[data-locked] path'), (el) => el.getAttribute('d'));
  assert.deepEqual([ground, line], ['M419 129L621 129L621 281L419 281Z', 'M419.5 129.5L620.5 129.5L620.5 280.5L419.5 280.5Z'], 'over a line of the ground, twice as wide');
  p.change('title', { locked: true });
  assert.deepEqual([boxSeen(), linesSeen(true), group().hasAttribute('data-locked')], [{ x: 120, y: 130, w: 500, h: 150 }, 0, true]);
});

test('a locked thing chosen in a list is outlined, says so, and nothing changes it', async () => {
  const p = mountPicture('E', { selected: ['ground'], turn: true });
  assert.deepEqual([group().hasAttribute('data-locked'), handlesSeen(), readout()], [true, [], 'Locked']);
  assert.equal(group().getAttribute('aria-label'), 'Background, chosen. The arrow keys move it. It is locked.');
  const corner = onPage(at(0, 0));
  await drag([corner, at(corner.x + 40, corner.y + 40)]);
  await act(async () => group().focus());
  await press(group(), 'ArrowRight');
  await press(group(), 'ArrowUp', { altKey: true, metaKey: true });
  assert.deepEqual([p.inputs.length, p.commits.length, p.cancels.length], [0, 0, 0]);
});

test('the handles: all eight, those the application names, the corners alone on a small box and under a finger', () => {
  const p = mountPicture('E', { selected: ['title'] });
  assert.deepEqual(handlesSeen(), ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
  assert.equal(group().hasAttribute('data-small'), false);
  p.show({ handles: ['e', 'w', 'se'] });
  assert.deepEqual(handlesSeen(), ['e', 'w', 'se']);
  p.show({ handles: (ids) => (ids[0] === 'photo' ? ['nw', 'ne', 'se', 'sw'] : []) });
  assert.deepEqual(handlesSeen(), []);
  p.select(['photo']);
  assert.deepEqual(handlesSeen(), ['nw', 'ne', 'se', 'sw']);
  cleanup();
  mountPicture('E', { selected: ['a'] }, { things: [{ id: 'a', box: box(500, 500, 46, 300) }] });
  assert.equal(group().hasAttribute('data-small'), true, '23 px across');
  cleanup();
  mountPicture('E', { selected: ['title'] }, { wrap: inTouch });
  assert.deepEqual(handlesSeen(), ['ne', 'se', 'sw', 'nw']);
});

test('the read-out: its size, the application\'s own words, none; its angle as it turns; gone while a hand moves it', async () => {
  const p = mountPicture('E', { selected: ['title'], turn: true });
  assert.equal(readout(), '400 × 100');
  p.show({ readout: ({ w, h: height }) => `${w / height} : 1` });
  assert.equal(readout(), '4 : 1');
  p.show({ readout: undefined as never });
  act(() => p.probe.set({ ...p.probe.value(), title: box(200, 200, 100.456, 99.96) }));
  assert.equal(readout(), '100.5 × 100', 'to a tenth of a unit');
  act(() => p.probe.set({ ...p.probe.value(), title: box(200, 200, 400) }));
  p.show({ readout: false });
  assert.equal(readout(), '');
  p.show({ readout: undefined as never });
  const from = onPage(TITLE);
  await down(from);
  assert.equal(readout(), '400 × 100', 'a press alone hides nothing');
  await move(at(from.x + 20, from.y));
  assert.equal(readout(), '');
  await up(at(from.x + 20, from.y));
  assert.equal(readout(), '400 × 100');
  const corner = onPage(at(640, 300));
  await down(corner);
  await move(at(corner.x + 10.6, corner.y));
  assert.equal(readout(), '421 × 100');
  await up(at(corner.x + 10.6, corner.y));
  // The arrows leave the words where they are: nobody's hand is on the thing.
  await act(async () => group().focus());
  await press(group(), 'ArrowRight', {}, false);
  assert.equal(readout(), '421 × 100');
});

test('under a finger the size stands there while it is changed, and at rest only that a thing is locked', async () => {
  const p = mountPicture('E', { selected: ['title'] }, { wrap: inTouch });
  const seen = [readout()];
  const corner = onPage(at(640, 300));
  await down(corner, FINGER);
  await move(at(corner.x + 10.6, corner.y), FINGER);
  seen.push(readout());
  await up(at(corner.x + 10.6, corner.y), FINGER);
  seen.push(readout());
  p.select(['ground']);
  assert.deepEqual([...seen, readout()], ['', '421 × 100', '', 'Locked']);
});

test('out of sight nothing of it is read, and what is gone from the picture is not drawn', () => {
  const p = mountPicture('E', { selected: ['title'] }, { view: { zoom: 8, x: 0.9, y: 0.9 } });
  assert.equal(readout(), '');
  p.change('title', null);
  assert.equal(boxSeen(), null);
  assert.equal(group().hasAttribute('aria-label'), false);
});

test('what the application draws on the box goes with it, and its keys are its own', async () => {
  const keys: string[] = [];
  const p = mountPicture('E', { selected: ['title'], children: h('button', { type: 'button', className: 'mine', onKeyDown: (e: { key: string }) => void keys.push(e.key) }) });
  const mine = group().querySelector<HTMLElement>('.mine')!;
  await press(mine, 'ArrowRight');
  assert.deepEqual([keys, p.inputs.length], [['ArrowRight'], 0]);
});

test('a control the application draws on the box has its presses to itself; what is typed in one is kept before the picture hears of a press', async () => {
  const told: string[] = [];
  const field = h('input', { className: 'mine', onPointerDown: () => void told.push('pressed'), onBlur: () => void told.push('kept') });
  const p = mountPicture('E', { selected: ['title'], children: field }, { choose: (ids, take) => (told.push(...ids), take(ids)) });
  const mine = group().querySelector<HTMLElement>('.mine')!;
  await down(onPage(TITLE), {}, mine);
  await move(onPage(at(400, 260)), {}, mine);
  await up(onPage(at(400, 260)), {}, mine);
  const mouse = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  mine.dispatchEvent(mouse as unknown as Event);
  assert.deepEqual([told, p.inputs.length, mouse.defaultPrevented], [['pressed'], 0, false], 'the browser gives it the keyboard');
  await act(async () => mine.focus());
  await click(onPage(PHOTO));
  assert.deepEqual([told, focused()], [['pressed', 'kept', 'photo'], 'pu-selection']);
});

// ------------------------------------------------------------------------------------------------ the keyboard, and what is said

test('the keyboard comes to what a press chose, and goes back to the picture as nothing is', async () => {
  const p = mountPicture('E');
  await click(onPage(TITLE));
  assert.equal(focused(), 'pu-selection');
  assert.deepEqual([group().getAttribute('role'), group().tabIndex, group().getAttribute('aria-label')], ['group', 0, 'Title, chosen. The arrow keys move it.']);
  await click(onPage(GROUND));
  assert.equal(focused(), 'pu-canvas');
  // Chosen from elsewhere, in a list of layers: the keyboard stays there.
  const elsewhere = dom.document.body.appendChild(dom.document.createElement('button'));
  elsewhere.focus();
  p.select(['photo']);
  assert.ok(dom.document.activeElement === (elsewhere as unknown));
  elsewhere.remove();
});

test('pressed where it is chosen already, it has the keyboard too, by a mouse and by a finger; and where the application gives it to the picture', async () => {
  const p = mountPicture('E', { selected: ['title'] });
  const field = dom.document.body.appendChild(dom.document.createElement('input'));
  for (const how of [{}, FINGER]) {
    field.focus();
    await click(onPage(TITLE), how);
    assert.equal(focused(), 'pu-selection');
    await press(group(), 'ArrowRight');
  }
  assert.deepEqual([p.chosen.length, p.commits.length, p.probe.value().title!.x], [0, 2, 202]);
  field.focus();
  await act(async () => areaOf().focus());
  assert.equal(focused(), 'pu-selection');
  p.select([]);
  field.focus();
  await act(async () => areaOf().focus());
  assert.equal(focused(), 'pu-canvas', 'nothing is chosen');
  field.remove();
});

test('what it is called: the thing\'s name, the application\'s label, how many', () => {
  const p = mountPicture('E', { selected: ['dot'] });
  const name = (): string | null => group().getAttribute('aria-label');
  assert.equal(name(), 'One thing, chosen. The arrow keys move it.');
  p.show({ label: 'Mark' });
  assert.equal(name(), 'Mark, chosen. The arrow keys move it.');
  p.select(['title', 'photo']);
  assert.equal(name(), 'Mark, chosen. The arrow keys move them.');
  p.show({ label: undefined as never });
  assert.equal(name(), '2 things, chosen. The arrow keys move them.');
});

test('⇥ goes to the next thing and says its name, and leaves the picture after the last; ⇧ ⇥ back', async () => {
  const p = mountPicture('E');
  await click(onPage(TITLE));
  const tab = async (more: { shiftKey?: boolean } = {}): Promise<boolean> => {
    const event = new dom.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, ...more } as never) as unknown as KeyboardEvent;
    await act(async () => void group().dispatchEvent(event));
    return event.defaultPrevented;
  };
  assert.equal(await tab(), true);
  assert.deepEqual([p.selected(), focused()], [['photo'], 'pu-selection']);
  await wait(60);
  assert.equal(said(), 'Photo, chosen. The arrow keys move it.');
  await tab();
  await tab();
  assert.deepEqual(p.selected(), ['dot']);
  assert.equal(await tab(), false, 'the browser takes it from here');
  assert.deepEqual(p.selected(), ['dot']);
  await tab({ shiftKey: true });
  assert.deepEqual(p.selected(), ['badge']);
});

test('an arrow still down has its step ended, with its commit, by ⇥ and by the keyboard that goes elsewhere; the rest of it moves nothing', async () => {
  for (const [how, leave, chosen] of [
    ['⇥', () => press(group(), 'Tab', {}, false), ['photo']],
    ['the keyboard gone', () => act(async () => areaOf().querySelector<HTMLElement>('.beside')!.focus()), ['title']],
  ] as const) {
    const p = mountPicture('E', { selected: ['title'] }, { beside: h('button', { type: 'button', className: 'beside' }) });
    await act(async () => group().focus());
    await press(group(), 'ArrowRight', {}, false);
    await leave();
    assert.deepEqual([p.commits.map((c) => c.value.ids), p.cancels.length, p.selected()], [[['title']], 0, chosen], how);
    await press(group(), 'ArrowRight', { repeat: true } as never);
    assert.deepEqual([p.commits.length, p.probe.value().photo!.x, p.probe.value().title!.x], [1, 800, 201], how);
    cleanup();
  }
});

test('an input method\'s keys are its own', async () => {
  const p = mountPicture('E', { selected: ['title'], turn: true });
  await act(async () => group().focus());
  for (const [name, keys] of [['ArrowRight', {}], ['Tab', {}], ['Enter', {}], ['ArrowUp', { altKey: true, metaKey: true }]] as const) assert.ok(composed(group(), name, keys), name);
  assert.deepEqual([p.inputs.length, p.chosen.length, p.opened.length], [0, 0, 0]);
});

test('what a press chooses is said where the keyboard is on the box already: a reader says the rest by itself', async () => {
  const p = mountPicture('E');
  await click(onPage(TITLE));
  await wait(60);
  assert.equal(said(), '', 'the keyboard has come to it');
  const field = dom.document.body.appendChild(dom.document.createElement('input'));
  field.focus();
  await click(onPage(PHOTO));
  await wait(60);
  assert.deepEqual([focused(), said()], ['pu-selection', ''], 'and from a field, where something was chosen before');
  field.remove();
  await click(onPage(TITLE), SHIFT);
  await wait(60);
  assert.equal(said(), '2 things, chosen. The arrow keys move them.');
  await click(onPage(GROUND));
  await wait(60);
  assert.deepEqual([p.selected(), said()], [[], '2 things, chosen. The arrow keys move them.'], 'and nothing of nothing');
});

test('Space and the zoom keys are the picture\'s with the keyboard on the box', async () => {
  let played = 0;
  const p = mountPicture('E', { selected: ['title'] }, { onSpace: () => void (played += 1) });
  await act(async () => group().focus());
  await press(group(), ' ');
  assert.equal(played, 1);
  // Held, what is under its hand is neither chosen nor opened.
  await act(async () => key(group(), 'keydown', ' '));
  await doubleClick(onPage(TITLE));
  await click(onPage(PHOTO));
  await act(async () => key(group(), 'keyup', ' '));
  assert.deepEqual([p.opened, p.selected(), played], [[], ['title'], 1]);
  const before = drawnAt().scale;
  await press(group(), '=', COMMAND);
  await wait(400);
  assert.ok(drawnAt().scale !== before);
});

const doubleClick = (on: Point, more = {}): Promise<void> => act(async () => void areaOf().dispatchEvent(new dom.MouseEvent('dblclick', { clientX: on.x, clientY: on.y, bubbles: true, ...more } as never) as unknown as Event));
/** The place as it comes back from what the page has been told of the look, to a few decimals. */
const isAt = (opened: [string, Point | null] | undefined, place: Point): boolean => opened?.[0] === 'title' && opened[1] !== null && Math.hypot(opened[1].x - place.x, opened[1].y - place.y) < 0.001;

test('↵ and a double press open what is chosen: with the place, or without; and nothing else is', async () => {
  const p = mountPicture('E');
  await click(onPage(TITLE));
  await press(group(), 'Enter');
  assert.deepEqual(p.opened, [['title', null]]);
  const twice = (more = {}): Promise<void> => doubleClick(onPage(TITLE), more);
  await twice();
  assert.ok(isAt(p.opened[1], TITLE), 'at the place that was pressed');
  await twice({ shiftKey: true });
  assert.equal(p.opened.length, 2);
  // Clicked and at once dragged: a browser counts the two presses all the same.
  await click(onPage(TITLE));
  await pull(p, [TITLE, at(TITLE.x + 80, TITLE.y)]);
  await doubleClick(onPage(at(TITLE.x + 80, TITLE.y)));
  assert.deepEqual([p.opened.length, p.commits.length], [2, 1], 'moved, not opened');
  p.select(['title', 'photo']);
  await press(group(), 'Enter');
  assert.equal(p.opened.length, 2, 'several are not gone into');
  p.show({ onOpen: undefined as never });
  p.select(['title']);
  await press(group(), 'Enter');
  assert.equal(p.opened.length, 2);
});

test('a handle pressed twice is a handle still: what lies under it is not opened', async () => {
  const p = mountPicture('E', { selected: ['title'] });
  await doubleClick(onPage(at(594, 294)));
  assert.equal(p.opened.length, 0);
  await doubleClick(onPage(at(500, 250)));
  assert.equal(p.opened.length, 1);
});

test('a finger opens by two taps', async () => {
  const p = mountPicture('E', { selected: ['title'] });
  const on = onPage(TITLE);
  await click(on, FINGER);
  await click(on, FINGER);
  assert.ok(p.opened.length === 1 && isAt(p.opened[0], TITLE));
});

test('Esc with nothing in hand is the application\'s', async () => {
  mountPicture('E', { selected: ['title'] });
  await act(async () => group().focus());
  const event = new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true } as never) as unknown as KeyboardEvent;
  let heard = 0;
  const hear = (): void => void (heard += 1);
  dom.document.addEventListener('keydown', hear as never);
  await act(async () => void group().dispatchEvent(event));
  dom.document.removeEventListener('keydown', hear as never);
  assert.deepEqual([event.defaultPrevented, heard], [false, 1]);
});

// ------------------------------------------------------------------------------------------------ its menu

test('a right click, a finger held and the Menu key open what is chosen: chosen first, unless it is on what is', async () => {
  const asked: string[] = [];
  const registry = defineMenus({
    commands: { front: { label: ({ name, count }) => (asked.push(`${name} ${count}`), 'Bring to front'), run: () => {} }, paste: { label: 'Paste here', run: () => {} } },
    menus: { selection: ['front'], canvas: ['paste'], window: ['paste'] },
    window: 'window',
  });
  const order: string[] = [];
  const p = mountPicture('E', { selected: ['photo'] }, { wrap: (node) => h(ContextMenuProvider, { registry, children: node }), choose: (ids, take) => (order.push('chosen'), take(ids)) });
  const open = (): string => dom.document.querySelector('[role="menu"]')?.textContent ?? '';
  const close = (): Promise<void> => press(dom.document.querySelector('[role="menu"]')!, 'Escape');
  const title = onPage(TITLE);
  const field = dom.document.body.appendChild(dom.document.createElement('input'));
  field.addEventListener('blur', () => void order.push('what was typed kept'));
  field.focus();
  assert.ok(rightClick(areaOf(), title.x, title.y).defaultPrevented);
  assert.match(open(), /Bring to front/);
  assert.deepEqual([p.selected(), asked.at(-1)], [['title'], 'Title 1']);
  await close();
  await wait(200);
  assert.deepEqual([order, focused()], [['what was typed kept', 'chosen'], 'pu-selection'], 'it brings the keyboard as any press does');
  field.remove();
  // On one of several it is the menu of them all.
  p.select(['title', 'photo']);
  rightClick(areaOf(), title.x, title.y);
  assert.deepEqual([p.selected(), asked.at(-1)], [['title', 'photo'], '2 things 2']);
  await close();
  await press(group(), 'F10', SHIFT);
  assert.match(open(), /Bring to front/);
  await close();
  // The ground's is the picture's own, and changes nothing that is chosen.
  const ground = onPage(GROUND);
  rightClick(areaOf(), ground.x, ground.y);
  assert.match(open(), /Paste here/);
  assert.deepEqual(p.selected(), ['title', 'photo']);
  await close();
  // On its handles, and where it turns, just outside it, it is still what is chosen.
  p.select(['photo']);
  p.show({ turn: true });
  for (const [x, y] of [[1212, 512], [1221, 179]] as const) {
    rightClick(areaOf(), onPage(at(x, y)).x, onPage(at(x, y)).y);
    assert.deepEqual([asked.at(-1), p.selected()], ['Photo 1', ['photo']]);
    assert.match(open(), /Bring to front/);
    await close();
  }
  // A finger's target there lies over what is beside the box, and that comes first.
  p.show({ turn: false });
  for (const [x, y, name, chosen] of [[1216, 516, 'Badge 1', ['badge']], [780, 180, 'Photo 1', ['photo']]] as const) {
    p.select(['photo']);
    await down(onPage(at(x, y)), FINGER);
    await wait(480);
    await up(onPage(at(x, y)), FINGER);
    assert.deepEqual([asked.at(-1), p.selected()], [name, chosen]);
    await close();
  }
  // A finger held on a thing: chosen, its menu open, and nothing dragged after it.
  const photo = onPage(PHOTO);
  p.select([]);
  await down(photo, FINGER);
  await wait(480);
  assert.match(open(), /Bring to front/);
  assert.deepEqual(p.selected(), ['photo']);
  await move(at(photo.x + 60, photo.y), FINGER);
  await up(at(photo.x + 60, photo.y), FINGER);
  assert.deepEqual([p.selected(), p.inputs.length], [['photo'], 0]);
  await close();
  // Held on what is chosen: it does not go with the finger; and the lift does not take it alone out of several.
  for (const far of [60, 0]) {
    p.select(['title', 'photo']);
    await down(photo, FINGER);
    await wait(480);
    assert.equal(asked.at(-1), '2 things 2');
    if (far) await move(at(photo.x + far, photo.y), FINGER);
    await up(at(photo.x + far, photo.y), FINGER);
    assert.deepEqual([p.selected(), p.inputs.length], [['title', 'photo'], 0], `${far} px on`);
    await close();
  }
});

// ------------------------------------------------------------------------------------------------ on a server, and in development

test('a server draws it without its page, and the browser takes that over without a word', async () => {
  const faults: unknown[] = [];
  const page = (selected: readonly string[], more: object = {}) =>
    h(CanvasView, { frame: FRAME, children: h(SelectionBox, { hit: createBoxHitTest(BOXES), selected, onSelect() {}, onInput() {}, onCommit() {}, ...more }) });
  for (const [selected, more] of [[[], {}], [['title'], {}], [['title', 'photo'], { turn: true }], [['ground'], {}]] as const) {
    const html = renderToString(page(selected, more));
    assert.ok(!html.includes('pu-selection'), 'what stands on the picture is the browser\'s: it is placed by what is measured');
    const host = dom.document.body.appendChild(dom.document.createElement('div')) as unknown as HTMLElement;
    host.innerHTML = html;
    let root: Root;
    await act(async () => void (root = hydrateRoot(host, page(selected, more), { onRecoverableError: (error) => void faults.push(String(error)) })));
    assert.equal(host.querySelectorAll('.pu-selection').length, 1);
    await act(async () => root.unmount());
    host.remove();
  }
  assert.deepEqual(faults, []);
});

test('outside a CanvasView it draws nothing, and says why', () => {
  const warned: string[] = [];
  const before = console.warn;
  console.warn = (...words: unknown[]) => void warned.push(words.join(' '));
  try {
    const { host } = mount(h(SelectionBox, { hit: createBoxHitTest(BOXES), selected: ['title'], onSelect() {}, onInput() {}, onCommit() {} }));
    assert.equal(host.innerHTML, '');
  } finally {
    console.warn = before;
  }
  assert.match(warned.join('\n'), /draw it inside a CanvasView/);
});
