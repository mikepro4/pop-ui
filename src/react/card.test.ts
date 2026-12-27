// Card and its budget of live pictures: at most `most` live inside a LiveLimit (the latest asked), none outside one or
// under reduced motion, near within 240 px; the whole card one target (a press opens, F2 renames), its menu by a right
// click or ⇧ F10, joining a provider's registry; its second line and its tag; the states drawn; the picture flat and the
// name's room kept.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, mount, placeAt, press, rightClick, typeKey } from './render.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { Card, type CardProps } from './card.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { LiveLimit, liveBudget, type PictureState } from './live-limit.ts';
import { Menu } from './menu.ts';
import { Popover } from './popover.ts';

afterEach(() => cleanup());

// The browser's watcher of what is near the view, made up: an element inside [data-far] is far, any other near. The
// margin asked for is kept, to check it.
const margins: string[] = [];
class Watcher {
  callback: IntersectionObserverCallback;
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    margins.push(options?.rootMargin ?? '');
  }
  observe(target: Element): void {
    const near = !target.closest('[data-far]');
    this.callback([{ target, isIntersecting: near } as unknown as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
  unobserve(): void {}
  disconnect(): void {}
}
Object.defineProperty(dom, 'IntersectionObserver', { configurable: true, writable: true, value: Watcher });

const told = new Map<string, PictureState>();
const picture = (name: string) => (state: PictureState): ReactNode => {
  told.set(name, state);
  return h('i', { className: 'drawn', 'data-live': state.live || undefined });
};

const card = (name: string) => dom.document.querySelector<HTMLElement>(`[data-name="${name}"] .pu-card`)!;
function hoverCard(name: string, on: boolean): void {
  const el = card(name);
  fire(el, new dom.PointerEvent(on ? 'pointerover' : 'pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: on ? null : dom.document.body }));
}

test('the budget: those a person is on first, then the most recently asked, at most `most`; alone clears the rest', () => {
  const budget = liveBudget(3);
  const keys = [{}, {}, {}, {}, {}];
  for (const key of keys) {
    budget.ask(key, true);
    budget.rest(key);
  }
  assert.deepEqual(keys.map((k) => budget.isLive(k)), [false, false, true, true, true]);
  budget.ask(keys[0]!, true);
  assert.deepEqual(keys.map((k) => budget.isLive(k)), [true, false, false, true, true], 'the one a person is on comes first');
  budget.drop(keys[4]!);
  assert.deepEqual(keys.map((k) => budget.isLive(k)), [true, false, true, true, false]);
  budget.ask(keys[1]!, true, true);
  assert.deepEqual(keys.map((k) => budget.isLive(k)), [false, true, false, false, false]);
  let heard = 0;
  const stop = budget.subscribe(() => (heard += 1));
  budget.rest(keys[1]!);
  assert.equal(heard, 0, 'no change of who is live: nobody is told');
  stop();
});

test('the budget under a layer: what plays goes on, nothing begins, and what still wants to asks as it is let go', () => {
  const budget = liveBudget(2);
  const [a, b, c, d] = [{}, {}, {}, {}];
  for (const key of [a, b, c]) {
    budget.ask(key, true);
    budget.rest(key);
  }
  const now = () => [a, b, c, d].map((key) => budget.isLive(key));
  for (const key of [a, b, c, d]) budget.hold(key, true);
  assert.deepEqual(now(), [false, true, true, false]);
  budget.ask(d, true);
  budget.ask(a, true);
  budget.rest(a);
  budget.drop(c);
  assert.deepEqual(now(), [false, true, false, false], 'a place come free is not taken');
  budget.ask({}, true);
  assert.deepEqual(now(), [false, true, false, false], 'what stands in the layer itself asks as ever');
  for (const key of [a, b, c, d]) budget.hold(key, false);
  assert.deepEqual(now(), [false, false, false, true], 'the one still wanted, and not the one left meanwhile');
});

test('under a menu or a popover that is open over the page no card begins; the one still under the pointer does as it closes, and a card in the popover plays', () => {
  const cards = ['One', 'Two', 'In it'].map((n) => h('div', { key: n, 'data-name': n }, h(Card, { name: n, picture: picture(n) })));
  const at = (open: 'menu' | 'popover' | null) =>
    h(LiveLimit, null, cards.slice(0, 2),
      h(Menu, { label: 'Lines', items: [{ id: 'a', label: 'A line', onSelect: () => undefined }], open: open === 'menu', onOpenChange: () => undefined, trigger: h('button', null, 'Lines') }),
      h(Popover, { label: 'More', open: open === 'popover', onOpenChange: () => undefined, trigger: h('button', null, 'More'), children: cards[2] }));
  const live = (n: string) => Boolean(told.get(n)?.live);
  for (const open of ['menu', 'popover'] as const) {
    told.clear();
    const { render } = mount(at(null));
    hoverCard('One', true);
    hoverCard('One', false);
    render(at(open));
    assert.ok(live('One'), 'what played goes on');
    hoverCard('Two', true);
    assert.ok(!live('Two'), `${open}: it does not begin under it`);
    if (open === 'popover') {
      hoverCard('In it', true);
      assert.ok(live('In it'));
      hoverCard('In it', false);
    }
    render(at(null));
    assert.ok(live('Two'), `${open}: it asks again as it closes`);
    cleanup();
  }
  told.clear();
  const { render } = mount(at('menu'));
  hoverCard('Two', true);
  hoverCard('Two', false);
  render(at(null));
  assert.ok(!live('Two'), 'left meanwhile, it asks for nothing');
});

test('a popover that comes to stay while it is open lets a card under it begin, and holds the next one back as it no longer does', () => {
  const at = (stays: boolean) =>
    h(LiveLimit, null, h('div', { 'data-name': 'Under' }, h(Card, { name: 'Under', picture: picture('Under') })),
      h(Popover, { label: 'Palette', open: true, stays, onOpenChange: () => undefined, trigger: h('button', null, 'Palette'), children: 'Inks' }));
  told.clear();
  const { render } = mount(at(false));
  hoverCard('Under', true);
  assert.ok(!told.get('Under')?.live, 'it is under it');
  render(at(true));
  assert.ok(told.get('Under')?.live, 'now it is beside it');
  hoverCard('Under', false);
  cleanup();
});

test('a popover that a press outside leaves open stands beside the cards: they play as ever', () => {
  mount(h(LiveLimit, null, h('div', { 'data-name': 'Beside' }, h(Card, { name: 'Beside', picture: picture('Beside') })), h(Popover, { label: 'Palette', open: true, stays: true, onOpenChange: () => undefined, trigger: h('button', null, 'Palette'), children: 'Colours' })));
  hoverCard('Beside', true);
  assert.ok(told.get('Beside')?.live);
});

test('inside a LiveLimit of 3, hovering five cards in turn leaves the latest three live; outside one, none', () => {
  const names = ['One', 'Two', 'Three', 'Four', 'Five'];
  mount(h(LiveLimit, { most: 3 }, names.map((n) => h('div', { key: n, 'data-name': n }, h(Card, { name: n, picture: picture(n) })))));
  for (const n of names) {
    hoverCard(n, true);
    hoverCard(n, false);
  }
  assert.deepEqual(names.map((n) => told.get(n)?.live), [false, false, true, true, true]);
  assert.deepEqual(names.map((n) => card(n).hasAttribute('data-live')), [false, false, true, true, true]);
  assert.ok(margins.includes('240px'), 'near is watched 240 px round the view');
  cleanup();
  told.clear();
  mount(h('div', { 'data-name': 'Alone' }, h(Card, { name: 'Alone', picture: picture('Alone') })));
  hoverCard('Alone', true);
  assert.equal(told.get('Alone')?.live, false, 'outside a LiveLimit nothing is live');
  assert.equal(told.get('Alone')?.near, true);
});

test('near is true within the view’s margin and false beyond it; a far card is never live', () => {
  mount(h(LiveLimit, null, h('div', { 'data-name': 'Near' }, h(Card, { name: 'Near', picture: picture('Near') })), h('div', { 'data-name': 'Far', 'data-far': '' }, h(Card, { name: 'Far', picture: picture('Far') }))));
  assert.equal(told.get('Near')?.near, true);
  assert.equal(told.get('Far')?.near, false);
  hoverCard('Far', true);
  assert.equal(told.get('Far')?.live, false);
  hoverCard('Near', true);
  assert.equal(told.get('Near')?.live, true);
});

test('a far picture never takes a place in the budget: a near one stays live when a far one is hovered', () => {
  mount(h(LiveLimit, { most: 1 }, h('div', { 'data-name': 'Near' }, h(Card, { name: 'Near', picture: picture('Near') })), h('div', { 'data-name': 'Far', 'data-far': '' }, h(Card, { name: 'Far', picture: picture('Far') }))));
  hoverCard('Near', true);
  hoverCard('Near', false);
  assert.equal(told.get('Near')?.live, true);
  hoverCard('Far', true);
  assert.equal(told.get('Near')?.live, true, 'the far card asked for nothing');
});

test('under reduced motion nothing is live', () => {
  const had = dom.matchMedia;
  (dom as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} });
  try {
    mount(h(LiveLimit, null, h('div', { 'data-name': 'Calm' }, h(Card, { name: 'Calm', picture: picture('Calm') }))));
    hoverCard('Calm', true);
    assert.equal(told.get('Calm')?.live, false);
  } finally {
    (dom as unknown as { matchMedia: unknown }).matchMedia = had;
  }
});

test('one target: a button over the card named by the name and described by the facts; a press opens, F2 renames', () => {
  let opened = 0;
  let renamed = 0;
  mount(h('div', { 'data-name': 'Item 1' }, h(Card, { name: 'Item 1', facts: 'Film · 16:9 · 2 h', badge: '0:12', picture: h('i'), onOpen: () => (opened += 1), onRename: () => (renamed += 1) })));
  const button = card('Item 1').querySelector<HTMLButtonElement>('.pu-card__press')!;
  assert.equal(button.tagName, 'BUTTON');
  assert.equal(dom.document.getElementById(button.getAttribute('aria-labelledby') ?? '')?.textContent, 'Item 1');
  assert.equal(dom.document.getElementById(button.getAttribute('aria-describedby') ?? '')?.textContent, 'Film · 16:9 · 2 h');
  assert.equal(card('Item 1').tagName, 'ARTICLE');
  assert.equal(card('Item 1').querySelector('.pu-card__badge')?.textContent, '0:12');
  press(button);
  assert.equal(opened, 1);
  typeKey(button, 'F2');
  assert.equal(renamed, 1);
});

test('a second line of facts under the first, and a tag over the picture, in its corner: the button is described by all three', () => {
  mount(h('div', null,
    h('div', { 'data-name': 'A' }, h(Card, { name: 'A', facts: 'Film · 16:9', moreFacts: 'Edited 2 h ago', tag: 'Draft', badge: '0:12', picture: h('i') })),
    h('div', { 'data-name': 'B' }, h(Card, { name: 'B', moreFacts: 'Edited now', tag: h('b', null, 'Shared'), tagAt: 'end', picture: h('i') })),
    h('div', { 'data-name': 'C' }, h(Card, { name: 'C', picture: h('i'), tag: '', moreFacts: '' })),
  ));
  const about = (name: string) => (card(name).querySelector('.pu-card__press')!.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => dom.document.getElementById(id)?.textContent);
  assert.deepEqual([about('A'), about('B'), about('C')], [['Draft', 'Film · 16:9', 'Edited 2 h ago'], ['Shared', 'Edited now'], []]);
  assert.deepEqual([...card('A').querySelectorAll('.pu-card__facts')].map((el) => el.textContent), ['Film · 16:9', 'Edited 2 h ago']);
  const over = (name: string) => card(name).querySelector('.pu-card__over');
  assert.deepEqual([over('A')!.getAttribute('data-at'), over('B')!.getAttribute('data-at'), over('C')], ['start', 'end', null]);
  assert.ok(over('A')!.previousElementSibling!.classList.contains('pu-card__picture'), 'straight over the picture, whose size it has');
  assert.equal(card('C').querySelectorAll('.pu-card__facts').length, 0);
});

test('two facts on a line: the first may give way, the last stands apart with the dot before it; read as one, and with one of them empty a line like any other', () => {
  const facts = (first: string, last: string): [string, string] => [first, last];
  mount(h('div', null,
    h('div', { 'data-name': 'A' }, h(Card, { name: 'A', facts: facts('Office tour, second cut', '2 h ago'), moreFacts: facts('Film', '16:9'), picture: h('i') })),
    h('div', { 'data-name': 'B' }, h(Card, { name: 'B', facts: facts('', '2 h ago'), moreFacts: facts('', ''), picture: h('i') })),
  ));
  const lines = (name: string) => [...card(name).querySelectorAll('.pu-card__facts')].map((line) => [line.hasAttribute('data-two'), ...[...line.children].map((part) => `${part.className}|${part.textContent}`), line.textContent]);
  assert.deepEqual(lines('A'), [
    [true, 'pu-card__first|Office tour, second cut', 'pu-card__last| · 2 h ago', 'Office tour, second cut · 2 h ago'],
    [true, 'pu-card__first|Film', 'pu-card__last| · 16:9', 'Film · 16:9'],
  ]);
  assert.deepEqual(lines('B'), [[false, '2 h ago']]);
  const said = (name: string) => (card(name).querySelector('.pu-card__press')!.getAttribute('aria-describedby') ?? '').split(' ').map((id) => dom.document.getElementById(id)?.textContent);
  assert.deepEqual([said('A'), said('B')], [['Office tour, second cut · 2 h ago', 'Film · 16:9'], ['2 h ago']]);
});

test('its menu by a right click and by ⇧ F10: its own lines (Open, Details, Rename), then the consumer’s', () => {
  let ran = '';
  mount(h('div', { 'data-name': 'Item 2' }, h(Card, { name: 'Item 2', picture: h('i'), onOpen() {}, onDetails() {}, onRename() {}, menu: [{ id: 'dup', label: 'Duplicate', onSelect: () => (ran = 'dup') }] })));
  const event = rightClick(card('Item 2'));
  assert.ok(event.defaultPrevented, 'never the browser’s menu');
  const lines = () => Array.from(dom.document.querySelectorAll('[role="menuitem"] .pu-menu__word')).map((l) => l.textContent);
  assert.deepEqual(lines(), ['Open', 'Details', 'Rename', 'Duplicate']);
  assert.equal(dom.document.querySelector('[role="menu"]')?.getAttribute('aria-label'), 'Item 2 menu');
  typeKey(dom.document.querySelector('[role="menu"]')!, 'Escape');
  assert.ok(dom.document.querySelector('[role="menu"]') === null);
  const button = card('Item 2').querySelector<HTMLButtonElement>('.pu-card__press')!;
  typeKey(button, 'F10', { shiftKey: true });
  assert.equal(lines().length, 4);
  const dup = Array.from(dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((l) => l.textContent?.startsWith('Duplicate'))!;
  press(dup);
  assert.equal(ran, 'dup');
});

test('inside a provider its menu is the provider’s: its lines, then the registry’s for a card; one menu', () => {
  const registry = defineMenus({
    commands: { share: { label: 'Share', run() {} }, paste: { label: 'Paste here', run() {} } },
    menus: { window: ['paste'] },
    window: 'window',
    extend: { card: ['share'] },
  });
  mount(h(ContextMenuProvider, { registry, children: h('div', { 'data-name': 'Item 3' }, h(Card, { name: 'Item 3', picture: h('i'), onOpen() {} })) }));
  rightClick(card('Item 3').querySelector('.pu-card__name')!);
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1);
  assert.deepEqual(Array.from(dom.document.querySelectorAll('[role="menuitem"] .pu-menu__word')).map((l) => l.textContent), ['Open', 'Share']);
});

test('the states: loading (two skeleton lines, no press), failed (the reason in the well), chosen, disabled', () => {
  let opened = 0;
  mount(h('div', null,
    h('div', { 'data-name': 'L' }, h(Card, { name: 'L', picture: h('i'), loading: true, onOpen: () => (opened += 1) })),
    h('div', { 'data-name': 'F' }, h(Card, { name: 'F', picture: h('i'), failed: 'Not drawn on this device' })),
    h('div', { 'data-name': 'S' }, h(Card, { name: 'S', picture: h('i'), selected: true })),
    h('div', { 'data-name': 'D' }, h(Card, { name: 'D', picture: h('i'), disabled: 'Locked by another person', onOpen: () => (opened += 1) })),
  ));
  assert.equal(card('L').getAttribute('data-state'), 'loading');
  assert.equal(card('L').querySelectorAll('.pu-card__line').length, 2);
  press(card('L').querySelector('.pu-card__press')!);
  assert.equal(card('F').getAttribute('data-state'), 'error');
  assert.match(card('F').querySelector('.pu-card__failed')?.textContent ?? '', /Not drawn on this device/);
  assert.ok(card('S').hasAttribute('data-chosen'));
  const off = card('D').querySelector('.pu-card__press')!;
  assert.equal(off.getAttribute('aria-disabled'), 'true');
  press(off);
  assert.equal(opened, 0);
  assert.match(dom.document.getElementById((off.getAttribute('aria-describedby') ?? '').split(' ').pop() ?? '')?.textContent ?? '', /Locked/);
});

test('while it loads there is a still line for each line that is coming, and no tag; a picture that failed has none either', () => {
  const more = { facts: 'Film', moreFacts: 'Edited 2 h ago', tag: 'Draft', picture: h('i') };
  mount(h('div', null,
    h('div', { 'data-name': 'L' }, h(Card, { name: 'L', ...more, loading: true })),
    h('div', { 'data-name': 'F' }, h(Card, { name: 'F', ...more, failed: 'Not drawn' })),
  ));
  assert.equal(card('L').querySelectorAll('.pu-card__line').length, 3);
  for (const name of ['L', 'F']) assert.equal(card(name).querySelector('.pu-card__tag'), null, name);
  // Nothing describes it that is not there.
  for (const name of ['L', 'F']) for (const id of card(name).querySelector('.pu-card__press')!.getAttribute('aria-describedby')!.split(' ')) assert.ok(dom.document.getElementById(id), `${name}: ${id}`);
});

test('with no menu and no actions its words have their room: no empty box stands beside them', () => {
  const foot = (more: Partial<CardProps>): string[] => {
    const m = mount(h('div', { 'data-name': 'A' }, h(Card, { name: 'A', picture: picture('A'), ...more })));
    const parts = [...card('A').querySelector('.pu-card__foot')!.children].map((el) => el.className);
    m.unmount();
    return parts;
  };
  const both = ['pu-card__text', 'pu-card__actions'];
  assert.deepEqual(foot({ onOpen: () => {} }), both, 'the ⋯ of its menu');
  assert.deepEqual(foot({ menu: false, actions: h('button', null, 'Pin') }), both);
  assert.deepEqual(foot({ onOpen: () => {}, menu: false }), ['pu-card__text']);
  assert.deepEqual(foot({}), ['pu-card__text'], 'nor with no line for a menu');
  assert.deepEqual(foot({ onOpen: () => {}, actions: false }), ['pu-card__text'], 'its menu on a right click alone');
});

test('the stylesheet: no shadow under the picture in any state; the actions keep their room hidden', () => {
  const css = readFileSync(new URL('../styles/components/card.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: (m[1] ?? '').trim(), body: m[2] ?? '' }));
  for (const r of rules) if (r.selector.includes('pu-card__picture') && /box-shadow/.test(r.body)) assert.match(r.body, /box-shadow:\s*none/, r.selector);
  for (const r of rules) if (r.selector.includes('pu-card__actions')) assert.ok(!/display:\s*none/.test(r.body), `${r.selector} takes the actions' room away`);
  const actions = rules.find((r) => r.selector === '.pu-card__actions');
  assert.match(actions?.body ?? '', /opacity:\s*0/);
  assert.match(actions?.body ?? '', /min-width:\s*var\(--pu-iconbutton\)/);
  assert.match(rules.find((r) => r.selector === '.pu-card__foot')?.body ?? '', /min-height:\s*var\(--pu-iconbutton\)/, 'and a card without any has a foot as tall');
});

test('the budget puts first the picture a person is on, before more recent asks', () => {
  const budget = liveBudget(1);
  const [on, later] = [{}, {}];
  budget.ask(on, true);
  budget.ask(later, true);
  budget.rest(later);
  assert.ok(budget.isLive(on) && !budget.isLive(later), 'the one still being looked at, though asked earlier');
});

test('the moment less motion is asked for, no picture is told it is live, not for one frame', () => {
  const listeners = new Set<() => void>();
  let reduce = false;
  const had = dom.matchMedia;
  (dom as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({
    get matches() {
      return q.includes('reduce') && reduce;
    },
    media: q,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  });
  try {
    const states: boolean[] = [];
    mount(h(LiveLimit, null, h('div', { 'data-name': 'Moving' }, h(Card, { name: 'Moving', picture: (s: PictureState) => {
      states.push(s.live);
      return h('i');
    } }))));
    hoverCard('Moving', true);
    assert.equal(states.at(-1), true);
    states.length = 0;
    reduce = true;
    act(() => {
      for (const fn of [...listeners]) fn();
    });
    assert.ok(states.length > 0 && states.every((live) => !live), `told ${JSON.stringify(states)}`);
  } finally {
    (dom as unknown as { matchMedia: unknown }).matchMedia = had;
  }
});

test('a click on the name opens at once; a double-click there opens once and renames nothing; F2 still renames', () => {
  const log: string[] = [];
  mount(h('div', { 'data-name': 'Item 9' }, h(Card, { name: 'Item 9', picture: h('i'), onOpen: () => log.push('open'), onRename: () => log.push('rename') })));
  const name = card('Item 9').querySelector('.pu-card__name')!;
  placeAt(name, { left: 10, top: 200, width: 80, height: 16 });
  const press$ = card('Item 9').querySelector('.pu-card__press')!;
  const click = (detail: number) => fire(press$, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX: 20, clientY: 205 }));
  click(1);
  assert.deepEqual(log, ['open'], 'at once, on the name');
  log.length = 0;
  click(1);
  click(2);
  fire(press$, new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2, clientX: 20, clientY: 205 }));
  assert.deepEqual(log, ['open'], 'a double-click is one press, and renames nothing');
  click(0);
  assert.deepEqual(log, ['open', 'open'], 'from the keys');
  typeKey(press$, 'F2');
  assert.deepEqual(log.at(-1), 'rename');
});

test('the tooltip shows only where a line is cut: the name with the facts, or what is cut alone; by the keyboard too', async () => {
  let short = '';
  const sizes = ['scrollWidth', 'clientWidth'].map((name) => [name, Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, name)] as const);
  // A tag on a picture too small for one is not drawn: it has no width at all.
  Object.defineProperty(dom.HTMLElement.prototype, 'clientWidth', { configurable: true, get(this: HTMLElement) { return short === 'gone' && this.matches('.pu-card__tag') ? 0 : 100; } });
  Object.defineProperty(dom.HTMLElement.prototype, 'scrollWidth', { configurable: true, get(this: HTMLElement) { return short === 'gone' ? (this.matches('.pu-card__tag') ? 0 : 100) : short && this.matches(short) ? 200 : 100; } });
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { host, render } = mount(h(Card, { name: 'Evening over the harbour', facts: 'Film', moreFacts: 'Edited now', tag: 'Draft', picture: 'a.webp' }));
    const target = host.querySelector<HTMLElement>('.pu-card__press')!;
    const tips = () => [...dom.document.querySelectorAll('[role="tooltip"]')].map((tip) => [...tip.querySelectorAll('.pu-tooltip__name, .pu-tooltip__more')].map((line) => line.textContent).join('|'));
    const came = (type: string) => fire(target, new dom.PointerEvent(type, { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body }));
    const lines: [string, string[]][] = [
      ['', []],
      ['.pu-card__name', ['Evening over the harbour|Film|Edited now']],
      ['.pu-card__name + .pu-card__facts', ['Film']],
      ['.pu-card__facts + .pu-card__facts', ['Edited now']],
      ['.pu-card__facts', ['Film|Edited now']],
      ['.pu-card__tag', ['Draft']],
      ['gone', ['Draft']],
      ['.pu-card__tag, .pu-card__name', ['Evening over the harbour|Draft|Film|Edited now']],
    ];
    const told = async ([cut, says]: [string, string[]]): Promise<void> => {
      short = cut;
      came('pointerover');
      await act(async () => mock.timers.tick(450));
      assert.deepEqual(tips(), says, cut);
      came('pointerout');
      await act(async () => mock.timers.tick(300));
    };
    for (const line of lines) await told(line);
    // Of two facts the first is what may be cut; the line is then said whole.
    render(h(Card, { name: 'Evening over the harbour', facts: ['Office tour', '2 h ago'], picture: 'a.webp' }));
    await told(['.pu-card__facts', []]);
    await told(['.pu-card__first', ['Office tour · 2 h ago']]);
  } finally {
    cleanup();
    mock.timers.reset();
    for (const [name, had] of sizes) had ? Object.defineProperty(dom.HTMLElement.prototype, name, had) : delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
});
