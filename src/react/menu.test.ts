// The menu: opened by a trigger or at a point; its keys (arrows, Home, End, ↵, Space, letters, → ←, Esc, ⇥); focus
// given back before a line runs; submenus; a press outside; a right click on a line; placement; its states.
import { dom, hearEsc, watchWindowListeners } from './dom.test-helper.ts';
import { fire, hover, mount, press, rightClick, sizeAll, typeKey, wait, cleanup } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { same } from './safe-assert.test-helper.ts';
import { act, createElement as h, useState } from 'react';
import { Menu, type MenuEntry } from './menu.ts';
import { layersOpen } from './layers.ts';

afterEach(cleanup);

const panel = (level = 0) => dom.document.querySelector<HTMLElement>(`[role="menu"][data-pu-menu-level="${level}"]`);
const line = (id: string) => dom.document.querySelector<HTMLElement>(`[data-pu-line="${id}"]`);
const active = () => dom.document.activeElement as HTMLElement | null;

function lines(log: string[], extra: Partial<Record<string, unknown>> = {}): MenuEntry[] {
  return [
    { id: 'reset', label: 'Reset to default', onSelect: () => log.push(`reset:${(active() as HTMLElement | null)?.id ?? ''}`) },
    { id: 'key', label: 'Add a keyframe', keys: 'K', onSelect: () => log.push('key') },
    { id: 'off', label: 'Paste the value', disabled: 'Nothing copied yet' },
    { type: 'separator' },
    {
      id: 'more',
      label: 'Copy as',
      items: [
        { id: 'css', label: 'CSS', onSelect: () => log.push('css') },
        { id: 'json', label: 'JSON', onSelect: () => log.push('json') },
      ],
    },
    { id: 'delete', label: 'Delete', danger: true, keys: '⌫', onSelect: () => log.push('delete') },
    ...((extra.more as MenuEntry[]) ?? []),
  ];
}

function withTrigger(log: string[], props: Record<string, unknown> = {}) {
  return mount(h('div', null, h(Menu, { label: 'Glow', items: lines(log), trigger: h('button', { type: 'button', id: 'trigger' }, 'More'), ...props }), h('button', { type: 'button', id: 'elsewhere' }, 'x')));
}

test('a press on the trigger opens it, focus on the menu itself; again closes it', () => {
  const log: string[] = [];
  const m = withTrigger(log);
  const trigger = m.find('#trigger')!;
  assert.equal(trigger.getAttribute('aria-haspopup'), 'menu');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  press(trigger);
  assert.ok(panel());
  assert.equal(panel()!.getAttribute('aria-label'), 'Glow');
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(trigger.getAttribute('data-state'), 'open');
  assert.equal(trigger.getAttribute('aria-controls'), panel()!.id);
  same(active(), panel());
  press(trigger);
  same(panel(), null);
  m.unmount();
});

test('from the keyboard: ↓ opens on the first line, ↑ on the last; arrows skip a disabled line and wrap', () => {
  const m = withTrigger([]);
  const trigger = m.find('#trigger')!;
  typeKey(trigger, 'ArrowDown');
  same(active(), line('reset'));
  typeKey(active()!, 'ArrowDown');
  same(active(), line('key'));
  typeKey(active()!, 'ArrowDown');
  same(active(), line('more'), 'the disabled line and the separator are skipped');
  typeKey(active()!, 'End');
  same(active(), line('delete'));
  typeKey(active()!, 'ArrowDown');
  same(active(), line('reset'), 'wraps');
  typeKey(active()!, 'Home');
  same(active(), line('reset'));
  typeKey(active()!, 'Escape');
  same(panel(), null);
  same(active(), trigger);
  typeKey(trigger, 'ArrowUp');
  same(active(), line('delete'));
  typeKey(active()!, 'Escape');
  m.unmount();
});

test('choosing a line closes the menu and gives focus back before the line runs; ↵ and Space choose', () => {
  const log: string[] = [];
  const m = withTrigger(log);
  const trigger = m.find('#trigger')!;
  press(trigger);
  press(line('reset')!);
  assert.deepEqual(log, ['reset:trigger']);
  same(panel(), null);
  typeKey(trigger, 'ArrowDown');
  typeKey(active()!, 'ArrowDown');
  typeKey(active()!, 'Enter');
  typeKey(trigger, 'ArrowUp');
  typeKey(active()!, ' ');
  assert.deepEqual(log, ['reset:trigger', 'key', 'delete']);
  m.unmount();
});

test('a tick line flips and the menu stays open', () => {
  function Ticks() {
    const [on, setOn] = useState(false);
    return h(Menu, { label: 'View', items: [{ id: 'snap', label: 'Snapping', checked: on, onSelect: () => setOn(!on) }], trigger: h('button', { type: 'button', id: 't' }, 'View') });
  }
  const m = mount(h(Ticks));
  press(m.find('#t')!);
  assert.equal(line('snap')!.getAttribute('role'), 'menuitemcheckbox');
  assert.equal(line('snap')!.getAttribute('aria-checked'), 'false');
  press(line('snap')!);
  assert.ok(panel(), 'still open');
  assert.equal(line('snap')!.getAttribute('aria-checked'), 'true');
  assert.ok(line('snap')!.querySelector('.pu-menu__mark svg'), 'the tick drawn at the end');
  m.unmount();
});

test('submenus: → opens on its first line, ← and Esc close one level and give focus back to its line', () => {
  const log: string[] = [];
  const esc = hearEsc();
  const m = withTrigger(log);
  typeKey(m.find('#trigger')!, 'ArrowDown');
  typeKey(active()!, 'End');
  typeKey(active()!, 'ArrowUp');
  same(active(), line('more'));
  assert.equal(line('more')!.getAttribute('aria-haspopup'), 'menu');
  typeKey(active()!, 'ArrowRight');
  assert.ok(panel(1));
  assert.equal(line('more')!.getAttribute('aria-expanded'), 'true');
  assert.equal(panel(1)!.getAttribute('aria-labelledby'), line('more')!.id);
  same(active(), line('css'));
  typeKey(active()!, 'ArrowLeft');
  same(panel(1), null);
  same(active(), line('more'));
  typeKey(active()!, 'Enter');
  same(active(), line('css'));
  typeKey(active()!, 'Escape');
  same(panel(1), null);
  assert.ok(panel(0), 'one level only');
  same(active(), line('more'));
  typeKey(active()!, 'ArrowRight');
  typeKey(active()!, 'ArrowDown');
  typeKey(active()!, 'Enter');
  assert.deepEqual(log, ['json']);
  same(panel(0), null, 'a line of a submenu closes every level');
  same(active(), m.find('#trigger'));
  assert.equal(esc.count(), 0, 'no Esc reached the window');
  esc.stop();
  m.unmount();
});

test('a rest of 100 ms on a submenu’s line opens it; the pointer may cross other lines to reach it', async () => {
  const m = withTrigger([]);
  press(m.find('#trigger')!);
  hover(line('more')!);
  same(panel(1), null);
  await wait(130);
  assert.ok(panel(1));
  same(active(), line('more'), 'focus stays with the line: the keys are still the menu’s');
  // Crossing the next line on the way does not close it at once, and reaching the submenu keeps it.
  hover(line('delete')!);
  fire(panel(1)!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  await wait(130);
  assert.ok(panel(1), 'kept');
  hover(line('reset')!);
  await wait(130);
  same(panel(1), null, 'resting on another line closes it');
  m.unmount();
});

test('letters move to the next line that starts with them; a disabled line is reached, to hear its reason', async () => {
  const m = withTrigger([]);
  typeKey(m.find('#trigger')!, 'ArrowDown');
  typeKey(active()!, 'p');
  same(active(), line('off'));
  assert.equal(line('off')!.getAttribute('aria-disabled'), 'true');
  const why = dom.document.getElementById(line('off')!.getAttribute('aria-describedby')!);
  assert.equal(why?.textContent, 'Nothing copied yet');
  typeKey(active()!, 'Enter');
  assert.ok(panel(), 'a disabled line does not run');
  await wait(650);
  typeKey(active()!, 'd');
  same(active(), line('delete'));
  await wait(650);
  typeKey(active()!, 'a');
  typeKey(active()!, 'd');
  same(active(), line('key'), '“ad” joined within 600 ms');
  m.unmount();
});

test('⇥ closes it and focus goes on from the trigger; a press outside closes all without moving focus', () => {
  const m = withTrigger([]);
  const trigger = m.find('#trigger')!;
  typeKey(trigger, 'ArrowDown');
  typeKey(active()!, 'Tab');
  same(panel(), null);
  same(active(), trigger);
  press(trigger);
  typeKey(panel()!, 'ArrowDown');
  typeKey(active()!, 'End');
  typeKey(active()!, 'ArrowUp');
  typeKey(active()!, 'ArrowRight');
  assert.ok(panel(1));
  const elsewhere = m.find('#elsewhere')!;
  act(() => elsewhere.focus());
  press(elsewhere);
  same(panel(0), null);
  same(panel(1), null);
  same(active(), elsewhere);
  m.unmount();
});

test('a right click on a line of an open menu runs it; the menu never shows the browser’s', () => {
  const log: string[] = [];
  const m = withTrigger(log);
  press(m.find('#trigger')!);
  const onPanel = rightClick(panel()!);
  assert.ok(onPanel.defaultPrevented);
  rightClick(line('key')!);
  assert.deepEqual(log, ['key']);
  m.unmount();
});

test('at a point: opened beside it, flipped at the window’s right edge; focus returns to what had it', () => {
  const restore = sizeAll('pu-menu', 220, 120);
  function AtPoint() {
    const [at, setAt] = useState<{ x: number; y: number } | null>(null);
    return h(
      'div',
      { id: 'surface', tabIndex: 0, onContextMenu: (e: MouseEvent) => (e.preventDefault(), setAt({ x: e.clientX, y: e.clientY })) },
      at ? h(Menu, { anchor: at, open: true, onOpenChange: (o: boolean) => !o && setAt(null), label: 'Layer', items: [{ id: 'a', label: 'Rename' }] }) : null,
    );
  }
  const m = mount(h(AtPoint));
  const surface = m.find('#surface')!;
  act(() => surface.focus());
  rightClick(surface, 1000, 100);
  assert.ok(panel());
  assert.equal(panel()!.style.left, `${1000 - 220}px`);
  assert.equal(panel()!.style.top, '102px');
  rightClick(surface, 300, 700);
  assert.equal(panel()!.getAttribute('data-side'), 'top', 'flipped above the point near the foot');
  typeKey(panel()!, 'Escape');
  same(panel(), null);
  same(active(), surface);
  restore();
  m.unmount();
});

test('a submenu near the window’s right edge opens to the start side', async () => {
  const restore = sizeAll('pu-menu', 220, 120);
  const m = mount(h(Menu, { anchor: { x: 900, y: 100 }, open: true, label: 'Layer', items: lines([]) }));
  typeKey(panel()!, 'ArrowDown');
  typeKey(active()!, 'End');
  typeKey(active()!, 'ArrowUp');
  typeKey(active()!, 'ArrowRight');
  assert.equal(panel(1)!.getAttribute('data-side'), 'left');
  restore();
  m.unmount();
});

test('its lines: keys as the platform writes them, aria-keyshortcuts, an icon column, danger, a group label, lines coming', () => {
  dom.document.documentElement.setAttribute('data-os', 'windows');
  const m = mount(
    h(Menu, {
      label: 'Edit',
      open: true,
      anchor: { x: 10, y: 10 },
      loading: 2,
      items: [{ type: 'label', label: 'Clipboard' }, { id: 'copy', label: 'Copy', keys: '⌘ C', icon: h('svg', { id: 'icon' }) }, { id: 'del', label: 'Delete', danger: true }],
    }),
  );
  assert.equal(line('copy')!.querySelector('.pu-menu__keys')!.textContent, 'CtrlC');
  assert.equal(line('copy')!.getAttribute('aria-keyshortcuts'), 'Control+C');
  assert.ok(panel()!.hasAttribute('data-icons'));
  assert.ok(line('del')!.querySelector('.pu-menu__icon'), 'the icon column is kept on every line');
  assert.equal(line('del')!.getAttribute('data-danger'), 'true');
  assert.equal(dom.document.querySelector('.pu-menu__group')!.textContent, 'Clipboard');
  assert.equal(dom.document.querySelectorAll('.pu-menu__line--coming').length, 2);
  dom.document.documentElement.removeAttribute('data-os');
  m.unmount();
});

test('render: rest, a line focused, disabled, ticked, danger and a submenu open, in compact and comfortable', () => {
  for (const density of ['compact', 'comfortable']) {
    const m = mount(
      h('div', { 'data-density': density }, h(Menu, { label: 'Glow', items: lines([], { more: [{ id: 'tick', label: 'Snapping', checked: true }] }), trigger: h('button', { type: 'button', id: 'trigger' }, 'More') })),
    );
    typeKey(m.find('#trigger')!, 'ArrowDown');
    assert.equal(line('reset')!.getAttribute('data-active'), 'true');
    assert.equal(line('reset')!.getAttribute('role'), 'menuitem');
    assert.equal(line('off')!.getAttribute('aria-disabled'), 'true');
    assert.equal(line('tick')!.getAttribute('aria-checked'), 'true');
    assert.equal(line('delete')!.getAttribute('data-danger'), 'true');
    assert.equal(dom.document.querySelectorAll('[role="separator"]').length, 1);
    typeKey(active()!, 'End');
    typeKey(active()!, 'ArrowUp');
    typeKey(active()!, 'ArrowUp');
    typeKey(active()!, 'ArrowRight');
    assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 2);
    m.unmount();
  }
});

test('unmounted while open, a submenu with it: no listener, no layer, no panel left', () => {
  const watch = watchWindowListeners();
  const m = withTrigger([]);
  typeKey(m.find('#trigger')!, 'ArrowDown');
  typeKey(active()!, 'End');
  typeKey(active()!, 'ArrowUp');
  typeKey(active()!, 'ArrowRight');
  assert.equal(layersOpen(dom.document), 1);
  m.unmount();
  assert.equal(layersOpen(dom.document), 0);
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0);
  assert.equal(watch.live(), 0);
  watch.stop();
});
