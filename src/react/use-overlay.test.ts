// useOverlay on a plain page: where the keyboard goes as an overlay of the application's own closes. Back to what opened
// it, over a page a modal one had made inert, by Esc and by the application itself; not after a press outside it, not
// when the application has put it elsewhere, and not from one that is still open. Over the library's own surfaces:
// library-presses.test.ts.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, press, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useOverlay } from './use-overlay.ts';

afterEach(cleanup);

type How = 'escape' | 'outside';
/** `stays`: the closed overlay is left in the page (as one that fades out is). `heard` answers false to keep it open. */
function Page(props: { modal?: boolean; stays?: boolean; startOpen?: boolean; heard?: (how: How) => boolean | void; then?: () => void }): ReactNode {
  const [open, setOpen] = useState(props.startOpen ?? false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const surface = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  useOverlay(open, surface, {
    opener,
    ...(props.modal ? { modal: true } : {}),
    onClose: (how) => {
      if (props.heard?.(how) !== false) setOpen(false);
    },
  });
  // The application gives the focus as it opens, before the hook looks.
  useLayoutEffect(() => {
    if (open) field.current?.focus();
    else props.then?.();
  }, [open]);
  const inside = open || props.stays ? h('div', { ref: surface, id: 'own' }, h('input', { ref: field, id: 'field' }), h('button', { id: 'done', type: 'button', onClick: () => setOpen(false) }, 'Done')) : null;
  return h(
    'main',
    null,
    h('button', { id: 'opener', type: 'button', ref: opener, onClick: () => setOpen(true) }, 'Names'),
    h('input', { id: 'other' }),
    createPortal(inside, dom.document.body as unknown as Element),
  );
}
const q = <E extends HTMLElement = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector);
const active = () => dom.document.activeElement;
/** What the hook leaves for after the commit. */
const settled = () => act(async () => void (await Promise.resolve()));
const open = async () => {
  press(q('#opener')!);
  await settled();
  same(active(), q('#field'), 'the keyboard is in it');
};

test('closed by Esc or by the application, an overlay gives the keyboard back to what opened it, modal or not, taken out of the page or left in it', async () => {
  for (const modal of [false, true])
    for (const stays of [false, true])
      for (const how of ['Esc', 'its Done'] as const) {
        const where = `${modal ? 'modal' : 'not modal'}, ${stays ? 'left in the page' : 'taken out'}, ${how}`;
        mount(h(Page, { modal, stays }));
        await open();
        assert.equal(q('main')!.closest('[inert]') !== null, modal, where);
        if (how === 'Esc') typeKey(q('#field')!, 'Escape');
        else {
          act(() => q('#done')!.focus());
          press(q('#done')!);
        }
        await settled();
        assert.ok(q('[inert]') === null, `${where}: the page is live`);
        same(active(), q('#opener'), where);
        cleanup();
      }
});

test('a press outside leaves the keyboard where the press puts it: on a field, or on nothing', async () => {
  for (const on of ['#other', 'body'] as const) {
    const how: How[] = [];
    mount(h(Page, { heard: (x) => void how.push(x) }));
    await open();
    // As a browser does after the pointerdown, unless something stops it.
    press(q(on)!);
    if (on === '#other') act(() => q('#other')!.focus());
    await settled();
    assert.deepEqual([how, q('#own') === null], [['outside'], true]);
    same(active(), q(on), on);
    cleanup();
  }
});

test('a press outside that the application does not close it for is forgotten: closed by Esc after it, the keyboard goes back', async () => {
  mount(h(Page, { heard: (how) => how === 'escape' }));
  await open();
  press(q('#other')!);
  await act(async () => void (await new Promise((done) => setTimeout(done, 5))));
  assert.ok(q('#own') !== null, 'still open');
  typeKey(q('#field')!, 'Escape');
  await settled();
  same(active(), q('#opener'));
});

test('the application puts the keyboard elsewhere as it closes: it stays there', async () => {
  for (const modal of [false, true]) {
    let closed = false;
    mount(h(Page, { modal, heard: () => void (closed = true), then: () => closed && queueMicrotask(() => q('#other')!.focus()) }));
    await open();
    typeKey(q('#field')!, 'Escape');
    await settled();
    await settled();
    same(active(), q('#other'), modal ? 'modal' : 'not modal');
    cleanup();
  }
});

test('an overlay open from the start keeps the keyboard while React, in development, takes its effects down and up again', async () => {
  for (const modal of [false, true]) {
    mount(h(StrictMode, null, h(Page, { startOpen: true, modal })));
    await settled();
    same(active(), q('#field'), modal ? 'modal' : 'not modal');
    typeKey(q('#field')!, 'Escape');
    await settled();
    same(active(), q('#opener'), 'and gives it back as it closes');
    cleanup();
  }
});
