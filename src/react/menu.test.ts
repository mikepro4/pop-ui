// The menu: opened by a trigger or at a point; its keys (arrows, Home, End, ↵, Space, letters, → ←, Esc, ⇥); focus
// given back before a line runs; submenus; a press outside; a right click on a line; placement; the scope it was
// opened in; a scroll or a resize; its place on the layer stack; its states.
import { dom, hearEsc } from './dom.test-helper.ts';
import { fingerScreen, fire, hover, mount, placeAt, press, rightClick, sizeAll, sizeWindow, typeKey, wait, watchListeners, cleanup } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { same } from './safe-assert.test-helper.ts';
import { act, createElement as h, useState, type ReactElement } from 'react';
import { Menu, type MenuEntry } from './menu.ts';
import { Popover } from './popover.ts';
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

test('a pointer that comes to rest on a line cut by the list’s edge scrolls nothing; the keys bring the line into view', () => {
  const m = withTrigger([]);
  press(m.find('#trigger')!);
  const list = panel()!;
  const has = (el: Element, sizes: Record<string, number>): void => {
    for (const [name, value] of Object.entries(sizes)) Object.defineProperty(el, name, { configurable: true, value });
  };
  has(list, { clientHeight: 40, scrollHeight: 130 });
  [...list.querySelectorAll('.pu-menu__line')].forEach((el, i) => has(el, { offsetTop: i * 24, offsetHeight: 24 }));
  hover(line('key')!);
  same(active(), line('key'));
  assert.equal(list.scrollTop, 0);
  typeKey(active()!, 'ArrowUp');
  assert.equal(list.scrollTop, 0);
  typeKey(active()!, 'ArrowDown');
  same(active(), line('key'));
  assert.ok(list.scrollTop >= 8, `scrolled by ${list.scrollTop}`);
  m.unmount();
});

test('slantwise to a submenu: the line that is open is the one lit again, and has the keys, whatever was crossed on the way', async () => {
  const lit = (level: number) => [...panel(level)!.querySelectorAll<HTMLElement>('[data-active]')].map((el) => el.dataset.puLine).join();
  const m = withTrigger([]);
  press(m.find('#trigger')!);
  hover(line('more')!);
  await wait(130);
  hover(line('delete')!);
  assert.equal(lit(0), 'delete', 'on the way');
  hover(panel(1)!);
  assert.deepEqual([lit(0), lit(1)], ['more', '']);
  same(active(), line('more'));
  hover(line('json')!);
  assert.deepEqual([lit(0), lit(1)], ['more', 'json']);
  same(active(), line('json'));
  await wait(130);
  assert.ok(panel(1), 'kept');
  // From its lines to its own edge, the keys stay in it.
  hover(panel(1)!);
  same(active(), line('json'));
  typeKey(active()!, 'ArrowUp');
  same(active(), line('css'));
  // A finger lights nothing on its way.
  hover(line('delete')!);
  hover(panel(1)!, 'touch');
  assert.equal(lit(0), 'delete');
  m.unmount();
});

test('across the first list to a submenu of a submenu: every line that is open is lit, and none of them closes', async () => {
  const deep: MenuEntry[] = [
    { id: 'view', label: 'View', items: [{ id: 'one', label: 'One' }, { id: 'zoom', label: 'Zoom', items: [{ id: 'in', label: 'In' }, { id: 'out', label: 'Out' }] }] },
    { id: 'text', label: 'Text' },
  ];
  const lit = () => [0, 1, 2].map((level) => [...(panel(level)?.querySelectorAll<HTMLElement>('[data-active]') ?? [])].map((el) => el.dataset.puLine).join());
  const m = mount(h(Menu, { label: 'Page', items: deep, trigger: h('button', { type: 'button', id: 'trigger' }, 'Page') }));
  press(m.find('#trigger')!);
  hover(line('view')!);
  await wait(130);
  hover(line('zoom')!);
  await wait(130);
  hover(line('text')!);
  hover(panel(2)!);
  assert.deepEqual(lit(), ['view', 'zoom', '']);
  same(active(), line('zoom'), 'the keys are with the deepest that is open');
  hover(line('in')!);
  await wait(130);
  assert.deepEqual(lit(), ['view', 'zoom', 'in']);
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

test('a second line that comes while it is open: it stands anew, by the room it takes now', () => {
  let restore = sizeAll('pu-menu', 220, 120);
  const menu = (more?: string): ReactElement => h(Menu, { anchor: { x: 300, y: 700 }, open: true, label: 'Layer', items: [{ id: 'a', label: 'Rename', ...(more ? { more } : {}) }] });
  const m = mount(menu());
  const top = parseFloat(panel()!.style.top);
  restore();
  restore = sizeAll('pu-menu', 220, 150);
  m.render(menu('Its name in the list'));
  assert.equal(parseFloat(panel()!.style.top), top - 30);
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

test('unmounted while open, a submenu with it: no listener on the window or the document, no layer, no panel left', () => {
  const watch = watchListeners();
  const m = withTrigger([]);
  typeKey(m.find('#trigger')!, 'ArrowDown');
  typeKey(active()!, 'End');
  typeKey(active()!, 'ArrowUp');
  typeKey(active()!, 'ArrowRight');
  assert.equal(layersOpen(dom.document), 2, 'each level is a layer');
  m.unmount();
  assert.equal(layersOpen(dom.document), 0);
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0);
  assert.equal(watch.live(), 0);
  watch.stop();
});

test('a submenu opened by resting on its line: → or ↵ then moves focus into it', async () => {
  for (const key of ['ArrowRight', 'Enter']) {
    const m = withTrigger([]);
    press(m.find('#trigger')!);
    hover(line('more')!);
    await wait(130);
    assert.ok(panel(1));
    same(active(), line('more'), 'resting leaves the keys with the line');
    typeKey(active()!, key);
    same(active(), line('css'), key);
    m.unmount();
  }
});

test('the same letter again walks through the lines it starts; letters joined find a word', () => {
  const items = [{ id: 'alpha', label: 'Alpha' }, { id: 'blur', label: 'Blur' }, { id: 'bold', label: 'Bold' }, { id: 'back', label: 'Back' }];
  const m = mount(h(Menu, { label: 'M', items, trigger: h('button', { type: 'button', id: 't' }, 'M') }));
  typeKey(m.find('#t')!, 'ArrowDown');
  typeKey(active()!, 'b');
  same(active(), line('blur'));
  typeKey(active()!, 'b');
  same(active(), line('bold'), 'b again: the next line that starts with b');
  typeKey(active()!, 'b');
  same(active(), line('back'));
  typeKey(active()!, 'b');
  same(active(), line('blur'), 'and round');
  m.unmount();
  const n = mount(h(Menu, { label: 'M', items, trigger: h('button', { type: 'button', id: 't' }, 'M') }));
  typeKey(n.find('#t')!, 'ArrowDown');
  typeKey(active()!, 'b');
  typeKey(active()!, 'o');
  same(active(), line('bold'), '“bo”');
  n.unmount();
});

test('Esc while a disabled line’s reason shows closes the reason first, then the menu', () => {
  const m = withTrigger([]);
  typeKey(m.find('#trigger')!, 'ArrowDown');
  typeKey(active()!, 'p');
  same(active(), line('off'));
  const reason = dom.document.querySelector<HTMLElement>('[role="tooltip"]');
  assert.equal(reason?.textContent, 'Nothing copied yet');
  typeKey(active()!, 'Escape');
  same(dom.document.querySelector('[role="tooltip"]'), null, 'the reason went');
  assert.ok(panel(), 'the menu stays');
  typeKey(active()!, 'Escape');
  same(panel(), null);
  m.unmount();
});

test('it takes the theme, density, direction and language of where it was opened; ← opens a submenu right to left', () => {
  const restore = sizeAll('pu-menu', 220, 120);
  const m = mount(
    h(
      'section',
      { 'data-theme': 'light', 'data-density': 'comfortable', dir: 'rtl', lang: 'he' },
      h(Menu, { label: 'Glow', items: lines([]), trigger: h('button', { type: 'button', id: 'trigger' }, 'More') }),
    ),
  );
  placeAt(m.find('#trigger')!, { left: 600, top: 100, width: 60, height: 24 });
  typeKey(m.find('#trigger')!, 'ArrowDown');
  assert.deepEqual(
    ['data-theme', 'data-density', 'dir', 'lang'].map((name) => panel()!.getAttribute(name)),
    ['light', 'comfortable', 'rtl', 'he'],
  );
  assert.equal(panel()!.style.left, `${660 - 220}px`, 'its start is the trigger’s right edge');
  typeKey(active()!, 'End');
  typeKey(active()!, 'ArrowUp');
  typeKey(active()!, 'ArrowRight');
  same(panel(1), null, '→ points away from a submenu that opens to the left');
  typeKey(active()!, 'ArrowLeft');
  assert.ok(panel(1));
  assert.equal(panel(1)!.getAttribute('dir'), 'rtl', 'and its submenu too');
  assert.equal(panel(1)!.getAttribute('data-side'), 'left');
  same(active(), line('css'));
  typeKey(active()!, 'ArrowRight');
  same(panel(1), null, '→ closes it');
  same(active(), line('more'));
  restore();
  m.unmount();
});

test('placed by its laid-out size, not by the size its opening scale draws it at; and only when its lines change', () => {
  const restore = sizeAll('pu-menu', 220, 120);
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
  const sized = proto.getBoundingClientRect;
  // While it opens it is drawn at 0.97 of its size.
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const r = sized.call(this);
    if (!this.classList?.contains('pu-menu')) return r;
    return { ...r, width: r.width * 0.97, height: r.height * 0.97, right: r.left + r.width * 0.97, bottom: r.top + r.height * 0.97 } as DOMRect;
  };
  const view = (items: MenuEntry[]) => h(Menu, { anchor: { x: 1000, y: 100 }, open: true, label: 'Layer', items });
  const m = mount(view([{ id: 'a', label: 'Rename' }]));
  assert.equal(panel()!.style.left, `${1000 - 220}px`);
  panel()!.style.left = '5px';
  m.render(view([{ id: 'a', label: 'Rename' }]));
  assert.equal(panel()!.style.left, '5px', 'a render with the same lines does not place it again');
  m.render(view([{ id: 'a', label: 'Rename' }, { id: 'b', label: 'Duplicate' }]));
  assert.equal(panel()!.style.left, `${1000 - 220}px`, 'new lines: placed again');
  proto.getBoundingClientRect = sized;
  restore();
  m.unmount();
});

test('a scroll that moves what it stands at, or a change of the window’s size, closes it and gives focus back; its own scroll does not', () => {
  for (const close of ['scroll', 'resize']) {
    const m = withTrigger([]);
    const trigger = m.find('#trigger')!;
    placeAt(trigger, { left: 100, top: 300, width: 80, height: 24 });
    typeKey(trigger, 'ArrowDown');
    fire(panel()!, new dom.Event('scroll'));
    assert.ok(panel(), 'a long menu scrolling its own lines stays open');
    if (close === 'scroll') placeAt(trigger, { left: 100, top: 298, width: 80, height: 24 });
    fire(close === 'scroll' ? dom.document.body : dom, new dom.Event(close, { bubbles: close === 'scroll' }));
    same(panel(), null, close);
    same(active(), trigger, close);
    m.unmount();
  }
});

test('what scrolls elsewhere is nothing to it, by whatever hand: open it stays, and where it is', () => {
  const m = withTrigger([]);
  const trigger = m.find('#trigger')!;
  placeAt(trigger, { left: 100, top: 300, width: 80, height: 24 });
  typeKey(trigger, 'ArrowDown');
  panel()!.style.left = '5px';
  // A list that keeps to its own end, a panel gone to its top; and what holds the trigger, heard late, with nothing moved.
  for (const what of [m.find('#elsewhere')!, m.host, dom.document, dom]) {
    for (let i = 0; i < 3; i += 1) fire(what, new dom.Event('scroll'));
    assert.ok(panel());
  }
  same(active(), line('reset'), 'the keyboard is in it still');
  assert.equal(panel()!.style.left, '5px', 'and it is not placed again');
  // Half a pixel is a browser's rounding. Across counts as well as up.
  placeAt(trigger, { left: 100, top: 299.5, width: 80, height: 24 });
  fire(dom.document, new dom.Event('scroll'));
  assert.ok(panel());
  placeAt(trigger, { left: 98, top: 300, width: 80, height: 24 });
  fire(dom.document, new dom.Event('scroll'));
  same(panel(), null);
  m.unmount();
});

test('what it stands at may be moved along by a script a moment after the scroll: it closes in that frame, and asks no more once closed', () => {
  const frames: FrameRequestCallback[] = [];
  const { requestAnimationFrame, cancelAnimationFrame } = dom;
  dom.requestAnimationFrame = (run) => frames.push(run);
  dom.cancelAnimationFrame = (id) => void (id && delete frames[id - 1]);
  try {
    const m = withTrigger([]);
    const trigger = m.find('#trigger')!;
    placeAt(trigger, { left: 100, top: 300, width: 80, height: 24 });
    typeKey(trigger, 'ArrowDown');
    fire(dom.document, new dom.Event('scroll'));
    fire(m.find('#elsewhere')!, new dom.Event('scroll'));
    assert.equal(frames.length, 1, 'asked once a frame, however much scrolls');
    act(() => frames.pop()!(0));
    assert.ok(panel(), 'nothing has moved');
    fire(dom.document, new dom.Event('scroll'));
    placeAt(trigger, { left: 100, top: 240, width: 80, height: 24 });
    assert.ok(panel());
    act(() => frames.pop()!(0));
    same(panel(), null);
    // Closed by another way with a question still open: it is taken back.
    typeKey(trigger, 'ArrowDown');
    fire(dom.document, new dom.Event('scroll'));
    typeKey(active()!, 'Escape');
    assert.equal(frames.filter(Boolean).length, 0);
    m.unmount();
  } finally {
    Object.assign(dom, { requestAnimationFrame, cancelAnimationFrame });
  }
});

test('opened at a point, it closes when what the point was over goes from under it: moved, or scrolled inside there', () => {
  const at = { x: 140, y: 310 };
  let shown = true;
  const page = (from: boolean) =>
    h(
      'div',
      null,
      h('div', { id: 'list' }),
      h('div', { id: 'row' }, ['code', 'strip', 'side', 'head', 'foot'].map((id) => h('div', { id, key: id }))),
      h(Menu, { label: 'Row', items: lines([]), open: shown, anchor: { ...at, ...(from ? { from: dom.document.getElementById('row') } : {}) }, onOpenChange: (open: boolean) => void (shown = open) }),
    );
  const found = Object.getOwnPropertyDescriptor(dom.document, 'elementFromPoint');
  for (const from of [true, false]) {
    for (const [what, closes] of [['row', true], ['code', true], ['strip', false], ['side', false], ['head', false], ['foot', false], ['list', false], ['late', false]] as const) {
      shown = false;
      const m = mount(page(from));
      const row = m.find('#row')!;
      placeAt(row, { left: 100, top: 300, width: 400, height: 80 });
      placeAt(m.find('#code')!, { left: 120, top: 304, width: 200, height: 40 });
      // The point is over the code: these stand after it, before it, above it and below it in the row.
      placeAt(m.find('#strip')!, { left: 340, top: 304, width: 100, height: 40 });
      placeAt(m.find('#side')!, { left: 100, top: 304, width: 16, height: 40 });
      placeAt(m.find('#head')!, { left: 100, top: 300, width: 400, height: 4 });
      placeAt(m.find('#foot')!, { left: 100, top: 348, width: 400, height: 32 });
      // The row stays over a list that scrolls under it, and is no part of it (a bar over a grid).
      placeAt(m.find('#list')!, { left: 0, top: 0, width: 800, height: 700 });
      // With nothing named, what the point was over is asked of the page.
      dom.document.elementFromPoint = () => (from ? null : row);
      shown = true;
      m.render(page(from));
      assert.ok(panel());
      if (what === 'row') placeAt(row, { left: 100, top: 280, width: 400, height: 80 });
      fire(what === 'row' || what === 'late' ? dom.document : m.find(`#${what}`)!, new dom.Event('scroll'));
      assert.equal(shown, !closes, `${what}, ${from ? 'from it' : 'a bare point'}`);
      m.unmount();
    }
  }
  if (found) Object.defineProperty(dom.document, 'elementFromPoint', found);
  else delete (dom.document as unknown as Record<string, unknown>)['elementFromPoint'];
  // Over nothing the page can name, any scroll closes it but its own.
  shown = true;
  const bare = mount(h(Menu, { label: 'Page', items: lines([]), open: true, anchor: at, onOpenChange: (open: boolean) => void (shown = open) }));
  fire(panel()!, new dom.Event('scroll'));
  assert.ok(shown);
  fire(dom.document.body, new dom.Event('scroll'));
  assert.ok(!shown);
  bare.unmount();
});

test('on a phone the page moved a little by the browser’s bar or its keyboard takes the menu along; out of sight, turned, or a list scrolled closes it', () => {
  const off = fingerScreen();
  const { innerWidth, innerHeight } = dom;
  const sized = sizeAll('pu-menu', 220, 120);
  const open = () => {
    const m = withTrigger([]);
    const trigger = m.find('#trigger')!;
    placeAt(trigger, { left: 100, top: 300, width: 80, height: 24 });
    typeKey(trigger, 'ArrowDown');
    assert.equal(panel()!.style.top, '330px');
    return { m, trigger, to: (top: number) => placeAt(trigger, { left: 100, top, width: 80, height: 24 }) };
  };
  try {
    const { m, to } = open();
    to(250);
    fire(dom.document, new dom.Event('scroll'));
    assert.equal(panel()?.style.top, '280px', 'the bar: with its trigger, 50 px higher');
    to(240);
    sizeWindow(innerWidth, innerHeight - 300);
    assert.equal(panel()?.style.top, '270px', 'the keyboard');
    same(active(), line('reset'), 'and its line keeps the keyboard');
    to(-60);
    fire(dom.document, new dom.Event('scroll'));
    same(panel(), null, 'its trigger is out of sight');
    m.unmount();

    const turned = open();
    sizeWindow(innerHeight, innerWidth);
    same(panel(), null, 'turned');
    turned.m.unmount();

    const list = open();
    list.to(280);
    fire(list.m.host, new dom.Event('scroll'));
    same(panel(), null, 'its row went with the list that a finger scrolled');
    list.m.unmount();
  } finally {
    sized();
    off();
  }
});

test('inside a popover whose owner re-renders it with new callbacks: still the top layer, a press beside it closes it alone', () => {
  let render: (n: number) => void = () => {};
  function Owner() {
    const [n, setN] = useState(0);
    render = setN;
    return h(Popover, {
      label: `Key ${n}`,
      trigger: h('button', { type: 'button', id: 'p' }, 'Key'),
      onOpenChange: () => {},
      children: [
        h('input', { key: 'f', id: 'field' }),
        h(Menu, { key: 'm', label: 'Ease', onOpenChange: () => {}, items: [{ id: 'a', label: 'Linear' }], trigger: h('button', { type: 'button', id: 'm' }, 'Ease') }),
      ],
    });
  }
  const m = mount(h(Owner));
  press(m.find('#p')!);
  press(m.find('#m')!);
  assert.ok(panel());
  act(() => render(1));
  act(() => render(2));
  assert.equal(layersOpen(dom.document), 2);
  press(m.find('#field')!);
  same(panel(), null, 'the menu, on top, heard the press');
  assert.ok(dom.document.querySelector('[role="dialog"]'), 'the popover under it did not');
  m.unmount();
});

test('openedBy says how a menu at a point was opened: the keyboard lands on its first line, a pointer on the menu', () => {
  const m = mount(h('div', null, h('button', { type: 'button', id: 'b' }, 'B')));
  const b = m.find('#b')!;
  // Focused by script: not a keyboard focus, yet ⇧ F10 opened it.
  act(() => b.focus());
  m.render(h('div', null, h('button', { type: 'button', id: 'b' }, 'B'), h(Menu, { label: 'M', open: true, openedBy: 'keyboard', anchor: { x: 10, y: 10, from: b }, items: [{ id: 'a', label: 'Alpha' }] })));
  same(active(), line('a'), 'from the keyboard: its first line');
  m.render(h('div', null, h('button', { type: 'button', id: 'b' }, 'B')));
  act(() => b.focus());
  m.render(h('div', null, h('button', { type: 'button', id: 'b' }, 'B'), h(Menu, { label: 'M', open: true, openedBy: 'pointer', anchor: { x: 10, y: 10, from: b }, items: [{ id: 'a', label: 'Alpha' }] })));
  same(active(), panel(), 'by a pointer: the menu itself');
  m.unmount();
});

test('openedBy the keyboard, with a trigger: at a desk a press with the pointer too lands on the first line', () => {
  const tree = (density: string, openedBy?: 'keyboard') => h('div', { 'data-density': density }, h(Menu, { label: 'M', ...(openedBy ? { openedBy } : {}), trigger: h('button', { type: 'button', id: 't' }, 'T'), items: [{ id: 'a', label: 'Alpha' }] }));
  const m = mount(tree('compact', 'keyboard'));
  press(m.find('#t')!, { clientX: 5, clientY: 5 });
  same(active(), line('a'));
  m.render(h('div'));
  m.render(tree('compact'));
  press(m.find('#t')!, { clientX: 5, clientY: 5 });
  same(active(), panel(), 'without it, the menu itself, as ever');
  m.unmount();
});

test('at a point taken on an element that can take focus, focus goes back to it, unless what had focus was inside it', () => {
  let close: () => void = () => {};
  function Owner(props: { from: () => HTMLElement | null }) {
    const [open, setOpen] = useState(false);
    close = () => setOpen(false);
    return h(
      'div',
      null,
      h('div', { id: 'row', tabIndex: -1, onContextMenu: (e: MouseEvent) => (e.preventDefault(), setOpen(true)) }, h('input', { id: 'field' })),
      h('button', { type: 'button', id: 'elsewhere' }, 'x'),
      open ? h(Menu, { label: 'Row', open: true, openedBy: 'pointer', anchor: { x: 5, y: 5, from: props.from() }, onOpenChange: (o: boolean) => !o && setOpen(false), items: [{ id: 'a', label: 'Alpha' }] }) : null,
    );
  }
  const m = mount(h(Owner, { from: () => dom.document.getElementById('row') }));
  // Nothing more specific had focus (the body): back to the row.
  rightClick(m.find('#row')!);
  typeKey(panel()!, 'Escape');
  same(active(), m.find('#row'));
  // The field inside the row had focus: back to the field.
  act(() => m.find<HTMLInputElement>('#field')!.focus());
  rightClick(m.find('#row')!);
  typeKey(panel()!, 'Escape');
  same(active(), m.find('#field'));
  // Something outside the row had focus: the row, where the menu was taken.
  act(() => m.find('#elsewhere')!.focus());
  rightClick(m.find('#row')!);
  typeKey(panel()!, 'Escape');
  same(active(), m.find('#row'));
  void close;
  m.unmount();
});

test('closed by its owner while focus is in it: focus goes back to the trigger', () => {
  const view = (open: boolean) => h(Menu, { label: 'M', open, onOpenChange: () => {}, items: [{ id: 'a', label: 'Alpha' }], trigger: h('button', { type: 'button', id: 't' }, 'M') });
  const m = mount(view(false));
  act(() => m.find('#t')!.focus());
  m.render(view(true));
  typeKey(panel()!, 'ArrowDown');
  same(active(), line('a'));
  m.render(view(false));
  same(panel(), null);
  same(active(), m.find('#t'));
  m.unmount();
});

test('a key still being composed (an input method) is not a letter to look for', () => {
  const m = mount(h(Menu, { label: 'M', items: [{ id: 'alpha', label: 'Alpha' }, { id: 'blur', label: 'Blur' }], trigger: h('button', { type: 'button', id: 't' }, 'M') }));
  typeKey(m.find('#t')!, 'ArrowDown');
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'b', isComposing: true });
  fire(active()!, event);
  same(active(), line('alpha'));
  m.unmount();
});

test('placed before focus lands: a hidden menu could not take it', () => {
  const proto = dom.HTMLElement.prototype as unknown as { focus: (o?: FocusOptions) => void };
  const before = proto.focus;
  const seen: (string | null)[] = [];
  proto.focus = function (this: HTMLElement, o?: FocusOptions) {
    const box = this.closest('.pu-menu');
    if (box) seen.push(box.getAttribute('data-placed'));
    return before.call(this, o);
  };
  const m = withTrigger([]);
  typeKey(m.find('#trigger')!, 'ArrowDown');
  press(m.find('#trigger')!);
  press(m.find('#trigger')!);
  proto.focus = before;
  assert.ok(seen.length >= 2);
  assert.ok(seen.every((placed) => placed === ''), 'data-placed was set each time focus came in');
  m.unmount();
});

test('it keeps the scope of where it was opened while open: a region that turns dark makes it dark', async () => {
  const view = (theme: string) => h('section', { 'data-theme': theme }, h(Menu, { label: 'M', items: [{ id: 'a', label: 'Alpha' }], trigger: h('button', { type: 'button', id: 't' }, 'M') }));
  const m = mount(view('light'));
  press(m.find('#t')!);
  assert.equal(panel()!.getAttribute('data-theme'), 'light');
  m.render(view('dark'));
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(panel()!.getAttribute('data-theme'), 'dark');
  m.unmount();
});

test('the window losing focus closes it and gives focus back as Esc does; a frame of the page taking focus does not', async () => {
  const had = dom.document.hasFocus;
  const blur = async (documentHasFocus: boolean) => {
    dom.document.hasFocus = () => documentHasFocus;
    await act(async () => {
      dom.dispatchEvent(new dom.Event('blur'));
      await new Promise((done) => setTimeout(done, 10));
    });
    dom.document.hasFocus = had;
  };
  const m = withTrigger([]);
  typeKey(m.find('#trigger')!, 'ArrowDown');
  // A frame inside the page took focus: the window blurs, but the document still has focus.
  await blur(true);
  assert.ok(panel(), 'a frame of the page taking focus closes nothing');
  // An element's own blur is not the window's, even one that bubbles up to the window.
  dom.document.hasFocus = () => false;
  act(() => {
    line('reset')!.dispatchEvent(new dom.FocusEvent('blur', { bubbles: true }));
  });
  await act(async () => new Promise((done) => setTimeout(done, 10)));
  dom.document.hasFocus = had;
  assert.ok(panel());
  // Another window or application took it.
  await blur(false);
  same(panel(), null, 'closed');
  same(active(), m.find('#trigger'), 'focus back on the trigger, in hand when the window returns');
  m.unmount();
  // Opened at a point too.
  const n = mount(h(Menu, { anchor: { x: 10, y: 10 }, open: true, onOpenChange: () => {}, label: 'Layer', items: [{ id: 'a', label: 'Rename' }] }));
  const seen: boolean[] = [];
  n.render(h(Menu, { anchor: { x: 10, y: 10 }, open: true, onOpenChange: (o: boolean) => void seen.push(o), label: 'Layer', items: [{ id: 'a', label: 'Rename' }] }));
  await blur(false);
  assert.deepEqual(seen, [false]);
  n.unmount();
});

test('a line’s second line: what it does, in a few words, is read as its description, and the reason after it', () => {
  const m = mount(
    h(Menu, {
      label: 'Add',
      items: [
        { id: 'picture', label: 'Picture…', more: 'From this device', keys: '⌘ U' },
        { id: 'page', label: 'Web page…', more: 'By its address', disabled: 'Not while this is offline' },
        { id: 'plain', label: 'Plain' },
      ],
      trigger: h('button', { type: 'button', id: 'trigger' }, 'Add'),
    }),
  );
  press(m.find('#trigger')!);
  const first = line('picture')!;
  const second = first.querySelector('.pu-menu__more')!;
  assert.equal(second.textContent, 'From this device');
  assert.equal(first.getAttribute('aria-label'), 'Picture…', 'its name is its label alone');
  assert.equal(first.getAttribute('aria-describedby'), second.id, 'and the rest describes it');
  assert.equal(first.querySelector('.pu-menu__text > .pu-menu__word')!.textContent, 'Picture…', 'the label stands over it');
  assert.ok(first.querySelector('.pu-menu__keys'), 'its keys are still at the end');
  const off = line('page')!;
  assert.deepEqual(
    off.getAttribute('aria-describedby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent),
    ['By its address', 'Not while this is offline'],
    'a line out of use says what it does and why it is not to be had',
  );
  const plain = line('plain')!;
  assert.equal(plain.getAttribute('aria-label'), null, 'a line without one is drawn as it was');
  assert.equal(plain.querySelector('.pu-menu__text'), null);
  m.unmount();
});

test('a second line that arrives or changes while the menu is open is drawn', () => {
  const items = (more?: string): MenuEntry[] => [{ id: 'picture', label: 'Picture…', ...(more ? { more } : {}) }];
  const menu = (more?: string) => h(Menu, { anchor: { x: 10, y: 10 }, open: true, label: 'Add', items: items(more) });
  const m = mount(menu());
  assert.equal(dom.document.querySelector('.pu-menu__more'), null);
  m.render(menu('From this device'));
  assert.equal(dom.document.querySelector('.pu-menu__more')?.textContent, 'From this device');
  m.render(menu('From this computer'));
  assert.equal(dom.document.querySelector('.pu-menu__more')?.textContent, 'From this computer');
  m.unmount();
});

test('on a phone what the browser moves a script may move on in that frame: the menu goes along still; and below the window its trigger is out of sight too', () => {
  const off = fingerScreen();
  const sized = sizeAll('pu-menu', 220, 120);
  const frames: FrameRequestCallback[] = [];
  const { requestAnimationFrame, cancelAnimationFrame, innerHeight } = dom;
  dom.requestAnimationFrame = (run) => frames.push(run);
  dom.cancelAnimationFrame = () => {};
  try {
    const m = withTrigger([]);
    const trigger = m.find('#trigger')!;
    placeAt(trigger, { left: 100, top: 300, width: 80, height: 24 });
    typeKey(trigger, 'ArrowDown');
    fire(dom.document, new dom.Event('scroll'));
    placeAt(trigger, { left: 100, top: 250, width: 80, height: 24 });
    act(() => frames.pop()!(0));
    assert.equal(panel()?.style.top, '280px');
    placeAt(trigger, { left: 100, top: innerHeight + 10, width: 80, height: 24 });
    fire(dom.document, new dom.Event('scroll'));
    same(panel(), null);
    m.unmount();
  } finally {
    Object.assign(dom, { requestAnimationFrame, cancelAnimationFrame });
    sized();
    off();
  }
});

test('open at one point and then at another: it closes with what is under the second, and not with what was under the first', () => {
  let shown = false;
  const page = (at: string | null) =>
    h(
      'div',
      null,
      h('div', { id: 'one' }),
      h('div', { id: 'two' }),
      h(Menu, { label: 'Row', items: lines([]), open: shown, anchor: { x: 140, y: at === 'two' ? 410 : 310, from: at ? dom.document.getElementById(at) : null }, onOpenChange: (open: boolean) => void (shown = open) }),
    );
  const m = mount(page(null));
  const to = (id: string, top: number): void => placeAt(m.find(`#${id}`)!, { left: 100, top, width: 400, height: 80 });
  to('one', 300);
  to('two', 400);
  shown = true;
  m.render(page('one'));
  m.render(page('two'));
  assert.ok(panel());
  to('one', 280);
  fire(dom.document, new dom.Event('scroll'));
  assert.ok(shown);
  to('two', 380);
  fire(dom.document, new dom.Event('scroll'));
  assert.ok(!shown);
  m.unmount();
});
