// The context menu and its registry: what defineMenus refuses, how the resolver picks a menu (own, a thing, a surface,
// the window; text being typed first), the lines worked out per target, and the provider: a right click, ⇧ F10, the
// Menu key and a long press open the right menu and never the browser's; a part that answered itself is left alone.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, placeAt, rightClick, wait } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus, FIELD_COMMANDS, useOwnMenu, type MenuDefinition, type MenuTarget } from './context-menu.ts';
import { markAnswered } from './hold.ts';
import type { MenuEntry, MenuItem } from './menu.ts';

afterEach(() => cleanup());

const ran: string[] = [];
const cmd = (label: string, more: Partial<MenuDefinition['commands'][string]> = {}) => ({ label, run: (t: MenuTarget) => ran.push(`${label}:${t.name}:${t.count}`), ...more });

const definition = (): MenuDefinition => ({
  commands: {
    duplicate: cmd('Duplicate', { keys: '⌘ D' }),
    remove: { label: (t: MenuTarget) => (t.count > 1 ? `Delete ${t.count} layers` : 'Delete'), keys: '⌫', danger: true, run: (t) => ran.push(`delete:${t.count}`) },
    lock: cmd('Lock', { enabled: (t) => (t.name === 'Locked' ? 'Already locked' : true), checked: (t) => t.name === 'Locked' }),
    rename: cmd('Rename', { more: true }),
    paste: cmd('Paste here'),
    keyframe: cmd('Delete keyframe', { keys: '⌫' }),
    fit: cmd('Zoom to fit'),
    lockValue: cmd('Lock the value'),
    fold: cmd('Fold all'),
  },
  menus: {
    layer: ['duplicate', 'rename', { sub: 'more', label: 'More' }, '-', '-', 'remove', '-'],
    more: ['lock'],
    key: ['keyframe'],
    picture: ['fit', 'paste'],
    panel: ['fold'],
    window: ['paste'],
  },
  rules: [
    { match: '[data-layer]', menu: 'layer', name: '@data-name', count: (el) => Number(el.getAttribute('data-count') ?? 1) },
    { match: '.key', menu: 'key', name: '' },
    { match: '[data-layer].key-too', menu: 'key' },
  ],
  surfaces: [{ match: '.ground', menu: 'picture' }, { match: '.panel', menu: 'panel' }],
  window: 'window',
  extend: { value: ['lockValue'] },
  nouns: { layer: 'Layer' },
});

test('defineMenus refuses an unknown command, a sub naming no menu, a nested submenu, thirteen commands, a doubled label or key in one menu', () => {
  const base = definition();
  const throws = (change: (d: MenuDefinition) => MenuDefinition, words: RegExp) => assert.throws(() => defineMenus(change(definition())), words);
  throws((d) => ({ ...d, menus: { ...d.menus, layer: ['nothing'] } }), /command "nothing" that is not defined/);
  throws((d) => ({ ...d, menus: { ...d.menus, layer: [{ sub: 'missing', label: 'Missing' }] } }), /submenu "missing" that is not defined/);
  throws((d) => ({ ...d, menus: { ...d.menus, more: [{ sub: 'key', label: 'Keys' }] } }), /one level only/);
  const many = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`c${i}`, cmd(`Command ${i}`)]));
  throws((d) => ({ ...d, commands: { ...d.commands, ...many }, menus: { ...d.menus, big: Object.keys(many) } }), /13 commands; at most 12/);
  throws((d) => ({ ...d, commands: { ...d.commands, again: cmd('Duplicate') }, menus: { ...d.menus, layer: ['duplicate', 'again'] } }), /label "Duplicate"/);
  throws((d) => ({ ...d, menus: { ...d.menus, layer: ['remove', 'keyframe'] } }), /keys "⌫"/);
  throws((d) => ({ ...d, window: 'none' }), /window's menu "none"/);
  throws((d) => ({ ...d, rules: [{ match: 'x', menu: 'none' }] }), /names a menu "none"/);
  // ⌫ in two menus is allowed, and twelve commands are.
  const twelve = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`c${i}`, cmd(`Command ${i}`)]));
  assert.doesNotThrow(() => defineMenus({ ...base, commands: { ...base.commands, ...twelve }, menus: { ...base.menus, big: Object.keys(twelve) } }));
  assert.deepEqual(Object.keys(FIELD_COMMANDS), ['field.cut', 'field.copy', 'field.paste', 'field.select-all']);
});

function page(): HTMLElement {
  const root = dom.document.createElement('div');
  root.innerHTML = `
    <div class="ground">
      <div class="panel"><p id="panel-text">text</p>
        <div data-layer data-name="Title" data-count="3" id="title"><span id="title-word">Title</span>
          <span class="key" id="key">◇</span>
        </div>
        <div data-layer class="key-too" data-name="Both" id="both"></div>
        <div data-menu="panel" data-menu-name="Named" id="named"><span id="in-named"></span></div>
        <div data-menu="layer" data-menu-name="Two" data-menu-count="2" id="counted"></div>
        <div data-menu="nothing" id="unknown"></div>
        <input id="field" value="Hello world">
        <input id="check" type="checkbox">
      </div>
    </div>
    <p id="nowhere">nowhere</p>`;
  dom.document.body.append(root);
  return root;
}

test('the resolver: the deepest match wins; a tie goes to data-menu, then the earlier rule; then a surface; else the window; text first', () => {
  const r = defineMenus(definition());
  const root = page();
  try {
    const at = (id: string) => {
      const t = r.resolve(dom.document.getElementById(id)!);
      return `${t.tier} ${t.menu} ${t.name} ${t.count} ${(t.element as HTMLElement).id || t.element.localName}`;
    };
    assert.equal(at('title-word'), 'thing layer Title 3 title');
    assert.equal(at('key'), 'thing key ◇ 1 key', 'the deeper element wins');
    assert.equal(at('both'), 'thing layer Both 1 both', 'equal depth: the earlier rule');
    assert.equal(at('in-named'), 'thing panel Named 1 named', 'data-menu names the menu');
    assert.equal(at('counted'), 'thing layer Two 2 counted', 'and may say how many things it stands for');
    assert.equal(at('unknown'), 'surface panel  1 div', 'a data-menu of no menu is passed over');
    assert.equal(at('panel-text'), 'surface panel  1 div');
    assert.equal(at('nowhere'), 'window window  1 html');
    assert.equal(at('field'), 'field pu-field  1 field');
    assert.equal(at('check'), 'surface panel  1 div', 'a checkbox is not text being typed');
  } finally {
    root.remove();
  }
});

test('the lines of a target: labels worked out, the ellipsis of more, a reason for a line off, a tick, separators tidied, a submenu', () => {
  const r = defineMenus(definition());
  const root = page();
  try {
    const element = dom.document.getElementById('title')!;
    const lines = r.lines({ ...r.resolve(element), at: { x: 0, y: 0 }, how: 'pointer' });
    const shape = lines.map((l) => ('type' in l ? l.type : l.label));
    assert.deepEqual(shape, ['Duplicate', 'Rename…', 'More', 'separator', 'Delete 3 layers']);
    const del = lines[4] as MenuItem;
    assert.equal(del.danger, true);
    assert.equal(del.keys, '⌫');
    const sub = (lines[2] as MenuItem).items as readonly MenuEntry[];
    const lock = sub[0] as MenuItem;
    assert.equal(lock.label, 'Lock');
    assert.equal(lock.checked, false);
    const locked = r.lines({ element, menu: 'more', tier: 'thing', name: 'Locked', count: 1, at: { x: 0, y: 0 }, how: 'pointer' })[0] as MenuItem;
    assert.equal(locked.disabled, 'Already locked');
    assert.equal(locked.checked, true);
    del.onSelect?.();
    assert.equal(ran.at(-1), 'delete:3', 'the command runs with its target');
  } finally {
    root.remove();
  }
});

const menu = () => dom.document.querySelector<HTMLElement>('[data-pu-menu-level="0"]');
const words = () => Array.from(menu()?.children ?? []).map((c) => (c.querySelector('.pu-menu__word') ?? c).textContent?.trim()).filter(Boolean);

function Layer(props: { lines?: readonly MenuEntry[] | false; kind?: string; children?: ReactNode }): ReactNode {
  const ref = useRef<HTMLDivElement | null>(null);
  const own = useOwnMenu(ref, props.lines ?? false, props.kind, { name: 'Glow' });
  return h(
    'div',
    { ref, id: 'own', tabIndex: 0, onContextMenu: own.handlers.onContextMenu, onKeyDown: own.handlers.onKeyDown, onPointerDown: own.handlers.onPointerDown, onPointerUp: own.handlers.onPointerUp },
    h('span', { id: 'own-inner', 'data-layer': '', 'data-name': 'Inner' }),
    own.menu,
    props.children,
  );
}

function app(provider = true, extra?: ReactNode, beforeOpen?: (t: MenuTarget) => void) {
  const registry = defineMenus(definition());
  const content = h(
    'div',
    { className: 'ground', id: 'ground' },
    h('div', { 'data-layer': '', 'data-name': 'Title', id: 'title', tabIndex: 0 }, 'Title'),
    h('input', { id: 'field', defaultValue: 'Hello world' }),
    h('button', { type: 'button', id: 'answers', onContextMenu: (e: { preventDefault(): void }) => e.preventDefault() }, 'own'),
    extra,
  );
  return mount(provider ? h(ContextMenuProvider, { registry, ...(beforeOpen ? { beforeOpen } : {}), children: content }) : content);
}

test('a right click opens the thing’s menu at the pointer, its caption first, and never the browser’s; a part that answered is left alone', () => {
  app();
  const event = rightClick(dom.document.getElementById('title')!, 40, 60);
  assert.ok(event.defaultPrevented);
  assert.deepEqual(words(), ['Layer · Title', 'Duplicate', 'Rename…', 'More', 'Delete']);
  assert.equal(menu()?.getAttribute('aria-label'), 'Layer menu, Title');
  act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.ok(menu() === null);
  rightClick(dom.document.getElementById('answers')!);
  assert.ok(menu() === null, 'its own answer stands');
  rightClick(dom.document.getElementById('ground')!);
  assert.deepEqual(words(), ['Zoom to fit', 'Paste here']);
});

test('a contextmenu that names no pointer (a plain MouseEvent, as some browsers send it) is a mouse’s: text being typed and a control answer it, where a finger’s is left to the system', () => {
  app(true, h('button', { type: 'button', id: 'control' }, 'Play'));
  for (const [id, lines] of [['field', ['Cut', 'Copy', 'Paste', 'Select all']], ['control', ['Zoom to fit', 'Paste here']]] as const) {
    const at = dom.document.getElementById(id)!;
    const finger = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, button: -1, pointerType: 'touch', pointerId: 31, clientX: 10, clientY: 10 });
    act(() => void at.dispatchEvent(finger));
    assert.deepEqual([finger.defaultPrevented, words()], [false, []], `${id}, a finger’s`);
    const plain = rightClick(at);
    assert.equal('pointerType' in plain, false);
    assert.deepEqual([plain.defaultPrevented, words()], [true, lines], `${id}, no pointer named`);
    act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  }
});

test('outside a scope given, a right click is left to the page', () => {
  const registry = defineMenus(definition());
  function Scoped(): ReactNode {
    const scope = useRef<HTMLDivElement | null>(null);
    return h(ContextMenuProvider, { registry, scope, children: h('div', null, h('div', { ref: scope, id: 'inside' }, 'in'), h('div', { id: 'outside' }, 'out')) });
  }
  mount(h(Scoped));
  const out = rightClick(dom.document.getElementById('outside')!);
  assert.equal(out.defaultPrevented, false);
  assert.ok(menu() === null);
  const inn = rightClick(dom.document.getElementById('inside')!);
  assert.ok(inn.defaultPrevented);
  assert.deepEqual(words(), ['Paste here']);
});

test('a right click on a line of the open menu runs it, after focus has gone back', () => {
  app();
  const title = dom.document.getElementById('title')!;
  act(() => title.focus());
  rightClick(title, 40, 60);
  const line = dom.document.querySelector('[data-pu-line="duplicate"]')!;
  const before = ran.length;
  rightClick(line);
  const focusAtRun = dom.document.activeElement;
  assert.equal(ran.length, before + 1);
  assert.equal(ran.at(-1), 'Duplicate:Title:1');
  assert.ok(menu() === null);
  same(focusAtRun, title);
});

test('⇧ F10 and the Menu key open the menu of what has the keyboard, at it, its first line in hand; the contextmenu that follows is swallowed', () => {
  app();
  const title = dom.document.getElementById('title')!;
  title.getBoundingClientRect = () => ({ left: 100, top: 50, right: 300, bottom: 74, width: 200, height: 24, x: 100, y: 50, toJSON() {} }) as DOMRect;
  act(() => title.focus());
  const key = new dom.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true });
  act(() => title.dispatchEvent(key));
  assert.ok(key.defaultPrevented);
  assert.deepEqual(words().slice(0, 2), ['Layer · Title', 'Duplicate']);
  assert.equal(dom.document.activeElement?.getAttribute('data-pu-line'), 'duplicate', 'the first line in hand');
  // The contextmenu a browser sends after the key: the same request, swallowed.
  const after = rightClick(title, 0, 0);
  assert.ok(after.defaultPrevented);
  assert.equal(dom.document.querySelectorAll('[data-pu-menu-level="0"]').length, 1);
  act(() => dom.document.activeElement?.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  same(dom.document.activeElement, title);
  act(() => title.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true, cancelable: true })));
  assert.ok(menu());
});

test('a right click with the mouse just after a keyboard menu is the mouse’s, not swallowed', () => {
  app();
  const title = dom.document.getElementById('title')!;
  act(() => title.focus());
  act(() => title.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true })));
  act(() => dom.document.activeElement?.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.ok(menu() === null);
  const ground = dom.document.getElementById('ground')!;
  pointer(ground, 'pointerdown', 10, { button: 2, buttons: 2 });
  rightClick(ground);
  assert.deepEqual(words(), ['Zoom to fit', 'Paste here']);
});

test('text being typed: Cut, Copy, Paste and Select all; Copy writes the chosen words; Paste reads them, or says to use the keys', async () => {
  const written: string[] = [];
  let readable = true;
  const clipboard = {
    writeText: async (t: string) => void written.push(t),
    readText: async () => {
      if (!readable) throw new Error('refused');
      return 'there';
    },
  };
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: clipboard });
  app();
  const field = dom.document.getElementById('field') as HTMLInputElement;
  act(() => field.focus());
  field.setSelectionRange(6, 11);
  rightClick(field);
  assert.deepEqual(words(), ['Cut', 'Copy', 'Paste', 'Select all']);
  act(() => (dom.document.querySelector('[data-pu-line="field.copy"]') as HTMLElement).click());
  await wait(0);
  assert.deepEqual(written, ['world']);
  field.setSelectionRange(6, 11);
  rightClick(field);
  act(() => (dom.document.querySelector('[data-pu-line="field.paste"]') as HTMLElement).click());
  await wait(0);
  assert.equal(field.value, 'Hello there');
  // It goes the way of the keys: the page hears it before the text is written, and may take it for itself.
  const heard: string[] = [];
  const take = (event: ClipboardEvent): void => {
    heard.push(`${event.clipboardData!.getData('text/plain')} over ${field.value}`);
    event.preventDefault();
  };
  dom.document.addEventListener('paste', take);
  rightClick(field);
  act(() => (dom.document.querySelector('[data-pu-line="field.paste"]') as HTMLElement).click());
  await wait(0);
  dom.document.removeEventListener('paste', take);
  assert.deepEqual([heard, field.value], [['there over Hello there'], 'Hello there']);
  readable = false;
  rightClick(field);
  act(() => (dom.document.querySelector('[data-pu-line="field.paste"]') as HTMLElement).click());
  await wait(10);
  assert.match(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '', /press .* to paste/i);
});

test('a long press of a finger opens the menu (its lift chooses nothing); a mouse held still opens nothing; a hold a part answered is left to it', async () => {
  app();
  const title = dom.document.getElementById('title')!;
  pointer(title, 'pointerdown', 20, { pointerType: 'mouse' });
  await wait(500);
  pointer(title, 'pointerup', 20, { pointerType: 'mouse' });
  assert.ok(menu() === null, 'a mouse held still');
  pointer(title, 'pointerdown', 20, { pointerType: 'touch', pointerId: 7 });
  await wait(500);
  assert.deepEqual(words().slice(0, 2), ['Layer · Title', 'Duplicate']);
  pointer(title, 'pointerup', 20, { pointerType: 'touch', pointerId: 7 });
  const click = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
  act(() => dom.document.querySelector('[data-pu-line="duplicate"]')?.dispatchEvent(click));
  assert.ok(click.defaultPrevented, 'the click after the lift is swallowed');
  act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  // A part that answered the same hold itself (its own menu): the provider opens nothing more.
  pointer(title, 'pointerdown', 20, { pointerType: 'touch', pointerId: 8 });
  markAnswered(8);
  await wait(500);
  assert.ok(menu() === null);
  pointer(title, 'pointerup', 20, { pointerType: 'touch', pointerId: 8 });
  // A finger that moves is a scroll, not a hold.
  pointer(title, 'pointerdown', 20, { pointerType: 'touch', pointerId: 9 });
  pointer(title, 'pointermove', 40, { pointerType: 'touch', pointerId: 9 });
  await wait(500);
  assert.ok(menu() === null);
  pointer(title, 'pointerup', 40, { pointerType: 'touch', pointerId: 9 });
});

test('two fingers are the view’s, at rest too: a second one ends the hold, wherever it lands, and none begins while two are down', async () => {
  const box = { current: null as HTMLElement | null };
  mount(h('div', null, h('div', { id: 'scope', ref: box }, h(ContextMenuProvider, { registry: defineMenus(definition()), scope: box, children: h('div', { 'data-layer': '', 'data-name': 'Title', id: 'title' }) })), h('p', { id: 'beside' })));
  const [title, beside] = ['title', 'beside'].map((id) => dom.document.getElementById(id)!) as [HTMLElement, HTMLElement];
  const finger = (el: HTMLElement, type: string, pointerId: number, x = 20): void => pointer(el, type, x, { pointerType: 'touch', pointerId });
  // The second beside the first, then outside what the menus are for: a pinch round its edge.
  for (const second of [title, beside]) {
    finger(title, 'pointerdown', 41);
    await wait(120);
    finger(second, 'pointerdown', 42, 60);
    await wait(500);
    assert.ok(menu() === null, 'two at rest');
    // One of them is lifted and put down again: they are two still.
    finger(second, 'pointerup', 42, 60);
    finger(title, 'pointerdown', 43, 60);
    await wait(500);
    assert.ok(menu() === null, 'two again');
    finger(title, 'pointerup', 41);
    finger(title, 'pointerup', 43, 60);
  }
  // The first of them outside.
  finger(beside, 'pointerdown', 44);
  finger(title, 'pointerdown', 45);
  await wait(500);
  assert.ok(menu() === null, 'the second alone in the scope');
  finger(beside, 'pointercancel', 44);
  finger(title, 'pointercancel', 45);
  finger(title, 'pointerdown', 46);
  await wait(500);
  assert.deepEqual(words().slice(0, 2), ['Layer · Title', 'Duplicate'], 'one finger by itself opens it');
  finger(title, 'pointerup', 46);
  // What a phone may still say of that hold as it lifts is over.
  await wait(120);
});

test('beforeOpen runs before the lines are worked out: a count of 3 after selecting three', () => {
  const seen: number[] = [];
  app(true, null, (t) => {
    seen.push(t.count);
    (t.element as HTMLElement).setAttribute('data-count', '3');
  });
  rightClick(dom.document.getElementById('title')!);
  assert.deepEqual(seen, [1]);
  assert.equal(words().at(-1), 'Delete 3 layers');
});

test('a right click that chooses a row sends the inspector beside it to its top: the row’s menu stays, until its row is scrolled away', () => {
  let chosen = '';
  app(true, h('div', { id: 'inspector' }), (t) => {
    chosen = t.name;
  });
  const title = dom.document.getElementById('title')!;
  placeAt(title, { left: 0, top: 40, width: 240, height: 28 });
  rightClick(title, 40, 60);
  assert.equal(chosen, 'Title');
  // What it shows now is another thing's, from its top: the browser tells of that scroll in the next frame.
  fire(dom.document.getElementById('inspector')!, new dom.Event('scroll'));
  assert.deepEqual(words(), ['Layer · Title', 'Duplicate', 'Rename…', 'More', 'Delete']);
  placeAt(title, { left: 0, top: 12, width: 240, height: 28 });
  fire(dom.document.getElementById('ground')!, new dom.Event('scroll'));
  assert.ok(menu() === null);
});

test('the window’s own menu, asked for on its ground, stays while a list in the window scrolls, unless it is under the point', () => {
  app(true, h('div', { id: 'log' }));
  const ground = dom.document.getElementById('ground')!;
  const log = dom.document.getElementById('log')!;
  placeAt(ground, { left: 0, top: 0, width: 900, height: 700 });
  placeAt(log, { left: 600, top: 0, width: 300, height: 700 });
  for (const [x, stays] of [[300, true], [700, false]] as const) {
    rightClick(ground, x, 200);
    assert.deepEqual(words(), ['Zoom to fit', 'Paste here']);
    fire(log, new dom.Event('scroll'));
    assert.equal(menu() !== null, stays);
  }
});

test('useOwnMenu: inside a provider the part’s own lines, then the registry’s extend for its kind; a thing inside it wins; outside, its own Menu', () => {
  const lines: MenuEntry[] = [{ id: 'reset', label: 'Reset' }];
  app(true, h(Layer, { lines, kind: 'value' }));
  rightClick(dom.document.getElementById('own')!);
  assert.deepEqual(words(), ['Reset', 'Lock the value']);
  act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  rightClick(dom.document.getElementById('own-inner')!);
  assert.equal(words()[0], 'Layer · Inner', 'a thing inside the part is deeper');
  act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  cleanup();
  app(false, h(Layer, { lines, kind: 'value' }));
  const event = rightClick(dom.document.getElementById('own')!);
  assert.ok(event.defaultPrevented);
  assert.deepEqual(words(), ['Reset'], 'outside a provider: the part’s own Menu');
  assert.equal(menu()?.getAttribute('aria-label'), 'Glow menu');
  cleanup();
  app(false, h(Layer, { lines: false }));
  rightClick(dom.document.getElementById('own')!);
  assert.ok(menu() === null);
});

/** A part with no lines of its own that names its kind, and what it is told before a menu opens. */
function Named(props: { id: string; kind: string; told: string[]; accepts?: () => boolean; field?: boolean; children?: ReactNode }): ReactNode {
  const ref = useRef<HTMLElement | null>(null);
  const own = useOwnMenu(ref, false, props.kind, { name: props.id, before: () => void props.told.push(props.id), ...(props.accepts ? { accepts: props.accepts } : {}) });
  return h(props.field ? 'input' : 'div', { ref, id: props.id, ...own.attributes }, ...(props.field ? [] : [props.children]));
}

test('a part with no lines is told before a menu opens for it, and only it: not one that does not take the press, not what is round it', () => {
  const told: string[] = [];
  const at = (id: string) => {
    told.length = 0;
    rightClick(dom.document.getElementById(id)!);
    assert.ok(menu(), `${id}: a menu`);
    return told.join(' ');
  };
  // No menu of these kinds in the registry: what is round the parts answers (the ground).
  app(true, h(Named, { id: 'outer', kind: 'none', told, children: h(Named, { id: 'inner', kind: 'none', told, children: h('i', { id: 'spot' }) }) }));
  assert.equal(at('spot'), 'inner', 'the one pressed, not the one round it');
  cleanup();
  app(true, h(Named, { id: 'outer', kind: 'none', told, children: h(Named, { id: 'inner', kind: 'none', told, accepts: () => false, children: h('i', { id: 'spot' }) }) }));
  assert.equal(at('spot'), 'outer', 'the inner does not take the press');
  cleanup();
  // A thing inside a part answers with its own menu: the part is not told.
  app(true, h(Named, { id: 'outer', kind: 'none', told, children: h('div', { id: 'thing', 'data-layer': '', 'data-name': 'Inner' }, h('i', { id: 'spot' })) }));
  assert.equal(at('spot'), '');
  cleanup();
  // Text being typed in a part that is a field itself: the field's menu, not the part's.
  app(true, h(Named, { id: 'typed', kind: 'none', told, field: true }));
  act(() => dom.document.getElementById('typed')!.focus());
  assert.equal(at('typed'), '');
});

// ------------------------------------------------------------------------------------------- the review's round

test('every menu is named in words, never by a registry id: text, the window, a thing with no noun', () => {
  app();
  const names: string[] = [];
  const take = () => {
    names.push(menu()?.getAttribute('aria-label') ?? '');
    act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  };
  rightClick(dom.document.getElementById('field')!);
  take();
  rightClick(dom.document.getElementById('ground')!);
  take();
  rightClick(dom.document.body);
  take();
  assert.deepEqual(names, ['Text menu', 'Editor menu', 'Editor menu']);
  for (const n of names) assert.ok(!/pu-field|picture|window|layer/.test(n), n);
});

test('text being typed gets the field’s menu first, even inside a part with lines of its own', () => {
  app(true, h(Layer, { lines: [{ id: 'reset', label: 'Reset' }], kind: 'value', children: h('input', { id: 'inner-field', defaultValue: 'x' }) }));
  rightClick(dom.document.getElementById('inner-field')!);
  assert.deepEqual(words(), ['Cut', 'Copy', 'Paste', 'Select all']);
});

test('leading, doubled and trailing separators are dropped', () => {
  const d = definition();
  const r = defineMenus({ ...d, menus: { ...d.menus, picture: ['-', 'fit', '-', '-', 'paste', '-'] } });
  const element = dom.document.body;
  const lines = r.lines({ element, menu: 'picture', tier: 'surface', name: '', count: 1, at: { x: 0, y: 0 }, how: 'pointer' });
  assert.deepEqual(lines.map((l) => ('type' in l ? l.type : l.label)), ['Zoom to fit', 'separator', 'Paste here']);
});

test('the contextmenu after a keyboard menu is swallowed for 400 ms only', async () => {
  app();
  const title = dom.document.getElementById('title')!;
  act(() => title.focus());
  act(() => title.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true })));
  act(() => dom.document.activeElement?.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  await wait(450);
  rightClick(dom.document.getElementById('ground')!);
  assert.deepEqual(words(), ['Zoom to fit', 'Paste here']);
});

test('the contextmenu that follows a keyboard menu is the same request up to 400 ms after the key (not opened again), a new one after', () => {
  let clock = 5000;
  const perf = dom.performance as unknown as { now: () => number };
  Object.defineProperty(perf, 'now', { configurable: true, value: () => clock });
  try {
    let opened = 0;
    app(true, undefined, () => void (opened += 1));
    const title = dom.document.getElementById('title')!;
    const keyed = (): void => {
      act(() => title.focus());
      act(() => title.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true })));
    };
    keyed();
    assert.equal(opened, 1);
    const first = menu();
    clock += 399;
    const after = rightClick(title, 0, 0);
    assert.ok(after.defaultPrevented, 'never the browser’s');
    assert.equal(opened, 1, 'swallowed: not opened again');
    same(menu(), first, 'the menu the key opened');
    assert.equal(dom.document.activeElement?.getAttribute('data-pu-line'), 'duplicate', 'its first line still in hand');
    act(() => dom.document.activeElement?.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    keyed();
    assert.equal(opened, 2);
    clock += 401;
    rightClick(title, 0, 0);
    assert.equal(opened, 3, 'past 400 ms: a request of its own');
  } finally {
    delete (perf as unknown as Record<string, unknown>).now;
  }
});

test('a press forgets a stale answered hold: a pen whose id comes again still opens its menu by a hold', async () => {
  app();
  const title = dom.document.getElementById('title')!;
  markAnswered(5);
  pointer(title, 'pointerdown', 20, { pointerType: 'pen', pointerId: 5 });
  await wait(500);
  assert.ok(menu(), 'the old answer does not hold the new press');
  pointer(title, 'pointerup', 20, { pointerType: 'pen', pointerId: 5 });
});

test('a phone that says for itself that a finger is held still: the menu opens once, of what was pressed, with one tick, whichever comes first and wherever the word lands', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  let ticks = 0;
  Object.defineProperty(dom.navigator, 'vibrate', { configurable: true, value: () => (ticks += 1) > 0 });
  try {
    // What lies beside it, for a finger that rolls.
    app(true, h('i', { id: 'beside' }));
    const title = dom.document.getElementById('title')!;
    const beside = dom.document.getElementById('beside')!;
    for (const [i, after] of [300, 460].entries()) {
      const at = { pointerType: 'touch', pointerId: 40 + i };
      act(() => pointer(title, 'pointerdown', 20, at));
      act(() => mock.timers.tick(after));
      const said = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, ...at });
      act(() => void beside.dispatchEvent(said));
      assert.deepEqual([said.defaultPrevented, words().slice(0, 2)], [true, ['Layer · Title', 'Duplicate']], `the phone’s word after ${after} ms`);
      const opened = menu();
      act(() => mock.timers.tick(1000));
      assert.equal(ticks, 1);
      assert.equal(dom.document.querySelectorAll('[data-pu-menu-level="0"]').length, 1);
      assert.ok(opened?.isConnected, 'and it is not opened again');
      act(() => pointer(title, 'pointerup', 20, at));
      act(() => void dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
      act(() => mock.timers.tick(1000));
      ticks = 0;
    }
  } finally {
    delete (dom.navigator as { vibrate?: unknown }).vibrate;
    mock.timers.reset();
  }
});

test('a part’s own hold inside a provider opens one menu, the part’s (the hold is marked answered)', async () => {
  const { IconButton } = await import('./icon-button.ts');
  app(true, h(IconButton, { id: 'icon', icon: () => h('svg'), label: 'More', menu: [{ id: 'own', label: 'Its own' }] }));
  const icon = dom.document.getElementById('icon')!;
  pointer(icon, 'pointerdown', 20, { pointerType: 'touch', pointerId: 11 });
  await wait(520);
  assert.equal(dom.document.querySelectorAll('[data-pu-menu-level="0"]').length, 1);
  assert.deepEqual(words(), ['Its own']);
  pointer(icon, 'pointerup', 20, { pointerType: 'touch', pointerId: 11 });
});

// ------------------------------------------------------------------------------------------------ the phase

test('heard on the way in: a part that stops a right click without preventing it still gets the registry’s menu, never the browser’s', () => {
  const stops = h('div', { id: 'stops', 'data-layer': '', 'data-name': 'Stopped', onContextMenu: (e: { stopPropagation(): void }) => e.stopPropagation() }, 'stops');
  app(true, stops);
  const event = rightClick(dom.document.getElementById('stops')!);
  assert.ok(event.defaultPrevented, 'never the browser’s');
  assert.deepEqual(words(), ['Layer · Stopped', 'Duplicate', 'Rename…', 'More', 'Delete']);
  act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  // A native listener that stops it on the element itself, before React hears it.
  const native = dom.document.getElementById('title')!;
  const stop = (e: Event) => e.stopPropagation();
  native.addEventListener('contextmenu', stop);
  try {
    assert.ok(rightClick(native).defaultPrevented);
    assert.deepEqual(words().slice(0, 2), ['Layer · Title', 'Duplicate']);
  } finally {
    native.removeEventListener('contextmenu', stop);
  }
  act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  // One that stops it and prevents it answered it: left alone.
  const answers = h('div', { id: 'answers-too', onContextMenu: (e: { stopPropagation(): void; preventDefault(): void }) => (e.stopPropagation(), e.preventDefault()) }, 'a');
  cleanup();
  app(true, answers);
  assert.ok(rightClick(dom.document.getElementById('answers-too')!).defaultPrevented);
  assert.ok(menu() === null, 'its own answer stands');
});

test('heard on the way in: ⇧ F10 on an element that stops its keys still opens its menu', () => {
  const stops = h('div', { id: 'keys', tabIndex: 0, 'data-layer': '', 'data-name': 'Keys', onKeyDown: (e: { stopPropagation(): void }) => e.stopPropagation() }, 'k');
  app(true, stops);
  const el = dom.document.getElementById('keys')!;
  act(() => el.focus());
  const key = new dom.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true });
  act(() => el.dispatchEvent(key));
  assert.ok(key.defaultPrevented);
  assert.deepEqual(words().slice(0, 2), ['Layer · Keys', 'Duplicate']);
});

test('heard on the way in: a part that stops a finger’s press (a star button) still gets the long-press menu', async () => {
  const star = h('button', { type: 'button', id: 'star', 'data-layer': '', 'data-name': 'Star', onPointerDown: (e: { stopPropagation(): void }) => e.stopPropagation() }, '★');
  app(true, star);
  const el = dom.document.getElementById('star')!;
  pointer(el, 'pointerdown', 20, { pointerType: 'touch', pointerId: 21 });
  await wait(500);
  assert.deepEqual(words().slice(0, 2), ['Layer · Star', 'Duplicate']);
  pointer(el, 'pointerup', 20, { pointerType: 'touch', pointerId: 21 });
});

test('the walk’s listeners are taken off: 200 right clicks, keys and holds leave no listener anywhere on the page', async () => {
  app();
  const title = dom.document.getElementById('title')!;
  // Every listener added anywhere (window, document, elements) while it runs, by target, type, function and phase.
  let owner: object | null = dom.document.body;
  while (owner && !Object.hasOwn(owner, 'addEventListener')) owner = Object.getPrototypeOf(owner);
  const proto = owner as { addEventListener: EventTarget['addEventListener']; removeEventListener: EventTarget['removeEventListener'] };
  const { addEventListener: add, removeEventListener: remove } = proto;
  const live = new Map<EventTarget, Set<string>>();
  const keyOf = (type: string, fn: unknown, options: unknown) => `${type}|${String(typeof options === 'boolean' ? options : Boolean((options as { capture?: boolean } | undefined)?.capture))}|${ids.get(fn) ?? ids.set(fn, ids.size).get(fn)}`;
  const ids = new Map<unknown, number>();
  proto.addEventListener = function (this: EventTarget, type: string, fn: unknown, options?: unknown) {
    (live.get(this) ?? live.set(this, new Set()).get(this)!).add(keyOf(type, fn, options));
    return add.call(this, type, fn as EventListener, options as AddEventListenerOptions);
  } as EventTarget['addEventListener'];
  proto.removeEventListener = function (this: EventTarget, type: string, fn: unknown, options?: unknown) {
    live.get(this)?.delete(keyOf(type, fn, options));
    return remove.call(this, type, fn as EventListener, options as EventListenerOptions);
  } as EventTarget['removeEventListener'];
  try {
    for (let i = 0; i < 200; i += 1) {
      rightClick(title);
      act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
      act(() => title.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true })));
      act(() => dom.document.activeElement?.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
      pointer(title, 'pointerdown', 10, { pointerType: 'touch', pointerId: 100 + i });
      pointer(title, 'pointerup', 10, { pointerType: 'touch', pointerId: 100 + i });
    }
    await wait(20);
    assert.ok(menu() === null);
    const left = [...live.values()].reduce((n, set) => n + set.size, 0);
    assert.equal(left, 0, 'nothing left listening');
  } finally {
    proto.addEventListener = add;
    proto.removeEventListener = remove;
  }
});

test('⇧ F10 stopped at once on its element (stopImmediatePropagation) still opens the registry’s menu a task later; a right click stopped so is the browser’s', async () => {
  app();
  const title = dom.document.getElementById('title')!;
  const stop = (e: Event) => e.stopImmediatePropagation();
  title.addEventListener('contextmenu', stop);
  title.addEventListener('keydown', stop);
  try {
    const right = rightClick(title);
    await wait(10);
    assert.ok(menu() === null, 'the browser’s own has opened: nothing of ours beside it');
    assert.equal(right.defaultPrevented, false);
    await wait(450);
    act(() => title.focus());
    act(() => title.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true })));
    await wait(10);
    assert.deepEqual(words().slice(0, 2), ['Layer · Title', 'Duplicate']);
    // One that also prevented it answered it: left alone.
    act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    title.removeEventListener('contextmenu', stop);
    const answers = (e: Event) => (e.stopImmediatePropagation(), e.preventDefault());
    title.addEventListener('contextmenu', answers);
    await wait(450);
    rightClick(title);
    await wait(10);
    assert.ok(menu() === null);
    title.removeEventListener('contextmenu', answers);
  } finally {
    title.removeEventListener('contextmenu', stop);
    title.removeEventListener('keydown', stop);
  }
});
