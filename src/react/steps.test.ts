// Steps: each step as it is given, the seconds with no render, one line once it is over, a step said once as it begins.
import { dom, key } from './dom.test-helper.ts';
import { cleanup, fire, mount, press } from './render.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MessagesProvider } from './messages-provider.ts';
import { Steps, type StepsProps, type WorkStep } from './steps.ts';

const NOW = 1_700_000_000_000;
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW }));
afterEach(() => {
  cleanup();
  // What still waits runs now: a timer of one test, cleared in the next, would take that one's away with it.
  mock.timers.tick(1000);
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
  mock.timers.reset();
});
/** Time as it passes: the clock moves before each timer that is due, not after all of them. */
const pass = (ms: number): void => {
  for (let left = ms; left > 0; left -= 100) mock.timers.tick(Math.min(100, left));
};

const STEPS: readonly WorkStep[] = [
  { id: 'read', label: 'Read the page', state: 'done' },
  { id: 'ease', label: 'Slowed the title', state: 'now' },
  { id: 'play', label: 'Played it through', state: 'next' },
];
const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const states = (host: Element): (string | null)[] => Array.from(host.querySelectorAll('li')).map((li) => li.getAttribute('data-state'));

test('each step is drawn as it is given, and says where it stands and how it is', () => {
  const m = mount(h(Steps, { steps: [...STEPS, { id: 'x', label: 'Checked the ending', state: 'failed' }] }));
  assert.deepEqual(states(m.host), ['done', 'now', 'next', 'failed']);
  assert.deepEqual(Array.from(m.host.querySelectorAll('li')).map((li) => li.textContent), [
    'Read the page, step 1 of 4, done',
    'Slowed the title, step 2 of 4, now',
    'Played it through, step 3 of 4, next',
    'Checked the ending, step 4 of 4, failed',
  ]);
  const marks = Array.from(m.host.querySelectorAll('.pu-steps__mark'));
  assert.ok(marks.every((mark) => mark.getAttribute('aria-hidden') === 'true'));
  assert.ok(marks[1]!.querySelector('.pu-spinner') && marks[2]!.querySelector('.pu-steps__dot[data-pu-round]'));
  assert.ok(marks[0]!.querySelector('svg') && marks[3]!.querySelector('svg'));
  const root = m.find('.pu-steps')!;
  assert.equal(root.getAttribute('role'), 'group');
  assert.equal(root.getAttribute('aria-label'), 'Working');
  assert.equal(root.getAttribute('data-over'), null);
  // Nothing in it is live.
  assert.equal(m.host.querySelector('[aria-live], [role="status"]'), null);
  // With no way to stop, no Stop.
  assert.equal(m.host.querySelector('button'), null);
});

test('the seconds are written once a second and React draws nothing for them; over, they stop', () => {
  let renders = 0;
  const tree = (more: Partial<StepsProps>) => h(Profiler, { id: 'steps', onRender: () => void (renders += 1) }, h(Steps, { steps: STEPS, startedAt: NOW - 37_000, ...more }));
  const m = mount(tree({}));
  const time = m.find('.pu-steps__time')!;
  assert.equal(time.textContent, '37 s');
  assert.equal(time.getAttribute('aria-hidden'), 'true');
  pass(1000);
  assert.equal(time.textContent, '38 s');
  pass(87_000);
  assert.equal(time.textContent, '2 min 5 s');
  assert.equal(renders, 1);

  m.render(tree({ over: 'done', took: '2 min 5 s' }));
  assert.equal(m.find('.pu-steps__time')!.textContent, '2 min 5 s');
  assert.equal(m.find('.pu-steps__time')!.getAttribute('aria-hidden'), null, 'read once it is over');
  pass(5000);
  assert.equal(m.find('.pu-steps__time')!.textContent, '2 min 5 s');
  // A start in the future is 0; no start, no seconds, and neither for one that is no number.
  m.render(tree({ startedAt: NOW + 999_000 }));
  assert.equal(m.find('.pu-steps__time')!.textContent, '0 s');
  m.render(h(Steps, { steps: STEPS }));
  assert.equal(m.find('.pu-steps__time'), null);
  m.render(tree({ startedAt: NaN }));
  assert.equal(m.find('.pu-steps__time'), null);
});

test('over, it folds to one line that opens to what was done', () => {
  const heard: boolean[] = [];
  const m = mount(h(Steps, { steps: STEPS, over: 'done', took: '38 s', onOpenChange: (open: boolean) => heard.push(open) }));
  const fold = m.find<HTMLButtonElement>('.pu-steps__fold')!;
  assert.equal(fold.textContent, '3 steps');
  assert.equal(fold.getAttribute('aria-expanded'), 'false');
  assert.equal(m.host.querySelector('ol'), null);
  assert.equal(m.find('.pu-steps')!.getAttribute('data-over'), 'done');
  assert.equal(m.find('.pu-steps')!.getAttribute('aria-label'), '3 steps');
  press(fold);
  assert.equal(fold.getAttribute('aria-expanded'), 'true');
  assert.equal(m.host.querySelector('ol')!.id, fold.getAttribute('aria-controls'));
  // The work is done, and the step in hand with it.
  assert.deepEqual(states(m.host), ['done', 'done', 'next']);
  press(fold);
  assert.equal(m.host.querySelector('ol'), null);
  assert.deepEqual(heard, [true, false]);

  // Held from outside, it asks and does not open by itself; opened at first, it is open.
  m.render(h(Steps, { key: 'held', steps: STEPS, over: 'done', open: false, onOpenChange: (open: boolean) => heard.push(open) }));
  press(m.find('.pu-steps__fold')!);
  assert.equal(m.host.querySelector('ol'), null);
  assert.deepEqual(heard, [true, false, true]);
  m.render(h(Steps, { key: 'first', steps: STEPS, over: 'done', defaultOpen: true }));
  assert.ok(m.host.querySelector('ol'));
  m.render(h(Steps, { key: 'one', steps: STEPS.slice(0, 1), over: 'done', title: 'Looked it up', label: 'What was done' }));
  assert.equal(m.find('.pu-steps__fold')!.textContent, '1 step');
  assert.equal(m.find('.pu-steps')!.getAttribute('aria-label'), 'What was done');
});

test('stopped or failed, the step in hand is where it ended, and the rest are as they were', () => {
  const m = mount(h(Steps, { steps: STEPS, over: 'stopped', defaultOpen: true }));
  assert.deepEqual(states(m.host), ['done', 'stopped', 'next']);
  assert.match(m.host.querySelectorAll('li')[1]!.textContent!, /step 2 of 3, stopped$/);
  assert.equal(m.host.querySelector('.pu-spinner'), null, 'nothing goes on turning');
  m.render(h(Steps, { steps: STEPS, over: 'failed', open: true }));
  assert.deepEqual(states(m.host), ['done', 'failed', 'next']);
});

test('a step is said once as it begins, whatever else is told of it', () => {
  const m = mount(h(Steps, { steps: STEPS }));
  assert.equal(said(), 'Slowed the title');
  dom.document.querySelector('[data-pop-ui-announcer]')!.textContent = '';
  // The same step with other words, and the same steps again.
  m.render(h(Steps, { steps: STEPS.map((s) => (s.id === 'ease' ? { ...s, label: 'Slowing the title: 2 of 9' } : s)) }));
  m.render(h(Steps, { steps: STEPS }));
  assert.equal(said(), '');
  const next: readonly WorkStep[] = STEPS.map((s) => ({ ...s, state: s.id === 'play' ? 'now' : 'done' }));
  m.render(h(Steps, { steps: next }));
  assert.equal(said(), 'Played it through');
  // It begins again, after another: that is a step beginning.
  m.render(h(Steps, { steps: STEPS }));
  assert.equal(said(), 'Slowed the title');
  // Over, nothing begins.
  dom.document.querySelector('[data-pop-ui-announcer]')!.textContent = '';
  m.render(h(Steps, { steps: next, over: 'done' }));
  assert.equal(said(), '');
});

test('Stop is told once: a second quick press and a held ↵ press nothing that comes after it', () => {
  let stops = 0;
  function Work() {
    const [over, setOver] = useState(false);
    return h(Steps, {
      steps: STEPS,
      ...(over ? { over: 'stopped' as const } : {}),
      onStop: () => {
        stops += 1;
        setOver(true);
      },
    });
  }
  const m = mount(h(Work));
  const stop = m.find<HTMLButtonElement>('.pu-steps__stop')!;
  assert.equal(stop.textContent, 'Stop');
  press(stop, { clientX: 300, clientY: 20 });
  assert.equal(stops, 1);
  // Its second press lands on what came up to that place.
  let under = 0;
  const other = dom.document.createElement('button');
  other.addEventListener('click', () => (under += 1));
  m.host.append(other);
  press(other, { clientX: 302, clientY: 21 });
  assert.equal(under, 0);
  pass(600);
  press(other, { clientX: 302, clientY: 21 });
  assert.equal(under, 1);
});

test('the keyboard goes from Stop to the line that took its place, and a held ↵ does not open it', () => {
  const m = mount(h(Steps, { steps: STEPS, onStop: () => undefined }));
  const stop = m.find<HTMLButtonElement>('.pu-steps__stop')!;
  act(() => stop.focus());
  act(() => key(stop, 'keydown', 'Enter'));
  m.render(h(Steps, { steps: STEPS, over: 'stopped', onStop: () => undefined }));
  const fold = m.find<HTMLButtonElement>('.pu-steps__fold')!;
  assert.ok(dom.document.activeElement === fold);
  const again = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', repeat: true });
  fire(fold, again);
  assert.equal(again.defaultPrevented, true);
  act(() => key(fold, 'keyup', 'Enter'));

  // A keyboard that is elsewhere is left there.
  const field = dom.document.createElement('input');
  m.host.after(field);
  m.render(h(Steps, { key: 'b', steps: STEPS, onStop: () => undefined }));
  act(() => field.focus());
  m.render(h(Steps, { key: 'b', steps: STEPS, over: 'done' }));
  assert.ok(dom.document.activeElement === field);
  field.remove();
});

test('mistakes of the data are drawn soberly: an id twice, a step with no words or of no known state, no steps', () => {
  const errors: unknown[] = [];
  const real = console.error;
  console.error = (...all: unknown[]) => void errors.push(all[0]);
  try {
    const odd = [{ id: 'a', label: 'One', state: 'done' }, { id: 'a', label: 'Two', state: 'now' }, { id: 'b', label: '', state: 'next' }, { id: 'c', label: 'Three', state: 'paused' }] as unknown as WorkStep[];
    const m = mount(h(Steps, { steps: odd }));
    assert.deepEqual(Array.from(m.host.querySelectorAll('.pu-steps__label')).map((el) => el.textContent), ['One', 'Two', 'Three']);
    assert.match(m.host.querySelectorAll('li')[2]!.textContent!, /step 3 of 3, paused$/);
    m.render(h(Steps, { steps: [] }));
    assert.equal(m.host.querySelector('ol'), null);
    m.render(h(Steps, { steps: [], over: 'done', took: '2 s' }));
    assert.equal(m.find('.pu-steps')!.textContent, '2 s');
    assert.deepEqual(errors, []);
  } finally {
    console.error = real;
  }
});

test('its words are the consumer’s where they are given', () => {
  const m = mount(h(MessagesProvider, { messages: { chat: { working: 'En cours', stop: 'Arrêter', seconds: (n: number) => `${n} sec`, stepOf: (n: number, of: number, state: string) => `étape ${n} sur ${of}, ${state}`, stepStates: { now: 'en cours' } } } } as never, h(Steps, { steps: STEPS, startedAt: NOW - 4000, onStop: () => undefined })));
  assert.equal(m.find('.pu-steps__title')!.textContent, 'En cours');
  assert.equal(m.find('.pu-steps__time')!.textContent, '4 sec');
  assert.equal(m.find('.pu-steps__stop')!.textContent, 'Arrêter');
  assert.match(m.host.querySelectorAll('li')[1]!.textContent!, /étape 2 sur 3, en cours$/);
  assert.match(m.host.querySelectorAll('li')[0]!.textContent!, /étape 1 sur 3, done$/);
});

test('drawn on a server and taken over without a word, working and over', async () => {
  const errors: unknown[] = [];
  const real = console.error;
  console.error = (...all: unknown[]) => void errors.push(all[0]);
  try {
    for (const props of [{ steps: STEPS, startedAt: NOW - 5000, onStop: () => undefined }, { steps: STEPS, over: 'failed', took: '9 s', defaultOpen: true }] as StepsProps[]) {
      const host = dom.document.createElement('div');
      host.innerHTML = renderToString(h(Steps, props));
      // The server's clock is not the page's: the seconds are written by the page alone.
      if (!props.over) assert.equal(host.querySelector('.pu-steps__time')!.textContent, '');
      dom.document.body.append(host);
      let root!: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        root = hydrateRoot(host, h(Steps, props));
      });
      assert.equal(host.querySelector('.pu-steps__time')!.textContent, props.over ? '9 s' : '5 s');
      act(() => root.unmount());
      host.remove();
    }
    assert.deepEqual(errors, []);
  } finally {
    console.error = real;
  }
});
