// Rows of their own height: what a row says of it is read as the browser has it and held to its limits, and all that goes by the
// rows goes by that: those under it, the box they stand in, the marquee, the scrolling to a row, which of many are drawn.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { Timeline, type TimelineProps, type TimelineRow } from './timeline.ts';

/** What the stylesheet has, in px: this small DOM works out no length. */
let tokens: Record<string, number>;
let resize: ReturnType<typeof fakeResize>;
const plain = dom.getComputedStyle;

/** The height React was given for one: this small DOM keeps none that is written with `max()`. */
const written = (el: Element): string => (Object.entries(el).find(([name]) => name.startsWith('__reactProps$'))![1] as { style: { height: string } }).style.height;

/** How tall a browser would draw it; 0 for what is no length. */
function worked(css: string): number {
  const sum = css.replace(/var\((--[\w-]+)\)/g, (_, name: string) => String(tokens[name])).replace(/([\d.])px/g, '$1');
  return /undefined|NaN/.test(sum) ? 0 : (new Function('max', 'min', `return ${sum}`)(Math.max, Math.min) as number);
}

beforeEach(() => {
  resize = fakeResize();
  tokens = { '--pu-timeline-row': 24, '--pu-timeline-sub': 20, '--pu-timeline-sub-dope': 16, '--pu-target': 20, '--strip': 56 };
  dom.getComputedStyle = ((el: HTMLElement) =>
    el.closest('.pu-timeline__heights') ? { getPropertyValue: () => `${worked(written(el))}px` } : plain.call(dom, el as never)) as never;
});
afterEach(() => {
  cleanup();
  dom.getComputedStyle = plain;
  resize.undo();
});

type Tall = number | string;
const own = (height: Tall | undefined): { height?: Tall } => (height === undefined ? {} : { height });
const bar = (id: string, height?: Tall): TimelineRow => ({ kind: 'bar', id, name: id, from: 0, to: 2, ...own(height) });
const track = (id: string, height?: Tall): TimelineRow => ({ kind: 'track', id, name: id, keys: [{ id: `${id}1`, t: 1, v: 1, ease: 'linear' }], ...own(height) });
const page = (rows: readonly TimelineRow[], more: Partial<TimelineProps> = {}): ReactNode => h(Timeline, { length: 4, fps: 24, time: 0, onTime() {}, rows, ...more });
/** Each row that is drawn: where it begins, and how tall it is. */
const stand = (): number[][] => [...dom.document.querySelectorAll<HTMLElement>('.pu-timeline__row')].map(({ style }) => [style.top, style.height].map(parseFloat));
const all = (): string => dom.document.querySelector<HTMLElement>('.pu-timeline__rows')!.style.height;
/** Something of the stylesheet is another length: what is as tall as it is another size, and no other element is. */
function changes(token: string, px: number): void {
  tokens[token] = px;
  for (const one of dom.document.querySelectorAll('.pu-timeline__heights > i')) if (written(one).includes(`var(${token})`)) resize.fire(one);
}

test('a row is as tall as it says, in px or by a token, from the lowest any row is to 160; those under it begin where it ends', () => {
  mount(page([bar('strip', 'var(--strip)'), track('glow'), bar('low', 4), bar('high', 900), bar('plain'), bar('odd', 'var(--not-there)'), track('tall', 40.5)]));
  assert.deepEqual(stand(), [[0, 56], [56, 20], [76, 16], [92, 160], [252, 24], [276, 24], [300, 40.5]]);
  assert.equal(all(), '340.5px');
});

test('they are measured again as a token changes and as a row says another height, though nothing else is another size', () => {
  const m = mount(page([bar('strip', 'var(--strip)'), track('glow'), bar('plain')]));
  changes('--strip', 72);
  assert.deepEqual(stand(), [[0, 72], [72, 20], [92, 24]]);
  changes('--pu-timeline-sub', 28);
  assert.deepEqual(stand(), [[0, 72], [72, 28], [100, 24]]);
  m.render(page([bar('strip', 64), track('glow', 'var(--strip)'), bar('plain')]));
  assert.deepEqual(stand(), [[0, 64], [64, 72], [136, 24]], 'in the drawing that says it');
  changes('--strip', 44);
  assert.deepEqual(stand(), [[0, 64], [64, 44], [108, 24]]);
  m.render(page([bar('strip'), track('glow'), bar('plain')]));
  assert.deepEqual([stand(), all()], [[[0, 24], [24, 28], [52, 24]], '76px']);
});

test('under a finger no row is lower than its target, whatever a page has set for the rows at a desk', () => {
  // (As `:root { --pu-timeline-row: 30px }` does, which is the page's word on a phone too.)
  Object.assign(tokens, { '--pu-timeline-row': 30, '--pu-timeline-sub': 24, '--strip': 36 });
  const under = (density: string, target: number): number[] => {
    tokens['--pu-target'] = target;
    const m = mount(h('div', { 'data-density': density }, page([bar('strip', 'var(--strip)'), track('glow'), bar('plain'), bar('low', 20), bar('tall', 72)])));
    const heights = stand().map(([, height]) => height!);
    m.unmount();
    return heights;
  };
  assert.deepEqual([under('compact', 20), under('comfortable', 32)], [[36, 24, 30, 20, 72], [36, 24, 30, 20, 72]]);
  assert.deepEqual(under('touch', 44), [44, 44, 44, 44, 72]);
});

test('by moment a group’s row has the height the group says, and its layers theirs', () => {
  mount(page([bar('strip', 48), track('glow')], { rowsBy: 'moment', groups: [{ id: 'opens', name: 'Opens', t: 0, ids: ['strip'], open: true, height: 'var(--strip)' }] }));
  assert.deepEqual(stand(), [[0, 56], [56, 48], [104, 20]]);
});

test('the marquee takes the keys whose row’s middle it reaches, and ↓ brings the whole of a tall row into view', async () => {
  const chosen: (readonly string[])[] = [];
  const m = mount(page([track('glow', 100), track('blur'), track('sharp', 60)], { onSelect: (ids) => void chosen.push(ids), onKeysCommit() {} }));
  const lane = m.find('[data-pu-lane="glow"]')!;
  /** Over the keys at 1 s, from one height to another. */
  const round = async (from: number, to: number): Promise<void> => {
    await act(async () => pointer(lane, 'pointerdown', 300, { y: from }));
    await act(async () => {
      pointer(dom, 'pointermove', 500, { y: to });
      await frame();
    });
    await act(async () => pointer(dom, 'pointerup', 500, { y: to }));
  };
  await round(30, 48);
  await round(60, 108);
  await round(60, 150);
  assert.deepEqual(chosen, [['glow1'], ['blur1'], ['blur1', 'sharp1']]);

  const body = m.find('.pu-timeline__body')!;
  Object.defineProperty(body, 'clientHeight', { configurable: true, value: 110 });
  act(() => m.find<HTMLElement>('[data-pu-name="glow"]')!.focus());
  const goes = async (name: string): Promise<number> => {
    await act(async () => key(dom.document.activeElement!, 'keydown', name));
    return body.scrollTop;
  };
  assert.deepEqual([await goes('ArrowDown'), await goes('ArrowDown'), await goes('ArrowUp')], [10, 70, 70], 'one that is seen moves nothing');
});

test('of many rows those in view are drawn, by their own heights', async () => {
  const m = mount(page(Array.from({ length: 60 }, (_, i) => track(`t${i}`, i % 2 ? 100 : undefined))));
  const body = m.find('.pu-timeline__body')!;
  Object.defineProperty(body, 'clientHeight', { configurable: true, value: 240 });
  await act(async () => {
    body.scrollTop = 1828;
    body.dispatchEvent(new dom.Event('scroll'));
  });
  // 120 px a pair, the ruler's 28 px over them: from the 30th on, and six on either side; and the one ⇥ stops at.
  const drawn = m.all('.pu-timeline__row').map((row) => row.getAttribute('data-row'));
  assert.deepEqual([drawn.length, drawn[0], drawn[1], drawn.at(-1)], [18, 't0', 't24', 't40']);
});
