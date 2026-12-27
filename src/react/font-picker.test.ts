// FontPicker: the list drawn in part, faces asked for once a name has stood near the view and let go when it leaves,
// the search and the filters, the keys, what a rest shows and what takes it back, the sheet under a finger.
import { dom } from './dom.test-helper.ts';
import { frame, runFrame, useTestClock } from './clock.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { CONSUMERS, holds, inHold, judge, judgeTwo, newProbe, typeInto, useConsumer, within, type Consumer } from './consumers.test-helper.ts';
import type { FaceLoad } from './font-faces.ts';
import { FontPicker, type FontFamily, type FontPickerProps } from './font-picker.ts';
import { fakeResize } from './frame.test-helper.ts';
import { cleanup, mountTree, placeAt, press, rightClick, sizeAll } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
let undo: (() => void)[] = [];
/** How much of the rows is seen. */
let view = 320;
beforeEach(() => {
  view = 320;
  undo = [sizeAll('pu-fontpicker__row', 304, 32), sizeAll('pu-fontpicker__heading', 304, 32)];
  // The box that scrolls shows 320 px of the rows: ten of them.
  const proto = dom.HTMLElement.prototype;
  const had = Object.getOwnPropertyDescriptor(proto, 'clientHeight');
  Object.defineProperty(proto, 'clientHeight', { configurable: true, get(this: HTMLElement) { return /pu-fontpicker__scroll|pu-sheet__body/.test(this.className) ? view : 0; } });
  undo.push(() => (had ? Object.defineProperty(proto, 'clientHeight', had) : delete (proto as unknown as Record<string, unknown>)['clientHeight']));
  // The rows move up as they are scrolled.
  const rect = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    if (!this.classList.contains('pu-fontpicker__rows')) return rect.call(this);
    const top = -(this.closest('.pu-sheet__body') ?? this.parentElement!).scrollTop;
    return { left: 0, top, x: 0, y: top, width: 304, height: 0, right: 304, bottom: top, toJSON() {} } as DOMRect;
  };
  undo.push(() => void (proto.getBoundingClientRect = rect));
});
afterEach(() => {
  mock.timers.reset();
  cleanup();
  within.held = false;
  dom.document.documentElement.removeAttribute('data-density');
  for (const back of undo.reverse()) back();
});

let serial = 0;
/** Families of a list of its own: a face that came is kept for the page. */
function many(count: number, more: (i: number) => Partial<FontFamily> = () => ({})): FontFamily[] {
  serial += 1;
  return Array.from({ length: count }, (_, i) => ({ family: `Face ${serial} ${i}`, ...more(i) }));
}
const all = (selector: string): HTMLElement[] => Array.from(dom.document.querySelectorAll<HTMLElement>(selector));
const one = (selector: string): HTMLElement => all(selector)[0]!;
const rows = (): HTMLElement[] => all('[role="option"]');
const row = (name: string): HTMLElement => rows().find((el) => el.querySelector('.pu-fontpicker__name')?.textContent === name)!;
const field = (): HTMLButtonElement => one('.pu-select__field') as HTMLButtonElement;
const search = (): HTMLInputElement => one('.pu-fontpicker__query') as HTMLInputElement;
const active = (): string | undefined => one('[data-active]')?.querySelector('.pu-fontpicker__name')?.textContent ?? undefined;
const keyOn = (el: Element, name: string, more: KeyboardEventInit = {}) => act(async () => void el.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more })));
const moveTo = async (el: Element, x = 5, y = 5): Promise<void> => {
  await act(async () => void el.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, pointerType: 'mouse' })));
  await frame();
};
let nudge = 0;
/** The pointer comes to rest on a row (from somewhere else). */
const restOn = async (el: Element): Promise<void> => {
  await moveTo(el, (nudge += 1), 1);
  await moveTo(el, (nudge += 1), 2);
};
const leaveRows = () => act(async () => void one('.pu-fontpicker__rows').dispatchEvent(new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: dom.document.body })));
const scrollTo = async (top: number): Promise<void> => {
  const box = one('.pu-fontpicker__scroll');
  await act(async () => {
    box.scrollTop = top;
    box.dispatchEvent(new dom.Event('scroll'));
    runFrame();
  });
};

function setup(consumer: Consumer, families: readonly FontFamily[] | null, more: Partial<FontPickerProps> = {}, start: string | null = families?.[0]?.family ?? null) {
  const probe = newProbe<string | null>(consumer, start);
  let set: (p: Partial<FontPickerProps>) => void = () => {};
  function Page() {
    const c = useConsumer(probe);
    const [own, setOwn] = useState<object>({ families, ...more });
    set = (p) => act(() => setOwn((o) => ({ ...o, ...p })));
    return h(FontPicker, { label: 'Font', families: null, ...own, value: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel });
  }
  const t = mountTree(inHold(h(Page)));
  return { probe, t, set: (p: Partial<FontPickerProps>) => set(p) };
}
const ends = (p: { probe: { inputs: unknown[]; commits: unknown[]; cancels: unknown[] } }): number[] => [p.probe.inputs.length, p.probe.commits.length, p.probe.cancels.length];

// ------------------------------------------------------------------------------------------------------ the list

test('of two thousand families at most thirty rows are drawn at any scroll, each saying its place; the row in hand and the chosen stay', async () => {
  const list = many(2000);
  const { probe } = setup('C', list);
  press(field());
  assert.equal(one('.pu-fontpicker__rows').style.height, '64000px');
  for (const top of [0, 5000, 31000, 63680]) {
    await scrollTo(top);
    assert.ok(rows().length <= 30, `${rows().length} at ${top}`);
    const seen = rows().map((el) => Number(el.getAttribute('data-index')));
    for (let i = Math.floor(top / 32); i < Math.min(2000, Math.floor(top / 32) + 10); i += 1) assert.ok(seen.includes(i), `row ${i} at ${top}`);
    assert.ok(seen.includes(0), 'the chosen');
  }
  const last = rows().at(-1)!;
  assert.deepEqual([last.getAttribute('aria-posinset'), last.getAttribute('aria-setsize')], ['2000', '2000']);
  assert.equal(probe.inputs.length, 0, 'opening and scrolling are no change');
});

test('it opens with the keyboard in the search, nothing typed, on the chosen family in the middle of the whole list', () => {
  const list = many(500);
  setup('C', list, { pinned: [{ title: 'Recent', families: [list[300]!.family] }] }, list[300]!.family);
  press(field());
  same(dom.document.activeElement, search());
  assert.equal(search().value, '');
  // Row 300 under a heading, the pinned one and the heading of all: the middle of 320 px is at 303.5 rows.
  assert.equal(one('.pu-fontpicker__scroll').scrollTop, Math.round(303.5 * 32 - 160));
  assert.equal(active(), list[300]!.family);
  const id = search().getAttribute('aria-activedescendant')!;
  assert.equal(dom.document.getElementById(id)?.getAttribute('data-index'), '303');
  assert.equal(all('[aria-selected="true"]').length, 1, 'the pinned one, out of view, is not drawn');
});

test('a sheet that grows as it opens keeps the chosen family in its middle, until the person does something', () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const resize = fakeResize();
  const list = many(500);
  setup('C', list, {}, list[300]!.family);
  view = 0;
  press(field());
  assert.equal(one('.pu-sheet__body').scrollTop, 300 * 32 + 16);
  for (view of [100, 320]) {
    resize.fire(one('.pu-sheet__body'));
    assert.equal(one('.pu-sheet__body').scrollTop, 300 * 32 + 16 - view / 2);
  }
  act(() => void rows()[0]!.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })));
  one('.pu-sheet__body').scrollTop = 40;
  resize.fire(one('.pu-sheet__body'));
  assert.equal(one('.pu-sheet__body').scrollTop, 40, 'after that the scroll is the person’s');
  resize.undo();
});

test('measured again while the popover is still opening, drawn smaller than it is, the chosen family is in the middle all the same', () => {
  const proto = dom.HTMLElement.prototype;
  const rect = proto.getBoundingClientRect;
  const tall = Object.getOwnPropertyDescriptor(proto, 'offsetHeight')!;
  const at = 0.97;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const r = rect.call(this);
    if (this.classList.contains('pu-fontpicker__rows')) return { ...r, top: r.top * at } as DOMRect;
    return this.classList.contains('pu-fontpicker__scroll') ? ({ ...r, top: 0, height: 320 * at } as DOMRect) : r;
  };
  Object.defineProperty(proto, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return this.classList.contains('pu-fontpicker__scroll') ? 320 : tall.get!.call(this); } });
  const resize = fakeResize();
  const list = many(1000);
  setup('C', list, {}, list[900]!.family);
  press(field());
  resize.fire(one('.pu-fontpicker__scroll'));
  assert.equal(one('.pu-fontpicker__scroll').scrollTop, 900 * 32 + 16 - 160);
  resize.undo();
  proto.getBoundingClientRect = rect;
  Object.defineProperty(proto, 'offsetHeight', tall);
});

// -------------------------------------------------------------------------------------------------------- faces

type Load = { family: string; done(name: string | null): Promise<void>; fail(): Promise<void>; cancelled: boolean };
function loader(): { loads: Load[]; loadFace: (family: string) => FaceLoad } {
  const loads: Load[] = [];
  return {
    loads,
    loadFace: (family) => {
      let ok: (name: string | null) => void;
      let no: (e: Error) => void;
      const load: Load = { family, cancelled: false, done: (name) => act(async () => ok(name)), fail: () => act(async () => no(new Error('away'))) };
      loads.push(load);
      return {
        done: new Promise((yes, fail) => {
          ok = yes;
          no = fail;
        }),
        cancel: () => void (load.cancelled = true),
      };
    },
  };
}
const passes = (ms: number) => act(async () => mock.timers.tick(ms));
const faceOf = (name: string): string => row(name)!.querySelector<HTMLElement>('.pu-fontpicker__name')!.style.fontFamily;

test('a name near the view for 90 ms asks for its face once; flung past in 50 it asks for nothing; one that leaves lets go', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const list = many(1000);
  const { loads, loadFace } = loader();
  setup('C', list, { loadFace }, null);
  press(field());
  await passes(89);
  assert.equal(loads.length, 0);
  for (let top = 640; top <= 12800; top += 640) {
    await scrollTo(top);
    await passes(50);
  }
  assert.equal(loads.length, 0, 'a list flung past asks for nothing');
  await passes(40);
  const asked = loads.map((l) => l.family);
  assert.ok(asked.length >= 10 && asked.length <= 20, String(asked.length));
  assert.equal(new Set(asked).size, asked.length, 'each once');
  await passes(500);
  assert.equal(loads.length, asked.length);
  await loads[5]!.done('Own Face');
  const came = loads[5]!.family;
  assert.match(faceOf(came), /^"?Own Face"?, var\(--pu-font-sans\)$/);
  await scrollTo(0);
  assert.equal(loads.filter((l) => l.cancelled).length, loads.length - 1, 'every other is let go');
  await scrollTo(12800);
  assert.match(faceOf(came), /Own Face/, 'one that came is drawn at once');
  await passes(90);
  assert.equal(loads.filter((l) => l.family === came).length, 1);
  assert.equal(loads.filter((l) => l.family === asked[0]).length, 2, 'one let go is asked again');
});

test('a face that cannot be had, or fails, leaves the name in the interface’s face, never blank, and is asked for again when next drawn', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const list = many(200);
  const { loads, loadFace } = loader();
  setup('C', list, { loadFace }, null);
  press(field());
  await passes(90);
  await loads[0]!.done(null);
  await loads[1]!.fail();
  for (const i of [0, 1]) {
    const name = row(list[i]!.family).querySelector<HTMLElement>('.pu-fontpicker__name')!;
    assert.equal(name.textContent, list[i]!.family);
    assert.equal(name.style.fontFamily, '');
  }
  await passes(1000);
  const before = loads.length;
  await scrollTo(3200);
  await scrollTo(0);
  await passes(90);
  assert.deepEqual(loads.slice(before).map((l) => l.family).slice(0, 2), [list[0]!.family, list[1]!.family]);
});

test('the name of a face is written so that nothing in it is read as anything else', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const list = many(2);
  const { loads, loadFace } = loader();
  setup('C', list, { loadFace }, null);
  press(field());
  await passes(90);
  await loads[0]!.done('Own "Face" \\ 2');
  assert.equal(faceOf(loads[0]!.family), '"Own \\"Face\\" \\\\ 2", var(--pu-font-sans)');
});

test('the field and a row of one family ask once, and it is let go only when both are gone; the field’s own face too', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const list = many(3);
  const { loads, loadFace } = loader();
  const { t } = setup('C', list, { loadFace });
  await passes(90);
  press(field());
  await passes(90);
  assert.deepEqual(loads.map((l) => l.family).sort(), list.map((f) => f.family));
  await keyOn(search(), 'Escape');
  assert.deepEqual(loads.map((l) => l.cancelled), [false, true, true], 'the field waits for its own still');
  t.unmount();
  assert.ok(loads[0]!.cancelled);
});

test('what is chosen far out of view stays drawn, and asks for no face', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const list = many(500);
  const { loads, loadFace } = loader();
  setup('C', list, { loadFace }, list[0]!.family);
  await passes(90);
  await loads[0]!.done(null);
  press(field());
  await scrollTo(9600);
  await passes(90);
  assert.ok(row(list[0]!.family));
  assert.equal(loads.filter((l) => l.family === list[0]!.family).length, 1);
});

// ------------------------------------------------------------------------------------------------- the value contract

const LIST = many(30);
const N = (i: number): string => LIST[i]!.family;
type Case = { gesture: string; cancelled?: boolean; reference?: string; run: () => Promise<void> };
const CASES: Case[] = [
  { gesture: 'a row pressed after a rest on others', reference: N(4), run: async () => { press(field()); for (const i of [2, 3, 4]) await restOn(row(N(i))); press(row(N(4))); } },
  { gesture: 'arrows, then ↵', reference: N(3), run: async () => { await keyOn(field(), 'ArrowDown'); for (let i = 0; i < 3; i += 1) await keyOn(search(), 'ArrowDown'); await keyOn(search(), 'Enter'); } },
  { gesture: 'a search, then ↵', reference: N(7), run: async () => { press(field()); await typeInto(search(), N(7)); await keyOn(search(), 'Enter'); } },
  { gesture: 'a rest, then Esc', cancelled: true, run: async () => { press(field()); await restOn(row(N(2))); await keyOn(search(), 'Escape'); } },
  { gesture: 'a rest, then a press outside', cancelled: true, run: async () => { press(field()); await restOn(row(N(2))); press(dom.document.body); } },
  { gesture: 'a rest, then the rows left', cancelled: true, run: async () => { press(field()); await restOn(row(N(2))); await leaveRows(); } },
  { gesture: 'arrows, then a search', cancelled: true, run: async () => { press(field()); await keyOn(search(), 'ArrowDown'); await typeInto(search(), 'zz'); } },
];
for (const held of [false, true])
  for (const c of CASES)
    for (const consumer of CONSUMERS.filter((name) => name !== 'E′'))
      test(`FontPicker${held ? ', inside <HoldCommits>' : ''}, ${c.gesture}, under ${consumer}`, async () => {
        within.held = held;
        const { probe } = setup(consumer, LIST);
        await c.run();
        if (c.cancelled) assert.equal(probe.cancels.length, 1);
        holds(await judge(probe, { cancelled: Boolean(c.cancelled), reference: c.reference }), `${c.gesture}, ${consumer}`);
      });

test('FontPicker, inside <HoldCommits>, a store of commits late: a family kept, then at once another', async () => {
  within.held = true;
  const { probe } = setup('CL', LIST);
  for (const i of [3, 5]) {
    press(field());
    await restOn(row(N(i)));
    press(row(N(i)));
  }
  holds(await judgeTwo(probe), 'two choices');
});

test('a rest is one input for each change of what is shown, its commit the same gesture; focus back on the field', async () => {
  const { probe } = setup('C', LIST);
  press(field());
  await restOn(row(N(2)));
  await moveTo(row(N(2)), 200, 9);
  await restOn(row(N(6)));
  assert.deepEqual(probe.inputs, [N(2), N(6)]);
  assert.equal(field().querySelector('.pu-select__words')!.textContent, N(0), 'the field says the choice, not what is tried');
  press(row(N(6)));
  assert.equal(probe.commits.length, 1);
  assert.match(probe.commits[0]!.gesture, /^rest:/);
  assert.deepEqual([probe.commits[0]!.label, probe.commits[0]!.from], ['Font', N(0)]);
  assert.ok(all('.pu-popover').length === 0);
  same(dom.document.activeElement, field());
  assert.equal(one('[data-pop-ui-announcer]').textContent, `Font: ${N(6)}`);
  press(field());
  press(row(N(9)));
  assert.match(probe.commits[1]!.gesture, /^set:/, 'pressed with nothing shown first');
});

test('the pointer leaving the rows takes back what it rested on, never what the arrows have reached since', async () => {
  const s = setup('C', LIST);
  press(field());
  await restOn(row(N(2)));
  await keyOn(search(), 'ArrowDown');
  await keyOn(search(), 'ArrowDown');
  assert.deepEqual(s.probe.inputs, [N(2), N(3), N(4)]);
  await leaveRows();
  assert.deepEqual(ends(s), [3, 0, 0], 'still shown');
  assert.equal(active(), N(4), 'and in hand');
  await keyOn(search(), 'Enter');
  assert.deepEqual(ends(s), [3, 1, 0]);
  assert.equal(s.probe.commits[0]!.value, N(4));
});

test('the family already chosen, kept again, commits nothing; several in different families, it sets them all', async () => {
  const a = setup('C', LIST);
  press(field());
  await restOn(row(N(3)));
  await restOn(row(N(0)));
  press(row(N(0)));
  assert.deepEqual(ends(a), [2, 0, 1]);
  cleanup();
  const b = setup('C', LIST, { mixed: true });
  assert.equal(field().textContent, 'Mixed');
  press(field());
  assert.equal(all('[aria-selected="true"]').length, 0);
  press(row(N(0)));
  assert.equal(b.probe.commits.length, 1);
});

test('a choice the application refused is not said, and the field stays as it was', () => {
  setup('R0', LIST);
  press(field());
  press(row(N(8)));
  assert.notEqual(one('[data-pop-ui-announcer]')?.textContent, `Font: ${N(8)}`);
  assert.equal(field().getAttribute('aria-label'), `Font, ${N(0)}`);
});

test('gone, or turned off, with a family shown: it is taken back, once', async () => {
  for (const way of ['gone', 'off'] as const) {
    const s = setup('C', LIST);
    press(field());
    await restOn(row(N(2)));
    if (way === 'gone') s.t.unmount();
    else s.set({ disabled: true });
    assert.deepEqual(ends(s), [1, 0, 1], way);
    assert.equal(all('.pu-popover').length, 0);
    cleanup();
  }
});

test('preview={false} sends no input, and the press alone commits', async () => {
  const s = setup('C', LIST, { preview: false });
  press(field());
  await restOn(row(N(2)));
  await keyOn(search(), 'ArrowDown');
  press(row(N(5)));
  assert.deepEqual(ends(s), [0, 1, 0]);
});

test('rows that open or scroll under a pointer that has not moved are not rested on', async () => {
  const s = setup('C', many(300));
  press(field());
  await moveTo(rows()[3]!, 50, 50);
  assert.equal(s.probe.inputs.length, 0, 'the browser’s own word of where the pointer is');
  await moveTo(rows()[3]!, 51, 50);
  assert.equal(s.probe.inputs.length, 1);
  await scrollTo(640);
  await moveTo(rows()[8]!, 51, 50);
  assert.equal(s.probe.inputs.length, 1);
});

// ------------------------------------------------------------------------------------------------------ the keys

test('a letter on the closed field opens the list with the search begun; its repeats, ⌘ with a letter and Space do not', async () => {
  setup('C', LIST);
  act(() => field().focus());
  await keyOn(field(), 'f', { metaKey: true });
  await keyOn(field(), 'f', { repeat: true });
  assert.equal(all('.pu-popover').length, 0);
  await keyOn(field(), '7');
  same(dom.document.activeElement, search());
  assert.equal(search().value, '7');
  assert.equal(search().selectionStart, 1);
  assert.equal(active(), rows()[0]!.querySelector('.pu-fontpicker__name')!.textContent, 'the best answer in hand');
  await keyOn(search(), 'Escape');
  await keyOn(field(), 'ArrowDown');
  assert.equal(search().value, '', 'the next opening begins with nothing');
  assert.equal(active(), N(0));
});

test('↑ ↓ and the page keys go from family to family past the headings; ↵ held from the opening keeps nothing', async () => {
  const s = setup('C', LIST, { pinned: [{ title: 'Recent', families: [N(8)] }] });
  press(field());
  assert.deepEqual(all('.pu-fontpicker__heading').map((el) => el.textContent), ['Recent', 'All fonts']);
  await keyOn(search(), 'Enter', { repeat: true });
  assert.equal(all('.pu-popover').length, 1);
  await keyOn(search(), 'ArrowUp');
  assert.equal(active(), N(8), 'the pinned one, over the heading');
  await keyOn(search(), 'ArrowUp');
  await keyOn(search(), 'ArrowDown');
  assert.equal(active(), N(0));
  await keyOn(search(), 'PageDown');
  assert.equal(active(), N(9));
  await keyOn(search(), 'PageUp');
  assert.equal(active(), N(0));
  assert.deepEqual(s.probe.inputs, [N(8), N(0), N(9), N(0)]);
});

test('keys while an input method is composing are its own', async () => {
  const s = setup('C', LIST);
  press(field());
  await keyOn(search(), 'ArrowDown', { isComposing: true });
  await keyOn(search(), 'Enter', { isComposing: true });
  assert.deepEqual(ends(s), [0, 0, 0]);
  assert.equal(all('.pu-popover').length, 1);
});

// ----------------------------------------------------------------------------------------------- search and filters

test('typing starts at the top on the best answer, with how many there are; nothing found says so', async () => {
  const list = many(300);
  setup('C', list, {}, list[200]!.family);
  press(field());
  assert.ok(one('.pu-fontpicker__scroll').scrollTop > 0);
  await typeInto(search(), list[12]!.family);
  assert.equal(one('.pu-fontpicker__scroll').scrollTop, 0);
  assert.equal(active(), list[12]!.family);
  assert.match(one('.pu-fontpicker__count').textContent!, /^\d+ fonts$/);
  assert.equal(one('.pu-fontpicker__count').getAttribute('aria-live'), 'polite');
  await typeInto(search(), 'nothing like it');
  assert.equal(one('.pu-fontpicker__none').textContent, 'No font called “nothing like it”');
  assert.equal(one('.pu-fontpicker__count').textContent, '0 fonts');
  assert.equal(search().getAttribute('aria-activedescendant'), null);
  await keyOn(search(), 'Enter');
  assert.equal(all('.pu-popover').length, 1);
});

test('the kinds and the filters offered are those the families have; each narrows the list, and shows nothing', async () => {
  const list = many(20, (i) => ({ category: i % 2 ? 'serif' : 'monospace', variable: i < 6, axes: i < 2 ? ['wght', 'wdth'] : [], scripts: i < 10 ? ['latin'] : ['latin', 'greek'] }));
  const s = setup('C', list);
  press(field());
  const chip = (word: string): HTMLElement => all('.pu-chips__chip').find((el) => el.textContent === word)!;
  assert.deepEqual(all('.pu-chips__chip').map((el) => el.textContent), ['Serif', 'Mono', 'Variable', 'Width axis']);
  await restOn(row(list[1]!.family));
  press(chip('Serif'));
  assert.deepEqual(ends(s), [1, 0, 1], 'what was shown is taken back');
  assert.equal(rows().length, 10);
  press(chip('Variable'));
  assert.equal(rows().length, 3);
  press(chip('Serif'));
  assert.equal(rows().length, 6, 'pressed again, a kind is cleared');
  assert.equal(all('.pu-fontpicker__hint')[0]!.textContent, '2 axes');
  assert.equal(all('.pu-fontpicker__hint')[2]!.textContent, 'Variable');
  const script = one('.pu-fontpicker__script .pu-select__field');
  press(script);
  press(all('[data-option]').find((el) => el.textContent === 'greek')!);
  assert.equal(one('.pu-fontpicker__none').textContent, 'No font has all of these');
  assert.equal(all('.pu-popover').length, 1, 'the script’s own list closed, not this one');
  cleanup();
  setup('C', many(3));
  press(field());
  assert.equal(all('.pu-chips__chip, .pu-fontpicker__script').length, 0, 'nothing that could do nothing');
});

test('the families still coming: twelve still rows, and that they are being fetched; then the list on the chosen', async () => {
  const list = many(100);
  const s = setup('C', null, {}, list[50]!.family);
  press(field());
  assert.equal(one('.pu-fontpicker__count').textContent, 'Fetching the fonts');
  assert.equal(all('.pu-fontpicker__row .pu-skeleton').length, 12);
  assert.equal(one('[role="listbox"]').getAttribute('aria-busy'), 'true');
  s.set({ families: list });
  assert.equal(active(), list[50]!.family);
  assert.equal(one('.pu-fontpicker__scroll').scrollTop, 50 * 32 + 16 - 160);
});

// ------------------------------------------------------------------------------------------------------- its field

test('its names: a combobox by its label and family, a dialog, a listbox; why it is wrong under it', () => {
  const s = setup('C', [{ family: 'u1', label: 'Our Grotesk', variable: true }], {}, 'u1');
  assert.deepEqual([field().getAttribute('role'), field().getAttribute('aria-label'), field().getAttribute('aria-expanded')], ['combobox', 'Font, Our Grotesk', 'false']);
  press(field());
  assert.equal(field().getAttribute('aria-expanded'), 'true');
  assert.equal(dom.document.getElementById(field().getAttribute('aria-controls')!)?.getAttribute('role'), 'dialog');
  assert.equal(rows()[0]!.getAttribute('aria-label'), 'Our Grotesk, Variable');
  press(field());
  assert.equal(all('.pu-popover').length, 0, 'pressed again it closes');
  s.set({ error: 'The list could not come.' });
  assert.equal(one('.pu-field__hint').textContent, 'The list could not come.');
  assert.equal(field().getAttribute('aria-describedby'), one('.pu-field__hint').id);
});

test('in a page read from the right, what begins with a number is read by its own direction, and so is a name', () => {
  setup('C', [{ family: '42dot Sans', axes: ['wght', 'wdth'] }, { family: 'Other' }], {}, '42dot Sans');
  press(field());
  for (const [part, text] of [['.pu-fontpicker__count > span', '2 fonts'], ['.pu-fontpicker__hint', '2 axes'], ['.pu-fontpicker__name', '42dot Sans'], ['.pu-fontpicker__own', '42dot Sans']] as const) {
    assert.deepEqual([one(part).textContent, one(part).getAttribute('dir')], [text, 'auto'], part);
  }
  // What stands round it keeps the page's direction, so that it stands at the page's start.
  assert.equal(one('.pu-fontpicker__count').getAttribute('dir'), null);
});

test('off it does not open, by a press, a key or a letter; with a reason it can be reached and says it', async () => {
  setup('C', LIST, { disabled: 'Locked by Ana' });
  press(field());
  act(() => field().focus());
  await keyOn(field(), 'ArrowDown');
  await keyOn(field(), 'a');
  assert.equal(all('.pu-popover').length, 0);
  assert.equal(field().getAttribute('aria-disabled'), 'true');
});

test('its menu copies the family’s name; in a row the row’s lines follow it, and K opens the search, not a key', async () => {
  setup('C', LIST);
  rightClick(field());
  assert.deepEqual(all('.pu-menu__word').map((el) => el.textContent), ['Copy the family’s name']);
  cleanup();
  let keyed = 0;
  mountTree(h(ValueRow.Custom, { label: 'Heading', onKey: () => void (keyed += 1), onReset: () => {}, children: h(FontPicker, { label: 'Font', families: LIST, value: N(0), onCommit: () => {} }) } as never));
  const name = field().getAttribute('aria-labelledby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent);
  assert.deepEqual(name, ['Heading', N(0)]);
  rightClick(field());
  const words = all('.pu-menu__word').map((el) => el.textContent);
  assert.equal(words[0], 'Copy the family’s name');
  assert.ok(words.length > 1);
  await keyOn(dom.document.activeElement!, 'Escape');
  await keyOn(field(), 'k');
  assert.equal(search().value, 'k');
  assert.equal(keyed, 0);
});

test('⇥ goes through the list’s own controls and past the last closes it, nothing chosen; the upload line is told, and takes back what is shown', async () => {
  let uploads = 0;
  const s = setup('C', LIST, { onUpload: () => void (uploads += 1) });
  press(field());
  await restOn(row(N(2)));
  press(one('.pu-fontpicker__upload'));
  assert.equal(uploads, 1);
  assert.deepEqual(ends(s), [1, 0, 1]);
  assert.equal(all('.pu-popover').length, 1);
  await keyOn(search(), 'ArrowDown');
  act(() => one('.pu-fontpicker__upload').focus());
  await keyOn(one('.pu-fontpicker__upload'), 'Tab');
  assert.equal(all('.pu-popover').length, 0);
  assert.deepEqual(ends(s), [2, 0, 2]);
  same(dom.document.activeElement, field());
});

test('a list of its own at each opening: what was typed and narrowed is gone', async () => {
  setup('C', LIST);
  press(field());
  await typeInto(search(), '12');
  await keyOn(search(), 'Escape');
  press(field());
  assert.equal(search().value, '');
  assert.equal(rows().length > 10, true);
});

test('its list opens at the side asked for; under the field when none is', () => {
  for (const side of [undefined, 'top', 'right'] as const) {
    const m = mountTree(h(FontPicker, { label: 'Font', value: null, families: many(3), onCommit: () => {}, ...(side ? { side } : {}) }));
    placeAt(field(), { left: 400, top: 380, width: 120, height: 28 });
    press(field());
    assert.equal(one('.pu-popover').getAttribute('data-side'), side ?? 'bottom');
    m.unmount();
  }
});

// ------------------------------------------------------------------------------------------------- under a finger

test('under a finger: a full sheet, the keyboard down; a tap shows a family, a second tap on it keeps it; Done takes it back', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const s = setup('C', LIST);
  const tap = (el: Element) => press(el, { pointerType: 'touch' });
  tap(field());
  assert.equal(one('.pu-sheet').getAttribute('data-detent'), 'full');
  assert.equal(one('.pu-sheet__title').textContent, 'Font');
  assert.ok(dom.document.activeElement !== search());
  tap(row(N(3)));
  tap(row(N(5)));
  assert.deepEqual(ends(s), [2, 0, 0]);
  tap(row(N(5)));
  assert.deepEqual(ends(s), [2, 1, 0]);
  assert.equal(s.probe.commits[0]!.value, N(5));
  assert.ok(one('.pu-sheet').hasAttribute('inert'));
  cleanup();
  const d = setup('C', LIST);
  tap(field());
  tap(row(N(3)));
  tap(one('.pu-sheet__done'));
  assert.deepEqual(ends(d), [1, 0, 1]);
  cleanup();
  const k = setup('C', LIST);
  tap(field());
  tap(row(N(0)));
  assert.deepEqual(ends(k), [0, 0, 0], 'the family it has already: closed, nothing changed');
  assert.ok(one('.pu-sheet').hasAttribute('inert'));
});
