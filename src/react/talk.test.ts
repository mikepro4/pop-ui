// The talk as a whole: it keeps to its end only while the person is there, a turn is drawn again only when it is another,
// each answer is heard once, and the keyboard keeps its place. The browser's side of a scroll is scroller.test-helper.ts.
import { dom, wheel } from './dom.test-helper.ts';
import { cleanup, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { attachedListeners, TouchProbe } from './listeners.test-helper.ts';
import { scrollerPage, type Scroller, type ScrollerOptions } from './scroller.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, createRef, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { Menu } from './menu.ts';
import { MessagesProvider } from './messages-provider.ts';
import { Select } from './select.ts';
import type { Turn, TurnOf } from './talk-model.ts';
import { Talk, type TalkProps } from './talk.ts';

useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
const undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo.splice(0).reverse()) fn();
  mock.timers.tick(10_000);
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
  dom.document.getSelection()?.removeAllRanges();
  mock.timers.reset();
});

const said = (id: string, text = 'Let the start breathe.'): Turn => ({ kind: 'said', id, text });
const answer = (id: string, text = 'The start is slower now.', more: Partial<TurnOf<'answer'>> = {}): TurnOf<'answer'> => ({ kind: 'answer', id, by: 'Ada', state: 'done', text, ...more });
const long = (id: string, state: TurnOf<'answer'>['state'] = 'done'): TurnOf<'answer'> => answer(id, 'word '.repeat(200).trim(), { state });
/** A few turns, taller together than the window onto them. */
const HISTORY: readonly Turn[] = [said('s1'), long('a1'), said('s2'), long('a2')];

type Stage = Scroller & { host: HTMLElement; log: HTMLElement; turns(): HTMLElement[]; give(turns: readonly Turn[], more?: Partial<TalkProps>): void; run(frames?: number): void; latest(): HTMLButtonElement | null; heard(): string };

/** A talk in a window of 400 px, laid out: a line of 20 px to every 40 letters, and 20 px between two turns. */
function stage(turns: readonly Turn[], more: Partial<TalkProps> = {}, browser: Partial<ScrollerOptions> = {}, wrap: (talk: ReactNode) => ReactNode = (all) => all): Stage {
  const heightOf = (el: Element): number => 20 + 20 * Math.ceil((el.querySelector('.pu-talk__text, .pu-talk__said')?.textContent ?? '').length / 40);
  const page = scrollerPage({ view: 400, heightOf, ...browser });
  const m = mount(wrap(h(Talk, { ...more, turns })));
  const log = m.host.querySelector<HTMLElement>('.pu-talk__log')!;
  const scroller = page.use(log, m.host.querySelector<HTMLElement>('.pu-talk__turns')!);
  undo.push(() => scroller.stop());
  const s = Object.assign(scroller, {
    host: m.host,
    log,
    turns: () => Array.from(m.host.querySelectorAll<HTMLElement>('.pu-talk__turn')),
    give: (now: readonly Turn[], others: Partial<TalkProps> = more) => m.render(wrap(h(Talk, { ...others, turns: now }))),
    run: (frames = 1) => act(() => scroller.frame(frames)),
    latest: () => m.host.querySelector<HTMLButtonElement>('.pu-talk__latest'),
    // The newest line: one said a moment ago may stand beside it still.
    heard: () => m.host.querySelector('.pu-talk > .pu-talk__heard')!.lastElementChild?.textContent ?? '',
  });
  s.run();
  s.written();
  s.painted.length = 0;
  return s;
}
/** Words arriving in the last answer, one with every third frame: 50 of them a second is one with every 1.25. */
function arrive(s: Stage, before: readonly Turn[], id: string, count: number, from = 0): void {
  for (let i = from + 1; i <= from + count; i += 1) {
    s.give([...before, answer(id, 'word '.repeat(i).trim(), { state: 'arriving' })]);
    s.run(3);
  }
}

test('it opens at its end, and keeps it in view while 50 words arrive', () => {
  const s = stage(HISTORY);
  assert.equal(s.left(), 0);
  assert.ok(s.top() > 400);
  arrive(s, HISTORY, 'a3', 50);
  assert.ok(s.painted.every((p) => p.left <= 40), 'the end is never more than 40 px below the window');
  s.run(20);
  assert.equal(s.left(), 0);
  assert.ok(!s.latest());
});

test('scrolled up, 50 words move nothing; Latest shows, goes down, and gives the keyboard to the list', () => {
  const s = stage(HISTORY);
  act(() => s.scroll(-200));
  s.run(2);
  const top = s.top();
  arrive(s, HISTORY, 'a3', 50);
  assert.equal(s.top(), top);
  assert.deepEqual(s.written(), []);
  const pill = s.latest()!;
  assert.equal(pill.textContent, 'Latest');
  act(() => pill.focus());
  press(pill, { clientX: 200, clientY: 380 });
  assert.ok(dom.document.activeElement === s.log);
  assert.ok(!s.latest());
  s.run(40);
  assert.equal(s.left(), 0);
  // And it follows again.
  arrive(s, HISTORY, 'a3', 20, 50);
  s.run(20);
  assert.equal(s.left(), 0);
});

test('pressed twice, Latest is pressed once: what comes up under the pointer as the list goes down is not', () => {
  const went: string[] = [];
  const s = stage(HISTORY, { onGoTo: (_id, change) => void went.push(change.id) });
  act(() => s.scroll(-200));
  s.run(2);
  s.give([...HISTORY, answer('a3', 'Done.', { changes: [{ id: 'c1', label: 'Slower title' }] })]);
  s.run(2);
  const at = { clientX: 200, clientY: 380 };
  press(s.latest()!, at);
  assert.ok(!s.latest());
  const change = s.host.querySelector<HTMLElement>('.pu-talk__change')!;
  press(change, at);
  assert.deepEqual(went, []);
  act(() => mock.timers.tick(600));
  press(change, at);
  assert.deepEqual(went, ['c1']);
});

test('away from the end with nothing new there is no Latest; it goes when the person comes down by themselves', () => {
  const s = stage(HISTORY);
  act(() => s.scroll(-200));
  s.run(2);
  assert.ok(!s.latest());
  // An older answer taken back and put back is nothing new at the end.
  s.give([HISTORY[0]!, { ...(HISTORY[1] as TurnOf<'answer'>), undone: true }, ...HISTORY.slice(2)]);
  s.run(2);
  assert.ok(!s.latest());
  s.give([...HISTORY, answer('a3')]);
  s.run(2);
  assert.ok(s.latest());
  act(() => s.scroll(400));
  s.run(2);
  assert.ok(!s.latest());
});

test('the person writes on while an answer still arrives: its words glide in at the end, and away from it they are something new', () => {
  const s = stage(HISTORY);
  const going = (count: number): Turn[] => [...HISTORY, answer('a3', 'word '.repeat(count).trim(), { state: 'arriving' }), said('s3'), answer('a4', '', { state: 'arriving' })];
  s.give(going(1));
  s.run(60);
  s.painted.length = 0;
  for (let i = 2; i <= 40; i += 1) {
    s.give(going(i));
    s.run(3);
  }
  // A line is 20 px: it is never all there in the frame that it came in.
  const steps = s.painted.map((p, i) => p.top - (s.painted[i - 1]?.top ?? p.top));
  assert.ok(Math.max(...steps) < 15, `the farthest step is ${Math.max(...steps)} px`);
  assert.ok(s.painted.every((p) => p.left <= 40));
  s.run(30);
  act(() => s.scroll(-300));
  s.run(2);
  const top = s.top();
  assert.ok(!s.latest());
  s.give(going(41));
  s.run(2);
  assert.ok(s.latest());
  assert.equal(s.top(), top);
});

test('the last answer is taken away while the person is away from the end: nothing came, and there is no Latest', () => {
  const s = stage([...HISTORY, said('s3', 'word '.repeat(150).trim()), answer('a3', 'word '.repeat(60).trim())]);
  act(() => s.scroll(-700));
  s.run(2);
  s.give([...HISTORY, said('s3', 'word '.repeat(150).trim())]);
  s.run(2);
  assert.ok(s.left() > 40);
  assert.ok(!s.latest());
});

test('a hand that goes up while words arrive is free at once, in the middle of them', () => {
  const s = stage(HISTORY);
  arrive(s, HISTORY, 'a3', 20);
  act(() => void wheel(s.log, { deltaY: -120 }));
  act(() => s.scroll(-120));
  s.run();
  const top = s.top();
  arrive(s, HISTORY, 'a3', 30, 20);
  assert.equal(s.top(), top);
  assert.ok(s.latest());
});

const menu = (): HTMLElement | null => dom.document.querySelector('.pu-menu');
/** A page that has menus of its own for what is in it. */
const registry = (talk: ReactNode): ReactNode =>
  h(ContextMenuProvider, { registry: defineMenus({ commands: { fit: { label: 'Fit', run: () => undefined } }, menus: { window: ['fit'] }, window: 'window' }), children: talk });

test('while the menu of a turn is open, the turn stands where it was pressed and the menu stays, however many words arrive; then the end comes back', () => {
  for (const wrap of [undefined, registry]) {
    const s = stage(HISTORY, {}, {}, wrap);
    // A line has just begun to glide in: the scroll of that is still to be heard.
    arrive(s, HISTORY, 'a3', 9);
    const turn = s.turns()[3]!;
    rightClick(turn, 120, 200);
    assert.ok(menu());
    const { top } = turn.getBoundingClientRect();
    s.written();
    arrive(s, HISTORY, 'a3', 60, 9);
    assert.ok(menu(), 'it is not taken from under the person');
    assert.deepEqual(s.written(), []);
    assert.equal(turn.getBoundingClientRect().top, top);
    typeKey(menu()!, 'Escape');
    assert.ok(!menu());
    s.run();
    assert.ok(s.left() <= 40);
    s.run(20);
    assert.equal(s.left(), 0);
    assert.ok(!s.latest());
    cleanup();
  }
});

test('the menu of a turn stays also while what stands above that turn grows, frame after frame: older turns, an answer that still arrives', () => {
  for (const anchors of [true, false]) {
    for (const wrap of [undefined, registry]) {
      // The person has written on while an answer arrives, and asks for the menu of what they wrote.
      const before = [...HISTORY, answer('a3', '', { state: 'arriving' }), said('s3')];
      const s = stage(before, {}, { anchors }, wrap);
      s.run(2);
      const mine = s.turns().at(-1)!;
      rightClick(mine, 120, mine.getBoundingClientRect().top + 5);
      assert.ok(menu());
      const { top } = mine.getBoundingClientRect();
      for (let i = 1; i <= 12; i += 1) {
        s.give([...Array.from({ length: i }, (_, k) => said(`o${i - k}`)), ...HISTORY, answer('a3', 'word '.repeat(i * 9).trim(), { state: 'arriving' }), said('s3')]);
        s.run();
        assert.ok(menu(), `after ${i} frames, ${anchors ? 'anchored' : 'not anchored'}`);
        assert.equal(mine.getBoundingClientRect().top, top);
      }
      typeKey(menu()!, 'Escape');
      s.run(20);
      assert.equal(s.left(), 0);
      cleanup();
    }
  }
});

test('who reads up while it is open closes it, and finds the talk where they left it: nothing pulls them down, and Latest says that more has come', () => {
  const s = stage(HISTORY);
  arrive(s, HISTORY, 'a3', 9);
  rightClick(s.turns()[3]!, 120, 200);
  arrive(s, HISTORY, 'a3', 60, 9);
  const from = s.top();
  act(() => {
    wheel(s.log, { deltaY: -120 });
    s.scroll(-60);
  });
  s.run(2);
  assert.ok(!menu());
  // The answer has ended: nothing more comes to tell of it.
  s.give([...HISTORY, answer('a3', 'word '.repeat(69).trim())]);
  s.run(20);
  assert.equal(s.top(), from - 60);
  assert.ok(s.latest());
});

test('a list open on a field in an answer holds the talk as well; what is open elsewhere holds nothing, and is left open by it', () => {
  const options = [{ value: '400', label: 'Regular' }, { value: '700', label: 'Bold' }];
  const field: Turn = { kind: 'custom', id: 'x', label: 'Weight', render: () => h(Select, { label: 'Weight', options, value: '400', onCommit: () => undefined }) };
  const before = [...HISTORY, field];
  const s = stage(before);
  const list = (): Element | null => dom.document.querySelector('[role="listbox"]');
  press(s.host.querySelector('.pu-select__field')!);
  s.written();
  arrive(s, before, 'a3', 40);
  assert.ok(list());
  assert.deepEqual(s.written(), []);
  typeKey(dom.document.activeElement!, 'Escape');
  s.run(20);
  assert.equal(s.left(), 0);

  const beside = mount(h(Menu, { label: 'File', items: [{ id: 'save', label: 'Save' }], trigger: h('button', { type: 'button' }, 'File') }));
  press(beside.host.querySelector('button')!);
  s.painted.length = 0;
  arrive(s, before, 'a3', 40, 40);
  assert.ok(menu());
  assert.ok(s.painted.every((p) => p.left <= 40));
  s.run(20);
  assert.equal(s.left(), 0);
  assert.ok(menu());
});

test('what the person says brings the end into view, wherever they were', () => {
  const s = stage(HISTORY);
  act(() => s.scroll(-500));
  s.run(2);
  s.give([...HISTORY, said('s3'), answer('a3', '', { state: 'arriving' })]);
  s.run(60);
  assert.equal(s.left(), 0);
  assert.ok(!s.latest());
});

test('a window that loses 200 px of its height keeps the end in view where it was, and moves nothing where it was not', () => {
  const s = stage(HISTORY);
  s.view = 200;
  s.run();
  assert.equal(s.painted.at(-1)!.left, 0);
  act(() => s.scroll(-300));
  s.run(2);
  const top = s.top();
  s.view = 120;
  s.run(2);
  assert.equal(s.top(), top);
});

test('another talk in its place opens at its end, at once', () => {
  const s = stage(HISTORY);
  act(() => s.scroll(-500));
  s.run(2);
  s.give([said('z1'), long('z2'), long('z3')]);
  s.run();
  assert.equal(s.painted.at(-1)!.left, 0);
  assert.ok(!s.latest());
});

test('older turns read back above leave what is read where it is, and are not news', () => {
  const s = stage(HISTORY);
  act(() => s.scroll(-300));
  s.run(2);
  const top = s.top();
  const turn = s.turns()[1]!;
  s.give([said('o1'), long('o2'), ...HISTORY]);
  s.run(2);
  // The very element, and as far as it was: what came above it is 40 + 520 px.
  assert.ok(s.turns()[3] === turn);
  assert.equal(s.top() - top, 40 + 520);
  assert.ok(!s.latest());
  assert.equal(s.heard(), '');
});

test('a turn whose object is the same is not drawn again, however many words arrive beside it', () => {
  let drawn = 0;
  const custom = (id: string): Turn => ({ kind: 'custom', id, label: 'Palette', render: () => ((drawn += 1), 'Five inks') });
  const before = [...Array.from({ length: 200 }, (_, i) => custom(`c${i}`)), answer('a1')];
  const s = stage(before);
  assert.equal(drawn, 200);
  const elements = s.turns();
  const wrote: MutationRecord[] = [];
  const watch = new dom.MutationObserver((records) => void wrote.push(...records));
  elements.forEach((turn) => watch.observe(turn, { childList: true, characterData: true, attributes: true, subtree: true }));
  // The answer that is no longer the last one is told so, and nothing else is.
  arrive(s, before, 'a2', 20);
  wrote.push(...watch.takeRecords());
  watch.disconnect();
  assert.equal(drawn, 200);
  assert.deepEqual(wrote.map((record) => [record.type, record.attributeName, (record.target as Element).getAttribute('data-kind')]), [['attributes', 'data-last', 'answer']]);
  assert.ok(s.turns().slice(0, 201).every((turn, i) => turn === elements[i]));
});

test('another handler, given with every drawing, draws no turn again, and is the one that is called', () => {
  let drawn = 0;
  const heard: string[] = [];
  const turns = [answer('a1', 'One', { undoable: true }), { kind: 'custom', id: 'c', label: 'Palette', render: () => ((drawn += 1), null) } as Turn];
  const s = stage(turns, { onUndo: (id) => heard.push(`first ${id}`) });
  s.give(turns, { onUndo: (id) => heard.push(`second ${id}`) });
  assert.equal(drawn, 1);
  press(Array.from(s.host.querySelectorAll('button')).find((b) => b.textContent === 'Undo this')!);
  assert.deepEqual(heard, ['second a1']);
});

// --------------------------------------------------------------------------------------------------- what is heard

test('an answer is heard once, whole, when it is done, and nothing of it before', () => {
  const s = stage(HISTORY);
  const region = s.host.querySelector('.pu-talk__heard')!;
  // (A status is read whole again at each change unless it says otherwise: with the line of a moment ago in it.)
  assert.deepEqual([region.getAttribute('role'), region.getAttribute('aria-live'), region.getAttribute('aria-atomic'), s.log.getAttribute('aria-live'), s.log.getAttribute('role')], ['status', 'polite', 'false', 'off', 'log']);
  assert.ok(!s.log.contains(region));
  assert.equal(s.heard(), '', 'what was here before is not news');
  const heard: string[] = [];
  const watch = new dom.MutationObserver(() => void heard.push(s.heard()));
  watch.observe(region, { childList: true, characterData: true, subtree: true });
  const flush = (): string[] => {
    const records = watch.takeRecords();
    if (records.length) heard.push(s.heard());
    return heard.splice(0);
  };
  for (let i = 1; i <= 50; i += 1) s.give([...HISTORY, answer('a3', 'word '.repeat(i).trim(), { state: 'arriving' })]);
  assert.deepEqual(flush(), []);
  assert.equal(s.log.getAttribute('aria-busy'), 'true');
  assert.ok(s.log.hasAttribute('data-arriving'));
  s.give([...HISTORY, answer('a3', 'It eases in.\n\nIts `glow` follows.', { changes: [{ id: 'c', label: 'Slower title' }] })]);
  assert.deepEqual(flush(), ['Ada said: It eases in. Its glow follows. 1 change.']);
  assert.equal(s.log.getAttribute('aria-busy'), null);
  assert.ok(!s.log.hasAttribute('data-arriving'));
  // Taken back later, it is not said again; and what was said is taken out of the page, or it would be read twice.
  s.give([...HISTORY, answer('a3', 'It eases in.', { undone: true })]);
  assert.deepEqual(flush(), []);
  act(() => mock.timers.tick(7001));
  assert.equal(s.heard(), '');
});

test('each end is heard: failed and stopped with their reason, work that became an answer, an answer that came whole', () => {
  const s = stage([said('s1'), answer('a1', 'The title', { state: 'arriving' })]);
  s.give([said('s1'), answer('a1', 'The title', { state: 'failed', reason: 'The picture was too large.', changes: [{ id: 'c', label: 'Slower title' }] })]);
  assert.equal(s.heard(), 'Ada said: The title. The picture was too large.', 'its words were cut short, and the reason is a sentence of its own');
  const one = [said('s1'), answer('a1', 'The title', { state: 'stopped' })];
  s.give(one);
  assert.equal(s.heard(), 'Ada said: The title. The picture was too large.', 'it had ended, and was heard');
  s.give([...one, { kind: 'steps', id: 'w', steps: [{ id: '1', label: 'Reads', state: 'now' }] }]);
  s.give([...one, answer('w', 'Done.')]);
  assert.equal(s.heard(), 'Ada said: Done.');
  s.give([...one, answer('w', 'Done.'), said('s2'), answer('a4', 'Whole at once.'), { kind: 'question', id: 'q', by: 'Helper', text: 'Which part?', replies: ['The title', 'The glow'] }]);
  assert.equal(s.heard(), 'Ada said: Whole at once. Helper said: Which part? The title, The glow');
  s.give([...one, { kind: 'choices', id: 'x', by: 'Ada', text: 'Two grounds.', note: 'Six were thrown away.', options: [] }, { kind: 'custom', id: 'y', label: 'Palette', render: () => 'Five inks' }]);
  assert.equal(s.heard(), 'Ada said: Two grounds. Six were thrown away. Palette');
});

test('failed or stopped with no reason given, it says that much', () => {
  const s = stage([said('s1'), answer('a1', 'The title', { state: 'arriving' }), answer('a2', '', { state: 'arriving' })]);
  s.give([said('s1'), answer('a1', 'The title', { state: 'stopped' }), answer('a2', '', { state: 'arriving' })]);
  assert.equal(s.heard(), 'Ada said: The title. Stopped before it was finished.');
  s.give([said('s1'), answer('a1', 'The title', { state: 'stopped' }), answer('a2', '', { state: 'failed' })]);
  assert.equal(s.heard(), 'Ada said: This answer could not be finished.');
});

test('the words of its blocks are heard apart, also of a consumer’s own drawing, and where the chat is folded away and the browser lays none of them out', () => {
  const blocks = h('div', null, h('h3', null, 'The title'), h('ul', null, h('li', null, 'eases ', h('b', null, 'in')), h('li', null, 'glows')), h('span', { 'aria-hidden': true }, '•'), h('p', null, 'Then it rests'));
  const s = stage([said('s1'), answer('a1', 'x', { state: 'arriving' })], { renderText: (text) => (text === 'x' ? 'x' : blocks) });
  s.give([said('s1'), answer('a1', 'Done')]);
  assert.equal(s.heard(), 'Ada said: The title eases in glows Then it rests');
  const t = stage([said('s1'), answer('a1', 'x', { state: 'arriving' })]);
  // As a browser has it for what is not drawn: the text of all of it, run together.
  Object.defineProperty(t.turns()[1]!.querySelector('.pu-talk__text')!, 'innerText', { configurable: true, get(this: HTMLElement) { return this.textContent; } });
  t.give([said('s1'), answer('a1', 'It eases in the title.\n\nThen it rests.')]);
  assert.equal(t.heard(), 'Ada said: It eases in the title. Then it rests.');
});

test('a talk that is opened, or another in its place, says nothing', () => {
  const s = stage([], { loading: true });
  s.give(HISTORY, {});
  assert.equal(s.heard(), '');
  s.give([said('z1'), answer('z2', 'Another talk.')]);
  assert.equal(s.heard(), '');
});

test('the words of the sentence are the consumer’s', () => {
  const words = { chat: { said: (name: string) => `${name} hat gesagt`, chat: 'Gespräch' } };
  const m = mount(h(MessagesProvider, { messages: words, children: h(Talk, { turns: [said('s1'), answer('a1', 'Ja', { state: 'arriving' })] }) }));
  m.render(h(MessagesProvider, { messages: words, children: h(Talk, { turns: [said('s1'), answer('a1', 'Ja')] }) }));
  assert.equal(m.find('.pu-talk__heard')!.textContent, 'Ada hat gesagt: Ja');
  assert.equal(m.find('.pu-talk__log')!.getAttribute('aria-label'), 'Gespräch');
});

// ---------------------------------------------------------------------------------------------------- the keyboard

test('the keys that scroll the list are not the page’s too; what is typed in a turn of the consumer’s is its own', () => {
  const s = stage([...HISTORY, { kind: 'custom', id: 'c', label: 'Rename', render: () => h('input', { type: 'text' }) }]);
  const heard: string[] = [];
  const hear = (event: Event): void => void heard.push((event as KeyboardEvent).key);
  dom.addEventListener('keydown', hear);
  undo.push(() => dom.removeEventListener('keydown', hear));
  for (const name of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home']) assert.equal(typeKey(s.log, name).defaultPrevented, false, 'the browser scrolls');
  assert.deepEqual(heard, []);
  // A key of the page's stays the page's, and so does one with a modifier.
  typeKey(s.log, 'k');
  typeKey(s.log, 'ArrowUp', { altKey: true });
  assert.deepEqual(heard.splice(0), ['k', 'ArrowUp']);
  const field = s.host.querySelector('input')!;
  assert.equal(typeKey(field, 'End').defaultPrevented, false);
  assert.deepEqual(heard.splice(0), ['End']);
});

test('nor are they where React’s root is the document itself, and the page listens on it too', () => {
  const s = stage(HISTORY);
  const heard: string[] = [];
  // (The root of this test is a box: what listens on that very box, once it is drawn, is the page.)
  s.host.addEventListener('keydown', (event) => heard.push((event as KeyboardEvent).key));
  for (const name of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'k']) typeKey(s.log, name);
  assert.deepEqual(heard, ['k']);
});

test('End goes to the latest, and follows it', () => {
  const s = stage(HISTORY);
  act(() => s.scroll(-500));
  s.run(2);
  assert.equal(typeKey(s.log, 'End').defaultPrevented, true);
  s.run(60);
  assert.equal(s.left(), 0);
  arrive(s, HISTORY, 'a3', 10);
  s.run(20);
  assert.equal(s.left(), 0);
});

test('what had the keyboard is gone: it goes to what is left of its turn, else to the turn in its place', () => {
  const turns = [said('s1'), answer('a1', 'One', { state: 'failed' }), said('s2'), said('s3')];
  const s = stage(turns, { onRetry: () => undefined, onBackTo: () => undefined });
  const button = (turn: number): HTMLButtonElement => s.turns()[turn]!.querySelector('button')!;
  const on = (): Element | null => dom.document.activeElement;
  act(() => button(1).focus());
  // Tried again: the answer arrives anew, and has nothing to press.
  s.give([turns[0]!, answer('a1', '', { state: 'arriving' }), ...turns.slice(2)]);
  assert.ok(on() === s.turns()[1]);
  act(() => button(2).focus());
  s.give([turns[0]!, turns[1]!, turns[3]!]);
  assert.ok(on() === s.turns()[2]);
  assert.equal(s.turns()[2]!.dataset['kind'], 'said');
  act(() => button(2).focus());
  s.give(turns.slice(0, 2));
  assert.ok(on() === s.turns()[1], 'nothing stands after it: the last before');
});

// ------------------------------------------------------------------------------------------- drawing, all of it

test('on its way it shows three still turns and says so; with turns here it keeps them', () => {
  const s = stage([], { loading: true });
  assert.equal(s.log.getAttribute('aria-busy'), 'true');
  assert.equal(s.host.querySelectorAll('.pu-talk__coming').length, 3);
  assert.deepEqual(Array.from(s.host.querySelectorAll('.pu-talk__coming')).map((turn) => turn.querySelectorAll('.pu-skeleton-line').length), [0, 2, 4]);
  assert.ok(Array.from(s.host.querySelectorAll('.pu-talk__coming')).every((turn) => turn.getAttribute('aria-hidden') === 'true'));
  s.give(HISTORY, { loading: true });
  assert.equal(s.turns().length, 4);
  assert.ok(!s.host.querySelector('.pu-talk__coming'));
  s.give(HISTORY, {});
  assert.equal(s.log.getAttribute('aria-busy'), null);
});

test('with no turns it is the consumer’s start, or nothing', () => {
  const m = mount(h(Talk, { turns: [], empty: h('p', { id: 'start' }, 'Nothing is said yet.') }));
  assert.ok(m.find('#start'));
  m.render(h(Talk, { turns: [said('s1')], empty: h('p', { id: 'start' }) }));
  assert.ok(!m.find('#start'));
  m.render(h(Talk, { turns: [] }));
  assert.equal(m.find('.pu-talk__turns')!.innerHTML, '');
});

test('the last answer is told from the others: its foot stands without a pointer', () => {
  const s = stage([answer('a1'), said('s1'), answer('a2'), said('s2')]);
  assert.deepEqual(s.turns().map((turn) => turn.hasAttribute('data-last')), [false, false, true, false]);
});

test('its list is the consumer’s to reach, its root theirs to draw, and its name theirs to give', () => {
  const ref = createRef<HTMLDivElement>();
  const m = mount(h(Talk, { turns: [answer('a1', 'One', { state: 'arriving' })], ref, label: 'About the opening', render: (props, { arriving }) => h('section', { ...props, 'data-busy': String(arriving) } as object) }));
  const root = m.find('section.pu-talk')!;
  assert.equal(root.getAttribute('data-busy'), 'true');
  assert.ok(ref.current === root.querySelector('.pu-talk__log'));
  assert.equal(ref.current!.getAttribute('aria-label'), 'About the opening');
  assert.equal(ref.current!.tabIndex, 0);
});

test('a server draws all of it, and the page takes it up as it stands', async () => {
  const turns: Turn[] = [
    said('s1'),
    answer('a1', 'Its `glow` follows.', { changes: [{ id: 'c', label: 'Slower title' }], undoable: true, took: '4 s', steps: [{ id: '1', label: 'Reads', state: 'done' }] }),
    { kind: 'question', id: 'q', by: 'Ada', text: 'Which?', replies: ['One', 'Two'] },
    { kind: 'choices', id: 'x', by: 'Ada', text: 'Two grounds.', options: [{ id: 'p', name: 'Warm', why: 'Closest to the title.', picture: null }] },
    { kind: 'jobs', id: 'j', by: 'Ada', text: 'A cut.', jobs: [{ id: 'j1', title: 'Square film', state: 'making', progress: 0.4 }] },
    { kind: 'steps', id: 'w', steps: [{ id: '1', label: 'Reads', state: 'now' }], startedAt: 0 },
    answer('a2', 'And', { state: 'arriving' }),
  ];
  const tree = (): ReactNode => h(Talk, { turns, onReply: () => undefined, onUndo: () => undefined, onBackTo: () => undefined });
  const html = renderToString(tree());
  assert.ok(html.includes('Its <!-- -->') || html.includes('Its </span>'));
  assert.equal((html.match(/<article/g) ?? []).length, 7);
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const problems: unknown[] = [];
  const { error } = console;
  console.error = (...args: unknown[]) => void problems.push(args);
  const first = host.querySelector('article');
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(host, tree(), { onRecoverableError: (problem) => void problems.push(problem) });
  });
  console.error = error;
  assert.deepEqual(problems.map(String), []);
  assert.ok(host.querySelector('article') === first);
  act(() => root.unmount());
  host.remove();
});

test('gone, it leaves nothing behind: no listener, no watcher', () => {
  mount(h(TouchProbe));
  const listeners = attachedListeners();
  undo.push(() => listeners.stop());
  const s = stage([...HISTORY, answer('a3', 'One', { state: 'arriving' })]);
  // At rest it listens to nothing of the page's, however many turns it has.
  assert.deepEqual(listeners.byType(), {});
  s.give([...HISTORY, answer('a3', 'One')]);
  act(() => s.scroll(-200));
  s.run(2);
  cleanup();
  assert.deepEqual(listeners.byType(), {});
  assert.equal(s.watching(), 0);
  // What was still to be taken out of the page again is not asked for.
  assert.doesNotThrow(() => mock.timers.tick(10_000));
});

// ----------------------------------------------------------------------------------- heard, whatever comes after it
const linesOf = (s: Stage): string[] => Array.from(s.host.querySelector('.pu-talk > .pu-talk__heard')!.children).map((line) => line.textContent ?? '');

test('what ends together, or a moment apart, is heard line by line: none takes the place of another, and each leaves by itself', () => {
  const going = (id: string): Turn => answer(id, 'One thing.', { state: 'arriving' });
  const s = stage([...HISTORY, going('n1'), going('n2')]);
  s.give([...HISTORY, answer('n1', 'One thing.'), going('n2')]);
  s.give([...HISTORY, answer('n1', 'One thing.'), going('n2'), { kind: 'question', id: 'q', by: 'Helper', text: 'Which part?', replies: ['The title'] }]);
  assert.deepEqual(linesOf(s), ['Ada said: One thing.', 'Helper said: Which part? The title']);
  act(() => mock.timers.tick(5000));
  s.give([...HISTORY, answer('n1', 'One thing.'), answer('n2', 'Another.'), { kind: 'question', id: 'q', by: 'Helper', text: 'Which part?', replies: ['The title'] }]);
  act(() => mock.timers.tick(6000));
  assert.deepEqual(linesOf(s), ['Ada said: Another.'], 'the timer of the first takes only the first');
  act(() => mock.timers.tick(1100));
  assert.deepEqual(linesOf(s), []);
});

test('turns taken away and brought back are not heard again; the id of one that left, used for other words, is', () => {
  const s = stage([...HISTORY, answer('n1', 'One thing.'), said('n2'), answer('n3', 'Another.')]);
  s.give(HISTORY);
  s.give([...HISTORY, answer('n1', 'One thing.'), said('n2'), answer('n3', 'Another.')]);
  assert.deepEqual(linesOf(s), []);
  s.give(HISTORY);
  s.give([...HISTORY, answer('n1', 'Something else.')]);
  assert.deepEqual(linesOf(s), ['Ada said: Something else.']);
});

test('while a window over the page keeps the talk out of hearing, the page’s own line says it: what ends together, in one', () => {
  for (const away of ['inert', 'aria-hidden']) {
    const going = (id: string): Turn => answer(id, 'One thing.', { state: 'arriving' });
    const s = stage([...HISTORY, going('n1'), going('n2')]);
    s.host.setAttribute(away, away === 'inert' ? '' : 'true');
    s.give([...HISTORY, answer('n1', 'One thing.'), going('n2')]);
    act(() => mock.timers.tick(60));
    s.give([...HISTORY, answer('n1', 'One thing.'), answer('n2', 'Another.')]);
    act(() => mock.timers.tick(200));
    assert.deepEqual(linesOf(s), []);
    assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')!.textContent, 'Ada said: One thing. Ada said: Another.', away);
    // Back in hearing, the talk says it itself.
    s.host.removeAttribute(away);
    s.give([...HISTORY, answer('n1', 'One thing.'), answer('n2', 'Another.'), answer('n3', 'A third.')]);
    assert.deepEqual(linesOf(s), ['Ada said: A third.']);
    cleanup();
    dom.document.querySelector('[data-pop-ui-announcer]')!.remove();
  }
});

test('a talk that is gone hears of no menu that opens on the page after it', () => {
  const s = stage(HISTORY);
  let asked = 0;
  s.log.contains = () => (asked++, false);
  s.give(HISTORY, { key: 'another' } as Partial<TalkProps>);
  assert.ok(!s.log.isConnected);
  asked = 0;
  rightClick(s.turns()[1]!, 120, 200);
  assert.ok(menu());
  assert.equal(asked, 0);
});
