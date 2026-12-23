// JobRows: a state in a word, one act in one place, a progress that React never draws, and a press that counts for what
// the button was when it went down.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, placeAt, press, rightClick, typeKey } from './render.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type JSX, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { CHAT_MESSAGES } from './chat-messages.ts';
import { JobRows, type Job, type JobRowsProps, type JobState } from './job-rows.ts';
import type { MenuEntry } from './menu-lines.ts';
import { MessagesProvider } from './messages-provider.ts';

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  cleanup();
  mock.timers.tick(1000);
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
  mock.timers.reset();
});

const JOBS: readonly Job[] = [
  { id: 'a', title: 'Square film', state: 'making', line: 'half a minute in', progress: 0.4 },
  { id: 'b', title: 'Tall film', state: 'failed', why: 'The picture was too large.', action: 'Try again' },
  { id: 'c', title: 'Wide cut', state: 'done', action: 'Show' },
];
const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const rows = (host: Element): HTMLElement[] => Array.from(host.querySelectorAll<HTMLElement>('.pu-jobs__row'));
const acts = (host: Element): HTMLButtonElement[] => Array.from(host.querySelectorAll<HTMLButtonElement>('.pu-jobs__act'));
const noop = (): void => undefined;

test('every state is its word and its sign, with what follows it, and why it failed', () => {
  const all: JobState[] = ['waiting', 'queued', 'making', 'done', 'failed', 'stopped'];
  const m = mount(h(JobRows, { jobs: all.map((state) => ({ id: state, title: `Cut ${state}`, state, line: 'since noon', why: 'No room left.' })) }));
  const list = m.find('.pu-jobs')!;
  assert.equal(list.getAttribute('role'), 'list');
  assert.equal(list.getAttribute('aria-label'), 'Working');
  assert.deepEqual(rows(m.host).map((row) => row.getAttribute('data-state')), all);
  for (const row of rows(m.host)) {
    const state = row.getAttribute('data-state') as JobState;
    assert.equal(row.querySelector('.pu-jobs__state')!.textContent, CHAT_MESSAGES.jobState[state]);
    assert.equal(row.querySelector('.pu-jobs__line')!.textContent, `${CHAT_MESSAGES.jobState[state]} · since noon`);
    const sign = row.querySelector('.pu-jobs__sign')!;
    assert.equal(sign.getAttribute('aria-hidden'), 'true');
    assert.equal(Boolean(sign.querySelector('.pu-spinner')), state === 'making');
    assert.equal(Boolean(sign.querySelector('svg')), state !== 'making');
    // Only a failure has a why.
    assert.equal(row.querySelector('.pu-jobs__why')?.textContent, state === 'failed' ? 'No room left.' : undefined);
  }
  // With nobody to tell, there is nothing to press, and no column for it.
  assert.ok(!m.host.querySelector('button'));
  assert.ok(!m.find('.pu-jobs__widths'));
});

test('one act a row, named with its job: Stop while it is made, else its own; each told once with the job’s id', () => {
  const heard: string[] = [];
  const m = mount(h(JobRows, { jobs: JOBS, label: 'Renders', onStop: (id: string) => heard.push(`stop ${id}`), onAction: (id: string) => heard.push(`do ${id}`) }));
  assert.equal(m.find('.pu-jobs')!.getAttribute('aria-label'), 'Renders');
  assert.deepEqual(acts(m.host).map((b) => [b.textContent, b.getAttribute('aria-label')]), [
    ['Stop', 'Stop Square film'],
    ['Try again', 'Try again, Tall film'],
    ['Show', 'Show, Wide cut'],
  ]);
  for (const [i, b] of acts(m.host).entries()) press(b, { clientX: 300, clientY: 20 + i * 48 });
  assert.deepEqual(heard, ['stop a', 'do b', 'do c']);
  // A handler that is not there has no button.
  m.render(h(JobRows, { jobs: JOBS, onAction: noop }));
  assert.deepEqual(acts(m.host).map((b) => b.textContent), ['Try again', 'Show']);
  m.render(h(JobRows, { jobs: JOBS, onStop: noop }));
  assert.deepEqual(acts(m.host).map((b) => b.textContent), ['Stop']);
});

test('a progress told 20 times a second draws nothing in React: it is written by style', () => {
  let drawn = 0;
  let asked = 0;
  const Picture = (): ReactNode => {
    drawn += 1;
    return h('i');
  };
  const picture = h(Picture);
  const at = (progress: number): JSX.Element => h(JobRows, { jobs: JOBS.map((job) => (job.id === 'a' ? { ...job, progress, picture } : job)), onStop: noop, onAction: noop, menu: () => ((asked += 1), []) });
  const m = mount(at(0));
  const bar = m.find('.pu-jobs__progress')!;
  assert.equal(bar.getAttribute('role'), 'progressbar');
  assert.equal(bar.getAttribute('aria-label'), 'Square film');
  const before = m.host.innerHTML.replace(/aria-valuenow="[^"]*"|style="[^"]*"/g, '');
  const counts = [drawn, asked];
  for (let i = 1; i <= 100; i += 1) {
    m.render(at(i / 100));
    assert.equal(bar.getAttribute('aria-valuenow'), String(i));
    assert.equal((bar.firstElementChild as HTMLElement).style.inlineSize, `${i}%`);
  }
  assert.deepEqual([drawn, asked], counts);
  assert.equal(m.host.innerHTML.replace(/aria-valuenow="[^"]*"|style="[^"]*"/g, ''), before);
  // Anything else that changes is drawn, and the progress with it; back to one it had, it is right too.
  m.render(h(JobRows, { jobs: JOBS.map((job) => (job.id === 'a' ? { ...job, line: 'nearly', progress: 0, picture } : job)), onStop: noop, onAction: noop }));
  assert.equal(m.find('.pu-jobs__line')!.textContent, 'Making · nearly');
  assert.equal((m.find('.pu-jobs__progress')!.firstElementChild as HTMLElement).style.inlineSize, '0%');
  // Past its ends it is held; one that is no number is not known.
  for (const [progress, now] of [[1.4, '100'], [-2, '0'], [NaN, undefined]] as const) {
    m.render(at(progress));
    assert.equal(m.find('.pu-jobs__progress')?.getAttribute('aria-valuenow'), now);
  }
  // Told of a job that is not being made, it is not drawn.
  m.render(h(JobRows, { jobs: [{ id: 'a', title: 'Cut', state: 'queued', progress: 0.4 }] }));
  assert.ok(!m.find('.pu-jobs__progress'));
});

test('the handlers are the last ones given, though the rows were not drawn again', () => {
  const heard: string[] = [];
  const m = mount(h(JobRows, { jobs: JOBS, onStop: () => heard.push('first') }));
  m.render(h(JobRows, { jobs: JOBS, onStop: () => heard.push('last') }));
  press(acts(m.host)[0]!);
  assert.deepEqual(heard, ['last']);
});

test('the column of the acts holds the widest word that has stood in it, in any language, and Stop from the first', () => {
  const widths = (): string[] => Array.from(dom.document.querySelectorAll('.pu-jobs__widths > .pu-button')).map((el) => el.textContent ?? '');
  const m = mount(h(JobRows, { jobs: [JOBS[2]!], onStop: noop, onAction: noop }));
  assert.deepEqual(widths(), ['Stop', 'Show']);
  m.render(h(JobRows, { jobs: [JOBS[1]!], onStop: noop, onAction: noop }));
  m.render(h(JobRows, { jobs: [{ id: 'b', title: 'Tall film', state: 'failed' }], onStop: noop, onAction: noop }));
  assert.deepEqual(widths(), ['Stop', 'Show', 'Try again']);
  assert.equal(m.find('.pu-jobs__widths')!.getAttribute('aria-hidden'), 'true');
  m.render(h(MessagesProvider, { messages: { chat: { stop: 'Unterbrechen' } }, children: h(JobRows, { jobs: [JOBS[0]!], onStop: noop }) }));
  assert.deepEqual(widths(), ['Unterbrechen']);
});

test('a job that changes its state under a press does not turn it into the next state’s act: pointer and Space', () => {
  const heard: string[] = [];
  const tree = (state: JobState, action?: string) => h(JobRows, { jobs: [{ id: 'a', title: 'Cut', state, ...(action ? { action } : {}) }], onStop: () => heard.push('stop'), onAction: () => heard.push('do') });
  const m = mount(tree('making'));
  const button = acts(m.host)[0]!;
  const click = (more: object) => fire(button, new dom.MouseEvent('click', { bubbles: true, cancelable: true, clientX: 300, clientY: 20, ...more }));
  // The pointer: down on Stop, up on Show.
  act(() => pointer(button, 'pointerdown', 300, { y: 20 }));
  m.render(tree('done', 'Show'));
  assert.ok(acts(m.host)[0] === button, 'one button, and the keyboard stays on it');
  act(() => pointer(button, 'pointerup', 300, { y: 20 }));
  click({ detail: 1 });
  assert.deepEqual(heard, []);
  // The next press is a press on Show.
  press(button, { clientX: 300, clientY: 20 });
  assert.deepEqual(heard, ['do']);

  // Space: down on Stop, up on Show.
  mock.timers.tick(1000);
  m.render(tree('making'));
  act(() => button.focus());
  act(() => key(button, 'keydown', ' '));
  m.render(tree('failed', 'Try again'));
  act(() => key(button, 'keyup', ' '));
  click({ detail: 0 });
  assert.deepEqual(heard, ['do']);
  // A press by a reader has no down at all, and counts for what the button is.
  click({ detail: 0 });
  assert.deepEqual(heard, ['do', 'do']);
  // The same act with another job's state between is still another act.
  m.render(tree('making'));
  act(() => pointer(button, 'pointerdown', 300, { y: 20 }));
  m.render(tree('making'));
  click({ detail: 1 });
  assert.deepEqual(heard.splice(0), ['do', 'do', 'stop']);
  // Down on Stop, and let go of elsewhere: nothing of that is remembered for the next press.
  act(() => button.focus());
  act(() => key(button, 'keydown', ' '));
  act(() => button.blur());
  m.render(tree('failed', 'Try again'));
  mock.timers.tick(1000);
  click({ detail: 0 });
  assert.deepEqual(heard, ['do']);
});

test('the second press of a double press, and a held ↵, do not press what came in its place', () => {
  const heard: string[] = [];
  const tree = (state: JobState) => h(JobRows, { jobs: [{ id: 'a', title: 'Cut', state, action: 'Try again' }], onStop: () => heard.push('stop'), onAction: () => heard.push('again') });
  const m = mount(tree('making'));
  const button = acts(m.host)[0]!;
  press(button, { clientX: 300, clientY: 20 });
  m.render(tree('stopped'));
  press(button, { clientX: 301, clientY: 20 });
  assert.deepEqual(heard, ['stop']);
  mock.timers.tick(1000);
  press(button, { clientX: 301, clientY: 20 });
  assert.deepEqual(heard, ['stop', 'again']);

  m.render(tree('making'));
  act(() => button.focus());
  const held = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', repeat: true });
  act(() => key(button, 'keydown', 'Enter'));
  m.render(tree('stopped'));
  fire(button, held);
  assert.equal(held.defaultPrevented, true, 'the browser presses nothing for it');
});

test('a job that goes on to another state is heard of once; a new one, and how far one is, are not told', () => {
  const m = mount(h(JobRows, { jobs: JOBS }));
  assert.equal(said(), '');
  m.render(h(JobRows, { jobs: JOBS.map((job) => (job.id === 'a' ? { ...job, progress: 0.9, line: 'nearly' } : job)) }));
  m.render(h(JobRows, { jobs: [...JOBS, { id: 'd', title: 'Round cut', state: 'queued' }] }));
  assert.equal(said(), '');
  m.render(h(JobRows, { jobs: [{ ...JOBS[0]!, state: 'done' }, ...JOBS.slice(1)] }));
  assert.equal(said(), 'Square film: Done');
  // Several at once are one saying, each a sentence.
  m.render(h(JobRows, { jobs: [{ ...JOBS[0]!, state: 'stopped' }, { ...JOBS[1]!, state: 'queued' }, { ...JOBS[2]!, state: 'failed', why: 'No room left.' }] }));
  assert.equal(said(), 'Square film: Stopped. Tall film: Queued. Wide cut failed: No room left.');
  // By its id, wherever it stands.
  dom.document.querySelector('[data-pop-ui-announcer]')!.textContent = '';
  m.render(h(JobRows, { jobs: [{ ...JOBS[2]!, state: 'failed', why: 'No room left.' }, { ...JOBS[0]!, state: 'stopped' }] }));
  assert.equal(said(), '');
});

test('the keyboard goes on to the next act when the one it was on is gone, or to the last before it', () => {
  const tree = (jobs: readonly Job[]) => h(JobRows, { jobs, onStop: noop, onAction: noop });
  const m = mount(tree(JOBS));
  const on = (): string | null => dom.document.activeElement!.getAttribute('aria-label');
  // Its job is done, and has no act.
  act(() => acts(m.host)[0]!.focus());
  m.render(tree([{ id: 'a', title: 'Square film', state: 'done' }, ...JOBS.slice(1)]));
  assert.equal(on(), 'Try again, Tall film');
  // Its row is taken out.
  m.render(tree([{ id: 'a', title: 'Square film', state: 'done' }, JOBS[2]!]));
  assert.equal(on(), 'Show, Wide cut');
  // The last one goes: the one before it.
  m.render(tree(JOBS));
  act(() => acts(m.host)[2]!.focus());
  m.render(tree(JOBS.slice(0, 2)));
  assert.equal(on(), 'Try again, Tall film');
  // A keyboard that is elsewhere stays there.
  const field = dom.document.createElement('input');
  m.host.after(field);
  act(() => field.focus());
  m.render(tree(JOBS.slice(0, 1)));
  assert.ok(dom.document.activeElement === field);
  field.remove();
});

test('a right click on a row, and ⇧ F10 on its act, open that job’s menu, asked for as it opens; never the browser’s', () => {
  const heard: string[] = [];
  let now = 'first';
  const menu: NonNullable<JobRowsProps['menu']> = (job) => {
    const then = now;
    return job.id === 'c' ? false : [{ id: 'forget', label: `Forget ${job.title}`, onSelect: () => void heard.push(`${job.id} ${then}`) }];
  };
  const m = mount(h(JobRows, { jobs: JOBS, onStop: noop, onAction: noop, menu }));
  now = 'last';
  assert.equal(rightClick(rows(m.host)[0]!.querySelector('.pu-jobs__title')!).defaultPrevented, true);
  const line = m.find('.pu-menu__line')!;
  assert.equal(line.querySelector('.pu-menu__word')!.textContent, 'Forget Square film');
  press(line);
  assert.deepEqual(heard, ['a last']);
  assert.ok(!m.find('.pu-menu__line'));

  act(() => acts(m.host)[1]!.focus());
  typeKey(acts(m.host)[1]!, 'F10', { shiftKey: true });
  assert.equal(m.find('.pu-menu__word')!.textContent, 'Forget Tall film');
  typeKey(m.find('.pu-menu__line')!, 'Escape');

  // No lines: nothing opens, and not the browser's either.
  assert.equal(rightClick(rows(m.host)[2]!).defaultPrevented, true);
  assert.ok(!m.find('.pu-menu__line'));
  m.render(h(JobRows, { jobs: JOBS }));
  assert.equal(rightClick(rows(m.host)[0]!).defaultPrevented, true);
});

test('what can be done with a job is asked as its menu is: one that had none as it was drawn may have one by now, and the other way', () => {
  let lines = false;
  const round: boolean[] = [];
  const none: Record<string, [] | false> = { a: [], b: false };
  const menu = (job: Job): MenuEntry[] | false => (lines ? [{ id: 'forget', label: 'Forget it', onSelect: noop }] : none[job.id]!);
  const hears = { onContextMenu: (event: ReactMouseEvent) => void round.push(event.defaultPrevented) };
  const m = mount(h('div', hears, h(JobRows, { jobs: JOBS.slice(0, 2), onStop: noop, onAction: noop, menu })));
  for (const row of rows(m.host)) {
    lines = false;
    assert.equal(rightClick(row).defaultPrevented, true, 'never the browser’s');
    assert.deepEqual([round.splice(0), m.find('.pu-menu__line') === null], [[false], true], 'the press goes on to what is round it');
    lines = true;
    rightClick(row);
    assert.equal(m.find('.pu-menu__word')?.textContent, 'Forget it');
    typeKey(m.find('.pu-menu__line')!, 'Escape');
    round.length = 0;
  }
  lines = false;
  act(() => acts(m.host)[0]!.focus());
  assert.equal(typeKey(acts(m.host)[0]!, 'F10', { shiftKey: true }).defaultPrevented, false);
  assert.ok(m.find('.pu-menu__line') === null);
});

test('a job cleared from its own menu, by a key or by a press, gives the keyboard to the row in its place, else the one before', () => {
  function Cleared(): JSX.Element {
    const [jobs, setJobs] = useState(JOBS);
    return h(JobRows, { jobs, onStop: noop, onAction: noop, menu: (job) => [{ id: 'clear', label: 'Clear', onSelect: () => setJobs((all) => all.filter((one) => one.id !== job.id)) }] });
  }
  const m = mount(h(Cleared));
  const on = (): string | null => dom.document.activeElement!.getAttribute('aria-label');
  act(() => acts(m.host)[1]!.focus());
  typeKey(acts(m.host)[1]!, 'F10', { shiftKey: true });
  typeKey(m.find('.pu-menu__line')!, 'Enter');
  assert.equal(rows(m.host).length, 2);
  assert.equal(on(), 'Show, Wide cut');
  // By a right click on the words of the last: nothing after it.
  const words = rows(m.host)[1]!.querySelector('.pu-jobs__title')!;
  act(() => pointer(words, 'pointerdown', 40, { y: 60, button: 2 }));
  rightClick(words);
  press(m.find('.pu-menu__line')!);
  assert.equal(rows(m.host).length, 1);
  assert.equal(on(), 'Stop Square film');
});

test('while the jobs are not known it draws as many still rows, and says it is busy', () => {
  const m = mount(h(JobRows, { jobs: [], loading: 3 }));
  assert.equal(m.find('.pu-jobs')!.getAttribute('aria-busy'), 'true');
  assert.equal(rows(m.host).length, 3);
  assert.ok(rows(m.host).every((row) => row.getAttribute('aria-hidden') === 'true'));
  m.render(h(JobRows, { jobs: [] }));
  assert.equal(m.find('.pu-jobs')!.children.length, 0);
});

test('mistakes of the data are drawn soberly: an id twice, a state nobody knows, no jobs at all', () => {
  const errors: unknown[] = [];
  const real = console.error;
  console.error = (...all: unknown[]) => void errors.push(all[0]);
  try {
    const m = mount(h(JobRows, { jobs: [JOBS[0]!, { ...JOBS[1]!, id: 'a' }, { id: 'x', title: 'Odd', state: 'paused' as JobState }], onStop: noop, onAction: noop }));
    assert.deepEqual(rows(m.host).map((row) => row.querySelector('.pu-jobs__state')!.textContent), ['Making', 'Failed', 'paused']);
    assert.deepEqual(errors, []);
  } finally {
    console.error = real;
  }
  assert.equal(rows(mount(h(JobRows, {} as unknown as JobRowsProps)).host).length, 0);
});

test('drawn on a server and taken over without a word', async () => {
  const errors: unknown[] = [];
  const real = console.error;
  console.error = (...all: unknown[]) => void errors.push(all[0]);
  try {
    const props: JobRowsProps = { jobs: JOBS, onStop: noop, onAction: noop, menu: () => [{ id: 'forget', label: 'Forget it', onSelect: noop }] };
    const host = dom.document.createElement('div');
    host.innerHTML = renderToString(h(JobRows, props));
    assert.match(host.innerHTML, /inline-size:40%/);
    dom.document.body.append(host);
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(host, h(JobRows, props));
    });
    assert.deepEqual(errors, []);
    act(() => root.unmount());
    host.remove();
  } finally {
    console.error = real;
  }
});

test('a job fails by itself: a press on its way to Stop is not one on what its button does then, for half a second', () => {
  const heard: string[] = [];
  const tree = (state: JobState) => h(JobRows, { jobs: [{ id: 'a', title: 'Cut', state, action: 'Try again' }], onStop: () => heard.push('stop'), onAction: () => heard.push('again') });
  const m = mount(tree('making'));
  const button = acts(m.host)[0]!;
  placeAt(button, { left: 280, top: 10, width: 60, height: 24 });
  m.render(tree('failed'));
  press(button, { clientX: 300, clientY: 20 });
  mock.timers.tick(300);
  press(button, { clientX: 300, clientY: 20 });
  assert.deepEqual(heard, []);
  mock.timers.tick(300);
  press(button, { clientX: 300, clientY: 20 });
  assert.deepEqual(heard, ['again']);
});

test('a job has just come: its button can be pressed from the first moment', () => {
  const heard: string[] = [];
  const real = dom.HTMLElement.prototype.getBoundingClientRect;
  // Its place is known as it comes, or nothing would be guarded at all.
  dom.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    return this.classList.contains('pu-jobs__act') ? ({ left: 280, right: 340, top: 10, bottom: 34, width: 60, height: 24, x: 280, y: 10 } as DOMRect) : real.call(this);
  };
  try {
    const m = mount(h(JobRows, { jobs: [{ id: 'a', title: 'Cut', state: 'making' }], onStop: (id: string) => heard.push(id) }));
    press(acts(m.host)[0]!, { clientX: 300, clientY: 20 });
    assert.deepEqual(heard, ['a']);
  } finally {
    dom.HTMLElement.prototype.getBoundingClientRect = real;
  }
});

test('a job is cleared away by itself: a press on its way to its Stop does not stop the job that stands there then', () => {
  const heard: string[] = [];
  const job = (id: string) => ({ id, title: `Cut ${id}`, state: 'making' as const });
  const tree = (...ids: string[]) => h(JobRows, { jobs: ids.map(job), onStop: (id: string) => heard.push(id) });
  const m = mount(tree('a', 'b'));
  const [first, second] = acts(m.host) as [HTMLButtonElement, HTMLButtonElement];
  placeAt(first, { left: 280, top: 10, width: 60, height: 24 });
  placeAt(second, { left: 280, top: 50, width: 60, height: 24 });
  m.render(tree('b'));
  placeAt(second, { left: 280, top: 10, width: 60, height: 24 });
  press(second, { clientX: 300, clientY: 20 });
  mock.timers.tick(400);
  press(second, { clientX: 300, clientY: 20 });
  assert.deepEqual(heard, []);
  // A key is pressed on what has the focus, and that is no other job's button.
  fire(second, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
  assert.deepEqual(heard.splice(0), ['b']);
  mock.timers.tick(200);
  press(second, { clientX: 300, clientY: 20 });
  assert.deepEqual(heard, ['b']);
});
