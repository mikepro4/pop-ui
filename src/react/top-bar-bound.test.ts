// The bar alone crossing its phone bound. Its form changes inside the observer's report, and with it the size of the
// box and of the parts the observer watches, which a browser leaves undelivered and reports as an error event on the
// window. So for that one change nothing is watched: the form is settled at once (before the frame is painted), and
// the box and its parts are watched again the frame after. Any other change is settled with everything watched.
import { dom } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { TopBar } from './top-bar.ts';

useTestClock();

/** A ResizeObserver that tells what it watches, and what it watched when each of its reports ended. */
function recordingObserver() {
  const before = (dom as unknown as { ResizeObserver: unknown }).ResizeObserver;
  const all: { callback: () => void; targets: Set<Element> }[] = [];
  class Recording {
    entry: { callback: () => void; targets: Set<Element> };
    constructor(callback: () => void) {
      this.entry = { callback, targets: new Set() };
      all.push(this.entry);
    }
    observe(target: Element): void {
      this.entry.targets.add(target);
    }
    unobserve(target: Element): void {
      this.entry.targets.delete(target);
    }
    disconnect(): void {
      this.entry.targets.clear();
    }
  }
  Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: Recording });
  const painted: string[] = [];
  return {
    /** The form as each report ended, the latest last. */
    painted: () => painted.at(-1),
    /** Reports to every observer that watches something; how many targets each watched as its report ended. */
    report(): number[] {
      const after: number[] = [];
      act(() => {
        for (const entry of all) {
          if (!entry.targets.size) continue;
          entry.callback();
          after.push(entry.targets.size);
          // Read as the report ends, before anything else runs: the form the frame would be painted with.
          painted.push(dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone') ? 'phone' : 'desk');
        }
      });
      return after;
    },
    watched: () => all.reduce((n, e) => n + e.targets.size, 0),
    undo: () => Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: before }),
  };
}

let width = 1000;
const own = Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, 'offsetWidth');
Object.defineProperty(dom.HTMLElement.prototype, 'offsetWidth', {
  configurable: true,
  get(this: HTMLElement) {
    return this.classList.contains('pu-topbar') ? width : 0;
  },
});
let undo: (() => void) | null = null;
afterEach(() => {
  cleanup();
  undo?.();
  undo = null;
});
test.after(() => {
  if (own) Object.defineProperty(dom.HTMLElement.prototype, 'offsetWidth', own);
});

const form = () => (dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone') ? 'phone' : 'desk');

test('crossing the phone bound: the form changes at once with nothing watched, and everything is watched again the frame after', async () => {
  const ro = recordingObserver();
  undo = ro.undo;
  width = 1000;
  mount(h(TopBar, { title: 'Spring launch', menu: [{ id: 'all', label: 'All projects' }] }));
  assert.equal(form(), 'desk');
  const watching = ro.watched();
  assert.ok(watching > 0, 'the box and its parts are watched');
  // Down across the bound, in one report.
  width = 600;
  assert.deepEqual(ro.report(), [0], 'nothing watched as the report that changed the form ends');
  assert.equal(ro.painted(), 'phone', 'the phone’s form as the report ends: the frame is painted with it');
  await frame();
  assert.ok(ro.watched() > 0, 'the frame after, the box and its parts are watched again');
  // A change inside the phone's form keeps everything watched.
  width = 590;
  assert.ok((ro.report()[0] ?? 0) > 0);
  // Up across the bound: the same.
  width = 1000;
  assert.deepEqual(ro.report(), [0]);
  assert.equal(ro.painted(), 'desk');
  await frame();
  assert.ok(ro.watched() > 0);
  // A change of width inside the desk's form keeps everything watched as its report ends.
  width = 990;
  assert.ok((ro.report()[0] ?? 0) > 0);
});

test('a bar whose form is given, or a shell’s, never stops watching: it has no bound of its own to cross', () => {
  const ro = recordingObserver();
  undo = ro.undo;
  width = 1000;
  mount(h(TopBar, { title: 'Spring launch', form: 'desk', menu: [{ id: 'all', label: 'All projects' }] }));
  width = 600;
  assert.ok((ro.report()[0] ?? 0) > 0);
  assert.equal(form(), 'desk');
});

test('a drawing that changes nothing of the bar reads nothing of the page; other words, or another part, are measured', () => {
  const ro = recordingObserver();
  undo = ro.undo;
  width = 1000;
  let read = 0;
  const box = dom.HTMLElement.prototype.getBoundingClientRect;
  dom.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    if (this.classList.contains('pu-topbar')) read++;
    return box.call(this);
  };
  try {
    const bar = (title: string, more = false) => h(TopBar, { title, menu: [{ id: 'all', label: 'All projects' }], actions: more ? [{ id: 'share', node: h('b', null, 'Share'), keep: true }] : [], status: h('i', null, 'Saved') });
    const page = mount(bar('Spring launch'));
    const first = read;
    assert.ok(first > 0);
    for (let i = 0; i < 5; i++) page.render(bar('Spring launch'));
    assert.equal(read, first, 'five drawings of the same');
    page.render(bar('Summer launch'));
    const words = read;
    assert.ok(words > first, 'other words');
    page.render(bar('Summer launch', true));
    assert.ok(read > words, 'another part');
  } finally {
    dom.HTMLElement.prototype.getBoundingClientRect = box;
  }
});
