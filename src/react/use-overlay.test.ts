// useOverlay on a plain page, over a Sheet and over a Popover: where the keyboard goes as an overlay of the application's
// own closes. Back to what opened it, over a page a modal one had made inert, by Esc and by the application itself; not
// when the application has put it elsewhere, and not from one that is still open. After a press on the page it stays
// where that puts it; a press on a dimmed page, or beside a modal one, gives it back, and presses nothing that it
// uncovers. Over the library browser: library-presses.test.ts.
import { dom } from './dom.test-helper.ts';
import { pressDown, pressWhere } from './press-where.test-helper.ts';
import { cleanup, mount, press, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, StrictMode, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Popover } from './popover.ts';
import { Sheet } from './sheet.ts';
import { useOverlay } from './use-overlay.ts';

afterEach(cleanup);

type How = 'escape' | 'outside';
type PageProps = {
  modal?: boolean;
  startOpen?: boolean;
  /** The closed overlay is left in the page, as one that fades out is. */
  stays?: boolean;
  /** The page dimmed by the application: beside the overlay, or round it, as its parent. */
  dim?: 'beside' | 'round';
  /** Answers false to keep it open. */
  heard?: (how: How) => boolean | void;
  /** It says that a press outside leaves it open. */
  says?: 'stays';
  /** The application closes it itself as a touch ends, wherever. */
  atTouchEnd?: boolean;
  then?: () => void;
  /** Its opener is not named, or it is gone, or off, by now. */
  opener?: 'unnamed' | 'gone' | 'off';
  /** The field is given the focus as it is made, and never again. */
  once?: boolean;
  /** A click came to the button of the page, or to the dimmed page. */
  clicked?: (on: 'under' | 'dim') => void;
};
function Page(props: PageProps): ReactNode {
  const [open, setOpen] = useState(props.startOpen ?? false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const surface = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  useOverlay(open, surface, {
    ...(props.opener === 'unnamed' ? {} : { opener }),
    ...(props.modal ? { modal: true } : {}),
    ...(props.says ? { stays: true } : {}),
    onClose: (how) => {
      if (props.heard?.(how) !== false) setOpen(false);
    },
  });
  // The application gives the focus as it opens, before the hook looks.
  useLayoutEffect(() => {
    if (open && !props.once) field.current?.focus();
    else if (!open) props.then?.();
  }, [open]);
  useEffect(() => {
    if (!props.atTouchEnd) return;
    const shut = () => setOpen(false);
    dom.addEventListener('touchend', shut);
    return () => dom.removeEventListener('touchend', shut);
  }, []);
  const own = h('div', { key: 'own', ref: surface, id: 'own' }, h('input', { ref: field, id: 'field', autoFocus: props.once }), h('button', { id: 'done', type: 'button', onClick: () => setOpen(false) }, 'Done'));
  const dim = { key: 'dim', id: 'dim', onClick: () => props.clicked?.('dim') };
  const drawn = !props.dim ? own : props.dim === 'round' ? h('div', dim, own) : h(Fragment, null, h('div', dim), own);
  return h(
    'main',
    null,
    h('section', { id: 'place', tabIndex: -1 }, props.opener === 'gone' ? null : h('button', { id: 'opener', type: 'button', ref: opener, disabled: props.opener === 'off', onClick: () => setOpen(true) }, 'Names')),
    h('input', { id: 'other', onKeyDown: (event) => event.key === 'ArrowDown' && setOpen(true) }),
    h('button', { id: 'under', type: 'button', onClick: () => props.clicked?.('under') }, 'Under'),
    createPortal(open || props.stays ? drawn : null, dom.document.body as unknown as Element),
  );
}
const q = <E extends HTMLElement = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector);
const active = () => dom.document.activeElement;
/** What the hook leaves for after the commit. */
const settled = () => act(async () => void (await Promise.resolve()));
const open = async () => {
  act(() => q('#opener')!.focus());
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
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const on of ['#other', 'body'] as const) {
      const how: How[] = [];
      mount(h(Page, { heard: (x) => void how.push(x) }));
      await open();
      // As a browser does after the pointerdown, unless something stops it.
      press(q(on)!);
      if (on === '#other') act(() => q('#other')!.focus());
      await settled();
      act(() => mock.timers.tick(100));
      assert.deepEqual([how, q('#own') === null], [['outside'], true]);
      same(active(), q(on), on);
      cleanup();
    }
  } finally {
    mock.timers.reset();
  }
});

test('a press outside that the application does not close it for is forgotten: closed by Esc after it, the keyboard goes back', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    mount(h(Page, { heard: (how) => how === 'escape' }));
    await open();
    press(q('#other')!);
    act(() => mock.timers.tick(1));
    assert.ok(q('#own') !== null, 'still open');
    typeKey(q('#field')!, 'Escape');
    await settled();
    same(active(), q('#opener'));
  } finally {
    mock.timers.reset();
  }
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

test('React in development, and a field that is given the keyboard once, as it is made: the overlay does not give it back while it is open', async () => {
  mount(h(StrictMode, null, h(Page, { startOpen: true, modal: true, once: true })));
  await settled();
  same(active(), q('#field'));
});

test('no opener named: the keyboard goes back to what had it as the overlay opened, modal or not', async () => {
  for (const modal of [false, true]) {
    mount(h(Page, { modal, opener: 'unnamed' }));
    await open();
    typeKey(q('#field')!, 'Escape');
    await settled();
    same(active(), q('#opener'), modal ? 'modal' : 'not modal');
    cleanup();
  }
});

test('no opener named, opened from one control and then from another: the keyboard goes back to the one it was opened from this time', async () => {
  for (const modal of [false, true]) {
    mount(h(Page, { modal, opener: 'unnamed' }));
    for (const from of ['#opener', '#other', '#opener']) {
      if (from === '#opener') await open();
      else {
        act(() => q(from)!.focus());
        typeKey(q(from)!, 'ArrowDown');
        await settled();
      }
      same(active(), q('#field'));
      typeKey(q('#field')!, 'Escape');
      await settled();
      same(active(), q(from), `${modal ? 'modal' : 'not modal'}, from ${from}`);
    }
    cleanup();
  }
});

test('closed with what opened it gone, or off: the keyboard goes to what that stood in', async () => {
  for (const by of ['named', 'unnamed'] as const)
    for (const opener of ['gone', 'off'] as const) {
      const page = (now?: PageProps['opener']) => h(Page, { modal: true, ...(by === 'unnamed' ? { opener: by } : now ? { opener: now } : {}) });
      const m = mount(page());
      await open();
      if (by === 'named') m.render(page(opener));
      // Not named, it is out of the hook's sight: gone or off by another hand.
      else if (opener === 'gone') q('#opener')!.remove();
      else q('#opener')!.setAttribute('disabled', '');
      typeKey(q('#field')!, 'Escape');
      await settled();
      same(active(), q('#place'), `${by}, ${opener}`);
      if (by === 'unnamed' && opener === 'gone') q('#place')!.append(dom.document.createElement('button'));
      cleanup();
    }
});

/** The page as it is, or in a modal surface of the library's, which stays open whatever it is told. */
const over = (where: 'a page' | 'a sheet' | 'a popover', page: ReactNode, told: (next: unknown) => void = () => {}): ReactNode =>
  where === 'a page' ? page
  : where === 'a sheet' ? h(Sheet, { modal: true, detent: 'half', detents: ['half', 'full'], title: 'A sheet', onDetent: told, children: page })
  : h(Popover, { modal: true, open: true, anchor: { x: 1, y: 1 }, label: 'A popover', title: 'A popover', onOpenChange: told, children: page });

test('a press on the dimmed page of an overlay, round it or beside it, or beside a modal one, presses nothing there once it has closed, by a mouse and by a finger; and the keyboard goes back', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const where of ['a page', 'a sheet', 'a popover'] as const)
      for (const modal of [true, false])
        for (const dim of ['round', 'beside', undefined] as const)
          for (const by of ['mouse', 'touch'] as const) {
            // Beside one that is not modal a press is the page's own; and what an application draws beside it over a
            // surface of the library's is inert there, as the page is.
            if (!modal && (!dim || (dim === 'beside' && where !== 'a page'))) continue;
            const name = `over ${where}, ${modal ? 'modal' : 'not modal'}, ${dim ? `a dim ${dim} it` : 'no dim'}, ${by}`;
            const clicked: string[] = [];
            const shut: unknown[] = [];
            const page = h(Page, { modal, ...(dim ? { dim } : {}), clicked: (on) => void clicked.push(on) });
            mount(over(where, page, (next) => void shut.push(next)));
            act(() => q('#opener')!.focus());
            press(q('#opener')!);
            const cover = dim && q('#dim')!.closest('[inert]') === null ? q('#dim')! : undefined;
            pressWhere(q('#under')!, by, cover);
            act(() => mock.timers.tick(1));
            assert.deepEqual([q('#own') === null, clicked, shut], [true, [], []], name);
            same(active(), q('#opener'), name);
            pressWhere(q('#under')!, by);
            assert.deepEqual(clicked, ['under'], `${name}: the next press`);
            act(() => mock.timers.tick(100));
            cleanup();
          }
  } finally {
    mock.timers.reset();
  }
});

test('over a surface that stays, a press beside an overlay that is not modal gives the keyboard to the field it lands on; on the page round them both, back to what opened the overlay', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const where of ['a sheet', 'a popover'] as const)
      for (const by of ['mouse', 'touch'] as const)
        for (const [on, to] of [['#other', '#other'], ['body', '#opener']] as const) {
          // Round a sheet there is its scrim, which is the sheet's own.
          if (where === 'a sheet' && on === 'body') continue;
          mount(over(where, h(Page, {})));
          act(() => q('#opener')!.focus());
          press(q('#opener')!);
          const down = pressDown(q(on)!, by);
          act(() => mock.timers.tick(1));
          down.lift();
          act(() => mock.timers.tick(100));
          assert.ok(q('#own') === null && q('#opener') !== null);
          same(active(), q(to), `over ${where}, ${by}, on ${on}`);
          cleanup();
        }
  } finally {
    mock.timers.reset();
  }
});

test('closed by the application while a finger is still down: a lift that comes with the very commit that takes the overlay away presses nothing it uncovers', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const over of [{ modal: true }, { modal: true, dim: 'round' }, { dim: 'round' }] as const) {
      const clicked: string[] = [];
      let down: { lift(): void } | null = null;
      mount(h(Page, { ...over, heard: () => false, then: () => down?.lift(), clicked: (on) => void clicked.push(on) }));
      await open();
      down = pressDown(q('#under')!, 'touch', q('#dim') ?? undefined);
      act(() => q('#done')!.click());
      act(() => mock.timers.tick(100));
      assert.deepEqual([q('#own') === null, clicked.includes('under')], [true, false], JSON.stringify(over));
      // Pressed again, it is the page's own button.
      pressWhere(q('#under')!, 'touch');
      assert.ok(clicked.includes('under'));
      down = null;
      cleanup();
    }
  } finally {
    mock.timers.reset();
  }
});

test('closed by the application as the touch ends, between the finger’s lift and the mouse’s events a browser makes up after it: none of them reaches what the overlay uncovers, and a field there does not take the keyboard', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const over of [{ modal: true }, { modal: true, dim: 'round' }, { dim: 'round' }] as const)
      for (const on of ['#other', '#under'] as const) {
        const clicked: string[] = [];
        mount(h(Page, { ...over, heard: () => false, atTouchEnd: true, clicked: (x) => void clicked.push(x) }));
        await open();
        const where = `${JSON.stringify(over)}, on ${on}`;
        const down = pressDown(q(on)!, 'touch', q('#dim') ?? undefined);
        act(() => mock.timers.tick(50));
        assert.ok(q('#own') !== null, `${where}: open while it is down`);
        down.lift();
        await settled();
        assert.deepEqual([q('#own') === null, clicked], [true, []], where);
        same(active(), q('#opener'), where);
        act(() => mock.timers.tick(100));
        pressWhere(q(on)!, 'touch');
        same(active(), q(on), `${where}: the next tap`);
        cleanup();
      }
  } finally {
    mock.timers.reset();
  }
});

test('an overlay the application keeps open: a press on its dimmed page is that page’s, its click too, and what opened it is not given the keyboard. One that says it stays is not told of the press', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const says of [undefined, 'stays'] as const) {
      const clicked: string[] = [];
      const how: How[] = [];
      for (const by of ['mouse', 'touch'] as const) {
        mount(h(Page, { dim: 'round', ...(says ? { says } : {}), heard: (x) => Boolean(how.push(x)) && says !== undefined, clicked: (on) => void clicked.push(on) }));
        act(() => q('#opener')!.focus());
        press(q('#opener')!);
        pressWhere(q('#under')!, by, q('#dim')!);
        act(() => mock.timers.tick(100));
        assert.ok(q('#own') !== null);
        same(active(), dom.document.body, by);
        if (says) {
          typeKey(q('#field')!, 'Escape');
          assert.ok(q('#own') === null, 'Esc closes it');
        }
        cleanup();
      }
      assert.deepEqual([clicked, how], [['dim', 'dim'], says ? ['escape', 'escape'] : ['outside', 'outside']]);
    }
  } finally {
    mock.timers.reset();
  }
});
