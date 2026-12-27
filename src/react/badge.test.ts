// Badge: a count as a person writes it and the whole of it said, a word, a dot; nothing drawn where there is nothing to
// say; what a reader hears in place of what is seen; its tone or its kind; hung off its parent; and that it never acts.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, createRef, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { Badge, type BadgeProps } from './badge.ts';
import { focusables } from './focus.ts';
import { Skeleton } from './skeleton.ts';

const doc = dom.document;
afterEach(() => {
  cleanup();
  doc.documentElement.lang = '';
});

const one = (props: BadgeProps): HTMLElement | null => mount(h(Badge, props)).host.firstElementChild as HTMLElement | null;
/** What is seen of it, and what a reader hears: the same words, unless some of them are for one of the two alone. */
function read(badge: Element | null): { seen: string; heard: string } | null {
  if (!badge) return null;
  const seen = badge.querySelector('.pu-badge__word')?.textContent ?? '';
  const parts = Array.from(badge.children).filter((c) => c.getAttribute('aria-hidden') !== 'true');
  return { seen, heard: badge.getAttribute('aria-hidden') === 'true' ? '' : parts.map((c) => c.textContent).join('') };
}

test('a count over ninety-nine says 99+, and a reader hears every figure of it', () => {
  const said = [1, 12, 99, 100, 120, 2839, 133_417].map((count) => read(one({ count })));
  assert.deepEqual(said, [
    { seen: '1', heard: '1' },
    { seen: '12', heard: '12' },
    { seen: '99', heard: '99' },
    { seen: '99+', heard: '100' },
    { seen: '99+', heard: '120' },
    { seen: '99+', heard: '2,839' },
    { seen: '99+', heard: '133,417' },
  ]);
});

test('max is the application’s: nine for a small icon, a round thousand, or none at all', () => {
  assert.deepEqual(read(one({ count: 10, max: 9 })), { seen: '9+', heard: '10' });
  assert.deepEqual(read(one({ count: 9, max: 9 })), { seen: '9', heard: '9' });
  assert.deepEqual(read(one({ count: 10, max: 9.5 })), { seen: '9+', heard: '10' }, 'over nine and a half is over nine: never more than there are');
  assert.deepEqual(read(one({ count: 2839, max: 999 })), { seen: '999+', heard: '2,839' });
  const all = [100, 2839, 133_417].map((count) => read(one({ count, max: Infinity })));
  assert.deepEqual(all, [{ seen: '100', heard: '100' }, { seen: '2,839', heard: '2,839' }, { seen: '133k', heard: '133,417' }], 'written short, said whole');
});

test('nothing to say draws nothing: no count, a count that is not one, a word that is not there', () => {
  for (const count of [0, -3, 0.4, NaN]) assert.ok(one({ count }) === null, `a count of ${count}`);
  assert.ok(one({ count: 0, dot: true, label: 'unread' }) === null, 'nor is a dot drawn for none');
  for (const children of [undefined, null, false, true, ''] as ReactNode[]) assert.ok(one({ children }) === null, `a word that is ${String(children)}`);
  assert.deepEqual(read(one({ count: 2.7 })), { seen: '2', heard: '2' }, 'a part of one is not one');
  assert.deepEqual(read(one({ children: 0 })), { seen: '0', heard: '0' }, 'a word may be a nought');
});

test('its label is heard in place of what is seen, of a count, a word and a dot', () => {
  assert.deepEqual(read(one({ count: 3, label: '3 unread' })), { seen: '3', heard: '3 unread' });
  assert.deepEqual(read(one({ count: 120, label: '120 unread' })), { seen: '99+', heard: '120 unread' });
  assert.deepEqual(read(one({ children: 'K', label: 'keyed in time' })), { seen: 'K', heard: 'keyed in time' });
  assert.deepEqual(read(one({ children: 'Draft' })), { seen: 'Draft', heard: 'Draft' });
  assert.deepEqual(read(one({ dot: true, label: 'holds keys' })), { seen: '', heard: 'holds keys' });
});

test('a dot of which nothing is said is hidden from a reader; one that stands for a count says the count', () => {
  const dot = one({ dot: true, tone: 'key' })!;
  assert.equal(dot.getAttribute('aria-hidden'), 'true');
  assert.ok(dot.querySelector('.pu-badge__dot[data-pu-round]') !== null && dot.querySelector('.pu-badge__word') === null);
  assert.deepEqual([3, 2839].map((count) => read(one({ dot: true, count }))), [{ seen: '', heard: '3' }, { seen: '', heard: '2,839' }]);
});

test('a tone or a kind, never both; words and counts are neutral unless they are told', () => {
  const marks = (props: BadgeProps) => ['data-form', 'data-tone', 'data-pu-kind-hue', 'data-on'].map((name) => one(props)!.getAttribute(name));
  assert.deepEqual(marks({ children: 'Draft' }), ['word', 'neutral', null, null]);
  assert.deepEqual(marks({ count: 3, tone: 'danger' }), ['count', 'danger', null, null]);
  assert.deepEqual(marks({ children: 'Shape', hue: 2, tone: 'danger' }), ['word', null, '2', null]);
  assert.deepEqual(marks({ dot: true, hue: 'group', hung: true }), ['dot', null, 'group', '']);
});

test('a count that is not known yet: a still well in its place, of which nothing is said', () => {
  const badge = one({ loading: true, count: 3, hung: true, label: '3 unread' })!;
  assert.equal(badge.getAttribute('data-form'), 'loading');
  assert.equal(badge.getAttribute('data-on'), '');
  assert.equal(badge.textContent, '');
  const well = badge.firstElementChild!;
  assert.deepEqual([badge.children.length, well.getAttribute('data-shape'), well.getAttribute('aria-hidden')], [1, 'round', 'true']);
  // The count comes where the well stood, in the same element: what it hangs off is not drawn anew.
  const m = mount(h('span', null, 'Chat', h(Badge, { loading: true, hung: true })));
  const chat = m.host.firstElementChild!;
  m.render(h('span', null, 'Chat', h(Badge, { count: 3, hung: true })));
  assert.ok(m.host.firstElementChild === chat);
  assert.deepEqual(read(chat.querySelector('.pu-badge')), { seen: '3', heard: '3' });
});

test('it never acts: no role, no stop of the keyboard, nothing to press, and its element is given', () => {
  const ref = createRef<HTMLSpanElement>();
  const m = mount(h('div', null, h(Badge, { ref, count: 3, label: '3 unread' }), h(Badge, { dot: true, label: 'new' }), h(Badge, { children: 'Draft' }), h(Badge, { loading: true })));
  assert.equal(focusables(m.host).length, 0);
  assert.equal(m.host.querySelectorAll('[role], [tabindex], [title]').length, 0);
  assert.equal(ref.current?.className, 'pu-badge');
});

test('in a page read the other way an English word is cut at its own end, and 99+ has its plus after it', () => {
  const way = (props: BadgeProps) => one(props)!.querySelector('.pu-badge__word')!.getAttribute('dir');
  assert.equal(way({ children: 'Waiting for the others' }), 'auto');
  assert.equal(way({ count: 120 }), 'ltr');
  assert.equal(way({ count: 99 }), null, 'the page’s own short form, which may hold words, is read as the page is');
});

test('written in the page’s language, and anew when the page changes it', async () => {
  doc.documentElement.lang = 'de';
  const m = mount(h('p', null, h(Badge, { count: 2839, max: Infinity }), h(Badge, { count: 2839 })));
  const now = (): unknown[] => Array.from(m.host.querySelectorAll('.pu-badge')).map(read);
  assert.deepEqual(now(), [{ seen: '2.839', heard: '2.839' }, { seen: '99+', heard: '2.839' }]);
  await act(async () => {
    doc.documentElement.lang = 'en';
  });
  assert.deepEqual(now(), [{ seen: '2,839', heard: '2,839' }, { seen: '99+', heard: '2,839' }]);
});

test('the page’s language is watched once for all who write by it, and no longer than they are there', () => {
  const Real = globalThis.MutationObserver;
  // The page's theme is watched as well, for as long as any part is there: not what this counts.
  mount(h(Skeleton, {}));
  const log: string[] = [];
  globalThis.MutationObserver = class {
    observe(target: unknown): void {
      log.push(target === doc.documentElement ? 'watch' : 'other');
    }
    disconnect(): void {
      log.push('end');
    }
    takeRecords(): MutationRecord[] {
      return [];
    }
  } as unknown as typeof MutationObserver;
  try {
    const m = mount(h('p', null, [1, 2, 3].map((count) => h(Badge, { key: count, count }))));
    assert.deepEqual(log, ['watch']);
    m.render(h('p', null, h(Badge, { key: 1, count: 1 })));
    assert.deepEqual(log, ['watch'], 'one is still there');
    m.unmount();
    assert.deepEqual(log, ['watch', 'end']);
    mount(h(Badge, { count: 1 }));
    assert.deepEqual(log, ['watch', 'end', 'watch'], 'and begun again for the next');
    cleanup();
  } finally {
    globalThis.MutationObserver = Real;
  }
});

test('a server, which does not know the page’s language, and the browser draw the same first markup, without a word', async () => {
  const tree = h('p', null, h(Badge, { count: 2839, max: Infinity }), h(Badge, { count: 120, hung: true }), h(Badge, { dot: true, label: 'new' }), h(Badge, { children: 'Draft', hue: 3 }), h(Badge, { loading: true }), h(Badge, { count: 0 }));
  const html = renderToString(tree);
  assert.match(html, /2,839/);
  assert.match(html, /<span class="pu-badge" data-form="count" data-tone="neutral" data-on=""><span class="pu-badge__word" dir="ltr" aria-hidden="true">99\+<\/span><span class="pu-badge__said">120<\/span><\/span>/);
  doc.documentElement.lang = 'de';
  const host = doc.createElement('div');
  host.innerHTML = html;
  doc.body.append(host);
  const wrong: unknown[] = [];
  const { error } = console;
  console.error = (...args: unknown[]) => wrong.push(args[0]);
  let root!: ReturnType<typeof hydrateRoot>;
  await act(async () => void (root = hydrateRoot(host, tree, { onRecoverableError: (e) => wrong.push(e) })));
  console.error = error;
  assert.equal(wrong.length, 0, String(wrong[0] ?? ''));
  assert.equal(host.querySelector('.pu-badge__word')!.textContent, '2.839', 'then in the page’s own');
  act(() => root.unmount());
  host.remove();
});
