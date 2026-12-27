// The popover: focus moved in and given back (also when its owner closes it, at once or after a press outside, and where
// focus can go when its opener cannot take it); ⇥ past the last closes it (non-modal); held inside when modal with the rest inert; Esc after a
// field used its own; a press outside, also on a control whose tooltip shows; placement, kept beside its anchor while
// the page scrolls; the scope it was opened in; its trigger's states.
import { dom, hearEsc } from './dom.test-helper.ts';
import { pressWhere } from './press-where.test-helper.ts';
import { focusByKeys, hover, mount, placeAt, press, sizeAll, typeKey, wait, watchListeners, cleanup } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Menu } from './menu.ts';
import { Popover } from './popover.ts';
import { Select } from './select.ts';
import { Tooltip } from './tooltip.ts';
import { layersOpen } from './layers.ts';

afterEach(cleanup);

const surface = () => dom.document.querySelector<HTMLElement>('[role="dialog"]');
const active = () => dom.document.activeElement as HTMLElement | null;

function form(props: Record<string, unknown> = {}) {
  return mount(
    h(
      'main',
      { id: 'page' },
      h(
        Popover,
        {
          label: 'Key at 0.90 s',
          trigger: h('button', { type: 'button', id: 'trigger' }, '0.90 s'),
          ...props,
          children: [
        h('input', {
          key: 'v',
          id: 'value',
          // A field that puts its value back on Esc uses the Esc itself.
          onKeyDown: (e: ReactKeyboardEvent<HTMLInputElement>) => {
            if (e.key === 'Escape' && e.currentTarget.value !== '') {
              e.preventDefault();
              e.currentTarget.value = '';
            }
          },
        }),
        h('input', { key: 't', id: 'time' }),
          ],
        },
      ),
      h('button', { type: 'button', id: 'after' }, 'after'),
    ),
  );
}

test('the trigger opens it: a dialog named by its label, focus on its first control; Esc gives focus back', () => {
  const esc = hearEsc();
  const m = form();
  const trigger = m.find('#trigger')!;
  assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  press(trigger);
  assert.ok(surface());
  assert.equal(surface()!.getAttribute('aria-label'), 'Key at 0.90 s');
  assert.equal(surface()!.getAttribute('aria-modal'), null);
  assert.equal(trigger.getAttribute('aria-controls'), surface()!.id);
  assert.equal(trigger.getAttribute('data-state'), 'open');
  same(active(), m.find('#value'));
  typeKey(active()!, 'Escape');
  same(surface(), null);
  same(active(), trigger);
  assert.equal(esc.count(), 0);
  esc.stop();
  m.unmount();
});

test('Esc in a field puts the field back first; a second Esc closes the popover', () => {
  const m = form();
  press(m.find('#trigger')!);
  const field = m.find<HTMLInputElement>('#value')!;
  field.value = '12';
  typeKey(field, 'Escape');
  assert.ok(surface(), 'one Esc does one thing');
  assert.equal(field.value, '');
  typeKey(field, 'Escape');
  same(surface(), null);
  m.unmount();
});

test('non-modal: ⇥ past the last control closes it and goes on from the trigger; a press outside does not move focus', () => {
  const m = form();
  const trigger = m.find('#trigger')!;
  press(trigger);
  act(() => m.find('#time')!.focus());
  typeKey(m.find('#time')!, 'Tab');
  same(surface(), null);
  same(active(), trigger, 'the browser’s ⇥ then goes on from the trigger');
  press(trigger);
  const after = m.find('#after')!;
  act(() => after.focus());
  press(after);
  same(surface(), null);
  same(active(), after);
  press(trigger);
  press(m.find('#page')!);
  same(surface(), null);
  same(active(), dom.document.body, 'nor does one on what takes none give it back');
  m.unmount();
});

test('one that stays: a press outside leaves it open, told of nothing, and the focus where the press puts it; Esc, its Close and ⇥ past its last control close it; said of the sheet alone, a press outside closes it at a desk', () => {
  const told: boolean[] = [];
  const m = form({ stays: true, title: 'Key', onOpenChange: (open: boolean) => void told.push(open) });
  const trigger = m.find('#trigger')!;
  const after = m.find('#after')!;
  for (const [how, close] of [
    ['Esc', () => typeKey(m.find('#time')!, 'Escape')],
    ['its Close', () => press(surface()!.querySelector('[aria-label="Close"]')!)],
    ['⇥ past the last', () => typeKey(m.find('#time')!, 'Tab')],
  ] as const) {
    told.length = 0;
    press(trigger);
    pressWhere(after, 'mouse');
    assert.ok(surface(), `${how}: still open`);
    same(active(), after, how);
    pressWhere(m.find('#page')!, 'mouse');
    assert.deepEqual([surface() !== null, told], [true, [true]], how);
    act(() => m.find('#time')!.focus());
    close();
    same(surface(), null, how);
    assert.deepEqual(told, [true, false], how);
    same(active(), trigger, how);
  }
  m.unmount();
  const n = form({ stays: 'sheet' });
  press(n.find('#trigger')!);
  pressWhere(n.find('#after')!, 'mouse');
  same(surface(), null);
  n.unmount();
});

test('it says how it was closed: by Esc, by its button, by a press outside, by ⇥ past its last control; opened, it says nothing of that', () => {
  const told: unknown[][] = [];
  const m = form({ title: 'Key', onOpenChange: (...said: unknown[]) => void told.push(said) });
  const trigger = m.find('#trigger')!;
  for (const [how, close] of [
    ['escape', () => typeKey(m.find('#time')!, 'Escape')],
    ['button', () => press(surface()!.querySelector('[aria-label="Close"]')!)],
    ['outside', () => pressWhere(m.find('#page')!, 'mouse')],
    ['tab', () => typeKey(m.find('#time')!, 'Tab')],
  ] as const) {
    told.length = 0;
    press(trigger);
    act(() => m.find('#time')!.focus());
    close();
    assert.deepEqual(told, [[true, undefined], [false, how]]);
  }
  told.length = 0;
  press(trigger);
  press(trigger);
  assert.deepEqual(told, [[true, undefined], [false, undefined]], 'its trigger is the application’s own');
  m.unmount();
});

test('modal: focus held inside, the rest of the page inert, a press outside does nothing', () => {
  const m = form({ modal: true });
  press(m.find('#trigger')!);
  assert.equal(surface()!.getAttribute('aria-modal'), 'true');
  assert.ok(m.host.hasAttribute('inert'), 'the page under it is inert');
  act(() => m.find('#time')!.focus());
  const tab = typeKey(m.find('#time')!, 'Tab');
  assert.ok(tab.defaultPrevented);
  same(active(), m.find('#value'), 'wrapped to the first control');
  const back = typeKey(m.find('#value')!, 'Tab', { shiftKey: true });
  assert.ok(back.defaultPrevented);
  same(active(), m.find('#time'));
  press(dom.document.body);
  assert.ok(surface(), 'Esc or the close button only');
  typeKey(active()!, 'Escape');
  same(surface(), null);
  assert.ok(!m.host.hasAttribute('inert'), 'the page is given back');
  same(active(), m.find('#trigger'), 'and focus with it');
  m.unmount();
});

test('a head with its title and a close button: an icon button named Close, its tooltip with Esc', () => {
  const m = form({ title: 'Key' });
  press(m.find('#trigger')!);
  assert.equal(dom.document.querySelector('.pu-popover__title')!.textContent, 'Key');
  const close = dom.document.querySelector<HTMLElement>('.pu-popover__head button')!;
  assert.equal(close.getAttribute('aria-label'), 'Close');
  assert.equal(close.className, 'pu-iconbutton');
  assert.ok(close.querySelector('.pu-iconbutton__icon > svg'), 'the cross drawn at the icon’s size, not the square’s');
  assert.equal(close.getAttribute('aria-keyshortcuts'), 'Escape');
  press(close);
  same(surface(), null);
  m.unmount();
});

test('initialFocus none keeps focus on the trigger; at an anchor, focus returns to what had it', () => {
  const m = form({ initialFocus: 'none' });
  const trigger = m.find('#trigger')!;
  act(() => trigger.focus());
  press(trigger);
  same(active(), trigger);
  m.unmount();
  const anchorEl = { current: null as HTMLElement | null };
  let ask: (open: boolean) => void = () => {};
  function AtAnchor() {
    const [open, setOpen] = useState(false);
    ask = setOpen;
    return h(
      'div',
      null,
      h('button', { type: 'button', id: 'b', ref: (el: HTMLElement | null) => (anchorEl.current = el) }),
      h(Popover, { label: 'Colour', anchor: anchorEl, open, onOpenChange: setOpen, children: h('input', { id: 'hex' }) }),
    );
  }
  const n = mount(h(AtAnchor));
  const b = n.find('#b')!;
  act(() => b.focus());
  act(() => ask(true));
  same(active(), n.find('#hex'));
  typeKey(active()!, 'Escape');
  same(surface(), null);
  same(active(), b);
  n.unmount();
});

test('placement: near the window’s edge it flips and shifts to stay 8 px inside', () => {
  const restore = sizeAll('pu-popover', 300, 200);
  const m = mount(h(Popover, { label: 'Colour', anchor: { x: dom.innerWidth - 10, y: dom.innerHeight - 10 }, open: true, children: h('input') }));
  assert.equal(surface()!.getAttribute('data-side'), 'top');
  // Its end at the point (the side's alignment turned over), and wholly 8 px inside.
  assert.equal(surface()!.style.left, `${dom.innerWidth - 10 - 300}px`);
  assert.ok(parseFloat(surface()!.style.top) + 200 <= dom.innerHeight - 8);
  restore();
  m.unmount();
});

test('render: open on each side, in compact and comfortable', () => {
  for (const density of ['compact', 'comfortable'])
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      const m = mount(h('div', { 'data-density': density }, h(Popover, { label: 'Key', side, open: true, anchor: { x: 500, y: 400 }, children: h('input') })));
      assert.equal(surface()!.getAttribute('data-side'), side);
      assert.equal(surface()!.getAttribute('role'), 'dialog');
      m.unmount();
    }
});

test('unmounted while open: no listener on the window or the document, no layer, no inert left', () => {
  const watch = watchListeners();
  const m = form({ modal: true });
  press(m.find('#trigger')!);
  assert.equal(layersOpen(dom.document), 1);
  m.unmount();
  assert.equal(layersOpen(dom.document), 0);
  assert.equal(dom.document.querySelectorAll('[inert]').length, 0);
  assert.equal(watch.live(), 0);
  watch.stop();
});

test('a press on a control whose tooltip shows is a press outside: it closes the popover', async () => {
  const m = mount(
    h(
      'div',
      null,
      h(Popover, { label: 'Key', trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('input', { id: 'in' }) }),
      h(Tooltip, { label: 'Snap', delay: 0, children: h('button', { type: 'button', id: 'tool' }, 'Snap') }),
    ),
  );
  press(m.find('#trigger')!);
  hover(m.find('#tool')!);
  await wait(20);
  assert.ok(dom.document.querySelector('[role="tooltip"]'));
  press(m.find('#tool')!);
  same(surface(), null);
  same(dom.document.querySelector('[role="tooltip"]'), null);
  m.unmount();
});

test('closed by its owner while focus is inside: focus goes back to the trigger, modal or not', () => {
  for (const modal of [false, true]) {
    const view = (open: boolean) => h('div', null, h(Popover, { label: 'Key', modal, open, trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('input', { id: 'in' }) }));
    const m = mount(view(false));
    act(() => m.find('#trigger')!.focus());
    m.render(view(true));
    same(active(), m.find('#in'));
    m.render(view(false));
    same(active(), m.find('#trigger'), modal ? 'modal' : 'non-modal');
    m.unmount();
  }
});

test('closed by its owner a moment after a press outside: a keyboard the press left in it goes back to the trigger, one it put elsewhere stays', async () => {
  let owner = (_open: boolean): void => {};
  function Late() {
    const [open, setOpen] = useState(false);
    owner = setOpen;
    // It opens at once; it is closed when its owner is ready.
    return h(
      'div',
      null,
      h(Popover, { label: 'Key', open, onOpenChange: (o) => o && setOpen(o), trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('input', { id: 'in' }) }),
      h('button', { type: 'button', id: 'after' }, 'after'),
    );
  }
  const m = mount(h(Late));
  for (const [how, elsewhere] of [['later', false], ['later', true], ['by Esc, kept open at the press', false]] as const) {
    press(m.find('#trigger')!);
    same(active(), m.find('#in'));
    press(m.find('#after')!);
    if (elsewhere) act(() => m.find('#after')!.focus());
    await wait(0);
    assert.ok(surface(), 'its owner has not closed it yet');
    if (how !== 'later') typeKey(surface()!, 'Escape');
    act(() => owner(false));
    same(surface(), null);
    same(active(), m.find(elsewhere ? '#after' : '#trigger'), how);
  }
  m.unmount();
});

test('when its opener cannot take focus: the nearest focusable place round it, else the layer below, never the body', () => {
  // The trigger disabled while it was open: its focusable ancestor takes focus.
  const view = (disabled: boolean, open: boolean) =>
    h('div', { id: 'row', tabIndex: -1 }, h(Popover, { label: 'Key', modal: true, open, trigger: h('button', { type: 'button', id: 'trigger', disabled }, 'Key'), children: h('input', { id: 'in' }) }));
  const m = mount(view(false, false));
  act(() => m.find('#trigger')!.focus());
  m.render(view(false, true));
  m.render(view(true, true));
  m.render(view(true, false));
  same(active(), m.find('#row'));
  m.unmount();
  // A popover opened from inside another, its trigger gone with it: the surface it sat in.
  const nested = (inner: boolean) =>
    h(Popover, {
      label: 'Outer',
      trigger: h('button', { type: 'button', id: 'outer' }, 'Outer'),
      children: [h('input', { key: 'a', id: 'a' }), inner ? h(Popover, { key: 'p', label: 'Inner', trigger: h('button', { type: 'button', id: 'inner' }, 'Inner'), children: h('input', { id: 'b' }) }) : null],
    });
  const n = mount(nested(true));
  press(n.find('#outer')!);
  press(n.find('#inner')!);
  same(active(), n.find('#b'));
  n.render(nested(false));
  assert.equal(active()?.getAttribute('aria-label'), 'Outer', 'the outer popover, which held its trigger');
  n.unmount();
  // Its trigger gone, with nothing focusable round it: into the layer now on top.
  const two = (b: boolean) =>
    h(
      'div',
      null,
      h(Popover, { label: 'A', open: true, anchor: { x: 10, y: 10 }, children: h('input', { id: 'a' }) }),
      b ? h('div', null, h(Popover, { label: 'B', trigger: h('button', { type: 'button', id: 'tb' }, 'B'), children: h('input', { id: 'bb' }) })) : null,
    );
  const k = mount(two(true));
  same(active(), k.find('#a'));
  press(k.find('#tb')!);
  same(active(), k.find('#bb'));
  k.render(two(false));
  same(active(), k.find('#a'), 'the first control of the layer below');
  k.unmount();
});

test('a non-modal layer under a modal one: a press outside both closes neither', () => {
  const m = mount(
    h(
      'div',
      null,
      h(Popover, {
        label: 'Outer',
        trigger: h('button', { type: 'button', id: 'outer' }, 'Outer'),
        children: h(Popover, { label: 'Inner', modal: true, trigger: h('button', { type: 'button', id: 'inner' }, 'Inner'), children: h('input', { id: 'b' }) }),
      }),
      h('button', { type: 'button', id: 'page' }, 'Page'),
    ),
  );
  press(m.find('#outer')!);
  press(m.find('#inner')!);
  assert.equal(layersOpen(dom.document), 2);
  press(m.find('#page')!);
  assert.equal(layersOpen(dom.document), 2, 'the modal layer kept the press from the one under it');
  typeKey(active()!, 'Escape');
  assert.equal(layersOpen(dom.document), 1);
  same(active(), m.find('#inner'));
  press(m.find('#page')!);
  assert.equal(layersOpen(dom.document), 0, 'with the modal one gone, the press reaches it');
  m.unmount();
});

test('while open it stays beside its anchor as the page scrolls, at most once a frame; it takes the anchor’s scope', async () => {
  const restore = sizeAll('pu-popover', 200, 100);
  const m = mount(h('div', { 'data-theme': 'light', 'data-density': 'touch' }, h(Popover, { label: 'Key', sheet: false, trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('input') })));
  const trigger = m.find('#trigger')!;
  placeAt(trigger, { left: 100, top: 100, width: 40, height: 24 });
  press(trigger);
  assert.equal(surface()!.style.top, '130px');
  assert.equal(surface()!.getAttribute('data-theme'), 'light');
  assert.equal(surface()!.getAttribute('data-density'), 'touch');
  placeAt(trigger, { left: 100, top: 40, width: 40, height: 24 });
  act(() => {
    dom.dispatchEvent(new dom.Event('scroll'));
    dom.dispatchEvent(new dom.Event('scroll'));
  });
  await wait(40);
  assert.equal(surface()!.style.top, '70px');
  restore();
  m.unmount();
});

test('a scroll that moves nothing it stands at does not place it again: a list elsewhere that keeps to its end', async () => {
  const restore = sizeAll('pu-popover', 200, 100);
  const m = form();
  const trigger = m.find('#trigger')!;
  placeAt(trigger, { left: 100, top: 100, width: 40, height: 24 });
  press(trigger);
  const box = surface()!;
  box.style.left = '5px';
  for (const what of [m.find('#after')!, m.host, dom.document]) act(() => void what.dispatchEvent(new dom.Event('scroll')));
  await wait(40);
  assert.equal(box.style.left, '5px');
  // Moved since it was last placed, however little at a time, it is.
  for (const top of [99.6, 99.2, 98.8]) {
    placeAt(trigger, { left: 100, top, width: 40, height: 24 });
    act(() => void dom.dispatchEvent(new dom.Event('scroll')));
  }
  await wait(40);
  assert.deepEqual([box.style.left, box.style.top], ['100px', '129px']);
  // A window of another size has other room for it.
  box.style.left = '5px';
  act(() => void dom.dispatchEvent(new dom.Event('resize')));
  await wait(40);
  assert.equal(box.style.left, '100px');
  restore();
  m.unmount();
});

test('what is open on something in a popover goes with it, by one scroll: another popover in the same frame, a menu, a list and a tooltip close', async () => {
  const restore = sizeAll('pu-popover', 200, 100);
  const options = [{ value: 'a', label: 'One' }];
  const inner = {
    popover: h(Popover, { label: 'Inner', trigger: h('button', { type: 'button', className: 'in' }, 'In'), children: h('input') }),
    menu: h(Menu, { label: 'In', items: [{ id: 'a', label: 'One' }], trigger: h('button', { type: 'button', className: 'in' }, 'In') }),
    list: h(Select, { label: 'In', options, value: 'a', onCommit: () => undefined }),
    tooltip: h(Tooltip, { label: 'In', children: h('button', { type: 'button', className: 'in' }, 'In') }),
  };
  const open = { popover: '[aria-label="Inner"]', menu: '.pu-menu', list: '[role="listbox"]', tooltip: '[role="tooltip"]' };
  // (`together`: both open from the first, when the one inside begins to listen before the one it is in.)
  for (const [kind, together] of [['popover', false], ['popover', true], ['menu', false], ['list', false], ['tooltip', false]] as const) {
    const child = together ? h(Popover, { label: 'Inner', defaultOpen: true, trigger: h('button', { type: 'button', className: 'in' }, 'In'), children: h('input') }) : inner[kind];
    const m = mount(h(Popover, { label: 'Outer', defaultOpen: together, trigger: h('button', { type: 'button', id: 'trigger' }, 'Out'), children: child }));
    const trigger = m.find('#trigger')!;
    placeAt(trigger, { left: 100, top: 100, width: 40, height: 24 });
    if (!together) press(trigger);
    const outer = dom.document.querySelector<HTMLElement>('[aria-label="Outer"]')!;
    const within = kind === 'list' ? outer.querySelector<HTMLElement>('.pu-select__field')! : outer.querySelector<HTMLElement>('.in')!;
    // It stands 10 px under the popover's top, wherever that has been put.
    within.getBoundingClientRect = () => {
      const [left, top] = [parseFloat(outer.style.left) + 10, parseFloat(outer.style.top) + 10];
      return { left, top, x: left, y: top, width: 40, height: 24, right: left + 40, bottom: top + 24, toJSON() {} } as DOMRect;
    };
    if (kind === 'tooltip') focusByKeys(within);
    else if (!together) press(within);
    const found = (): HTMLElement | null => dom.document.querySelector<HTMLElement>(open[kind]);
    assert.ok(found(), kind);
    placeAt(trigger, { left: 100, top: 40, width: 40, height: 24 });
    const placed: string[] = [];
    act(() => void dom.document.dispatchEvent(new dom.Event('scroll')));
    await act(async () => {
      await new Promise<void>((done) => dom.requestAnimationFrame(() => {
        placed.push(outer.style.top, found()?.style.top ?? 'closed');
        done();
      }));
    });
    assert.deepEqual(placed, ['70px', kind === 'popover' ? '110px' : 'closed'], `${kind} ${together}`);
    m.unmount();
  }
  restore();
});

test('placed before focus moves in (a hidden surface could not take it), modal or not', () => {
  for (const modal of [false, true]) {
    const proto = dom.HTMLElement.prototype as unknown as { focus: (o?: FocusOptions) => void };
    const before = proto.focus;
    const seen: (string | null)[] = [];
    proto.focus = function (this: HTMLElement, o?: FocusOptions) {
      const box = this.closest('.pu-popover');
      if (box) seen.push(box.getAttribute('data-placed'));
      return before.call(this, o);
    };
    const m = form({ modal });
    press(m.find('#trigger')!);
    proto.focus = before;
    assert.deepEqual(seen, [''], modal ? 'modal' : 'non-modal');
    same(active(), m.find('#value'));
    typeKey(active()!, 'Escape');
    m.unmount();
  }
});

test('while open it is placed again when its content or its anchor changes size, at most once a frame', async () => {
  const observed: { el: Element[]; report: () => void }[] = [];
  const view = dom as unknown as Record<string, unknown>;
  const had = view.ResizeObserver;
  view.ResizeObserver = class {
    el: Element[] = [];
    report: () => void;
    constructor(report: () => void) {
      this.report = report;
      observed.push(this);
    }
    observe(el: Element) {
      this.el.push(el);
    }
    disconnect() {
      const at = observed.indexOf(this);
      if (at >= 0) observed.splice(at, 1);
    }
  };
  let restore = sizeAll('pu-popover', 200, 100);
  const m = mount(h(Popover, { label: 'Key', side: 'top', trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('input') }));
  placeAt(m.find('#trigger')!, { left: 100, top: 600, width: 40, height: 24 });
  press(m.find('#trigger')!);
  assert.equal(surface()!.style.top, `${600 - 6 - 100}px`);
  assert.equal(observed.length, 1);
  assert.ok(observed[0]!.el.includes(surface()!) && observed[0]!.el.includes(m.find('#trigger')!), 'its surface and its anchor');
  // Its content grew: placed again so that it does not cover its trigger.
  restore();
  restore = sizeAll('pu-popover', 200, 520);
  act(() => {
    observed[0]!.report();
    observed[0]!.report();
  });
  await wait(40);
  assert.equal(surface()!.style.top, `${600 - 6 - 520}px`);
  typeKey(active()!, 'Escape');
  assert.equal(observed.length, 0, 'no observer while closed');
  restore();
  view.ResizeObserver = had;
  m.unmount();
});

test('with a head, focus moves to the first control of its body, not to the head’s close button', () => {
  const m = form({ title: 'Key' });
  press(m.find('#trigger')!);
  same(active(), m.find('#value'));
  m.unmount();
  const n = mount(h(Popover, { label: 'Key', title: 'Key', open: true, anchor: { x: 10, y: 10 }, children: h('p', null, 'Nothing to press') }));
  assert.equal(active()?.getAttribute('aria-label'), 'Close', 'no control in its body: the close button');
  n.unmount();
});

test('taller than its room, it is held to it and scrolls, never covering its anchor', () => {
  const restore = sizeAll('pu-popover', 200, 900);
  const m = mount(h(Popover, { label: 'Key', side: 'top', trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('input') }));
  placeAt(m.find('#trigger')!, { left: 100, top: 400, width: 40, height: 24 });
  press(m.find('#trigger')!);
  assert.equal(surface()!.getAttribute('data-side'), 'top');
  assert.equal(surface()!.style.maxHeight, `${400 - 6 - 8}px`);
  assert.equal(surface()!.style.top, '8px');
  restore();
  m.unmount();
});

test('held to its room, its body scrolls: its own scroll does not place it again, and a placement keeps the scroll', async () => {
  const restore = sizeAll('pu-popover', 200, 900);
  const m = mount(h(Popover, { label: 'Key', title: 'Key', side: 'top', trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('input') }));
  placeAt(m.find('#trigger')!, { left: 100, top: 400, width: 40, height: 24 });
  press(m.find('#trigger')!);
  const box = surface()!;
  const body = box.querySelector<HTMLElement>('.pu-popover__body')!;
  // As a browser does: letting go of the held height scrolls the body back to its top.
  let top = 0;
  Object.defineProperty(body, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => void (top = v) });
  const real = box.style;
  const watched = new Proxy(real, {
    get: (target, name) => Reflect.get(target, name),
    set: (target, name, value) => {
      if (name === 'maxHeight' && value === '') top = 0;
      return Reflect.set(target, name, value);
    },
  });
  Object.defineProperty(box, 'style', { configurable: true, get: () => watched });
  body.scrollTop = 200;
  box.style.left = '5px';
  // Nor where its anchor has moved unheard: what a person scrolls does not go from under their hand.
  placeAt(m.find('#trigger')!, { left: 130, top: 400, width: 40, height: 24 });
  act(() => {
    body.dispatchEvent(new dom.Event('scroll'));
  });
  await wait(40);
  assert.equal(box.style.left, '5px', 'its own scroll: not placed again');
  assert.equal(body.scrollTop, 200);
  // The anchor moved and the page scrolled: placed again, and the body keeps where it was scrolled.
  placeAt(m.find('#trigger')!, { left: 160, top: 400, width: 40, height: 24 });
  act(() => {
    dom.dispatchEvent(new dom.Event('scroll'));
  });
  await wait(40);
  assert.equal(box.style.left, '160px', 'placed again');
  assert.equal(body.scrollTop, 200, 'and still scrolled');
  assert.ok(box.querySelector('.pu-popover__head') && !body.contains(box.querySelector('.pu-popover__head')), 'its head is outside what scrolls');
  restore();
  m.unmount();
});

test('drawn open and held to its room, its first control is in sight', () => {
  const restore = sizeAll('pu-popover', 200, 900);
  const proto = dom.HTMLElement.prototype;
  const [rect, width] = [proto.getBoundingClientRect, Object.getOwnPropertyDescriptor(proto, 'offsetWidth')!];
  const isBody = (el: Element): boolean => el.classList?.contains('pu-popover__body');
  let top = 0;
  // As a browser has it: laid out with the held height let go, a body has nothing to scroll, and is at its top.
  Object.defineProperty(proto, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (this.classList?.contains('pu-popover') && this.style.maxHeight === '') top = 0;
      return width.get!.call(this);
    },
  });
  Object.defineProperty(proto, 'scrollTop', { configurable: true, get(this: Element) { return isBody(this) ? top : 0; }, set(this: Element, to: number) { if (isBody(this)) top = to; } });
  // The body shows 380 px of itself, and its field stands 500 down.
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const at = isBody(this) ? { y: 20, height: 380 } : this.id === 'find' ? { y: 520 - top, height: 28 } : null;
    return at ? ({ x: 0, left: 0, right: 200, width: 200, y: at.y, top: at.y, height: at.height, bottom: at.y + at.height, toJSON() {} } as DOMRect) : rect.call(this);
  };
  const m = mount(h(Popover, { label: 'Easings', open: true, anchor: { x: 100, y: 410 }, children: h('input', { id: 'find' }) }));
  assert.ok(surface()!.style.maxHeight, 'it is held');
  same(active(), dom.document.getElementById('find'));
  assert.equal(top, 148, 'the body stands where its field is whole at the foot');
  m.unmount();
  proto.getBoundingClientRect = rect;
  Object.defineProperty(proto, 'offsetWidth', width);
  delete (proto as unknown as Record<string, unknown>).scrollTop;
  restore();
});

test('a popover stays open when the window loses focus', async () => {
  const m = form();
  press(m.find('#trigger')!);
  const had = dom.document.hasFocus;
  dom.document.hasFocus = () => false;
  await act(async () => {
    dom.dispatchEvent(new dom.Event('blur'));
    await new Promise((done) => setTimeout(done, 10));
  });
  dom.document.hasFocus = had;
  assert.ok(surface());
  m.unmount();
});

test('held to its room, a part keeps the scroll of a scroller deep inside it across a re-place, reads none, and forgets on close', async () => {
  const { keepScroll, standBeside } = await import('./float.ts');
  const part = dom.document.createElement('div');
  const body = dom.document.createElement('div');
  const deep = dom.document.createElement('div');
  const still = dom.document.createElement('div');
  body.append(deep, still);
  part.append(body);
  dom.document.body.append(part);
  let deepTop = 0;
  let deepLeft = 0;
  let stillReads = 0;
  Object.defineProperty(deep, 'scrollTop', { configurable: true, get: () => deepTop, set: (v: number) => (deepTop = v) });
  Object.defineProperty(deep, 'scrollLeft', { configurable: true, get: () => deepLeft, set: (v: number) => (deepLeft = v) });
  Object.defineProperty(still, 'scrollTop', { configurable: true, get: () => (stillReads += 1, 0), set: () => {} });
  const stop = keepScroll(part);
  deepTop = 200;
  deepLeft = 40;
  deep.dispatchEvent(new dom.Event('scroll'));
  // Letting the held height go scrolls it back to the start, as a browser does.
  deepTop = 0;
  deepLeft = 0;
  standBeside(part, { left: 10, top: 10, right: 20, bottom: 20 }, { side: 'bottom' }, true);
  assert.equal(deepTop, 200, 'the deep list is where it was');
  assert.equal(deepLeft, 40, 'across as well');
  assert.equal(stillReads, 0, 'nothing that never scrolled is read');
  stop();
  deepTop = 90;
  deep.dispatchEvent(new dom.Event('scroll'));
  deepTop = 0;
  standBeside(part, { left: 10, top: 10, right: 20, bottom: 20 }, { side: 'bottom' }, true);
  assert.equal(deepTop, 0, 'closed: its listener is gone and nothing is put back');
  part.remove();
});

test('its anchor scrolled off and back again to where it was: it is beside it each time', async () => {
  const restore = sizeAll('pu-popover', 200, 100);
  const m = form();
  const trigger = m.find('#trigger')!;
  placeAt(trigger, { left: 100, top: 100, width: 40, height: 24 });
  press(trigger);
  for (const top of [60, 100, 140, 100]) {
    placeAt(trigger, { left: 100, top, width: 40, height: 24 });
    act(() => void dom.dispatchEvent(new dom.Event('scroll')));
    await wait(40);
    assert.equal(surface()!.style.top, `${top + 30}px`);
  }
  restore();
  m.unmount();
});

test('as wide as it is told, or as its content asks, and never wider than the window; left out, the stylesheet’s 320', () => {
  const style = (width?: number | 'content'): (string | undefined)[] => {
    const m = form({ defaultOpen: true, ...(width === undefined ? {} : { width }) });
    const { width: w, maxWidth } = surface()!.style;
    m.unmount();
    return [w, maxWidth];
  };
  assert.deepEqual(style(), ['', '']);
  assert.deepEqual(style('content'), ['', 'calc(100vw - 16px)']);
  assert.deepEqual(style(560), ['560px', 'calc(100vw - 16px)']);
});
