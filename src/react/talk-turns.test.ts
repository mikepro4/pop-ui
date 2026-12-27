// The turns of a talk: each kind and state as it is drawn, every press told once with the turn's id, no control with
// nobody to tell, and what a page may give that is not quite a turn.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, moveOnto, placeAt, press, rightClick, typeKey } from './render.test-helper.ts';
import { afterEach, beforeEach, mock, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type JSX } from 'react';
import { CHAT_MESSAGES } from './chat-messages.ts';
import type { Turn, TurnOf } from './talk-model.ts';
import { Talk, type TalkProps } from './talk.ts';

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  cleanup();
  mock.timers.tick(5000);
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
  dom.document.getSelection()?.removeAllRanges();
  mock.timers.reset();
});

const said = (more: Partial<TurnOf<'said'>> = {}): Turn => ({ kind: 'said', id: 's1', text: 'Let the start breathe.', ...more });
const answer = (more: Partial<TurnOf<'answer'>> = {}): TurnOf<'answer'> => ({ kind: 'answer', id: 'a1', by: 'Ada', state: 'done', text: 'The first cut lasts a second longer now.', ...more });
const CHANGES = [
  { id: 'c1', label: 'Slower title', where: 'Scene 1' },
  { id: 'c2', label: 'Softer glow' },
];
const PICTURES = [
  { id: 'p1', name: 'Warm', why: 'Closest to the title.' },
  { id: 'p2', name: 'Cool', why: 'Lets the glow lead.' },
].map((option) => ({ ...option, picture: h('i') }));

/** A talk of these turns: its articles, and every handler heard by name and with what it was told. */
function talk(turns: readonly (Turn | null)[], more: Partial<TalkProps> = {}) {
  const heard: string[] = [];
  const told =
    (name: string) =>
    (...args: unknown[]): void =>
      void heard.push([name, ...args.map((arg) => (typeof arg === 'object' && arg ? (arg as { id: string }).id : String(arg)))].join(' '));
  const ways = Object.fromEntries(
    (['onBackTo', 'onUndo', 'onRedo', 'onRetry', 'onGoOn', 'onReply', 'onGoTo', 'onStop', 'onPreview', 'onKeep', 'onUnkeep', 'onRefer', 'onJobStop', 'onJobAction', 'onCopy'] as const).map((name) => [name, told(name)]),
  ) as Partial<TalkProps>;
  const props = (now: readonly (Turn | null)[]): TalkProps => ({ ...ways, turns: now as readonly Turn[], ...more });
  const m = mount(h(Talk, props(turns)));
  const articles = (): HTMLElement[] => Array.from(m.host.querySelectorAll<HTMLElement>('.pu-talk__turn'));
  const button = (name: string): HTMLButtonElement => {
    const found = Array.from(m.host.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name);
    assert.ok(found, `a button named “${name}”`);
    return found;
  };
  const names = (): string[] => Array.from(m.host.querySelectorAll('button')).map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
  const taken = (): string[] => heard.splice(0);
  return { ...m, articles, button, names, taken, give: (now: readonly Turn[]) => m.render(h(Talk, props(now))) };
}

test('every turn is an article with its kind, its state, and whose it is', () => {
  const t = talk([
    said(),
    { kind: 'steps', id: 't2', steps: [{ id: '1', label: 'Reads the scene', state: 'now' }], title: 'Looking' },
    { kind: 'question', id: 't3', by: 'Ada', text: 'Which one?', replies: ['The first', 'The second'] },
    { kind: 'choices', id: 't4', by: 'Ada', text: 'Two grounds.', options: PICTURES, kept: 'p1' },
    { kind: 'jobs', id: 't5', by: 'Ada', text: 'Two cuts.', jobs: [{ id: 'j', title: 'Square film', state: 'done' }] },
    { kind: 'custom', id: 't6', label: 'Palette', render: () => h('b', null, 'Five inks') },
    answer({ id: 't7', by: 'Helper', state: 'failed', text: '' }),
    answer({ id: 't8', state: 'arriving', text: 'The' }),
  ]);
  assert.deepEqual(
    t.articles().map((turn) => [turn.dataset['kind'], turn.dataset['state'], turn.getAttribute('aria-label')]),
    [
      ['said', 'done', 'You said'],
      ['steps', 'working', 'Looking'],
      ['question', 'asked', 'Ada said'],
      ['choices', 'kept', 'Ada said'],
      ['jobs', 'done', 'Ada said'],
      ['custom', 'done', 'Palette'],
      ['answer', 'failed', 'Helper said'],
      ['answer', 'arriving', 'Ada is answering'],
    ],
  );
  assert.ok(t.articles().every((turn) => turn.localName === 'article'));
  assert.equal(t.articles()[1]!.querySelector('.pu-steps__title')!.textContent, 'Looking');
  assert.equal(t.articles()[3]!.querySelectorAll('.pu-restoptions__option').length, 2);
  assert.equal(t.articles()[4]!.querySelectorAll('.pu-jobs__row').length, 1);
  assert.equal(t.articles()[5]!.textContent, 'Five inks');
});

test('what the person said, with what went with it, and the way back to it', () => {
  const t = talk([said({ attachments: [{ id: '1', label: 'Still.png', thumb: h('i') }, { id: '2', label: 'Title', icon: h('b') }, { id: '3', label: 'Plain' }] })]);
  const [turn] = t.articles();
  assert.equal(turn!.querySelector('.pu-talk__said')!.textContent, 'Let the start breathe.');
  const list = turn!.querySelector('.pu-talk__went')!;
  assert.equal(list.getAttribute('aria-label'), 'Attached');
  assert.deepEqual(Array.from(list.children).map((thing) => thing.textContent), ['Still.png', 'Title', 'Plain']);
  assert.deepEqual(Array.from(list.children).map((thing) => [Boolean(thing.querySelector('.pu-talk__thumb')), Boolean(thing.querySelector('.pu-talk__icon'))]), [[true, false], [false, true], [false, false]]);
  press(t.button('Back to here'));
  assert.deepEqual(t.taken(), ['onBackTo s1']);
  // Nothing but what went with it is a message too.
  t.give([said({ text: ' ', attachments: [{ id: '1', label: 'Still.png' }] })]);
  assert.equal(t.articles().length, 1);
  assert.ok(!t.find('.pu-talk__said'));
});

test('an answer that is done: its changes, one Undo for all of them, and a foot', () => {
  const t = talk([answer({ changes: CHANGES, undoable: true, took: '19 s', foot: '2 credits', steps: [{ id: '1', label: 'Reads', state: 'done' }, { id: '2', label: 'Writes', state: 'done' }] })]);
  assert.deepEqual(t.names(), ['Slower title, Scene 1: go to it', 'Softer glow: go to it', 'Undo this', 'Copy', '2 steps']);
  assert.equal(t.find('.pu-talk__undo span')!.textContent, '2 changes, one step');
  assert.equal(t.find('.pu-talk__meta')!.textContent, '19 s2 credits');
  press(t.button('Softer glow: go to it'));
  press(t.button('Undo this'), { clientX: 40, clientY: 40 });
  assert.deepEqual(t.taken(), ['onGoTo a1 c2', 'onUndo a1']);
  // Nothing changes without new turns.
  assert.equal(t.button('Undo this').textContent, 'Undo this');
});

test('an answer that ends without words has no empty line of them, and its foot stays: what it did is all there is of it', () => {
  const steps = [{ id: '1', label: 'Reads', state: 'done' as const }];
  const t = talk([answer({ text: ' ', steps, took: '19 s' }), said(), answer({ id: 'a2', steps }), said({ id: 's2' })]);
  const [mute, , wordy] = t.articles();
  assert.deepEqual([mute, wordy].map((turn) => [Boolean(turn!.querySelector('.pu-talk__text')), turn!.querySelector('.pu-talk__foot')!.hasAttribute('data-stays')]), [[false, true], [true, false]]);
  assert.deepEqual(Array.from(mute!.querySelectorAll('button')).map((button) => button.textContent), ['1 step'], 'and nothing to copy');
  // While it is on its way, the dot stands where its words would begin.
  t.give([answer({ text: '', state: 'arriving' })]);
  assert.ok(t.find('.pu-talk__text'));
  t.give([answer({ text: '', state: 'failed', steps, reason: 'The server is away.' })]);
  assert.deepEqual(Array.from(t.articles()[0]!.children).map((part) => part.className), ['pu-talk__end', 'pu-talk__foot']);
});

test('taken back, the same button puts it back, and keeps the keyboard; the second press of a double press does nothing', () => {
  const done = answer({ changes: CHANGES, undoable: true });
  const t = talk([done]);
  const button = t.button('Undo this');
  act(() => button.focus());
  press(button, { clientX: 40, clientY: 40 });
  t.give([{ ...done, undone: true }]);
  assert.ok(t.button('Redo this') === button);
  assert.ok(dom.document.activeElement === button);
  assert.equal(t.find('.pu-talk__undo span')!.textContent, 'Taken back');
  assert.ok(t.find('.pu-talk__changes')!.hasAttribute('data-undone'));
  press(button, { clientX: 41, clientY: 40 });
  assert.deepEqual(t.taken(), ['onUndo a1']);
  mock.timers.tick(600);
  press(button, { clientX: 41, clientY: 40 });
  assert.deepEqual(t.taken(), ['onRedo a1']);
});

test('↵ held on a button of a turn presses it once', () => {
  const done = answer({ undoable: true });
  const t = talk([done]);
  const button = t.button('Undo this');
  act(() => button.focus());
  const again = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', repeat: true });
  assert.equal(typeKey(button, 'Enter').defaultPrevented, false);
  act(() => void button.dispatchEvent(again));
  assert.equal(again.defaultPrevented, true);
  act(() => key(button, 'keyup', 'Enter'));
});

test('↵ and Space on a change or a reply are that button’s, and no shortcut of the page as well', (c) => {
  const t = talk([answer({ changes: CHANGES }), { kind: 'question', id: 'q1', by: 'Ada', text: 'Which?', replies: ['The title', 'The light'] }]);
  const page: string[] = [];
  const hear = (event: Event): void => void page.push(`${event.type} ${(event as KeyboardEvent).key}`);
  for (const type of ['keydown', 'keyup']) dom.addEventListener(type, hear);
  c.after(() => ['keydown', 'keyup'].forEach((type) => dom.removeEventListener(type, hear)));
  const both = (button: Element, name: string): void => {
    typeKey(button, name);
    act(() => key(button, 'keyup', name));
  };
  for (const at of ['.pu-talk__change', '.pu-talk__reply']) for (const name of [' ', 'Enter']) both(t.find(at)!, name);
  assert.deepEqual(page, []);
  both(t.find('.pu-talk__change')!, 'k');
  assert.deepEqual(page, ['keydown k', 'keyup k']);
});

test('failed or stopped, an answer ends in its place: why, the way on, and what was done taken back', () => {
  const t = talk([
    answer({ state: 'failed', reason: 'The picture was too large. What was done stays.', undoable: true, changes: CHANGES }),
    answer({ id: 'a2', state: 'stopped', undoable: true, undone: true }),
    answer({ id: 'a3', state: 'failed', text: '' }),
  ]);
  const ends = t.all('.pu-talk__end');
  assert.deepEqual(ends.map((end) => end.querySelector('.pu-talk__reason')!.textContent), ['The picture was too large. What was done stays.', CHAT_MESSAGES.ended.stopped, CHAT_MESSAGES.ended.failed]);
  assert.deepEqual(ends.map((end) => Array.from(end.querySelectorAll('button')).map((b) => b.textContent)), [['Try again', 'Undo what was done'], ['Go on', 'Redo this'], ['Try again']]);
  ends.forEach((end, i) => end.querySelectorAll('button').forEach((b, n) => press(b, { clientX: 100 * i + 30 * n + 20, clientY: 9 })));
  assert.deepEqual(t.taken(), ['onRetry a1', 'onUndo a1', 'onGoOn a2', 'onRedo a2', 'onRetry a3']);
  // The line of an answer that is done is not theirs.
  assert.ok(!t.find('.pu-talk__undo'));
});

test('while it arrives an answer is its words and nothing else', () => {
  const t = talk([answer({ state: 'arriving', text: '', changes: CHANGES, undoable: true, took: '3 s', steps: [{ id: '1', label: 'Reads', state: 'done' }] })]);
  assert.equal(t.articles()[0]!.innerHTML, '<div id="' + t.find('.pu-talk__text')!.id + '" class="pu-talk__text"></div>');
  assert.deepEqual(t.names(), []);
});

test('a question: a press or ↵ gives a reply once; answered, the one that was given is marked and none can be pressed', () => {
  const asked: Turn = { kind: 'question', id: 'q1', by: 'Ada', text: 'Which part?', replies: ['The title', '', 'The glow'] };
  const t = talk([asked]);
  assert.deepEqual(t.names(), ['1The title', '2The glow']);
  assert.equal(t.find('.pu-talk__hint')!.textContent, 'Or type your own answer.');
  const [first, second] = t.all<HTMLButtonElement>('button');
  press(second!, { clientX: 50, clientY: 50 });
  press(second!, { clientX: 50, clientY: 51 });
  assert.deepEqual(t.taken(), ['onReply q1 The glow']);
  act(() => second!.focus());
  t.give([{ ...asked, answered: 'The glow' } as Turn]);
  assert.equal(t.all('button').length, 0);
  assert.ok(!t.find('.pu-talk__hint'));
  assert.deepEqual(t.all('.pu-talk__reply').map((reply) => [reply.textContent, reply.hasAttribute('data-given')]), [['1The title', false], ['2The glow, your answer', true]]);
  assert.equal(t.articles()[0]!.dataset['state'], 'answered');
  // The reply that had the keyboard is a button no more: the question has it.
  assert.ok(dom.document.activeElement === t.articles()[0]);
  assert.ok(!first!.isConnected);
  // Answered in their own words, none of them was given.
  t.give([{ ...asked, answered: 'Neither' } as Turn]);
  assert.ok(!t.find('[data-given]'));
});

test('choices, jobs and steps are told with their turn’s id', () => {
  const t = talk([
    { kind: 'choices', id: 'x1', by: 'Ada', text: 'Two grounds.', note: 'Six more were thrown away.', options: PICTURES },
    { kind: 'jobs', id: 'x2', by: 'Ada', text: 'Two cuts.', jobs: [{ id: 'j1', title: 'Square film', state: 'making' }, { id: 'j2', title: 'Tall film', state: 'failed', action: 'Try again' }] },
    { kind: 'steps', id: 'x3', steps: [{ id: '1', label: 'Reads', state: 'now' }] },
  ]);
  // The words are the talk's, the options' group is named by them, and they are read once.
  assert.equal(t.articles()[0]!.querySelector('.pu-talk__text')!.textContent, 'Two grounds.');
  assert.ok(!t.find('.pu-choice__text'));
  assert.equal(t.find('.pu-choice__note')!.textContent, 'Six more were thrown away.');
  assert.equal(t.find('.pu-restoptions')!.getAttribute('aria-label'), 'Two grounds.');
  assert.equal(t.find('.pu-jobs')!.getAttribute('aria-label'), 'Two cuts.');
  const option = t.find('[data-option="p2"]')!;
  moveOnto(option);
  press(option, { clientX: 10, clientY: 10 });
  press(t.button('Stop Square film'), { clientX: 90, clientY: 90 });
  press(t.button('Try again, Tall film'), { clientX: 90, clientY: 140 });
  press(t.button('Stop'), { clientX: 90, clientY: 190 });
  assert.deepEqual(t.taken(), ['onPreview x1 p2', 'onKeep x1 p2', 'onJobStop x2 j1', 'onJobAction x2 j2', 'onStop x3']);
});

test('a preview is taken back when its turn is taken away', () => {
  const t = talk([said(), { kind: 'choices', id: 'x1', by: 'Ada', text: 'Two grounds.', options: PICTURES }]);
  moveOnto(t.find('[data-option="p1"]')!);
  assert.deepEqual(t.taken(), ['onPreview x1 p1']);
  t.give([said()]);
  assert.deepEqual(t.taken(), ['onPreview x1 null']);
});

test('with nobody to tell there is nothing to press', () => {
  const none = Object.fromEntries(['onBackTo', 'onUndo', 'onRedo', 'onRetry', 'onGoOn', 'onReply', 'onGoTo', 'onStop', 'onUnkeep', 'onRefer', 'onJobStop', 'onJobAction'].map((name) => [name, undefined])) as Partial<TalkProps>;
  const t = talk(
    [
      said(),
      answer({ changes: CHANGES, undoable: true }),
      answer({ id: 'a2', undoable: true, undone: true }),
      answer({ id: 'a3', state: 'failed', undoable: true }),
      { kind: 'question', id: 'q', by: 'Ada', text: 'Which?', replies: ['One'] },
      { kind: 'jobs', id: 'j', by: 'Ada', text: '', jobs: [{ id: 'j1', title: 'Cut', state: 'making', action: 'Show' }] },
      { kind: 'steps', id: 'w', steps: [] },
    ],
    none,
  );
  assert.deepEqual(t.names(), ['Copy', 'Copy', 'Copy']);
  // What it says is there all the same.
  assert.deepEqual(t.all('.pu-talk__change').map((line) => line.textContent), ['Slower titleScene 1', 'Softer glow']);
  assert.equal(t.find('.pu-talk__reply')!.textContent, '1One');
  assert.ok(!t.find('.pu-talk__hint'));
  assert.ok(!t.find('.pu-talk__acts'));
});

test('a turn that is not quite one is drawn soberly or left out, and the others stand', () => {
  const t = talk([
    null,
    { kind: 'from a later version', id: 'x', text: 'Unknown' } as unknown as Turn,
    said({ text: '   ' }),
    answer({ text: '\n\n' }),
    answer({ id: 'a2', text: 'Two of one id.', changes: [{ id: 'c', label: '' }, { id: 'c', label: 'Slower' }, { id: 'c', label: 'Softer' }] }),
    answer({ id: 'a2', text: 'And its twin.' }),
    { kind: 'answer', id: 'a3', by: 'Ada', state: 'arriving' } as unknown as Turn,
    { kind: 'question', id: 'q', by: 'Ada', text: '', replies: [] },
    { kind: 'choices', id: 'c', by: 'Ada', text: '', options: [] },
    { kind: 'jobs', id: 'j', by: 'Ada', text: '', jobs: [] },
    said({ id: 's2', text: 'The last.' }),
  ]);
  assert.deepEqual(t.articles().map((turn) => turn.querySelector('.pu-talk__text, .pu-talk__said')!.textContent), ['Two of one id.', 'And its twin.', '', 'The last.']);
  assert.equal(t.all('.pu-talk__change').length, 2);
});

test('a server may leave out a list that is empty: each kind without its own is its words, has a menu and is heard; so may it a talk’s turns', () => {
  const bare = [
    { kind: 'question', id: 'q', by: 'Ada', text: 'Shall I go on?' },
    { kind: 'choices', id: 'c', by: 'Ada', text: 'None of them came out well.' },
    { kind: 'jobs', id: 'j', by: 'Ada', text: 'Nothing is being made.' },
    { kind: 'steps', id: 'w', title: 'Looking' },
  ] as unknown as Turn[];
  const t = talk([said()]);
  t.give([said(), ...bare]);
  assert.deepEqual(t.articles().slice(1).map((turn) => turn.textContent), ['Shall I go on?', 'None of them came out well.', 'Nothing is being made.', 'LookingStop']);
  assert.equal(t.find('.pu-talk__heard[role="status"]')!.textContent, 'Ada said: Shall I go on? Ada said: None of them came out well. Ada said: Nothing is being made.');
  for (const turn of t.articles().slice(1, 4)) {
    assert.equal(rightClick(turn).defaultPrevented, true);
    assert.deepEqual(Array.from(dom.document.querySelectorAll('.pu-menu__word')).map((word) => word.textContent), ['Copy']);
    press(dom.document.body, { clientX: 700, clientY: 700 });
  }
  // With no words either there is nothing of them to draw.
  t.give([said(), ...bare.slice(0, 3).map((turn) => ({ ...turn, text: '' }) as Turn)]);
  assert.equal(t.articles().length, 1);
  t.give(undefined as unknown as Turn[]);
  assert.equal(t.articles().length, 0);
});

test('the consumer’s way to draw a text is asked for an answerer’s words, with the turn, and only when they are others', () => {
  const asked: string[] = [];
  const renderText = (text: string, turn: string): JSX.Element => (asked.push(`${turn}: ${text}`), h('ul', null, h('li', null, text)));
  const turns: Turn[] = [said(), answer(), { kind: 'question', id: 'q', by: 'Ada', text: 'Which?', replies: ['One'] }];
  const t = talk(turns, { renderText });
  assert.deepEqual(asked.splice(0), ['a1: The first cut lasts a second longer now.', 'q: Which?']);
  assert.equal(t.all('.pu-talk__text li').length, 2);
  assert.equal(t.find('.pu-talk__said')!.innerHTML, '<p class="pu-talk__paragraph" dir="auto"><span>Let the start breathe.</span></p>', 'what the person wrote stands as they wrote it');
  t.give([turns[0]!, { ...(turns[1] as TurnOf<'answer'>), undone: true }, turns[2]!]);
  assert.deepEqual(asked, []);
});

// ------------------------------------------------------------------------------------------------------------ Copy

type Clip = { writeText(text: string): Promise<void> } | undefined;
/** A stand-in for the browser's clipboard, for one test. */
function clipboard(t: TestContext, clip: Clip): void {
  const had = Object.getOwnPropertyDescriptor(dom.navigator, 'clipboard');
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: clip });
  t.after(() => (had ? Object.defineProperty(dom.navigator, 'clipboard', had) : delete (dom.navigator as unknown as Record<string, unknown>)['clipboard']));
}
const announced = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const pressCopy = async (button: Element): Promise<void> => {
  press(button);
  await act(async () => undefined);
};

test('Copy says it worked when it did, in its own place, and for a moment', async (c) => {
  const kept: string[] = [];
  let through = (): void => undefined;
  clipboard(c, { writeText: (text) => new Promise((done) => void (through = () => (kept.push(text), done()))) });
  const t = talk([answer({ text: 'Its `opacity` is 40.' })]);
  const button = t.button('Copy');
  await pressCopy(button);
  // The browser has not said yet.
  assert.equal(button.getAttribute('aria-label'), 'Copy');
  assert.deepEqual([kept, t.taken(), announced()], [[], [], '']);
  through();
  await act(async () => undefined);
  assert.ok(t.button('Copied') === button);
  assert.equal(button.dataset['went'], 'copied');
  assert.deepEqual([kept, t.taken(), announced()], [['Its `opacity` is 40.'], ['onCopy a1 Its `opacity` is 40.'], 'Copied']);
  act(() => mock.timers.tick(1399));
  assert.equal(button.dataset['went'], 'copied');
  act(() => mock.timers.tick(2));
  assert.equal(button.dataset['went'], undefined);
  assert.equal(button.getAttribute('aria-label'), 'Copy');
});

for (const [how, clip] of [
  ['refuses', { writeText: () => Promise.reject(new Error('not allowed')) }],
  ['has none to give', undefined],
] as [string, Clip][]) {
  test(`where the browser ${how}, Copy says that it did not copy, and leaves the words selected`, async (c) => {
    clipboard(c, clip);
    const t = talk([answer()]);
    const button = t.button('Copy');
    await pressCopy(button);
    assert.equal(button.getAttribute('aria-label'), CHAT_MESSAGES.copyFailed);
    assert.equal(button.dataset['went'], 'refused');
    assert.equal(announced(), CHAT_MESSAGES.copyFailed);
    assert.deepEqual(t.taken(), [], 'onCopy is told of a copy, and there was none');
    assert.equal(dom.document.getSelection()!.toString(), answer().text);
    // It is a sentence to be read, and stands longer than a tick.
    act(() => mock.timers.tick(3999));
    assert.equal(button.dataset['went'], 'refused');
    act(() => mock.timers.tick(2));
    assert.equal(button.getAttribute('aria-label'), 'Copy');
  });
}

test('refused, Copy leaves words that the person has selected themselves as they are', async (c) => {
  clipboard(c, { writeText: () => Promise.reject(new Error('not allowed')) });
  const t = talk([said(), answer()]);
  dom.document.getSelection()!.selectAllChildren(t.find('.pu-talk__said')!);
  await pressCopy(t.button('Copy'));
  assert.equal(announced(), CHAT_MESSAGES.copyFailed);
  assert.equal(dom.document.getSelection()!.toString(), 'Let the start breathe.');
});

test('a talk taken away while the browser still thinks about a copy leaves no timer', async (c) => {
  let through = (): void => undefined;
  clipboard(c, { writeText: () => new Promise((done) => void (through = done)) });
  const t = talk([answer()]);
  await pressCopy(t.button('Copy'));
  t.unmount();
  let timers = 0;
  const real = globalThis.setTimeout;
  globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => ((timers += 1), real(...args))) as typeof setTimeout;
  c.after(() => void (globalThis.setTimeout = real));
  through();
  await act(async () => undefined);
  assert.equal(timers, 0);
});

test('Undo this in an application that is slow to follow: a second press that finds Redo this there does not put it back', () => {
  const done = answer({ changes: CHANGES, undoable: true });
  const t = talk([done]);
  const button = t.button('Undo this');
  placeAt(button, { left: 20, top: 30, width: 80, height: 24 });
  press(button, { clientX: 40, clientY: 40 });
  mock.timers.tick(740);
  // Down on Undo this, up on Redo this.
  act(() => pointer(button, 'pointerdown', 40, { y: 40 }));
  t.give([{ ...done, undone: true }]);
  act(() => pointer(button, 'pointerup', 40, { y: 40 }));
  fire(button, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 40, clientY: 40 }));
  assert.deepEqual(t.taken(), ['onUndo a1']);
  // On its way as the word changed.
  mock.timers.tick(300);
  press(button, { clientX: 40, clientY: 40 });
  assert.deepEqual(t.taken(), []);
  mock.timers.tick(300);
  press(button, { clientX: 40, clientY: 40 });
  assert.deepEqual(t.taken(), ['onRedo a1']);
});

test('and by the keyboard: Space held over the change, or pressed a moment after it, does not put it back; a screen reader’s press counts for what it has read', () => {
  const done = answer({ changes: CHANGES, undoable: true });
  const t = talk([done]);
  const button = t.button('Undo this');
  placeAt(button, { left: 20, top: 30, width: 80, height: 24 });
  const click = (): void => void fire(button, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
  act(() => button.focus());
  // Down on Undo this, and held for longer than the place is quiet.
  act(() => key(button, 'keydown', ' '));
  t.give([{ ...done, undone: true }]);
  mock.timers.tick(700);
  act(() => void button.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: ' ', repeat: true })));
  act(() => key(button, 'keyup', ' '));
  click();
  assert.deepEqual(t.taken(), []);
  // The next press is one on what it says now.
  act(() => key(button, 'keydown', ' '));
  act(() => key(button, 'keyup', ' '));
  click();
  assert.deepEqual(t.taken(), ['onRedo a1']);
  // Pressed again while the page was slow: on its way as the word changed.
  t.give([done]);
  mock.timers.tick(300);
  act(() => key(button, 'keydown', ' '));
  act(() => key(button, 'keyup', ' '));
  click();
  assert.deepEqual(t.taken(), []);
  // Nothing goes down before a screen reader's.
  click();
  assert.deepEqual(t.taken(), []);
  mock.timers.tick(300);
  click();
  assert.deepEqual(t.taken(), ['onUndo a1']);
});

test('where Stop was, a drag of the page’s own is let go of as anywhere; and with the whole talk gone the place is the page’s at once', () => {
  const work: Turn = { kind: 'steps', id: 'w', steps: [{ id: '1', label: 'Reads the scene', state: 'now' }] };
  const page = dom.document.createElement('button');
  dom.document.body.append(page);
  const heard: string[] = [];
  for (const type of ['pointerdown', 'pointerup', 'click']) page.addEventListener(type, () => heard.push(type));
  try {
    const t = talk([work]);
    const at = { clientX: 70, clientY: 214 };
    placeAt(t.button('Stop'), { left: 40, top: 200, width: 60, height: 28 });
    pointer(page, 'pointerdown', 400, { y: 300 });
    t.give([answer()]);
    pointer(page, 'pointerup', at.clientX, { y: at.clientY });
    assert.deepEqual(heard, ['pointerdown', 'pointerup']);
    // A press that begins there is none, down and up.
    press(page, at);
    assert.deepEqual(heard, ['pointerdown', 'pointerup']);
    // The other button is a menu's, and nobody stops anything by it.
    pointer(page, 'pointerdown', at.clientX, { y: at.clientY, button: 2 });
    assert.deepEqual(heard, ['pointerdown', 'pointerup', 'pointerdown']);

    mock.timers.tick(1000);
    t.give([work]);
    placeAt(t.button('Stop'), { left: 40, top: 200, width: 60, height: 28 });
    t.render(null as unknown as JSX.Element);
    press(page, at);
    assert.equal(heard.filter((type) => type === 'click').length, 1);
  } finally {
    page.remove();
  }
});

test('an answer begins again by itself: a press on its way to Try again is not one on what comes up there', () => {
  const failed = answer({ state: 'failed', reason: 'The picture was too large.' });
  const after = answer({ id: 'a2', changes: CHANGES, undoable: true });
  const t = talk([failed, after]);
  placeAt(t.host.querySelector('.pu-talk__end')!, { left: 12, top: 60, width: 336, height: 80 });
  t.give([answer({ state: 'arriving', text: '' }), after]);
  const undo = t.button('Undo this');
  press(undo, { clientX: 60, clientY: 120 });
  assert.deepEqual(t.taken(), []);
  mock.timers.tick(600);
  press(undo, { clientX: 60, clientY: 120 });
  assert.deepEqual(t.taken(), ['onUndo a2']);
});
