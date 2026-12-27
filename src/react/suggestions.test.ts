// Suggestions: only what is given, four at most or as many as asked for, and nothing at all when nothing is; one request
// a step, whatever presses it; a step refused with its key or from its menu, and where the keyboard goes; a preview told
// once and ended once; steps that close up; the sideways row of a finger, with why at the head of the menu.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState, type ReactNode } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { pointerOn, pressOn, tidy as unmountAll } from './composer.test-helper.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { fakeResize } from './frame.test-helper.ts';
import { focusByKeys, mountTree, rightClick } from './render.test-helper.ts';
import { SECOND_MS } from './second-press.ts';
import { Suggestions, type SuggestionsProps } from './suggestions.ts';
import type { Suggestion } from './talk-model.ts';

const pass = (ms: number): void =>
  act(() => {
    for (let at = 0; at < ms; at += 16) runFrame();
    mock.timers.tick(ms);
  });
const tidy = (): void => {
  unmountAll();
  pass(2 * SECOND_MS);
};
useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  tidy();
  mock.timers.reset();
});

const step = (id: string, more: Partial<Suggestion> = {}): Suggestion => ({ id, text: `Do ${id}`, ...more });
const [A, B, C, D] = ['a', 'b', 'c', 'd'].map((id) => step(id)) as [Suggestion, Suggestion, Suggestion, Suggestion];
const all = (selector: string): HTMLElement[] => Array.from(dom.document.querySelectorAll<HTMLElement>(selector));
const q = (selector: string): HTMLElement | null => all(selector)[0] ?? null;
const chips = (): HTMLElement[] => all('.pu-suggestions__chip');
const says = (): string[] => chips().map((chip) => chip.querySelector('.pu-suggestions__words')!.textContent ?? '');
const at = (): string => (dom.document.activeElement?.id || dom.document.activeElement?.querySelector('.pu-suggestions__words')?.textContent) ?? '';

type Given = { [Name in keyof SuggestionsProps]?: SuggestionsProps[Name] | undefined };

/** The row over a field, and what the application heard. `takes`: it takes out what is refused, and all as one is sent. */
function next(items: readonly Suggestion[], more: Given = {}, { takes = true, density = 'compact', dir = 'ltr', strict = false, round = (node: ReactNode): ReactNode => node } = {}) {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const heard: string[] = [];
  let set: (next: readonly Suggestion[]) => void = () => {};
  function Page(): ReactNode {
    const [now, setNow] = useState(items);
    set = setNow;
    const props = {
      onPick: (item: Suggestion) => {
        heard.push(`pick ${item.id}`);
        if (takes) setNow([]);
      },
      onDraft: (item: Suggestion) => void heard.push(`draft ${item.id}`),
      onDismiss: (item: Suggestion) => {
        heard.push(`no ${item.id}`);
        if (takes) setNow((was) => was.filter((one) => one !== item));
      },
      onPreview: (item: Suggestion | null) => void heard.push(`shows ${item?.id ?? 'nothing'}`),
      ...more,
      items: now,
    } as SuggestionsProps;
    return h('div', { 'data-density': density, dir }, round(h(Suggestions, props)), h('textarea', { id: 'field' }));
  }
  // (Strict mode runs the effects of a part twice only where all that is drawn with it is under it.)
  const t = mountTree(strict ? h(StrictMode, null, h(Page)) : h(Page));
  return { ...t, heard, set: (now: readonly Suggestion[]) => act(() => set(now)), take: () => heard.splice(0) };
}

/** A key on what has the keyboard, with what a browser does of it: ↵ presses a button. */
function key(name: string, more: { repeat?: boolean; shiftKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}): KeyboardEvent {
  const el = dom.document.activeElement as HTMLElement;
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, key: name, ...more });
  act(() => {
    el.dispatchEvent(event);
    if (name === 'Enter' && !event.defaultPrevented && el.localName === 'button') el.click();
  });
  return event;
}
const lift = (name: string): void => act(() => void (dom.document.activeElement ?? dom.document.body).dispatchEvent(new dom.KeyboardEvent('keyup', { bubbles: true, key: name })));
const over = (el: Element, pointerType = 'mouse'): void => act(() => void el.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerId: 1, pointerType, relatedTarget: null })));
const out = (el: Element, to: Element | null): void => act(() => void el.dispatchEvent(new dom.PointerEvent('pointerout', { bubbles: true, pointerId: 1, pointerType: 'mouse', relatedTarget: to })));
/** The lines of the menu that is open, a caption between brackets. */
const lines = (): string[] => all('[role="menu"] > *').filter((el) => el.getAttribute('role') !== 'separator').map((el) => (el.getAttribute('role') === 'presentation' ? `(${el.textContent})` : (el.querySelector('.pu-menu__word, .pu-menu__label, .pu-sheetmenu__word')?.textContent ?? '')));
const line = (word: string): HTMLElement => all('[role="menuitem"]').find((el) => el.textContent?.startsWith(word))!;

// ------------------------------------------------------------------------------------------------- what is drawn

test('given nothing it draws nothing: no row, no room, nothing kept for what may come; and nothing is left when they go', () => {
  const t = next([]);
  const page = t.host.innerHTML;
  assert.equal(t.host.querySelectorAll('[class^="pu-"]').length, 0);
  t.set([step('x', { text: '' }), step('y', { text: '  \n' })]);
  assert.equal(t.host.innerHTML, page, 'a step without words is none');
  t.set([A, B]);
  assert.deepEqual(says(), ['Do a', 'Do b']);
  t.set([]);
  assert.equal(t.host.innerHTML, page);
});

test('six are given, the first four drawn as they came, and how many is written on the row; two of one id are two steps', () => {
  const t = next(['1', '2', '3', '4', '5', '6'].map((id) => step(id)));
  assert.deepEqual([says(), q('.pu-suggestions')!.dataset.count], [['Do 1', 'Do 2', 'Do 3', 'Do 4'], '4']);
  t.set([A, A, step('a', { text: 'Other words' })]);
  assert.deepEqual([says(), q('.pu-suggestions')!.dataset.count], [['Do a', 'Do a', 'Other words'], '3']);
});

test('with `max` as many as an answer asks to choose among, each with its turn by the arrows', () => {
  next(['1', '2', '3', '4', '5', '6', '7'].map((id) => step(id)), { max: 6 });
  assert.deepEqual([says().length, says().at(-1), q('.pu-suggestions')!.dataset.count], [6, 'Do 6', '6']);
  focusByKeys(chips()[0]!);
  key('End');
  assert.equal(at(), 'Do 6');
});

test('a toolbar named by who wrote the steps, or as next steps; each a button of its own words, with why as its description', () => {
  const t = next([step('a', { why: 'it stops at once' }), B]);
  const row = q('.pu-suggestions')!;
  assert.deepEqual([row.getAttribute('role'), row.getAttribute('aria-label')], ['toolbar', 'Next steps']);
  const [a, b] = chips() as [HTMLElement, HTMLElement];
  assert.deepEqual([a.localName, a.getAttribute('type')], ['button', 'button']);
  assert.equal(dom.document.getElementById(a.getAttribute('aria-describedby')!)?.textContent, 'Why: it stops at once');
  assert.ok(dom.document.getElementById(a.getAttribute('aria-describedby')!)!.hidden, 'not among its words');
  assert.equal(b.getAttribute('aria-describedby'), null);
  assert.equal(a.querySelector('.pu-suggestions__words')!.getAttribute('dir'), 'auto');
  t.unmount();
  next([A], { label: 'Written for this piece by Ada' });
  assert.equal(q('.pu-suggestions')!.getAttribute('aria-label'), 'Written for this piece by Ada');
  assert.equal(q('[data-pop-ui-announcer]')?.textContent ?? '', '', 'a new row is not announced');
});

test('its tooltip says the whole request and why; a step whose words fit, with nothing to add, has none', () => {
  next([step('a', { why: 'it stops at once' }), B, C]);
  const [a, b, c] = chips() as [HTMLElement, HTMLElement, HTMLElement];
  over(a);
  pass(350);
  assert.equal(q('.pu-tooltip')?.textContent, 'Do aWhy: it stops at once');
  out(a, null);
  over(b);
  pass(400);
  assert.equal(q('.pu-tooltip'), null);
  const cut = c.firstElementChild!;
  Object.defineProperty(cut, 'scrollWidth', { value: 300 });
  Object.defineProperty(cut, 'clientWidth', { value: 200 });
  out(b, c);
  over(c);
  pass(400);
  assert.equal(q('.pu-tooltip')?.textContent, 'Do c');
  // Its menu says it all, and stands where the tooltip would.
  out(c, a);
  pass(400);
  rightClick(a);
  over(a);
  pass(400);
  assert.ok(q('[role="menu"]') && !q('.pu-tooltip'));
});

// ------------------------------------------------------------------------------------------------------ a press

test('a press sends the step, once: pressed twice, held, or with the pointer and a key together', () => {
  const t = next([A, B], {}, { takes: false });
  pressOn(chips()[0]!);
  pressOn(chips()[0]!);
  focusByKeys(chips()[0]!);
  key('Enter');
  assert.deepEqual(t.take(), ['pick a']);
  assert.equal(chips()[0]!.getAttribute('aria-disabled'), 'true', 'and it says that it has been');
  focusByKeys(chips()[1]!);
  key('Enter');
  key('Enter', { repeat: true });
  key('Enter', { repeat: true });
  assert.deepEqual(t.take(), ['pick b'], 'another step is another request');
  // However slow the application is to take it away.
  pass(4000);
  pressOn(chips()[0]!);
  assert.deepEqual(t.take(), []);
  // Come back with another answer, it is a step like any.
  pass(SECOND_MS);
  t.set([]);
  t.set([A]);
  pressOn(chips()[0]!);
  assert.deepEqual(t.take(), ['pick a']);
  // And so are other words under the same id.
  pass(SECOND_MS);
  t.set([step('a', { text: 'Do more of a' })]);
  pressOn(chips()[0]!);
  assert.deepEqual(t.take(), ['pick a']);
});

test('the second press of a double one does nothing to what has come under it; ↵ held on goes to nothing either', () => {
  const t = next([A, B]);
  const under = dom.document.getElementById('field')!;
  let clicks = 0;
  under.addEventListener('click', () => (clicks += 1));
  pressOn(chips()[0]!);
  assert.deepEqual([t.take(), chips().length], [['pick a'], 0]);
  pressOn(under);
  assert.equal(clicks, 0);
  pass(SECOND_MS);
  pressOn(under);
  assert.equal(clicks, 1);
  t.set([A]);
  focusByKeys(under);
  focusByKeys(chips()[0]!);
  key('Enter');
  assert.equal(at(), 'field', 'the keyboard is back where it was');
  assert.ok(key('Enter', { repeat: true }).defaultPrevented);
  lift('Enter');
  assert.ok(!key('Enter').defaultPrevented);
});

test('a request that was not taken can be made again at once', () => {
  let answer: unknown = false;
  let picks = 0;
  next([A], { onPick: (() => ((picks += 1), answer)) as () => void }, { takes: false });
  pressOn(chips()[0]!);
  assert.equal(chips()[0]!.getAttribute('aria-disabled'), null);
  pass(SECOND_MS);
  answer = undefined;
  pressOn(chips()[0]!);
  pass(SECOND_MS);
  pressOn(chips()[0]!);
  assert.equal(picks, 2);
});

test('↵ and Space on a step are its own: the application’s shortcuts do not hear them, at the window or where React’s root is; what is not its own they do', () => {
  for (const atRoot of [false, true]) {
    const heard: string[] = [];
    const listen = (event: Event): void => void heard.push((event as KeyboardEvent).key);
    const t = next([A], { onDismiss: undefined }, { takes: false });
    const page: EventTarget = atRoot ? t.host : dom;
    page.addEventListener('keydown', listen);
    focusByKeys(chips()[0]!);
    for (const name of [' ', 'Enter', 'ArrowRight']) key(name);
    assert.deepEqual(heard, []);
    for (const name of ['Backspace', 'k', 'Tab', 'Escape']) key(name);
    key('ArrowRight', { altKey: true });
    page.removeEventListener('keydown', listen);
    assert.deepEqual(heard, ['Backspace', 'k', 'Tab', 'Escape', 'ArrowRight'], 'nothing can be refused here, so ⌫ is not taken');
    t.unmount();
  }
});

// ------------------------------------------------------------------------------------------------------ the keys

test('one tab stop, on the first step or the one in hand; the arrows go from step to step, round the ends unless held, and with the page’s direction', () => {
  const t = next([A, B, C]);
  const stops = (): string => chips().map((chip) => chip.tabIndex).join();
  assert.equal(stops(), '0,-1,-1');
  focusByKeys(chips()[0]!);
  key('ArrowRight');
  assert.deepEqual([at(), stops()], ['Do b', '-1,0,-1']);
  key('End');
  assert.equal(at(), 'Do c');
  assert.ok(key('ArrowRight', { repeat: true }).defaultPrevented);
  assert.equal(at(), 'Do c', 'held, it stops at the end');
  key('ArrowRight');
  assert.equal(at(), 'Do a');
  key('ArrowLeft');
  assert.equal(at(), 'Do c');
  key('Home');
  assert.equal(at(), 'Do a');
  key('End');
  focusByKeys(dom.document.getElementById('field')!);
  assert.equal(stops(), '0,-1,-1', 'left, the row is come into at its first step again');
  t.unmount();
  next([A, B, C], {}, { dir: 'rtl' });
  focusByKeys(chips()[0]!);
  key('ArrowLeft');
  assert.equal(at(), 'Do b');
  key('ArrowRight');
  assert.equal(at(), 'Do a');
});

test('⌫ and Delete are "Not this", one a press: the keyboard goes to the next step, then to the one before, then back where it was', () => {
  const t = next([A, B, C]);
  focusByKeys(dom.document.getElementById('field')!);
  focusByKeys(chips()[0]!);
  key('ArrowRight');
  key('Backspace');
  key('Backspace', { repeat: true });
  key('Backspace', { repeat: true });
  assert.deepEqual([t.take(), at()], [['no b'], 'Do c'], 'held, it refuses no other');
  lift('Backspace');
  key('Delete');
  assert.deepEqual([t.take(), at()], [['no c'], 'Do a']);
  lift('Delete');
  key('Backspace', { metaKey: true });
  assert.deepEqual(t.take(), [], 'a chord is the application’s');
  key('Backspace');
  assert.deepEqual([t.take(), at(), chips().length], [['no a'], 'field', 0]);
  assert.ok(key('Backspace', { repeat: true }).defaultPrevented, 'nor does it take a letter of the field');
  t.set([D]);
  assert.equal(at(), 'field', 'and what comes takes no keyboard');
  lift('Backspace');
  focusByKeys(chips()[0]!);
  assert.ok(key('Backspace', { repeat: true }).defaultPrevented);
  assert.deepEqual(t.take(), [], 'held since it was in the field, it refuses nothing here');
});

test('refused while the application is slow, a step is refused once', () => {
  const t = next([A, B], {}, { takes: false });
  focusByKeys(chips()[0]!);
  for (let i = 0; i < 3; i += 1) {
    key('Backspace');
    lift('Backspace');
  }
  assert.deepEqual([t.take(), at()], [['no a'], 'Do a']);
});

// ------------------------------------------------------------------------------------------------------ the menu

test('its menu sends it, puts it in the field or refuses it; what the application does not take has no line', () => {
  const t = next([step('a', { why: 'it stops at once' }), B, C]);
  assert.ok(rightClick(chips()[0]!).defaultPrevented);
  assert.deepEqual([lines(), q('[role="menu"]')!.getAttribute('aria-label')], [['Send it', 'Put it in the field', 'Not this'], 'Do a']);
  pressOn(line('Put it'));
  assert.deepEqual([t.take(), says().length], [['draft a'], 3]);
  focusByKeys(chips()[1]!);
  key('F10', { shiftKey: true });
  pressOn(line('Not this'));
  assert.deepEqual([t.take(), says(), at()], [['no b'], ['Do a', 'Do c'], 'Do c']);
  pass(SECOND_MS);
  rightClick(chips()[1]!);
  pressOn(line('Send it'));
  assert.deepEqual([t.take(), chips().length], [['pick c'], 0]);
  t.unmount();
  next([A], { onDraft: undefined, onDismiss: undefined });
  rightClick(chips()[0]!);
  assert.deepEqual([lines(), all('[role="separator"]').length], [['Send it'], 0]);
});

test('sent or refused already, its menu sends it no more; the room between two steps opens no menu, the browser’s neither', () => {
  const t = next([A, B], {}, { takes: false });
  pressOn(chips()[0]!);
  t.take();
  rightClick(chips()[0]!);
  for (const word of ['Send it', 'Not this']) assert.equal(line(word).getAttribute('aria-disabled'), 'true', word);
  pressOn(line('Send it'));
  assert.deepEqual(t.take(), []);
  key('Escape');
  assert.ok(rightClick(q('.pu-suggestions')!).defaultPrevented);
  assert.equal(q('[role="menu"]'), null);
});

test('inside a provider the lines are the same, in its menu', () => {
  const registry = defineMenus({ commands: { zoom: { label: 'Zoom', run() {} } }, menus: { desk: ['zoom'] }, window: 'desk' });
  const t = next([A, B], {}, { round: (node) => h(ContextMenuProvider, { registry, children: node }) });
  rightClick(chips()[1]!);
  assert.deepEqual(lines(), ['Send it', 'Put it in the field', 'Not this']);
  pressOn(line('Not this'));
  assert.deepEqual([t.take(), says()], [['no b'], ['Do a']]);
});

// --------------------------------------------------------------------------------------------------- a preview

const [P, Q] = [step('p', { preview: true }), step('q', { preview: true })];

test('rest on a step that shows something and the application is told at once; told once more as the row is left; a step that shows nothing says nothing', () => {
  const t = next([P, A, Q]);
  const [p, a, last] = chips() as [HTMLElement, HTMLElement, HTMLElement];
  over(a);
  assert.deepEqual(t.take(), []);
  out(a, p);
  over(p);
  over(p.firstElementChild!);
  assert.deepEqual(t.take(), ['shows p']);
  // The room between two.
  out(p, q('.pu-suggestions'));
  over(q('.pu-suggestions')!);
  out(q('.pu-suggestions')!, last);
  over(last);
  assert.deepEqual(t.take(), ['shows q'], 'from one to the next with nothing between');
  out(last, a);
  over(a);
  assert.deepEqual(t.take(), ['shows nothing'], 'a step that shows nothing does not show the one before it');
  out(a, last);
  over(last);
  out(last, dom.document.body);
  out(last, null);
  assert.deepEqual(t.take(), ['shows q', 'shows nothing']);
});

test('from the keyboard too; not by a finger, nor by a press', () => {
  const t = next([P, A, Q], {}, { takes: false });
  focusByKeys(chips()[0]!);
  assert.deepEqual(t.take(), ['shows p']);
  key('ArrowRight');
  key('ArrowRight');
  assert.deepEqual(t.take(), ['shows nothing', 'shows q']);
  focusByKeys(dom.document.getElementById('field')!);
  assert.deepEqual(t.take(), ['shows nothing']);
  over(chips()[0]!, 'touch');
  assert.deepEqual(t.take(), []);
  // The keyboard goes to what a pointer presses, without the ring: once the pointer has gone, nothing is rested on.
  const p = chips()[0]!;
  Object.defineProperty(p, 'matches', { value: (selector: string) => selector !== ':focus-visible' && dom.HTMLElement.prototype.matches.call(p, selector) });
  over(p);
  act(() => p.focus());
  out(p, null);
  assert.deepEqual([t.take(), at()], [['shows p', 'shows nothing'], 'Do p']);
});

test('however it ends, it ends once: refused, sent, gone with the row, gone with the page', () => {
  const t = next([P, Q, A]);
  over(chips()[0]!);
  t.set([Q, A]);
  assert.deepEqual(t.take(), ['shows p', 'shows nothing']);
  t.set([P, Q, A]);
  assert.deepEqual(t.take(), [], 'come back, it is not rested on');
  t.set([Q, A]);
  over(chips()[0]!);
  t.set([]);
  assert.deepEqual(t.take(), ['shows q', 'shows nothing']);
  t.set([P]);
  over(chips()[0]!);
  t.unmount();
  assert.deepEqual(t.take(), ['shows p', 'shows nothing']);
});

test('it goes on while the step’s menu is open, wherever the pointer is; and comes to a step that has it only now', () => {
  const t = next([P, A, Q]);
  over(chips()[0]!);
  rightClick(chips()[0]!);
  out(chips()[0]!, chips()[2]!);
  over(chips()[2]!);
  out(chips()[2]!, q('[role="menu"]'));
  assert.deepEqual(t.take(), ['shows p']);
  act(() => (dom.document.activeElement as HTMLElement).blur());
  pressOn(dom.document.body);
  assert.deepEqual([q('[role="menu"]'), t.take()], [null, ['shows nothing']]);
  over(chips()[1]!);
  assert.deepEqual(t.take(), []);
  t.set([P, { ...A, preview: true }]);
  assert.deepEqual(t.take(), ['shows a']);
});

test('under React’s strict mode nothing is said twice', () => {
  const t = next([P, A], {}, { strict: true });
  assert.deepEqual(t.take(), []);
  over(chips()[0]!);
  out(chips()[0]!, null);
  pressOn(chips()[1]!);
  assert.deepEqual(t.take(), ['shows p', 'shows nothing', 'pick a']);
});

// ------------------------------------------------------------------------------------------------- closing up

/** Steps 100 px wide, 4 apart, on one line that begins at 10; and where each is drawn as the page is measured again. */
function laid() {
  const seen: string[] = [];
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect(): DOMRect };
  const kept = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const box = (left: number, width: number): DOMRect => ({ left, top: 20, width, height: 24, right: left + width, bottom: 44, x: left, y: 20, toJSON() {} }) as DOMRect;
    if (this.classList.contains('pu-suggestions')) {
      const moved = chips().filter((chip) => chip.style.translate).map((chip) => `${chip.textContent} ${chip.style.translate}`);
      if (moved.length) seen.push(moved.join(', '));
      return box(10, 400);
    }
    const i = chips().indexOf(this);
    return i < 0 ? kept.call(this) : box(10 + i * 104, 100);
  };
  return { seen, stop: () => void (proto.getBoundingClientRect = kept) };
}

test('refused, a step leaves where it stood while the others close up from where they stood; then nothing of it is left', () => {
  const { seen, stop } = laid();
  try {
    const t = next([A, B, C, D]);
    focusByKeys(chips()[1]!);
    key('Backspace');
    assert.deepEqual(seen, ['Do a 0px 0px, Do c 104px 0px, Do d 104px 0px']);
    assert.ok(chips().every((chip) => !chip.style.translate && !chip.style.transition), 'and they go to their places by the stylesheet');
    const gone = q('.pu-suggestions__gone')!;
    assert.deepEqual([gone.textContent, gone.style.left, gone.style.top, gone.style.width, gone.getAttribute('aria-hidden')], ['Do b', '104px', '0px', '100px', 'true']);
    assert.equal(at(), 'Do c');
    pass(140);
    assert.equal(q('.pu-suggestions__gone'), null);
    // Not refused, but replaced by another answer's: that is a new row, and nothing closes up.
    t.set([D, A]);
    assert.deepEqual([seen.length, q('.pu-suggestions__gone')], [1, null]);
  } finally {
    stop();
  }
});

test('one that the application takes out late leaves then; the last one goes with the row', () => {
  const { seen, stop } = laid();
  try {
    const t = next([A, B], {}, { takes: false });
    focusByKeys(chips()[0]!);
    key('Backspace');
    pass(300);
    assert.deepEqual([seen, q('.pu-suggestions__gone')], [[], null]);
    t.set([B]);
    assert.deepEqual([seen, q('.pu-suggestions__gone')?.textContent], [['Do b 104px 0px'], 'Do a']);
    t.set([]);
    assert.equal(all('[class^="pu-"]').length, 0);
  } finally {
    stop();
  }
});

// ------------------------------------------------------------------------------------------------ under a finger

test('under a finger one row that scrolls sideways; a tap sends; a hold opens a sheet whose lines are headed by why', () => {
  const t = next([step('a', { why: 'it stops at once' }), B], {}, { density: 'touch' });
  const row = q('.pu-suggestions')!;
  assert.equal(row.getAttribute('data-scroll'), 'true');
  pointerOn(chips()[0]!, 'down', { pointerType: 'touch' });
  pass(460);
  assert.ok(q('.pu-sheetmenu'), 'a sheet');
  assert.deepEqual(lines(), ['(Why: it stops at once)', 'Send it', 'Put it in the field', 'Not this']);
  pointerOn(chips()[0]!, 'up', { pointerType: 'touch' });
  pointerOn(chips()[0]!, 'click', { pointerType: 'touch' });
  assert.deepEqual(t.take(), [], 'the hold is no press');
  key('Escape');
  pass(SECOND_MS);
  pressOn(chips()[1]!, { pointerType: 'touch' });
  assert.deepEqual(t.take(), ['pick b']);
  t.unmount();
  next([A]);
  assert.equal(q('.pu-suggestions')!.getAttribute('data-scroll'), null, 'at a desk it wraps');
});

test('the row says where there is more of it: over its room, away from its start, at its end', () => {
  const t = next([A, B], {}, { density: 'touch' });
  const row = q('.pu-suggestions')!;
  const marks = (): string => ['over', 'begun', 'end'].filter((mark) => row.hasAttribute(`data-${mark}`)).join();
  assert.equal(marks(), 'end', 'all of it is seen');
  Object.defineProperty(row, 'clientWidth', { value: 200 });
  Object.defineProperty(row, 'scrollWidth', { value: 500 });
  t.set([A, B, C]);
  const scroll = (to: number): string => {
    row.scrollLeft = to;
    act(() => void row.dispatchEvent(new dom.Event('scroll')));
    return marks();
  };
  act(() => void dom.dispatchEvent(new dom.Event('resize')));
  assert.deepEqual([scroll(0), scroll(80), scroll(300), scroll(80), scroll(0)], ['over', 'over,begun', 'over,begun,end', 'over,begun', 'over']);
});

test('a row that was out of sight says that there is more of it as it is shown: a chat that was folded', () => {
  const resize = fakeResize();
  next([A, B, C], {}, { density: 'touch' });
  const row = q('.pu-suggestions')!;
  assert.deepEqual([row.hasAttribute('data-over'), row.hasAttribute('data-end')], [false, true]);
  Object.defineProperty(row, 'clientWidth', { value: 200 });
  Object.defineProperty(row, 'scrollWidth', { value: 500 });
  resize.fire(row);
  assert.deepEqual([row.hasAttribute('data-over'), row.hasAttribute('data-end')], [true, false]);
  resize.undo();
});

test('a row that scrolled under a finger fades at no end once it is a desk’s, which wraps', async () => {
  const t = next([A, B], {}, { density: 'touch' });
  const row = q('.pu-suggestions')!;
  Object.defineProperty(row, 'clientWidth', { value: 200 });
  Object.defineProperty(row, 'scrollWidth', { value: 500 });
  t.set([A, B, C]);
  assert.ok(row.hasAttribute('data-over'));
  // (What the page's regions become is heard a moment later.)
  await act(async () => void row.closest('[data-density]')!.setAttribute('data-density', 'compact'));
  assert.ok(!row.hasAttribute('data-over'));
});

// --------------------------------------------------------------------------------------------------- the server

test('what the server draws is made alive without a word, and nothing is drawn where nothing is given', async () => {
  const props = { onPick() {}, onDismiss() {} };
  assert.equal(renderToString(h(Suggestions, { ...props, items: [] })), '');
  const tree = h('div', { 'data-density': 'touch' }, h(Suggestions, { ...props, items: [step('a', { why: 'so' }), B] }));
  const html = renderToString(tree);
  assert.match(html, /role="toolbar"/);
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const errors: unknown[] = [];
  let root: Root;
  await act(async () => {
    root = hydrateRoot(host, tree, { onRecoverableError: (error) => void errors.push(error) });
  });
  assert.deepEqual([errors, says()], [[], ['Do a', 'Do b']]);
  act(() => root.unmount());
  host.remove();
});
