// Chips: one choice a radio group whose arrows choose, a press, a held arrow or arrows held together one commit; several
// a group of toggle buttons whose arrows move focus alone; clearable; a press that changes nothing; one tab stop; the
// count in the name; some, off with its reason, loading; the row that scrolls; the form's inputs; the menus round it.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, rightClick } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { drawnAsTold } from './frame.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { Chips, type ChipOption, type ChipsProps } from './chips.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { MessagesProvider } from './messages-provider.ts';
import { showWhole } from './side-scroll.ts';
import { ValueRow, type CustomRowProps } from './value-row.ts';
import type { Commit } from './types.ts';
import { HeartIcon } from '../icons/icons.ts';

useTestClock();
afterEach(cleanup);

const KINDS: ChipOption[] = [
  { value: 'text', label: 'Text', count: 12, hue: 1 },
  { value: 'shape', label: 'Shapes', count: 3, hue: 5 },
  { value: 'heart', icon: HeartIcon, name: 'Favourites' },
  { value: 'sound', label: 'Sounds', disabled: 'No sound here' },
  { value: 'film', label: 'Films' },
  { value: 'old', label: 'Old', disabled: true },
];
type Got = { commits: Commit<unknown>[]; inputs: unknown[]; cancels: unknown[] };
const got = (): Got => ({ commits: [], inputs: [], cancels: [] });

function One(props: { got: Got; start?: string | null; more?: Partial<ChipsProps> }) {
  const [value, setValue] = useState<string | null>(props.start === undefined ? 'text' : props.start);
  return h(Chips, {
    label: 'Kinds',
    options: KINDS,
    value,
    onInput: (v: string | null) => props.got.inputs.push(v),
    onCancel: (v: string | null) => props.got.cancels.push(v),
    onCommit: (c: Commit<string | null>) => {
      props.got.commits.push(c);
      setValue(c.value);
    },
    ...props.more,
  } as ChipsProps);
}
function Many(props: { got: Got; start?: string[]; more?: Partial<ChipsProps> }) {
  const [value, setValue] = useState<readonly string[]>(props.start ?? []);
  return h(Chips, {
    label: 'Kinds',
    multiple: true,
    options: KINDS,
    value,
    onCommit: (c: Commit<readonly string[]>) => {
      props.got.commits.push(c);
      setValue(c.value);
    },
    ...props.more,
  } as ChipsProps);
}

const chip = (n: number) => dom.document.querySelectorAll<HTMLElement>('.pu-chips__chip')[n]!;
const click = (el: Element) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
const down = (el: Element, name: string, repeat = false) => act(() => key(el, 'keydown', name, { repeat }));
const up = (el: Element, name: string) => act(() => key(el, 'keyup', name));
const tap = (name: string) => {
  down(dom.document.activeElement!, name);
  up(dom.document.activeElement!, name);
};
const at = () => dom.document.activeElement?.getAttribute('aria-label') ?? dom.document.activeElement?.textContent;
const on = () => [...dom.document.querySelectorAll('.pu-chips__chip[data-on]')].map((c) => c.querySelector('.pu-chips__word')?.textContent);
const stops = () => [...dom.document.querySelectorAll<HTMLElement>('.pu-chips__chip')].filter((c) => c.tabIndex === 0).map((c) => c.textContent);
const values = (g: Got) => g.commits.map((c) => [c.value, c.from]);

test('one choice: a radio group named by its label; a press commits the new value with the one before, once', () => {
  const g = got();
  const m = mount(h(One, { got: g }));
  assert.equal(m.find('[role="radiogroup"]')!.getAttribute('aria-label'), 'Kinds');
  assert.deepEqual([...m.all('[role="radio"]')].map((c) => c.getAttribute('aria-checked')), ['true', 'false', 'false', 'false', 'false', 'false']);
  click(chip(1));
  assert.deepEqual(values(g), [['shape', 'text']]);
  assert.match(g.commits[0]!.gesture, /^set:\d+$/);
  assert.equal(g.commits[0]!.label, 'Kinds');
  assert.deepEqual(on(), ['Shapes']);
  click(chip(1));
  assert.equal(g.commits.length, 1, 'a press on the chosen chip changes nothing');
  click(chip(3));
  click(chip(5));
  assert.equal(g.commits.length, 1, 'nor does one on a chip that is off');
});

test('clearable: a press on the chosen chip gives null', () => {
  const g = got();
  mount(h(One, { got: g, more: { clearable: true } as Partial<ChipsProps> }));
  click(chip(0));
  assert.deepEqual(values(g), [[null, 'text']]);
  assert.deepEqual(on(), []);
  click(chip(0));
  assert.deepEqual(values(g)[1], ['text', null]);
});

test('several: toggle buttons; a press adds a chip or takes it out, one commit each', () => {
  const g = got();
  const m = mount(h(Many, { got: g, start: ['shape'] }));
  assert.ok(m.find('[role="group"][aria-label="Kinds"]') !== null);
  assert.deepEqual(m.all('.pu-chips__chip').map((c) => c.getAttribute('aria-pressed')), ['false', 'true', 'false', 'false', 'false', 'false']);
  click(chip(0));
  click(chip(1));
  assert.deepEqual(values(g), [
    [['shape', 'text'], ['shape']],
    [['text'], ['shape', 'text']],
  ]);
  assert.notEqual(g.commits[0]!.gesture, g.commits[1]!.gesture);
});

test('one choice: an arrow moves the choice and the focus, one commit a press, past what is off, round the end', () => {
  const g = got();
  mount(h(One, { got: g }));
  act(() => chip(0).focus());
  tap('ArrowRight');
  tap('ArrowDown');
  tap('ArrowRight');
  tap('ArrowRight');
  assert.deepEqual(values(g), [['shape', 'text'], ['heart', 'shape'], ['film', 'heart'], ['text', 'film']]);
  assert.equal(at(), 'Text, 12');
  tap('ArrowLeft');
  assert.deepEqual(values(g).at(-1), ['film', 'text']);
  tap('Home');
  tap('End');
  assert.deepEqual(values(g).slice(-2), [['text', 'film'], ['film', 'text']]);
  tap('End');
  assert.equal(g.commits.length, 7, 'End on the last changes nothing');
});

test('one choice: a held arrow is one gesture: each step an input, one commit at the release; it stops at the end', () => {
  const g = got();
  mount(h(One, { got: g }));
  act(() => chip(0).focus());
  down(chip(0), 'ArrowRight');
  for (let i = 0; i < 6; i += 1) down(dom.document.activeElement!, 'ArrowRight', true);
  assert.equal(g.commits.length, 0);
  assert.deepEqual(g.inputs.slice(0, 3), ['shape', 'heart', 'film']);
  assert.ok(g.inputs.slice(3).every((v) => v === 'film'), 'held at the end');
  assert.deepEqual(on(), ['Films'], 'drawn chosen as it goes');
  up(dom.document.activeElement!, 'ArrowRight');
  assert.deepEqual(values(g), [['film', 'text']]);
});

test('Esc takes a held arrow back: nothing committed, one cancel, the focus where it began', () => {
  const g = got();
  mount(h(One, { got: g }));
  act(() => chip(0).focus());
  down(chip(0), 'ArrowRight');
  down(dom.document.activeElement!, 'Escape');
  up(dom.document.activeElement!, 'ArrowRight');
  assert.deepEqual([g.commits.length, g.cancels], [0, ['text']]);
  same(dom.document.activeElement, chip(0));
  assert.deepEqual(on(), ['Text']);
});

test('taken away under a held arrow: one cancel, no commit; the focus leaving under one: its commit', () => {
  const g = got();
  const m = mount(h(One, { got: g }));
  act(() => chip(0).focus());
  down(chip(0), 'ArrowRight');
  m.unmount();
  assert.deepEqual([g.commits.length, g.cancels], [0, ['text']]);
  const b = got();
  mount(h(One, { got: b }));
  act(() => chip(0).focus());
  down(chip(0), 'ArrowRight');
  act(() => (dom.document.activeElement as HTMLElement).blur());
  assert.deepEqual([values(b), b.cancels], [[['shape', 'text']], []]);
});

test('several: the arrows move the focus alone, onto a chip that says why it is off too; its reason is its description', () => {
  const g = got();
  mount(h(Many, { got: g }));
  act(() => chip(0).focus());
  const seen: (string | null | undefined)[] = [];
  for (let i = 0; i < 5; i += 1) {
    tap('ArrowRight');
    seen.push(at());
  }
  assert.deepEqual(seen, ['Shapes, 3', 'Favourites', 'SoundsNo sound here', 'Films', 'Text, 12'], 'past the one off with no reason');
  assert.equal(g.commits.length, 0);
  const why = chip(3).getAttribute('aria-describedby')!;
  assert.equal(dom.document.getElementById(why)!.textContent, 'No sound here');
  assert.equal(chip(3).getAttribute('aria-disabled'), 'true');
  assert.ok(chip(5).hasAttribute('disabled') && !chip(3).hasAttribute('disabled'));
});

test('↑ and ↓ go across the rows the chips have wrapped onto, to the nearest; past the last row nowhere', () => {
  const g = got();
  mount(h(Many, { got: g }));
  // Three to a row, 50 px each.
  [...dom.document.querySelectorAll<HTMLElement>('.pu-chips__chip')].forEach((c, i) => {
    const box = { left: (i % 3) * 54, top: Math.floor(i / 3) * 28, width: 50, height: 24 };
    c.getBoundingClientRect = () => ({ ...box, x: box.left, y: box.top, right: box.left + 50, bottom: box.top + 24, toJSON() {} }) as DOMRect;
  });
  act(() => chip(1).focus());
  tap('ArrowDown');
  assert.equal(at(), 'Films');
  tap('ArrowDown');
  assert.equal(at(), 'Films');
  tap('ArrowUp');
  assert.equal(at(), 'Shapes, 3');
});

test('right to left, → goes to the chip before', () => {
  const g = got();
  mount(h('div', { dir: 'rtl' }, h(One, { got: g, start: 'shape' })));
  act(() => chip(1).focus());
  tap('ArrowRight');
  tap('ArrowLeft');
  assert.deepEqual(values(g), [['text', 'shape'], ['shape', 'text']]);
});

test('one tab stop: the chosen chip, or the first; while the keyboard is in the group, the chip it is on', () => {
  const m = mount(h(Many, { got: got(), start: ['shape', 'film'] }));
  assert.deepEqual(stops(), ['Shapes3']);
  act(() => chip(1).focus());
  tap('ArrowRight');
  assert.deepEqual(stops(), [''], 'the icon’s');
  act(() => (dom.document.activeElement as HTMLElement).blur());
  assert.deepEqual(stops(), ['Shapes3']);
  m.unmount();
  mount(h(Many, { got: got() }));
  assert.deepEqual(stops(), ['Text12']);
});

test('↵ held presses once; ↵ and Space go no further than the chip', () => {
  let heard = 0;
  mount(h('div', { onKeyDown: () => void (heard += 1) }, h(Many, { got: got() })));
  const enter = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' });
  fire(chip(0), enter);
  assert.equal(enter.defaultPrevented, false, 'the browser presses the button by it');
  const held = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', repeat: true });
  fire(chip(0), held);
  assert.equal(held.defaultPrevented, true, 'and not again while it is held');
  down(chip(0), ' ');
  assert.equal(heard, 0);
});

test('a count is said after the name and hidden from readers where it hangs; some is said, and a press adds it', () => {
  const g = got();
  mount(h(Many, { got: g, more: { options: [{ value: 'a', label: 'Text', count: 12, mixed: true }] } }));
  assert.equal(chip(0).getAttribute('aria-label'), 'Text, 12');
  assert.equal(chip(0).querySelector('.pu-chips__count')!.getAttribute('aria-hidden'), 'true');
  assert.equal(chip(0).getAttribute('aria-pressed'), 'mixed');
  assert.equal(dom.document.getElementById(chip(0).getAttribute('aria-describedby')!)!.textContent, 'some');
  click(chip(0));
  assert.deepEqual(values(g), [[['a'], []]]);
  assert.equal(chip(0).getAttribute('aria-pressed'), 'true', 'chosen, whatever `mixed` still says');
});

test('a count hangs at the corner, given its room in figures; in line it follows its word, and is written as `writeCount` says; a reader hears the number', () => {
  const options = [{ value: 'a', label: 'Text', count: 133155, icon: HeartIcon }, { value: 'b', label: 'Shape' }];
  const m = mount(h(One, { got: got(), start: 'a', more: { options } }));
  const inside = () => [...chip(0).children].map((x) => x.className.split(' ')[0]);
  const digits = () => chip(0).style.getPropertyValue('--pu-chips-digits');
  assert.deepEqual([m.find('.pu-chips')!.getAttribute('data-counts'), inside(), digits()], [null, ['pu-chips__icon', 'pu-chips__word', 'pu-chips__count'], '6']);
  cleanup();
  const short = (n: number) => `${Math.floor(n / 1000)}k`;
  mount(h(One, { got: got(), start: 'a', more: { options, writeCount: short } }));
  assert.deepEqual([chip(0).textContent, digits(), chip(0).getAttribute('aria-label')], ['Text133k', '4', 'Text, 133155']);
  cleanup();
  const line = mount(h(One, { got: got(), start: 'a', more: { options, counts: 'inline', writeCount: short } }));
  assert.deepEqual([line.find('.pu-chips')!.getAttribute('data-counts'), inside(), digits()], ['inline', ['pu-chips__icon', 'pu-chips__text'], '']);
  assert.deepEqual([...chip(0).querySelector('.pu-chips__text')!.children].map((x) => x.textContent), ['Text', '133k']);
  assert.equal(chip(0).getAttribute('aria-label'), 'Text, 133155');
  assert.deepEqual([...chip(1).children].map((x) => x.textContent), ['Shape'], 'one with no count is its word alone');
});

test('chips under headings: each written once, before the first of those that share it and hidden from readers, who hear it with each chip; where they end, the rest are apart', () => {
  const g = got();
  const options: ChipOption[] = [
    { value: 'all', label: 'All' },
    { value: 'head', label: 'Headlines', under: 'Words' },
    { value: 'sub', label: 'Subtitles', under: 'Words', disabled: 'None here' },
    { value: 'small', label: 'Small', under: 'Labels' },
    { value: 'rest', label: 'The rest' },
  ];
  const m = mount(h(One, { got: g, start: 'all', more: { options } }));
  const line = () => [...m.find('.pu-chips')!.children].map((el) => (el.className === 'pu-chips__under' ? `[${el.textContent}]` : el.querySelector('.pu-chips__word')!.textContent));
  assert.deepEqual(line(), ['All', '[Words]', 'Headlines', 'Subtitles', '[Labels]', 'Small', '[]', 'The rest']);
  assert.ok(m.all('.pu-chips__under').every((el) => el.getAttribute('aria-hidden') === 'true'));
  const about = (i: number) => dom.document.getElementById(chip(i).getAttribute('aria-describedby') ?? '')?.textContent;
  assert.deepEqual([0, 1, 2, 3, 4].map(about), [undefined, 'Words', 'Words, None here', 'Labels', undefined]);
  // The arrows go from chip to chip, past a heading.
  act(() => chip(0).focus());
  tap('ArrowRight');
  assert.deepEqual(values(g), [['head', 'all']]);
  m.render(h(One, { got: g, start: 'all', more: { options: options.slice(1, 3) } }));
  assert.deepEqual(line(), ['[Words]', 'Headlines', 'Subtitles']);
});

test('its words are the messages’', () => {
  mount(h(MessagesProvider, { messages: { lists: { counted: (name, n) => `${name} (${n})`, some: 'einige' } }, children: h(Many, { got: got(), more: { options: [{ value: 'a', label: 'Text', count: 2, mixed: true }] } }) }));
  assert.equal(chip(0).getAttribute('aria-label'), 'Text (2)');
  assert.equal(dom.document.getElementById(chip(0).getAttribute('aria-describedby')!)!.textContent, 'einige');
});

test('the whole group off: with a reason it keeps its tab stop and commits nothing; with none it has no stop', () => {
  const g = got();
  const m = mount(h(One, { got: g, more: { disabled: 'Choose a layer first' } }));
  assert.deepEqual(stops(), ['Text12Choose a layer first']);
  click(chip(1));
  act(() => chip(0).focus());
  tap('ArrowRight');
  assert.deepEqual([g.commits.length, g.inputs.length], [0, 0]);
  m.unmount();
  mount(h(One, { got: g, more: { disabled: true } }));
  assert.ok([...dom.document.querySelectorAll('.pu-chips__chip')].every((c) => c.hasAttribute('disabled')));
});

test('turned off under a held arrow: what it reached is taken back', () => {
  const g = got();
  const m = mount(h(One, { got: g }));
  act(() => chip(0).focus());
  down(chip(0), 'ArrowRight');
  m.render(h(One, { got: g, more: { disabled: true } }));
  assert.deepEqual([g.commits.length, g.cancels], [0, ['text']]);
});

test('still coming: that many still wells, no chip, and the group says it is busy', () => {
  const m = mount(h(Many, { got: got(), more: { loading: 3 } }));
  assert.equal(m.all('.pu-chips__coming').length, 3);
  assert.equal(m.all('button').length, 0);
  assert.equal(m.find('.pu-chips')!.getAttribute('aria-busy'), 'true');
});

test('uncontrolled it keeps its own choice; in a form it is one input for each chosen value', () => {
  const commits: unknown[] = [];
  const m = mount(h(Chips, { label: 'Kinds', multiple: true, defaultValue: ['text'], options: KINDS, name: 'kind', onCommit: (c) => void commits.push(c.value) }));
  click(chip(1));
  assert.deepEqual(commits, [['text', 'shape']]);
  assert.deepEqual(m.all<HTMLInputElement>('input[type="hidden"][name="kind"]').map((i) => i.value), ['text', 'shape']);
});

test('an application that keeps its value as it was: the chip pressed is not drawn chosen', () => {
  let commits = 0;
  mount(h(Chips, { label: 'Kinds', value: 'text', options: KINDS, onCommit: () => void (commits += 1) }));
  click(chip(1));
  assert.deepEqual([commits, on()], [1, ['Text']]);
});

test('one row that scrolls: marked over its room and at its end; the chip focused is brought in, clear of the fade; ⇧ or Windows turns the wheel', () => {
  const g = got();
  const m = mount(h(Many, { got: g, more: { scroll: true } }));
  const box = m.find('.pu-chips')!;
  assert.equal(box.getAttribute('data-scroll'), 'true');
  let left = 0;
  Object.defineProperties(box, {
    scrollWidth: { configurable: true, value: 400 },
    clientWidth: { configurable: true, value: 200 },
    scrollLeft: { configurable: true, get: () => left, set: (v: number) => void (left = Math.max(0, Math.min(200, v))) },
  });
  box.getBoundingClientRect = () => ({ left: 0, top: 0, right: 200, bottom: 24, width: 200, height: 24, x: 0, y: 0, toJSON() {} }) as DOMRect;
  box.style.setProperty('--pu-chips-fade', '16px');
  m.render(h(Many, { got: g, more: { scroll: true, options: [...KINDS] } }));
  assert.ok(box.hasAttribute('data-over') && !box.hasAttribute('data-end'));
  chip(4).getBoundingClientRect = () => ({ left: 190, top: 0, right: 240, bottom: 24, width: 50, height: 24, x: 190, y: 0, toJSON() {} }) as DOMRect;
  act(() => chip(4).focus());
  assert.equal(left, 56, 'its end 16 px inside the row’s');
  const turn = (more: { shiftKey?: boolean } = {}): boolean => {
    const event = new dom.WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100 });
    Object.defineProperty(event, 'shiftKey', { value: Boolean(more.shiftKey) });
    fire(box, event);
    return event.defaultPrevented;
  };
  assert.deepEqual([turn(), left], [false, 56], 'a Mac’s wheel is the page’s');
  assert.deepEqual([turn({ shiftKey: true }), left], [true, 156]);
  dom.document.documentElement.setAttribute('data-os', 'windows');
  assert.deepEqual([turn(), left], [true, 200]);
  assert.deepEqual([turn(), left], [false, 200], 'at its end the page scrolls');
  fire(box, new dom.Event('scroll'));
  assert.ok(box.hasAttribute('data-end'));
});

test('one row that scrolls, on a page that makes its chips anew at each drawing and is drawn while the browser is telling sizes: it is watched on, and nothing is told too late', async (t) => {
  const page = drawnAsTold((n) => h(Chips, { label: `Kinds ${n}`, value: 'text', options: KINDS.map((one) => ({ ...one })), scroll: true, onCommit() {} }), frame);
  t.after(page.undo);
  await page.frame();
  for (let i = 0; i < 3; i += 1) {
    await page.drawn();
    await page.frame();
  }
  assert.deepEqual([dom.document.querySelector('.pu-chips')?.getAttribute('aria-label'), page.late], ['Kinds 3', []]);
});

test('a chip too wide for its row is shown from its start, in either direction, and is left there when it is asked for again', () => {
  for (const [dir, starts, want] of [['ltr', 30, 30], ['ltr', -12, -12], ['rtl', -20, -30], ['rtl', 40, 30]] as const) {
    let left = 0;
    const row = dom.document.createElement('div');
    row.dir = dir;
    row.style.setProperty('--pu-chips-fade', '16px');
    dom.document.body.append(row);
    Object.defineProperties(row, { scrollWidth: { value: 900 }, clientWidth: { value: 200 }, scrollLeft: { get: () => left, set: (v: number) => void (left = v) } });
    const at = (x: number, width: number) => ({ left: x, right: x + width, width }) as DOMRect;
    row.getBoundingClientRect = () => at(0, 200);
    const wide = dom.document.createElement('span');
    // 190 px: the row has 200, and 184 clear of its fade.
    wide.getBoundingClientRect = () => at(starts - left, 190);
    showWhole(row, wide, '--pu-chips-fade');
    assert.equal(left, want, `${dir}, from ${starts}`);
    showWhole(row, wide, '--pu-chips-fade');
    assert.equal(left, want, `${dir}, from ${starts}: again`);
    row.remove();
  }
});

test('one row that scrolls, one chosen: the chosen chip is in view as it is drawn, chosen from outside, and when the row grows narrower; a scroll of the person’s is left', () => {
  const proto = dom.HTMLElement.prototype;
  const rect = proto.getBoundingClientRect;
  const made = new Set<() => void>();
  const view = dom as unknown as { ResizeObserver?: unknown };
  const had = view.ResizeObserver;
  view.ResizeObserver = class {
    changed: () => void;
    constructor(changed: () => void) {
      this.changed = changed;
    }
    observe() {
      made.add(this.changed);
    }
    disconnect() {
      made.delete(this.changed);
    }
  };
  let [left, room] = [0, 200];
  const mine: [string, PropertyDescriptor][] = [
    ['scrollWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('pu-chips') ? 1200 : 0; } }],
    ['clientWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('pu-chips') ? room : 0; } }],
    ['scrollLeft', { configurable: true, get: () => left, set: (v: number) => void (left = Math.max(0, v)) }],
  ];
  for (const [name, as] of mine) Object.defineProperty(proto, name, as);
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const at = (x: number, width: number) => ({ left: x, top: 0, right: x + width, bottom: 24, width, height: 24, x, y: 0, toJSON() {} }) as DOMRect;
    if (this.classList.contains('pu-chips')) return at(0, room);
    const n = [...(this.parentElement?.children ?? [])].indexOf(this);
    return this.classList.contains('pu-chips__chip') ? at(n * 60 - left, 50) : rect.call(this);
  };
  try {
    const Row = (props: { value: string | null; n?: number }) => h(Chips<string>, { label: 'Groups', scroll: true, value: props.value, options: Array.from({ length: props.n ?? 8 }, (_, i) => ({ value: `c${i}`, label: `C ${i}` })), onCommit() {} });
    const m = mount(h(Row, { value: 'c7' }));
    assert.equal(left, 270, 'as it is first drawn: its end at the row’s');
    m.render(h(Row, { value: 'c1' }));
    assert.equal(left, 60, 'chosen from outside, before what is seen: its start at the row’s');
    left = 300;
    m.render(h(Row, { value: 'c1' }));
    assert.equal(left, 300, 'drawn again with nothing new: the row stays where the person put it');
    left = 0;
    room = 90;
    act(() => made.forEach((changed) => changed()));
    assert.equal(left, 20, 'narrower: still whole');
    m.render(h(Row, { value: 'c1', n: 9 }));
    assert.equal(left, 20);
    m.render(h(Row, { value: null }));
    assert.equal(left, 20, 'none chosen: nothing moves');
  } finally {
    proto.getBoundingClientRect = rect;
    for (const [name] of mine) delete (proto as unknown as Record<string, unknown>)[name];
    view.ResizeObserver = had;
  }
});

test('a press on a chip cut at the row’s end: the row holds still until the click has landed, then brings it in', () => {
  const g = got();
  const m = mount(h(Many, { got: g, more: { scroll: true } }));
  const box = m.find('.pu-chips')!;
  let left = 0;
  Object.defineProperties(box, { scrollWidth: { configurable: true, value: 400 }, clientWidth: { configurable: true, value: 200 }, scrollLeft: { configurable: true, get: () => left, set: (v: number) => void (left = v) } });
  const at = (x: number, width: number) => ({ left: x, top: 0, right: x + width, bottom: 24, width, height: 24, x, y: 0, toJSON() {} }) as DOMRect;
  box.getBoundingClientRect = () => at(0, 200);
  chip(4).getBoundingClientRect = () => at(180 - left, 50);
  for (const pointerType of ['mouse', 'touch']) {
    left = 0;
    act(() => pointer(chip(4), 'pointerdown', 190, { pointerType }));
    act(() => pointer(chip(4), 'pointerup', 190, { pointerType }));
    act(() => chip(4).focus());
    assert.equal(left, 0, `${pointerType}: still under it`);
    click(chip(4));
    assert.equal(left, 30, `${pointerType}: brought in`);
    act(() => chip(4).blur());
  }
  assert.deepEqual(values(g).map((v) => v[0]), [['film'], []]);
});

test('a press while an arrow is held: the arrow’s own commit, then the press’s from where it had got to', () => {
  const g = got();
  mount(h(One, { got: g }));
  act(() => chip(0).focus());
  down(chip(0), 'ArrowRight');
  click(chip(4));
  up(dom.document.activeElement!, 'ArrowRight');
  assert.deepEqual(values(g), [['shape', 'text'], ['film', 'shape']]);
});

test('the chosen chip turned off: the tab stop is the first that can be pressed', () => {
  mount(h(One, { got: got(), start: 'old' }));
  assert.deepEqual(stops(), ['Text12']);
});

test('a phone’s own contextmenu on a chip that is off is its hold: the reason once, and nothing of what is round it', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let round = 0;
    const m = mount(h('div', { 'data-density': 'touch', onContextMenu: () => void (round += 1) }, h(Many, { got: got() })));
    act(() => pointer(chip(3), 'pointerdown', 40, { pointerType: 'touch', pointerId: 3 }));
    const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'pointerType', { value: 'touch' });
    fire(chip(3), event);
    act(() => mock.timers.tick(460));
    assert.deepEqual([event.defaultPrevented, round, m.all('.pu-sheetmenu__line').length], [true, 0, 1]);
  } finally {
    cleanup();
    mock.timers.reset();
  }
});

test('a right click opens nothing of the browser’s; inside a provider the surface’s menu, on a chip that is off too', () => {
  const m = mount(h(Many, { got: got() }));
  assert.equal(rightClick(chip(0)).defaultPrevented, true);
  assert.equal(rightClick(chip(3)).defaultPrevented, true, 'the reason is a hold’s, not a right click’s');
  assert.equal(m.all('[role="menu"]').length, 0);
  m.unmount();
  const registry = defineMenus({ commands: { paste: { label: 'Paste', run: () => undefined } }, menus: { page: ['paste'] }, window: 'page' });
  for (const n of [0, 3]) {
    const p = mount(h(ContextMenuProvider, { registry, children: h(Many, { got: got() }) }));
    rightClick(chip(n));
    assert.deepEqual(menuWords(), ['Paste']);
    p.unmount();
  }
});

const menuWords = () => [...dom.document.querySelectorAll('[role="menu"] .pu-menu__word, .pu-sheetmenu__word')].map((w) => w.textContent);

test('in a row: named by the row, its reason and its key state heard of the group; off with the row; its right click and the row’s K are the row’s', () => {
  const g = got();
  let keyed = 0;
  const inRow = (more: Partial<CustomRowProps> = {}) => h(ValueRow.Custom, { label: 'Features', keyed: 'here', onKey: () => void (keyed += 1), onReset: () => undefined, ...more } as CustomRowProps, h(Many, { got: g }));
  const m = mount(inRow());
  const group = m.find('.pu-chips')!;
  assert.equal(group.getAttribute('aria-label'), null);
  assert.equal(dom.document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent, 'Features');
  act(() => chip(0).focus());
  down(chip(0), 'k');
  assert.equal(keyed, 1);
  rightClick(chip(0));
  assert.deepEqual(menuWords(), ['Reset to default', 'Delete the keyframe']);
  m.unmount();
  mount(inRow({ disabled: 'Choose a layer first' }));
  click(chip(0));
  assert.equal(g.commits.length, 0);
  assert.equal(chip(0).getAttribute('aria-disabled'), 'true');
});

test('in a row under a finger: a hold on a chip that is off says why, and the row’s own hold leaves it alone', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    mount(h('div', { 'data-density': 'touch' }, h(ValueRow.Custom, { label: 'Features', onReset: () => undefined } as CustomRowProps, h(Many, { got: got() }))));
    act(() => pointer(chip(3), 'pointerdown', 40, { pointerType: 'touch', pointerId: 3 }));
    act(() => mock.timers.tick(460));
    act(() => pointer(chip(3), 'pointerup', 40, { pointerType: 'touch', pointerId: 3 }));
    assert.deepEqual(menuWords(), ['Sounds']);
  } finally {
    cleanup();
    mock.timers.reset();
  }
});

for (const provided of [false, true]) {
  test(`a finger’s hold on a chip that is off shows why, and chooses nothing; on any other it is a press${provided ? ' (inside a provider)' : ''}`, () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const g = got();
      const chips = h('div', { 'data-density': 'touch' }, h(Many, { got: g }));
      const registry = defineMenus({ commands: { paste: { label: 'Paste', run: () => undefined } }, menus: { page: ['paste'] }, window: 'page' });
      const m = mount(provided ? h(ContextMenuProvider, { registry, children: chips }) : chips);
      const hold = (el: Element): void => {
        act(() => pointer(el, 'pointerdown', 40, { pointerType: 'touch', pointerId: 3 }));
        act(() => mock.timers.tick(460));
        act(() => pointer(el, 'pointerup', 40, { pointerType: 'touch', pointerId: 3 }));
      };
      hold(chip(0));
      click(chip(0));
      assert.equal(g.commits.length, 1, 'the release after it presses');
      act(() => mock.timers.tick(200));
      assert.equal(m.all('.pu-sheetmenu__line').length, 0);
      hold(chip(3));
      assert.deepEqual(m.all('.pu-sheetmenu__line').map((l) => l.textContent), ['SoundsNo sound here']);
      act(() => mock.timers.tick(1000));
      assert.equal(g.commits.length, 1);
    } finally {
      cleanup();
      mock.timers.reset();
    }
  });
}

test('more than eight options are said once while developing', () => {
  const warned: string[] = [];
  const keep = console.warn;
  console.warn = (...words: unknown[]) => void warned.push(words.join(' '));
  try {
    const options = Array.from({ length: 9 }, (_, i) => ({ value: `v${i}`, label: `V${i}` }));
    const m = mount(h(Many, { got: got(), more: { label: 'Nine', options } }));
    m.render(h(Many, { got: got(), more: { label: 'Nine', options } }));
  } finally {
    console.warn = keep;
  }
  assert.equal(warned.filter((w) => /Chips "Nine" has 9 options/.test(w)).length, 1);
});
