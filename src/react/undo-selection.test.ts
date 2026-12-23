// SelectionBox's gestures under every kind of consumer (consumers.test-helper.ts), outside and inside <HoldCommits>: what
// is chosen moved, resized and turned, by a mouse, a finger and the keys. One commit, one step of history, the end the
// same as under a consumer of commits only, undo back to the very numbers it began from; a gesture taken back leaves
// nothing.
import { dom, key, pointer } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { useTestClock, wait } from './clock.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { areaOf, down, layArea, move, onPage, press, said } from './canvas.test-helper.ts';
import type { Box, Point } from './canvas-math.ts';
import { CONSUMERS, holds, judge, judgeTwo, pageSets, settle, within, type Consumer } from './consumers.test-helper.ts';
import { at, box, BOXES, boxSeen, FINGER, group, mountPicture, NEST, pull, round, type Picture, type PictureOptions, type Shown } from './selection.test-helper.ts';
import { cleanup } from './render.test-helper.ts';

useTestClock();
let laid: ReturnType<typeof layArea>;
let resize: ReturnType<typeof fakeResize>;
beforeEach(() => {
  resize = fakeResize();
  laid = layArea();
});
afterEach(() => {
  cleanup();
  within.held = false;
  laid.undo();
  resize.undo();
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
});

const THINGS = [...BOXES, { id: 'tilted', box: box(600.25, 700, 300, 120, 30), name: 'Tilted' }];
const START = Object.fromEntries(THINGS.map((one) => [one.id, one.box]));
const MIDDLE = at(400, 250);
/** In the zone outside the title's bottom right corner; and that of the box round the title and the photo. */
const ZONE = at(621, 321);
const SEVERAL = ['title', 'photo'];

type Case = { gesture: string; shown?: Shown; options?: PictureOptions; cancelled?: boolean; reference?: Readonly<Record<string, Box>>; run(p: Picture): Promise<void> };
const alone = (id: string): Shown => ({ selected: [id], turn: true });
const TITLE = alone('title');
const esc = (target: Element = dom.document.body as unknown as Element): Promise<void> => act(async () => key(target, 'keydown', 'Escape'));

const CASES: Case[] = [
  { gesture: 'a thing moved', shown: TITLE, reference: { ...START, title: box(280, 240, 400) }, run: (p) => pull(p, [at(300, 220), at(340, 230), at(380, 260)]) },
  { gesture: 'a thing not chosen yet, moved by the press that chooses it', shown: { turn: true }, reference: { ...START, title: box(280, 240, 400) }, run: (p) => pull(p, [at(300, 220), at(340, 230), at(380, 260)]) },
  { gesture: 'several moved', shown: { selected: SEVERAL }, reference: { ...START, title: box(280, 240, 400), photo: box(880, 240, 400, 300) }, run: (p) => pull(p, [at(300, 220), at(340, 230), at(380, 260)]) },
  { gesture: 'a thing resized by its corner', shown: TITLE, reference: { ...START, title: box(200, 200, 501, 150) }, run: (p) => pull(p, [at(600, 300), at(640, 330), at(701.4, 349.6)]) },
  { gesture: 'a thing resized by its left side', shown: TITLE, reference: { ...START, title: box(101, 200, 499) }, run: (p) => pull(p, [at(200, 250), at(150, 240), at(100.6, 240)]) },
  {
    gesture: 'several resized in proportion',
    shown: { selected: SEVERAL },
    reference: { ...START, title: box(200, 200, 500, 125), photo: box(950, 200, 500, 375) },
    run: (p) => pull(p, [at(1200, 500), at(1300, 520), at(1450, 575)], { shiftKey: true }),
  },
  { gesture: 'a turned thing resized by its corner', shown: alone('tilted'), run: (p) => pull(p, [at(850, 887), at(870, 930), at(900, 960)]) },
  { gesture: 'a thing turned', shown: TITLE, reference: { ...START, title: box(200, 200, 400, 100, 90) }, run: (p) => pull(p, [ZONE, round(MIDDLE, ZONE, 40), round(MIDDLE, ZONE, 90)]) },
  { gesture: 'several turned as one', shown: { selected: SEVERAL, turn: true }, run: (p) => pull(p, [at(1221, 521), round(at(700, 350), at(1221, 521), 20), round(at(700, 350), at(1221, 521), 35)]) },
  { gesture: 'a group three deep moved', options: { things: NEST }, shown: { selected: ['page'] }, run: (p) => pull(p, [at(900, 500), at(930, 510), at(945, 533)]) },
  { gesture: 'a group three deep turned', options: { things: NEST }, shown: { selected: ['page'], turn: true }, run: () => press(group(), 'ArrowUp', { altKey: true, metaKey: true, shiftKey: true }) },
  {
    gesture: '→ held',
    shown: TITLE,
    reference: { ...START, title: box(204, 200, 400) },
    async run() {
      for (const repeat of [false, true, true, true]) await act(async () => key(group(), 'keydown', 'ArrowRight', { repeat }));
      await act(async () => key(group(), 'keyup', 'ArrowRight'));
    },
  },
  { gesture: '⇧ ↓ with several', shown: { selected: SEVERAL }, reference: { ...START, title: box(200, 210, 400), photo: box(800, 210, 400, 300) }, run: () => press(group(), 'ArrowDown', { shiftKey: true }) },
  {
    gesture: '⌥ ⌘ ↑ held, and let go of by the ⌘',
    shown: TITLE,
    reference: { ...START, title: box(200, 200, 400, 100, 3) },
    async run() {
      for (const repeat of [false, true, true]) await act(async () => key(group(), 'keydown', 'ArrowUp', { altKey: true, metaKey: true, repeat }));
      await act(async () => key(group(), 'keyup', 'Meta', { altKey: true }));
    },
  },
  {
    gesture: 'a zone pressed twice: upright',
    shown: alone('tilted'),
    reference: { ...START, tilted: box(600.25, 700, 300, 120, 0) },
    async run() {
      const corner = round(at(750.25, 760), at(921, 841), 30);
      await act(async () => void areaOf().dispatchEvent(new dom.MouseEvent('dblclick', { clientX: onPage(corner).x, clientY: onPage(corner).y, bubbles: true } as never) as unknown as Event));
    },
  },
  { gesture: 'a thing moved by a finger', shown: TITLE, reference: { ...START, title: box(280, 240, 400) }, run: (p) => pull(p, [at(300, 240), at(340, 250), at(380, 280)], FINGER) },
  { gesture: 'a thing resized by a finger', shown: TITLE, reference: { ...START, title: box(200, 200, 500, 150) }, run: (p) => pull(p, [at(610, 310), at(660, 340), at(710, 360)], FINGER) },
  ...(['moved', 'resized', 'turned'] as const).map(
    (how): Case => ({
      gesture: `a thing ${how}, then Esc`,
      shown: TITLE,
      cancelled: true,
      async run(p) {
        await pull(p, { moved: [at(300, 220), at(340, 230), at(380, 260)], resized: [at(600, 300), at(640, 330), at(700, 350)], turned: [ZONE, round(MIDDLE, ZONE, 40), round(MIDDLE, ZONE, 90)] }[how], { release: false });
        await esc();
      },
    }),
  ),
  {
    gesture: 'a thing moved by a finger, then a second one lands',
    shown: TITLE,
    cancelled: true,
    async run(p) {
      await pull(p, [at(300, 240), at(340, 250), at(380, 280)], { ...FINGER, release: false });
      await down(onPage(at(1000, 800)), { ...FINGER, pointerId: 8 });
    },
  },
  {
    gesture: 'a thing moved by a pointer that is lost',
    shown: TITLE,
    cancelled: true,
    async run(p) {
      await pull(p, [at(300, 220), at(380, 260)], { release: false });
      await act(async () => pointer(areaOf(), 'pointercancel', 0));
    },
  },
  {
    gesture: '→ held, then Esc, its repeats, its release',
    shown: TITLE,
    cancelled: true,
    async run() {
      for (const repeat of [false, true]) await act(async () => key(group(), 'keydown', 'ArrowRight', { repeat }));
      await esc(group());
      await act(async () => key(group(), 'keydown', 'ArrowRight', { repeat: true }));
      await act(async () => key(group(), 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: '⌥ ⌘ ↓ held, then Esc, its repeats, its release',
    shown: TITLE,
    cancelled: true,
    async run() {
      const keys = { altKey: true, metaKey: true };
      for (const repeat of [false, true]) await act(async () => key(group(), 'keydown', 'ArrowDown', { ...keys, repeat }));
      await esc(group());
      await act(async () => key(group(), 'keydown', 'ArrowDown', { ...keys, repeat: true }));
      await act(async () => key(group(), 'keyup', 'Meta'));
    },
  },
];

const ends = new Map<Case, Readonly<Record<string, Box>>>();
for (const held of [false, true])
  for (const c of CASES)
    for (const consumer of CONSUMERS)
      test(`SelectionBox${held ? ', inside <HoldCommits>' : ''}, ${c.gesture}, under ${consumer}`, async () => {
        within.held = held;
        const p = mountPicture(consumer, c.shown, { things: THINGS, ...c.options });
        await c.run(p);
        await settle(p.probe);
        const reference = c.reference ?? ends.get(c);
        if (!reference && !c.cancelled) ends.set(c, p.probe.commits[0]!.value);
        assert.equal(p.cancels.length, c.cancelled ? 1 : 0, 'and one cancel, or none');
        holds(await judge(p.probe, { cancelled: Boolean(c.cancelled), reference }), c.gesture);
        // Then the page sets boxes of its own: drawn at once, and the next gesture (→) begins from them.
        const id = p.selected()[0]!;
        const fresh = { ...p.probe.start, [id]: box(620, 300, 300, 80) };
        p.select([id]);
        holds(await pageSets(p.probe, fresh, () => JSON.stringify(boxSeen()), /^\{"x":330,"y":180,"w":150,"h":40\}$/, () => press(group(), 'ArrowRight')), `${c.gesture}, then the page sets its own`);
      });

// ------------------------------------------------------------------------------------------------ two gestures at once

const TWO: { first: string; second: string; run: readonly ((p: Picture) => Promise<void>)[] }[] = [
  { first: 'moved', second: 'moved again', run: [(p) => pull(p, [at(300, 220), at(340, 230)]), (p) => pull(p, [at(340, 230), at(400, 260)])] },
  { first: 'moved', second: 'resized', run: [(p) => pull(p, [at(300, 220), at(400, 220)]), (p) => pull(p, [at(700, 300), at(760, 340)])] },
  { first: 'resized', second: '→ pressed', run: [(p) => pull(p, [at(600, 300), at(700, 340)]), () => press(group(), 'ArrowRight')] },
  { first: '→ pressed', second: 'turned', run: [() => press(group(), 'ArrowRight', { shiftKey: true }), (p) => pull(p, [at(631, 321), round(at(410, 250), at(631, 321), 45)])] },
  { first: 'turned by the keys', second: 'turned again', run: [() => press(group(), 'ArrowUp', { altKey: true, metaKey: true }), () => press(group(), 'ArrowUp', { altKey: true, metaKey: true, shiftKey: true })] },
];
for (const two of TWO)
  for (const consumer of ['CL', 'L'] as const)
    test(`SelectionBox, inside <HoldCommits>, under ${consumer} (late): ${two.first}, then at once ${two.second}: each begins where the last ended`, async () => {
      within.held = true;
      const p = mountPicture(consumer, TITLE);
      for (const run of two.run) await run(p);
      holds(await judgeTwo(p.probe), `${two.first}, ${two.second}`);
      assert.equal(p.cancels.length, 0);
    });

test('SelectionBox: a press ends what the keys have in hand, with its commit, and takes hold of where that ended', async () => {
  for (const held of [false, true])
    for (const consumer of CONSUMERS) {
      within.held = held;
      const p = mountPicture(consumer, TITLE);
      for (const repeat of [false, true]) await act(async () => key(group(), 'keydown', 'ArrowRight', { repeat }));
      // The arrow is still down as the mouse takes the thing: its repeats are nobody's until it is let go.
      await down(onPage(at(300, 220)));
      await act(async () => key(group(), 'keydown', 'ArrowRight', { repeat: true }));
      await move(onPage(at(340, 220)));
      await act(async () => key(group(), 'keydown', 'ArrowDown'));
      await act(async () => key(group(), 'keyup', 'ArrowDown'));
      await act(async () => pointer(areaOf(), 'pointerup', onPage(at(340, 220)).x, { y: onPage(at(340, 220)).y }));
      await settle(p.probe);
      const from = consumer === 'N' && !held ? 200 : 202;
      assert.deepEqual(p.commits.map((c) => [c.from.boxes!.title!.x, c.value.boxes!.title!.x]), [[200, 202], [from, from + 40]], `${consumer}${held ? ', held' : ''}`);
      cleanup();
    }
});

test('SelectionBox: a handle pressed while the keys have it is where they have left it, and turned as they have', async () => {
  for (const held of [false, true])
    for (const consumer of CONSUMERS.filter((one) => one !== 'N')) {
      within.held = held;
      const what = `${consumer}${held ? ', held' : ''}`;
      const p = mountPicture(consumer, TITLE);
      await act(async () => key(group(), 'keydown', 'ArrowRight', { shiftKey: true }));
      await pull(p, [at(610, 300), at(650, 320)]);
      await act(async () => key(group(), 'keyup', 'ArrowRight', { shiftKey: true }));
      await settle(p.probe);
      assert.deepEqual([p.commits.map((c) => c.label), p.cancels.length, p.commits[1]!.from.boxes!.title, p.commits[1]!.value.boxes!.title], [['Move', 'Resize'], 0, box(210, 200, 400), box(210, 200, 440, 120)], what);
      cleanup();

      const q = mountPicture(consumer, { ...TITLE, turn: { step: 90 } });
      await act(async () => key(group(), 'keydown', 'ArrowUp', { altKey: true, metaKey: true, shiftKey: true }));
      // A quarter of a turn about (400, 250): its bottom right corner is at (350, 450), and pulls the other way.
      await pull(q, [at(350, 450), at(330, 470)], { release: false });
      assert.equal(dom.document.documentElement.getAttribute('data-pu-gesture'), 'resize-nesw', what);
      cleanup();
    }
});

test('SelectionBox: an arrow that comes between a press and its travel is a step of its own; the drag begins where it left the thing', async () => {
  const turning = { altKey: true, metaKey: true };
  const WAYS = [
    ['the thing', at(300, 220), [at(340, 220), at(380, 220)], 'ArrowDown', {}, ['Move', 'Move']],
    ['a corner', at(600, 300), [at(640, 310), at(680, 320)], 'ArrowDown', {}, ['Move', 'Resize']],
    ['the place outside a corner', ZONE, [round(MIDDLE, ZONE, 20), round(MIDDLE, ZONE, 40)], 'ArrowUp', turning, ['Turn', 'Turn']],
    ['the thing, turned by the keys', at(300, 220), [at(340, 220), at(380, 220)], 'ArrowUp', turning, ['Turn', 'Move']],
  ] as const;
  for (const held of [false, true])
    for (const consumer of ['E', 'C'] as const)
      for (const [what, from, [there, end], name, how, labels] of WAYS) {
        within.held = held;
        const words = `${consumer}${held ? ', held' : ''}, ${what}`;
        const p = mountPicture(consumer, TITLE);
        await down(onPage(from));
        await act(async () => key(group(), 'keydown', name, how));
        await move(onPage(there));
        // Let go of in the middle of the drag, it ends nothing of the hand's.
        await act(async () => key(group(), 'keyup', name, how));
        await move(onPage(end));
        assert.deepEqual([p.commits.length, p.cancels.length], [1, 0], words);
        await act(async () => pointer(areaOf(), 'pointerup', onPage(end).x, { y: onPage(end).y }));
        await settle(p.probe);
        const [first, second] = p.commits.map((c) => [c.from.boxes!.title, c.value.boxes!.title]);
        assert.deepEqual([p.commits.map((c) => c.label), first?.[0], second?.[0]], [labels, box(200, 200, 400), first?.[1]], words);
        cleanup();
      }
});

test('SelectionBox: where a move and a turn have the same arrows (Ctrl Alt ↑), a turn begins where the arrow that is down has brought the thing', async () => {
  for (const consumer of ['E', 'C'] as const) {
    const p = mountPicture(consumer, TITLE, { os: 'windows' });
    await act(async () => key(group(), 'keydown', 'ArrowRight'));
    await press(group(), 'ArrowUp', { altKey: true, ctrlKey: true });
    await act(async () => key(group(), 'keyup', 'ArrowRight'));
    assert.deepEqual([p.commits.map((c) => c.label), p.boxOf('title')], [['Move', 'Turn'], box(201, 200, 400, 100, 1)], consumer);
    cleanup();
  }
});

test('SelectionBox: a press is on the things as the keys have left them, though the application is told only now', async () => {
  for (const consumer of CONSUMERS.filter((one) => one !== 'N')) {
    const p = mountPicture(consumer, TITLE);
    for (let i = 0; i < 6; i += 1) await act(async () => key(group(), 'keydown', 'ArrowRight', { shiftKey: true, repeat: i > 0 }));
    // Sixty units on: where the thing was before is the ground now, and where it is now was the ground.
    await pull(p, [at(630, 225), at(650, 225)]);
    assert.deepEqual([p.selected(), p.commits.map((c) => c.value.dx)], [['title'], [60, 20]], consumer);
    cleanup();
  }
});

// ------------------------------------------------------------------------------------------------ an application's own answer

test('SelectionBox: an application that keeps things to a limit or a grid is followed, not left', async () => {
  const grid = (boxes: Readonly<Record<string, Box>>): Readonly<Record<string, Box>> =>
    Object.fromEntries(Object.entries(boxes).map(([id, one]) => [id, { ...one, x: Math.min(260, Math.round(one.x / 20) * 20), w: Math.round(one.w / 50) * 50 }]));
  for (const held of [false, true]) {
    within.held = held;
    const p = mountPicture('T', TITLE);
    p.probe.shape = grid;
    await pull(p, [at(300, 220), at(329, 220)], { release: false });
    assert.equal(boxSeen()!.x, 20 + 220 / 2, 'on the application\'s grid while it is held');
    await move(onPage(at(500, 240)));
    assert.equal(boxSeen()!.x, 20 + 260 / 2, 'and at its limit');
    await act(async () => pointer(areaOf(), 'pointerup', onPage(at(500, 240)).x, { y: onPage(at(500, 240)).y }));
    assert.deepEqual([p.commits.length, p.cancels.length, p.commits[0]!.value.boxes!.title!.x], [1, 0, 400]);
    assert.equal(boxSeen()!.x, 20 + 260 / 2);
    await wait(60);
    assert.equal(said(), 'Title, 260, 220', 'said as the application has it');
    // The next begins where the application has it.
    await pull(p, [at(660, 320), at(700, 320)]);
    assert.deepEqual([p.commits[1]!.from.boxes!.title, p.commits[1]!.value.boxes!.title!.w], [box(260, 220, 400), 440]);
    assert.equal(boxSeen()!.w, 225);
    cleanup();
  }
});

test('SelectionBox: inside <HoldCommits>, what a press chose has the box at once, however late the application is with it', async () => {
  for (const held of [false, true]) {
    within.held = held;
    const p = mountPicture('E', TITLE, { choose: (ids, take) => void setTimeout(() => act(() => take(ids)), 100) });
    await down(onPage(at(900, 300)));
    assert.deepEqual([p.selected(), boxSeen()!.x], [['title'], held ? 20 + 800 / 2 : 20 + 200 / 2]);
    await act(async () => pointer(areaOf(), 'pointerup', onPage(at(900, 300)).x, { y: onPage(at(900, 300)).y }));
    await wait(120);
    assert.deepEqual([p.selected(), boxSeen()!.x], [['photo'], 20 + 800 / 2]);
    cleanup();
  }
});

test('SelectionBox: inside <HoldCommits>, a thing left and chosen again before the application has its move is where it was put', async () => {
  within.held = true;
  const p = mountPicture('CL', TITLE);
  await pull(p, [at(300, 220), at(400, 220)]);
  p.select(['photo']);
  p.select(['title']);
  assert.deepEqual([p.probe.value().title!.x, boxSeen()!.x], [200, 20 + 300 / 2]);
  await settle(p.probe);
  assert.deepEqual([p.probe.value().title!.x, boxSeen()!.x], [300, 20 + 300 / 2]);
});

test('SelectionBox: inside <HoldCommits>, a commit that lands and is undone while something else is chosen holds nothing back', async () => {
  within.held = true;
  const p = mountPicture('CL', TITLE);
  await pull(p, [at(300, 220), at(400, 220)]);
  p.select(['photo']);
  await settle(p.probe);
  assert.equal(p.probe.value().title!.x, 300);
  await act(async () => void p.probe.history().undo());
  p.select(['title']);
  assert.deepEqual([p.probe.value().title!.x, boxSeen()!.x], [200, 20 + 200 / 2]);
});

test('SelectionBox: an application that answers a commit with another value is drawn as it stands', async () => {
  for (const held of [false, true]) {
    within.held = held;
    const p = mountPicture('R≠', TITLE);
    p.probe.shape = (boxes) => ({ ...boxes, title: { ...boxes.title!, x: 240 } });
    await pull(p, [at(300, 220), at(400, 220)]);
    await settle(p.probe);
    assert.deepEqual(boxSeen(), { x: 140, y: 130, w: 200, h: 50 });
    await pull(p, [at(300, 220), at(320, 220)]);
    assert.equal(p.commits[1]!.from.boxes!.title!.x, 240);
    cleanup();
  }
});

test('SelectionBox: a gesture the application refuses leaves the box where the application has it, and nothing is said', async () => {
  for (const held of [false, true])
    for (const consumer of ['R0', 'R='] as const) {
      within.held = held;
      const p = mountPicture(consumer, TITLE);
      await pull(p, [at(300, 220), at(400, 220)]);
      assert.equal(p.commits.length, 1);
      // One that says nothing may only be late: inside a hold its commit is drawn for a moment.
      if (consumer === 'R=' && held) await wait(1200);
      assert.deepEqual(boxSeen(), { x: 120, y: 130, w: 200, h: 50 }, `${consumer}${held ? ', held' : ''}`);
      await wait(60);
      assert.equal(said(), '');
      await pull(p, [at(300, 220), at(320, 220)]);
      assert.equal(p.commits[1]!.from.boxes!.title!.x, 200, 'the next begins there');
      if (consumer === 'R0') {
        act(() => p.probe.set({ ...p.probe.value(), title: box(240, 200, 400) }));
        await wait(60);
        assert.equal(said(), '', 'nor is what somebody else does with it then');
      }
      cleanup();
    }
});

// ------------------------------------------------------------------------------------------------ a hundred of them

/** The same numbers in every run. */
function dice(seed: number): (least: number, most: number) => number {
  let at$ = seed;
  return (least, most) => {
    at$ = (at$ * 16807) % 2147483647;
    return least + (at$ / 2147483647) * (most - least);
  };
}
test('SelectionBox: a hundred gestures undone give back the first numbers bit for bit, and redone the last', async () => {
  const fine = THINGS.map((one, i) => ({ ...one, box: { ...one.box, x: one.box.x + 0.1 * i, y: one.box.y + 1 / 3, w: one.box.w + 0.7 } })).filter((one) => !one.locked);
  for (const consumer of ['C', 'E', 'E″', 'T'] as const satisfies readonly Consumer[]) {
    const p = mountPicture(consumer, { turn: true }, { things: fine });
    const roll = dice(7);
    const pick = <V,>(of: readonly V[]): V => of[Math.floor(roll(0, of.length - 0.001))]!;
    const history = [p.probe.value()];
    while (p.commits.length < 100) {
      const ids = pick([['title'], ['photo'], ['tilted'], ['title', 'photo'], ['tilted', 'badge', 'dot'], fine.map((one) => one.id)]);
      p.select(ids);
      const before = p.commits.length;
      const kind = pick(['move', 'size', 'turn', 'key', 'turn key'] as const);
      if (kind === 'key') await press(group(), pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), { shiftKey: roll(0, 1) > 0.5 });
      else if (kind === 'turn key') await press(group(), pick(['ArrowUp', 'ArrowDown']), { altKey: true, metaKey: true, shiftKey: roll(0, 1) > 0.5 });
      else {
        const seen = boxSeen()!;
        const [turn, middle] = [seen.turn ?? 0, { x: seen.x + seen.w / 2, y: seen.y + seen.h / 2 }];
        const out = { move: 0, size: 0, turn: 15 * Math.SQRT1_2 }[kind];
        const own = kind === 'move' ? { x: 0, y: 0 } : { x: seen.w / 2 + out, y: seen.h / 2 + out };
        const spot = round(middle, { x: middle.x + own.x, y: middle.y + own.y }, turn);
        const from: Point = { x: spot.x + 40, y: spot.y + 20 };
        await down(from);
        const steps = [1, 2, 3].map(() => ({ x: from.x + roll(-40, 40), y: from.y + roll(-40, 40) }));
        for (const to of steps) {
          await move(to, { shiftKey: roll(0, 1) > 0.7, altKey: roll(0, 1) > 0.7 });
          await act(async () => p.probe.tick());
        }
        await act(async () => pointer(areaOf(), 'pointerup', steps[2]!.x, { y: steps[2]!.y }));
      }
      if (p.commits.length > before) history.push(p.probe.value());
      assert.ok(p.commits.length - before <= 1, 'one commit at most');
    }
    const steps = p.probe.history();
    assert.equal(steps.steps.length, 100);
    for (let i = 99; i >= 0; i -= 1) {
      await act(async () => void p.probe.history().undo());
      assert.deepEqual(p.probe.value(), history[i], `${consumer}: undone to ${i}`);
    }
    assert.ok(p.probe.value().title!.x === 200.1 && p.probe.value().title!.y === fine[0]!.box.y);
    for (let i = 1; i <= 100; i += 1) await act(async () => void p.probe.history().redo());
    assert.deepEqual(p.probe.value(), history[100]);
    cleanup();
  }
});
