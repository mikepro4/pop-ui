// What goes along with a message comes over the field and goes again: the Composer's box opens and closes with it, from as
// tall as it stood, and the field and all under it stay where they are. By the room over the field, as it is first seen.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { chat, tidy } from './composer.test-helper.ts';
import type { ComposerHousing } from './composer-housing.ts';
import { fakeResize } from './frame.test-helper.ts';
import { watchAnimations } from './motion.test-helper.ts';
import type { Attachment } from './talk-model.ts';

/** A chip is 24 px tall and two stand in a line, 4 px over the next; the row keeps 3 px under it, and the box 6 between its rows. */
const [KEEPS, GAP] = [3, 6];
const proto = dom.HTMLElement.prototype as unknown as { animate?: (...given: never[]) => object };
const tall = Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, 'offsetHeight')!;
const styles = dom.document.createElement('style');
const takes = (ms: number): void => void (styles.textContent = `* { --pu-duration-open: ${ms}ms } .pu-composer__chips { margin-block-end: ${KEEPS}px } .pu-composer__box { row-gap: ${GAP}px }`);
let seen: ReturnType<typeof watchAnimations>;
let sizes: ReturnType<typeof fakeResize>;
/** How far what is on its way has come. */
let share = 1;
beforeEach(() => {
  seen = watchAnimations();
  sizes = fakeResize();
  share = 1;
  const play = proto.animate!;
  proto.animate = function (this: Element, ...given: never[]) {
    return Object.assign(play.apply(this, given), { effect: { getComputedTiming: () => ({ progress: share }) } });
  };
  Object.defineProperty(dom.HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) {
      if (!this.classList.contains('pu-composer__chips')) return tall.get!.call(this);
      return this.closest('[data-housing="folded"]') ? 0 : 28 * Math.ceil(this.children.length / 2) - 4;
    },
  });
  dom.document.head.appendChild(styles);
  takes(200);
});
afterEach(() => {
  tidy();
  sizes.undo();
  seen.stop();
  styles.remove();
  Object.defineProperty(dom.HTMLElement.prototype, 'offsetHeight', tall);
});

const files = (count: number): Attachment[] => Array.from({ length: count }, (_, i) => ({ id: `${i}`, label: `shot-${i}.png` }));
type Frames = Record<'marginBlockEnd' | 'marginBlockStart' | 'clipPath', string[]>;
/** The room over the field where it stands still, and as it is first seen on its way. */
function room(): { rests: number; begins: number } {
  const row = dom.document.querySelector<HTMLElement>('.pu-composer__chips');
  const first = (on: Element | null, side: 'marginBlockEnd' | 'marginBlockStart'): number => {
    const frames = seen.live().map((run) => ({ on: run.on, ...(run.frames as unknown as Frames) })).find((run) => run.on === on && run[side])?.[side];
    return frames ? parseFloat(frames[0]!) - parseFloat(frames[1]!) : 0;
  };
  const rests = row ? row.offsetHeight + KEEPS + GAP : 0;
  return { rests, begins: rests + first(row, 'marginBlockEnd') + first(dom.document.querySelector('.pu-composer__input'), 'marginBlockStart') };
}
const over = (): void => seen.live().forEach((run) => void (run.live = false));

test('the box opens with the first thing, with another line of them, and closes as they go: each time from as it stood', () => {
  const c = chat({ attachments: [] });
  for (const [count, from, to] of [[1, 0, 33], [2, 33, 33], [3, 33, 61], [1, 61, 33], [0, 33, 0]] as const) {
    over();
    c.set({ attachments: files(count) });
    assert.deepEqual(room(), { rests: to, begins: from }, `${count}`);
    for (const { options } of seen.live()) assert.equal(options.duration, 200);
  }
});

test('the row is there at once and whole, and is seen from the edge down as that rises', () => {
  const c = chat({ attachments: [] });
  c.set({ attachments: files(1) });
  const [row] = seen.live().map((run) => run.frames as unknown as Frames);
  assert.deepEqual(row!.clipPath, ['inset(-4px -8px 27px)', 'inset(-4px -8px)'], 'none of its 24 px, then all of it and the ring round a button in it');
  over();
  c.set({ attachments: files(3) });
  assert.equal((seen.live()[0]!.frames as unknown as Frames).clipPath[0], 'inset(-4px -8px 28px)', 'a second line of them, under the first');
});

test('what comes or goes while the box is on its way takes it on from where it is', () => {
  for (const [count, to] of [[0, 0], [3, 61]] as const) {
    share = 1;
    const c = chat({ attachments: [] });
    c.set({ attachments: files(1) });
    share = 0.5;
    c.set({ attachments: files(count) });
    assert.deepEqual(room(), { rests: to, begins: 16.5 });
    tidy();
    over();
  }
});

test('there from the first drawing, it opens nothing; once laid out, its room is known', () => {
  const c = chat({ attachments: files(1) });
  assert.equal(seen.played.length, 0);
  sizes.fire();
  c.set({ attachments: [] });
  assert.deepEqual(room(), { rests: 0, begins: 33 });
});

test('with less motion asked for, and folded or as it folds, nothing is on its way', () => {
  const housing = (folded: boolean): ComposerHousing => ({ folded, onOpen: () => {} });
  const c = chat({ attachments: [] }, 'at once', { housing: housing(true) });
  c.set({ attachments: files(1) });
  c.house(housing(false));
  sizes.fire();
  c.house(housing(true));
  c.set({ attachments: [] });
  c.house(housing(false));
  takes(0);
  c.set({ attachments: files(3) });
  assert.equal(seen.played.length, 0);
});
