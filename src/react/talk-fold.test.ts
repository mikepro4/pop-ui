// The fold of a long answer: measured when it is done, opened downwards, closed without a jump, never shut on a person
// who has the rest of it in hand, and opened by whatever finds a word in it.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, mount, press } from './render.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { scrollerPage, type Scroller } from './scroller.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import type { Turn, TurnOf } from './talk-model.ts';
import { Talk, type TalkProps } from './talk.ts';

useTestClock();
/** A line is 20 px, and holds as many words as the talk is wide in tens of pixels. */
const LINE = 20;
let width = 300;
/** How wide the page's font is, beside the one that stands in for it. */
let font = 1;
const undo: (() => void)[] = [];
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  width = 300;
  font = 1;
  const style = dom.document.createElement('style');
  style.textContent = `.pu-talk__text { line-height: ${LINE}px; }`;
  dom.document.head.append(style);
  undo.push(() => style.remove());
  const proto = dom.HTMLElement.prototype;
  Object.defineProperty(proto, 'scrollHeight', { configurable: true, get(this: HTMLElement) { return tall(this); } });
  Object.defineProperty(proto, 'clientWidth', { configurable: true, get: () => width });
  undo.push(() => {
    delete (proto as unknown as Record<string, unknown>)['scrollHeight'];
    delete (proto as unknown as Record<string, unknown>)['clientWidth'];
  });
});
afterEach(() => {
  cleanup();
  for (const fn of undo.splice(0).reverse()) fn();
  dom.document.getSelection()?.removeAllRanges();
  mock.timers.tick(10_000);
  mock.timers.reset();
});
/** How tall the words of an element are, all of them. */
const tall = (el: Element): number => LINE * Math.ceil((el.textContent ?? '').split(' ').filter(Boolean).length / (width / (30 * font)));
/** `count` lines at 300 px: ten words each. */
const lines = (count: number): string => 'word '.repeat(count * 10).trim();
const answer = (id: string, count: number, state: TurnOf<'answer'>['state'] = 'done'): Turn => ({ kind: 'answer', id, by: 'Ada', state, text: lines(count) });

const text = (turn: Element): HTMLElement => turn.querySelector('.pu-talk__text')!;
const more = (turn: Element): HTMLButtonElement | null => turn.querySelector('.pu-talk__more');
const fold = (turn: Element): string | undefined => text(turn).dataset['fold'];

/** The talk in a window of 400 px: a folded text is as tall as its lines, and 30 px more for its button. */
function stage(turns: readonly Turn[], props: Partial<TalkProps> = {}) {
  const page = scrollerPage({ view: 400, heightOf: (turn) => (fold(turn) === 'folded' || fold(turn) === 'held' ? Math.min(tall(text(turn)), (props.foldAt ?? 12) * LINE) : tall(text(turn))) + (more(turn) ? 30 : 0) + LINE });
  const m = mount(h(Talk, { ...props, turns }));
  const log = m.host.querySelector<HTMLElement>('.pu-talk__log')!;
  const s: Scroller = page.use(log, m.host.querySelector<HTMLElement>('.pu-talk__turns')!);
  undo.push(() => s.stop());
  // What stands in a turn is where the turn is: its words at its top, its button at its foot.
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect?(this: HTMLElement): DOMRect };
  const elements = dom.Element.prototype as unknown as { getBoundingClientRect(this: Element): DOMRect };
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const turn = this.closest<HTMLElement>('.pu-talk__turn');
    if (!turn || this === turn) return elements.getBoundingClientRect.call(this);
    const box = turn.getBoundingClientRect();
    const at = this.classList.contains('pu-talk__more') ? box.bottom - LINE - 24 : box.top - (this.parentElement === text(turn) ? text(turn).scrollTop : 0);
    const height = this.classList.contains('pu-talk__more') ? 24 : box.height - LINE - (more(turn) ? 30 : 0);
    return { ...box, top: at, y: at, height, bottom: at + height, left: 0, right: width, width, x: 0 } as DOMRect;
  };
  undo.push(() => delete proto.getBoundingClientRect);
  const stage = Object.assign(s, {
    log,
    turn: (i: number) => m.host.querySelectorAll<HTMLElement>('.pu-talk__turn')[i]!,
    give: (now: readonly Turn[]) => m.render(h(Talk, { ...props, turns: now })),
    run: (frames = 1) => act(() => s.frame(frames)),
    latest: () => m.host.querySelector('.pu-talk__latest'),
    /** Where an element stands in the window. */
    y: (el: Element) => el.getBoundingClientRect().top,
  });
  stage.run();
  s.written();
  return stage;
}
const SHORT = answer('a0', 3);

test('30 lines are whole while they arrive and held at 12 once they are done; Show all of it opens them', () => {
  const s = stage([SHORT, answer('a1', 1, 'arriving')]);
  for (const count of [5, 11, 13, 20, 30]) {
    s.give([SHORT, answer('a1', count, 'arriving')]);
    s.run(2);
    assert.equal(fold(s.turn(1)), undefined, `${count} lines, arriving`);
    assert.ok(!more(s.turn(1)));
  }
  s.give([SHORT, answer('a1', 30)]);
  assert.equal(fold(s.turn(1)), 'folded');
  assert.equal(more(s.turn(1))!.textContent, 'Show all of it');
  assert.equal(more(s.turn(1))!.getAttribute('aria-expanded'), 'false');
  assert.equal(more(s.turn(1))!.getAttribute('aria-controls'), text(s.turn(1)).id);
  // All of it is in the page: a screen reader reads it, and so does the browser's own search.
  assert.equal(text(s.turn(1)).textContent, lines(30));
  s.run(30);
  assert.equal(s.left(), 0, 'and the end is still in view');
  press(more(s.turn(1))!, { clientX: 50, clientY: 300 });
  assert.equal(fold(s.turn(1)), 'open');
  assert.equal(more(s.turn(1))!.textContent, 'Show less');
  assert.equal(more(s.turn(1))!.getAttribute('aria-expanded'), 'true');
});

test('12 lines are not a long answer, and 13 are; the consumer may say another number', () => {
  const s = stage([answer('a1', 12), answer('a2', 13)]);
  assert.deepEqual([fold(s.turn(0)), fold(s.turn(1))], [undefined, 'folded']);
  assert.equal(s.log.style.getPropertyValue('--pu-talk-lines'), '12');
  const t = stage([answer('a1', 4), answer('a2', 5)], { foldAt: 4 });
  assert.deepEqual([fold(t.turn(0)), fold(t.turn(1))], [undefined, 'folded']);
});

test('opened, it opens downwards, and the end does not pull the person away from it', () => {
  const s = stage([SHORT, answer('a1', 40)]);
  const top = s.y(text(s.turn(1)));
  press(more(s.turn(1))!, { clientX: 50, clientY: 300 });
  s.run(20);
  assert.equal(s.y(text(s.turn(1))), top);
  // Words that arrive now are under what is being read.
  s.give([SHORT, answer('a1', 40), answer('a2', 3, 'arriving')]);
  s.run(20);
  assert.equal(s.y(text(s.turn(1))), top);
  assert.ok(s.latest());
});

test('closed, its button stays under the pointer', () => {
  const s = stage([SHORT, answer('a1', 40), answer('a2', 30)]);
  act(() => s.scroll(-10_000));
  s.run(2);
  press(more(s.turn(1))!, { clientX: 50, clientY: 300 });
  s.run(2);
  act(() => s.scroll(650));
  s.run(2);
  const button = more(s.turn(1))!;
  const at = s.y(button);
  assert.ok(at > 100 && at < 500);
  mock.timers.tick(600);
  press(button, { clientX: 50, clientY: at });
  s.run(2);
  assert.ok(more(s.turn(1)) === button, 'the same button');
  assert.equal(fold(s.turn(1)), 'folded');
  assert.equal(s.y(button), at);
});

test('closed by the keyboard from the lines above it, its button comes into view with the focus', () => {
  const s = stage([...Array.from({ length: 12 }, (_, i) => answer(`s${i}`, 3)), answer('a1', 40), SHORT]);
  const button = more(s.turn(12))!;
  press(button, { clientX: 50, clientY: 300 });
  s.run(2);
  act(() => s.scroll(-200));
  s.run(2);
  act(() => button.focus());
  mock.timers.tick(600);
  assert.ok(s.y(button) > 500, 'it is under the view, with the lines of the answer in it');
  act(() => button.click());
  s.run(2);
  assert.equal(fold(s.turn(12)), 'folded');
  assert.ok(dom.document.activeElement === button);
  assert.ok(s.y(button) >= 100 && s.y(button) + 24 <= 500, `at ${s.y(button)}`);
});

test('the second press of a double press does not close what the first one opened', () => {
  const s = stage([SHORT, answer('a1', 40)]);
  press(more(s.turn(1))!, { clientX: 50, clientY: 300 });
  press(more(s.turn(1))!, { clientX: 51, clientY: 300 });
  assert.equal(fold(s.turn(1)), 'open');
});

test('done while its later lines are being read, away from the end, it is not folded under them', () => {
  const s = stage([SHORT, answer('a1', 60, 'arriving')]);
  act(() => s.scroll(-300));
  s.run(2);
  const top = s.y(text(s.turn(1)));
  s.give([SHORT, answer('a1', 60)]);
  s.run(2);
  assert.equal(fold(s.turn(1)), 'open');
  assert.equal(more(s.turn(1))!.textContent, 'Show less');
  assert.equal(s.y(text(s.turn(1))), top);
});

test('done far below what is being read, it folds, and nothing moves', () => {
  const s = stage([answer('a0', 12), answer('a9', 12), answer('a1', 60, 'arriving')]);
  act(() => s.scroll(-10_000));
  s.run(2);
  s.give([answer('a0', 12), answer('a9', 12), answer('a1', 60)]);
  s.run(2);
  assert.equal(fold(s.turn(2)), 'folded');
  assert.equal(s.top(), 0);
});

test('done while words of it are selected, it keeps them', () => {
  const s = stage([SHORT, answer('a1', 30, 'arriving')]);
  const word = text(s.turn(1)).querySelector('span')!.firstChild!;
  const range = dom.document.createRange();
  range.setStart(word, 0);
  range.setEnd(word, 40);
  dom.document.getSelection()!.addRange(range);
  s.give([SHORT, answer('a1', 30)]);
  assert.equal(fold(s.turn(1)), 'open');
});

test('a word found in what is folded opens it, and stays where the browser brought it', () => {
  const s = stage([SHORT, answer('a1', 40), answer('a2', 4)]);
  const el = text(s.turn(1));
  const first = el.firstElementChild!;
  // The browser's search scrolls what is cut to the word, and says so.
  el.scrollTop = 500;
  const at = s.y(first);
  fire(el, new dom.Event('scroll'));
  assert.equal(fold(s.turn(1)), 'open');
  assert.equal(el.scrollTop, 0);
  assert.equal(s.y(first), at);
  // Then nothing pulls them off it.
  s.give([SHORT, answer('a1', 40), answer('a2', 4), answer('a3', 3, 'arriving')]);
  s.run(20);
  assert.equal(s.y(first), at);
});

test('it is measured again where a line holds fewer words, and not before it can be seen', () => {
  const s = stage([answer('a1', 12), answer('a2', 3)]);
  assert.equal(fold(s.turn(0)), undefined);
  width = 240;
  s.view = 399;
  s.run(2);
  assert.equal(fold(s.turn(0)), 'folded', '15 lines at the new width');
  width = 300;
  s.view = 400;
  s.run(2);
  assert.equal(fold(s.turn(0)), undefined);
  assert.ok(!more(s.turn(0)));

  width = 0;
  const hidden = stage([answer('a1', 40), answer('a2', 3)]);
  assert.deepEqual([fold(hidden.turn(0)), fold(hidden.turn(1))], ['held', 'held']);
  assert.ok(!more(hidden.turn(0)));
  width = 300;
  hidden.view = 401;
  hidden.run(2);
  assert.deepEqual([fold(hidden.turn(0)), fold(hidden.turn(1))], ['folded', undefined]);
});

test('and once more when the page’s own font has come', async (t) => {
  let come = (): void => undefined;
  const had = Object.getOwnPropertyDescriptor(dom.document, 'fonts');
  Object.defineProperty(dom.document, 'fonts', { configurable: true, value: { status: 'loading', ready: new Promise<void>((done) => void (come = done)) } });
  t.after(() => (had ? Object.defineProperty(dom.document, 'fonts', had) : delete (dom.document as unknown as Record<string, unknown>)['fonts']));
  const s = stage([answer('a1', 12), answer('a2', 3)]);
  assert.equal(fold(s.turn(0)), undefined);
  font = 1.25;
  await act(async () => come());
  assert.deepEqual([fold(s.turn(0)), fold(s.turn(1))], ['folded', undefined], '15 lines in it, and 4');
});

test('begun again it is whole, and folds as any other when it is done', () => {
  const s = stage([SHORT, answer('a1', 30, 'failed')]);
  assert.equal(fold(s.turn(1)), 'folded');
  s.give([SHORT, answer('a1', 20, 'arriving')]);
  assert.equal(fold(s.turn(1)), undefined);
  assert.ok(!more(s.turn(1)));
  s.give([SHORT, answer('a1', 25)]);
  assert.equal(fold(s.turn(1)), 'folded');
});

test('a server draws a long answer whole, held at its lines, with nothing to press yet', () => {
  const html = renderToString(h(Talk, { turns: [answer('a1', 40)] }));
  assert.ok(html.includes(lines(40)));
  assert.ok(html.includes('data-fold="held"'));
  assert.ok(!html.includes('pu-talk__more'));
});
