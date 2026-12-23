// A press beside a modal surface that has no scrim (a modal Popover, so the library in one). All beside it is inert, so a
// browser gives the press to what the surface stands in, and takes the focus there: the page would hear the next key with
// the surface still open over it. The keyboard stays; and it comes back to what had it when the press closes something
// opened from the surface, with the focus in it.
import { dom, hidingTakesFocus } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, typeKey, wait, watchListeners } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Menu } from './menu.ts';
import { Popover } from './popover.ts';
import { layersOpen } from './layers.ts';
import { useOverlay } from './use-overlay.ts';

afterEach(cleanup);

const doc = dom.document;
const q = (selector: string) => doc.querySelector<HTMLElement>(selector);
const active = () => doc.activeElement as HTMLElement | null;

/** A press as a browser makes it: at its mousedown, unless that is prevented, the focus goes to what is pressed or to nothing. */
async function pressAt(el: HTMLElement, more: { button?: number; finger?: boolean } = {}): Promise<{ kept: boolean }> {
  const { button = 0, finger = false } = more;
  const by = { bubbles: true, cancelable: true, composed: true, pointerType: finger ? 'touch' : 'mouse', pointerId: 1, button };
  fire(el, new dom.PointerEvent('pointerdown', { ...by, buttons: 1 }));
  // Of a finger the browser makes the mouse's events up as it lifts.
  if (finger) await wait(1);
  const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true, composed: true, button });
  fire(el, down);
  if (!down.defaultPrevented)
    act(() => {
      const to = el.closest<HTMLElement>('button, input, [tabindex]');
      if (to) to.focus();
      else active()?.blur();
    });
  fire(el, new dom.PointerEvent('pointerup', { ...by, buttons: 0 }));
  if (button === 0) fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1 }));
  await wait(1);
  return { kept: down.defaultPrevented };
}

const inside = (): ReactNode => [
  h('input', { key: 'v', id: 'value' }),
  h('p', { key: 'p', id: 'words' }, 'Words'),
  h(Menu, { key: 'm', label: 'More', trigger: h('button', { type: 'button', id: 'more' }, 'More'), items: [{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }] }),
  h(Popover, { key: 'c', label: 'Colour', trigger: h('button', { type: 'button', id: 'colour' }, 'Colour'), children: h('input', { id: 'hex' }) }),
];

function page(modal: boolean, more: Record<string, unknown> = {}) {
  const heard: string[] = [];
  const hear = (event: KeyboardEvent): void => void (active()?.closest('[role="dialog"], [role="menu"]') ? null : heard.push(event.key));
  doc.addEventListener('keydown', hear);
  const m = mount(h('main', { id: 'page' }, h(Popover, { label: 'Library', modal, trigger: h('button', { type: 'button', id: 'open' }, 'Open'), children: inside(), ...more }), h('button', { type: 'button', id: 'other' }, 'Other')));
  press(q('#open')!);
  return { m, heard, end: () => (doc.removeEventListener('keydown', hear), m.unmount()) };
}

test('a press beside a modal popover leaves it open and the keyboard in it: the page hears no key', async () => {
  const p = page(true);
  act(() => q('#value')!.focus());
  for (const beside of [doc.body, doc.documentElement]) {
    for (const button of [0, 2]) {
      const { kept } = await pressAt(beside, { button });
      const where = `${beside.tagName}, button ${button}`;
      assert.ok(kept, where);
      same(active(), q('#value'), where);
      typeKey(active()!, 'Backspace');
      assert.deepEqual(p.heard, [], where);
      assert.equal(layersOpen(doc), 1, where);
    }
  }
  p.end();
});

test('in it a press moves the focus as ever, and beside one that is not modal too', async () => {
  const p = page(true);
  await pressAt(q('#more')!);
  await pressAt(q('#more')!);
  same(active(), q('#more'), 'a control in it');
  await pressAt(q('#words')!);
  same(active(), q('[role="dialog"]'), 'its own ground');
  p.end();
  const free = page(false);
  act(() => q('#value')!.focus());
  const { kept } = await pressAt(doc.body);
  assert.deepEqual([kept, layersOpen(doc)], [false, 0]);
  same(active(), doc.body);
  free.end();
});

test('a press beside it that closes what was opened from it gives the keyboard back to what had it there', async () => {
  const p = page(true);
  for (const [opener, within] of [['#more', '[role="menu"]'], ['#colour', '[aria-label="Colour"]']] as const) {
    act(() => q(opener)!.focus());
    press(q(opener)!);
    act(() => q(`${within} [role="menuitem"], ${within} input`)!.focus());
    assert.ok(active()!.closest(within), opener);
    await pressAt(doc.body);
    same(q(within), null, opener);
    same(active(), q(opener), opener);
    assert.equal(layersOpen(doc), 1, `${opener}: the popover stays`);
    typeKey(active()!, 'Backspace');
    assert.deepEqual(p.heard, [], opener);
  }
  p.end();
});

test('a text that had the keyboard has it again after a mouse, and not after a finger: no phone keyboard comes up unasked', async () => {
  const p = page(true);
  for (const finger of [false, true]) {
    act(() => q('#value')!.focus());
    // Opened by the page, so that the text is what had the keyboard last.
    press(q('#colour')!);
    act(() => q('#hex')!.focus());
    await pressAt(doc.body, { finger });
    same(q('[aria-label="Colour"]'), null);
    same(active(), finger ? q('[aria-label="Library"]') : q('#value'), finger ? 'a finger' : 'a mouse');
  }
  p.end();
});

test('what had the keyboard there may take it no more, turned off or hidden by what was chosen meanwhile, or gone: the popover itself has it', async () => {
  const back = hidingTakesFocus();
  let set: (now: { disabled?: boolean; hidden?: boolean; gone?: boolean }) => void = () => {};
  function Settings(): ReactNode {
    const [{ gone, ...more }, setNow] = useState<Parameters<typeof set>[0]>({});
    const [open, setOpen] = useState(false);
    set = setNow;
    return h(Popover, {
      label: 'Library',
      modal: true,
      defaultOpen: true,
      anchor: { x: 0, y: 0 },
      children: [
        gone ? null : h('button', { key: 'c', type: 'button', id: 'colour', onClick: () => setOpen(true), ...more }, 'Colour'),
        h(Popover, { key: 'p', label: 'Colour', anchor: { x: 0, y: 0 }, open, onOpenChange: setOpen, children: h('input', { id: 'hex' }) }),
      ],
    });
  }
  try {
    for (const now of [{ disabled: true }, { hidden: true }, { gone: true }]) {
      const m = mount(h(Settings));
      act(() => q('#colour')!.focus());
      press(q('#colour')!);
      act(() => q('#hex')!.focus());
      act(() => set(now));
      await pressAt(doc.body);
      same(q('[aria-label="Colour"]'), null);
      same(active(), q('[aria-label="Library"]'), Object.keys(now).join());
      m.unmount();
    }
  } finally {
    back();
  }
});

test('modal or not is asked while it is open', async () => {
  let turn: (modal: boolean) => void = () => {};
  function Turns() {
    const [modal, setModal] = useState(false);
    turn = setModal;
    return h(Popover, { label: 'Library', modal, defaultOpen: true, trigger: h('button', { type: 'button', id: 'open' }, 'Open'), children: h('input', { id: 'value' }) });
  }
  const m = mount(h(Turns));
  act(() => q('#value')!.focus());
  act(() => turn(true));
  assert.ok((await pressAt(doc.body)).kept, 'modal now');
  same(active(), q('#value'));
  act(() => turn(false));
  assert.ok(!(await pressAt(doc.body)).kept, 'and no more');
  m.unmount();
});

test('an overlay of the application’s own, modal, that a press outside leaves open: the same', async () => {
  function Own({ stays }: { stays: boolean }) {
    const surface = useRef<HTMLDivElement | null>(null);
    const [open, setOpen] = useState(true);
    useOverlay(open, surface, { modal: true, stays, onClose: () => setOpen(false) });
    return open ? createPortal(h('div', { ref: surface, id: 'own', tabIndex: -1 }, inside()), doc.body) : null;
  }
  const m = mount(h('main', null, h(Own, { stays: true })));
  act(() => q('#value')!.focus());
  assert.ok((await pressAt(doc.body)).kept);
  same(active(), q('#value'));
  press(q('#more')!);
  act(() => q('[role="menuitem"]')!.focus());
  await pressAt(doc.body);
  same(q('[role="menu"]'), null);
  assert.ok(active()!.closest('#own'), 'the keyboard is in it');
  // One that such a press closes is none of this: the browser moves the focus, and the overlay gives it back as it goes.
  m.render(h('main', null, h(Own, { stays: false, key: 'closes' })));
  act(() => q('#value')!.focus());
  assert.ok(!(await pressAt(doc.body)).kept);
  same(q('#own'), null);
  m.unmount();
});

test('nothing listens once it is closed, or taken away', () => {
  const watch = watchListeners();
  const p = page(true);
  typeKey(active()!, 'Escape');
  assert.equal(layersOpen(doc), 0);
  const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  fire(doc.body, down);
  assert.ok(!down.defaultPrevented);
  press(q('#open')!);
  p.end();
  assert.equal(watch.live(), 0);
  watch.stop();
});
