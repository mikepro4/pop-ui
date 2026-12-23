// StepsCard: the steps as they are given, each with its place in words; one button, for the first that is next; a press
// asked once and shown to be worked on while its promise runs; the end that takes the steps' place; where the keyboard
// goes from a button that has gone; what is said, once.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, createRef, StrictMode, type ReactNode } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { pointerOn, pressOn, tidy as unmountAll, unheard } from './composer.test-helper.ts';
import { MessagesProvider } from './messages-provider.ts';
import { mountTree } from './render.test-helper.ts';
import { SECOND_MS } from './second-press.ts';
import { StepsCard, type CardStep, type StepsCardProps } from './steps-card.ts';

const pass = (ms: number): void =>
  act(() => {
    for (let at = 0; at < ms; at += 16) runFrame();
    mock.timers.tick(ms);
  });
useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  unmountAll();
  pass(2 * SECOND_MS);
  mock.timers.reset();
});

const all = (selector: string): HTMLElement[] => Array.from(dom.document.querySelectorAll<HTMLElement>(selector));
const q = (selector: string): HTMLElement | null => all(selector)[0] ?? null;
const card = (): HTMLElement => q('.pu-stepscard')!;
const button = (): HTMLButtonElement | null => q('.pu-stepscard button') as HTMLButtonElement | null;
const is = (el: Element | null): boolean => dom.document.activeElement === el;
const rows = (): string[] => all('.pu-stepscard__step').map((el) => `${el.dataset.state}: ${el.querySelector('.pu-stepscard__text')!.textContent}`);
/** What has been said since the last time. */
const said = (): string => {
  pass(200);
  const region = q('[data-pop-ui-announcer]');
  const words = region?.textContent ?? '';
  if (region) region.textContent = '';
  return words;
};

/** Three steps with `n` of them behind. */
const at = (n: number, more: Record<number, Partial<CardStep>> = {}): CardStep[] =>
  ([['install', 'Get the app', 'Download'], ['open', 'Open it', 'Open the app'], ['allow', 'Say yes to this browser', 'Allow']] as const).map(([id, title, action], i) => ({
    id,
    title,
    state: i < n ? 'done' : i === n ? 'next' : 'to-come',
    action,
    ...more[i],
  }));
const DONE = { title: 'Sharing is on', lead: 'Ada sees what you see.' };

type Given = Partial<StepsCardProps>;
function show(steps: readonly CardStep[], more: Given = {}) {
  const heard: string[] = [];
  let given: Given = more;
  const draw = (now: readonly CardStep[]): ReactNode =>
    h('div', null, h(StepsCard, { title: 'Turn sharing on', lead: 'Three steps, once.', done: DONE, onAction: (id: string) => void heard.push(id), ...given, steps: now }), h('button', { id: 'elsewhere' }, 'Elsewhere'));
  const t = mountTree(draw(steps));
  return {
    ...t,
    heard,
    set: (now: readonly CardStep[], next: Given = {}) => {
      given = { ...given, ...next };
      t.render(draw(now));
    },
  };
}

/** ↵ as a browser gives it: it presses the button it is on, held or not, unless somebody took it. */
function enter(more: { repeat?: boolean } = {}): void {
  const el = dom.document.activeElement as HTMLElement;
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, key: 'Enter', ...more });
  act(() => {
    el.dispatchEvent(event);
    if (!event.defaultPrevented && el.localName === 'button') el.click();
  });
}
const lift = (): void => act(() => void (dom.document.activeElement ?? dom.document.body).dispatchEvent(new dom.KeyboardEvent('keyup', { bubbles: true, key: 'Enter' })));

// ------------------------------------------------------------------------------------------------- what is drawn

test('a section with a name, its steps a numbered list; each says in words which it is of how many, and how it stands', () => {
  const ref = createRef<HTMLElement>();
  show(at(1, { 0: { more: 'Small, and free.' } }), { ref });
  assert.deepEqual([card().localName, card().getAttribute('aria-label')], ['section', 'Turn sharing on']);
  assert.ok(ref.current === card());
  assert.deepEqual([q('.pu-stepscard__steps')!.localName, q('.pu-stepscard__steps')!.getAttribute('role')], ['ol', 'list']);
  assert.deepEqual(rows(), ['done: Get the app, step 1 of 3, doneSmall, and free.', 'next: Open it, step 2 of 3, next', 'to-come: Say yes to this browser, step 3 of 3, to come']);
  assert.deepEqual(all('.pu-stepscard__number').map((el) => [el.textContent, el.querySelector('svg') !== null, el.getAttribute('aria-hidden')]), [['', true, 'true'], ['2', false, 'true'], ['3', false, 'true']]);
});

test('the words are the application’s, those of a place among the steps the chat’s; a label of its own names it', () => {
  const t = mountTree(
    h(MessagesProvider, { messages: { chat: { stepOf: (step: number, count: number, state: string) => `${step}/${count} ${state}`, stepStates: { next: 'jetzt' } } } } as never, h(StepsCard, { title: 'Verbinden', label: 'Einrichten', steps: at(1).slice(0, 2) })),
  );
  assert.deepEqual([card().getAttribute('aria-label'), q('.pu-stepscard__title')!.textContent], ['Einrichten', 'Verbinden']);
  assert.deepEqual(rows(), ['done: Get the app, 1/2 done', 'next: Open it, 2/2 jetzt']);
  t.unmount();
});

test('one button, for the next step; of several that are next the first alone has it; and none where nobody hears it', () => {
  const t = show(at(0));
  for (const n of [0, 1, 2]) {
    t.set(at(n));
    assert.deepEqual(all('.pu-stepscard button').map((el) => [el.textContent, el.closest('li')!.dataset.state, el.dataset.tone]), [[['Download', 'Open the app', 'Allow'][n], 'next', 'chosen']]);
  }
  t.set(at(0, { 1: { state: 'next' }, 2: { state: 'next' } }));
  assert.deepEqual(all('.pu-stepscard button').map((el) => el.textContent), ['Download']);
  t.set(at(0, { 0: { state: 'to-come' } }));
  assert.equal(button(), null, 'nothing is next');
  t.unmount();
  mountTree(h(StepsCard, { title: 'Connect', steps: at(0, { 0: { aside: 'By hand' } }) }));
  assert.deepEqual([button(), q('.pu-stepscard__aside')?.textContent], [null, 'By hand']);
});

test('the button is described by its step; a step without an action shows what stands in its place, and only the next one does', () => {
  const t = show(at(1, { 1: { more: 'You will find it by the clock.' } }));
  assert.equal(dom.document.getElementById(button()!.getAttribute('aria-describedby')!)?.textContent, 'Open it, step 2 of 3, nextYou will find it by the clock.');
  const aside = h('code', null, 'K7Q2');
  t.set(at(2, { 0: { aside }, 1: { aside }, 2: { action: '', aside } }));
  assert.deepEqual([button(), all('.pu-stepscard__aside').map((el) => `${el.closest('li')!.dataset.state} ${el.textContent}`)], [null, ['next K7Q2']]);
});

test('every step done: the steps go, the end speaks in the title’s place and names the card; its picture and its foot stay', () => {
  const t = show(at(2), { picture: h('i', { id: 'art' }), foot: 'You can turn it off again.' });
  assert.equal(card().dataset.done, undefined);
  t.set(at(3));
  assert.deepEqual([card().dataset.done, card().getAttribute('aria-label'), q('.pu-stepscard__steps'), button()], ['true', 'Sharing is on', null, null]);
  assert.equal(q('.pu-stepscard__head')!.textContent, 'Sharing is onAda sees what you see.');
  assert.ok(q('#art') && q('.pu-stepscard__foot')!.textContent === 'You can turn it off again.');
  t.set(at(3), { done: undefined as never });
  assert.deepEqual([card().dataset.done, q('.pu-stepscard__title')!.textContent, rows().length], ['true', 'Turn sharing on', 3], 'nothing to say in their place: they stay, each with its tick');
});

test('odd steps: none at all is not done; one without words is left out; two of one id are two; a state it does not know is to come', () => {
  const t = show([]);
  assert.deepEqual([card().dataset.done, q('.pu-stepscard__steps'), q('.pu-stepscard__title')!.textContent], [undefined, null, 'Turn sharing on']);
  t.set([{ id: 'x', title: '', state: 'done' }]);
  assert.deepEqual([card().dataset.done, q('.pu-stepscard__steps')], [undefined, null]);
  t.set([{ id: 'x', title: 'One', state: 'done' }, { id: 'x', title: 'Two', state: 'next' }, { id: 'y', title: 'Three', state: 'broken' as never }]);
  assert.deepEqual(rows(), ['done: One, step 1 of 3, done', 'next: Two, step 2 of 3, next', 'to-come: Three, step 3 of 3, to come']);
});

test('what a server draws of each moment comes up in the browser without a word', async () => {
  for (const [name, steps, words] of [['none done', at(0), 'Turn sharing on'], ['one done', at(1), 'Turn sharing on'], ['waiting', at(2, { 2: { action: '', aside: 'Waiting…' } }), 'Turn sharing on'], ['all done', at(3), 'Sharing is on']] as const) {
    const tree = h(StrictMode, null, h(StepsCard, { title: 'Turn sharing on', done: DONE, onAction() {}, steps }));
    const host = dom.document.createElement('div');
    host.innerHTML = renderToString(tree);
    assert.equal(host.querySelector('.pu-stepscard__title')?.textContent, words, name);
    dom.document.body.append(host);
    const faults: unknown[] = [];
    let root: Root | undefined;
    await act(async () => {
      root = hydrateRoot(host, tree, { onRecoverableError: (fault) => faults.push(String(fault)) });
    });
    act(() => root!.unmount());
    host.remove();
    assert.deepEqual(faults, [], name);
  }
  assert.equal(said(), '', 'and says nothing: that is how it stood');
});

// --------------------------------------------------------------------------------------------------- one press, once

test('a press asks for its step by its id, once: not twice for a double press, nor for a key held; a press after a rest is one of its own', () => {
  const t = show(at(0));
  pressOn(button()!);
  pressOn(button()!);
  assert.deepEqual(t.heard, ['install']);
  pass(2 * SECOND_MS);
  pressOn(button()!);
  assert.deepEqual(t.heard, ['install', 'install'], 'the helper was not downloaded: it can be asked for again');
  pass(2 * SECOND_MS);
  act(() => button()!.focus());
  enter();
  enter({ repeat: true });
  enter({ repeat: true });
  lift();
  assert.equal(t.heard.length, 3);
});

test('a press that finishes its step presses nothing of the next, though its button has come under the pointer', () => {
  const heard: string[] = [];
  let set: (n: number) => void = () => {};
  const t = show(at(0), { onAction: (id) => { heard.push(id); set(1); } });
  set = (n) => t.set(at(n));
  pointerOn(button()!, 'down');
  pointerOn(button()!, 'up');
  act(() => button()!.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, clientX: 40, clientY: 40, detail: 1 })));
  assert.equal(button()!.textContent, 'Open the app');
  pressOn(button()!);
  assert.deepEqual(heard, ['install']);
});

test('answered with a promise, the button is at work until it is kept, and a moment more: the step may change just after; it is not asked again', async () => {
  let keep: (value?: unknown) => void = () => {};
  const heard: string[] = [];
  const t = show(at(0), { onAction: (id) => { heard.push(id); return new Promise((done) => (keep = done)); } });
  pressOn(button()!);
  const busy = (): string | null => button()!.getAttribute('aria-busy');
  assert.equal(busy(), 'true');
  pass(2 * SECOND_MS);
  pressOn(button()!);
  assert.deepEqual(heard, ['install']);
  await act(async () => keep());
  assert.equal(busy(), 'true', 'the application has not changed the step yet');
  t.set(at(1));
  assert.equal(busy(), null, 'the next step’s button is not');
  t.set(at(0));
  pass(2 * SECOND_MS);
  assert.equal(busy(), null);
  pressOn(button()!);
  assert.equal(heard.length, 2);
});

test('a promise that fails gives the button back at once, and the fault to the application', async () => {
  let fail: (why: Error) => void = () => {};
  show(at(0), { onAction: () => new Promise((_, no) => (fail = no)) });
  pressOn(button()!);
  assert.equal(button()!.getAttribute('aria-busy'), 'true');
  const faults = await unheard(() => fail(new Error('no line')));
  assert.deepEqual(faults.map(String), ['Error: no line']);
  assert.equal(button()!.getAttribute('aria-busy'), null);
});

// ----------------------------------------------------------------------------------------------- where the keyboard goes

test('the keyboard on a button that goes with its step is on the next step’s; with none, on the card; from elsewhere it is not taken', () => {
  const t = show(at(0));
  act(() => button()!.focus());
  t.set(at(1));
  assert.ok(is(button()) && button()!.textContent === 'Open the app');
  t.set(at(2, { 2: { action: '', aside: 'Waiting…' } }));
  assert.ok(is(card()), 'nothing to press');
  t.set(at(2));
  act(() => button()!.focus());
  t.set(at(3));
  assert.ok(is(card()), 'the steps have gone');
  t.set(at(0));
  act(() => q('#elsewhere')!.focus());
  t.set(at(1));
  t.set(at(3));
  assert.ok(is(q('#elsewhere')));
});

test('a control of the application’s that stands in the button’s place hands the keyboard on in the same way', () => {
  const t = show(at(1, { 1: { action: '', aside: h('button', { id: 'copy' }, 'Copy the code') } }));
  act(() => q('#copy')!.focus());
  t.set(at(2));
  assert.ok(is(button()) && button()!.textContent === 'Allow');
  assert.equal(card().getAttribute('tabindex'), '-1', 'the card itself can be given it, and is not on ⇥’s way');
});

// --------------------------------------------------------------------------------------------------- what is said

test('a step that comes is said once, with its place and what stands by it; one whose button has the keyboard says itself', () => {
  const t = show(at(0));
  assert.equal(said(), '');
  t.set(at(1));
  assert.equal(said(), 'Open it, step 2 of 3, next');
  t.set(at(1, { 1: { more: 'You will find it by the clock.' } }));
  assert.equal(said(), '', 'its words alone are no change');
  act(() => button()!.focus());
  t.set(at(2));
  assert.equal(said(), '');
  t.set(at(2, { 2: { action: '', aside: 'The code is K7Q2' } }));
  assert.equal(said(), 'Say yes to this browser, step 3 of 3, next. The code is K7Q2');
});

test('that all is done is said once: its title and its line, or its line alone where the card has the keyboard and is named by its title', () => {
  const t = show(at(2));
  t.set(at(3));
  assert.equal(said(), 'Sharing is on. Ada sees what you see.');
  t.set(at(3), { lead: 'Other words' });
  assert.equal(said(), '');
  t.set(at(2));
  said();
  act(() => button()!.focus());
  t.set(at(3));
  assert.ok(is(card()));
  assert.equal(said(), 'Ada sees what you see.');
  t.set(at(2));
  said();
  t.set(at(3), { done: undefined as never });
  assert.equal(said(), 'Say yes to this browser, step 3 of 3, done');
});
