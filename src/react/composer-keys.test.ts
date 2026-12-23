// The composer's keys by the one matcher: ⌘ ↵ is Ctrl ↵ off a Mac and nothing else; and with its list open, as under any
// menu, nothing bound under it is heard.
import { dom } from './dom.test-helper.ts';
import { chat, tidy } from './composer.test-helper.ts';
import { type } from './typist.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, type ReactNode } from 'react';
import { useKeys } from './use-keys.ts';

useTestClock();
afterEach(tidy);

test('⌘ ↵ sends on a Mac, Ctrl ↵ elsewhere, and not the other way round', () => {
  for (const [os, held, sent] of [['mac', '⌘', 1], ['mac', '⌃', 0], ['windows', 'Ctrl', 1], ['windows', 'Win', 0]] as const) {
    const t = chat({}, 'at once', { os });
    t.focus();
    t.type('Slower');
    type(t.field(), [held, 'Enter', 'Enter']);
    assert.equal(t.heard.sent.length, sent, `${os}: ${held}`);
    tidy();
  }
});

test('with the list under a slash open nothing bound under it is heard; closed, it is again', () => {
  const heard: string[] = [];
  const Page = ({ children }: { children: ReactNode }): ReactNode => {
    useKeys([{ keys: '⌘ K', inFields: true, run: () => void heard.push('search') }]);
    return children;
  };
  const t = chat({ addMenu: [{ id: 'file', label: 'A file', onSelect() {} }] }, 'at once', { round: (node) => h(Page, null, node) });
  t.focus();
  type(t.field(), ['⌘', 'k', 'KeyK', 75]);
  assert.deepEqual(heard, ['search']);
  t.type('/');
  assert.ok(dom.document.querySelector('.pu-slashlist') !== null);
  type(t.field(), ['⌘', 'k', 'KeyK', 75]);
  assert.deepEqual(heard, ['search'], 'under the list');
  t.key('Escape');
  type(t.field(), ['⌘', 'k', 'KeyK', 75]);
  assert.deepEqual(heard, ['search', 'search']);
});
