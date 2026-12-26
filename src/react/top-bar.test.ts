// TopBar: what leaves at each width of the bar's own box, in its fixed order, each part then a line at the main
// menu's top; the main menu opened from the mark's button; renaming in place with one commit; visiting; the phone's
// bar under the touch scope; no Play anywhere; its ground's menu.
import { dom } from './dom.test-helper.ts';
import { cleanup, focusByKeys, mount, rightClick, typeKey } from './render.test-helper.ts';
import { fakeResize, measure } from './frame.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { SHED_AT, SHED_ORDER, shedAt, STEP_BACK, TopBar, type TopBarProps } from './top-bar.ts';
import type { Commit } from './types.ts';

let undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
});

const Icon = (): ReactNode => h('svg', null);
const added: string[] = [];
const renamed: Commit<string>[] = [];

function props(more: Partial<TopBarProps> = {}): TopBarProps {
  return {
    logo: h('span', { id: 'mark' }, 'M'),
    menu: [{ id: 'projects', label: 'All projects' }],
    place: 'Harbour',
    title: 'Spring launch',
    onRename: (c) => renamed.push(c),
    status: h('i', { id: 'saved', 'aria-label': 'Saved' }),
    add: { onAdd: () => added.push('library'), keys: 'A' },
    adds: [
      { id: 'text', label: 'Text', icon: Icon, keys: 'T', onAdd: () => added.push('text') },
      { id: 'shape', label: 'Shape', icon: Icon, keys: 'S', onAdd: () => added.push('shape') },
    ],
    zoom: h('button', { type: 'button', id: 'zoom' }, '100%'),
    zoomLine: { id: 'zoom', label: 'Zoom 100%' },
    mode: h('div', { id: 'mode' }, 'mode'),
    actions: [
      { id: 'share', node: h('button', { type: 'button', id: 'share' }, 'Share'), menuLine: { id: 'share', label: 'Share…' } },
      { id: 'export', node: h('button', { type: 'button', id: 'export' }, 'Export'), keep: true },
    ],
    ...more,
  };
}

function bar(width: number, more: Partial<TopBarProps> = {}, wrap?: Record<string, string>) {
  undo.push(measure('pu-topbar', width, 40));
  let commits = 0;
  const tree = h(Profiler, { id: 'b', onRender: () => (commits += 1) }, h(TopBar, props(more)));
  mount(wrap ? h('div', wrap, tree) : tree);
  return { commits: () => commits };
}

const has = (id: string) => dom.document.getElementById(id) !== null;
const menuWords = () =>
  Array.from(dom.document.querySelector('[data-pu-menu-level="0"]')?.children ?? []).map((c) => (c.querySelector('.pu-menu__word') ?? c).textContent?.trim()).filter(Boolean);
const openMain = () => act(() => (dom.document.querySelector('.pu-topbar__menu') as HTMLButtonElement).click());

test('shedAt: the place under 1100, the kinds under 980, the zoom under 880, the actions not kept under 800, Add…’s word under 700', () => {
  assert.deepEqual([...SHED_ORDER], ['place', 'adds', 'zoom', 'actions', 'addWord']);
  assert.deepEqual(Object.values(SHED_AT), [1100, 980, 880, 800, 700]);
  assert.deepEqual([1440, 1100, 1099, 980, 979, 880, 879, 800, 799, 700, 699, 360].map((w) => shedAt(w)), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(shedAt(1000, { place: 900 }), 0, 'the bar’s own widths');
});

test('by its own width, the parts leave in order, and each becomes a line at the top of the main menu', () => {
  const at = (width: number) => {
    cleanup();
    for (const fn of undo.reverse()) fn();
    undo = [];
    bar(width);
    return {
      shed: dom.document.querySelector('.pu-topbar')?.getAttribute('data-shed'),
      parts: [has('zoom'), has('share'), !!dom.document.querySelector('.pu-topbar__place'), !!dom.document.querySelector('.pu-topbar__kinds'), !!dom.document.querySelector('.pu-topbar__word')],
    };
  };
  assert.deepEqual(at(1440), { shed: '0', parts: [true, true, true, true, true] });
  assert.deepEqual(at(1099), { shed: '1', parts: [true, true, false, true, true] });
  assert.deepEqual(at(979), { shed: '2', parts: [true, true, false, false, true] });
  assert.deepEqual(at(879), { shed: '3', parts: [false, true, false, false, true] });
  assert.deepEqual(at(799), { shed: '4', parts: [false, false, false, false, true] });
  assert.deepEqual(at(699), { shed: '5', parts: [false, false, false, false, false] });
  // What stays: the mode and the kept action at the end, Add… with its plus.
  assert.ok(has('mode') && has('export') && dom.document.querySelector('.pu-topbar__add'));
  assert.equal(dom.document.querySelector('.pu-topbar__add')?.getAttribute('aria-label'), 'Add');
  openMain();
  assert.deepEqual(menuWords(), ['Harbour', 'Text', 'Shape', 'Zoom 100%', 'Share…', 'All projects']);
  act(() => (dom.document.querySelector('[data-pu-line="add-text"]') as HTMLElement).click());
  assert.equal(added.at(-1), 'text', 'a shed kind still adds');
});

test('the main menu opens from the mark’s button, as a menu button, and tells what it now holds', () => {
  bar(1099);
  const button = dom.document.querySelector<HTMLButtonElement>('.pu-topbar__menu')!;
  assert.equal(button.getAttribute('aria-label'), 'Main menu');
  assert.equal(button.getAttribute('aria-haspopup'), 'menu');
  assert.ok(button.querySelector('#mark'), 'the consumer’s mark in it');
  openMain();
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(menuWords(), ['Harbour', 'All projects']);
});

test('a resize inside a step renders nothing', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const { commits } = bar(1200);
  const before = commits();
  undo.push(measure('pu-topbar', 1150, 40));
  resize.fire();
  assert.equal(commits(), before);
  undo.push(measure('pu-topbar', 1050, 40));
  resize.fire();
  assert.ok(commits() > before, "a step crossed: it renders");
});

test('the middle only adds: Add… opens the consumer’s library, a kind adds by one press; no Play anywhere', () => {
  bar(1440);
  act(() => (dom.document.querySelector('.pu-topbar__add') as HTMLButtonElement).click());
  act(() => (dom.document.querySelector('[aria-label="Text"]') as HTMLButtonElement).click());
  assert.deepEqual(added.slice(-2), ['library', 'text']);
  assert.equal(dom.document.querySelector('.pu-topbar__adding')?.getAttribute('aria-label'), 'Add');
  assert.equal(dom.document.querySelector('.pu-topbar__add')?.getAttribute('data-pu-focus'), 'on-accent');
  assert.ok(!/play/i.test(dom.document.querySelector('.pu-topbar')?.textContent ?? ''));
});

test('Add… hands the consumer the button it was pressed on, by its word or its plus', () => {
  const at: HTMLElement[] = [];
  bar(1440, { add: { onAdd: (button) => void at.push(button) } });
  const add = dom.document.querySelector<HTMLElement>('.pu-topbar__add')!;
  for (const inside of ['.pu-topbar__plus', '.pu-topbar__word']) act(() => dom.document.querySelector<HTMLElement>(inside)!.click());
  assert.equal(at.length, 2);
  for (const button of at) same(button, add);
});

test('the place takes a press of its own: a button named by its words, a line once it has left, and nothing lost on a phone', () => {
  const at: HTMLElement[] = [];
  const onPlace = (button: HTMLElement): void => void at.push(button);
  bar(1440, { onPlace });
  const place = dom.document.querySelector<HTMLButtonElement>('.pu-topbar__place')!;
  assert.equal(place.tagName, 'BUTTON');
  assert.equal(place.type, 'button');
  assert.equal(place.textContent, 'Harbour');
  act(() => place.click());
  same(at[0], place);
  assert.ok(!place.hasAttribute('aria-haspopup'), 'what it opens is the application’s to say');
  bar(1440, { onPlace, placeOpens: 'listbox' });
  assert.equal([...dom.document.querySelectorAll('.pu-topbar__place')].at(-1)!.getAttribute('aria-haspopup'), 'listbox');
  // Shed, and in the phone's form, the first line of the menu presses it, and is given a button that is still there.
  for (const [width, more, button] of [
    [1099, {}, '.pu-topbar__menu'],
    [390, { form: 'phone' }, '[aria-label="More"]'],
  ] as const) {
    cleanup();
    at.length = 0;
    bar(width, { onPlace, ...more });
    const opener = dom.document.querySelector<HTMLElement>(button)!;
    act(() => opener.click());
    assert.equal(menuWords()[0], 'Harbour');
    act(() => dom.document.querySelector<HTMLElement>('[data-pu-line="pu-place"]')!.click());
    assert.equal(at.length, 1);
    same(at[0], opener);
  }
  // Without it the place is words, and a phone's menu says nothing of it.
  cleanup();
  bar(1440);
  assert.equal(dom.document.querySelector('.pu-topbar__place')?.tagName, 'SPAN');
});

test('renaming in place: a press, words, ↵ is one commit; Esc puts it back with none', () => {
  bar(1440);
  act(() => (dom.document.querySelector('.pu-topbar__title') as HTMLButtonElement).click());
  const field = dom.document.querySelector<HTMLInputElement>('.pu-topbar__field')!;
  field.value = 'Autumn';
  typeKey(field, 'Enter');
  assert.equal(renamed.length, 1);
  assert.equal(renamed[0]?.value, 'Autumn');
  assert.equal(renamed[0]?.from, 'Spring launch');
  assert.match(renamed[0]?.gesture ?? '', /^type:\d+$/);
  act(() => (dom.document.querySelector('.pu-topbar__title') as HTMLButtonElement).click());
  const again = dom.document.querySelector<HTMLInputElement>('.pu-topbar__field')!;
  again.value = 'Nope';
  typeKey(again, 'Escape');
  assert.equal(renamed.length, 1);
  assert.ok(dom.document.querySelector('.pu-topbar__field') === null);
  assert.equal(dom.document.querySelector('.pu-topbar__title')?.getAttribute('aria-label'), 'Spring launch, in Harbour');
});

test('visiting: Not saved in the status’s place, Save to my project at the end in place of the kept actions', () => {
  const saved: number[] = [];
  bar(1440, { visiting: { onSave: () => saved.push(1) } });
  assert.equal(dom.document.querySelector('.pu-topbar__unsaved')?.textContent, 'Not saved');
  assert.ok(!has('saved') && !has('export'));
  const save = Array.from(dom.document.querySelectorAll('button')).find((b) => b.textContent === 'Save to my project')!;
  act(() => save.click());
  assert.equal(saved.length, 1);
  assert.ok(dom.document.querySelector('.pu-topbar')?.hasAttribute('data-visiting'));
});

test('under the touch scope: the phone’s bar (the title and its state one target, More with the adds first, the first kept action)', () => {
  bar(390, {}, { 'data-density': 'touch' });
  const el = dom.document.querySelector('.pu-topbar')!;
  assert.ok(el.hasAttribute('data-phone'));
  assert.ok(dom.document.querySelector('.pu-topbar__named > .pu-topbar__title + .pu-topbar__under #saved'), 'the state under the title, over its button and not in it');
  assert.ok(has('export'));
  assert.ok(!has('share') && !has('zoom') && !dom.document.querySelector('.pu-topbar__add'));
  act(() => (dom.document.querySelector('[aria-label="More"]') as HTMLButtonElement).click());
  assert.deepEqual(menuWords(), ['Text', 'Shape', 'Share…', 'All projects']);
});

test('under a finger a control in the state’s place is pressed for itself, and the name beside it renames: neither is in the other', () => {
  const pressed: string[] = [];
  bar(390, { status: h('button', { id: 'saved', onClick: () => pressed.push('state') }, 'Saved') }, { 'data-density': 'touch' });
  const title = dom.document.querySelector<HTMLButtonElement>('.pu-topbar__title')!;
  assert.ok(title.localName === 'button' && dom.document.querySelector('button button') === null);
  assert.equal(title.getAttribute('aria-label'), 'Spring launch, in Harbour');
  act(() => dom.document.getElementById('saved')!.click());
  assert.deepEqual([pressed, dom.document.querySelector('.pu-topbar__field') === null], [['state'], true]);
  act(() => title.click());
  assert.ok(dom.document.querySelector('.pu-topbar__field') !== null);
  assert.deepEqual(pressed, ['state']);
});

test('a right click on the bar’s ground opens its menu, not the browser’s; on a control, the control answers', () => {
  bar(1440);
  const ground = dom.document.querySelector('.pu-topbar__start')!;
  const event = rightClick(ground);
  assert.ok(event.defaultPrevented);
  assert.deepEqual(menuWords(), ['All projects']);
  act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  const onShare = rightClick(dom.document.getElementById('share')!);
  assert.equal(onShare.defaultPrevented, false);
  const root = dom.document.querySelector('.pu-topbar')!;
  assert.deepEqual([root.hasAttribute('data-menu'), root.hasAttribute('data-menu-own')], [false, true], 'it says that it has a menu, and names none: nothing would answer');
});

test('inside a context-menu provider its menu is the registry’s, by its name, on a desk and on a phone', () => {
  const at = (width: number, more: Record<string, string> = {}): (string | null)[] => {
    undo.push(measure('pu-topbar', width, 40));
    mount(h(ContextMenuProvider, { registry: defineMenus({ commands: { hide: { label: 'Hide the bar', run: () => undefined } }, menus: { bar: ['hide'], window: [] }, window: 'window' }), children: h('div', more, h(TopBar, props())) }));
    const root = dom.document.querySelector('.pu-topbar')!;
    const said = ['data-menu', 'data-menu-name', 'data-menu-own'].map((name) => root.getAttribute(name));
    rightClick(dom.document.querySelector('.pu-topbar')!);
    said.push(menuWords().join(' '));
    cleanup();
    return said;
  };
  assert.deepEqual(at(1440), ['bar', 'Bar', null, 'Bar Hide the bar']);
  assert.deepEqual(at(390, { 'data-density': 'touch' }).slice(0, 3), ['bar', 'Bar', null]);
});

test('← → move inside a cluster', () => {
  bar(1440);
  const zoom = dom.document.getElementById('zoom')!;
  act(() => zoom.focus());
  typeKey(zoom, 'ArrowRight');
  assert.equal(dom.document.activeElement?.id, 'share');
  typeKey(dom.document.activeElement!, 'ArrowLeft');
  assert.equal(dom.document.activeElement?.id, 'zoom');
});

// ------------------------------------------------------------------------------------------- the review's round

test('its form comes from the room, not the pointer: under a finger at a desk’s width the desk’s bar with every part; alone under 640 px, or told, the phone’s', () => {
  bar(1440, {}, { 'data-density': 'touch' });
  assert.ok(!dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'));
  assert.ok(dom.document.querySelector('.pu-topbar__add') && has('zoom') && has('mode') && has('share'));
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  bar(600);
  assert.ok(dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'), 'its own box under 640 px');
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  bar(1440, { form: 'phone' });
  assert.ok(dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'), 'told');
  cleanup();
  bar(600, { form: 'desk' });
  assert.ok(!dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'));
});

test('inside a shell, the shell’s form decides it', async () => {
  const { ShellFormContext } = await import('./dock-slot.ts');
  undo.push(measure('pu-topbar', 1440, 40));
  mount(h(ShellFormContext.Provider, { value: 'phone' }, h(TopBar, props())));
  assert.ok(dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'));
  cleanup();
  mount(h(ShellFormContext.Provider, { value: 'desk' }, h(TopBar, props())));
  assert.ok(!dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'));
});

test('renaming: the ↵ that confirms a composition renames nothing; an empty name cancels; ↵ and Esc give the keyboard back to the title', () => {
  const before = renamed.length;
  bar(1440);
  act(() => (dom.document.querySelector('.pu-topbar__title') as HTMLButtonElement).click());
  const field = dom.document.querySelector<HTMLInputElement>('.pu-topbar__field')!;
  field.value = 'Kanji';
  act(() => {
    field.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true }));
  });
  assert.equal(renamed.length, before, 'the composition’s Enter');
  assert.ok(dom.document.querySelector('.pu-topbar__field'), 'still renaming');
  field.value = '   ';
  typeKey(field, 'Enter');
  assert.equal(renamed.length, before, 'no words: no commit');
  assert.ok(dom.document.activeElement?.classList.contains('pu-topbar__title'), 'focus back on the title');
  act(() => (dom.document.querySelector('.pu-topbar__title') as HTMLButtonElement).click());
  typeKey(dom.document.querySelector('.pu-topbar__field')!, 'Escape');
  assert.ok(dom.document.activeElement?.classList.contains('pu-topbar__title'));
});

test('custom widths keep the order: a part leaves only after the ones before it', () => {
  assert.equal(shedAt(1150, { adds: 1200 }), 0);
  assert.equal(shedAt(1050, { adds: 1200 }), 2);
  assert.equal(shedAt(900, { place: 800 }), 0);
});

// ------------------------------------------------------------------------------------------- the bar at every size

/** A desk bar laid out as a browser would by its CSS (a grid of 1fr, auto, 1fr with 12 px between and 6 px in; the
 *  start from the start, the title cut first; Add… in the middle, the kinds 4 px off its end; the end from the end),
 *  its parts' widths by the density (under a finger the end's parts are wide enough to run into the kinds). The bar's
 *  width is set by `to(width)`; `undo()` puts the small DOM back. */
function laidOut(): { to(width: number): void; grow(selector: string, by: number): void; clash(): number; undo(): void } {
  let width = 1440;
  const grown = new Map<string, number>();
  const touch = (el: Element) => el.closest('[data-density="touch"]') !== null;
  const wide = (el: Element): number => {
    for (const [selector, by] of grown) if (el.matches(selector)) return natural(el) + by;
    return natural(el);
  };
  const natural = (el: Element): number => {
    const t = touch(el);
    if (el.matches('.pu-topbar__menu')) return t ? 60 : 44;
    if (el.matches('.pu-topbar__place')) return 70;
    if (el.matches('.pu-topbar__slash')) return 8;
    if (el.matches('.pu-topbar__title')) return (el.textContent?.length ?? 0) * 7;
    if (el.matches('.pu-topbar__field')) return 160;
    if (el.matches('.pu-topbar__status')) return 8;
    if (el.matches('.pu-topbar__add')) return el.hasAttribute('data-word') ? (t ? 86 : 70) : t ? 44 : 28;
    if (el.matches('.pu-topbar__zoom')) return t ? 96 : 56;
    if (el.matches('#share')) return t ? 96 : 60;
    if (el.matches('.pu-topbar__mode')) return t ? 160 : 120;
    if (el.matches('#export')) return t ? 96 : 64;
    return t ? 44 : 28;
  };
  const place = (bar: HTMLElement): Map<Element, [number, number]> => {
    const at = new Map<Element, [number, number]>();
    const kids = (sel: string) => Array.from(bar.querySelectorAll(sel));
    const start = kids(':scope > .pu-topbar__start > *');
    const add = kids(':scope > .pu-topbar__adding > .pu-topbar__add');
    const kinds = kids('.pu-topbar__kinds > *');
    const end = kids(':scope > .pu-topbar__end > *');
    const middle = add.reduce((s, el) => s + wide(el), 0);
    const side = (width - 12 - 24 - middle) / 2;
    // The start: the title takes what its column leaves.
    const fixed = start.reduce((s, el) => s + (el.matches('.pu-topbar__title') ? 0 : wide(el)), 0) + 6 * Math.max(0, start.length - 1);
    let x = 6;
    for (const el of start) {
      const w = el.matches('.pu-topbar__title') ? Math.max(0, Math.min(wide(el), side - fixed)) : wide(el);
      at.set(el, [x, x + w]);
      x += w + 6;
    }
    x = 6 + side + 12;
    for (const el of add) {
      at.set(el, [x, x + wide(el)]);
      x += wide(el) + 4;
    }
    for (const el of kinds) {
      at.set(el, [x, x + wide(el)]);
      x += wide(el) + 4;
    }
    x = width - 6;
    for (const el of [...end].reverse()) {
      at.set(el, [x - wide(el), x]);
      x -= wide(el) + 6;
    }
    return at;
  };
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
  const before = proto.getBoundingClientRect;
  const rect = (l: number, r: number) => ({ left: l, right: r, x: l, y: 0, top: 0, bottom: 28, width: r - l, height: 28, toJSON() {} }) as DOMRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    if (this.classList?.contains('pu-topbar')) return rect(0, width);
    const bar = this.closest?.('.pu-topbar') as HTMLElement | null;
    if (!bar || bar.hasAttribute('data-phone')) return before.call(this);
    const span = place(bar).get(this);
    return span ? rect(span[0], span[1]) : before.call(this);
  };
  // A part's own width, cut or not (as scrollWidth reads it in a browser).
  const scroll = Object.getOwnPropertyDescriptor(dom.Element.prototype, 'scrollWidth');
  Object.defineProperty(dom.HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.closest('.pu-topbar') && this.parentElement?.closest('.pu-topbar') ? wide(this) : (scroll?.get?.call(this) ?? 0);
    },
  });
  let owner: object | null = dom.HTMLElement.prototype;
  while (owner && !Object.getOwnPropertyDescriptor(owner, 'offsetWidth')) owner = Object.getPrototypeOf(owner);
  const had = owner ? Object.getOwnPropertyDescriptor(owner, 'offsetWidth') : undefined;
  Object.defineProperty(dom.HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (this.classList?.contains('pu-topbar')) return width;
      return had?.get ? had.get.call(this) : 0;
    },
  });
  return {
    to: (w) => void (width = w),
    grow: (selector, by) => void (by ? grown.set(selector, by) : grown.delete(selector)),
    // How far two parts run into one another or past the bar's ends, by this model and not the bar's own reading.
    clash: () => {
      const bar = dom.document.querySelector<HTMLElement>('.pu-topbar');
      if (!bar || bar.hasAttribute('data-phone')) return 0;
      const spans = [...place(bar).values()].filter(([l, r]) => r > l);
      let worst = 0;
      for (let i = 0; i < spans.length; i += 1) {
        const [l, r] = spans[i]!;
        worst = Math.max(worst, -l, r - width);
        for (let j = i + 1; j < spans.length; j += 1) worst = Math.max(worst, Math.min(r, spans[j]![1]) - Math.max(l, spans[j]![0]));
      }
      return worst > 0.5 ? worst : 0;
    },
    undo: () => {
      proto.getBoundingClientRect = before;
      delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
      if (owner === dom.HTMLElement.prototype && had) Object.defineProperty(dom.HTMLElement.prototype, 'offsetWidth', had);
      else delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>).offsetWidth;
    },
  };
}

/** The bar's state as drawn: its step on the desk, or P for the phone's bar. */
const stateOf = (): string => {
  const el = dom.document.querySelector('.pu-topbar');
  return el?.hasAttribute('data-phone') ? 'P' : `D${el?.getAttribute('data-shed')}`;
};

/** Every 5 px from 1440 down to `low` and back up, resized in place (one mount), each width reported three times. */
async function sweep(where: 'alone' | 'shell', density: 'compact' | 'touch', low = 600, more: Partial<TopBarProps> = {}) {
  const { ShellFormContext } = await import('./dock-slot.ts');
  const resize = fakeResize();
  const model = laidOut();
  undo.push(resize.undo, model.undo);
  let commits = 0;
  const tree = h(Profiler, { id: 'sweep', onRender: () => (commits += 1) }, h(TopBar, props(more)));
  mount(h('div', { 'data-density': density }, where === 'shell' ? h(ShellFormContext.Provider, { value: 'desk' }, tree) : tree));
  const widths: number[] = [];
  for (let w = 1440; w >= low; w -= 5) widths.push(w);
  const down = new Map<number, string>();
  const up = new Map<number, string>();
  const faults: string[] = [];
  for (const [i, w] of [...widths, ...[...widths].reverse()].entries()) {
    model.to(w);
    resize.fire();
    const state = stateOf();
    const clash = model.clash();
    if (clash) faults.push(`${w}: ${state} runs ${clash} px into itself`);
    // Held at the width: two more reports change nothing and render nothing.
    const held = commits;
    resize.fire();
    resize.fire();
    if (stateOf() !== state || commits !== held) faults.push(`${w}: ${state} became ${stateOf()} with ${commits - held} renders while held`);
    (i < widths.length ? down : up).set(w, state);
  }
  return { down, up, faults, widths };
}

const level = (state: string | undefined) => (state === 'P' ? 6 : Number(state?.slice(1)));

test('under a mouse, alone and in a shell: at every size, down and up, the steps its width sheds and no more; nothing runs into anything', async () => {
  for (const where of ['alone', 'shell'] as const) {
    const { down, up, faults, widths } = await sweep(where, 'compact');
    assert.deepEqual(faults, [], where);
    for (const w of widths) {
      const expected = where === 'alone' && w < 640 ? 'P' : `D${shedAt(w)}`;
      assert.equal(down.get(w), expected, `${where} ${w} down`);
      assert.equal(up.get(w), expected, `${where} ${w} up`);
    }
    cleanup();
    for (const fn of undo.reverse()) fn();
    undo = [];
  }
});

test('under a finger, alone and in a shell: parts that would run into one another shed as many steps as it takes, at once and on every resize; a step comes back only 16 px past its need', async () => {
  for (const where of ['alone', 'shell'] as const) {
    const { down, up, faults, widths } = await sweep(where, 'touch');
    assert.deepEqual(faults, [], where);
    // The kinds run into the zoom from 1220 down, before the width sheds them at 980: the bar sheds the place, then
    // the kinds, at once. Add… runs into the zoom from 1025 down: the zoom goes too.
    assert.equal(down.get(1225), 'D0');
    assert.equal(down.get(1215), 'D2');
    assert.equal(down.get(1030), 'D2');
    assert.equal(down.get(1025), 'D3');
    // As few as it takes going down; going up, held until STEP_BACK past where the step was needed.
    for (const w of widths) {
      const d = level(down.get(w));
      const u = level(up.get(w));
      // (the step's need is read to the pixel above, so the bar may hold one 5 px stop past STEP_BACK)
      const later = level(down.get(Math.max(widths.at(-1)!, w - 5 * Math.ceil((STEP_BACK + 5) / 5))));
      assert.ok(u >= d && u <= later, `${where} ${w}: down ${down.get(w)}, up ${up.get(w)}`);
    }
    assert.equal(up.get(1225), 'D2', 'held: the kinds needed 1220');
    assert.equal(up.get(1240), 'D0', 'back once 16 px wider than that');
    cleanup();
    for (const fn of undo.reverse()) fn();
    undo = [];
  }
});

test('a long title, the rename field open, a title renamed: still nothing runs into anything, and a shorter title gives the steps back', async () => {
  const { faults } = await sweep('alone', 'touch', 640, { title: 'A title long enough to fill its column' });
  assert.deepEqual(faults, []);
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  const resize = fakeResize();
  const model = laidOut();
  undo.push(resize.undo, model.undo);
  model.to(1100);
  const { render: rerender } = mount(h('div', { 'data-density': 'touch' }, h(TopBar, props())));
  assert.equal(stateOf(), 'D2');
  assert.equal(model.clash(), 0);
  act(() => (dom.document.querySelector('.pu-topbar__title') as HTMLButtonElement).click());
  assert.ok(dom.document.querySelector('.pu-topbar__field'));
  assert.equal(model.clash(), 0, 'the field open');
  typeKey(dom.document.querySelector('.pu-topbar__field')!, 'Escape');
  model.to(1300);
  resize.fire();
  assert.equal(stateOf(), 'D0');
  rerender(h('div', { 'data-density': 'touch' }, h(TopBar, props({ adds: [...props().adds!, { id: 'image', label: 'Image', icon: Icon, onAdd: () => {} }] }))));
  assert.equal(model.clash(), 0, 'a third kind: more steps at once');
  assert.equal(stateOf(), 'D2');
  rerender(h('div', { 'data-density': 'touch' }, h(TopBar, props())));
  assert.equal(stateOf(), 'D0', 'what was learnt goes with the parts that taught it');
});

test('when every step is shed and the parts still run into one another, the phone’s form begins there, and the desk comes back 16 px past it', async () => {
  const resize = fakeResize();
  const model = laidOut();
  undo.push(resize.undo, model.undo);
  const big = { actions: [...props().actions!, { id: 'more', node: h('button', { type: 'button', id: 'more' }, 'More'), keep: true }, { id: 'again', node: h('button', { type: 'button', id: 'again' }, 'Again'), keep: true }] };
  model.to(900);
  mount(h('div', { 'data-density': 'touch' }, h(TopBar, props(big))));
  const states: string[] = [];
  for (let w = 900; w >= 640; w -= 5) {
    model.to(w);
    resize.fire();
    assert.equal(model.clash(), 0, `${w}`);
    if (states.at(-1)?.split(':')[1] !== stateOf()) states.push(`${w}:${stateOf()}`);
  }
  assert.ok(states.some((s) => s.endsWith(':P')), states.join(' '));
  const at = Number(states.find((s) => s.endsWith(':P'))!.split(':')[0]);
  model.to(at + 5);
  resize.fire();
  assert.equal(stateOf(), 'P', 'held');
  model.to(at + STEP_BACK + 10);
  resize.fire();
  assert.equal(stateOf(), 'D5');
  assert.equal(model.clash(), 0);
});

test('a part that grows with the bar’s box unchanged (a font swapped in, a longer word) sheds at once; shrinking, it takes the step back only with STEP_BACK / 2 of room; held, nothing more', async () => {
  const resize = fakeResize();
  const model = laidOut();
  undo.push(resize.undo, model.undo);
  model.to(1300);
  let commits = 0;
  mount(h('div', { 'data-density': 'touch' }, h(Profiler, { id: 'b', onRender: () => (commits += 1) }, h(TopBar, props()))));
  assert.equal(stateOf(), 'D0');
  const zoom = () => dom.document.querySelector('.pu-topbar__zoom')!;
  // 39 px between the kinds and the zoom at 1300. The zoom's words grow by 50: only the zoom reports it.
  model.grow('.pu-topbar__zoom', 50);
  resize.fire(zoom());
  assert.equal(stateOf(), 'D2');
  assert.equal(model.clash(), 0);
  // Every observer reports again (the parts that moved with the step): it has settled, nothing renders.
  const settled = commits;
  for (let i = 0; i < 3; i += 1) resize.fire();
  assert.equal(stateOf(), 'D2');
  assert.equal(commits, settled, 'no render once settled');
  // Back to 35 px wider: the kinds would stand 4 px from it, short of 8: the step is not taken back.
  model.grow('.pu-topbar__zoom', 35);
  resize.fire(zoom());
  assert.equal(stateOf(), 'D2');
  assert.equal(model.clash(), 0);
  for (let i = 0; i < 3; i += 1) resize.fire();
  assert.equal(stateOf(), 'D2', 'held');
  // 25 px wider: 14 px of room: the steps come back.
  model.grow('.pu-topbar__zoom', 25);
  resize.fire(zoom());
  assert.equal(stateOf(), 'D0');
  model.grow('.pu-topbar__zoom', 0);
  resize.fire(zoom());
  assert.equal(stateOf(), 'D0');
  assert.equal(model.clash(), 0);
});

test('Add… off: with a reason it is dimmed, keeps the keyboard and says why, by its word or its plus, and a press does nothing; with none it is off as any button', () => {
  const pressed: unknown[] = [];
  const add = { onAdd: (button: HTMLElement) => void pressed.push(button), keys: 'A' };
  const at = (): HTMLButtonElement => dom.document.querySelector<HTMLButtonElement>('.pu-topbar__add')!;
  const said = (): string | undefined => dom.document.getElementById(at().getAttribute('aria-describedby') ?? '')?.textContent ?? undefined;
  for (const width of [1440, 690]) {
    bar(width, { add: { ...add, disabled: 'Nothing can be added to a locked frame' } });
    assert.equal(at().hasAttribute('data-word'), width === 1440);
    assert.deepEqual([at().disabled, at().getAttribute('aria-disabled'), at().hasAttribute('data-disabled'), said()], [false, 'true', true, 'Nothing can be added to a locked frame']);
    act(() => at().focus());
    same(dom.document.activeElement, at());
    act(() => at().click());
    assert.deepEqual(pressed, [], `${width} px`);
    if (width === 690) assert.equal(at().getAttribute('aria-label'), 'Add', 'its name is still its own');
    cleanup();
  }
  bar(1440, { add: { ...add, disabled: true } });
  assert.deepEqual([at().disabled, at().getAttribute('aria-disabled'), said()], [true, null, undefined]);
  cleanup();
  bar(1440, { add: { ...add, disabled: false } });
  assert.deepEqual([at().disabled, at().hasAttribute('data-disabled')], [false, false]);
  act(() => at().click());
  assert.equal(pressed.length, 1);
});

test('Add…’s `more` is said in the place of its label while the word is in the button; without the word the label is; a reason goes before both', () => {
  for (const [width, more, disabled, words] of [
    [1440, 'Add words, a picture or a shape', false, 'Add words, a picture or a shapeA'],
    [1440, undefined, false, 'AddA'],
    [690, 'Add words, a picture or a shape', false, 'AddA'],
    [1440, 'Add words, a picture or a shape', 'Unlock the frame first', 'Unlock the frame first'],
  ] as const) {
    bar(width, { add: { onAdd: () => {}, keys: 'A', disabled, ...(more ? { more } : {}) } });
    focusByKeys(dom.document.querySelector<HTMLElement>('.pu-topbar__add')!);
    assert.equal(dom.document.querySelector('[role="tooltip"]')?.textContent, words, `${width}`);
    cleanup();
  }
});

test('the tooltip of an Add… that is off says why, in the place of its name and its key', () => {
  for (const [disabled, words] of [['Unlock the frame first', 'Unlock the frame first'], [false, 'AddA']] as const) {
    bar(1440, { add: { onAdd: () => {}, keys: 'A', disabled } });
    focusByKeys(dom.document.querySelector<HTMLElement>('.pu-topbar__add')!);
    assert.equal(dom.document.querySelector('[role="tooltip"]')?.textContent, words);
    cleanup();
  }
});
