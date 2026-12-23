// MayBeCut: words that are cut are said whole where a person asks, by the pointer or by the keyboard, and words that are
// not cut are not said twice.
import { dom } from './dom.test-helper.ts';
import { cleanup, focusByKeys, hover, leave, mount } from './render.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { JobRows } from './job-rows.ts';
import { MayBeCut } from './may-be-cut.ts';
import { Talk } from './talk.ts';

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  cleanup();
  mock.timers.tick(1000);
  mock.timers.reset();
});

const shown = (): string | undefined => dom.document.querySelector('.pu-tooltip')?.textContent ?? undefined;
const wait = (ms = 400): void => act(() => mock.timers.tick(ms));
/** The words need this much room and have 100 px. */
const need = (words: Element, width: number): void =>
  void Object.defineProperties(words, { scrollWidth: { configurable: true, value: width }, clientWidth: { configurable: true, value: 100 } });

test('a line that is cut says itself whole under the pointer; measured each time it is come to, and never before', () => {
  const heard: string[] = [];
  const m = mount(h(MayBeCut, { label: 'All of the words', at: 'b', children: h('p', { onPointerEnter: () => heard.push('over'), onFocus: () => heard.push('focus') }, h('b', null, 'All of the words')) }));
  const line = m.find('p')!;
  const words = m.find('b')!;
  need(words, 100);
  hover(line);
  wait();
  assert.equal(shown(), undefined, 'it is all there to be read');
  leave(line);
  need(words, 180);
  wait(1000);
  hover(line);
  wait();
  assert.equal(shown(), 'All of the words');
  leave(line);
  wait(1000);
  assert.equal(shown(), undefined);
  // What the line did by itself it still does.
  focusByKeys(line.appendChild(dom.document.createElement('button')));
  assert.deepEqual(heard, ['over', 'over', 'focus']);
});

test('a line that is the words themselves', () => {
  const m = mount(h(MayBeCut, { label: 'All of the words', children: h('b', null, 'All of the words') }));
  const line = m.find('b')!;
  need(line, 180);
  hover(line);
  wait();
  assert.equal(shown(), 'All of the words');
});

test('a job’s title that is cut is read whole from anywhere on its row, and with the keyboard on its act', () => {
  const m = mount(h(JobRows, { jobs: [{ id: 'a', title: 'The square cut of the second scene', state: 'making' }, { id: 'b', title: 'Short', state: 'making' }], onStop: () => undefined }));
  const [first, second] = Array.from(m.host.querySelectorAll<HTMLElement>('.pu-jobs__row'));
  need(first!.querySelector('.pu-jobs__title')!, 300);
  hover(first!);
  wait();
  assert.equal(shown(), 'The square cut of the second scene');
  leave(first!);
  wait(1000);
  hover(second!);
  wait();
  assert.equal(shown(), undefined);
  leave(second!);
  wait(1000);
  focusByKeys(first!.querySelector('button')!);
  wait(0);
  assert.equal(shown(), 'The square cut of the second scene');
});

test('so are a change of an answer’s and a thing that went with a message', () => {
  const m = mount(
    h(Talk, {
      turns: [
        { kind: 'said', id: 's', text: 'Like this.', attachments: [{ id: 'p', label: 'A very long name of a picture.png' }] },
        { kind: 'answer', id: 'a', by: 'Ada', state: 'done', text: 'Done.', changes: [{ id: 'c', label: 'Eased the light behind the title with one long curve', where: 'Scene 1' }] },
      ],
      onGoTo: () => undefined,
    }),
  );
  for (const [line, words, all] of [
    ['.pu-talk__thing', '.pu-talk__name', 'A very long name of a picture.png'],
    ['.pu-talk__change', '.pu-talk__what', 'Eased the light behind the title with one long curve'],
  ] as const) {
    need(m.find(words)!, 300);
    hover(m.find(line)!);
    wait();
    assert.equal(shown(), all);
    leave(m.find(line)!);
    wait(1000);
  }
});
