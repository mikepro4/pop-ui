// Tabs: the tab pattern with automatic activation (one tab stop, arrows wrap, Home and End, disabled tabs skipped),
// each tab joined to its view, the word or the icon form by the room the list has, and a count and a dot said.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, press, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { Tabs, type Tab } from './tabs.ts';

afterEach(() => cleanup());

const Icon = (): ReactNode => h('svg', { className: 'icon' });
const TABS: Tab<'design' | 'motion' | 'effects' | 'export'>[] = [
  { id: 'design', label: 'Design', icon: Icon, keys: '⌥ 1' },
  { id: 'motion', label: 'Motion', icon: Icon, dot: 'key' },
  { id: 'effects', label: 'Effects', icon: Icon, count: 2 },
  { id: 'export', label: 'Export', icon: Icon, disabled: 'Nothing to export' },
];

function View(props: { onChange?: (id: string) => void; icons?: 'auto' | 'always' | 'never'; dir?: string }): ReactNode {
  const [view, setView] = useState<'design' | 'motion' | 'effects' | 'export'>('design');
  return h(
    'div',
    { dir: props.dir },
    h(Tabs, {
      id: 'views',
      label: 'Inspector views',
      value: view,
      tabs: TABS,
      ...(props.icons ? { icons: props.icons } : {}),
      onChange: (id) => {
        props.onChange?.(id);
        setView(id as typeof view);
      },
    }),
    h(Tabs.Panel, { of: 'views', id: view, children: h('p', { id: 'view' }, view) }),
  );
}

const tab = (id: string) => dom.document.querySelector<HTMLButtonElement>(`[role="tab"][data-tab="${id}"]`)!;
const chosen = () => dom.document.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute('data-tab');

test('a tablist named by its label; each tab a tab with aria-controls to its view, which is labelled by it', () => {
  mount(h(View));
  const list = dom.document.querySelector('[role="tablist"]')!;
  assert.equal(list.getAttribute('aria-label'), 'Inspector views');
  assert.equal(tab('design').id, 'views-tab-design');
  assert.equal(tab('design').getAttribute('aria-controls'), 'views-view-design');
  const view = dom.document.querySelector('[role="tabpanel"]')!;
  assert.equal(view.id, 'views-view-design');
  assert.equal(view.getAttribute('aria-labelledby'), 'views-tab-design');
  assert.equal(tab('design').getAttribute('aria-selected'), 'true');
  assert.ok(tab('design').hasAttribute('data-chosen'));
});

test('a press chooses (onChange once); a press on a disabled tab chooses nothing', () => {
  const heard: string[] = [];
  mount(h(View, { onChange: (id) => heard.push(id) }));
  press(tab('effects'));
  assert.deepEqual(heard, ['effects']);
  assert.equal(chosen(), 'effects');
  assert.equal(dom.document.getElementById('view')?.textContent, 'effects');
  press(tab('effects'));
  assert.deepEqual(heard, ['effects'], 'the chosen one again: no change');
  press(tab('export'));
  assert.deepEqual(heard, ['effects']);
  assert.equal(tab('export').getAttribute('aria-disabled'), 'true');
});

test('a tab that is off says why to a reader; its view is a stop of ⇥ unless its controls are the stops', () => {
  mount(h(View));
  assert.equal(tab('export').getAttribute('aria-description'), 'Nothing to export');
  assert.equal(tab('design').getAttribute('aria-description'), null);
  assert.equal(dom.document.querySelector('[role="tabpanel"]')!.getAttribute('tabindex'), '0');
  cleanup();
  mount(h(Tabs.Panel, { of: 'views', id: 'design', stop: false, children: 'x' }));
  assert.equal(dom.document.querySelector('[role="tabpanel"]')!.getAttribute('tabindex'), null);
});

test('one tab stop; the arrows move focus and the view together, wrapping and skipping a disabled tab; Home and End', () => {
  mount(h(View));
  assert.deepEqual(
    ['design', 'motion', 'effects', 'export'].map((id) => tab(id).tabIndex),
    [0, -1, -1, -1],
  );
  act(() => tab('design').focus());
  typeKey(tab('design'), 'ArrowRight');
  assert.equal(chosen(), 'motion');
  same(dom.document.activeElement, tab('motion'));
  assert.equal(tab('motion').tabIndex, 0);
  typeKey(tab('motion'), 'End');
  assert.equal(chosen(), 'effects', 'the last that can be chosen');
  typeKey(tab('effects'), 'ArrowRight');
  assert.equal(chosen(), 'design', 'wraps, past the disabled one');
  typeKey(tab('design'), 'ArrowLeft');
  assert.equal(chosen(), 'effects');
  typeKey(tab('effects'), 'Home');
  assert.equal(chosen(), 'design');
  same(dom.document.activeElement, tab('design'));
});

test('right to left: → is the tab before', () => {
  mount(h(View, { dir: 'rtl' }));
  act(() => tab('design').focus());
  typeKey(tab('design'), 'ArrowLeft');
  assert.equal(chosen(), 'motion');
});

test('a count and a key dot hang off the word and are said after it', () => {
  mount(h(View));
  assert.equal(tab('effects').getAttribute('aria-label'), 'Effects, 2');
  assert.equal(tab('effects').querySelector('.pu-tabs__count')?.getAttribute('aria-hidden'), 'true');
  assert.equal(tab('motion').getAttribute('aria-label'), 'Motion, keyed');
  assert.equal(tab('motion').querySelector('.pu-tabs__dot')?.getAttribute('data-tone'), 'key');
  assert.equal(tab('design').getAttribute('aria-label'), null, 'a plain word names itself');
});

/** The list's room and the words' own width, as a browser would lay them out. */
function room(list: number, words: number, scroll = list): () => void {
  const proto = dom.HTMLElement.prototype as unknown as Record<string, unknown>;
  const kept = ['clientWidth', 'scrollWidth'].map((name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const);
  Object.defineProperty(proto, 'clientWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('pu-tabs') ? list : 0; } });
  Object.defineProperty(proto, 'scrollWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (this.classList.contains('pu-tabs__ruler')) return words;
      if (this.classList.contains('pu-tabs')) return scroll;
      return 0;
    },
  });
  return () => {
    for (const [name, d] of kept) {
      if (d) Object.defineProperty(proto, name, d);
      else delete proto[name];
    }
  };
}

test('the word form while the words fit with 2 px to spare; else the icon form, each tab named by its word; overflowing, the list scrolls', () => {
  let undo = room(300, 260);
  try {
    mount(h(View));
    assert.equal(dom.document.querySelector('[role="tablist"]')?.getAttribute('data-form'), 'words');
  } finally {
    undo();
  }
  cleanup();
  undo = room(300, 299);
  try {
    mount(h(View));
    const list = dom.document.querySelector('[role="tablist"]')!;
    assert.equal(list.getAttribute('data-form'), 'icons', 'within 2 px of the end of its room');
    assert.equal(tab('design').getAttribute('aria-label'), 'Design', 'the icon form names each tab by its word');
    assert.ok(!list.hasAttribute('data-over'));
  } finally {
    undo();
  }
  cleanup();
  undo = room(60, 299, 104);
  try {
    mount(h(View));
    assert.ok(dom.document.querySelector('[role="tablist"]')?.hasAttribute('data-over'), 'even the icons do not fit: it scrolls, with a fade');
  } finally {
    undo();
  }
  cleanup();
  undo = room(60, 299);
  try {
    mount(h(View, { icons: 'never' }));
    assert.equal(dom.document.querySelector('[role="tablist"]')?.getAttribute('data-form'), 'words');
  } finally {
    undo();
  }
  cleanup();
  mount(h(View, { icons: 'always' }));
  assert.equal(dom.document.querySelector('[role="tablist"]')?.getAttribute('data-form'), 'icons');
});

test('End in a list that scrolls shows the last tab whole and clear of the fade, measured as drawn (the list’s own margin not counted)', () => {
  mount(h(View));
  const list = dom.document.querySelector<HTMLElement>('[role="tablist"]')!;
  Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 200 });
  Object.defineProperty(list, 'clientWidth', { configurable: true, value: 100 });
  list.style.setProperty('--pu-tabs-fade', '16px');
  list.style.marginInlineStart = '-6px';
  let scroll = 0;
  Object.defineProperty(list, 'scrollLeft', { configurable: true, get: () => scroll, set: (v: number) => (scroll = v) });
  // The list stands at 94..194 on the page (its −6 px margin); each tab is 50 wide, after the list's scroll.
  list.getBoundingClientRect = () => ({ left: 94, right: 194, top: 0, bottom: 24, width: 100, height: 24, x: 94, y: 0, toJSON() {} }) as DOMRect;
  const tabs = Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]'));
  tabs.forEach((t, i) => {
    t.getBoundingClientRect = () => ({ left: 94 + i * 50 - scroll, right: 144 + i * 50 - scroll, top: 0, bottom: 24, width: 50, height: 24, x: 94 + i * 50 - scroll, y: 0, toJSON() {} }) as DOMRect;
  });
  act(() => tabs[0]!.focus());
  typeKey(tabs[0]!, 'End');
  // Effects (the third, the last that can be chosen) ends at 244: shown to 194 − 16, so 66 px of scroll.
  assert.equal(scroll, 66);
});

test('a press on a tab cut at the end chooses it before the list moves; focus from the keyboard after it brings a tab in at once', () => {
  const heard: string[] = [];
  mount(h(View, { onChange: (id) => heard.push(id) }));
  const list = dom.document.querySelector<HTMLElement>('[role="tablist"]')!;
  Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 200 });
  Object.defineProperty(list, 'clientWidth', { configurable: true, value: 100 });
  let scroll = 0;
  Object.defineProperty(list, 'scrollLeft', { configurable: true, get: () => scroll, set: (v: number) => (scroll = v) });
  const box = (left: number, width: number) => ({ left, right: left + width, top: 0, bottom: 24, width, height: 24, x: left, y: 0, toJSON() {} }) as DOMRect;
  list.getBoundingClientRect = () => box(0, 100);
  const tabs = Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]'));
  tabs.forEach((t, i) => (t.getBoundingClientRect = () => box(i * 45 - scroll, 45)));
  act(() => void tabs[2]!.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse' })));
  act(() => tabs[2]!.focus());
  assert.equal(scroll, 0, 'still under the pointer');
  act(() => void tabs[2]!.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, detail: 1 })));
  assert.deepEqual([heard, scroll], [['effects'], 35], 'then brought in');
  // A press that ended as a swipe made no click: the next key ends it.
  scroll = 0;
  act(() => void list.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'touch' })));
  act(() => tabs[0]!.focus());
  act(() => void dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, key: 'Tab' })));
  act(() => tabs[2]!.focus());
  assert.equal(scroll, 35);
});

test('⇧ with a wheel turned down scrolls a list that scrolls toward its end, and changes no view', () => {
  const heard: string[] = [];
  mount(h(View, { onChange: (id) => heard.push(id) }));
  const list = dom.document.querySelector<HTMLElement>('[role="tablist"]')!;
  Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 200 });
  Object.defineProperty(list, 'clientWidth', { configurable: true, value: 100 });
  let scroll = 0;
  Object.defineProperty(list, 'scrollLeft', { configurable: true, get: () => scroll, set: (v: number) => (scroll = v) });
  const event = new dom.WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 });
  Object.defineProperty(event, 'shiftKey', { value: true });
  act(() => {
    list.dispatchEvent(event);
  });
  assert.equal(scroll, 40);
  assert.ok(event.defaultPrevented, 'the page does not scroll with it');
  assert.deepEqual(heard, []);
});

test('the fade goes at the end: data-end is set when the list cannot scroll or stands at its end, either way, and not before', () => {
  mount(h(View));
  const list = dom.document.querySelector<HTMLElement>('[role="tablist"]')!;
  assert.ok(list.hasAttribute('data-end'), 'nothing to scroll: no fade');
  Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 200 });
  Object.defineProperty(list, 'clientWidth', { configurable: true, value: 100 });
  let scroll = 0;
  Object.defineProperty(list, 'scrollLeft', { configurable: true, get: () => scroll, set: (v: number) => (scroll = v) });
  const scrolled = (to: number): void => {
    scroll = to;
    act(() => {
      list.dispatchEvent(new dom.Event('scroll'));
    });
  };
  scrolled(0);
  assert.ok(!list.hasAttribute('data-end'), 'at the start of a list that scrolls: the fade shows');
  scrolled(98);
  assert.ok(!list.hasAttribute('data-end'), 'two pixels short');
  scrolled(99.5);
  assert.ok(list.hasAttribute('data-end'), 'at its end: the fade goes');
  scrolled(40);
  assert.ok(!list.hasAttribute('data-end'), 'back from the end');
  // Right to left, the scroll runs below 0 toward the end.
  scrolled(-100);
  assert.ok(list.hasAttribute('data-end'));
});

test('the list that holds the long press keeps a held finger from selecting its words or showing the callout', async () => {
  // A long press is heard on the list (.pu-tabs), so the list itself carries what the long press asks of its element;
  // each tab carrying it was not enough (the press hook reads the element it is on).
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../styles/components/tabs.css', import.meta.url), 'utf8');
  const root = /\n  \.pu-tabs \{\n([\s\S]*?)\n  \}\n/.exec(css)?.[1] ?? '';
  const own = root.split('\n').filter((line) => /^ {4}[a-z-]/.test(line)).join('\n');
  assert.match(own, /^ {4}user-select: none;$/m);
  assert.match(own, /^ {4}-webkit-touch-callout: none;$/m);
});

test('what a count is of is said in its own words, in the tab’s name and in its tooltip; the badge stays the number', async () => {
  const effects = (more: Partial<Tab>): Tab => ({ id: 'effects', label: 'Effects', keys: '⌥ 3', count: 3, ...more });
  const tip = () => [...dom.document.querySelectorAll('[role="tooltip"] .pu-tooltip__more')].map((el) => el.textContent);
  mock.timers.enable({ apis: ['setTimeout'] });
  // Without words, and with empty ones, the number alone.
  for (const [more, says] of [[{ countLabel: '3 effects' }, '3 effects'], [{}, '3'], [{ countLabel: '' }, '3'], [{ count: '1,000', countLabel: '1,000 effects' }, '1,000 effects']] as const) {
    const m = mount(h(Tabs, { label: 'Views', tabs: [{ id: 'design', label: 'Design' }, effects(more)], defaultValue: 'design' }));
    const tab$ = m.find('[data-tab="effects"]')!;
    assert.equal(tab$.getAttribute('aria-label'), `Effects, ${says}`);
    assert.equal(tab$.querySelector('.pu-tabs__count')!.textContent, String('count' in more ? more.count : 3));
    await act(async () => void tab$.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })));
    await act(async () => mock.timers.tick(450));
    assert.deepEqual(tip(), [says]);
    m.unmount();
  }
  mock.timers.reset();
  // Words for a count that is not there say nothing.
  const none = mount(h(Tabs, { label: 'Views', tabs: [{ id: 'a', label: 'All', countLabel: '3 effects' }], defaultValue: 'a' }));
  assert.deepEqual([none.find('[role="tab"]')!.getAttribute('aria-label'), none.find('.pu-tabs__count')], [null, null]);
});

test('a count already written for its reader is shown and said as it is', () => {
  const m = mount(h(Tabs, { label: 'Views', tabs: [{ id: 'all', label: 'All', count: '1,000' }], value: 'all' }));
  assert.deepEqual([m.find('.pu-tabs__count')!.textContent, m.find('[role="tab"]')!.getAttribute('aria-label')], ['1,000', 'All, 1,000']);
});
