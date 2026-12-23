// A draft: every 300 ms and no more often while a text changes, and at once as its field is left, as the page is hidden or
// closed, and as the part goes; each chat's under its own name; a browser that refuses its storage changes nothing else.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { useTestClock } from './clock.test-helper.ts';
import { chat, tidy, WAYS } from './composer.test-helper.ts';
import { DRAFT_MS, readDraft, writeDraft } from './composer-draft.ts';
import { watchListeners } from './render.test-helper.ts';

useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  tidy();
  mock.timers.reset();
});

const pass = (ms: number): void => act(() => mock.timers.tick(ms));
const kept = (key = 'k'): string | null => dom.sessionStorage.getItem(key);
/** The page's storage with another way to write, or to take away. Returns the way back. */
function instead(name: 'setItem' | 'removeItem', make: (own: (...args: string[]) => void) => (...args: string[]) => void): () => void {
  const own = dom.sessionStorage[name] as (...args: string[]) => void;
  const put = (value: unknown): void => void Object.defineProperty(dom.sessionStorage, name, { configurable: true, writable: true, value });
  put(make(own));
  return () => put(own);
}
/** How often the page's storage is written to while `run` runs. */
function writes(run: () => void): number {
  let count = 0;
  const back = (['setItem', 'removeItem'] as const).map((name) =>
    instead(name, (own) => (...args) => {
      count += 1;
      own(...args);
    }),
  );
  try {
    run();
  } finally {
    for (const stop of back) stop();
  }
  return count;
}

test('while it changes it is written every 300 ms and no more often, with the text as it is then', () => {
  for (const way of WAYS) {
    const c = chat({ draftKey: 'k' }, way);
    c.focus();
    const count = writes(() => {
      for (let i = 0; i < 30; i += 1) {
        c.type('a');
        c.tick();
        pass(50);
      }
      pass(DRAFT_MS);
    });
    assert.equal(kept(), 'a'.repeat(30), way);
    assert.ok(count >= 4 && count <= 6, `${way}: written ${count} times in 1500 ms`);
    assert.equal(writes(() => pass(5000)), 0, `${way}: nothing is written where nothing changes`);
    tidy();
  }
});

test('it is written at once as the field is left, as the page is hidden or left, and as the part goes', () => {
  const hidden = (state: string): void => {
    Object.defineProperty(dom.document, 'visibilityState', { configurable: true, value: state });
    act(() => void dom.document.dispatchEvent(new dom.Event('visibilitychange')));
  };
  const ends: Record<string, (c: ReturnType<typeof chat>) => void> = {
    'the field is left': (c) => act(() => c.field().blur()),
    'the page is hidden': () => hidden('hidden'),
    'the page is left': () => act(() => void dom.dispatchEvent(new dom.Event('pagehide'))),
    'the part goes': (c) => c.unmount(),
    'another chat is shown': (c) => c.set({ draftKey: 'other' }),
    'it has no name any more': (c) => c.set({ draftKey: undefined }),
  };
  for (const [name, end] of Object.entries(ends)) {
    const c = chat({ draftKey: 'k' });
    c.focus();
    c.type('half');
    assert.equal(kept(), null, name);
    end(c);
    assert.equal(kept(), 'half', name);
    tidy();
    delete (dom.document as unknown as Record<string, unknown>).visibilityState;
  }
  // Shown again is not hidden.
  const c = chat({ draftKey: 'k' });
  c.focus();
  c.type('x');
  hidden('visible');
  assert.equal(kept(), null);
  delete (dom.document as unknown as Record<string, unknown>).visibilityState;
});

test('what is sent, or taken away by hand, is gone from it at once, and a reload finds nothing', () => {
  for (const way of WAYS) {
    const c = chat({ draftKey: 'k' }, way);
    c.focus();
    c.type('go');
    c.tick();
    pass(DRAFT_MS);
    assert.equal(kept(), 'go', way);
    c.key('Enter');
    assert.equal(kept(), null, `${way}: before the application has answered`);
    c.tick();
    pass(DRAFT_MS * 2);
    assert.equal(kept(), null, way);
    c.type('x');
    c.tick();
    pass(DRAFT_MS);
    c.key('Backspace');
    assert.equal(kept(), null, way);
    tidy();
  }
});

test('without a name nothing is written, and nothing listens', () => {
  chat().unmount();
  const watch = watchListeners();
  try {
    const c = chat();
    const without = watch.live();
    c.focus();
    assert.equal(
      writes(() => {
        c.type('abc');
        pass(DRAFT_MS * 2);
        act(() => c.field().blur());
      }),
      0,
    );
    c.set({ draftKey: 'k' });
    assert.equal(watch.live(), without + 2, 'the page hidden, the page left');
    c.set({ draftKey: undefined });
    assert.equal(watch.live(), without);
  } finally {
    watch.stop();
  }
});

test('a browser that refuses its storage: the text is kept while the page lasts, and nothing else is different', () => {
  const back = instead('setItem', () => () => {
    throw new Error('no room');
  });
  try {
    const c = chat({ draftKey: 'full' });
    c.focus();
    c.type('kept anyway');
    pass(DRAFT_MS);
    c.set({ draftKey: 'other' });
    assert.equal(c.text(), '');
    c.set({ draftKey: 'full' });
    assert.equal(c.text(), 'kept anyway');
    c.key('Enter');
    assert.deepEqual(c.heard.sent.map((m) => m.text), ['kept anyway']);
    c.set({ draftKey: 'other' });
    c.set({ draftKey: 'full' });
    assert.equal(c.text(), '', 'and what was sent is gone');
  } finally {
    back();
  }
  const none = { get sessionStorage(): Storage { throw new Error('not in this frame'); } } as unknown as Window;
  assert.equal(readDraft(none, 'x'), '');
  writeDraft(none, 'x', 'words');
  assert.equal(readDraft(none, 'x'), 'words');
  writeDraft(none, 'x', '');
  assert.equal(readDraft(none, 'x'), '');
  assert.equal(readDraft(null, 'y'), '', 'no page yet');
});
