// The popover: focus moved in and given back; ⇥ past the last closes it (non-modal); held inside when modal with
// the rest inert; Esc after a field used its own; a press outside; placement; its trigger's states.
import { dom, hearEsc, watchWindowListeners } from './dom.test-helper.ts';
import { mount, press, sizeAll, typeKey, cleanup } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Popover } from './popover.ts';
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

test('a head with its title and a close button named Close', () => {
  const m = form({ title: 'Key' });
  press(m.find('#trigger')!);
  assert.equal(dom.document.querySelector('.pu-popover__title')!.textContent, 'Key');
  const close = dom.document.querySelector<HTMLElement>('.pu-popover__head button')!;
  assert.equal(close.getAttribute('aria-label'), 'Close');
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
  const n = mount(h('div', null, h('button', { type: 'button', id: 'b', ref: (el: HTMLElement | null) => (anchorEl.current = el) }), h(Popover, { label: 'Colour', anchor: anchorEl, defaultOpen: false, children: h('input', { id: 'hex' }) })));
  const b = n.find('#b')!;
  act(() => b.focus());
  n.render(h('div', null, h('button', { type: 'button', id: 'b', ref: (el: HTMLElement | null) => (anchorEl.current = el) }), h(Popover, { label: 'Colour', anchor: anchorEl, open: true, children: h('input', { id: 'hex' }) })));
  same(active(), n.find('#hex'));
  typeKey(active()!, 'Escape');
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

test('unmounted while open: no listener, no layer, no inert left', () => {
  const watch = watchWindowListeners();
  const m = form({ modal: true });
  press(m.find('#trigger')!);
  assert.equal(layersOpen(dom.document), 1);
  m.unmount();
  assert.equal(layersOpen(dom.document), 0);
  assert.equal(dom.document.querySelectorAll('[inert]').length, 0);
  assert.equal(watch.live(), 0);
  watch.stop();
});
