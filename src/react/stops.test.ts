// Stops: what it draws and says; a press on the bar, a stop dragged and dragged off, the keys, the menu, the picker and the
// place's field, each one commit or one cancel; one gesture at a time; a value kept exactly as given until something in it
// is changed; a finger's taps, holds and drags; and inside Lights.
import { dom, implicitCapture, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, placeAt, press, rightClick, sizeAll, type Mounted } from './render.test-helper.ts';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { orderStops, sampleStops, stopsToCSS, type ColourStop } from '../colour/stops.ts';
import { fieldAt, lightsToFrame, type LightsValue } from '../lights/field.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { Lights } from './lights.ts';
import { MessagesProvider } from './messages-provider.ts';
import { PaletteProvider, type PaletteColour } from './palette-context.ts';
import { same } from './safe-assert.test-helper.ts';
import { Stops, type StopsProps } from './stops.ts';
import type { Commit } from './types.ts';
import { useHistory, type History } from './use-history.ts';
import { Value } from './value.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
afterEach(() => cleanup());

type Sequence = readonly ColourStop[];
const THREE: Sequence = [[0, '#101418'], [0.5, '#d2467a'], [1, '#f0c04a']];
const PALETTE: readonly PaletteColour[] = [{ id: 'lagoon', name: 'Lagoon', value: '#3cb4c8' }, { id: 'coral', name: 'Coral', value: '#ff6f4e' }];

type Heard = { inputs: Sequence[]; gestures: string[]; commits: Commit<Sequence>[]; cancels: Sequence[]; chosen: (number | null)[] };
let to: Heard;
let value: Sequence;
let setPalette: (p: readonly PaletteColour[]) => void;
let setValue: (v: Sequence) => void;
let history: History;
/** What onCommit answers, and whether inputs are applied. */
let answer: boolean | undefined;
let silent = false;

/** `picks`: the application keeps which stop is chosen, from this one on. */
type Props = Partial<StopsProps> & { start?: Sequence; picks?: number };
function One(props: Props) {
  const { start = THREE, picks, ...more } = props;
  const [now, set] = useState(start);
  const [pick, setPick] = useState<number | null>(picks ?? null);
  const [colours, setColours] = useState(PALETTE);
  value = now;
  setPalette = setColours;
  setValue = set;
  history = useHistory();
  return h(PaletteProvider, {
    colours,
    children: h(Stops, {
      label: 'Colours',
      onSelect: (i: number | null) => {
        to.chosen.push(i);
        setPick(i);
      },
      ...(picks === undefined ? {} : { selected: pick }),
      ...more,
      value: now,
      defaultValue: undefined,
      onInput: (v: Sequence, gesture: string) => {
        to.inputs.push(v);
        to.gestures.push(gesture);
        if (!silent) set(v);
      },
      onCommit: (c: Commit<Sequence>) => {
        to.commits.push(c);
        if (answer === false) return false as unknown as void;
        set(c.value);
        history.record(c, set);
      },
      onCancel: (v: Sequence) => {
        to.cancels.push(v);
        set(v);
      },
    } as StopsProps),
  });
}
const lay = (): void => {
  const lane = find('.pu-stops__lane');
  const bar = find('.pu-stops__bar');
  if (!lane || !bar) return;
  placeAt(bar, { left: 90, top: 100, width: 220, height: 20 });
  placeAt(lane, { left: 100, top: 120, width: 200, height: 18 });
  for (const [prop, n] of [['offsetLeft', 10], ['offsetTop', 20]] as const) Object.defineProperty(lane, prop, { configurable: true, value: n });
};
const show = (props: Props = {}, wrap?: (host: HTMLElement) => void, beside: ReactNode = null): Mounted => {
  to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
  answer = undefined;
  silent = false;
  const m = mount(beside ? h('div', null, beside, h(One, props)) : h(One, props), wrap);
  lay();
  return m;
};
const find = (selector: string): HTMLElement | null => dom.document.querySelector<HTMLElement>(selector);
const at = (selector: string, n = 0): HTMLElement => dom.document.querySelectorAll<HTMLElement>(selector)[n]!;
const stop = (n: number): HTMLElement => at('.pu-stops__stop', n);
const names = (): string[] => [...dom.document.querySelectorAll('.pu-stops__stop')].map((el) => el.getAttribute('aria-label')!);
const chosen = (): number => [...dom.document.querySelectorAll('.pu-stops__stop')].findIndex((el) => el.getAttribute('aria-selected') === 'true');
const said = (): string => find('[data-pop-ui-announcer]')?.textContent ?? '';
const key = (name: string, more: KeyboardEventInit = {}, type: 'keydown' | 'keyup' = 'keydown') => {
  const event = new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: name, ...more });
  fire(dom.document.activeElement!, event);
  return event;
};
const tapKey = (name: string, more: KeyboardEventInit = {}): void => {
  key(name, more);
  key(name, more, 'keyup');
};
const focus = (el: HTMLElement) => act(async () => el.focus());
/** A press on the bar or the lane at a share of the lane, then moves to others (with how far under the lane's top). A finger's
 *  first move comes at one go with its press: a machine kept busy between the two would make it a hold. `down`: the press is
 *  made already. */
type Point = readonly [at: number, y?: number];
async function drag(where: '.pu-stops__bar' | '.pu-stops__lane', points: readonly Point[], end: 'up' | 'esc' | 'none' = 'up', more: { pointerType?: string; pointerId?: number } = {}, down = false): Promise<void> {
  const element = at(where);
  const xy = ([share, y = 9]: Point) => [100 + share * 200, { y: where === '.pu-stops__bar' && y === 9 ? 110 : 120 + y, ...more }] as const;
  for (const [i, point] of points.entries()) {
    const [x, rest] = xy(point);
    if (i === 0 && !down && points.length > 1 && more.pointerType === 'touch') {
      act(() => pointer(element, 'pointerdown', x, rest));
      continue;
    }
    await act(async () => pointer(element, i || down ? 'pointermove' : 'pointerdown', x, rest));
    if (i === 0 && !down) await act(async () => void element.dispatchEvent(new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true })));
    await frame();
  }
  if (end === 'esc') key('Escape');
  if (end !== 'none') await lift(where, points.at(-1)!, more);
}
async function lift(where: '.pu-stops__bar' | '.pu-stops__lane', [share, y = 9]: Point, more = {}): Promise<void> {
  await act(async () => pointer(at(where), 'pointerup', 100 + share * 200, { y: where === '.pu-stops__bar' && y === 9 ? 110 : 120 + y, ...more }));
}
/** The two parts of the chosen stop's row, and how much stands in each. */
const room = (): string[] => [...at('.pu-stops__edit').children].map((el) => `${el.className} ${el.childElementCount}`);
/** Longer than a double press takes, on the file's clock. */
const later = async (): Promise<void> => {
  for (let i = 0; i < 25; i += 1) await frame();
};
/** A tap of a finger on the bar. */
const tap = (share: number, where = '.pu-stops__bar'): void => press(at(where), { pointerType: 'touch', clientX: 100 + share * 200, clientY: 110 });
const menuLines = (): HTMLElement[] => [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
const line = (label: string): HTMLElement => menuLines().find((el) => el.textContent?.startsWith(label))!;
const places = (list: Sequence = value): number[] => list.map(([p]) => p);
const paint = (): string => at('.pu-stops__paint').style.getPropertyValue('--pu-stops-paint');

// ------------------------------------------------------------------------------------------------ what it draws

test('a group with a listbox of its stops, each named by its colour and its place, and the chosen one’s row', () => {
  show({ start: [[0, '#101418'], [0.5, '#000000', 'lagoon'], [1, 'none of these']], selected: 1 });
  assert.equal(at('.pu-stops').getAttribute('role'), 'group');
  const list = at('[role="listbox"]');
  assert.deepEqual([list.getAttribute('aria-label'), list.getAttribute('aria-orientation')], ['Colours', 'horizontal']);
  assert.deepEqual(names(), ['Colour 1 of 3: #101418, at 0%', 'Colour 2 of 3: Lagoon, #3CB4C8, at 50%', 'Colour 3 of 3: none of these, at 100%']);
  assert.deepEqual([...dom.document.querySelectorAll('.pu-stops__stop')].map((el) => (el as HTMLElement).tabIndex), [-1, 0, -1]);
  assert.ok(stop(1).querySelector('.pu-swatch[data-linked][data-chosen]') !== null);
  const row = at('.pu-stops__edit');
  assert.equal(row.getAttribute('aria-label'), 'Colour 2');
  assert.ok(row.querySelector('.pu-colourvalue__field')!.getAttribute('aria-label')!.endsWith(': Lagoon'));
  assert.equal(row.querySelector<HTMLInputElement>('.pu-value input')!.value, '50');
});

test('the list says the keys of its stops, once, and no stop says them again; off, it answers none and says none', () => {
  const telling = (): string[] => [...dom.document.querySelectorAll('.pu-stops__stage [aria-keyshortcuts]')].map((el) => `${el.getAttribute('role')}: ${el.getAttribute('aria-keyshortcuts')}`);
  for (const os of ['mac', 'windows']) {
    dom.document.documentElement.setAttribute('data-os', os);
    show();
    assert.deepEqual(telling(), ['listbox: Alt+ArrowLeft Alt+ArrowRight Backspace Enter I'], os);
    cleanup();
  }
  show({ disabled: 'Locked' });
  assert.deepEqual(telling(), []);
});

test('it renders on a server', () => {
  const html = renderToString(h(Stops, { label: 'Colours', value: THREE, onCommit() {} }));
  assert.match(html, /--pu-stops-paint:linear-gradient\(to right, #101418/);
  assert.match(html, /aria-label="Colour 2 of 3: #D2467A, at 50%"/);
  assert.match(html, /role="listbox"/);
});

test('past sixteen stops they are dense; the menu’s button is the part’s, and none with menu false', () => {
  show({ start: Array.from({ length: 17 }, (_, i) => [i / 16, '#808080'] as const) });
  assert.ok(at('.pu-stops').hasAttribute('data-dense'));
  assert.equal(at('.pu-stops__head .pu-iconbutton').getAttribute('aria-label'), 'More for Colours');
  cleanup();
  show({ menu: false });
  assert.ok(!at('.pu-stops').hasAttribute('data-dense') && find('.pu-stops__head .pu-iconbutton') === null);
});

test('the bar shows the sequence as it is read, with its named colours of the moment, and as the consumer’s sample reads it', async () => {
  show({ start: [[0, '#101418'], [1, '#000000', 'lagoon']] });
  for (const hex of sampleStops([[0, '#101418'], [1, '#3cb4c8']], 33)) assert.ok(paint().includes(hex), hex);
  await act(async () => setPalette([{ id: 'lagoon', name: 'Lagoon', value: '#00ff00' }]));
  assert.ok(paint().includes('#00ff00') && !paint().includes('#3cb4c8'));
  assert.equal(stop(1).querySelector<HTMLElement>('.pu-swatch__shape')!.style.getPropertyValue('--pu-swatch-colour'), '#00ff00');
  assert.deepEqual([to.commits, to.inputs], [[], []], 'nothing of its own is told');
  cleanup();
  const asked: [Sequence, number][] = [];
  const sample = (stops: Sequence, count: number): string[] => {
    asked.push([stops, count]);
    return Array.from({ length: count }, (_, i) => (i % 2 ? '#111111' : '#222222'));
  };
  show({ sample, start: [[0, '#101418'], [1, '#000000', 'lagoon']] });
  assert.deepEqual(asked[0], [[[0, '#101418'], [1, '#3cb4c8', 'lagoon']], 33]);
  assert.equal((paint().match(/#(111111|222222)/g) ?? []).length, 33);
  // A stop added takes the colour that renderer shows there.
  await drag('.pu-stops__bar', [[0.25]]);
  assert.equal(to.commits[0]!.value[1]![1], '#222222');
  cleanup();
  // A stop off the even places is shown at its own, in the renderer's colour there.
  show({ sample: (stops, count) => (asked.push([stops, count]), sampleStops(stops, count)), start: [[0, '#000000'], [0.1406, '#ffffff'], [1, '#000000']] });
  assert.equal(asked.at(-1)![1], 1001);
  assert.match(paint(), /#ff(ffff|fefe|fdfd) calc\(var\(--pu-stops-inset\) \+ var\(--pu-stops-room\) \* 0\.1406\)/);
});

test('an opacity lies over the checker; one a renderer has none of is not kept', async () => {
  show({ start: [[0, '#101418'], [1, '#f0c04a80']] });
  assert.ok(at('.pu-stops__bar').hasAttribute('data-clear'));
  await drag('.pu-stops__bar', [[0.5]]);
  assert.equal(to.commits[0]!.value[1]![1].length, 9);
  press(at('.pu-colourvalue__field'));
  assert.ok(find('.pu-colourpicker__clear') !== null);
  cleanup();
  show({ start: [[0, '#101418'], [1, '#f0c04a80']], alpha: false });
  await drag('.pu-stops__bar', [[0.5]]);
  assert.equal(to.commits[0]!.value[1]![1].length, 7);
  press(at('.pu-colourvalue__field'));
  assert.ok(find('.pu-colourpicker__clear') === null);
  assert.ok(!at('.pu-stops__bar').hasAttribute('data-clear') && paint().includes('#f0c04a ') && !paint().includes('#f0c04a80'), 'the bar as such a renderer shows it');
  assert.equal(value[2]![1], '#f0c04a80', 'and the stop as it was given');
});

test('ticks of other things stand over the bar, named, held to it, and take no press', () => {
  show({ ticks: [{ at: 0.2, label: 'Light 1' }, { at: 3, label: 'Light 2', chosen: true }] });
  const marks = [...dom.document.querySelectorAll<HTMLElement>('.pu-stops__tick')];
  assert.deepEqual(marks.map((el) => [el.getAttribute('aria-label'), el.style.getPropertyValue('--pu-stops-at'), el.hasAttribute('data-chosen')]), [['Light 1, 20%', '0.2', false], ['Light 2, 100%', '1', true]]);
});

// ------------------------------------------------------------------------------------------------ as given

test('a value out of order, late, doubled or unreadable is drawn as it is read and told to nobody', () => {
  for (const start of [[[0.25, '#d2467a'], [0.75, '#2a6fd6']], [[0, '#a00000'], [0.5, '#00a000'], [0.5, '#0000a0'], [1, '#ffffff']], [[1, '#ffffff'], [0, '#000000']], [[0, 'no colour'], [1, '#ABC']], [], [[0.4, '#a00000']]] as unknown as Sequence[]) {
    show({ start });
    assert.equal(dom.document.querySelectorAll('.pu-stops__stop').length, Math.max(2, start.length));
    assert.equal(stop(0).style.getPropertyValue('--pu-stops-at'), '0');
    assert.deepEqual([to.inputs, to.commits, to.cancels, value === start], [[], [], [], true]);
    cleanup();
  }
});

test('a change of one out of order is written in order, from the very value given; one that comes back leaves it as it was', async () => {
  const start: Sequence = [[0.75, '#0000ff'], [0.5, '#ABC', 'x'], [0.25, '#ff0000']];
  show({ start, selected: 1 });
  await drag('.pu-stops__lane', [[0.5], [0.7], [0.5]]);
  assert.ok(to.cancels.length === 1 && to.cancels[0] === start && to.commits.length === 0);
  await drag('.pu-stops__lane', [[0.5], [0.7]]);
  assert.deepEqual(to.commits[0]!.value, [[0, '#ff0000'], [0.7, '#ABC', 'x'], [1, '#0000ff']], 'what was not touched keeps its notation');
  assert.ok(to.commits[0]!.from === start);
  await act(async () => void history.undo());
  assert.ok(value === start);
  cleanup();
  show({ start: [[0, 'no colour'], [0.5, 'nor this'], [1, '#0000ff80']] });
  await drag('.pu-stops__lane', [[0.5], [0.7]]);
  assert.deepEqual(value, [[0, 'no colour'], [0.7, 'nor this'], [1, '#0000ff80']], 'moved, it is what it was');
});

// ------------------------------------------------------------------------------------------------ the bar

test('a press on the bar adds the colour shown there and holds it to be dragged on: one commit, one step', async () => {
  show();
  const before = sampleStops(THREE, 33);
  await drag('.pu-stops__bar', [[0.25]], 'none');
  assert.deepEqual([to.inputs.length, places(), chosen(), to.commits.length], [1, [0, 0.25, 0.5, 1], 1, 0]);
  sampleStops(value, 33).forEach((hex, i) => assert.ok(Math.abs(parseInt(hex.slice(1), 16) - parseInt(before[i]!.slice(1), 16)) <= 0x010101));
  same(dom.document.activeElement, stop(1), 'the stop has the keyboard at once');
  await act(async () => pointer(at('.pu-stops__bar'), 'pointermove', 180, { y: 110 }));
  await frame();
  assert.deepEqual(places(), [0, 0.4, 0.5, 1]);
  assert.equal(at('.pu-stops__tag').textContent, '40%');
  await lift('.pu-stops__bar', [0.4]);
  assert.equal(to.commits.length, 1);
  const c = to.commits[0]!;
  assert.deepEqual([c.from === THREE, places(c.value), c.label, /^drag:/.test(c.gesture), to.gestures.every((g) => g === c.gesture)], [true, [0, 0.4, 0.5, 1], 'Add a colour', true, true]);
  assert.equal(said(), 'Add a colour, 2 of 4 at 40%');
  assert.deepEqual(to.chosen, [1]);
  assert.ok(find('.pu-stops__tag') === null);
  await act(async () => void history.undo());
  assert.ok(value === THREE);
});

test('Esc gives an added stop back, and the choice that was; so does pulling it off again', async () => {
  show({ start: THREE });
  await focus(stop(2));
  assert.deepEqual(to.chosen, [2]);
  await drag('.pu-stops__bar', [[0.25], [0.3]], 'esc');
  assert.deepEqual([to.commits.length, to.cancels.length, to.cancels[0] === THREE, chosen(), names().length], [0, 1, true, 2, 3]);
  same(dom.document.activeElement, stop(2), 'the keyboard with it');
  await drag('.pu-stops__bar', [[0.25], [0.3, 60]]);
  assert.deepEqual([to.commits.length, to.cancels.length, chosen(), names().length], [0, 2, 2, 3]);
});

test('full, or with no room there, nothing is added and the reason is said', async () => {
  show({ max: 3 });
  await drag('.pu-stops__bar', [[0.25], [0.3]]);
  assert.deepEqual([to.inputs.length, to.commits.length, said()], [0, 0, 'It holds 3 colours at most']);
  assert.ok(at('.pu-stops__bar').hasAttribute('data-full'));
  cleanup();
  // Where nothing shows that a colour stands there already.
  show({ mixed: true, start: Array.from({ length: 80 }, (_, i) => [i === 0 ? 0 : i === 79 ? 1 : 0.4 + i / 1000, '#808080'] as const) });
  await drag('.pu-stops__bar', [[0.44]]);
  assert.deepEqual([to.inputs.length, said()], [0, 'No room for a colour here']);
});

test('a mouse’s click, which follows its press, adds nothing more', () => {
  show();
  press(at('.pu-stops__bar'), { clientX: 150, clientY: 110 });
  assert.deepEqual([to.commits.length, places()], [1, [0, 0.25, 0.5, 1]]);
});

test('a press on the bar over a stop chooses it and adds nothing; beside its swatch it adds', async () => {
  for (const by of ['mouse', 'pen', 'touch']) {
    show();
    const one = (share: number): Promise<void> | void => (by === 'touch' ? tap(share) : drag('.pu-stops__bar', [[share]], 'up', { pointerType: by }));
    await one(0.5);
    assert.deepEqual([to.inputs.length, to.commits.length, chosen(), to.chosen], [0, 0, 1, [1]], by);
    same(dom.document.activeElement, stop(1), 'and it has the keyboard');
    await later();
    // Half a swatch is 6 px, and the bar runs on past the lane's ends.
    await one(0.53);
    await later();
    await one(-0.04);
    assert.deepEqual([to.commits.length, chosen()], [0, 0], `${by}, on its edge, and past the end`);
    await later();
    await one(0.535);
    assert.deepEqual([to.commits.length, places()], [1, [0, 0.5, 0.535, 1]], `${by}, beside it`);
    cleanup();
  }
  // Among many a stop is a tick: over it, and beside it.
  show({ start: Array.from({ length: 21 }, (_, i) => [i / 20, '#808080'] as const) });
  for (let i = 1; i < 21; i += 1) Object.defineProperty(stop(i).firstElementChild, 'offsetWidth', { configurable: true, value: 4 });
  await drag('.pu-stops__bar', [[0.51]]);
  assert.deepEqual([to.commits.length, chosen()], [0, 10]);
  await later();
  await drag('.pu-stops__bar', [[0.525]]);
  assert.deepEqual([to.commits.length, places()[11]], [1, 0.525]);
});

test('two presses in one place at once are one, whatever makes them: a second adds nothing; far apart, or later, it adds', async () => {
  for (const [first, second] of [['mouse', 'mouse'], ['pen', 'pen'], ['touch', 'mouse'], ['mouse', 'touch'], ['touch', 'touch']] as const) {
    show();
    const one = (by: string, share: number): Promise<void> | void => (by === 'touch' ? tap(share) : drag('.pu-stops__bar', [[share]], 'up', { pointerType: by }));
    await one(first, 0.25);
    // Out of the swatch of the one just added (6 px), within the reach of a double press (12 px).
    await one(second, 0.29);
    await one(second, 0.25);
    assert.deepEqual([to.commits.length, places(), chosen()], [1, [0, 0.25, 0.5, 1], 1], `${first}, then ${second}`);
    await one(second, 0.8);
    assert.deepEqual([to.commits.length, places()], [2, [0, 0.25, 0.5, 0.8, 1]], 'far apart');
    await later();
    await one(second, 0.29);
    assert.equal(to.commits.length, 3, 'and later');
    cleanup();
  }
});

test('its element listens once, however often it is drawn', () => {
  const proto = dom.HTMLElement.prototype as unknown as { addEventListener: (...args: unknown[]) => void };
  const add = proto.addEventListener;
  let heard = 0;
  proto.addEventListener = function (this: HTMLElement, ...args: unknown[]) {
    if (args[0] === 'pointerdown' && /pu-stops__(lane|bar)/.test(this.className)) heard += 1;
    return add.apply(this, args);
  };
  try {
    const m = show();
    const first = heard;
    for (let i = 0; i < 5; i += 1) m.render(h(One, { ticks: [{ at: i / 5, label: 'Light' }] }));
    assert.deepEqual([first > 0, heard], [true, first]);
  } finally {
    proto.addEventListener = add;
  }
});

test('a press gives its stop the keyboard without the keyboard’s ring', async () => {
  show();
  const asked: unknown[] = [];
  for (const i of [1, 2]) {
    const el = stop(i);
    const own = el.focus.bind(el);
    el.focus = (options?: FocusOptions) => {
      asked.push(options);
      own(options);
    };
  }
  await drag('.pu-stops__lane', [[0.5]]);
  tapKey('ArrowRight');
  assert.deepEqual(asked, [{ preventScroll: true, focusVisible: false }, { preventScroll: true }]);
  // And the browser does not then give it to what is under the pointer.
  for (const part of [at('.pu-stops__bar'), at('.pu-stops__lane'), stop(2)]) {
    const event = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 });
    fire(part, event);
    assert.ok(event.defaultPrevented, part.className);
  }
});

test('uncontrolled, it keeps its own', async () => {
  to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
  mount(h(Stops, { label: 'Colours', defaultValue: THREE, onInput: (v) => to.inputs.push(v), onCommit: (c) => to.commits.push(c) }));
  lay();
  await drag('.pu-stops__bar', [[0.25], [0.3]]);
  await drag('.pu-stops__lane', [[0.3], [0.1]]);
  assert.deepEqual([to.commits.length, names().length, stop(1).style.getPropertyValue('--pu-stops-at')], [2, 4, '0.1']);
  assert.deepEqual(to.commits[1]!.from, to.commits[0]!.value);
});

test('drawn twice as React does while developing, a gesture is still one commit, and going away one cancel', async () => {
  show();
  cleanup();
  const m = mount(h(StrictMode, null, h(One)));
  lay();
  await drag('.pu-stops__bar', [[0.25], [0.3]]);
  assert.deepEqual([to.commits.length, places()], [1, [0, 0.3, 0.5, 1]]);
  await drag('.pu-stops__lane', [[0.5], [0.7]], 'none');
  m.unmount();
  assert.deepEqual([to.commits.length, to.cancels.length], [1, 1]);
});

test('drawn as it goes for an application that applies the commit only', async () => {
  show();
  silent = true;
  await drag('.pu-stops__bar', [[0.25], [0.3]], 'none');
  assert.deepEqual([names().length, stop(1).style.getPropertyValue('--pu-stops-at'), value === THREE], [4, '0.3', true]);
  await lift('.pu-stops__bar', [0.3]);
  assert.deepEqual([to.commits.length, places()], [1, [0, 0.3, 0.5, 1]]);
  await focus(at('.pu-value input'));
  key('ArrowUp');
  assert.equal(stop(1).style.getPropertyValue('--pu-stops-at'), '0.31');
});

// ------------------------------------------------------------------------------------------------ a change made elsewhere

/** Another list given: an undo, another person's edit. */
const elsewhere = (list: Sequence) => act(async () => setValue(list));
const chosenColour = (): string | undefined => names()[chosen()]?.split(', ').at(-2)?.split(': ').at(-1);
const EDITED: Record<string, readonly [list: Sequence, chosen: number, colour: string]> = {
  'one more before it': [[[0, '#101418'], [0.2, '#3cb4c8'], [0.5, '#d2467a'], [1, '#f0c04a']], 2, '#D2467A'],
  'one more after it': [[[0, '#101418'], [0.5, '#d2467a'], [0.8, '#3cb4c8'], [1, '#f0c04a']], 1, '#D2467A'],
  recoloured: [[[0, '#101418'], [0.5, '#3cb4c8'], [1, '#f0c04a']], 1, '#3CB4C8'],
  moved: [[[0, '#101418'], [0.9, '#d2467a'], [1, '#f0c04a']], 1, '#D2467A'],
  'its first end taken away': [[[0, '#d2467a'], [1, '#f0c04a']], 0, '#D2467A'],
  'turned round': [[[0, '#f0c04a'], [0.5, '#d2467a'], [1, '#101418']], 1, '#D2467A'],
};

for (const kept of ['the part', 'the application'] as const)
  test(`the stop chosen is still chosen after a change made elsewhere, its picker open and its element the same; ${kept} keeps the choice`, async () => {
    for (const [what, [list, index, colour]] of Object.entries(EDITED)) {
      show(kept === 'the part' ? {} : { picks: 1 });
      await focus(stop(1));
      key('Enter');
      const [element, picker] = [stop(1), find('.pu-colourpicker')];
      to.chosen = [];
      await elsewhere(list);
      assert.deepEqual([chosen(), chosenColour()], [index, colour], what);
      assert.deepEqual(to.chosen, index === 1 ? [] : [index], `${what}: told when its place in the list is another`);
      same(stop(index), element);
      same(find('.pu-colourpicker'), picker);
      assert.equal(at('.pu-colourpicker__code input').getAttribute('value') ?? (at('.pu-colourpicker__code input') as HTMLInputElement).value, colour, `${what}: its picker is its own`);
      key('Escape');
      await frame();
      same(dom.document.activeElement, element);
      assert.deepEqual([chosen(), to.commits.length, to.cancels.length], [index, 0, 0], what);
      cleanup();
    }
  });

for (const kept of ['the part', 'the application'] as const)
  test(`taken away elsewhere, its picker closes, and the nearest is chosen and has the keyboard; ${kept} keeps the choice`, async () => {
    const FOUR: Sequence = [[0, '#101418'], [0.3, '#d2467a'], [0.4, '#3cb4c8'], [1, '#f0c04a']];
    show({ start: FOUR, ...(kept === 'the part' ? {} : { picks: 1 }) });
    await focus(stop(2));
    key('Enter');
    assert.ok(find('.pu-colourpicker') !== null);
    to.chosen = [];
    await elsewhere([FOUR[0]!, FOUR[1]!, FOUR[3]!]);
    assert.deepEqual([find('.pu-colourpicker') === null, chosen(), chosenColour(), to.chosen], [true, 1, '#D2467A', [1]]);
    await frame();
    same(dom.document.activeElement, stop(1));
    // With the keyboard on the stop itself.
    await focus(stop(2));
    await elsewhere([FOUR[0]!, FOUR[1]!]);
    assert.equal(chosen(), 1);
    same(dom.document.activeElement, stop(1));
    assert.deepEqual([to.commits.length, to.cancels.length, to.inputs.length], [0, 0, 0]);
  });

test('an added stop undone: the nearest is chosen; one that stood after it stays chosen', async () => {
  show();
  await drag('.pu-stops__bar', [[0.25]]);
  await focus(stop(2));
  assert.equal(chosenColour(), '#D2467A');
  await act(async () => history.undo());
  assert.deepEqual([names().length, chosen(), chosenColour()], [3, 1, '#D2467A']);
  same(dom.document.activeElement, stop(1));
  await act(async () => history.redo());
  assert.deepEqual([names().length, chosen(), chosenColour()], [4, 2, '#D2467A']);
  await focus(stop(1));
  await act(async () => history.undo());
  assert.deepEqual([chosen(), chosenColour()], [1, '#D2467A'], 'of two as near, the one that takes its place');
});

test('the application that says which is chosen as it changes the list is taken at its word; one that keeps to its word too', async () => {
  show({ picks: 1 });
  function Both() {
    const [now, set] = useState<{ list: Sequence; pick: number }>({ list: THREE, pick: 1 });
    setValue = (list) => set({ list, pick: 0 });
    return h(Stops, { label: 'Colours', value: now.list, selected: now.pick, onSelect: (i) => to.chosen.push(i), onCommit() {} });
  }
  cleanup();
  to.chosen = [];
  mount(h(Both));
  await elsewhere(EDITED['one more before it']![0]);
  assert.deepEqual([chosen(), to.chosen], [0, []]);
  cleanup();
  // It is told, and says what it said before.
  show({ selected: 1 });
  await elsewhere(EDITED['one more before it']![0]);
  assert.deepEqual([chosen(), to.chosen], [1, [2]]);
});

test('a store that applies a commit late: the stop added is the one chosen once it is there', async () => {
  let land: () => void = () => {};
  to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
  function Late() {
    const [now, set] = useState(THREE);
    value = now;
    setValue = set;
    return h(Stops, { label: 'Colours', value: now, onSelect: (i) => to.chosen.push(i), onCommit: (c) => void (land = () => set(c.value)) });
  }
  mount(h(Late));
  lay();
  await drag('.pu-stops__lane', [[0.5]]);
  to.chosen = [];
  await drag('.pu-stops__bar', [[0.75]]);
  await frame();
  assert.equal(names().length, 3, 'not there yet');
  await act(async () => land());
  assert.deepEqual([names().length, chosen(), to.chosen], [4, 2, [2]]);
  same(dom.document.activeElement, stop(2));
  await elsewhere(THREE);
  assert.deepEqual([chosen(), to.chosen], [2, [2]], 'and then it is followed as any other');
});

test('changed elsewhere while a stop is being added, and that given back: the one chosen before is found again', async () => {
  to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
  // An application that hears commits alone: what it gives meanwhile is another's.
  function Commits() {
    const [now, set] = useState(THREE);
    setValue = set;
    return h(Stops, { label: 'Colours', value: now, onCommit: (c) => to.commits.push(c) });
  }
  mount(h(Commits));
  lay();
  await focus(stop(1));
  await drag('.pu-stops__bar', [[0.75], [0.7]], 'none');
  await elsewhere(EDITED['one more before it']![0]);
  assert.deepEqual([names().length, chosen()], [4, 2], 'the gesture’s own list until it ends');
  key('Escape');
  assert.deepEqual([names().length, chosen(), chosenColour(), to.commits.length], [4, 2, '#D2467A', 0]);
  same(dom.document.activeElement, stop(2));
  await lift('.pu-stops__bar', [0.7]);
});

for (const kept of ['the part', 'the application'] as const)
  test(`a stop added just before the one chosen is the one chosen, though it stands where that stood in the list; ${kept} keeps the choice`, async () => {
    show(kept === 'the part' ? {} : { picks: 1 });
    await focus(stop(1));
    const mixed = sampleStops(THREE, 101)[30]!.toUpperCase();
    await drag('.pu-stops__bar', [[0.3]]);
    assert.deepEqual([chosen(), chosenColour(), names().length], [1, mixed, 4]);
    same(dom.document.activeElement, stop(1));
    await later();
    // By the menu, and taken away again, as well.
    rightClick(stop(1));
    act(() => line('Add a colour').click());
    assert.deepEqual([chosen(), places()], [3, [0, 0.3, 0.5, 0.75, 1]]);
    await focus(stop(1));
    key('Backspace');
    assert.deepEqual([chosen(), chosenColour(), places()], [1, '#D2467A', [0, 0.5, 0.75, 1]]);
    same(dom.document.activeElement, stop(1));
  });

// ------------------------------------------------------------------------------------------------ the lane

test('a stop is chosen on the press, and dragged between its neighbours past the slop: inputs, one commit', async () => {
  show();
  await drag('.pu-stops__lane', [[0.52]], 'none');
  assert.deepEqual([chosen(), to.chosen, to.inputs.length], [1, [1], 0]);
  same(dom.document.activeElement, stop(1));
  await lift('.pu-stops__lane', [0.52]);
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 0], 'a press is no change');
  await drag('.pu-stops__lane', [[0.52], [0.525]]);
  assert.equal(to.inputs.length, 0, 'within the slop');
  await drag('.pu-stops__lane', [[0.52], [0.62], [4]]);
  assert.deepEqual([to.inputs.map((v) => v[1]![0]), to.commits.length], [[0.6, 0.999], 1]);
  assert.deepEqual([to.commits[0]!.label, said()], ['Move colour', 'Move colour, 2 of 3 at 99.9%']);
});

test('changed elsewhere between a press and the first of its drag, the stop pressed is the one carried, from where it then stands; taken away there, none is', async () => {
  const [first, middle, last] = THREE as [ColourStop, ColourStop, ColourStop];
  for (const by of ['mouse', 'touch', 'pen']) {
    /** A press on the stop in the middle, the list changed under it, and the drag of 20 px that follows. */
    const pressedAs = async (now: Sequence): Promise<void> => {
      show();
      act(() => pointer(at('.pu-stops__lane'), 'pointerdown', 200, { y: 129, pointerType: by }));
      act(() => setValue(now));
      await drag('.pu-stops__lane', [[0.6]], 'up', { pointerType: by }, true);
    };
    await pressedAs([first, [0.25, '#3cb4c8'], [0.6, middle[1]], last]);
    assert.deepEqual(to.commits.map((c) => c.value.map(([place, colour]) => `${place} ${colour}`)), [['0 #101418', '0.25 #3cb4c8', '0.7 #d2467a', '1 #f0c04a']], by);
    assert.equal(chosen(), 2, by);
    cleanup();
    await pressedAs([first, [0.25, '#3cb4c8'], [0.8, '#5a9d6e'], last]);
    assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length, places()], [0, 0, 0, [0, 0.25, 0.8, 1]], `${by}: the one pressed is gone`);
    cleanup();
  }
});

test('the ends stay; a press takes hold of the stop nearest to it within 12 px, a finger’s within 22, and past that of none', async () => {
  for (const [by, far, near] of [['mouse', 13, 11], ['touch', 23, 21]] as const) {
    show();
    await drag('.pu-stops__lane', [[0], [0.3]], 'up', { pointerType: by });
    for (const from of [0.3, 0.5 - far / 200, 0.5 + far / 200]) await drag('.pu-stops__lane', [[from], [from + 0.1], [from + 0.2]], 'up', { pointerType: by });
    assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length, to.chosen, chosen()], [0, 0, 0, [], 0], by);
    await drag('.pu-stops__lane', [[0.5 + near / 200], [0.6 + near / 200]], 'up', { pointerType: by });
    assert.deepEqual([chosen(), places()], [1, [0, 0.6, 1]], `${by}: by as much as the hand went`);
    cleanup();
  }
});

test('where the scope asks more of a target, a mouse reaches as far too: 22 px where it asks 44', async () => {
  show();
  at('.pu-stops__lane').style.setProperty('--pu-target', '44px');
  await drag('.pu-stops__lane', [[0.5 + 23 / 200], [0.7]]);
  assert.deepEqual([chosen(), to.commits.length], [0, 0]);
  await drag('.pu-stops__lane', [[0.5 + 21 / 200], [0.6 + 21 / 200]]);
  assert.deepEqual([chosen(), places()], [1, [0, 0.6, 1]]);
  assert.ok([0, 1, 2].every((n) => stop(n).dataset.reach === ''), 'and each says that it answers as far');
});

test('of two stops as near to a press, the one chosen is taken', async () => {
  for (const one of [1, 2]) {
    show({ start: [[0, '#101418'], [0.46875, '#d2467a'], [0.53125, '#3cb4c8'], [1, '#f0c04a']] });
    await focus(stop(one));
    await drag('.pu-stops__lane', [[0.5]]);
    assert.equal(chosen(), one);
    cleanup();
  }
});

test('dragged off the lane it is taken away on release, the bar shown without it; back on the lane it stays', async () => {
  show();
  await drag('.pu-stops__lane', [[0.5], [0.5, 49]], 'none');
  assert.ok(!stop(1).hasAttribute('data-off'), 'not yet: 31 px');
  await act(async () => pointer(at('.pu-stops__lane'), 'pointermove', 210, { y: 120 + 50 }));
  await frame();
  assert.ok(stop(1).hasAttribute('data-off') && find('.pu-stops__bin') !== null && find('.pu-stops__tag') === null);
  assert.deepEqual([value.length, names().length], [2, 3], 'told without it, drawn with it');
  assert.deepEqual(['--pu-stops-away', '--pu-stops-at'].map((p) => stop(1).style.getPropertyValue(p)), ['41px', '0.55'], 'under the pointer');
  await act(async () => pointer(at('.pu-stops__lane'), 'pointermove', 340, { y: 120 + 50 }));
  await frame();
  assert.equal(stop(1).style.getPropertyValue('--pu-stops-at'), '1', 'past a neighbour, as it is going');
  await act(async () => pointer(at('.pu-stops__lane'), 'pointermove', 210, { y: 129 }));
  await frame();
  assert.deepEqual([places(), find('.pu-stops__bin') === null], [[0, 0.55, 1], true]);
  await act(async () => pointer(at('.pu-stops__lane'), 'pointermove', 210, { y: 200 }));
  await lift('.pu-stops__lane', [0.55, 80]);
  assert.deepEqual([to.commits.length, to.commits[0]!.value, to.commits[0]!.label, said(), chosen()], [1, [THREE[0], THREE[2]], 'Remove colour', 'Colour 2 taken away. Undo Remove colour brings it back', 1]);
  const taken = said();
  await act(async () => void history.undo());
  assert.ok(value === THREE);
  assert.ok(said() === 'Undo Remove colour' && taken.includes(said()), 'what brings it back was said by the name it has');
});

test('pulled down it follows the pointer for 72 px, its bin with it, and no further, so the page does not grow by it; and comes back with it', async () => {
  show();
  const away = (): string[] => [stop(1), at('.pu-stops__bin')].map((el) => el.style.getPropertyValue('--pu-stops-away'));
  const move = async (y: number): Promise<string[]> => {
    await act(async () => pointer(at('.pu-stops__lane'), 'pointermove', 200, { y: 120 + y }));
    await frame();
    return away();
  };
  await drag('.pu-stops__lane', [[0.5], [0.5, 80]], 'none');
  assert.deepEqual([away(), await move(81), await move(82), await move(900), await move(60)], [['71px', '71px'], ['72px', '72px'], ['72px', '72px'], ['72px', '72px'], ['51px', '51px']]);
  await lift('.pu-stops__lane', [0.5, 900]);
  assert.equal(to.commits.length, 1);
});

test('the last stop pulled off, the keyboard goes to the one that is last then', async () => {
  show();
  await drag('.pu-stops__lane', [[1], [1, 200]]);
  assert.deepEqual([names().length, chosen()], [2, 1]);
  same(dom.document.activeElement, stop(1));
});

test('over the bar’s top too; an end taken away stretches the rest, shown as it will stand; never below two', async () => {
  show({ start: [[0, '#101418'], [0.5, '#d2467a'], [0.75, '#ffffff'], [1, '#f0c04a']] });
  await drag('.pu-stops__lane', [[0], [0, -51]], 'none');
  assert.ok(!stop(0).hasAttribute('data-off'));
  await act(async () => pointer(at('.pu-stops__lane'), 'pointermove', 100, { y: 120 - 52 }));
  await frame();
  assert.deepEqual([...dom.document.querySelectorAll<HTMLElement>('.pu-stops__stop')].map((el) => el.style.getPropertyValue('--pu-stops-at')), ['0', '0', '0.5', '1']);
  await lift('.pu-stops__lane', [0, -52]);
  assert.deepEqual(to.commits[0]!.value, [[0, '#d2467a'], [0.5, '#ffffff'], [1, '#f0c04a']]);
  cleanup();
  show({ start: [THREE[0]!, THREE[2]!] });
  await drag('.pu-stops__lane', [[0], [0, 200]]);
  assert.deepEqual([to.inputs.length, to.commits.length], [0, 0]);
  await drag('.pu-stops__lane', [[0], [0, 200]], 'none');
  assert.ok(find('.pu-stops__stop[data-off]') === null && find('.pu-stops__bin') === null, 'nor drawn as if it could');
});

test('Esc in a drag gives it back and is heard by nothing else; so does the window losing the focus', async () => {
  show();
  let heard = 0;
  const hear = (event: Event): void => void ((event as KeyboardEvent).key === 'Escape' && (heard += 1));
  dom.addEventListener('keydown', hear);
  await drag('.pu-stops__lane', [[0.5], [0.7]], 'esc');
  dom.removeEventListener('keydown', hear);
  assert.deepEqual([to.commits.length, to.cancels.length, value === THREE, heard, stop(1).style.getPropertyValue('--pu-stops-at')], [0, 1, true, 0, '0.5']);
  await drag('.pu-stops__lane', [[0.5], [0.7]], 'none');
  await act(async () => void dom.dispatchEvent(new dom.Event('blur')));
  await lift('.pu-stops__lane', [0.7]);
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 2]);
});

test('going away in the middle of a drag, or being turned off, is its one cancel', async () => {
  const m = show();
  await drag('.pu-stops__lane', [[0.5], [0.7]], 'none');
  m.render(h(One, { disabled: 'Locked' }));
  assert.deepEqual([to.cancels.length, value === THREE], [1, true]);
  await lift('.pu-stops__lane', [0.7]);
  assert.deepEqual([to.cancels.length, to.commits.length], [1, 0]);
  m.render(h(One, {}));
  await drag('.pu-stops__bar', [[0.2], [0.3]], 'none');
  m.unmount();
  assert.deepEqual([to.cancels.length, to.commits.length], [2, 0]);
});

test('a commit refused is given back: the value, the choice, and nothing said', async () => {
  show();
  silent = true;
  answer = false;
  await drag('.pu-stops__bar', [[0.25], [0.3]]);
  assert.deepEqual([to.commits.length, value === THREE, names().length, chosen(), said().startsWith('Add')], [1, true, 3, 0, false]);
});

// ------------------------------------------------------------------------------------------------ the keys

test('arrows go from stop to stop and choose, past an end nowhere; Home and End; a press of theirs is no change', async () => {
  show();
  await focus(stop(0));
  tapKey('ArrowRight');
  same(dom.document.activeElement, stop(1));
  tapKey('End');
  tapKey('ArrowRight');
  assert.deepEqual([chosen(), to.chosen], [2, [1, 2]]);
  tapKey('ArrowLeft');
  tapKey('Home');
  tapKey('ArrowLeft');
  assert.deepEqual([chosen(), to.inputs.length, to.commits.length], [0, 0, 0]);
  same(dom.document.activeElement, stop(0));
});

test('⌥ and an arrow moves the stop by a hundredth, with ⇧ a tenth; held, one commit; Esc takes it back', async () => {
  show({ selected: 1 });
  await focus(stop(1));
  tapKey('ArrowRight', { altKey: true });
  tapKey('ArrowLeft', { altKey: true, shiftKey: true });
  assert.deepEqual([to.commits.map((c) => c.value[1]![0]), to.commits.map((c) => c.label), to.chosen], [[0.51, 0.41], ['Move colour', 'Move colour'], []]);
  for (let i = 0; i < 4; i += 1) key('ArrowRight', { altKey: true, repeat: i > 0 });
  // ⌥ let go first: the arrow still down goes nowhere.
  key('ArrowRight', { repeat: true });
  assert.deepEqual([to.commits.length, chosen()], [2, 1]);
  key('ArrowRight', {}, 'keyup');
  assert.deepEqual([to.commits.length, places()], [3, [0, 0.45, 1]]);
  key('ArrowRight', { altKey: true });
  const esc = key('Escape');
  key('ArrowRight', { altKey: true, repeat: true });
  key('ArrowRight', {}, 'keyup');
  assert.deepEqual([esc.defaultPrevented, to.commits.length, to.cancels.length, places()], [true, 3, 1, [0, 0.45, 1]]);
  assert.ok(!key('Escape').defaultPrevented, 'with nothing in hand it is not its own');
});

test('an end is not moved by the keys, and a held step ends as the focus leaves', async () => {
  show();
  await focus(stop(0));
  tapKey('ArrowRight', { altKey: true });
  assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length], [0, 0, 0]);
  tapKey('ArrowRight');
  key('ArrowRight', { altKey: true });
  await focus(at('.pu-value input'));
  assert.deepEqual([to.commits.length, places()], [1, [0, 0.51, 1]]);
});

test('⌫ takes the chosen stop away and gives the keyboard to the one in its place; never below two', async () => {
  show();
  await focus(stop(2));
  key('Backspace');
  key('Backspace', { repeat: true });
  assert.deepEqual([to.commits.length, places(), said(), chosen()], [1, [0, 1], 'Colour 3 taken away. Undo Remove colour brings it back', 1]);
  same(dom.document.activeElement, stop(1));
  key('Delete');
  assert.deepEqual([to.commits.length, said()], [1, 'Two colours are the least']);
});

test('↵ and a double click open the chosen stop’s picker, and Esc gives the keyboard back to the stop', async () => {
  show();
  await focus(stop(1));
  key('Enter');
  assert.ok(find('.pu-popover .pu-colourpicker') !== null);
  key('Escape');
  await frame();
  assert.ok(find('.pu-colourpicker') === null);
  same(dom.document.activeElement, stop(1));
  fire(stop(1), new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true }));
  assert.ok(find('.pu-popover .pu-colourpicker') !== null);
});

test('its picker covers nothing of the part, wherever that stands in the window: the stop is seen as its colour is chosen', () => {
  const restore = sizeAll('pu-popover', 240, 363);
  const sides = new Set<string | null>();
  try {
    for (let top = 20; top < dom.innerHeight - 100; top += 40) {
      show({ selected: 1 });
      placeAt(at('.pu-stops'), { left: 90, top, width: 250, height: 76 });
      placeAt(at('.pu-colourvalue__field'), { left: 90, top: top + 52, width: 150, height: 24 });
      press(at('.pu-colourvalue__field'));
      const picker = at('.pu-popover');
      const from = parseFloat(picker.style.top);
      const to_ = from + (parseFloat(picker.style.maxHeight) || 363);
      assert.ok(from >= top + 76 || to_ <= top, `${top} down: from ${from} to ${to_}`);
      sides.add(picker.getAttribute('data-side'));
      cleanup();
    }
  } finally {
    restore();
  }
  assert.deepEqual([...sides], ['bottom', 'top']);
});

test('I picks the chosen stop’s colour from the screen', async () => {
  (dom as unknown as { EyeDropper?: unknown }).EyeDropper = class {
    open() {
      return Promise.resolve({ sRGBHex: '#123456' });
    }
  };
  try {
    show();
    await focus(stop(1));
    await act(async () => void key('i'));
    assert.deepEqual([to.commits.length, value[1]], [1, [0.5, '#123456']]);
  } finally {
    delete (dom as unknown as { EyeDropper?: unknown }).EyeDropper;
  }
});

test('the keys are the stop’s: an application’s own arrows and Delete hear none of them; with ⌘ or ⌃ an arrow, ⌫ and ⌦ are not its', async () => {
  show();
  const heard: string[] = [];
  const hear = (event: Event): void => void heard.push((event as KeyboardEvent).key);
  dom.addEventListener('keydown', hear);
  await focus(stop(1));
  for (const name of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Delete', 'Enter']) key(name);
  assert.deepEqual([heard, to.commits.length, places()], [[], 1, [0, 1]]);
  setValue(THREE);
  await focus(stop(1));
  const theirs = ['ArrowRight', 'Backspace', 'Delete'];
  for (const held of [{ metaKey: true }, { ctrlKey: true }]) for (const name of theirs) assert.ok(!key(name, held).defaultPrevented, name);
  for (const name of theirs.slice(1)) key(name, { altKey: true });
  dom.removeEventListener('keydown', hear);
  assert.deepEqual([heard, to.commits.length, places()], [[...theirs, ...theirs, 'Backspace', 'Delete'], 1, [0, 0.5, 1]]);
});

test('a drag owns the stop: keys pressed meanwhile do nothing', async () => {
  show();
  await drag('.pu-stops__lane', [[0.5], [0.6]], 'none');
  for (const name of ['ArrowRight', 'Backspace', 'Enter']) key(name);
  key('ArrowRight', { altKey: true });
  await lift('.pu-stops__lane', [0.6]);
  assert.deepEqual([to.commits.length, places(), find('.pu-colourpicker') === null], [1, [0, 0.6, 1], true]);
});

// ------------------------------------------------------------------------------------------------ the row

test('a named colour links the stop, by its id; any other change unlinks it; each one commit', async () => {
  show({ selected: 1 });
  press(at('.pu-colourvalue__field'));
  press(at('.pu-colourpicker__swatches [aria-label="Coral"]'));
  assert.deepEqual([to.commits[0]!.value[1], to.commits[0]!.label, to.commits[0]!.from === THREE], [[0.5, '#ff6f4e', 'coral'], 'Follow Coral', true]);
  assert.equal(names()[1], 'Colour 2 of 3: Coral, #FF6F4E, at 50%');
  await focus(at('.pu-colourpicker__code input'));
  await typeInto(at('.pu-colourpicker__code input') as HTMLInputElement, '#0a0');
  key('Enter');
  assert.deepEqual([to.commits.length, to.commits[1]!.value[1], to.commits[1]!.label], [2, [0.5, '#00aa00'], 'Change colour']);
});

test('the place typed is kept between its neighbours; an end’s is not typed', async () => {
  show({ start: [[0, '#101418'], [0.3, '#ffffff'], [0.5, '#d2467a'], [1, '#f0c04a']], selected: 1 });
  const field = (): HTMLInputElement => at('.pu-stops__edit .pu-value input') as HTMLInputElement;
  assert.equal(field().getAttribute('aria-label'), 'Place');
  await focus(field());
  await typeInto(field(), '80');
  key('Enter');
  assert.deepEqual([to.commits.length, places(), field().value, said()], [1, [0, 0.499, 0.5, 1], '49.9', 'Move colour, 2 of 4 at 49.9%']);
  cleanup();
  show();
  assert.ok(field().disabled);
});

test('the place’s field says how far it goes, to its neighbours, wherever those are; at that limit a step on is none', async () => {
  show({ start: [[0, '#101418'], [0.3, '#ffffff'], [0.7, '#d2467a'], [1, '#f0c04a']], selected: 1 });
  const field = (): HTMLInputElement => at('.pu-stops__edit .pu-value input') as HTMLInputElement;
  const told = (): (string | null)[] => ['min', 'now', 'max', 'text'].map((one) => field().getAttribute(`aria-value${one}`));
  assert.deepEqual(told(), ['0.1', '30', '69.9', '30 percent']);
  await focus(field());
  await typeInto(field(), '90');
  key('Enter');
  assert.deepEqual([told(), places()], [['0.1', '69.9', '69.9', '69.9 percent'], [0, 0.699, 0.7, 1]]);
  for (let i = 0; i < 3; i += 1) tapKey('ArrowUp');
  key('Enter');
  assert.deepEqual([told()[1], field().value, to.inputs.length, to.commits.length], ['69.9', '69.9', 0, 1]);
  // The one after it moved elsewhere: so far, and no further.
  await act(async () => setValue([[0, '#101418'], [0.699, '#ffffff'], [0.9, '#d2467a'], [1, '#f0c04a']]));
  assert.deepEqual([chosen(), told()], [1, ['0.1', '69.9', '89.9', '69.9 percent']]);
  tapKey('ArrowUp');
  assert.deepEqual([told()[1], to.inputs.length], ['70.9', 1]);
});

test('the bin takes the chosen away; with two it says why it cannot', () => {
  show({ selected: 1 });
  const bin = (): HTMLElement => at('.pu-stops__edit .pu-iconbutton');
  assert.equal(bin().getAttribute('aria-label'), 'Remove colour');
  press(bin());
  assert.deepEqual([to.commits.length, names().length, bin().getAttribute('aria-disabled')], [1, 2, 'true']);
  press(bin());
  assert.equal(to.commits.length, 1);
});

test('the bin answers ⌫ and ⌦ as it does a press: once for a key held, by the key alone, and never the application’s; in the place’s field they are the text’s', async () => {
  show({ start: [[0, '#101418'], [0.25, '#d2467a'], [0.5, '#ffffff'], [1, '#f0c04a']], selected: 2 });
  const bin = (): HTMLElement => at('.pu-stops__edit .pu-iconbutton');
  let heard = 0;
  const hear = (): void => void (heard += 1);
  dom.addEventListener('keydown', hear);
  await focus(bin());
  const other = [{ metaKey: true }, { ctrlKey: true }, { altKey: true }].map((more) => key('Backspace', more).defaultPrevented);
  assert.deepEqual([other, heard, to.commits.length], [[false, false, false], 3, 0], 'with another key it is not its own');
  const first = key('Backspace');
  key('Backspace', { repeat: true });
  key('Backspace', {}, 'keyup');
  assert.deepEqual([first.defaultPrevented, to.commits.length, to.commits[0]!.label, places(), said(), heard], [true, 1, 'Remove colour', [0, 0.25, 1], 'Colour 3 taken away. Undo Remove colour brings it back', 3]);
  same(dom.document.activeElement, bin(), 'the keyboard stays on it');
  tapKey('Delete');
  assert.deepEqual([to.commits.length, places()], [2, [0, 1]]);
  tapKey('Delete');
  assert.deepEqual([to.commits.length, said()], [2, 'Two colours are the least']);
  dom.removeEventListener('keydown', hear);
  cleanup();
  show({ selected: 1 });
  await focus(at('.pu-stops__edit .pu-value input'));
  assert.ok(!key('Backspace').defaultPrevented);
  assert.equal(to.commits.length, 0);
});

test('what was being typed for one stop is kept for it when another is pressed, with either button', async () => {
  for (const button of [0, 2]) {
    show();
    await drag('.pu-stops__lane', [[0.5]]);
    await focus(at('.pu-stops__edit .pu-value input'));
    await typeInto(at('.pu-stops__edit .pu-value input') as HTMLInputElement, '20');
    if (button === 0) await drag('.pu-stops__lane', [[1]]);
    else fire(stop(2), new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button, buttons: 2, pointerId: 1 }));
    assert.deepEqual([to.commits.length, places(), chosen()], [1, [0, 0.2, 1], 2], `button ${button}`);
    cleanup();
  }
});

test('a stop that goes as a number typed elsewhere is kept is not chosen by the press on it, with either button', async () => {
  for (const button of [0, 2]) {
    show({}, undefined, h(Value, { label: 'How many', value: 3, step: 1, resetValue: 3, onCommit: () => setValue([THREE[0]!, [1, '#d2467a']]) }));
    await focus(at('input'));
    await typeInto(at('input') as HTMLInputElement, '2');
    await act(async () => pointer(stop(2), 'pointerdown', 300, { y: 129, button, buttons: button === 0 ? 1 : 2 }));
    assert.deepEqual([names().length, to.chosen], [2, []], `button ${button}`);
    cleanup();
  }
});

test('and before a press on the bar begins, which then adds to what was typed and drags on', async () => {
  show();
  await drag('.pu-stops__lane', [[0.5]]);
  await focus(at('.pu-stops__edit .pu-value input'));
  await typeInto(at('.pu-stops__edit .pu-value input') as HTMLInputElement, '20');
  await drag('.pu-stops__bar', [[0.7], [0.8]]);
  assert.deepEqual(to.commits.map((c) => [c.label, places(c.value)]), [['Move colour', [0, 0.2, 1]], ['Add a colour', [0, 0.2, 0.8, 1]]]);
});

test('one gesture at a time: a stop pressed while the picker’s field is dragged ends that one, and it is heard no more', async () => {
  show();
  await focus(stop(1));
  key('Enter');
  const field = at('.pu-colourpicker__field');
  placeAt(field, { left: 0, top: 0, width: 224, height: 132 });
  for (const [prop, n] of Object.entries({ offsetLeft: 8, offsetTop: 8, offsetWidth: 208, offsetHeight: 116 })) Object.defineProperty(field.querySelector('.pu-colourpicker__area')!, prop, { configurable: true, value: n });
  const by = { pointerType: 'mouse', pointerId: 7 };
  await act(async () => pointer(field, 'pointerdown', 20, { y: 20, ...by }));
  await frame();
  await act(async () => pointer(field, 'pointermove', 120, { y: 40, ...by }));
  await frame();
  const picked = value[1]![1];
  assert.ok(picked !== '#d2467a' && to.commits.length === 0);
  await drag('.pu-stops__bar', [[0.8], [0.9]], 'none');
  assert.deepEqual([to.commits.length, to.commits[0]!.value], [1, [THREE[0], [0.5, picked], THREE[2]]]);
  await act(async () => pointer(field, 'pointermove', 20, { y: 90, ...by }));
  await frame();
  await act(async () => pointer(field, 'pointerup', 20, { y: 90, ...by }));
  await lift('.pu-stops__bar', [0.9]);
  assert.deepEqual([to.commits.length, places(), value[1]![1], to.cancels.length], [2, [0, 0.5, 0.9, 1], picked, 0]);
  assert.deepEqual(to.commits[1]!.from, to.commits[0]!.value);
});

/** The picker's field, laid out, and a drag begun on it by another pointer. */
async function pickerDrag(): Promise<HTMLElement> {
  const field = at('.pu-colourpicker__field');
  placeAt(field, { left: 0, top: 0, width: 224, height: 132 });
  for (const [prop, n] of Object.entries({ offsetLeft: 8, offsetTop: 8, offsetWidth: 208, offsetHeight: 116 })) Object.defineProperty(field.querySelector('.pu-colourpicker__area')!, prop, { configurable: true, value: n });
  await act(async () => pointer(field, 'pointerdown', 120, { y: 40, pointerId: 7 }));
  await frame();
  return field;
}

test('the very stop whose picker is dragged, pressed: that gesture ends in its commit, and its later moves are not heard', async () => {
  // In a sheet, which a press on the bar's side does not close.
  show({}, (host) => host.setAttribute('data-density', 'touch'));
  await focus(stop(1));
  key('Enter');
  const field = await pickerDrag();
  await drag('.pu-stops__lane', [[0.5]]);
  assert.deepEqual([to.commits.length, to.cancels.length], [1, 0], 'by the press alone');
  const inputs = to.inputs.length;
  await act(async () => pointer(field, 'pointermove', 20, { y: 90, pointerId: 7 }));
  await frame();
  await act(async () => pointer(field, 'pointerup', 20, { y: 90, pointerId: 7 }));
  assert.deepEqual([to.commits.length, to.cancels.length, to.inputs.length, find('.pu-colourpicker') !== null], [1, 0, inputs, true]);
  // What stands in the picker is let go of too, and shows the colour kept.
  assert.ok(!field.isConnected && find('.pu-colourpicker [data-dragging]') === null);
  assert.equal((at('.pu-colourpicker__code input') as HTMLInputElement).value, value[1]![1].toUpperCase());
});

test('a colour that lands from the screen in the middle of a held step: the step ends in its commit, and its key is heard no more', async () => {
  let land: (found: { sRGBHex: string }) => void = () => {};
  (dom as unknown as { EyeDropper?: unknown }).EyeDropper = class {
    open() {
      return new Promise((done) => (land = done));
    }
  };
  try {
    show();
    await focus(stop(1));
    key('i');
    key('ArrowRight', { altKey: true });
    await act(async () => land({ sRGBHex: '#123456' }));
    for (let i = 0; i < 3; i += 1) key('ArrowRight', { altKey: true, repeat: true });
    key('ArrowRight', {}, 'keyup');
    assert.deepEqual([to.commits.map((c) => c.value[1]), to.cancels.length, value[1]], [[[0.51, '#d2467a'], [0.51, '#123456']], 0, [0.51, '#123456']]);
  } finally {
    delete (dom as unknown as { EyeDropper?: unknown }).EyeDropper;
  }
});

test('another stop pressed while a picker is dragged: a commit, not lost as the picker goes', async () => {
  show();
  await focus(stop(1));
  key('Enter');
  const field = await pickerDrag();
  await drag('.pu-stops__lane', [[1]]);
  await act(async () => pointer(field, 'pointerup', 120, { y: 40, pointerId: 7 }));
  assert.deepEqual([to.commits.length, to.cancels.length, places(), chosen()], [1, 0, [0, 0.5, 1], 2]);
});

test('colours pasted while a stop is dragged: the drag ends in its commit and is let go of', async () => {
  let land: (text: string) => void = () => {};
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: () => new Promise((done) => (land = done)) } });
  show();
  press(at('.pu-stops__head .pu-iconbutton'));
  press(line('Paste'));
  await drag('.pu-stops__lane', [[0.5], [0.7]], 'none');
  await act(async () => land('#111111 #222222'));
  await frame();
  assert.deepEqual([to.commits.map((c) => c.label), to.cancels.length, at('.pu-stops__lane').hasAttribute('data-dragging')], [['Move colour', 'Paste colours'], 0, false]);
  await act(async () => pointer(at('.pu-stops__lane'), 'pointermove', 200, { y: 129 }));
  await lift('.pu-stops__lane', [0.5]);
  assert.deepEqual([to.commits.length, value], [2, [[0, '#111111'], [1, '#222222']]]);
});

test('begun before the page is drawn again after a commit refused, the next begins where the first did', async () => {
  show();
  answer = false;
  silent = true;
  await focus(stop(1));
  await act(async () => {
    for (let i = 0; i < 2; i += 1) for (const type of ['keydown', 'keyup']) dom.document.activeElement!.dispatchEvent(new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: 'ArrowRight', altKey: true }));
  });
  assert.deepEqual(to.commits.map((c) => [c.from === THREE, c.value[1]![0]]), [[true, 0.51], [true, 0.51]]);
});

// ------------------------------------------------------------------------------------------------ the menu

test('a right click on a stop chooses it and opens the menu; every line one commit', async () => {
  show();
  fire(stop(1), new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 2, buttons: 2, pointerId: 1 }));
  assert.ok(rightClick(stop(1)).defaultPrevented);
  assert.equal(chosen(), 1);
  assert.deepEqual(menuLines().map((el) => el.textContent), ['Add a colour', 'Spread evenly', 'Reverse the order', 'Fewer colours', 'Copy as CSS', 'Paste colours']);
  assert.deepEqual(menuLines().map((el) => el.getAttribute('aria-disabled') === 'true'), [false, true, false, true, false, false]);
  press(line('Reverse'));
  assert.deepEqual([to.commits.length, value, to.commits[0]!.label, said()], [1, [[0, '#f0c04a'], [0.5, '#d2467a'], [1, '#101418']], 'Reverse the order', 'Reverse the order, 3 colours']);
});

test('a place being typed is its field’s: a right click there is the browser’s, and what a phone asks for once a tap has selected the number opens nothing', async () => {
  for (const [way, pointerType, button] of [['a right click', 'mouse', 2], ['a tap', 'touch', -1]] as const) {
    show({ selected: 1 });
    const field = at('.pu-stops__edit .pu-value input') as HTMLInputElement;
    const ask = (): boolean => {
      const event = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType, pointerId: 9, button });
      fire(field, event);
      return event.defaultPrevented;
    };
    await focus(field);
    await typeInto(field, '20');
    assert.deepEqual([ask(), menuLines().length, to.commits.length], [false, 0, 0], way);
    same(dom.document.activeElement, field);
    // At rest it is the number's, whose menu that is.
    await act(async () => field.blur());
    assert.ok(ask() && line('Reset') !== undefined && line('Add') === undefined, `${way}, at rest`);
    cleanup();
  }
});

test('its button, pressed while its menu is open, closes it and does not open it again', async () => {
  show();
  const more = at('.pu-stops__head .pu-iconbutton');
  press(more);
  assert.ok(menuLines().length > 0 && more.getAttribute('aria-expanded') === 'true');
  press(more);
  assert.equal(menuLines().length, 0);
  await frame();
  press(more);
  assert.ok(menuLines().length > 0);
});

test('added from the menu in the widest stretch, the new stop is chosen and has the keyboard', async () => {
  show({ start: [[0, '#101418'], [0.2, '#d2467a'], [1, '#f0c04a']] });
  await focus(stop(1));
  key('F10', { shiftKey: true });
  press(line('Add'));
  await frame();
  assert.deepEqual([places(), chosen(), to.commits.length, said()], [[0, 0.2, 0.6, 1], 2, 1, 'Add a colour, 3 of 4 at 60%']);
  same(dom.document.activeElement, stop(2));
});

test('from its button: spread evenly, and half as many past eight', async () => {
  show({ start: [[0, '#101418'], [0.2, '#d2467a'], [1, '#f0c04a']] });
  const more = at('.pu-stops__head .pu-iconbutton');
  press(more);
  press(line('Spread'));
  assert.deepEqual(places(), [0, 0.5, 1]);
  await frame();
  same(dom.document.activeElement, more);
  cleanup();
  show({ start: Array.from({ length: 11 }, (_, i) => [i / 10, i === 7 ? '#ff0000' : '#808080'] as const) });
  press(at('.pu-stops__head .pu-iconbutton'));
  assert.equal(line('Fewer').textContent, 'Fewer colours11 to 6');
  press(line('Fewer'));
  assert.deepEqual([to.commits.length, value.length, value.some(([, hex]) => hex === '#ff0000')], [1, 6, true]);
  cleanup();
  // The turn is in a colour that is followed: what is kept is told by what is seen, and kept as it was given.
  show({ start: Array.from({ length: 11 }, (_, i): ColourStop => (i === 7 ? [0.7, '#808080', 'coral'] : [i / 10, '#808080'])) });
  press(at('.pu-stops__head .pu-iconbutton'));
  press(line('Fewer'));
  assert.ok(value.some((s) => s[0] === 0.7 && s[1] === '#808080' && s[2] === 'coral'));
});

for (const kept of ['the part', 'the application'] as const)
  test(`turned round, the stop chosen is still the one chosen, at its other place; of fewer, it is or the nearest to it; ${kept} keeps the choice`, async () => {
    const picks = (one: number): Props => (kept === 'the part' ? {} : { picks: one });
    // Two of one colour, so that only its place tells which it is.
    const start: Sequence = [[0, '#101418'], [0.2, '#d2467a'], [0.4, '#d2467a'], [1, '#f0c04a']];
    for (const one of [0, 1, 2]) {
      show({ start, ...picks(0) });
      await focus(stop(one));
      const element = stop(one);
      to.chosen = [];
      key('F10', { shiftKey: true });
      press(line('Reverse'));
      await frame();
      assert.deepEqual([chosen(), to.chosen, places()], [3 - one, [3 - one], [0, 0.6, 0.8, 1]], `${one}`);
      same(stop(chosen()), element);
      same(dom.document.activeElement, element);
      cleanup();
    }
    // 11 to 6: one that is kept, and one that is not, which leaves the choice and the keyboard to the nearest.
    const run: Sequence = Array.from({ length: 11 }, (_, i) => [i / 10, i === 7 ? '#ff0000' : `#${(16 + i * 8).toString(16).repeat(3)}`]);
    for (const [one, place] of [[7, 0.7], [4, 0.3]] as const) {
      show({ start: run, ...picks(0) });
      await focus(stop(one));
      to.chosen = [];
      key('F10', { shiftKey: true });
      press(line('Fewer'));
      await frame();
      assert.deepEqual([value.length, places().includes(one / 10), places()[chosen()], to.chosen.length], [6, one / 10 === place, place, 1], `${one}: ${places().join(' ')}`);
      same(dom.document.activeElement, stop(chosen()));
      cleanup();
    }
  });

test('copied as CSS with its named colours of the moment; pasted from CSS or codes; what holds no colours changes nothing', async () => {
  let clip = '';
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void (clip = t), readText: async () => clip } });
  show({ start: [[0, '#101418'], [1, '#000000', 'lagoon']], max: 3 });
  const choose = async (label: string) => {
    await frame();
    press(at('.pu-stops__head .pu-iconbutton'));
    await act(async () => press(line(label)));
  };
  await choose('Copy');
  assert.equal(clip, stopsToCSS([[0, '#101418'], [1, '#3cb4c8']]));
  assert.equal(to.commits.length, 0);
  const seen = clip;
  await choose('Paste');
  assert.deepEqual([to.commits.length, value], [1, [[0, '#101418'], [1, '#3cb4c8']]]);
  clip = 'a facade';
  await choose('Paste');
  assert.deepEqual([to.commits.length, said()], [1, 'No colours there: nothing changed']);
  clip = '#111111 #ff0000 #222222 #333333';
  await choose('Paste');
  assert.deepEqual([value.length, value[1]![1]], [3, '#ff0000'], 'no more than it holds');
  cleanup();
  // A renderer that steps from one colour to the next: what is copied is that, and not the mix in OKLab.
  const steps = (stops: Sequence, count: number): string[] => Array.from({ length: count }, (_, i) => stops.findLast(([p]) => p <= i / (count - 1))![1]);
  show({ start: [[0, '#101418'], [1, '#000000', 'lagoon']], sample: steps });
  await choose('Copy');
  assert.deepEqual([clip, clip === seen], [stopsToCSS([[0, '#101418'], [1, '#3cb4c8']], steps), false]);
});

test('pasted into a loop, its last takes the first’s colour; pasted where no opacity is kept, none is', async () => {
  let clip = '';
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: async () => clip } });
  const paste = async (text: string): Promise<void> => {
    clip = text;
    press(at('.pu-stops__head .pu-iconbutton'));
    await act(async () => press(line('Paste')));
  };
  show({ closes: true, start: [[0, '#d2467a'], [0.5, '#2a6fd6'], [1, '#d2467a']] });
  await paste('linear-gradient(#111111, #222222 30%, #333333)');
  assert.deepEqual([to.commits.length, value], [1, [[0, '#111111'], [0.3, '#222222'], [1, '#111111']]]);
  cleanup();
  for (const alpha of [true, false]) {
    show({ alpha });
    await paste('#11223380, #445566cc');
    assert.deepEqual([to.commits.length, value], [1, alpha ? [[0, '#11223380'], [1, '#445566cc']] : [[0, '#112233'], [1, '#445566']]]);
    cleanup();
  }
});

test('a pasted text that comes while something is typed: a place is kept first; a number elsewhere is left as it is, with the keyboard', async () => {
  let land: (text: string) => void = () => {};
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: () => new Promise((done) => (land = done)) } });
  for (const where of ['here', 'elsewhere'] as const) {
    const { field, kept } = await halfTyped(where);
    press(at('.pu-stops__head .pu-iconbutton'));
    press(line('Paste'));
    await focus(field);
    await typeInto(field, '30');
    const [was, told] = [to.commits.length, kept.length];
    await act(async () => land('#111111 #222222'));
    assert.deepEqual([to.commits.slice(was).map((c) => places(c.value)), kept.length], [where === 'here' ? [[0, 0.3, 1], [0, 1]] : [[0, 1]], told], where);
    if (where === 'elsewhere') {
      same(dom.document.activeElement, field);
      assert.equal(field.value, '30');
    }
    cleanup();
  }
});

test('a pasted text that comes once it has gone is not taken', async () => {
  let land: (text: string) => void = () => {};
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: () => new Promise((done) => (land = done)) } });
  const m = show();
  press(at('.pu-stops__head .pu-iconbutton'));
  press(line('Paste'));
  m.unmount();
  await act(async () => land('#111111 #222222'));
  assert.equal(to.commits.length, 0);
});

test('its menu is given by the consumer, or joins a provider’s, whose lines for it follow', () => {
  show({ menu: [{ id: 'own', label: 'Own line' }] });
  rightClick(at('.pu-stops__bar'));
  assert.deepEqual(menuLines().map((el) => el.textContent), ['Own line']);
  cleanup();
  const registry = defineMenus({ commands: { keep: { label: 'Keep as a preset', run() {} } }, menus: { window: ['keep'] }, window: 'window', extend: { stops: ['keep'] } });
  to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
  mount(h(ContextMenuProvider, { registry, children: h(One) }));
  rightClick(at('.pu-stops__bar'));
  assert.deepEqual(menuLines().map((el) => el.querySelector('.pu-menu__word')?.textContent).slice(-2), ['Paste colours', 'Keep as a preset']);
});

// ------------------------------------------------------------------------------------------------ loops, mixed, off

test('in a loop a change of either end changes both, and the bar’s foot says so', async () => {
  show({ closes: true, start: [[0, '#d2467a'], [0.5, '#2a6fd6'], [1, '#d2467a']] });
  assert.equal(at('.pu-stops__note').textContent, 'The first colour and the last are one');
  press(at('.pu-colourvalue__field'));
  press(at('.pu-colourpicker__swatches [aria-label="Coral"]'));
  assert.deepEqual([to.commits.length, value[0], value[2]], [1, [0, '#ff6f4e', 'coral'], [1, '#ff6f4e', 'coral']]);
});

test('a loop that came open is not said to be one; its first change closes it, whatever it is, and one undo gives it back as it came', async () => {
  const OPEN: Sequence = [[0, '#d2467a', 'rose'], [0.4, '#2a6fd6'], [1, '#101418']];
  const told = (): string[] => [at('.pu-stops__lane').getAttribute('aria-describedby') ?? '', find('.pu-stops__note')?.textContent ?? ''];
  const ways: Record<string, () => Promise<unknown> | void> = {
    'a stop moved': () => drag('.pu-stops__lane', [[0.4], [0.6]]),
    'a stop moved by the keys': async () => {
      await focus(stop(1));
      tapKey('ArrowRight', { altKey: true });
    },
    'a stop added': () => drag('.pu-stops__bar', [[0.7]]),
    'a stop recoloured': async () => {
      await focus(stop(1));
      press(at('.pu-colourvalue__field'));
      press(at('.pu-colourpicker__swatches [aria-label="Coral"]'));
    },
    'spread evenly': () => {
      rightClick(stop(1));
      act(() => line('Spread evenly').click());
    },
  };
  for (const [way, change] of Object.entries(ways)) {
    show({ closes: true, start: OPEN });
    assert.deepEqual(told(), ['', ''], 'its ends are not one yet');
    await change();
    assert.equal(to.commits.length, 1, way);
    assert.deepEqual([value[0], value.at(-1), to.commits[0]!.from], [[0, '#d2467a', 'rose'], [1, '#d2467a', 'rose'], OPEN], way);
    for (const list of to.inputs) assert.deepEqual(list.at(-1), [1, '#d2467a', 'rose'], `${way}: and so it is seen as it goes`);
    assert.deepEqual([told()[0]!.endsWith('-loop'), told()[1]], [true, 'The first colour and the last are one'], way);
    await act(async () => history.undo());
    assert.ok(value === OPEN);
    assert.deepEqual(told(), ['', '']);
    cleanup();
  }
  // Its last recoloured, both take that; a gesture that comes back, or is given back, leaves it as it came.
  show({ closes: true, start: OPEN });
  await drag('.pu-stops__lane', [[0.4], [0.6], [0.4]]);
  await drag('.pu-stops__lane', [[0.4], [0.6]], 'esc');
  assert.deepEqual([to.commits.length, to.cancels.every((list) => list === OPEN), to.cancels.length, value === OPEN], [0, true, 2, true]);
  await focus(stop(2));
  press(at('.pu-colourvalue__field'));
  press(at('.pu-colourpicker__swatches [aria-label="Coral"]'));
  assert.deepEqual([value[0], value[2]], [[0, '#ff6f4e', 'coral'], [1, '#ff6f4e', 'coral']]);
});

test('several that differ: an empty bar and no stops; any change sets them all', async () => {
  show({ mixed: true });
  assert.deepEqual([at('.pu-stops__mixed').textContent, names().length, room(), find('[role="listbox"]') === null], ['Mixed', 0, ['pu-stops__colour 0', 'pu-stops__rest 0'], true], 'its row keeps its room, empty');
  assert.equal(at('.pu-stops').getAttribute('aria-description'), 'Mixed');
  // Its lane shows none, so a press where one of the list given would be takes hold of nothing.
  await drag('.pu-stops__lane', [[0.5], [0.6]]);
  assert.deepEqual([to.inputs.length, to.commits.length, to.chosen], [0, 0, []]);
  // A stop added and pulled off again: nothing is changed, so nothing is set.
  await drag('.pu-stops__bar', [[0.25], [0.3, 80]]);
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 1]);
  await drag('.pu-stops__bar', [[0.25], [0.3]]);
  assert.deepEqual([to.commits.length, places()], [1, [0, 0.3, 0.5, 1]]);
});

test('several that differ, from the menu: pasted colours set them all, those of the one given too', async () => {
  let clip = '#101418 #d2467a #f0c04a';
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: async () => clip } });
  show({ mixed: true });
  press(at('.pu-stops__head .pu-iconbutton'));
  assert.deepEqual(menuLines().map((el) => el.getAttribute('aria-disabled') === 'true'), [false, true, true, true, true, false]);
  await act(async () => press(line('Paste')));
  assert.deepEqual([to.commits.length, value], [1, THREE]);
  clip = '';
});

test('off: nothing moves, is added or opened; a reason is heard and shown; its bar still shows', async () => {
  show({ disabled: 'Locked by the group' });
  await drag('.pu-stops__bar', [[0.25], [0.3]]);
  await drag('.pu-stops__lane', [[0.5], [0.6]]);
  await focus(stop(0));
  tapKey('ArrowRight', { altKey: true });
  for (const name of ['Backspace', 'Enter']) key(name);
  assert.deepEqual([to.inputs.length, to.commits.length, find('.pu-colourpicker') === null], [0, 0, true]);
  assert.equal(dom.document.getElementById(at('[role="listbox"]').getAttribute('aria-describedby')!)!.textContent, 'Locked by the group');
  assert.equal(stop(0).tabIndex, 0);
  assert.ok(paint().includes('#d2467a'));
  cleanup();
  show({ disabled: true });
  assert.equal(stop(0).tabIndex, -1);
  cleanup();
  show({ loading: true });
  assert.deepEqual([at('.pu-stops__bar').getAttribute('role'), at('.pu-stops__bar').getAttribute('aria-busy'), names().length, room()], ['status', 'true', 0, ['pu-stops__colour 0', 'pu-stops__rest 0']]);
  assert.ok(at('.pu-stops__bar').querySelector('.pu-skeleton-shape') !== null, 'as everything still coming is drawn');
});

test('off with a reason, its colours can still be looked through: a press is left to the browser, which gives its stop the keyboard', async () => {
  show({ disabled: 'Locked by the group' });
  const event = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 });
  fire(stop(1), event);
  assert.ok(!event.defaultPrevented);
  await focus(stop(1));
  assert.deepEqual([chosen(), at('.pu-stops__edit').getAttribute('aria-label')], [1, 'Colour 2']);
  tapKey('ArrowRight');
  assert.equal(chosen(), 2);
  cleanup();
  show({ disabled: true });
  assert.ok(!stop(1).hasAttribute('tabindex'), 'with none it takes no keyboard');
});

test('the choice is the consumer’s when it is given, held to the stops there are; none chosen has no row', async () => {
  const m = show({ selected: null });
  assert.deepEqual([chosen(), find('.pu-stops__edit') === null, stop(0).tabIndex], [-1, true, 0]);
  await drag('.pu-stops__lane', [[0.5]]);
  assert.deepEqual([to.chosen, chosen()], [[1], -1]);
  m.render(h(One, { selected: 9 }));
  assert.equal(chosen(), 2);
});

test('its words are the consumer’s to replace, and its numbers are written in the page’s language', () => {
  to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
  dom.document.documentElement.setAttribute('lang', 'de');
  try {
    mount(h(MessagesProvider, { messages: { colour: { stop: (n, count, colour, place) => `Farbe ${n}/${count} ${colour} ${place}` } }, children: h(One, { start: [[0, '#101418'], [0.333, '#ffffff'], [1, '#000000']] }) }));
    assert.equal(names()[1], 'Farbe 2/3 #FFFFFF 33,3%');
  } finally {
    dom.document.documentElement.setAttribute('lang', 'en');
  }
});

// ------------------------------------------------------------------------------------------------ under a finger

const touch = { pointerType: 'touch' };
const finger = (props: Props = {}, beside?: ReactNode): Mounted => show(props, (host) => host.setAttribute('data-density', 'touch'), beside);
/** The part with its second stop chosen, a number of the application's beside it, and `typed` in the place's field or in that
 *  number's. What the number was told is `kept`; how many commits there had been, of both, as each stop was chosen, `before`. */
async function halfTyped(where: 'here' | 'elsewhere', typed = '20', props: Props = {}): Promise<{ field: HTMLInputElement; kept: number[]; before: number[] }> {
  const kept: number[] = [];
  const before: number[] = [];
  const onSelect = (i: number | null): void => {
    to.chosen.push(i);
    before.push(to.commits.length + kept.length);
  };
  finger({ start: THREE, onSelect, ...props }, h('div', { id: 'beside' }, h(Value, { label: 'Width', value: 4, step: 1, resetValue: 0, onCommit: (c: Commit<number>) => void kept.push(c.value) })));
  await focus(stop(1));
  to.chosen.length = 0;
  before.length = 0;
  const field = at(where === 'here' ? '.pu-stops__edit .pu-value input' : '#beside input') as HTMLInputElement;
  await focus(field);
  await typeInto(field, typed);
  return { field, kept, before };
}
/** A finger that comes down at a share of the lane and swipes, until the browser takes it for a scroll. */
async function scroll(where: '.pu-stops__bar' | '.pu-stops__lane', share: number, by = -40): Promise<void> {
  await drag(where, [[share, 22], [share, 22 + by / 4], [share, 22 + by]], 'none', touch);
  await act(async () => pointer(at(where), 'pointercancel', 100 + share * 200, { y: 142 + by, ...touch }));
}

test('a finger’s tap on the bar adds; a double tap adds one; a swipe over it adds none', async () => {
  finger();
  tap(0.25);
  tap(0.25);
  assert.deepEqual([to.commits.length, places(), chosen()], [1, [0, 0.25, 0.5, 1], 1]);
  same(dom.document.activeElement, stop(1));
  await wait(400);
  tap(0.75);
  assert.equal(to.commits.length, 2);
  const swipe = to.inputs.length;
  await drag('.pu-stops__bar', [[0.1], [0.3], [0.4]], 'up', touch);
  assert.deepEqual([to.inputs.length, to.commits.length], [swipe, 2]);
});

test('a page’s swipe that begins on the bar leaves a number half typed as it is, here or elsewhere; a tap there keeps it, and then adds', async () => {
  for (const where of ['here', 'elsewhere'] as const) {
    const { field, kept } = await halfTyped(where);
    await scroll('.pu-stops__bar', 0.75);
    assert.deepEqual([to.commits.length, kept, field.value], [0, [], '20'], where);
    same(dom.document.activeElement, field);
    tap(0.75);
    assert.deepEqual([kept, to.commits.map((c) => places(c.value))], where === 'here' ? [[], [[0, 0.2, 1], [0, 0.2, 0.75, 1]]] : [[20], [[0, 0.5, 0.75, 1]]]);
    cleanup();
  }
});

test('a stop pressed while its place is being typed is still the one pressed, though what is kept moves it from under the pointer', async () => {
  for (const by of [{}, touch]) {
    await halfTyped('here');
    if (by === touch) tap(0.5, '.pu-stops__lane');
    else await drag('.pu-stops__lane', [[0.5]]);
    assert.deepEqual([to.commits.map((c) => places(c.value)), to.chosen], [[[0, 0.2, 1]], []]);
    same(dom.document.activeElement, stop(1));
    cleanup();
    // Carried on, from where it then stands.
    await halfTyped('here');
    await drag('.pu-stops__lane', [[0.5], [0.6]], 'up', by);
    assert.deepEqual(to.commits.map((c) => [c.label, places(c.value)]), [['Move colour', [0, 0.2, 1]], ['Move colour', [0, 0.3, 1]]]);
    cleanup();
    // On the bar right over it: no second colour there.
    await halfTyped('here');
    if (by === touch) tap(0.5);
    else await drag('.pu-stops__bar', [[0.5]]);
    assert.deepEqual([to.commits.map((c) => places(c.value)), chosen()], [[[0, 0.2, 1]], 1]);
    same(dom.document.activeElement, stop(1));
    cleanup();
  }
});

test('a press is on what is drawn: on a stop where its field’s ↑ has brought it, and on the one meant though another, held off the lane, goes as it begins', async () => {
  finger();
  await focus(stop(1));
  await focus(at('.pu-stops__edit .pu-value input'));
  for (let i = 0; i < 2; i += 1) tapKey('ArrowUp', { shiftKey: true });
  assert.deepEqual([places(), to.commits.length], [[0, 0.7, 1], 0]);
  await drag('.pu-stops__lane', [[0.7], [0.8]]);
  assert.deepEqual(to.commits.map((c) => places(c.value)), [[0, 0.7, 1], [0, 0.8, 1]]);
  cleanup();
  finger();
  await drag('.pu-stops__bar', [[0.25], [0.25, 90]], 'none');
  await drag('.pu-stops__lane', [[0.5], [0.6]], 'up', { ...touch, pointerId: 5 });
  assert.deepEqual([to.commits.map((c) => [c.label, places(c.value)]), chosen()], [[['Move colour', [0, 0.6, 1]]], 1]);
});

/** The click a browser makes of a finger's press and lift, where they are near enough to each other. */
const click = (share: number): void => fire(at('.pu-stops__lane'), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 100 + share * 200, clientY: 129 }));
/** What has been kept of `halfTyped`, the places of the stops, and which were chosen since. */
const kept20 = (where: 'here' | 'elsewhere', kept: number[]): unknown[] => [where === 'here' ? to.commits.map((c) => places(c.value)[1]) : kept, places()[1], to.chosen];

test('a page’s swipe that begins on the lane leaves a number half typed as it is and chooses no stop: beside them, up from one, down from one of two', async () => {
  for (const [where, start, share, by] of [
    ...(['here', 'elsewhere'] as const).flatMap((one) => [[one, THREE, 0.25, -40], [one, THREE, 0.25, 40], [one, THREE, 0.5, -40], [one, THREE, 1, -40]] as const),
    ['elsewhere', [THREE[0]!, THREE[2]!], 0, 40],
  ] as const) {
    const { field, kept } = await halfTyped(where, '20', { start });
    await scroll('.pu-stops__lane', share, by);
    assert.deepEqual([to.commits.length, kept, to.chosen, field.value], [0, [], [], '20'], `${where}, from ${share}, ${by} px`);
    same(dom.document.activeElement, field);
    cleanup();
  }
});

test('a finger’s tap on another stop, or a pen’s, does nothing at the press: once it is a tap, what is typed is kept for its own stop, and then the one tapped is chosen and has the keyboard', async () => {
  for (const where of ['here', 'elsewhere'] as const)
    // One that strays, further than a drag's slop and less than a browser's, is still a tap.
    for (const [pointerType, stray] of [['touch', 0], ['touch', -9], ['pen', 0]] as const) {
      const { field, kept, before } = await halfTyped(where);
      // At one go: a machine kept busy between the press and the lift would make it a hold.
      const does = (type: string, y: number): void => act(() => pointer(at('.pu-stops__lane'), type, 300, { y, pointerType }));
      does('pointerdown', 129);
      if (stray) does('pointermove', 129 + stray);
      does('pointerup', 129 + stray);
      assert.deepEqual([to.commits.length, kept, to.chosen], [0, [], []], `${where}, ${pointerType}`);
      same(dom.document.activeElement, field);
      click(1);
      assert.deepEqual([...kept20(where, kept), before], [[where === 'here' ? 0.2 : 20], where === 'here' ? 0.2 : 0.5, [2], [1]], `${where}, ${pointerType}`);
      same(dom.document.activeElement, stop(2));
      cleanup();
    }
  // A click that no pointer made is of no press before it.
  finger();
  tap(1, '.pu-stops__lane');
  await focus(stop(0));
  act(() => stop(1).click());
  assert.deepEqual(to.chosen, [2, 0]);
});

test('a finger’s drag of another stop keeps what is typed as it begins, and then carries that stop', async () => {
  const start: Sequence = [[0, '#101418'], [0.35, '#d2467a'], [0.65, '#3cb4c8'], [1, '#f0c04a']];
  for (const where of ['here', 'elsewhere'] as const) {
    const { field, kept } = await halfTyped(where, '20', { start });
    const does = (type: string, x: number): void => act(() => pointer(at('.pu-stops__lane'), type, x, { y: 129, ...touch }));
    does('pointerdown', 230);
    does('pointermove', 236);
    assert.deepEqual([to.commits.length, kept, to.chosen, field.value], [0, [], [], '20'], 'under its slop');
    does('pointermove', 250);
    await frame();
    assert.deepEqual([...kept20(where, kept), places()[2]], [[where === 'here' ? 0.2 : 20], where === 'here' ? 0.2 : 0.35, [2], 0.75]);
    await lift('.pu-stops__lane', [0.75], touch);
    assert.deepEqual([to.commits.length, places()[2], to.inputs.length], [where === 'here' ? 2 : 1, 0.75, 1]);
    same(dom.document.activeElement, stop(2));
    cleanup();
  }
});

test('a finger’s hold on another stop chooses it as the menu opens, what is typed kept first; its lift is no tap, and the keyboard is on that stop as the menu closes', async () => {
  for (const where of ['here', 'elsewhere'] as const) {
    const { kept } = await halfTyped(where);
    await drag('.pu-stops__lane', [[1]], 'none', touch);
    await wait(480);
    assert.deepEqual(kept20(where, kept), [[where === 'here' ? 0.2 : 20], where === 'here' ? 0.2 : 0.5, [2]]);
    assert.ok(find('[role="menu"]')!.contains(dom.document.activeElement), 'the menu has the keyboard');
    await lift('.pu-stops__lane', [1], touch);
    click(1);
    key('Escape');
    assert.deepEqual([to.chosen, to.commits.length + kept.length], [[2], 1]);
    same(dom.document.activeElement, stop(2));
    cleanup();
  }
  // At a desk's density the menu has the keyboard as soon as it is drawn: the stop does not take it from there.
  show();
  await focus(stop(1));
  await focus(at('.pu-stops__edit .pu-value input'));
  await typeInto(at('.pu-stops__edit .pu-value input') as HTMLInputElement, '20');
  await drag('.pu-stops__lane', [[1]], 'none', { pointerType: 'pen' });
  await wait(480);
  assert.deepEqual([places(), to.chosen], [[0, 0.2, 1], [1, 2]]);
  assert.ok(find('[role="menu"]')!.contains(dom.document.activeElement), 'the menu has the keyboard');
  key('Escape');
  same(dom.document.activeElement, stop(2));
  cleanup();
  // The row's, where the part has no menu: its lift chooses nothing.
  to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
  mount(h(ValueRow.Custom, { label: 'Fill', onReset() {}, children: h(One, { menu: false }) }), (host) => host.setAttribute('data-density', 'touch'));
  lay();
  await drag('.pu-stops__lane', [[1]], 'none', touch);
  await wait(480);
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1);
  await lift('.pu-stops__lane', [1], touch);
  click(1);
  assert.deepEqual(to.chosen, []);
  cleanup();
  // The bar's, over a stop, is not that stop's.
  finger();
  await drag('.pu-stops__bar', [[1]], 'none', touch);
  await wait(480);
  assert.deepEqual([menuLines().length > 0, to.chosen], [true, []]);
  cleanup();
  // A phone's own ask, beside the bar and its lane, is of no stop tapped before.
  finger();
  tap(1, '.pu-stops__lane');
  await focus(stop(0));
  fire(at('.pu-stops__head'), new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, ...touch, button: 0, clientX: 330, clientY: 110 }));
  assert.deepEqual([menuLines().length > 0, to.chosen], [true, [2, 0]]);
});

test('its menu is the whole part’s, by a hold as by a right click: beside the bar too, alone and inside a provider, and of no stop pressed before', async () => {
  const registry = defineMenus({ commands: { keep: { label: 'Keep as a preset', run() {} } }, menus: { window: ['keep'] }, window: 'window', extend: { stops: ['keep'] } });
  for (const provided of [false, true])
    for (const density of ['compact', 'touch'])
      for (const how of ['hold', 'right click']) {
        to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
        mount(provided ? h(ContextMenuProvider, { registry, children: h(One) }) : h(One), (host) => host.setAttribute('data-density', density));
        lay();
        const head = at('.pu-stops__head');
        await act(async () => pointer(stop(1), 'pointerdown', 200, { ...touch, y: 129 }));
        await act(async () => pointer(stop(1), 'pointerup', 200, { ...touch, y: 129 }));
        if (how === 'right click') rightClick(head);
        else {
          await act(async () => pointer(head, 'pointerdown', 330, { ...touch, y: 110 }));
          await wait(480);
          await act(async () => pointer(head, 'pointerup', 330, { ...touch, y: 110 }));
        }
        assert.deepEqual([dom.document.querySelectorAll('[role="menu"]').length, line('Add') !== undefined, line('Keep') !== undefined, to.chosen], [1, true, provided, []], `${how}, ${density}${provided ? ', in a provider' : ''}`);
        cleanup();
        await wait(100);
      }
});

test('a mouse’s press on another stop, with either button, keeps what is typed at once and then chooses; beside the stops it is nobody’s: kept as it lifts, and the field has the keyboard still', async () => {
  for (const where of ['here', 'elsewhere'] as const) {
    for (const button of [0, 2]) {
      const on = await halfTyped(where);
      if (button === 0) await drag('.pu-stops__lane', [[1]], 'none');
      else await act(async () => pointer(stop(2), 'pointerdown', 300, { y: 129, button, buttons: 2 }));
      assert.deepEqual([...kept20(where, on.kept), on.before], [[where === 'here' ? 0.2 : 20], where === 'here' ? 0.2 : 0.5, [2], [1]], `${where}, button ${button}`);
      if (button === 0) same(dom.document.activeElement, stop(2));
      cleanup();
    }
    const { field, kept } = await halfTyped(where);
    await drag('.pu-stops__lane', [[0.25]], 'none');
    assert.deepEqual([to.commits.length, kept, field.value], [0, [], '20']);
    await lift('.pu-stops__lane', [0.25]);
    assert.deepEqual(kept20(where, kept), [[where === 'here' ? 0.2 : 20], where === 'here' ? 0.2 : 0.5, []]);
    same(dom.document.activeElement, field);
    cleanup();
  }
});

test('a word an input method is still at in the place’s field ends as another stop is pressed, and is kept for its own', async () => {
  for (const how of ['a mouse', 'its right button', 'a finger'] as const) {
    const { field } = await halfTyped('here', '3');
    const word = (type: string): boolean => field.dispatchEvent(new dom.Event(type, { bubbles: true }));
    act(() => void word('compositionstart'));
    await typeInto(field, '20');
    // As a browser does: the word ends, and then the field is left.
    field.blur = () => {
      word('compositionend');
      Object.getPrototypeOf(field).blur.call(field);
    };
    if (how === 'a finger') tap(1, '.pu-stops__lane');
    else if (how === 'a mouse') await drag('.pu-stops__lane', [[1]]);
    else await act(async () => pointer(stop(2), 'pointerdown', 300, { y: 129, button: 2, buttons: 2 }));
    assert.deepEqual(kept20('here', []), [[0.2], 0.2, [2]], how);
    cleanup();
  }
});

test('a finger’s tap by a side of the screen, where the system’s own swipes begin, adds nothing', async () => {
  finger();
  const wide = dom.innerWidth;
  // The lane against each side in turn, and no stop where it is tapped.
  for (const [i, [left, edge, within]] of ([[0, 15, 17], [wide - 200, wide - 15, wide - 17]] as const).entries()) {
    placeAt(at('.pu-stops__lane'), { left, top: 120, width: 200, height: 18 });
    for (const [x, added] of [[edge, i], [within, i + 1]] as const) {
      press(at('.pu-stops__bar'), { ...touch, clientX: x, clientY: 110 });
      assert.equal(to.commits.length, added, `${x} of ${wide}`);
      await wait(400);
    }
  }
});

test('a finger drags a stop through the capture’s hand-over, and pulls it 60 px off to take it away', async () => {
  finger();
  implicitCapture(at('.pu-stops__lane'), stop(1));
  at('.pu-stops__lane').style.setProperty('--pu-stops-off', '60px');
  await drag('.pu-stops__lane', [[0.5], [0.53]], 'up', touch);
  assert.equal(to.inputs.length, 0, 'under a finger’s slop');
  await drag('.pu-stops__lane', [[0.5], [0.6], [0.7]], 'up', touch);
  assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length, places()], [2, 1, 0, [0, 0.7, 1]]);
  await drag('.pu-stops__lane', [[0.7], [0.7, 68]], 'up', touch);
  assert.equal(value.length, 3, '59 px');
  await drag('.pu-stops__lane', [[0.7], [0.7, 69]], 'up', touch);
  assert.equal(value.length, 2);
});

test('a finger’s swipe up from a stop is the page’s: nothing moves, nothing is taken away, none is chosen; nor by going up in a drag', async () => {
  finger();
  implicitCapture(at('.pu-stops__lane'), stop(1));
  at('.pu-stops__lane').style.setProperty('--pu-stops-off', '60px');
  for (const [dx, dy] of [[0, -99], [0.04, -99], [-0.04, -40], [0, -200]] as const) {
    await drag('.pu-stops__lane', [[0.5, 22], [0.5 + dx / 4, 22 + dy / 4], [0.5 + dx / 2, 22 + dy / 2], [0.5 + dx, 22 + dy]], 'up', touch);
    assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length, value === THREE, to.chosen], [0, 0, 0, true, []], `${dy} px`);
  }
  // Begun along the lane it is a drag, and however far up it goes the stop is only moved.
  await drag('.pu-stops__lane', [[0.5, 22], [0.6, 22], [0.6, -200]], 'none', touch);
  assert.ok(!stop(1).hasAttribute('data-off'));
  await lift('.pu-stops__lane', [0.6, -200], touch);
  assert.deepEqual([to.commits.length, places()], [1, [0, 0.6, 1]]);
});

test('a finger’s swipe down from a stop moves it by nothing its thumb drifts, and leaves no step; gone aside, the stop follows', async () => {
  finger();
  implicitCapture(at('.pu-stops__lane'), stop(1));
  at('.pu-stops__lane').style.setProperty('--pu-stops-off', '60px');
  const heard = (): unknown[] => [to.inputs.length, to.commits.length, to.cancels.length, value === THREE];
  for (const [down, aside] of [[6, 7], [24, 0], [24, 7], [40, -9], [55, 14], [59, -30]] as const) {
    const way = [0.3, 0.6, 1].map((part) => [0.5 + (aside * part) / 200, 22 + down * part] as const);
    await drag('.pu-stops__lane', [[0.5, 22], ...way], 'up', touch);
    assert.deepEqual(heard(), [0, 0, 0, true], `${down} px down, ${aside} aside`);
  }
  // Pulled off and brought back, whatever it drifted: as it was.
  await drag('.pu-stops__lane', [[0.5, 22], [0.53, 90], [0.53, 40]], 'up', touch);
  assert.deepEqual(heard(), [2, 0, 1, true]);
  // Down first, then further aside than down: carried from there on, however far down it then is.
  await drag('.pu-stops__lane', [[0.5, 22], [0.5, 42], [0.59, 42]], 'none', touch);
  assert.deepEqual(heard(), [2, 0, 1, true]);
  for (const point of [[0.6, 42], [0.62, 70]] as const) {
    await act(async () => pointer(at('.pu-stops__lane'), 'pointermove', 100 + point[0] * 200, { y: 120 + point[1], ...touch }));
    await frame();
    assert.equal(places()[1], point[0]);
  }
  await lift('.pu-stops__lane', [0.62, 70], touch);
  assert.deepEqual([to.commits.length, places()], [1, [0, 0.62, 1]]);
});

test('where no stop can be pulled off, one of two or of a part that is off, its swipe down is the page’s', () => {
  const css = readFileSync(new URL('../styles/components/stops.css', import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '');
  const rule = /([^{}]+)\{\s*touch-action: pan-y;\s*\}/.exec(css)![1]!.trim();
  const free = (): boolean[] => [...dom.document.querySelectorAll('.pu-stops__stop')].map((el) => el.matches(rule));
  for (const [props, of] of [[{}, [false, false, false]], [{ start: [THREE[0]!, THREE[2]!] }, [true, true]], [{ disabled: 'Locked' }, [true, true, true]]] as const) {
    show(props);
    assert.deepEqual(free(), of);
    cleanup();
  }
});

test('a second finger is a cancel, and a hold opens the menu and adds nothing as it lifts', async () => {
  finger();
  await drag('.pu-stops__lane', [[0.5], [0.7]], 'none', touch);
  await act(async () => pointer(at('.pu-stops__bar'), 'pointerdown', 150, { y: 110, ...touch, pointerId: 2 }));
  await lift('.pu-stops__lane', [0.7], touch);
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 1]);
  await act(async () => pointer(at('.pu-stops__bar'), 'pointerup', 150, { y: 110, ...touch, pointerId: 2 }));
  const bar = at('.pu-stops__bar');
  fire(bar, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, ...touch, pointerId: 3, button: 0, buttons: 1, clientX: 150, clientY: 110 }));
  await wait(480);
  assert.ok(menuLines().length > 0);
  fire(bar, new dom.PointerEvent('pointerup', { bubbles: true, cancelable: true, ...touch, pointerId: 3, clientX: 150, clientY: 110 }));
  fire(bar, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 150, clientY: 110 }));
  assert.equal(to.commits.length, 0);
});

test('a finger that has held a stop, and so has its menu, carries it nowhere as it moves on', async () => {
  finger();
  implicitCapture(at('.pu-stops__lane'), stop(1));
  await drag('.pu-stops__lane', [[0.5]], 'none', touch);
  await wait(480);
  assert.ok(menuLines().length > 0);
  for (const x of [220, 240, 260]) {
    await act(async () => pointer(at('.pu-stops__lane'), 'pointermove', x, { y: 129, ...touch }));
    await frame();
  }
  await lift('.pu-stops__lane', [0.8], touch);
  assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length, places(), chosen()], [0, 0, 0, [0, 0.5, 1], 1]);
});

test('with the picker’s sheet up, another stop tapped is the one in it, begun anew; each change is its own stop’s', async () => {
  finger();
  await focus(stop(1));
  key('Enter');
  const code = (): HTMLInputElement => at('.pu-colourpicker__code input') as HTMLInputElement;
  assert.deepEqual([find('.pu-sheet') !== null, code().value], [true, '#D2467A']);
  await focus(code());
  await typeInto(code(), '#00aa00');
  key('Enter');
  assert.ok(find('.pu-colourpicker__before') !== null, 'the colour before, beside it');
  tap(1, '.pu-stops__lane');
  assert.deepEqual([chosen(), find('.pu-sheet') !== null, code().value, find('.pu-colourpicker__before') === null], [2, true, '#F0C04A', true]);
  await focus(code());
  await typeInto(code(), '#0000aa');
  key('Enter');
  assert.deepEqual([to.commits.length, value.map(([, hex]) => hex)], [2, ['#101418', '#00aa00', '#0000aa']]);
});

/** The bar and its lane 300 px down, in a page with so much more to scroll and in what `box` says of a scroller of their own;
 *  the colour's field pressed, and its sheet, 164 px from the top. What is then asked of each: how far, and how. */
type Room = { page: number; box?: { room: number; top: number; style?: string }; sheet?: (sheet: HTMLElement) => void; after?: () => void };
async function asked(room: Room): Promise<string[]> {
  const heard: string[] = [];
  const scroller = (el: HTMLElement, name: string, more: number, top: number): void => {
    placeAt(el, { left: 0, top, width: 360, height: 740 });
    for (const [prop, value] of [['clientHeight', 740], ['scrollHeight', 740 + more], ['scrollTop', 0]] as const) Object.defineProperty(el, prop, { configurable: true, writable: true, value });
    el.scrollBy = ((to_: ScrollToOptions) => void heard.push(`${name} ${to_.top} ${to_.behavior}`)) as typeof el.scrollBy;
  };
  const page = dom.document.documentElement as unknown as HTMLElement;
  const m = show({ selected: 1 }, (host) => {
    host.setAttribute('data-density', 'touch');
    if (room.box) host.setAttribute('style', room.box.style ?? 'overflow-y: auto');
  });
  scroller(page, 'page', room.page, 0);
  if (room.box) scroller(m.host, 'box', room.box.room, room.box.top);
  placeAt(at('.pu-stops__stage'), { left: 16, top: 314, width: 328, height: 76 });
  press(at('.pu-colourvalue__field'));
  const sheet = at('.pu-sheet');
  placeAt(sheet, { left: 0, top: 164, width: 360, height: 576 });
  room.sheet?.(sheet);
  room.after?.();
  await act(async () => undefined);
  await frame();
  cleanup();
  for (const prop of ['clientHeight', 'scrollHeight', 'scrollTop', 'offsetWidth', 'offsetHeight', 'scrollBy', 'getBoundingClientRect']) delete (page as unknown as Record<string, unknown>)[prop];
  return heard;
}

test('under a finger the picker’s sheet covers no bar it need not: what they stand in is scrolled, the innermost first, as far as it has the room', async () => {
  assert.deepEqual(await asked({ page: 1000 }), ['page 234 smooth'], 'its lane 8 px over the sheet');
  assert.deepEqual(await asked({ page: 200 }), ['page 200 smooth'], 'as far as there is');
  assert.deepEqual(await asked({ page: 0 }), [], 'no room');
  assert.deepEqual(await asked({ page: 1000, box: { room: 100, top: 40 } }), ['box 100 smooth', 'page 134 smooth']);
  assert.deepEqual(await asked({ page: 1000, box: { room: 900, top: 250 } }), ['box 64 smooth', 'page 170 smooth'], 'not past its head');
  assert.deepEqual(await asked({ page: 1000, box: { room: 900, top: 40, style: 'overflow-y: auto; scroll-padding-top: 50px' } }), ['box 224 smooth', 'page 10 smooth'], 'nor under what stands over the scroller’s head');
  assert.deepEqual(await asked({ page: 1000, box: { room: 100, top: 40, style: 'overflow-y: hidden' } }), ['page 234 smooth']);
  assert.deepEqual(await asked({ page: 1000, box: { room: 200, top: 40, style: 'overflow-y: auto; position: fixed' } }), ['box 200 smooth'], 'the page does not move what is held to the screen');
  assert.deepEqual(await asked({ page: 1000, box: { room: 100, top: 40, style: 'overflow-y: auto; position: fixed' } }), [], 'nor is it moved when nothing of it would be seen for it');
});

test('and not before that sheet is still, over one at the side, once it is closed, nor when a hand has moved the page', async () => {
  assert.deepEqual(await asked({ page: 1000, sheet: (el) => el.setAttribute('data-side', 'end') }), []);
  assert.deepEqual(await asked({ page: 1000, after: () => placeAt(at('.pu-stops__stage'), { left: 16, top: 250, width: 328, height: 76 }) }), []);
  assert.deepEqual(await asked({ page: 1000, after: () => key('Escape') }), []);
  const was = dom.matchMedia;
  dom.matchMedia = ((query: string) => ({ ...was.call(dom, query), matches: query.includes('reduced-motion') })) as typeof was;
  try {
    assert.deepEqual(await asked({ page: 1000 }), ['page 234 auto'], 'at once for one who asks for less motion');
  } finally {
    dom.matchMedia = was;
  }
  // Rising still: nothing is asked until it has come to rest.
  let still = (): void => {};
  const rising = new Promise<void>((done) => (still = done));
  const proto = dom.HTMLElement.prototype as unknown as { getAnimations(): unknown[] };
  const before = proto.getAnimations;
  proto.getAnimations = () => [{ finished: rising }];
  try {
    assert.deepEqual(await asked({ page: 1000 }), []);
    assert.deepEqual(await asked({ page: 1000, after: () => still() }), ['page 234 smooth']);
  } finally {
    proto.getAnimations = before;
  }
});

// ------------------------------------------------------------------------------------------------ in a row

test('in a row of its own control it takes the row’s name and is off with it', () => {
  to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
  const row = (disabled: boolean | string) => h(ValueRow.Custom, { label: 'Fill', about: 'What it is filled with.', disabled, children: h(One) });
  const m = mount(row(false));
  const named = (el: Element): string => el.getAttribute('aria-labelledby')!.split(' ').map((id) => dom.document.getElementById(id)!.textContent).join(' ');
  assert.deepEqual([named(at('.pu-stops')), named(at('[role="listbox"]'))], ['Fill', 'Fill']);
  assert.match(dom.document.getElementById(at('[role="listbox"]').getAttribute('aria-describedby')!)!.textContent, /What it is filled with/);
  assert.equal(at('.pu-stops__edit .pu-value input').getAttribute('aria-label'), 'Place', 'what stands in it is named by itself');
  m.render(row('Locked by the group'));
  assert.deepEqual([at('.pu-stops').getAttribute('data-state'), at('[role="listbox"]').getAttribute('aria-disabled')], ['disabled', 'true']);
});

test('a finger’s hold on it in a row opens its own menu, and not the row’s over it', async () => {
  to = { inputs: [], gestures: [], commits: [], cancels: [], chosen: [] };
  mount(h(ValueRow.Custom, { label: 'Fill', onReset() {}, children: h(One) }), (host) => host.setAttribute('data-density', 'touch'));
  const bar = at('.pu-stops__bar');
  fire(bar, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, ...touch, pointerId: 21, button: 0, buttons: 1, clientX: 150, clientY: 110 }));
  await wait(480);
  fire(bar, new dom.PointerEvent('pointerup', { bubbles: true, cancelable: true, ...touch, pointerId: 21, clientX: 150, clientY: 110 }));
  assert.deepEqual([dom.document.querySelectorAll('[role="menu"]').length, menuLines()[0]?.textContent], [1, 'Add a colour']);
});

// ------------------------------------------------------------------------------------------------ inside Lights

test('inside Lights: a stop dragged is one commit of the whole arrangement, and one undo gives the sequence back', async () => {
  const start: LightsValue = { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 16 / 9, reading: 'sequence', ground: '#101418', sequence: [[0, '#000000'], [0.5, '#ff0000'], [1, '#ffffff']], lights: [{ id: 'a', x: 0.6, y: 0.4, rx: 0.4, ry: 0.3, angle: 0, strength: 0.7 }] };
  let now = start;
  const commits: Commit<LightsValue>[] = [];
  let steps!: History;
  function Lit() {
    const [lights, setLights] = useState(start);
    now = lights;
    steps = useHistory();
    const withSequence = (stops: Sequence): LightsValue => ({ ...lights, sequence: stops.map(([place, colour]) => [place, colour] as const) });
    const tones = lights.lights.map((light) => ({ at: fieldAt(lights, 16 / 9, lightsToFrame(lights, 16 / 9, light)), label: light.id }));
    return h(Lights, {
      value: lights,
      onInput: setLights,
      onCommit: () => {},
      renderSequence: (sequence) =>
        h(Stops, {
          label: 'Colours',
          value: sequence,
          ticks: tones,
          onInput: (v) => setLights(withSequence(v)),
          onCancel: (v) => setLights(withSequence(v)),
          onCommit: (c) => {
            const next = { ...c, value: withSequence(c.value), from: withSequence(c.from) };
            commits.push(next);
            setLights(next.value);
            steps.record(next, setLights);
          },
        }),
    });
  }
  mount(h(Lit));
  lay();
  assert.ok(Math.abs(Number(at('.pu-stops__tick').style.getPropertyValue('--pu-stops-at')) - 0.7) < 0.02);
  assert.ok(find('.pu-lights__sequence > .pu-lights__bar') !== null && find('.pu-lights__sequence .pu-stops[data-ticks]') !== null, 'what its stylesheet hides, and by what');
  await drag('.pu-stops__lane', [[0.5], [0.7]], 'none');
  assert.deepEqual([now.sequence[1], commits.length], [[0.7, '#ff0000'], 0]);
  await lift('.pu-stops__lane', [0.7]);
  assert.deepEqual([commits.length, commits[0]!.from, now], [1, start, commits[0]!.value]);
  await focus(stop(1));
  key('Delete');
  assert.deepEqual([now.lights.length, now.sequence.length], [1, 2], 'its keys are not the lights’');
  await act(async () => void steps.undo());
  await act(async () => void steps.undo());
  assert.deepEqual(now, start);
});

test('orderStops is what it draws by', () => {
  const start: Sequence = [[0.75, '#0000ff'], [0.25, '#ff0000']];
  show({ start });
  for (const hex of sampleStops(orderStops(start), 33)) assert.ok(paint().includes(hex));
});
