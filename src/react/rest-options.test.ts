// RestOptions: rest shows (onPreview), moving on shows the next with no null between, leaving the set says null once;
// a press keeps (onKeep, once), Undo this takes it back; the keys; a finger's tap shows and a second keeps; disabled
// options do neither; nothing moves when one is kept; its menu.
import { dom, key } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { LiveLimit } from './live-limit.ts';
import { readFileSync } from 'node:fs';
import { RestOptions, type RestOption } from './rest-options.ts';

afterEach(() => cleanup());

const OPTIONS: RestOption[] = [
  { id: 'one', name: 'Item 1', why: 'Softer at its edges', picture: h('i', { className: 'blue' }), checks: ['contrast', 'fit'] },
  { id: 'two', name: 'Item 2', why: 'One colour fewer', picture: h('i', { className: 'red' }) },
  { id: 'three', name: 'Item 3', why: 'Not ready', picture: h('i'), disabled: 'Still being made' },
  { id: 'four', name: 'Item 4', why: 'Brighter', picture: h('i') },
];

type Heard = { previews: (string | null)[]; kept: [string, number][]; unkept: number };
const heard = (): Heard => ({ previews: [], kept: [], unkept: 0 });

function Others(props: { heard: Heard; layout?: 'row' | 'lead' | 'tray'; menu?: boolean }) {
  const [kept, setKept] = useState<string | null>(null);
  return h(RestOptions, {
    label: 'Others like this',
    options: OPTIONS,
    kept,
    ...(props.layout ? { layout: props.layout } : {}),
    onPreview: (o: RestOption | null) => props.heard.previews.push(o ? o.id : null),
    onKeep: (o: RestOption, i: number) => {
      props.heard.kept.push([o.id, i]);
      setKept(o.id);
    },
    onUnkeep: () => {
      props.heard.unkept += 1;
      setKept(null);
    },
    ...(props.menu ? { menu: () => [{ id: 'like', label: 'More like this', onSelect() {} }] } : {}),
  });
}

const option = (id: string) => dom.document.querySelector<HTMLButtonElement>(`[data-option="${id}"]`)!;
const list = () => dom.document.querySelector<HTMLElement>('.pu-restoptions__list')!;
function move(from: Element | null, to: Element | null, pointerType = 'mouse'): void {
  if (from) fire(from, new dom.PointerEvent('pointerout', { bubbles: true, pointerType, pointerId: 1, relatedTarget: to ?? dom.document.body }));
  if (!to) return;
  come(to, pointerType, from);
  fire(to, new dom.PointerEvent('pointermove', { bubbles: true, pointerType, pointerId: 1, movementX: 3 }));
}
/** All that a browser says as something comes under a pointer that has not moved. */
const come = (to: Element, pointerType = 'mouse', from: Element | null = null): void => fire(to, new dom.PointerEvent('pointerover', { bubbles: true, pointerType, pointerId: 1, relatedTarget: from }));

test('a group named by its label, of toggle buttons: each its name, why as its description and always drawn', () => {
  mount(h(Others, { heard: heard() }));
  const group = dom.document.querySelector('[role="group"]')!;
  assert.equal(group.getAttribute('aria-label'), 'Others like this');
  assert.equal(option('one').getAttribute('aria-pressed'), 'false');
  const described = (option('one').getAttribute('aria-describedby') ?? '').split(' ').map((id) => dom.document.getElementById(id)?.textContent);
  assert.deepEqual(described, ['Softer at its edges', 'Checked: contrast · fit']);
  assert.equal(option('one').querySelector('.pu-restoptions__why')?.textContent, 'Softer at its edges', 'why is drawn, not only on hover');
  assert.deepEqual(Array.from(dom.document.querySelectorAll('.pu-restoptions__option')).map((o) => o.getAttribute('tabindex')), ['0', '-1', '-1', '-1']);
  assert.equal(dom.document.querySelector('.pu-restoptions__hint')?.textContent, 'Rest on one to see it. Press to keep it.');
});

test('rest shows it; moving to the next shows that with no null between; leaving the set says null once', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1 }));
  move(null, option('one'));
  move(option('one'), option('two'));
  move(option('two'), option('four'));
  assert.deepEqual(h1.previews, ['one', 'two', 'four']);
  assert.equal(option('four').getAttribute('data-state'), 'shown');
  fire(list(), new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body }));
  move(option('four'), null);
  assert.deepEqual(h1.previews, ['one', 'two', 'four', null], 'one null');
});

test('one that comes under a pointer that has not moved is not rested on; the pointer’s first move there is, and one move is one rest', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1 }));
  come(option('one'));
  assert.deepEqual(h1.previews, [], 'the list scrolled under it');
  // Safari says a move of no distance then.
  const still = new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 });
  Object.defineProperty(still, 'isTrusted', { value: true });
  fire(option('one'), still);
  assert.deepEqual(h1.previews, []);
  const moved = (): void => fire(option('one'), new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, movementX: 1 }));
  moved();
  assert.deepEqual(h1.previews, ['one']);
  // Another comes under it: what is shown stays, until the pointer goes there or out of the set.
  come(option('two'), 'mouse', option('one'));
  assert.deepEqual(h1.previews, ['one']);
  move(option('two'), option('one'));
  // Esc takes it back, and it is not shown again by the next pixel.
  typeKey(option('one'), 'Escape');
  moved();
  assert.deepEqual(h1.previews, ['one', null]);
});

test('straight down is a move as well; and a browser that says no distance is believed for the place', () => {
  const browser = (way: Record<string, unknown>): PointerEvent => {
    const event = new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 });
    for (const [name, value] of Object.entries({ isTrusted: true, clientX: 40, clientY: 40, ...way })) Object.defineProperty(event, name, { value });
    return event;
  };
  const enter = (): void => fire(option('one'), new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1, clientX: 40, clientY: 40 }));
  const none = { movementX: undefined, movementY: undefined };
  for (const [way, rests] of [
    [{ movementX: 0, movementY: 3 }, true],
    [{ ...none, clientY: 42 }, true],
    [{ ...none, clientX: 39 }, true],
    [none, false],
    [{ movementX: 0, movementY: 0, clientX: 40.4 }, false],
  ] as const) {
    const h1 = heard();
    const m = mount(h(Others, { heard: h1 }));
    enter();
    fire(option('one'), browser(way));
    assert.deepEqual(h1.previews, rests ? ['one'] : [], JSON.stringify(way));
    m.unmount();
  }
});

test('focus that leaves gives the picture back while the pointer only lies on the list, and not while it rests on one', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1 }));
  come(option('two'));
  focusByKeys(option('one'));
  act(() => option('one').blur());
  assert.deepEqual(h1.previews, ['one', null]);
  move(null, option('two'));
  act(() => {
    option('two').focus();
    option('two').blur();
  });
  assert.deepEqual(h1.previews, ['one', null, 'two']);
});

test('a press keeps (onKeep with its index, once); the kept one pressed again keeps nothing; Undo this takes it back', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1 }));
  move(null, option('two'));
  press(option('two'));
  assert.deepEqual(h1.kept, [['two', 1]]);
  assert.equal(option('two').getAttribute('aria-pressed'), 'true');
  assert.equal(option('two').getAttribute('data-state'), 'kept');
  assert.ok(option('two').querySelector('.pu-restoptions__tick'));
  press(option('two'));
  assert.equal(h1.kept.length, 1);
  assert.equal(dom.document.querySelector('.pu-restoptions__said')?.textContent, 'Kept Item 2');
  const undo = Array.from(dom.document.querySelectorAll<HTMLButtonElement>('.pu-restoptions__foot button')).find((b) => b.textContent?.includes('Undo this'))!;
  press(undo);
  assert.equal(h1.unkept, 1);
  assert.equal(option('two').getAttribute('aria-pressed'), 'false');
  assert.ok(!h1.previews.includes(null), 'keeping and undoing never say null by themselves');
});

test('keeping is said politely: messages.looking.kept(name)', () => {
  mount(h(Others, { heard: heard() }));
  press(option('one'));
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, 'Kept Item 1');
});

test('keys: ← → move and show (the disabled skipped), Esc gives the picture back, ⇧ F10 opens its menu', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1, menu: true }));
  focusByKeys(option('one'));
  assert.deepEqual(h1.previews, ['one'], 'focus shows as rest does');
  typeKey(option('one'), 'ArrowRight');
  assert.equal(dom.document.activeElement?.getAttribute('data-option'), 'two');
  typeKey(option('two'), 'ArrowRight');
  assert.equal(dom.document.activeElement?.getAttribute('data-option'), 'four', 'the disabled one is skipped');
  typeKey(option('four'), 'ArrowRight');
  assert.equal(dom.document.activeElement?.getAttribute('data-option'), 'one', 'and the keys wrap');
  assert.deepEqual(h1.previews, ['one', 'two', 'four', 'one']);
  typeKey(option('one'), 'Escape');
  assert.deepEqual(h1.previews.at(-1), null);
  typeKey(option('one'), 'F10', { shiftKey: true });
  assert.deepEqual(Array.from(dom.document.querySelectorAll('[role="menuitem"] .pu-menu__word')).map((l) => l.textContent), ['Keep', 'More like this']);
});

test('↵ and Space on an option are its own: a page that listens, on the document or where React does, hears neither', () => {
  const m = mount(h(Others, { heard: heard() }));
  const page: string[] = [];
  const hear = (event: Event): void => void page.push(`${event.type} ${(event as KeyboardEvent).key}`);
  const all = [m.host, dom.document].flatMap((on) => ['keydown', 'keyup'].map((type) => [on, type] as const));
  for (const [on, type] of all) on.addEventListener(type, hear);
  try {
    for (const name of [' ', 'Enter', 'k']) {
      typeKey(option('one'), name);
      act(() => key(option('one'), 'keyup', name));
    }
    assert.deepEqual(page, ['keydown k', 'keydown k', 'keyup k', 'keyup k']);
  } finally {
    for (const [on, type] of all) on.removeEventListener(type, hear);
  }
});

test('a right click opens the option’s menu, never the browser’s', () => {
  mount(h(Others, { heard: heard(), menu: true }));
  const event = rightClick(option('two'));
  assert.ok(event.defaultPrevented);
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1);
});

test('the buttons of the foot are one run, and one of the consumer’s is the same button once an option is kept', () => {
  const page = (kept: string | null) => h(RestOptions, { label: 'Others', options: OPTIONS, kept, onKeep() {}, onUnkeep() {}, idle: h('button', { key: 'more', id: 'more', type: 'button' }, 'More'), keptExtra: h('button', { key: 'more', id: 'more', type: 'button' }, 'More') });
  const m = mount(page(null));
  const acts = () => dom.document.querySelector('.pu-restoptions__foot > .pu-restoptions__acts')!;
  const more = dom.document.getElementById('more')!;
  assert.deepEqual(Array.from(acts().querySelectorAll('button')).map((b) => b.textContent), ['More']);
  m.render(page('two'));
  assert.deepEqual(Array.from(acts().querySelectorAll('button')).map((b) => b.textContent), ['Undo this', 'More']);
  assert.ok(dom.document.getElementById('more') === more);
  assert.equal(dom.document.querySelectorAll('.pu-restoptions__foot > *').length, 2, 'the words, and the buttons');
});

test('a second quick press on Undo this is none on what stands there then', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1 }));
  press(option('two'), { clientX: 40, clientY: 40 });
  press(dom.document.querySelector('.pu-restoptions__foot button')!, { clientX: 300, clientY: 200 });
  assert.equal(h1.unkept, 1);
  const under = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: 301, clientY: 200 });
  fire(dom.document.body, under);
  assert.ok(under.defaultPrevented, 'so the focus does not fall to the page');
  press(option('one'), { clientX: 301, clientY: 200 });
  assert.equal(h1.kept.length, 1);
});

test('a disabled option neither shows nor keeps', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1 }));
  move(null, option('three'));
  press(option('three'));
  assert.deepEqual([h1.previews.length, h1.kept.length], [0, 0]);
  assert.equal(option('three').getAttribute('aria-disabled'), 'true');
});

test('under a finger: the first tap shows, a second on it keeps, a tap on another shows that; a tap outside gives back', () => {
  const h1 = heard();
  mount(h('div', { 'data-density': 'touch' }, h(Others, { heard: h1 })));
  press(option('one'), { pointerType: 'touch' });
  assert.deepEqual([h1.previews, h1.kept], [['one'], []]);
  assert.equal(dom.document.querySelector('.pu-restoptions__hint')?.textContent, 'Tap again to keep');
  assert.deepEqual(Array.from(dom.document.querySelectorAll('.pu-restoptions__acts > button')).map((b) => b.textContent), ['Done']);
  press(option('two'), { pointerType: 'touch' });
  assert.deepEqual(h1.previews, ['one', 'two']);
  press(option('two'), { pointerType: 'touch' });
  assert.deepEqual(h1.kept, [['two', 1]]);
  press(option('four'), { pointerType: 'touch' });
  fire(dom.document.body, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 3 }));
  assert.deepEqual(h1.previews, ['one', 'two', 'four', null]);
});

test('the foot says what a finger does under a finger, unless the consumer says it', () => {
  const hint = () => dom.document.querySelector('.pu-restoptions__hint')!.textContent;
  const m = mount(h('div', { 'data-density': 'touch' }, h(RestOptions, { label: 'Others', options: OPTIONS, onKeep() {} })));
  assert.equal(hint(), 'Tap one to see it. Tap it again to keep it.');
  m.render(h('div', { 'data-density': 'touch' }, h(RestOptions, { label: 'Others', options: OPTIONS, onKeep() {}, hint: 'Which one?' })));
  assert.equal(hint(), 'Which one?');
});

test('nothing moves when one is kept: the tick stands out of the flow, and the words stay', () => {
  mount(h(Others, { heard: heard() }));
  const before = Array.from(option('one').children).map((c) => c.className);
  press(option('one'));
  const after = Array.from(option('one').children).map((c) => c.className);
  assert.deepEqual(after, before);
  const css = readFileSync(new URL('../styles/components/rest-options.css', import.meta.url), 'utf8');
  const tick = /\.pu-restoptions__tick \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(tick, /position: absolute/);
  assert.match(tick, /inset-inline-end: 6px/);
});

test('loading draws skeleton options; the layouts are written on the root', () => {
  mount(h(RestOptions, { label: 'Options', options: [], loading: 3, layout: 'lead', onKeep() {} }));
  assert.equal(dom.document.querySelectorAll('.pu-restoptions__cell--coming').length, 3);
  assert.equal(dom.document.querySelector('.pu-restoptions')?.getAttribute('data-layout'), 'lead');
});

test('options that come one by one go under those that stand: how they stand is decided once, and anew for fewer or for others', () => {
  const some = (ids: string) => Array.from(ids, (id) => ({ id, name: id, why: 'So', picture: h('i') }));
  const page = (ids: string, loading = 0) => h(RestOptions, { label: 'Options', options: some(ids), loading, onKeep() {} });
  const form = () => dom.document.querySelector('.pu-restoptions__list')!.getAttribute('data-count');
  const m = mount(page(''));
  const seen: string[] = [];
  for (const ids of ['a', 'ab', 'abc', 'abcd', 'abcde']) {
    m.render(page(ids));
    seen.push(`${ids} ${form()}`);
  }
  assert.deepEqual(seen, ['a 1', 'ab 1', 'abc 1', 'abcd 1', 'abcde 1']);
  for (const [ids, loading, want] of [
    ['xyz', 0, '3'], // others, three at once
    ['xyzw', 0, '3'], // one more
    ['yx', 0, '2'], // fewer than it was for
    ['yxz', 0, '2'],
    ['', 3, '3'], // still ones
    ['abc', 0, '3'],
    ['abc', 5, '4'], // made anew while those are here
    ['abcdef', 0, '4'],
  ] as const) {
    m.render(page(ids, loading));
    assert.equal(form(), want, `${ids} ${loading}`);
  }
});

test('going away while an option is shown gives the picture back, once; with nothing shown it says nothing', () => {
  const h1 = heard();
  const m = mount(h(Others, { heard: h1 }));
  move(null, option('two'));
  m.unmount();
  assert.deepEqual(h1.previews, ['two', null]);
  const h2 = heard();
  const n = mount(h(Others, { heard: h2 }));
  n.unmount();
  assert.deepEqual(h2.previews, []);
});

test('Esc gives the picture back wherever focus is; a menu open above takes Esc first', () => {
  const h1 = heard();
  mount(h('div', null, h(Others, { heard: h1, menu: true }), h('button', { id: 'elsewhere', type: 'button' }, 'Elsewhere')));
  act(() => dom.document.getElementById('elsewhere')!.focus());
  move(null, option('two'));
  const esc = () => fire(dom.document.body, new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' }));
  esc();
  assert.deepEqual(h1.previews, ['two', null]);
  move(option('two'), option('four'));
  rightClick(option('four'));
  // Esc in the menu (where focus is): the menu's, though the menu stands inside the options in React's tree.
  fire(dom.document.activeElement!, new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' }));
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0, 'the menu took that Esc');
  assert.deepEqual(h1.previews, ['two', null, 'four']);
});

test('inside a LiveLimit the option at rest is live and the one left is a still again', () => {
  const told = new Map<string, boolean>();
  const picture = (id: string) => (state: { live: boolean }) => {
    told.set(id, state.live);
    return h('i');
  };
  class Watcher {
    callback: IntersectionObserverCallback;
    constructor(callback: IntersectionObserverCallback) {
      this.callback = callback;
    }
    observe(target: Element): void {
      this.callback([{ target, isIntersecting: true } as unknown as IntersectionObserverEntry], this as unknown as IntersectionObserver);
    }
    unobserve(): void {}
    disconnect(): void {}
  }
  const had = (dom as unknown as { IntersectionObserver?: unknown }).IntersectionObserver;
  Object.defineProperty(dom, 'IntersectionObserver', { configurable: true, writable: true, value: Watcher });
  try {
    const options = OPTIONS.map((o) => ({ ...o, picture: picture(o.id) }));
    mount(h(LiveLimit, null, h(RestOptions, { label: 'Others', options, onKeep() {} })));
    move(null, option('one'));
    assert.equal(told.get('one'), true);
    move(option('one'), option('two'));
    assert.deepEqual([told.get('one'), told.get('two')], [false, true]);
  } finally {
    Object.defineProperty(dom, 'IntersectionObserver', { configurable: true, writable: true, value: had });
  }
});

test('the picture is sized by its option: every column is at most its share, the picture its option’s width', () => {
  const css = readFileSync(new URL('../styles/components/rest-options.css', import.meta.url), 'utf8');
  for (const part of ['cell', 'option']) assert.match(/\.pu-restoptions__\w+ \{[^}]*\}/.exec(css.slice(css.indexOf(`.pu-restoptions__${part} {`)))?.[0] ?? '', /grid-template-columns: minmax\(0, 1fr\)/, part);
});
