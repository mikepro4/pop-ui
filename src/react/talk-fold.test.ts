// The fold of a long answer: measured when it is done, opened downwards, closed without a jump, never shut before a
// person's eyes nor on one who has something of it in hand, and opened by whatever finds a word in it.
import { dom, wheel } from './dom.test-helper.ts';
import { cleanup, fire, mount, press } from './render.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { scrollerPage, type Scroller, type ScrollerOptions } from './scroller.test-helper.ts';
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
function stage(turns: readonly Turn[], props: Partial<TalkProps> = {}, browser: Partial<ScrollerOptions> = {}) {
  const page = scrollerPage({ ...browser, view: 400, heightOf: (turn) => (fold(turn) === 'folded' || fold(turn) === 'held' ? Math.min(tall(text(turn)), (props.foldAt ?? 12) * LINE) : tall(text(turn))) + (more(turn) ? 30 : 0) + LINE });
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

test('30 lines are whole while they arrive, and stay so when they are done before the reader’s eyes', () => {
  const s = stage([SHORT, answer('a1', 1, 'arriving')]);
  for (const count of [5, 11, 13, 20, 30]) {
    s.give([SHORT, answer('a1', count, 'arriving')]);
    s.run(2);
    assert.equal(fold(s.turn(1)), undefined, `${count} lines, arriving`);
    assert.ok(!more(s.turn(1)));
  }
  s.run(30);
  const at = s.y(text(s.turn(1)));
  s.give([SHORT, answer('a1', 30)]);
  s.run(30);
  assert.equal(fold(s.turn(1)), 'open');
  assert.equal(more(s.turn(1))!.textContent, 'Show less');
  assert.equal(s.left(), 0, 'and the end is still in view');
  assert.equal(at - s.y(text(s.turn(1))), 30, 'its button has come under it, and is all that has');
  // Closed by the person, it is folded as any other.
  press(more(s.turn(1))!, { clientX: 50, clientY: 450 });
  assert.equal(fold(s.turn(1)), 'folded');
});

test('done while the reader is elsewhere it is held at 12 at once; Show all of it opens it, and it stays open', () => {
  const s = stage([answer('a0', 12), answer('a9', 12), answer('a1', 1, 'arriving')]);
  act(() => s.scroll(-10_000));
  s.run(2);
  s.give([answer('a0', 12), answer('a9', 12), answer('a1', 30)]);
  s.run(2);
  const long = s.turn(2);
  assert.equal(fold(long), 'folded');
  assert.equal(more(long)!.textContent, 'Show all of it');
  assert.equal(more(long)!.getAttribute('aria-expanded'), 'false');
  assert.equal(more(long)!.getAttribute('aria-controls'), text(long).id);
  // All of it is in the page: a screen reader reads it, and so does the browser's own search.
  assert.equal(text(long).textContent, lines(30));
  act(() => s.scroll(10_000));
  s.run(2);
  press(more(long)!, { clientX: 50, clientY: 300 });
  assert.equal(fold(long), 'open');
  assert.equal(more(long)!.textContent, 'Show less');
  assert.equal(more(long)!.getAttribute('aria-expanded'), 'true');
  // They have opened it: out of view it is as they left it.
  s.run(2);
  assert.equal(s.looking(), 0);
  act(() => s.scroll(-10_000));
  s.run(2);
  mock.timers.tick(500);
  s.run(2);
  assert.equal(fold(long), 'open');
});

test('one that was done in view folds once it has left it, at the end that is followed too: nothing in view moves, in any browser', () => {
  for (const anchors of [true, false]) {
    const s = stage([SHORT, answer('a1', 30, 'arriving')], {}, { anchors });
    s.give([SHORT, answer('a1', 30)]);
    s.run(30);
    assert.equal(s.looking(), 1);
    const next = (count: number): Turn[] => [SHORT, answer('a1', 30), answer('a2', count, 'arriving')];
    s.give(next(1));
    s.run(30);
    let y = s.y(s.turn(2));
    let farthest = 0;
    for (let count = 2; count <= 40; count += 1) {
      s.give(next(count));
      for (let i = 0; i < 4; i += 1) {
        s.run();
        // It was in view in the last frame, or it is folded now or in the next: never before.
        if (s.y(s.turn(1)) + s.turn(1).getBoundingClientRect().height > 100) assert.equal(fold(s.turn(1)), 'open');
        farthest = Math.max(farthest, Math.abs(s.y(s.turn(2)) - y));
        y = s.y(s.turn(2));
      }
    }
    assert.equal(fold(s.turn(1)), 'folded');
    assert.ok(farthest < 15, `in no frame does what is in view move more than the words that glide in: ${farthest} px`);
    assert.equal(s.looking(), 0, 'and nothing watches any more');
  }
});

test('done wholly above the reader it folds at once, and nothing moves: at the end, and away from it', () => {
  for (const anchors of [true, false]) {
    for (const up of [0, 200]) {
      const turns = (state: 'arriving' | 'done'): Turn[] => [SHORT, answer('a1', 40, state), answer('a2', 12), answer('a3', 12), answer('a4', 12)];
      const s = stage(turns('arriving'), {}, { anchors });
      act(() => s.scroll(-up));
      s.run(2);
      mock.timers.tick(500);
      const at = s.y(s.turn(3));
      assert.ok(s.y(s.turn(2)) < 500 && s.y(s.turn(1)) + s.turn(1).getBoundingClientRect().height < 100);
      s.give(turns('done'));
      s.run(3);
      assert.equal(fold(s.turn(1)), 'folded');
      assert.equal(s.y(s.turn(3)), at, `${anchors ? 'anchored' : 'not anchored'}, ${up} px up`);
      assert.equal(s.looking(), 0);
    }
  }
});

test('a scroll that takes it out of view is not written into: it folds when that has ended, unless it is in view again', () => {
  const after = [answer('a2', 12), answer('a3', 12)];
  const s = stage([SHORT, answer('a1', 30, 'arriving'), ...after]);
  act(() => s.scroll(-400));
  s.run(2);
  s.give([SHORT, answer('a1', 30), ...after]);
  s.run(2);
  mock.timers.tick(500);
  assert.equal(fold(s.turn(1)), 'open');
  const down = (by: number): void => {
    act(() => void wheel(s.log, { deltaY: by }));
    act(() => s.scroll(by));
    s.run();
  };
  s.written();
  down(230);
  down(60);
  assert.ok(s.y(s.turn(1)) + s.turn(1).getBoundingClientRect().height < 100, 'it is out of view');
  assert.equal(fold(s.turn(1)), 'open');
  assert.deepEqual(s.written(), []);
  // The hand goes back up before it has ended.
  const rest = (): void => {
    for (let i = 0; i < 5; i += 1) act(() => mock.timers.tick(160));
  };
  down(-90);
  rest();
  assert.equal(fold(s.turn(1)), 'open');
  down(90);
  const at = s.y(s.turn(3));
  rest();
  s.run(2);
  assert.equal(fold(s.turn(1)), 'folded');
  assert.equal(s.y(s.turn(3)), at);
});

test('it is not folded over words of it that are selected, nor over a link of it that has the focus, nor because the whole chat is folded away', () => {
  const next = [answer('a2', 12), answer('a3', 12)];
  const begin = (): ReturnType<typeof stage> => {
    const s = stage([SHORT, answer('a1', 30, 'arriving')], { renderText: (words) => h('p', null, h('a', { href: '#a' }, 'A link '), words) });
    s.give([SHORT, answer('a1', 30)]);
    s.run(30);
    mock.timers.tick(500);
    assert.equal(fold(s.turn(1)), 'open');
    return s;
  };
  const away = (s: ReturnType<typeof stage>): void => {
    s.give([SHORT, answer('a1', 30), ...next]);
    s.run(80);
    mock.timers.tick(500);
    s.run(2);
    assert.ok(s.y(s.turn(1)) + s.turn(1).getBoundingClientRect().height < 100, 'it is out of view');
  };
  const picked = begin();
  dom.document.getSelection()!.selectAllChildren(text(picked.turn(1)).querySelector('p')!);
  away(picked);
  assert.equal(fold(picked.turn(1)), 'open');
  // Let go of, it folds the next time that it leaves.
  dom.document.getSelection()!.removeAllRanges();
  for (const by of [-300, 300]) {
    act(() => picked.scroll(by));
    picked.run(2);
    act(() => mock.timers.tick(500));
  }
  assert.equal(fold(picked.turn(1)), 'folded');

  const linked = begin();
  act(() => text(linked.turn(1)).querySelector('a')!.focus());
  away(linked);
  assert.equal(fold(linked.turn(1)), 'open');
  act(() => (dom.document.activeElement as HTMLElement).blur());

  const hidden = begin();
  hidden.view = 0;
  hidden.run(3);
  mock.timers.tick(500);
  hidden.view = 400;
  hidden.run(3);
  assert.equal(fold(hidden.turn(1)), 'open');
  assert.equal(hidden.left(), 0);
});

test('nor over words of it that a selection only runs through, from the turn above it to the one below', () => {
  const s = stage([SHORT, answer('a1', 30, 'arriving'), answer('a2', 3)]);
  s.give([SHORT, answer('a1', 30), answer('a2', 3)]);
  s.run(30);
  mock.timers.tick(500);
  assert.equal(fold(s.turn(1)), 'open');
  const range = dom.document.createRange();
  range.setStart(text(s.turn(0)), 0);
  range.setEnd(text(s.turn(2)), 1);
  dom.document.getSelection()!.addRange(range);
  s.give([SHORT, answer('a1', 30), answer('a2', 3), answer('a3', 12), answer('a4', 12)]);
  act(() => s.scroll(10_000));
  s.run(2);
  act(() => mock.timers.tick(500));
  s.run(2);
  assert.ok(s.y(s.turn(1)) + s.turn(1).getBoundingClientRect().height < 100, 'it is out of view');
  assert.equal(fold(s.turn(1)), 'open');
});

test('done with nothing of it in view but its foot, it is not folded there either', () => {
  const after = [answer('a2', 12), answer('a3', 12)];
  const s = stage([SHORT, answer('a1', 30, 'arriving'), ...after]);
  const foot = (): number => s.y(s.turn(1)) + s.turn(1).getBoundingClientRect().height;
  act(() => s.scroll(foot() - 110));
  s.run(2);
  mock.timers.tick(500);
  assert.equal(foot(), 110);
  assert.ok(text(s.turn(1)).getBoundingClientRect().bottom < 100, 'its words are out of view');
  s.give([SHORT, answer('a1', 30), ...after]);
  s.run(2);
  assert.equal(fold(s.turn(1)), 'open');
});

test('taken away while it waits for a scroll to end, it is left alone', () => {
  const after = [answer('a2', 12), answer('a3', 12)];
  const s = stage([SHORT, answer('a1', 30, 'arriving'), ...after]);
  act(() => s.scroll(-400));
  s.run(2);
  s.give([SHORT, answer('a1', 30), ...after]);
  s.run(2);
  mock.timers.tick(500);
  act(() => void wheel(s.log, { deltaY: 290 }));
  act(() => s.scroll(290));
  s.run();
  assert.ok(s.y(s.turn(1)) + s.turn(1).getBoundingClientRect().height < 100, 'it is out of view');
  assert.equal(fold(s.turn(1)), 'open');
  s.give([SHORT, ...after]);
  s.run();
  // (What a timer throws, its clock throws.)
  for (let i = 0; i < 5; i += 1) act(() => mock.timers.tick(160));
  s.run(2);
  assert.equal(s.looking(), 0);
});

test('one observer looks after all that wait, and a browser that has none leaves them open', () => {
  const s = stage([answer('a1', 14, 'arriving'), answer('a2', 14, 'arriving'), answer('a3', 14, 'arriving')], { foldAt: 6 });
  act(() => s.scroll(-250));
  s.run(2);
  s.give([answer('a1', 14), answer('a2', 14), answer('a3', 14, 'arriving')]);
  s.run(2);
  assert.deepEqual([fold(s.turn(0)), fold(s.turn(1))], ['open', 'open']);
  assert.equal(s.looking(), 1);
  // One is taken away, and one begins again.
  s.give([answer('a1', 14, 'arriving'), answer('a3', 14, 'arriving')]);
  s.run(2);
  assert.equal(s.looking(), 0);
  s.give([answer('a1', 14), answer('a3', 14, 'arriving')]);
  s.run(2);
  assert.equal(s.looking(), 1);
  cleanup();
  assert.equal(s.looking(), 0);

  const t = stage([SHORT, answer('a1', 30, 'arriving')]);
  Object.defineProperty(dom, 'IntersectionObserver', { configurable: true, writable: true, value: undefined });
  t.give([SHORT, answer('a1', 30)]);
  t.give([SHORT, answer('a1', 30), answer('a2', 12), answer('a3', 12)]);
  t.run(60);
  assert.equal(fold(t.turn(1)), 'open');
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

test('done out of view while words of it are selected, it keeps them', () => {
  const s = stage([SHORT, answer('a1', 30, 'arriving'), answer('a2', 12), answer('a3', 12)]);
  assert.ok(s.y(s.turn(2)) < 100);
  const word = text(s.turn(1)).querySelector('span')!.firstChild!;
  const range = dom.document.createRange();
  range.setStart(word, 0);
  range.setEnd(word, 40);
  dom.document.getSelection()!.addRange(range);
  s.give([SHORT, answer('a1', 30), answer('a2', 12), answer('a3', 12)]);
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

test('it is measured again where a line holds fewer words, and not before it can be seen; one in view is not shut for that', () => {
  const s = stage([answer('a1', 12), answer('a2', 12), answer('a3', 12)]);
  assert.equal(fold(s.turn(0)), undefined);
  width = 240;
  s.view = 399;
  s.run(2);
  assert.deepEqual([0, 1, 2].map((i) => fold(s.turn(i))), ['folded', 'open', 'open'], '15 lines at the new width');
  assert.equal(s.left(), 0);
  width = 300;
  s.view = 400;
  s.run(2);
  assert.deepEqual([0, 1, 2].map((i) => fold(s.turn(i))), [undefined, undefined, undefined]);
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
  assert.deepEqual([fold(s.turn(0)), fold(s.turn(1))], ['open', undefined], '15 lines in it, and 4');
});

test('begun again it is whole, and as any other when it is done', () => {
  const s = stage([SHORT, answer('a1', 30, 'failed')]);
  assert.equal(fold(s.turn(1)), 'folded');
  s.give([SHORT, answer('a1', 20, 'arriving')]);
  assert.equal(fold(s.turn(1)), undefined);
  assert.ok(!more(s.turn(1)));
  s.give([SHORT, answer('a1', 25)]);
  assert.equal(fold(s.turn(1)), 'open', 'before the reader’s eyes');
});

test('a server draws a long answer whole, held at its lines, with nothing to press yet', () => {
  const html = renderToString(h(Talk, { turns: [answer('a1', 40)] }));
  assert.ok(html.includes(lines(40)));
  assert.ok(html.includes('data-fold="held"'));
  assert.ok(!html.includes('pu-talk__more'));
});
