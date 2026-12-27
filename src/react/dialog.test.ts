// The dialog: what it says of itself, the page that waits under it and is given back, where the keyboard goes and comes
// back to, its ways out and the reason each gives, what was under way as it opened or closed it and answers nothing,
// keys that are not the page's too, its form under a finger, one over another, its words, and a server's markup.
import { contextMenu, dom, hearEsc, key, pointer, wheel } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { FRAME_MS, runFrame, runFrames, useTestClock } from './clock.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useRef, useState, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { Angle } from './angle.ts';
import { Button } from './button.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { Dialog, type DialogProps } from './dialog.ts';
import { layersOpen } from './layers.ts';
import { MessagesProvider } from './messages-provider.ts';
import { Popover } from './popover.ts';
import { RowContext, type RowAround } from './row-context.ts';
import { IN_FLIGHT_MS, SECOND_MS } from './second-press.ts';
import { CLOSE_MS, DIM_MS, Sheet } from './sheet.ts';
import { TextField } from './text-field.ts';

useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
afterEach(() => {
  cleanup();
  // The guards of a test's last press rest: a timer left over would be taken from the next test's clock.
  mock.timers.tick(10_000);
  mock.timers.reset();
});

const q = <E extends Element = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector) as E;
const there = (selector: string): boolean => dom.document.querySelector(selector) !== null;
const count = (selector: string): number => dom.document.querySelectorAll(selector).length;
const dialog = () => q('[data-pu-dialog]');
const active = () => dom.document.activeElement as HTMLElement;
const pass = (ms: number) => act(async () => mock.timers.tick(ms));
/** It has been seen for this long, by the page's clock and by its timers. */
const seenFor = (ms: number) =>
  act(async () => {
    runFrames(FRAME_MS + ms);
    mock.timers.tick(ms);
  });

/** How tall things are, by their class: nothing is laid out here. And every size watched, told at once by `changed`. */
function sizes(tall: Record<string, (el: HTMLElement) => number>): { changed(): void; stop(): void } {
  const proto = dom.HTMLElement.prototype;
  const had = Object.getOwnPropertyDescriptor(proto, 'offsetHeight')!;
  Object.defineProperty(proto, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return tall[this.classList[0] ?? '']?.(this) ?? 0; } });
  const view = dom as unknown as { ResizeObserver?: unknown };
  const observer = view.ResizeObserver;
  const made = new Set<() => void>();
  view.ResizeObserver = class {
    told: () => void;
    constructor(told: () => void) {
      this.told = told;
    }
    observe() {
      made.add(this.told);
    }
    disconnect() {
      made.delete(this.told);
    }
  };
  return {
    changed: () => act(() => [...made].forEach((told) => told())),
    stop() {
      Object.defineProperty(proto, 'offsetHeight', had);
      view.ResizeObserver = observer;
    },
  };
}

type Api = { set(open: boolean): void; show(part: boolean): void };

/** A page with what opens a dialog, and the dialog. It closes when it is told to, unless `keep`. */
function Page(props: { log?: unknown[]; keep?: boolean; dialog?: Partial<DialogProps>; density?: string; api?: { current: Api | null }; start?: boolean; children?: ReactNode }) {
  const { log = [], keep, density, api } = props;
  const [open, setOpen] = useState(props.start ?? false);
  const [shown, setShown] = useState(true);
  if (api) api.current = { set: setOpen, show: setShown };
  return h(
    'main',
    { id: 'page', 'data-density': density },
    h('div', { id: 'near', tabIndex: -1 }, shown ? h('button', { type: 'button', id: 'opener', onClick: () => setOpen(true) }, 'Open') : null, h('button', { type: 'button', id: 'beside' }, 'Beside')),
    h('button', { type: 'button', id: 'other', onClick: () => log.push('other') }, 'Other'),
    props.children,
    h(Dialog, {
      open,
      title: 'New preset',
      text: 'It keeps the values.',
      onClose: (why: string) => {
        log.push(why);
        if (!keep) setOpen(false);
      },
      foot: h(Button, { id: 'save', tone: 'chosen', onClick: () => (log.push('save'), setOpen(false)), children: 'Save' }),
      children: h('input', { id: 'name' }),
      ...props.dialog,
    }),
  );
}

/** Opened as a person opens it: what opens it has the keyboard, and is pressed. */
function opened(props: Parameters<typeof Page>[0] = {}) {
  const m = mount(h(Page, props));
  focusByKeys(q('#opener'));
  press(q('#opener'));
  return m;
}

test('closed it is one hidden element; open, a modal dialog said by its title and its sentence over an inert page; closed again the page is live at once, and it is gone 160 ms later', async () => {
  const m = mount(h(Page));
  assert.equal(count('[data-pu-dialog]'), 0);
  assert.equal(count('[data-pu-dialog-home]'), 1);
  assert.ok(q('[data-pu-dialog-home]').hidden && q('[data-pu-dialog-home]').childNodes.length === 0);
  press(q('#opener'));
  const el = dialog();
  assert.equal(el.getAttribute('role'), 'dialog');
  assert.equal(el.getAttribute('aria-modal'), 'true');
  assert.equal(q(`[id="${el.getAttribute('aria-labelledby')}"]`).textContent, 'New preset');
  assert.equal(q(`[id="${el.getAttribute('aria-labelledby')}"]`).getAttribute('role'), 'heading');
  assert.equal(q(`[id="${el.getAttribute('aria-describedby')}"]`).textContent, 'It keeps the values.');
  assert.equal(el.getAttribute('data-state'), 'open');
  assert.equal(el.getAttribute('data-width'), 'medium');
  same(el.closest('.pu-dialog-layer')?.parentNode ?? null, dom.document.body);
  assert.ok(m.host.hasAttribute('inert'), 'the page waits');
  assert.equal(layersOpen(dom.document), 1);
  typeKey(active(), 'Escape');
  assert.equal(m.host.hasAttribute('inert'), false, 'live from the first moment');
  assert.equal(dialog().getAttribute('data-state'), 'closed');
  assert.ok(q('.pu-dialog-layer').hasAttribute('inert'), 'and what closes is not');
  await pass(CLOSE_MS - 1);
  assert.ok(there('[data-pu-dialog]'), 'drawn while it closes');
  await pass(1);
  assert.equal(count('.pu-dialog-layer'), 0);
  assert.equal(layersOpen(dom.document), 0);
});

test('the application’s own attributes stand on it, in a window and in a sheet, and take none of its own', () => {
  for (const density of ['compact', 'touch']) {
    opened({ density, dialog: { scope: { 'data-app': '', 'data-state': 'mine' } } });
    assert.deepEqual([dialog().getAttribute('data-app'), dialog().getAttribute('data-state')], ['', 'open'], density);
    assert.ok(dialog().querySelector('[role=heading][aria-level="2"]') !== null, 'its title is inside');
    cleanup();
  }
});

test('its widths, a role of its own, and a dialog without a sentence, a foot or anything in it', () => {
  const m = mount(h(Page, { start: true, dialog: { width: 'wide', role: 'alertdialog', text: undefined, foot: undefined, children: undefined } }));
  assert.equal(dialog().getAttribute('data-width'), 'wide');
  assert.equal(dialog().getAttribute('role'), 'alertdialog');
  assert.equal(dialog().getAttribute('aria-describedby'), null);
  assert.equal(count('.pu-dialog__foot'), 0);
  m.render(h(Page, { start: true, dialog: { width: 'narrow', error: 'It could not be saved.' } }));
  assert.equal(dialog().getAttribute('data-width'), 'narrow');
  assert.equal(q('.pu-dialog__foot [role="alert"]').textContent, 'It could not be saved.');
});

test('the keyboard comes in: to the dialog itself, to what is named, or to what took it as it was drawn; and goes back to what opened it', async () => {
  opened();
  same(active(), dialog());
  typeKey(active(), 'Escape');
  same(active(), q('#opener'));
  cleanup();
  function Named() {
    const first = useRef<HTMLInputElement | null>(null);
    return h(Page, { dialog: { initialFocus: first, children: h('input', { ref: first, id: 'named' }) } });
  }
  mount(h(Named));
  focusByKeys(q('#opener'));
  press(q('#opener'));
  assert.equal(active().id, 'named');
  cleanup();
  // What stays live over it, a region that tells of something, has the keyboard as it closes: it keeps it.
  const region = dom.document.createElement('div');
  region.setAttribute('aria-live', 'polite');
  region.innerHTML = '<button type="button" id="undo"></button>';
  dom.document.body.append(region);
  opened({ dialog: { children: h('input', { id: 'takes', autoFocus: true }) } });
  assert.equal(active().id, 'takes');
  act(() => q('#undo').focus());
  press(q('#save'));
  assert.equal(active().id, 'undo');
  region.remove();
});

test('what had the focus in it goes: the keyboard stays in it, and ⇥ goes on from there', () => {
  function Steps() {
    const [n, setN] = useState(1);
    return h(Dialog, { open: true, title: 'Two steps', onClose() {}, foot: h('button', { key: n, type: 'button', id: `step${n}`, onClick: () => setN(2) }, 'Next') });
  }
  mount(h(Steps));
  act(() => q('#step1').focus());
  press(q('#step1'));
  same(active(), dialog());
  assert.equal(typeKey(active(), 'Tab').defaultPrevented, false, 'its first control, as the browser goes');
  typeKey(active(), 'Tab', { shiftKey: true });
  assert.equal(active().id, 'step2', 'back from the dialog itself: its last');
  typeKey(active(), 'Tab');
  assert.ok(active().classList.contains('pu-dialog__close'), 'round');
  typeKey(active(), 'Tab', { shiftKey: true });
  assert.equal(active().id, 'step2');
});

test('a field left for nothing, as a phone’s Done leaves it, is not taken up again: the dialog has the keyboard', async () => {
  const api: { current: Api | null } = { current: null };
  const m = opened({ api, density: 'touch' });
  act(() => q('#name').focus());
  act(() => q('#name').blur());
  same(active(), dom.document.body);
  press(q('.pu-dialog__title'));
  await pass(1);
  same(active(), dialog());
  act(() => q('#name').focus());
  act(() => q('#name').blur());
  m.render(h(Page, { api, density: 'touch' }));
  same(active(), dialog());
});

test('⇥ from what is no stop itself (a list’s option) goes on to the stop after it, and from the last such round', () => {
  mount(h(Dialog, { open: true, title: 'Choose', dismissible: false, onClose() {}, children: [h('button', { key: 1, type: 'button', id: 'one' }), h('div', { key: 2, id: 'option', tabIndex: -1 }), h('button', { key: 3, type: 'button', id: 'two' }), h('div', { key: 4, id: 'end', tabIndex: -1 })] }));
  const from = (id: string, shiftKey = false) => {
    act(() => q(`#${id}`).focus());
    return typeKey(active(), 'Tab', { shiftKey }).defaultPrevented ? active().id : 'the browser’s';
  };
  assert.deepEqual([from('option'), from('option', true), from('end'), from('end', true)], ['the browser’s', 'the browser’s', 'one', 'the browser’s']);
});

test('every way out gives its reason and closes nothing by itself: Esc, a press on the scrim, the close button', () => {
  const log: unknown[] = [];
  const esc = hearEsc();
  opened({ log, keep: true });
  typeKey(active(), 'Escape');
  press(q('.pu-dialog__scrim'));
  press(q('.pu-dialog__close'));
  assert.deepEqual(log, ['esc', 'scrim', 'close']);
  assert.equal(dialog().getAttribute('data-state'), 'open');
  assert.equal(esc.count(), 0, 'its Esc is not the page’s too');
  // Begun inside and ended on the scrim (a selection dragged out of a field), the click is what holds both.
  fire(q('.pu-dialog-layer'), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  press(dialog());
  assert.equal(log.length, 3);
  const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  fire(q('.pu-dialog__scrim'), down);
  assert.ok(down.defaultPrevented, 'a press on the scrim takes no focus');
  esc.stop();
});

test('one that cannot be left: no close button, and neither Esc nor the scrim is told, or reaches the page', () => {
  const log: unknown[] = [];
  const esc = hearEsc();
  opened({ log, dialog: { dismissible: false } });
  assert.equal(count('.pu-dialog__close'), 0);
  typeKey(active(), 'Escape');
  press(q('.pu-dialog__scrim'));
  assert.deepEqual(log, []);
  assert.equal(esc.count(), 0);
  press(q('#save'));
  assert.deepEqual(log, ['save']);
  esc.stop();
});

test('a key held since before it opened answers nothing in it, and one pressed in it does; Esc held is one Esc', () => {
  const log: unknown[] = [];
  opened({ log, keep: true });
  const send = (name: string, repeat: boolean) => {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, repeat });
    fire(active(), event);
    return event.defaultPrevented;
  };
  act(() => q('#save').focus());
  assert.equal(send('Enter', true), true, '↵ of the press that opened it');
  act(() => key(active(), 'keyup', 'Enter'));
  assert.equal(send('Enter', false), false, 'a press of its own');
  assert.equal(send('Enter', true), false, 'and that one held is the button’s own affair');
  assert.equal(send('Escape', false), true);
  assert.equal(send('Escape', true), true);
  assert.deepEqual(log, ['esc']);
});

test('the second press of the double click that opened it does nothing in it, whatever it lands on; a press later does', () => {
  const log: unknown[] = [];
  const click = (selector: string, detail: number) => fire(q(selector), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX: 20, clientY: 20 }));
  opened({ log, keep: true });
  click('.pu-dialog__scrim', 2);
  click('#save', 2);
  assert.deepEqual(log, []);
  click('.pu-dialog__scrim', 1);
  assert.deepEqual(log, ['scrim']);
  click('.pu-dialog__scrim', 2);
  assert.deepEqual(log, ['scrim', 'scrim'], 'a double press of its own is two');
  // A key that presses a button is a click with no count.
  click('#save', 0);
  assert.equal(log.at(-1), 'save');
});

test('what closed it does not press what is under it: the second press of a double click, and ↵ held on', async () => {
  const log: unknown[] = [];
  opened({ log });
  const at = { bubbles: true, cancelable: true, clientX: 300, clientY: 200 };
  const click = (el: Element, detail: number) => fire(el, new dom.MouseEvent('click', { ...at, detail }));
  click(q('#save'), 1);
  click(q('#other'), 2);
  assert.deepEqual(log, ['save']);
  await pass(SECOND_MS);
  click(q('#other'), 1);
  assert.deepEqual(log, ['save', 'other']);
  press(q('#opener'));
  act(() => q('#save').focus());
  act(() => key(active(), 'keydown', 'Enter'));
  click(q('#save'), 0);
  same(active(), q('#opener'));
  const again = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', repeat: true });
  fire(active(), again);
  assert.ok(again.defaultPrevented, 'the press that answered goes no further');
  act(() => key(active(), 'keyup', 'Enter'));
  const own = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' });
  fire(active(), own);
  assert.equal(own.defaultPrevented, false);
});

test('a key pressed in it is not the page’s too, but for one held beside others and its release', () => {
  opened();
  const heard: string[] = [];
  const listen = (event: Event) => heard.push(`${event.type === 'keyup' ? '-' : ''}${(event as KeyboardEvent).key}`);
  dom.addEventListener('keydown', listen);
  dom.addEventListener('keyup', listen);
  for (const name of ['Backspace', 'z', 'ArrowDown', 'Shift', 'Meta']) act(() => key(q('#name'), 'keydown', name));
  act(() => key(q('#name'), 'keyup', 'z'));
  assert.deepEqual(heard, ['Shift', 'Meta', '-z']);
  dom.removeEventListener('keydown', listen);
  dom.removeEventListener('keyup', listen);
});

test('the page does not scroll under it: a wheel and a key with nowhere to go in it are stopped, and are the page’s again after it', () => {
  opened({ dialog: { children: h('div', { id: 'list', style: { overflowY: 'auto' } }) } });
  const list = q('#list');
  for (const [name, value] of [['scrollHeight', 300], ['clientHeight', 100]] as const) Object.defineProperty(list, name, { configurable: true, value });
  assert.equal(wheel(q('.pu-dialog__scrim'), { deltaY: 40 }).defaultPrevented, true);
  assert.equal(wheel(list, { deltaY: 40 }).defaultPrevented, false, 'what scrolls in it scrolls');
  assert.equal(wheel(list, { deltaY: -40 }).defaultPrevented, true, 'at its top');
  const down = typeKey(dialog(), 'PageDown');
  assert.ok(down.defaultPrevented);
  typeKey(active(), 'Escape');
  assert.equal(wheel(q('#other'), { deltaY: 40 }).defaultPrevented, false);
});

test('a key in what is opened from it is answered there: ⇥ goes on in it, and nothing of the dialog scrolls', () => {
  const size = h(Popover, { label: 'Size', trigger: h('button', { type: 'button', id: 'size' }, 'Size'), children: ['one', 'two'].map((id) => h('button', { type: 'button', id, key: id }, id)) });
  opened({ dialog: { children: size } });
  press(q('#size'));
  act(() => q('#one').focus());
  assert.deepEqual([typeKey(q('#one'), 'Tab').defaultPrevented, typeKey(q('#one'), 'PageDown').defaultPrevented], [false, false]);
  same(active(), q('#one'));
});

test('why a try failed comes over buttons that stand still: the window is told how tall it is, and grows up by as much', () => {
  let tall = 32;
  const page = sizes({ 'pu-dialog__error': () => tall });
  const room = () => q('.pu-dialog-layer').style.getPropertyValue('--pu-dialog-why');
  try {
    const m = mount(h(Page, { start: true }));
    assert.equal(room(), '0px');
    m.render(h(Page, { start: true, dialog: { error: 'It could not be saved.' } }));
    assert.equal(room(), '32px');
    tall = 51;
    page.changed();
    assert.equal(room(), '51px', 'in a narrower window it takes another line');
    q('.pu-dialog__error').style.height = '50.5px';
    page.changed();
    assert.equal(room(), '50.5px', 'to the part of a pixel: rounded, the buttons would move by it');
    m.render(h(Page, { start: true }));
    assert.equal(room(), '0px');
    m.render(h(Page, { start: true, dialog: { error: 'It could not be saved.', foot: undefined } }));
    assert.equal(q('.pu-dialog__foot').textContent, 'It could not be saved.', 'said also where there are no buttons');
  } finally {
    page.stop();
  }
});

test('its body scrolls by the keys when it is longer than its room, and a line stands where there is more', () => {
  opened();
  const box = q('.pu-dialog__body');
  assert.deepEqual([dialog().hasAttribute('data-scrolls'), dialog().hasAttribute('data-above'), dialog().hasAttribute('data-below')], [false, false, false]);
  box.style.overflowY = 'auto';
  for (const [name, value] of [['scrollHeight', 900], ['clientHeight', 400]] as const) Object.defineProperty(box, name, { configurable: true, value });
  const more = () => {
    fire(box, new dom.Event('scroll'));
    return [dialog().hasAttribute('data-scrolls'), dialog().hasAttribute('data-above'), dialog().hasAttribute('data-below')];
  };
  assert.deepEqual(more(), [true, false, true]);
  typeKey(dialog(), 'ArrowDown');
  assert.equal(box.scrollTop, 40);
  assert.deepEqual(more(), [true, true, true]);
  box.scrollTop = 500;
  assert.deepEqual(more(), [true, true, false]);
});

/** What a browser makes of a key: its keydown and, unless that was kept from it, its keypress on what has the focus by then, with the
 *  time of the same press. What of it was kept. */
function strike(name: string, more: { up?: boolean } = {}): string[] {
  const make = (type: string, at?: Event) => {
    const event = new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: name });
    // React asks a keypress for its letter by this.
    Object.assign(event, { charCode: name === 'Enter' ? 13 : name.charCodeAt(0) });
    if (at) Object.defineProperty(event, 'timeStamp', { value: at.timeStamp });
    fire(active(), event);
    return event;
  };
  const down = make('keydown');
  const typed = down.defaultPrevented ? null : make('keypress', down);
  if (more.up !== false) make('keyup');
  return [down, typed].filter((event) => event?.defaultPrevented).map((event) => event!.type);
}

for (const density of ['compact', 'touch'] as const)
  test(`opened or closed at a keydown, what that very press types lands on nothing: no answer, no letter, no opener pressed again (${density})`, () => {
    const api: { current: Api | null } = { current: null };
    const seen: string[] = [];
    const row = h('div', { id: 'row', tabIndex: 0, onKeyDown: () => api.current!.set(true) });
    const field = h('input', { id: 'field', autoFocus: true, onKeyPress: (event: { key: string }) => seen.push(event.key), onKeyDown: (event: { key: string }) => event.key === 'Enter' && api.current!.set(false) });
    mount(h(Page, { api, density, children: row, dialog: { children: field } }));
    act(() => q('#row').focus());
    assert.deepEqual(strike('n'), ['keypress'], 'the letter of the shortcut that opened it');
    same(active(), q('#field'));
    assert.deepEqual([strike('g'), strike('o'), seen], [[], [], ['g', 'o']], 'the next ones are typed');
    // One whose keydown was stopped on its way (by a listener of the page's) is typed all the same.
    act(runFrame);
    const alone = Object.assign(new dom.KeyboardEvent('keypress', { bubbles: true, cancelable: true, key: 'x' }), { charCode: 120 });
    fire(active(), alone);
    assert.equal(alone.defaultPrevented, false);
    assert.deepEqual(strike('Enter', { up: false }), ['keypress'], '↵ that keeps the field and closes the dialog does not press what opened it');
    same(active(), q('#row'));
    act(() => key(active(), 'keyup', 'Enter'));
    act(() => q('#other').focus());
    assert.deepEqual(strike('Enter'), [], 'the next ↵ is a press of its own');
  });

test('a letter struck while it was being drawn is typed in it', () => {
  opened();
  act(() => q('#name').focus());
  const event = (type: string) => Object.assign(new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: 'g' }), { charCode: 103 });
  const [down, typed] = [event('keydown'), event('keypress')];
  for (const one of [down, typed]) {
    Object.defineProperty(one, 'timeStamp', { value: 0 });
    fire(active(), one);
  }
  assert.equal(typed.defaultPrevented, false, 'its keydown was heard in it');
});

for (const density of ['compact', 'touch'] as const)
  test(`Space presses a button of the application’s in it, and where nobody uses it scrolls the body and never the page, which hears nothing of either (${density})`, () => {
    opened({ density, dialog: { foot: h('button', { type: 'button', id: 'plain' }, 'Save') } });
    const heard: string[] = [];
    const listen = (event: Event) => heard.push(event.type);
    for (const type of ['keydown', 'keypress']) dom.addEventListener(type, listen);
    const box = q(density === 'touch' ? '.pu-sheet__body' : '.pu-dialog__body');
    /** What of a press of Space is kept from the browser (it presses by the first and the last of these, and scrolls by the other), and how far the body went. */
    const space = (on: Element): unknown[] => {
      box.scrollTop = 0;
      const held = ['keydown', 'keypress', 'keyup'].filter((type) => {
        // React asks a keypress for its letter by this.
        const event = Object.assign(new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: ' ' }), { charCode: 32 });
        fire(on, event);
        return event.defaultPrevented;
      });
      return [...held, box.scrollTop];
    };
    assert.deepEqual([space(q('#plain')), space(dialog())], [[0], ['keypress', 0]], 'with nothing to scroll');
    box.style.overflowY = 'auto';
    for (const [name, value] of [['scrollHeight', 900], ['clientHeight', 400]] as const) Object.defineProperty(box, name, { configurable: true, value });
    assert.deepEqual([space(q('#plain')), space(dialog())], [[0], ['keypress', 350]]);
    assert.deepEqual(heard, []);
    for (const type of ['keydown', 'keypress']) dom.removeEventListener(type, listen);
  });

test('typed text is kept once, before the way out is told; Esc is the field’s first', () => {
  const log: unknown[] = [];
  opened({ log, dialog: { children: h(TextField, { label: 'Name', value: 'Glow', onCommit: (c: { value: string }) => void log.push(`kept ${c.value}`) }) } });
  const field = q<HTMLInputElement>('.pu-textfield__input');
  const write = (value: string) => {
    act(() => field.focus());
    act(() => {
      Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!.call(field, value);
      field.dispatchEvent(new dom.Event('input', { bubbles: true }));
    });
  };
  write('Dust');
  typeKey(field, 'Escape');
  assert.deepEqual(log, [], 'Esc puts the field back, and leaves the dialog');
  assert.equal(field.value, 'Glow');
  write('Sand');
  press(q('.pu-dialog__scrim'));
  assert.deepEqual(log, ['kept Sand', 'scrim']);
});

test('what opened it has gone: the keyboard goes to what stands nearest', () => {
  const api: { current: Api | null } = { current: null };
  opened({ api });
  act(() => api.current!.show(false));
  typeKey(active(), 'Escape');
  assert.equal(active().id, 'beside');
});

test('what is typed in stands beside what has gone: it is passed by, and a phone’s keyboard stays down', () => {
  function Fields() {
    const [open, setOpen] = useState(false);
    const [shown, setShown] = useState(true);
    return h(
      'main',
      null,
      h('div', null, shown ? h('button', { type: 'button', id: 'clear', onClick: () => (setOpen(true), setShown(false)) }, 'Clear') : null, h('input', { id: 'search' }), h('button', { type: 'button', id: 'filter' }, 'Filter')),
      h(Dialog, { open, title: 'Cleared', onClose: () => setOpen(false) }),
    );
  }
  mount(h(Fields));
  focusByKeys(q('#clear'));
  press(q('#clear'));
  typeKey(active(), 'Escape');
  assert.equal(active().id, 'filter');
});

test('a row its question deleted: the keyboard goes to the same control of the next row, then of the one before; the list gone, to what is left near it', () => {
  function Rows() {
    const [rows, setRows] = useState(['a', 'b', 'c']);
    const [asked, ask] = useState<string | null>(null);
    return h(
      'main',
      null,
      h('div', null, rows.length ? h('ul', null, rows.map((id) => h('li', { key: id }, h('input', { id: `name-${id}` }), h('button', { type: 'button', id: `show-${id}` }), h('button', { type: 'button', id: `delete-${id}`, onClick: () => ask(id) })))) : null),
      h('p', null, 'Nothing here can take it'),
      h('div', null, h('input', { id: 'typed' }), h('button', { type: 'button', id: 'add' })),
      h(Dialog, { open: asked !== null, title: 'Delete it?', onClose: () => ask(null), foot: h('button', { type: 'button', id: 'yes', onClick: () => (setRows(rows.filter((id) => id !== asked)), ask(null)) }) }),
    );
  }
  mount(h(Rows));
  const remove = (id: string) => {
    focusByKeys(q(`#delete-${id}`));
    press(q(`#delete-${id}`));
    act(() => q('#yes').focus());
    press(q('#yes'));
    return active().id;
  };
  assert.equal(remove('b'), 'delete-c');
  assert.equal(remove('c'), 'delete-a');
  assert.equal(remove('a'), 'add', 'never into a field that is typed in');
});

test('what opened it stood in a popover that closed with the press: the keyboard goes to the popover’s own button', async () => {
  function Popped() {
    const [pop, setPop] = useState(false);
    const [open, setOpen] = useState(false);
    return h(
      'div',
      null,
      h(Popover, { label: 'Options', open: pop, onOpenChange: setPop, trigger: h('button', { type: 'button', id: 'options' }, 'Options'), children: h('button', { type: 'button', id: 'all', onClick: () => (setPop(false), setOpen(true)) }, 'Delete all') }),
      h(Dialog, { open, title: 'Delete all?', onClose: () => setOpen(false) }),
    );
  }
  mount(h(Popped));
  focusByKeys(q('#options'));
  press(q('#options'));
  act(() => q('#all').focus());
  press(q('#all'));
  await pass(300);
  same(active(), dialog());
  typeKey(active(), 'Escape');
  assert.equal(active().id, 'options');
});

for (const density of ['compact', 'touch'] as const)
  test(`opened from a sheet, and then from a dialog, that went with the press (${density}): the keyboard goes back to what opened the first of them`, async () => {
    function Sheeted() {
      const [sheet, setSheet] = useState(false);
      const [open, setOpen] = useState(false);
      const [over, setOver] = useState(false);
      return h(
        'div',
        { 'data-density': density },
        h('section', null, h('button', { type: 'button', id: 'layer', onClick: () => setSheet(true) }, 'Layer')),
        // Where each is drawn says nothing of what opened it.
        h('section', null, h(Sheet, { modal: true, closable: true, detents: ['fit'], detent: sheet ? 'fit' : 'closed', onDetent: (d) => setSheet(d !== 'closed'), children: h('button', { type: 'button', id: 'delete', onClick: () => (setSheet(false), setOpen(true)) }, 'Delete') }), h('button', { type: 'button', id: 'by-the-sheet' })),
        h('section', null, h(Dialog, { open, title: 'Delete it?', onClose: () => setOpen(false), children: h('button', { type: 'button', id: 'sure', onClick: () => (setOpen(false), setOver(true)) }, 'Yes') }), h('button', { type: 'button', id: 'by-the-dialog' })),
        h(Dialog, { open: over, title: 'It is gone', onClose: () => setOver(false) }),
      );
    }
    mount(h(Sheeted));
    focusByKeys(q('#layer'));
    press(q('#layer'));
    act(() => q('#delete').focus());
    press(q('#delete'));
    await pass(CLOSE_MS);
    assert.equal(count('[data-pu-dialog][data-state="open"]'), 1);
    act(() => q('#sure').focus());
    press(q('#sure'));
    await pass(CLOSE_MS);
    assert.equal(q('.pu-dialog__title').textContent, 'It is gone');
    typeKey(active(), 'Escape');
    assert.equal(active().id, 'layer');
  });

test('one over another: Esc closes the top one alone, and the keyboard goes back into the one under it', async () => {
  const log: unknown[] = [];
  function Two() {
    const [over, setOver] = useState(false);
    return h(Page, {
      log,
      keep: true,
      dialog: { children: h('div', null, h('button', { type: 'button', id: 'ask', onClick: () => setOver(true) }, 'Ask'), h(Dialog, { open: over, title: 'Leave it?', onClose: (why) => (log.push(`over ${why}`), setOver(false)) })) },
    });
  }
  mount(h(Two));
  focusByKeys(q('#opener'));
  press(q('#opener'));
  act(() => q('#ask').focus());
  press(q('#ask'));
  const [under, top] = [...dom.document.querySelectorAll<HTMLElement>('[data-pu-dialog]')] as [HTMLElement, HTMLElement];
  same(active(), top);
  assert.ok(under.closest('[inert]'), 'the one under it waits');
  press(q('.pu-dialog-layer[data-state="open"]:last-of-type .pu-dialog__scrim'));
  assert.deepEqual(log, ['over scrim'], 'a press over the one on top is not the lower one’s');
  await pass(CLOSE_MS);
  assert.equal(active().id, 'ask');
  press(q('#ask'));
  typeKey(active(), 'Escape');
  assert.deepEqual(log, ['over scrim', 'over esc']);
  assert.equal(active().id, 'ask');
  assert.equal(under.closest('[inert]') === null, true);
  typeKey(active(), 'Escape');
  assert.equal(log.at(-1), 'esc');
});

/** Two dialogs, side by side; the scrim of each, where it began, from 0 to 1, and whether it was given to another. */
function pair(density: string) {
  const [layer, scrims, name] = density === 'touch' ? ['.pu-sheet-layer', '.pu-sheet__scrim', '--pu-sheet-dim'] : ['.pu-dialog-layer', '.pu-dialog__scrim', '--pu-dialog-dim'];
  const two = (a: boolean, b: boolean) =>
    h('main', { 'data-density': density }, ...(['A', 'B'] as const).map((title) => h(Dialog, { key: title, title, open: title === 'A' ? a : b, onClose() {} })));
  const scrim = (title: string) => [...dom.document.querySelectorAll(layer)].find((el) => el.querySelector('[role=heading]')?.textContent === title)!.querySelector<HTMLElement>(scrims)!;
  const began = (title: string) => Number(scrim(title).style.getPropertyValue(name));
  const given = () => ['A', 'B'].map((title) => scrim(title).hasAttribute('data-given'));
  return { two, scrim, began, given };
}

for (const density of ['compact', 'touch'] as const)
  test(`one gives way to another (${density}): the page stays as dim as it is, whatever moment that is; one that comes by itself, or over another, dims it as ever`, async () => {
    const { two, scrim, began, given } = pair(density);
    const m = mount(two(true, false));
    assert.equal(began('A'), 0);
    m.render(two(false, true));
    assert.equal(began('B'), 1);
    assert.deepEqual(given(), [true, false], 'one scrim, not two');
    await pass(CLOSE_MS);
    m.render(two(false, false));
    scrim('B').style.opacity = '0.4';
    m.render(two(true, false));
    assert.equal(began('A'), 0.4, 'the other was on its way out');
    await pass(CLOSE_MS);
    m.render(two(true, true));
    assert.equal(began('B'), 0);
    assert.equal(count('[data-given]'), 0);
    m.render(two(false, false));
    await pass(CLOSE_MS);
    m.render(two(true, false));
    assert.equal(began('A'), 0);
    // Taken off the page as it is, and another drawn in its place, or a while later.
    const one = (key: string | null) => h('main', { 'data-density': density }, key && h(Dialog, { key, title: key, open: true, onClose() {} }));
    m.render(one('C'));
    assert.equal(began('C'), 1);
    m.render(one(null));
    await pass(100);
    m.render(one('D'));
    assert.equal(began('D'), 0);
    // Taken off the page once it has closed, it leaves the page as it is.
    m.render(two(true, false));
    await pass(CLOSE_MS);
    m.render(two(false, false));
    await pass(CLOSE_MS);
    m.render(one('E'));
    assert.equal(began('E'), 0);
  });

for (const density of ['compact', 'touch'] as const)
  test(`opened again before it had gone (${density}), its own scrim is seen again: from where it is, or at its end at once in another’s place; and the next time it goes as ever`, async () => {
    const { two, scrim, given } = pair(density);
    // Every scrim is on its way until it is told to be there.
    const proto = dom.Element.prototype as unknown as { getAnimations?: () => { finish(): void }[] };
    const there: Element[] = [];
    proto.getAnimations = function (this: Element) {
      return there.includes(this) ? [] : [{ finish: () => void there.push(this) }];
    };
    try {
      const m = mount(two(true, false));
      m.render(two(false, false));
      await pass(DIM_MS);
      m.render(two(true, false));
      assert.equal(there.length, 0, 'by itself it comes as it would');
      m.render(two(false, true));
      await pass(DIM_MS / 2);
      assert.deepEqual(given(), [true, false]);
      there.length = 0;
      m.render(two(true, false));
      assert.deepEqual(given(), [false, true]);
      assert.ok(there.includes(scrim('A')), 'the page is no lighter meanwhile, nor under two scrims');
      await pass(CLOSE_MS);
      m.render(two(false, false));
      assert.equal(scrim('A').hasAttribute('data-given'), false);
      // The other had closed already, a moment before.
      m.render(two(false, true));
      m.render(two(false, false));
      await pass(DIM_MS / 2);
      there.length = 0;
      m.render(two(true, false));
      assert.ok(there.includes(scrim('A')));
    } finally {
      delete proto.getAnimations;
    }
  });

for (const density of ['compact', 'touch'] as const)
  test(`with less motion asked for (${density}) it goes at once, and the page is as dim for another that comes as it is with all of it`, async () => {
    const view = dom as unknown as { matchMedia: unknown };
    const before = view.matchMedia;
    view.matchMedia = (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} });
    try {
      const { two, began } = pair(density);
      const m = mount(two(true, false));
      m.render(two(false, false));
      await pass(DIM_MS - 1);
      assert.equal(count('[data-pu-dialog]'), 1);
      m.render(two(false, true));
      assert.equal(began('B'), 1);
      m.render(two(false, false));
      await pass(DIM_MS);
      assert.equal(count('[data-pu-dialog]'), 0);
    } finally {
      view.matchMedia = before;
    }
  });

test('a press beside something opened from it closes that and does nothing more: not to the dialog, nor to what it lands on in it; the keyboard is back where it was', async () => {
  const log: unknown[] = [];
  opened({ log, dialog: { children: h(Popover, { label: 'Size', trigger: h('button', { type: 'button', id: 'size' }, 'Size'), children: h('button', { type: 'button', id: 'in-size' }, '1080') }) } });
  const show = async () => {
    act(() => q('#size').focus());
    press(q('#size'));
    await pass(500);
    assert.equal(active().id, 'in-size');
  };
  await show();
  const on = { bubbles: true, cancelable: true, clientX: 40, clientY: 40, detail: 1 };
  fire(q('#in-size'), new dom.PointerEvent('pointerdown', on));
  const made = new dom.MouseEvent('mousedown', on);
  fire(q('#in-size'), made);
  assert.equal(made.defaultPrevented, false, 'a press in what is opened from it is that one’s');
  press(q('.pu-dialog__scrim'));
  await pass(500);
  assert.equal(there('#in-size'), false);
  assert.deepEqual(log, [], 'the dialog stays');
  assert.equal(active().id, 'size');
  await show();
  press(q('#save'));
  await pass(500);
  assert.equal(there('#in-size'), false);
  assert.deepEqual(log, []);
  press(q('#save'));
  assert.deepEqual(log, ['save'], 'the next press is one of its own');
});

test('closed by the application while the keyboard is in something opened from it: the keyboard is back where it was before the dialog at once, and stays there', async () => {
  const api: { current: Api | null } = { current: null };
  opened({ api, dialog: { children: h(Popover, { label: 'Size', trigger: h('button', { type: 'button', id: 'size' }, 'Size'), children: h('button', { type: 'button', id: 'in-size' }, '1080') }) } });
  act(() => q('#size').focus());
  press(q('#size'));
  await pass(500);
  assert.equal(active().id, 'in-size');
  act(() => api.current!.set(false));
  assert.equal(active().id, 'opener');
  await pass(500);
  assert.equal(there('[data-pu-dialog], #in-size'), false);
  assert.equal(active().id, 'opener');
});

test('a click whose press began while something modal stood over the dialog is no press on it', async () => {
  const log: unknown[] = [];
  opened({ log });
  await seenFor(IN_FLIGHT_MS);
  // As a finger's tap goes: under a modal overlay the dialog takes no press, the overlay closes as the finger lands, and
  // the click is given to what is there once it has lifted.
  const at = { bubbles: true, cancelable: true, clientX: 40, clientY: 40 };
  const click = () => fire(q('#save'), new dom.MouseEvent('click', { ...at, detail: 1 }));
  fire(dom.document.body, new dom.PointerEvent('pointerdown', { ...at, pointerId: 3, pointerType: 'touch' }));
  click();
  assert.deepEqual(log, []);
  // Begun in it on something drawn anew as it was pressed, it is one.
  const icon = dom.document.createElement('i');
  q('#save').append(icon);
  fire(icon, new dom.PointerEvent('pointerdown', { ...at, pointerId: 4, pointerType: 'touch' }));
  icon.remove();
  click();
  assert.deepEqual(log, ['save']);
});

for (const density of ['compact', 'touch'] as const)
  test(`drawn in a row that opens at a press (${density}): what is pressed, turned, dragged, typed, copied or sent in it is not the row’s too, and the window hears it as ever`, () => {
    const row: string[] = [];
    const page: string[] = [];
    const told = (event: { type: string }) => void row.push(event.type);
    const names = ['PointerDown', 'PointerUp', 'MouseDown', 'MouseUp', 'TouchStart', 'TouchEnd', 'Click', 'DoubleClick', 'AuxClick', 'ContextMenu', 'Wheel', 'KeyDown', 'KeyUp', 'Input', 'Change', 'Copy', 'Cut', 'Paste', 'Submit', 'Reset', 'DragStart', 'DragEnter', 'DragOver', 'DragLeave', 'Drop', 'DragEnd'];
    const hears = Object.fromEntries(names.map((name) => [`on${name}`, told]));
    const footer = h('button', { type: 'button', id: 'verb' }, 'Delete');
    mount(h('ul', { 'data-density': density }, h('li', hears, 'Fill', h(Dialog, { open: true, title: 'Delete Fill?', onClose() {}, foot: footer, children: h('form', { id: 'form' }, h('input', { id: 'words' })) }))));
    const mouse = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick', 'auxclick', 'contextmenu', 'wheel'];
    const more = ['input', 'change', 'copy', 'cut', 'paste', 'submit', 'reset', 'dragstart', 'dragenter', 'dragover', 'dragleave', 'drop', 'dragend'];
    const all = [...mouse, ...more, 'keyup'];
    const hear = (event: Event) => void page.push(event.type);
    for (const type of all) dom.addEventListener(type, hear);
    for (const on of ['#verb', '.pu-dialog__title', '.pu-dialog__close', density === 'touch' ? '.pu-sheet__scrim' : '.pu-dialog__scrim']) {
      for (const type of mouse) fire(q(on), new dom.MouseEvent(type, { bubbles: true, cancelable: true }));
    }
    // (React knows that something was typed by the value.)
    Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!.call(q('#words'), 'typed');
    for (const type of more) fire(q(/input|change/.test(type) ? '#words' : '#form'), new dom.Event(type, { bubbles: true, cancelable: true }));
    assert.deepEqual(row, []);
    assert.deepEqual(page, [...mouse, ...mouse, ...mouse, ...mouse, ...more], 'a drag that ends on the window ends, a list that closes at a press beside it closes');
    page.length = 0;
    for (const name of ['Escape', 'Enter', ' ', 'Shift']) {
      act(() => key(q('#verb'), 'keydown', name));
      act(() => key(q('#verb'), 'keyup', name));
    }
    assert.deepEqual(row, [], 'nor a key, Esc and one held beside others among them');
    assert.deepEqual(page, ['keyup', 'keyup', 'keyup', 'keyup']);
    for (const type of all) dom.removeEventListener(type, hear);
  });

test('a finger already down as it comes answers nothing as it lifts, wherever it is by then, nor takes the focus from the safe answer; the next press does, and so does a reader’s, which names no pointer', async () => {
  const log: unknown[] = [];
  const api: { current: Api | null } = { current: null };
  const m = mount(h(Page, { log, api, keep: true }));
  const at = { bubbles: true, cancelable: true, clientX: 40, clientY: 700 };
  const down = (el: Element) => fire(el, new dom.PointerEvent('pointerdown', { ...at, pointerId: 5, pointerType: 'touch' }));
  // Before its click a browser makes up a mousedown there, which takes the focus where nobody prevents it.
  const lifts = (el: Element) => {
    const made = new dom.MouseEvent('mousedown', { ...at, detail: 1 });
    fire(el, made);
    fire(el, new dom.PointerEvent('click', { ...at, detail: 1, pointerId: 5, pointerType: 'touch' }));
    return made.defaultPrevented;
  };
  down(q('#other'));
  act(() => api.current!.set(true));
  assert.deepEqual(['#save', '.pu-dialog__close', '#name', '.pu-dialog__scrim'].map((on) => lifts(q(on))), [true, true, true, true]);
  assert.deepEqual(log, []);
  assert.equal(dialog().getAttribute('data-state'), 'open');
  await seenFor(IN_FLIGHT_MS);
  down(q('#name'));
  assert.equal(lifts(q('#name')), false, 'a press of its own puts the caret where it lands');
  down(q('#save'));
  lifts(q('#save'));
  assert.deepEqual(log, ['save']);
  m.unmount();
  mount(h(Page, { log, start: true }));
  fire(q('#save'), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  assert.deepEqual(log, ['save', 'save']);
});

for (const density of ['compact', 'touch'] as const)
  test(`a finger that goes down as it is still coming meant what stood there before (${density}): it answers nothing, whatever it lifts on, nor is it seen to press; a mouse, a key and a reader answer at once`, async () => {
    const log: unknown[] = [];
    const scrim = density === 'touch' ? '.pu-sheet__scrim' : '.pu-dialog__scrim';
    const at = { bubbles: true, cancelable: true, clientX: 40, clientY: 700, detail: 1, pointerId: 6 };
    /** When it was seen first, and how long after it (or before) a finger goes down, whenever that is heard. */
    let seen = 0;
    let after = 0;
    const timed = (event: Event) => Object.defineProperty(event, 'timeStamp', { value: seen + after });
    /** A press as a browser tells it: whether its touch and the mousedown made up after it were let be. */
    const taps = (from: Element, to: Element, pointerType = 'touch') => {
      fire(from, timed(new dom.PointerEvent('pointerdown', { ...at, pointerType })));
      const touch = timed(new dom.Event('touchstart', { bubbles: true, cancelable: true }));
      if (pointerType === 'touch') fire(from, touch);
      fire(to, new dom.PointerEvent('pointerup', { ...at, pointerType }));
      const made = new dom.MouseEvent('mousedown', at);
      fire(to, made);
      fire(to, new dom.PointerEvent('click', { ...at, pointerType }));
      return [!touch.defaultPrevented, !made.defaultPrevented];
    };
    /** Whether a touch is asked to do nothing by itself. */
    const stopped = (on: Element, cancelable = true) => {
      let asked = false;
      const touch = timed(new dom.Event('touchstart', { bubbles: true, cancelable }));
      touch.preventDefault = () => void (asked = true);
      fire(on, touch);
      return asked;
    };
    const heard = attachedListeners();
    const listens = () => heard.byType()['document touchstart'];
    const m = mount(h(Page, { log, density, start: true, keep: true }));
    // A page busy as it comes, for longer than a finger is on its way: it is there, and nobody has seen it yet.
    seen = performance.now();
    after = 400;
    assert.deepEqual(taps(q('#save'), q('#save')), [false, false], 'before its first frame');
    act(runFrame);
    seen = performance.now();
    // Busy again, it hears a second later what is pressed.
    act(() => runFrames(1000));
    after = -200;
    assert.deepEqual(taps(q('#save'), q('#save')), [false, false], 'down before its first frame, and heard after it');
    after = 30;
    assert.deepEqual(taps(q('.pu-dialog__text'), q('#save')), [true, false]);
    assert.deepEqual(taps(q('#save'), q('#save')), [false, false]);
    assert.deepEqual(taps(q(scrim), q(scrim)), [true, false]);
    assert.deepEqual(taps(q('#save'), q('#save'), 'pen'), [true, false]);
    after = IN_FLIGHT_MS - 1;
    assert.deepEqual([q('#save'), q('.pu-dialog__text'), q('#other')].map((on) => stopped(on)), [true, false, false], 'on its words it may scroll, and beside it is not its own');
    assert.equal(stopped(q('#save'), false), false, 'nor is one that cannot be');
    assert.deepEqual(taps(q('.pu-dialog__close'), q('.pu-dialog__close')), [false, false], '349 ms after it was seen');
    assert.deepEqual(log, []);
    // Its timers are late as well: the time counts.
    after = IN_FLIGHT_MS;
    assert.deepEqual([stopped(q('#save')), listens()], [false, 1]);
    await pass(IN_FLIGHT_MS);
    assert.equal(listens(), undefined, 'from then on no finger waits for this');
    heard.stop();
    assert.deepEqual(taps(q('#save'), q('#save')), [true, true]);
    assert.deepEqual(log, ['save']);
    for (const [how, answer] of [
      ['a mouse', () => taps(q('#save'), q('#save'), 'mouse')],
      ['a key', () => fire(q('#save'), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }))],
      ['a reader', () => fire(q('#save'), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))],
    ] as const) {
      m.render(null);
      // (The last press rests: one in its place that comes quickly is its second.)
      await pass(SECOND_MS);
      log.length = 0;
      m.render(h(Page, { log, density, start: true, keep: true }));
      answer();
      assert.deepEqual(log, ['save'], how);
    }
  });

test('after a finger’s tap that was not taken the next is, as quickly as it comes, though a browser counts it as the second of two; a mouse’s presses that go on from the one that opened it are none', async () => {
  const log: unknown[] = [];
  const m = mount(null);
  const again = async (ms: number) => {
    m.render(null);
    await pass(SECOND_MS);
    log.length = 0;
    m.render(h(Page, { log, start: true, keep: true }));
    await seenFor(ms);
  };
  /** What it has answered once it was pressed so, the browser's count of the presses in one place with it. */
  const press = (detail: number, pointerType: string) => {
    const at = { bubbles: true, cancelable: true, clientX: 40, clientY: 700, pointerId: 6, pointerType };
    fire(q('#save'), new dom.PointerEvent('pointerdown', at));
    // A touch that was stopped makes no click, and is counted all the same.
    const touch = new dom.Event('touchstart', { bubbles: true, cancelable: true });
    if (pointerType === 'touch') fire(q('#save'), touch);
    if (!touch.defaultPrevented) fire(q('#save'), new dom.PointerEvent('click', { ...at, detail }));
    return log.length;
  };
  for (const by of ['touch', 'pen']) {
    await again(200);
    assert.equal(press(1, by), 0, `${by}: too early`);
    await seenFor(IN_FLIGHT_MS);
    assert.equal(press(2, by), 1, `${by}: the next`);
    // Two slow ones, the first of them on what opened it.
    await again(IN_FLIGHT_MS);
    assert.deepEqual([press(2, by), press(3, by)], [0, 1], `${by}: the second of the two that opened it, and the next`);
    // Down before it came, it lifts on an answer: no press of it was heard.
    await again(IN_FLIGHT_MS);
    fire(q('#save'), new dom.PointerEvent('click', { bubbles: true, cancelable: true, pointerId: 6, pointerType: by, detail: 1 }));
    assert.deepEqual([log.length, press(2, by)], [0, 1], `${by}: down before it came, and the next`);
  }
  await again(IN_FLIGHT_MS);
  assert.deepEqual([press(2, 'mouse'), press(3, 'mouse'), press(1, 'mouse')], [0, 0, 1]);
});

test('Esc beside a tooltip of its own is the dialog’s at once', async () => {
  const log: unknown[] = [];
  opened({ log });
  focusByKeys(q('.pu-dialog__close'));
  await pass(1000);
  assert.ok(there('[role="tooltip"]'));
  typeKey(active(), 'Escape');
  assert.deepEqual(log, ['esc']);
});

test('it goes on saying what it said while it closes, and opened again meanwhile it is the same dialog, live, with the keyboard', async () => {
  function Told() {
    const [about, setAbout] = useState<string | null>(null);
    return h('div', null, h('button', { type: 'button', id: 'about', onClick: () => setAbout('Glow') }), h(Dialog, { open: about !== null, title: about === null ? '' : `The layer ${about}`, onClose: () => setAbout(null) }));
  }
  mount(h(Told));
  press(q('#about'));
  const first = dialog();
  typeKey(first, 'Escape');
  assert.equal(q('.pu-dialog__title').textContent, 'The layer Glow');
  await pass(CLOSE_MS - 20);
  press(q('#about'));
  same(dialog(), first);
  assert.equal(q('.pu-dialog-layer').hasAttribute('inert'), false);
  same(active(), first);
  await pass(CLOSE_MS * 3);
  assert.ok(there('[data-pu-dialog]'), 'the close that was under way is not finished');
});

test('taken off the page while it is open: the page is live and the keyboard is back where it was', () => {
  function Holder() {
    const [on, setOn] = useState(false);
    return h('div', null, h('button', { type: 'button', id: 'on', onClick: () => setOn(true) }), on ? h(Dialog, { open: true, title: 'Here', onClose() {}, foot: h('button', { type: 'button', id: 'off', onClick: () => setOn(false) }) }) : null);
  }
  const m = mount(h(StrictMode, null, h(Holder)));
  focusByKeys(q('#on'));
  press(q('#on'));
  act(() => q('#off').focus());
  press(q('#off'));
  assert.equal(count('[data-pu-dialog]'), 0);
  assert.equal(m.host.hasAttribute('inert'), false);
  assert.equal(active().id, 'on');
});

test('nothing listens at rest, before it opened and once it has gone', async () => {
  const heard = attachedListeners();
  const m = mount(h(Page));
  const rest = heard.byType();
  assert.deepEqual(rest, {});
  press(q('#opener'));
  assert.ok(Object.keys(heard.byType()).length > 0);
  typeKey(active(), 'Escape');
  act(() => key(active(), 'keyup', 'Escape'));
  await pass(CLOSE_MS);
  assert.deepEqual(heard.byType(), {});
  press(q('#opener'));
  m.unmount();
  assert.deepEqual(heard.byType(), {});
  heard.stop();
});

test('the theme, the density, the direction and the language of its place go with it, from its first moment', () => {
  const first: unknown[] = [];
  const read = h('i', { ref: (el: HTMLElement | null) => void (el && first.push(el.closest('[data-theme]')?.getAttribute('data-theme'))) });
  mount(h('div', { 'data-theme': 'light', dir: 'rtl', lang: 'ar' }, h(Page, { start: true, dialog: { children: read } })));
  assert.equal(first[0], 'light', 'what is in it reads it as it is drawn');
  const layer = q('.pu-dialog-layer');
  assert.deepEqual(['data-theme', 'dir', 'lang'].map((name) => layer.getAttribute(name)), ['light', 'rtl', 'ar']);
  assert.equal(dialog().getAttribute('data-density'), 'comfortable', 'a desk’s compact page has a dialog with room');
});

// ------------------------------------------------------------------------------------------------ its menu, its words

const registry = defineMenus({ commands: { about: { label: 'About this', run: () => void told.push('about') }, paste: { label: 'Paste', run() {} } }, menus: { window: ['paste'] }, window: 'window', extend: { dialog: ['about'] } });
const told: unknown[] = [];

test('a right click on it opens its own menu, never the browser’s nor the window’s; its line is the way out', async () => {
  const log: unknown[] = [];
  mount(h(ContextMenuProvider, { registry, children: h(Page, { log }) }));
  press(q('#opener'));
  assert.ok(rightClick(q('.pu-dialog__title')).defaultPrevented);
  const lines = () => [...dom.document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent);
  assert.deepEqual(lines(), ['CloseEsc', 'About this']);
  press(q('[role="menuitem"]'));
  await pass(200);
  assert.deepEqual(log, ['close']);
  press(q('#opener'));
  assert.ok(rightClick(q('.pu-dialog__scrim')).defaultPrevented);
  assert.equal(count('[role="menu"]'), 0, 'nothing on the scrim');
  rightClick(q('#name'));
  assert.equal(lines().includes('CloseEsc'), false, 'a field’s own menu is the one for its text');
});

test('its menu is open as the application closes it: its line tells nothing any more', () => {
  const log: unknown[] = [];
  const api: { current: Api | null } = { current: null };
  mount(h(ContextMenuProvider, { registry, children: h(Page, { log, api }) }));
  press(q('#opener'));
  rightClick(q('.pu-dialog__title'));
  act(() => api.current!.set(false));
  assert.equal(count('[role="menuitem"]'), 2);
  press(q('[role="menuitem"]'));
  assert.deepEqual(log, []);
});

test('a finger’s hold on it, or on its scrim, opens no menu, in either form', async () => {
  for (const [density, scrim] of [['touch', '.pu-sheet__scrim'], ['compact', '.pu-dialog__scrim']] as const) {
    const m = mount(h(ContextMenuProvider, { registry, children: h(Page, { start: true, density }) }));
    for (const on of ['.pu-dialog__title', '.pu-dialog__text', scrim]) {
      act(() => pointer(q(on), 'pointerdown', 20, { pointerType: 'touch', pointerId: 9 }));
      await pass(700);
      act(() => pointer(q(on), 'pointerup', 20, { pointerType: 'touch', pointerId: 9 }));
      assert.equal(count('[role="menuitem"]'), 0, on);
    }
    m.unmount();
  }
});

test('without a provider a right click opens nothing; in a field it is the browser’s', () => {
  opened();
  assert.ok(contextMenu(dialog()).defaultPrevented);
  assert.equal(contextMenu(q('#name')).defaultPrevented, false);
});

test('the close button is named, with its key, by the words in force', () => {
  mount(h(MessagesProvider, { messages: { close: 'Schließen' }, children: h(Page, { start: true }) }));
  assert.equal(q('.pu-dialog__close').getAttribute('aria-label'), 'Schließen');
  assert.equal(q('.pu-dialog__close').getAttribute('aria-keyshortcuts'), 'Escape');
});

// -------------------------------------------------------------------------------------------------- under a finger

class Watcher {
  static made: Watcher[] = [];
  onclose: (() => void) | null = null;
  destroyed = false;
  constructor() {
    Watcher.made.push(this);
  }
  destroy() {
    this.destroyed = true;
  }
}
const withBack = (run: () => Promise<void> | void) => async () => {
  Watcher.made = [];
  (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher = Watcher;
  try {
    await run();
  } finally {
    delete (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher;
  }
};
const back = () => act(() => Watcher.made.findLast((w) => !w.destroyed)?.onclose?.());

/** The sheet's grabber pulled down by `dy` and let go. */
async function pull(dy: number) {
  const on = q('.pu-sheet__grab');
  const say = (type: string, y: number, buttons = 1) => act(async () => pointer(on, type, 100, { y, pointerType: 'touch', pointerId: 7, buttons }));
  await say('pointerdown', 100);
  for (let i = 1; i <= 5; i += 1) {
    await say('pointermove', 100 + (dy * i) / 5);
    await act(async () => runFrame());
  }
  await say('pointerup', 100 + dy, 0);
}

test('under a finger it is a sheet from the foot that says the same of itself, with the same ways out', withBack(async () => {
  const log: unknown[] = [];
  opened({ log, keep: true, density: 'touch' });
  const el = dialog();
  const tall = el.style.getPropertyValue('--pu-sheet-h');
  assert.ok(el.classList.contains('pu-sheet'));
  assert.equal(el.getAttribute('role'), 'dialog');
  assert.equal(el.getAttribute('aria-modal'), 'true');
  assert.equal(q(`[id="${el.getAttribute('aria-labelledby')}"]`).textContent, 'New preset');
  assert.equal(el.getAttribute('aria-label'), null);
  assert.equal(q(`[id="${el.getAttribute('aria-describedby')}"]`).textContent, 'It keeps the values.');
  same(active(), el);
  assert.equal(count('.pu-sheet__head'), 0, 'its own head, and no Done beside its buttons');
  typeKey(active(), 'Escape');
  press(q('.pu-sheet__scrim'));
  press(q('.pu-dialog__close'));
  back();
  await pull(500);
  assert.deepEqual(log, ['esc', 'scrim', 'close', 'esc', 'close']);
  assert.equal(dialog().hasAttribute('data-dragging'), false);
  assert.equal(dialog().style.getPropertyValue('--pu-sheet-h'), tall, 'kept open, it stands up again');
}));

test('under a finger one that cannot be left stays, whatever is tried; closed by the application it goes as a sheet does', withBack(async () => {
  const log: unknown[] = [];
  const api: { current: Api | null } = { current: null };
  opened({ log, api, density: 'touch', dialog: { dismissible: false } });
  assert.equal(count('.pu-dialog__close'), 0);
  typeKey(active(), 'Escape');
  press(q('.pu-sheet__scrim'));
  back();
  back();
  await pull(500);
  assert.deepEqual(log, []);
  assert.equal(dialog().getAttribute('data-state'), 'open');
  act(() => api.current!.set(false));
  same(active(), q('#opener'));
  await pass(CLOSE_MS);
  assert.equal(count('.pu-sheet'), 0);
}));

test('under a finger the sheet takes its new height at once as what it holds changes, so the buttons at its foot stay under the finger; any other sheet goes there', withBack(async () => {
  let tall = 300;
  // How high the sheet stands each time it is laid out by force, and whether its transition was off then.
  const laid: [string, boolean][] = [];
  const page = sizes({
    'pu-sheet__inner': () => tall,
    'pu-sheet': (el) => (laid.push([el.style.getPropertyValue('--pu-sheet-h'), el.hasAttribute('data-dragging')]), 0),
  });
  const high = () => q('.pu-sheet').style.getPropertyValue('--pu-sheet-h');
  try {
    opened({ density: 'touch' });
    assert.ok(laid.every(([, held]) => !held), 'it comes up from the foot, as any sheet does');
    const rest = parseFloat(high());
    laid.length = 0;
    tall = 344;
    page.changed();
    assert.deepEqual(laid, [[`${rest + 44}px`, true]]);
    assert.equal(high(), `${rest + 44}px`);
    assert.equal(q('.pu-sheet').hasAttribute('data-dragging'), false, 'and its transition is back');
    // In a hand, it is where the finger has it.
    act(() => void q('.pu-sheet').setAttribute('data-dragging', ''));
    tall = 300;
    page.changed();
    assert.equal(high(), `${rest + 44}px`);
    act(() => void q('.pu-sheet').removeAttribute('data-dragging'));
    // Longer than its room, it is as tall as that; and on its way out it goes on.
    laid.length = 0;
    tall = 5000;
    page.changed();
    assert.ok(laid.length === 1 && parseFloat(laid[0]![0]) < dom.innerHeight, String(laid));
    typeKey(active(), 'Escape');
    laid.length = 0;
    tall = 300;
    page.changed();
    assert.deepEqual(laid, []);
    cleanup();
    mount(h(Sheet, { modal: true, detents: ['fit'], detent: 'fit', onDetent() {}, children: 'Presets' }));
    laid.length = 0;
    tall = 344;
    page.changed();
    assert.deepEqual(laid, []);
    assert.equal(high(), `${rest + 44}px`);
  } finally {
    page.stop();
  }
}));

test('what is in it is not in the row that draws it: a number in it is not told to that row as its own', () => {
  const told: unknown[] = [];
  const around: RowAround = { nameId: 'row', saidId: undefined, keyed: 'none', disabled: false, lines: () => [], typing: new Set(), onKey() {}, hold: (part) => void told.push(part) };
  for (const density of ['compact', 'touch']) {
    mount(h('div', { 'data-density': density }, h(RowContext.Provider, { value: around }, h(Page, { start: true, dialog: { children: h(Angle, { label: 'Tilt', defaultValue: 30, resetValue: 0, onCommit() {} }) } }))));
    assert.equal(count('[data-pu-dialog] .pu-angle'), 1);
    assert.equal(told.length, 0, density);
    cleanup();
  }
});

test('its form is the one it opened in: a scope that changes under it changes nothing until it opens again', async () => {
  const m = opened();
  m.render(h(Page, { density: 'touch' }));
  assert.ok(there('.pu-dialog-layer') && !there('.pu-sheet'));
  typeKey(active(), 'Escape');
  await pass(CLOSE_MS);
  press(q('#opener'));
  assert.ok(there('.pu-sheet') && !there('.pu-dialog-layer'));
});

// ------------------------------------------------------------------------------------------------------- a server

test('a server writes its place and nothing of it, open or closed, and the browser takes it over without a word', () => {
  for (const start of [false, true]) {
    const tree = h(Page, { start });
    const html = renderToString(tree);
    assert.match(html, /<span hidden="" data-pu-dialog-home=""><\/span>/);
    const host = dom.document.createElement('div');
    host.innerHTML = html;
    dom.document.body.append(host);
    const wrong: unknown[] = [];
    const { error } = console;
    console.error = (...args: unknown[]) => wrong.push(args[0]);
    let root: ReturnType<typeof hydrateRoot> | null = null;
    act(() => {
      root = hydrateRoot(host, tree, { onRecoverableError: (e) => wrong.push(e) });
    });
    console.error = error;
    assert.equal(wrong.length, 0, String(wrong[0] ?? ''));
    assert.equal(count('[data-pu-dialog]'), start ? 1 : 0);
    act(() => root!.unmount());
    host.remove();
  }
});
