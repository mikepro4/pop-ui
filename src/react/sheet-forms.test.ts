// The phone forms of Menu and Popover: under the touch scope a menu is a sheet of lines (a tap runs a line once and
// closes, focus given back before it runs; a submenu a page with Back; Esc and the system's Back go back a page, then
// close; ⇥ closes as at a desk; a tick line stays; a line's reason shown whole; no keys), a menu opened by a hold keeps its sheet through the
// finger's lift, a menu opened from inside a sheet gives focus back inside it; a popover is a sheet (its title in the
// head, modal or not, focus that never raises the keyboard by itself, a press outside); the server's markup and the
// first render in the browser agree; nothing stays in the body or the window after many opens.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount, press, typeKey, wait, watchListeners } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useRef, useState, type ReactNode } from 'react';
import { layersOpen } from './layers.ts';
import { ColourPicker } from './colour-picker.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { Popover } from './popover.ts';
import { CLOSE_MS, Sheet } from './sheet.ts';
import type { Commit } from './types.ts';
import { ValueRow } from './value-row.ts';

afterEach(cleanup);

const touch = (...children: ReactNode[]) => h('div', { 'data-density': 'touch', id: 'page' }, ...children);
const sheet = () => dom.document.querySelector<HTMLElement>('.pu-sheet:not([data-closing])');
const lines = () => Array.from(sheet()?.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]') ?? []);
const line = (id: string) => sheet()?.querySelector<HTMLElement>(`[data-pu-line="${id}"]`) ?? null;
const title = () => sheet()?.querySelector('.pu-sheet__title')?.textContent ?? null;
const active = () => dom.document.activeElement as HTMLElement | null;
const tap = (el: Element) => press(el, { pointerType: 'touch' });

function Lines(props: { log: string[]; seen?: (HTMLElement | null)[] }): MenuEntry[] {
  const { log, seen } = props;
  return [
    { id: 'reset', label: 'Reset to default', keys: '⌘ R', onSelect: () => {
      seen?.push(active());
      log.push('reset');
    } },
    { id: 'more', label: 'Align', items: [
      { id: 'left', label: 'Left', onSelect: () => log.push('left') },
      { id: 'deeper', label: 'Spacing', items: [{ id: 'tight', label: 'Tight', onSelect: () => log.push('tight') }] },
    ] },
    { id: 'snap', label: 'Snap', checked: true, onSelect: () => log.push('snap') },
    { id: 'paste', label: 'Paste', disabled: 'Nothing copied yet', onSelect: () => log.push('paste') },
    { type: 'separator' },
    { id: 'delete', label: 'Delete', danger: true, onSelect: () => log.push('delete') },
  ];
}

function withTrigger(log: string[], more: Record<string, unknown> = {}, seen?: (HTMLElement | null)[]) {
  return mount(
    touch(
      h(Menu, {
        label: 'Glow',
        items: Lines({ log, ...(seen ? { seen } : {}) }),
        trigger: h('button', { type: 'button', id: 'trigger' }, 'More'),
        ...more,
      }),
    ),
  );
}

test('under the touch scope a menu is a modal sheet of lines titled by its label, never its desk panel; its keys are not drawn', () => {
  const log: string[] = [];
  const m = withTrigger(log);
  tap(m.find('#trigger')!);
  assert.ok(sheet(), 'a sheet');
  assert.equal(sheet()!.getAttribute('role'), 'dialog');
  assert.equal(sheet()!.getAttribute('aria-modal'), 'true');
  assert.equal(title(), 'Glow');
  assert.ok(dom.document.querySelector('.pu-menu') === null, 'no desk panel');
  assert.deepEqual(lines().map((l) => l.querySelector('.pu-sheetmenu__word')!.textContent), ['Reset to default', 'Align', 'Snap', 'Paste', 'Delete']);
  assert.ok(sheet()!.querySelector('.pu-menu__keys, .pu-key-tile') === null, 'no keys');
  assert.equal(line('reset')!.getAttribute('aria-keyshortcuts'), 'Control+R', 'still said');
  assert.equal(line('delete')!.getAttribute('data-danger'), 'true');
  assert.equal(line('snap')!.getAttribute('aria-checked'), 'true');
  assert.equal(line('snap')!.getAttribute('role'), 'menuitemcheckbox', 'a tick line is a checkbox line, as at a desk');
  assert.equal(line('reset')!.getAttribute('role'), 'menuitem');
  assert.ok(line('snap')!.querySelector('.pu-sheetmenu__mark .pu-glyph'), 'its tick');
  assert.ok(line('more')!.querySelector('.pu-sheetmenu__mark--sub'), 'a chevron');
  // A tap is a press: focus on the lines (the menu itself), as at a desk.
  assert.equal(active()?.getAttribute('role'), 'menu');
  assert.equal(m.find('#trigger')!.getAttribute('aria-expanded'), 'true');
});

test('a disabled line shows its reason whole under its word and says it as its description; a tap runs nothing and keeps the sheet', () => {
  const log: string[] = [];
  const m = withTrigger(log);
  tap(m.find('#trigger')!);
  const paste = line('paste')!;
  const why = paste.querySelector('.pu-sheetmenu__why')!;
  assert.equal(why.textContent, 'Nothing copied yet');
  // Under the word, in one column with it: never at the line's end, where it was cut at a phone's width.
  const text = why.parentElement!;
  assert.ok(text.classList.contains('pu-sheetmenu__text'), 'in the word’s column');
  assert.equal(text.firstElementChild?.className, 'pu-sheetmenu__word');
  assert.equal(text.firstElementChild?.textContent, 'Paste');
  assert.ok(line('reset')!.querySelector('.pu-sheetmenu__text') === null, 'a line with no reason is its word alone');
  assert.equal(paste.getAttribute('aria-describedby'), why.id);
  assert.equal(paste.getAttribute('aria-disabled'), 'true');
  tap(paste);
  assert.deepEqual(log, []);
  assert.ok(sheet());
  same(active(), paste, 'in hand, so its reason is heard');
});

test('a tap on a line closes the sheet, gives focus back to the trigger, then runs the line once; the owner hears closed after the slide', async () => {
  const log: string[] = [];
  const seen: (HTMLElement | null)[] = [];
  const told: boolean[] = [];
  const m = withTrigger(log, { onOpenChange: (o: boolean) => told.push(o) }, seen);
  tap(m.find('#trigger')!);
  tap(line('reset')!);
  assert.deepEqual(log, ['reset'], 'once');
  same(seen[0], m.find('#trigger'), 'focus was back on the trigger as it ran');
  assert.equal(layersOpen(dom.document), 0, 'off the stack at once');
  assert.ok(sheet() === null, 'going down');
  assert.deepEqual(told, [true]);
  // While it slides away the trigger says closed already, and names nothing.
  const trigger = m.find('#trigger')!;
  assert.equal(trigger.getAttribute('aria-expanded'), 'false', 'not expanded during the slide');
  assert.equal(trigger.getAttribute('data-state'), 'closed');
  assert.equal(trigger.getAttribute('aria-controls'), null);
  await wait(CLOSE_MS + 40);
  assert.deepEqual(told, [true, false]);
  assert.ok(dom.document.querySelector('.pu-sheet') === null, 'gone after its slide');
  assert.equal(m.find('#trigger')!.getAttribute('aria-expanded'), 'false');
});

test('a tick line flips and the sheet stays', () => {
  function Ticks() {
    const [on, setOn] = useState(false);
    return touch(h(Menu, { label: 'View', trigger: h('button', { type: 'button', id: 'trigger' }, 'View'), items: [{ id: 'grid', label: 'Grid', checked: on, onSelect: () => setOn((v) => !v) }] }));
  }
  const m = mount(h(Ticks));
  tap(m.find('#trigger')!);
  tap(line('grid')!);
  assert.ok(sheet());
  assert.equal(line('grid')!.getAttribute('aria-checked'), 'true');
  tap(line('grid')!);
  assert.equal(line('grid')!.getAttribute('aria-checked'), 'false');
});

test('a submenu is a page titled by its line with Back; Esc goes back a page to that line, then closes and gives focus back', () => {
  const log: string[] = [];
  const m = withTrigger(log);
  tap(m.find('#trigger')!);
  tap(line('more')!);
  assert.equal(title(), 'Align', 'the title says where you are');
  assert.ok(sheet()!.querySelector('.pu-sheet__back'), 'a way back');
  assert.deepEqual(lines().map((l) => l.getAttribute('data-pu-line')), ['left', 'deeper']);
  assert.equal(active()?.getAttribute('aria-label'), 'Align', 'by a finger: focus on the page’s lines, none filled');
  assert.ok(sheet()!.querySelector('[data-active]') === null);
  tap(line('deeper')!);
  assert.equal(title(), 'Spacing');
  typeKey(active()!, 'Escape');
  assert.equal(title(), 'Align', 'Esc: one page back');
  same(active(), line('deeper'), 'to the line that opened it');
  act(() => sheet()!.querySelector<HTMLElement>('.pu-sheet__back')!.click());
  assert.equal(title(), 'Glow');
  same(active(), line('more'));
  typeKey(active()!, 'Escape');
  assert.ok(sheet() === null, 'closed from the first page');
  same(active(), m.find('#trigger'));
  assert.deepEqual(log, []);
});

test('in strict mode a page that comes back still gives focus to the line that opened the page above it; a page pushed afresh starts at its first line', () => {
  const log: string[] = [];
  const m = mount(h(StrictMode, null, touch(h(Menu, { label: 'Glow', items: Lines({ log }), trigger: h('button', { type: 'button', id: 'trigger' }, 'More') }))));
  tap(m.find('#trigger')!);
  tap(line('more')!);
  tap(line('deeper')!);
  typeKey(active()!, 'Escape');
  assert.equal(title(), 'Align');
  same(active(), line('deeper'), 'the line that opened the page');
  typeKey(active()!, 'Escape');
  same(active(), line('more'));
  typeKey(active()!, 'Enter');
  same(active(), line('left'), 'pushed afresh from the keyboard: its first line');
});

test('the keys of a connected keyboard: ↓ ↑ Home End, → opens the page, ← comes back, ↵ runs, letters jump', () => {
  const log: string[] = [];
  const m = withTrigger(log);
  const trigger = m.find<HTMLButtonElement>('#trigger')!;
  act(() => trigger.focus());
  // ↵ on a button is a click with no detail: focus on the first line.
  act(() => void trigger.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })));
  same(active(), line('reset'));
  typeKey(active()!, 'ArrowDown');
  same(active(), line('more'));
  typeKey(active()!, 'ArrowRight');
  assert.equal(title(), 'Align');
  same(active(), line('left'), 'from the keyboard: the page’s first line in hand');
  typeKey(active()!, 'ArrowLeft');
  assert.equal(title(), 'Glow');
  typeKey(active()!, 'End');
  same(active(), line('delete'), 'the disabled line is skipped');
  typeKey(active()!, 'Home');
  typeKey(active()!, 's');
  same(active(), line('snap'));
  typeKey(active()!, 'ArrowDown');
  same(active(), line('delete'));
  typeKey(active()!, 'Enter');
  assert.deepEqual(log, ['delete']);
  same(active(), trigger);
});

/** ⇥ or ⇧ ⇥ as the browser sends it: a keydown that may be cancelled, said whether it was. */
function tab(el: Element, shift = false): boolean {
  const event = new dom.KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true });
  act(() => void el.dispatchEvent(event));
  return event.defaultPrevented;
}

test('⇥ and ⇧ ⇥ close the sheet of lines as at a desk: focus back on the trigger at once, and the browser’s own move goes on from there', () => {
  for (const shift of [false, true]) {
    const log: string[] = [];
    const told: boolean[] = [];
    const m = withTrigger(log, { onOpenChange: (o: boolean) => told.push(o) });
    const trigger = m.find('#trigger')!;
    // From the lines (opened by a tap), from a line in hand, and from a page.
    for (const from of ['list', 'line', 'page'] as const) {
      tap(trigger);
      if (from === 'line') typeKey(active()!, 'ArrowDown');
      if (from === 'page') tap(line('more')!);
      assert.ok(sheet()!.contains(active()), `${from}: focus in the sheet`);
      const prevented = tab(active()!, shift);
      assert.ok(sheet() === null, `${from}: closed`);
      same(active(), trigger, `${from}: focus back on the trigger before the browser moves it on`);
      assert.equal(prevented, false, `${from}: the browser’s ⇥ is left to move on (the sheet does not hold it)`);
      assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    }
    assert.deepEqual(log, [], 'nothing ran');
    m.unmount();
  }
});

test('⇥ in a menu opened over a sheet that holds focus goes round inside that sheet, never out of it', () => {
  const log: string[] = [];
  const m = mount(
    touch(
      h(Sheet, {
        modal: true,
        detents: ['fit'],
        defaultDetent: 'fit',
        title: 'Outer',
        children: [
          h('button', { key: 'a', type: 'button', id: 'first-in' }, 'First'),
          // The menu's trigger is the outer sheet's last control.
          h(Menu, { key: 'm', label: 'Glow', items: Lines({ log }), trigger: h('button', { type: 'button', id: 'trigger' }, 'More') }),
        ],
      }),
    ),
  );
  const outer = m.find<HTMLElement>('.pu-sheet')!;
  const trigger = m.find('#trigger')!;
  tap(trigger);
  assert.ok(!outer.contains(active()), 'focus in the menu’s sheet, over the outer one');
  const prevented = tab(active()!);
  assert.ok(prevented, 'the browser’s ⇥ would leave the page: taken');
  const first = Array.from(outer.querySelectorAll<HTMLElement>('button, [tabindex="0"]')).find((el) => !el.closest('[inert]'))!;
  same(active(), first, 'round to the outer sheet’s first control');
  assert.ok(outer.contains(active()));
});

test('right to left, the arrows mirror: ← opens a line’s page and → comes back', () => {
  const log: string[] = [];
  const m = mount(h('div', { dir: 'rtl' }, touch(h(Menu, { label: 'Glow', items: Lines({ log }), trigger: h('button', { type: 'button', id: 'trigger' }, 'More') }))));
  const trigger = m.find<HTMLButtonElement>('#trigger')!;
  act(() => trigger.focus());
  act(() => void trigger.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })));
  typeKey(active()!, 'ArrowDown');
  same(active(), line('more'));
  typeKey(active()!, 'ArrowRight');
  assert.equal(title(), 'Glow', '→ is backward here: no page opens');
  typeKey(active()!, 'ArrowLeft');
  assert.equal(title(), 'Align', '← opens the page');
  typeKey(active()!, 'ArrowLeft');
  assert.equal(title(), 'Align', '← does not go back');
  typeKey(active()!, 'ArrowRight');
  assert.equal(title(), 'Glow', '→ comes back');
  same(active(), line('more'));
});

test('a scroll behind the sheet of lines or a change of the window’s size leaves it open', () => {
  const log: string[] = [];
  const m = withTrigger(log);
  tap(m.find('#trigger')!);
  act(() => void dom.document.dispatchEvent(new dom.Event('scroll', { bubbles: true })));
  act(() => void m.find('#page')!.dispatchEvent(new dom.Event('scroll', { bubbles: false })));
  act(() => void dom.dispatchEvent(new dom.Event('resize')));
  assert.ok(sheet(), 'still open');
  assert.equal(m.find('#trigger')!.getAttribute('aria-expanded'), 'true');
});

// ----------------------------------------------------------------------------------------- the system's Back

class FakeWatcher {
  static made: FakeWatcher[] = [];
  onclose: (() => void) | null = null;
  destroyed = false;
  constructor() {
    FakeWatcher.made.push(this);
  }
  destroy() {
    this.destroyed = true;
  }
}

test('the system’s Back (a close watcher) goes back a page and listens again; on the first page it closes', async () => {
  FakeWatcher.made = [];
  (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher = FakeWatcher;
  try {
    const log: string[] = [];
    const m = withTrigger(log);
    tap(m.find('#trigger')!);
    tap(line('more')!);
    assert.equal(FakeWatcher.made.length, 1);
    act(() => FakeWatcher.made[0]!.onclose?.());
    assert.equal(title(), 'Glow', 'one page back');
    assert.ok(sheet(), 'still open');
    const live = FakeWatcher.made.filter((w) => !w.destroyed);
    assert.equal(live.length, 1, 'a new watcher for the next Back');
    act(() => live[0]!.onclose?.());
    assert.ok(sheet() === null, 'closed');
    same(active(), m.find('#trigger'));
    await wait(CLOSE_MS + 20);
    assert.ok(FakeWatcher.made.every((w) => w.destroyed), 'none left');
  } finally {
    delete (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher;
  }
});

/** A history of its own: push, replace and back move along a list of copies of what they are given, as a browser keeps
 *  them, and Back as a person presses it. */
function ownHistory() {
  const hist = dom.history;
  const kept = { push: hist.pushState, replace: hist.replaceState, back: hist.back, state: Object.getOwnPropertyDescriptor(hist, 'state') };
  const url = 'http://localhost/menus';
  kept.replace.call(hist, null, '', url);
  const list: { state: unknown }[] = [{ state: { app: 'here' } }];
  let at = 0;
  Object.defineProperty(hist, 'state', { configurable: true, get: () => list[at]?.state ?? null });
  hist.pushState = (state: unknown) => {
    list.splice(at + 1, list.length, { state: structuredClone(state) });
    at += 1;
  };
  hist.replaceState = (state: unknown) => {
    list[at] = { state: structuredClone(state) };
  };
  const step = () => {
    at = Math.max(0, at - 1);
    dom.dispatchEvent(new dom.PopStateEvent('popstate', { state: list[at]!.state as object | null }));
  };
  hist.back = () => void setTimeout(step, 10);
  return {
    get at() {
      return at;
    },
    get state() {
      return list[at]?.state;
    },
    pressBack: () => act(() => step()),
    restore: () => {
      hist.pushState = kept.push;
      hist.replaceState = kept.replace;
      hist.back = kept.back;
      if (kept.state) Object.defineProperty(hist, 'state', kept.state);
      else delete (hist as unknown as { state?: unknown }).state;
    },
  };
}

test('without a close watcher, Back through the one step of history goes back a page, then closes; the page’s history is left as it was', async () => {
  delete (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher;
  await wait(1100);
  const hist = ownHistory();
  try {
    const log: string[] = [];
    const m = withTrigger(log);
    tap(m.find('#trigger')!);
    assert.equal(hist.at, 1, 'one step');
    tap(line('more')!);
    hist.pressBack();
    assert.equal(title(), 'Glow', 'a page back');
    assert.ok(sheet());
    assert.equal(hist.at, 1, 'the step taken again');
    hist.pressBack();
    assert.ok(sheet() === null, 'closed');
    assert.equal(hist.at, 0);
    assert.deepEqual(hist.state, { app: 'here' }, 'the app’s entry as it was');
    same(active(), m.find('#trigger'));
    m.unmount();
    await wait(60);
    assert.equal(hist.at, 0, 'nothing more taken back');
  } finally {
    hist.restore();
  }
});

/** Two pickers, each opened from its button and told of nothing about the other. */
function Picker({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement | null>(null);
  return h('div', null, h('button', { id, ref: anchor, onClick: () => setOpen(true) }), h(ColourPicker, { label: id, anchor, open, onOpenChange: setOpen, value: { value: '#3cb4c8' }, onCommit() {} }));
}
const Pickers = () => h('div', null, h(Picker, { id: 'picker1' }), h(Picker, { id: 'picker2' }));
/** A press on a button, which gives it the keyboard as a browser does. */
const pressOn = (id: string): void => {
  const el = dom.document.querySelector<HTMLElement>(id)!;
  act(() => el.focus());
  tap(el);
};
/** Until the page's own timers have done it, however slowly they run. */
async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 400 && !done(); i += 1) await wait(5);
}

test('a sheet that stays takes the system’s Back, by a close watcher and by the step of history; what stands above it first', async () => {
  // The number pad of a dial in the picker is a modal sheet over it: its Back is its own, the next the picker's.
  const openPad = async () => {
    pressOn('#picker1');
    tap(dom.document.querySelector('.pu-dial__figure')!);
    await until(() => dom.document.querySelector('.pu-pad') !== null);
    assert.equal(dom.document.querySelectorAll('.pu-sheet:not([data-closing])').length, 2);
  };
  const above = () => [dom.document.querySelector('.pu-sheet:not([data-closing]) .pu-pad') !== null, dom.document.querySelector('.pu-sheet:not([data-closing]) .pu-colourpicker') !== null];
  FakeWatcher.made = [];
  (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher = FakeWatcher;
  const live = () => FakeWatcher.made.filter((w) => !w.destroyed);
  try {
    const m = mount(touch(h(Pickers)));
    await openPad();
    assert.equal(live().length, 2);
    act(() => live().at(-1)!.onclose?.());
    assert.deepEqual(above(), [false, true]);
    act(() => live().at(-1)!.onclose?.());
    assert.deepEqual(above(), [false, false]);
    same(active(), m.find('#picker1'));
    assert.equal(live().length, 0);
    m.unmount();
  } finally {
    delete (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher;
  }
  const hist = ownHistory();
  try {
    const m = mount(touch(h(Pickers)));
    await openPad();
    assert.equal(hist.at, 1, 'one step for both');
    hist.pressBack();
    assert.deepEqual([above(), hist.at], [[false, true], 1]);
    hist.pressBack();
    assert.deepEqual([above(), hist.at], [[false, false], 0]);
    same(active(), m.find('#picker1'));
  } finally {
    hist.restore();
  }
});

test('a second picker that closes the first leaves one step for Back, and closed by hand it takes that step away', async () => {
  const hist = ownHistory();
  try {
    const m = mount(touch(h(Pickers)));
    const open = () => [1, 2].map((n) => m.find(`#picker${n}`)!.getAttribute('data-state'));
    pressOn('#picker1');
    pressOn('#picker2');
    assert.deepEqual([open(), hist.at], [['closed', 'open'], 1]);
    await wait(30);
    assert.equal(hist.at, 1, 'the first took none with it');
    hist.pressBack();
    assert.deepEqual([open(), hist.at], [['closed', 'closed'], 0], 'and left none behind');
    pressOn('#picker1');
    pressOn('#picker2');
    typeKey(active()!, 'Escape');
    assert.deepEqual(open(), ['closed', 'closed']);
    await until(() => hist.at === 0);
    assert.deepEqual([hist.at, hist.state], [0, { app: 'here' }]);
  } finally {
    hist.restore();
  }
});

test('a sheet neither modal nor staying leaves Back to the page', () => {
  FakeWatcher.made = [];
  const hist = ownHistory();
  try {
    const m = mount(touch(h(Popover, { label: 'Settings', trigger: h('button', { id: 'plain' }), children: h('button') }), h(Sheet, { defaultDetent: 'half', title: 'Panel', children: 'x' })));
    tap(m.find('#plain')!);
    assert.equal(dom.document.querySelectorAll('.pu-sheet:not([data-closing])').length, 2);
    assert.equal(hist.at, 0);
    (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher = FakeWatcher;
    tap(m.find('#plain')!);
    tap(m.find('#plain')!);
    assert.equal(FakeWatcher.made.length, 0);
  } finally {
    delete (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher;
    hist.restore();
  }
});

// ----------------------------------------------------------------------------------------- a hold on a row

const glow = (onCommit: (c: Commit<number>) => void = () => {}) => h(ValueRow, { label: 'Glow', value: 0.5, min: 0, max: 1, step: 0.01, resetValue: 0, onCommit });

async function holdOn(el: Element, id = 31) {
  await act(async () => pointer(el, 'pointerdown', 20, { pointerType: 'touch', pointerId: id }));
  await wait(480);
}

test('a hold on a row opens ONE sheet of its lines, focus in it; the lift is cancelled, and the sheet stays', async () => {
  const m = mount(touch(glow()));
  const name = m.find('.pu-value-row__name')!;
  await holdOn(name);
  assert.equal(dom.document.querySelectorAll('.pu-sheet').length, 1, 'one sheet');
  assert.equal(title(), 'Glow', 'headed by the name of the thing');
  assert.ok(lines().length >= 3);
  assert.ok(sheet()!.contains(active()), 'focus in it');
  await act(async () => pointer(name, 'pointerup', 20, { pointerType: 'touch', pointerId: 31 }));
  const lift = new dom.Event('touchend', { bubbles: true, cancelable: true });
  await act(async () => void name.dispatchEvent(lift));
  assert.equal(lift.defaultPrevented, true);
  assert.ok(sheet(), 'still open');
  assert.ok(sheet()!.contains(active()));
});

test('where the lift cannot be cancelled, its click on the scrim is stopped: the sheet stays and focus goes back into it', async () => {
  const m = mount(touch(glow()));
  const name = m.find('.pu-value-row__name')!;
  await holdOn(name, 32);
  await act(async () => pointer(name, 'pointerup', 20, { pointerType: 'touch', pointerId: 32 }));
  await act(async () => void name.dispatchEvent(new dom.Event('touchend', { bubbles: true, cancelable: false })));
  await wait(100); // past the long press's own swallow of the next click
  const scrim = dom.document.querySelector<HTMLElement>('.pu-sheet__scrim')!;
  await act(async () => {
    scrim.dispatchEvent(new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    active()?.blur();
  });
  const click = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
  await act(async () => void scrim.dispatchEvent(click));
  assert.equal(click.defaultPrevented, true, 'the lift’s click is stopped');
  assert.ok(sheet(), 'the sheet stays');
  assert.ok(sheet()!.contains(active()), 'focus back in it');
  // The next tap is the person's own: the scrim closes.
  await act(async () => void scrim.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
  assert.ok(sheet() === null);
});

test('a lift that is cancelled arms nothing: the next click is the person’s own', async () => {
  const m = mount(touch(glow()));
  const name = m.find('.pu-value-row__name')!;
  await holdOn(name, 37);
  await act(async () => pointer(name, 'pointerup', 20, { pointerType: 'touch', pointerId: 37 }));
  const lift = new dom.Event('touchend', { bubbles: true, cancelable: true });
  await act(async () => void name.dispatchEvent(lift));
  assert.equal(lift.defaultPrevented, true, 'cancelled: no click will follow');
  await wait(100); // past the long press's own swallow of the next click
  const click = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
  await act(async () => void dom.document.querySelector('.pu-sheet__scrim')!.dispatchEvent(click));
  assert.equal(click.defaultPrevented, false, 'not stopped');
  assert.ok(sheet() === null, 'a tap on the scrim closes it');
});

test('where the lift cannot be cancelled, a new press takes the guard off: its click is the person’s own', async () => {
  const m = mount(touch(glow()));
  const name = m.find('.pu-value-row__name')!;
  await holdOn(name, 38);
  await act(async () => pointer(name, 'pointerup', 20, { pointerType: 'touch', pointerId: 38 }));
  await act(async () => void name.dispatchEvent(new dom.Event('touchend', { bubbles: true, cancelable: false })));
  await wait(100);
  // A browser that makes no click after a hold: the next thing is a new press, on the scrim.
  const scrim = dom.document.querySelector<HTMLElement>('.pu-sheet__scrim')!;
  await act(async () => void scrim.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 39, button: 0, buttons: 1 })));
  const click = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
  await act(async () => void scrim.dispatchEvent(click));
  assert.equal(click.defaultPrevented, false, 'its click is not stopped');
  assert.ok(sheet() === null, 'the tap on the scrim closes the sheet');
});

test('the dial’s menu opened from inside its sheet: a sheet over a sheet, Esc one at a time, focus back in order', async () => {
  let commits = 0;
  const m = mount(touch(glow(() => (commits += 1))));
  tap(m.find('.pu-value-row__name')!);
  const dial = sheet()!;
  const inDial = active();
  assert.ok(dial.contains(inDial), 'focus in the dial’s sheet');
  const figure = dial.querySelector('.pu-dial__figure')!;
  await holdOn(figure, 33);
  await act(async () => pointer(figure, 'pointerup', 20, { pointerType: 'touch', pointerId: 33 }));
  const sheets = Array.from(dom.document.querySelectorAll<HTMLElement>('.pu-sheet'));
  assert.equal(sheets.length, 2, 'the menu’s sheet over the dial’s');
  const menuSheet = sheets.find((s) => s.querySelector('[role="menu"]'))!;
  assert.ok(Number(menuSheet.closest<HTMLElement>('.pu-sheet-layer')!.style.getPropertyValue('--pu-layer')) > Number(dial.closest<HTMLElement>('.pu-sheet-layer')!.style.getPropertyValue('--pu-layer')), 'above it');
  assert.ok(dial.closest('[inert]'), 'the dial’s sheet is under it');
  assert.ok(menuSheet.contains(active()));
  typeKey(active()!, 'Escape');
  assert.ok(dial.isConnected && !dial.closest('[inert]'), 'the dial’s sheet is live again');
  same(active(), inDial, 'focus where it was in the dial’s sheet');
  typeKey(active()!, 'Escape');
  assert.ok(sheet() === null, 'then the dial’s');
  assert.equal(commits, 0);
});

// ----------------------------------------------------------------------------------------------- the popover

function popover(props: Record<string, unknown>, body: ReactNode) {
  return mount(touch(h(Popover, { label: 'Key at 0.90 s', trigger: h('button', { type: 'button', id: 'trigger' }, '0.90 s'), ...props, children: body }), h('button', { type: 'button', id: 'after' }, 'after')));
}

test('a popover is a sheet fitted to its content, titled by its label; its first control takes focus unless it would raise the keyboard', () => {
  const m = popover({}, [h('input', { key: 'f', id: 'field' }), h('button', { key: 'b', id: 'ok', type: 'button' }, 'OK')]);
  tap(m.find('#trigger')!);
  assert.ok(sheet());
  assert.ok(dom.document.querySelector('.pu-popover') === null, 'no desk surface');
  assert.equal(title(), 'Key at 0.90 s');
  assert.equal(sheet()!.getAttribute('role'), 'region', 'not modal: a region');
  assert.equal(sheet()!.getAttribute('data-detent'), 'fit');
  assert.ok(active()?.classList.contains('pu-sheet__title'), 'the title, not the field: no keyboard');
  m.unmount();
  const n = popover({}, [h('button', { key: 'b', id: 'ok', type: 'button' }, 'OK'), h('input', { key: 'f', id: 'field' })]);
  tap(n.find('#trigger')!);
  same(active(), n.find('#ok'), 'a first control that is not a field');
});

test('a popover’s field given as initialFocus takes it: the consumer asked for the keyboard', () => {
  function Asked() {
    const field = useRef<HTMLInputElement | null>(null);
    return touch(h(Popover, { label: 'Name', initialFocus: field, trigger: h('button', { type: 'button', id: 'trigger' }, 'Name'), children: h('input', { ref: field, id: 'field' }) }));
  }
  const m = mount(h(Asked));
  tap(m.find('#trigger')!);
  same(active(), m.find('#field'));
});

test('a popover’s sheet: Esc closes it after a field used its own, and focus goes back to the trigger', () => {
  const m = popover({}, [
    h('input', {
      key: 'f',
      id: 'field',
      defaultValue: 'typed',
      onKeyDown: (e: { key: string; preventDefault(): void; currentTarget: HTMLInputElement }) => {
        if (e.key === 'Escape' && e.currentTarget.value !== '') {
          e.preventDefault();
          e.currentTarget.value = '';
        }
      },
    }),
  ]);
  tap(m.find('#trigger')!);
  act(() => m.find<HTMLInputElement>('#field')!.focus());
  typeKey(m.find('#field')!, 'Escape');
  assert.ok(sheet(), 'the field used the first Esc');
  typeKey(m.find('#field')!, 'Escape');
  assert.ok(sheet() === null);
  same(active(), m.find('#trigger'));
});

test('not modal: a press outside closes it and leaves focus where it went; a press on the trigger closes it once', () => {
  const m = popover({}, h('button', { id: 'ok', type: 'button' }, 'OK'));
  tap(m.find('#trigger')!);
  const after = m.find<HTMLButtonElement>('#after')!;
  act(() => {
    after.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 2, button: 0, buttons: 1 }));
    after.focus();
  });
  assert.ok(sheet() === null);
  same(active(), after, 'focus stays where the press put it');
  tap(m.find('#trigger')!);
  assert.ok(sheet());
  tap(m.find('#trigger')!);
  assert.ok(sheet() === null, 'the trigger toggles it closed');
});

test('not modal, one that stays, in any form or as this sheet: a press outside leaves it open; its Done closes it', () => {
  for (const stays of [true, 'sheet'] as const) {
    const m = popover({ stays }, h('button', { id: 'ok', type: 'button' }, 'OK'));
    tap(m.find('#trigger')!);
    tap(m.find('#after')!);
    assert.ok(sheet() !== null, `${stays}`);
    tap(sheet()!.querySelector('.pu-sheet__done')!);
    assert.ok(sheet() === null, `${stays}`);
    m.unmount();
  }
});

test('not modal: a press outside on what takes no focus closes it and gives focus to nothing', () => {
  const m = mount(touch(h(Popover, { label: 'Key', trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('button', { type: 'button', id: 'ok' }, 'OK') }), h('p', { id: 'words' }, 'words')));
  tap(m.find('#trigger')!);
  same(active(), m.find('#ok'));
  // The press is heard before the browser moves focus for it: the popover closes then, and gives nothing back.
  act(() => void m.find('#words')!.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 2, button: 0, buttons: 1 })));
  assert.ok(sheet() === null);
  assert.ok(active() !== m.find('#trigger'), 'not put back on the trigger');
});

test('not modal, closed by its owner a moment after a press outside: a keyboard the press left in it goes back to the trigger, one it put elsewhere stays', async () => {
  let owner = (_open: boolean): void => {};
  function Late() {
    const [open, setOpen] = useState(false);
    owner = setOpen;
    return touch(
      h(Popover, { label: 'Key', open, onOpenChange: (o) => o && setOpen(o), trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('button', { type: 'button', id: 'ok' }, 'OK') }),
      h('button', { type: 'button', id: 'after' }, 'after'),
    );
  }
  const m = mount(h(Late));
  for (const elsewhere of [false, true]) {
    tap(m.find('#trigger')!);
    same(active(), m.find('#ok'));
    tap(m.find('#after')!);
    if (elsewhere) act(() => m.find('#after')!.focus());
    await wait(0);
    assert.ok(sheet(), 'its owner has not closed it yet');
    act(() => owner(false));
    assert.ok(sheet() === null);
    same(active(), m.find(elsewhere ? '#after' : '#trigger'));
  }
});

test('a sheet opened inside a popover’s sheet keeps its own rules: the dial gives focus back to its row inside the popover', () => {
  const m = mount(touch(h(Popover, { label: 'Light', trigger: h('button', { type: 'button', id: 'trigger' }, 'Light'), children: glow() })));
  tap(m.find('#trigger')!);
  const outer = sheet()!;
  tap(outer.querySelector('.pu-value-row__name')!);
  const readout = outer.querySelector<HTMLElement>('.pu-value-row__readout')!;
  assert.equal(dom.document.querySelectorAll('.pu-sheet').length, 2);
  typeKey(active()!, 'Escape');
  assert.equal(dom.document.querySelectorAll('.pu-sheet:not([data-closing])').length, 1, 'only the dial closed');
  same(active(), readout, 'focus back on the row’s readout, inside the popover’s sheet');
});

test('not modal: ⇥ past its last control closes the popover’s sheet and focus goes on from the trigger', () => {
  const told: boolean[] = [];
  const m = popover({ onOpenChange: (o: boolean) => told.push(o) }, [h('button', { key: 'a', id: 'a', type: 'button' }, 'A'), h('button', { key: 'b', id: 'b', type: 'button' }, 'B')]);
  tap(m.find('#trigger')!);
  same(active(), m.find('#a'));
  // ⇥ before the last moves on inside it.
  assert.equal(tab(m.find('#a')!), false);
  assert.ok(sheet(), 'still open');
  act(() => m.find<HTMLElement>('#b')!.focus());
  const prevented = tab(m.find('#b')!);
  assert.deepEqual(told, [true, false], 'closed');
  same(active(), m.find('#trigger'), 'focus back on the trigger, and the browser’s ⇥ goes on from it');
  assert.equal(prevented, false);
});

test('modal: a sheet with a scrim that holds focus; sheet={false} keeps it a popover', () => {
  const m = popover({ modal: true }, h('button', { id: 'ok', type: 'button' }, 'OK'));
  tap(m.find('#trigger')!);
  assert.equal(sheet()!.getAttribute('aria-modal'), 'true');
  assert.ok(dom.document.querySelector('.pu-sheet__scrim'));
  assert.ok(m.find('#after')!.closest('[inert]'), 'the page inert');
  m.unmount();
  const n = popover({ sheet: false }, h('button', { id: 'ok', type: 'button' }, 'OK'));
  tap(n.find('#trigger')!);
  assert.ok(dom.document.querySelector('.pu-popover'));
  assert.ok(dom.document.querySelector('.pu-sheet') === null);
});

// ---------------------------------------------------------------------------------- the server and many opens

test('a server render and hydration under a touch scope set on a wrapper agree', async () => {
  const { renderToString } = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const tree = () =>
    touch(
      h(Menu, { label: 'Glow', items: [{ id: 'a', label: 'Reset' }], trigger: h('button', { type: 'button', id: 'trigger' }, 'More') }),
      h(Popover, { label: 'Key', trigger: h('button', { type: 'button', id: 'key' }, 'Key'), children: h('button', { type: 'button' }, 'OK') }),
    );
  const html = renderToString(tree());
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const errors: unknown[] = [];
  const root = await act(async () => hydrateRoot(host, tree(), { onRecoverableError: (e) => errors.push(e) }));
  await wait(10);
  assert.equal(errors.length, 0, 'no mismatch');
  tap(host.querySelector('#trigger')!);
  assert.ok(sheet(), 'and its phone form after');
  act(() => root.unmount());
  host.remove();
});

test('200 opens and closes leave nothing in the body and no listener', async () => {
  const before = dom.document.body.children.length;
  const watch = watchListeners();
  const log: string[] = [];
  const m = withTrigger(log);
  for (let i = 0; i < 100; i += 1) {
    tap(m.find('#trigger')!);
    tap(line('more')!);
    typeKey(active()!, 'Escape');
    typeKey(active()!, 'Escape');
  }
  await wait(CLOSE_MS + 40);
  // A line run, and the next opening made while the sheet slides away (a fresh sheet), or after it has gone.
  for (let i = 0; i < 100; i += 1) {
    tap(m.find('#trigger')!);
    tap(line('reset')!);
    if (i % 10 === 9) await wait(CLOSE_MS + 5);
  }
  assert.equal(log.length, 100);
  m.unmount();
  await wait(1100);
  assert.equal(watch.live(), 0, 'no listener left');
  watch.stop();
  assert.equal(dom.document.body.children.length, before, 'nothing left in the body');
  assert.equal(layersOpen(dom.document), 0);
});

test('a tap, a hold and keys in a row’s sheet reach nothing of the row: no dial opens, the line commits once', async () => {
  const commits: number[] = [];
  const m = mount(touch(glow((c) => commits.push(c.value))));
  const name = m.find('.pu-value-row__name')!;
  await holdOn(name, 34);
  await act(async () => pointer(name, 'pointerup', 20, { pointerType: 'touch', pointerId: 34 }));
  await wait(100);
  const first = lines()[0]!;
  act(() => key(first, 'keydown', 'ArrowDown'));
  await holdOn(first, 35);
  await act(async () => pointer(first, 'pointerup', 20, { pointerType: 'touch', pointerId: 35 }));
  await wait(100);
  assert.equal(dom.document.querySelectorAll('.pu-sheet').length, 1, 'only the menu’s sheet: no dial, no second menu');
  tap(line('reset')!);
  assert.deepEqual(commits, [0], 'reset, once');
  await wait(CLOSE_MS + 20);
  assert.equal(dom.document.querySelectorAll('.pu-sheet').length, 0, 'no dial opened behind it');
});
