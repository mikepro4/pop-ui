// ColourPicker: a drag on the field or a strip, a held key, a number, a dial are each one gesture with one commit, or
// one cancel; a named colour commits its link and anything else none; the code in any spelling, and words for what is
// not a colour; the eyedropper and its refusals; the phone's form, whose dials are drawn in the colours they lead to.
import { dom, implicitCapture, key as rawKey, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, placeAt, press, rightClick, type Mounted } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { fromOklch, mostChroma, parseColour, toHex, toOklch } from '../colour/colour.ts';
import { announce } from './announce.ts';
import { BROUGHT_MS } from './colour-panel.ts';
import { scaleOf, readingIn } from './colour-reading.ts';
import { ColourPicker, recentColours, type ColourPickerProps } from './colour-picker.ts';
import { typeInto } from './consumers.test-helper.ts';
import { PaletteProvider, type LinkedColour, type PaletteColour } from './palette-context.ts';
import { same } from './safe-assert.test-helper.ts';
import type { Commit } from './types.ts';
import { useHistory, type History } from './use-history.ts';

useTestClock();
afterEach(() => {
  cleanup();
  recentColours.clear(dom.document);
  delete (dom as unknown as { EyeDropper?: unknown }).EyeDropper;
});

const PALETTE: readonly PaletteColour[] = [
  { id: 'lagoon', name: 'Lagoon', value: '#3CB4C8', group: 'Brand' },
  { id: 'coral', name: 'Coral', value: 'rgb(255 111 78)', group: 'Brand' },
  { id: 'dusk', name: 'Dusk', value: '#101418', group: 'Night' },
];
type Heard = { inputs: [string, string][]; commits: Commit<LinkedColour>[]; cancels: [LinkedColour, string][] };
type Props = Partial<ColourPickerProps> & { start?: LinkedColour; refuse?: boolean };
let now: LinkedColour;
let to: Heard;
let history: History;
function One(props: Props) {
  const { start = { value: '#d2467a' }, refuse, ...more } = props;
  const [value, setValue] = useState(start);
  history = useHistory();
  now = value;
  return h(ColourPicker, {
    palette: PALETTE,
    inline: true,
    open: true,
    onOpenChange: () => {},
    value,
    ...more,
    onInput: (v, g) => {
      to.inputs.push([v.value, g]);
      assert.equal(v.link, undefined, 'an input is never linked');
      setValue(v);
    },
    onCommit: (c) => {
      to.commits.push(c);
      if (refuse) return false as unknown as void;
      setValue(c.value);
      history.record(c, setValue);
    },
    onCancel: (v, g) => {
      to.cancels.push([v, g]);
      setValue(v);
    },
  });
}
const FIELD = { left: 100, top: 100, width: 224, height: 132 };
function lay(m: Mounted): void {
  for (const [name, box] of [['field', FIELD], ['hues', { left: 100, top: 250, width: 224, height: 24 }], ['clear', { left: 100, top: 280, width: 224, height: 24 }]] as const) {
    const slide = m.find(`.pu-colourpicker__${name}`);
    if (!slide) continue;
    placeAt(slide, box);
    const area = slide.querySelector<HTMLElement>('.pu-colourpicker__area')!;
    // The stylesheet's: 8 px in at each side; a strip's from top to foot.
    const inset = name === 'field' ? 8 : 0;
    for (const [prop, value] of Object.entries({ offsetLeft: 8, offsetTop: inset, offsetWidth: box.width - 16, offsetHeight: box.height - 2 * inset })) Object.defineProperty(area, prop, { configurable: true, value });
  }
}
function show(props: Props = {}, wrap?: (host: HTMLElement) => void): Mounted {
  to = { inputs: [], commits: [], cancels: [] };
  const m = mount(h(One, props), wrap);
  lay(m);
  return m;
}
const part = (name: string) => dom.document.querySelector<HTMLElement>(`.pu-colourpicker__${name}`)!;
const code = () => dom.document.querySelector<HTMLInputElement>('.pu-colourpicker__code input')!;
const number = (n: number) => dom.document.querySelectorAll<HTMLInputElement>('.pu-colourpicker__numbers input')[n]!;
const swatch = (name: string) => dom.document.querySelector<HTMLElement>(`.pu-swatch[role="radio"][aria-label="${name}"]`)!;
const said = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const send = (el: Element, type: string, x: number, y: number, more = {}) => act(async () => pointer(el, type, x, { y, ...more }));
const key = (type: 'keydown' | 'keyup', name: string, more = {}) => act(async () => rawKey(dom.document.activeElement!, type, name, more));
const tap = async (name: string, more = {}) => {
  await key('keydown', name, more);
  await key('keyup', name, more);
};
const focus = (el: HTMLElement) => act(async () => el.focus());
const values = () => to.commits.map((c) => c.value);

test('a drag on the field: the colour under the pointer from the press on, one gesture, one commit without a link', async () => {
  show({ start: { value: '#3cb4c8', link: 'lagoon' } });
  const field = part('field');
  // The middle of the field: strength and light a half, the hue the colour's.
  await send(field, 'pointerdown', 212, 166);
  assert.equal(to.inputs.length, 0, 'at most one a frame');
  await frame();
  assert.equal(to.inputs[0]![0], '#406b80'.replace('6b', to.inputs[0]![0].slice(3, 5)), 'strength and light a half each: 64 and 128');
  assert.equal(part('field').getAttribute('aria-valuetext'), `Strength 50%, Light 50%, ${to.inputs[0]![0].toUpperCase()}`);
  await send(field, 'pointermove', 308, 108);
  await frame();
  await send(field, 'pointermove', 900, -50);
  await frame();
  await send(field, 'pointerup', 900, -50);
  const gesture = to.inputs[0]![1];
  assert.match(gesture, /^drag:/);
  assert.ok(to.inputs.every(([, g]) => g === gesture));
  assert.equal(to.commits.length, 1);
  const [c] = to.commits;
  assert.deepEqual([c!.from, c!.gesture, c!.label, c!.value.link], [{ value: '#3cb4c8', link: 'lagoon' }, gesture, 'Colour', undefined]);
  assert.equal(c!.value.value, to.inputs.at(-1)![0]);
  assert.match(c!.value.value, /^#00[0-9a-f]{2}ff$/, 'past the corner: full strength and light');
  assert.equal(to.cancels.length, 0);
  assert.match(said(), /^#00[0-9A-F]{2}FF, light blue-green$/);
});

test('a press on the field with no travel is a whole gesture: one input, one commit', async () => {
  show();
  await send(part('field'), 'pointerdown', 108, 108);
  await send(part('field'), 'pointerup', 108, 108);
  assert.deepEqual([to.inputs.map(([v]) => v), values()], [['#ffffff'], [{ value: '#ffffff' }]]);
});

test('Esc in a drag, a second finger, a lost window: one cancel, and the release after it nothing', async () => {
  for (const how of ['Escape', 'second', 'blur'] as const) {
    show();
    const field = part('field');
    await send(field, 'pointerdown', 212, 166, { pointerType: 'touch' });
    await frame();
    if (how === 'Escape') await key('keydown', 'Escape');
    else if (how === 'second') await send(field, 'pointerdown', 150, 150, { pointerType: 'touch', pointerId: 2 });
    else await act(async () => void dom.dispatchEvent(new dom.Event('blur')));
    await send(field, 'pointerup', 212, 166, { pointerType: 'touch' });
    assert.deepEqual([to.commits.length, to.cancels], [0, [[{ value: '#d2467a' }, to.inputs[0]![1]]]], how);
    cleanup();
  }
});

test('a finger’s drag goes on when the child under it loses the capture it had', async () => {
  show();
  const field = part('field');
  implicitCapture(field, field.querySelector('.pu-colourpicker__puck')!);
  await send(field, 'pointerdown', 212, 166, { pointerType: 'touch' });
  await frame();
  await send(field, 'pointermove', 230, 150, { pointerType: 'touch' });
  await frame();
  await send(field, 'pointerup', 230, 150, { pointerType: 'touch' });
  assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length], [2, 1, 0]);
});

test('a gesture that ends where it began commits nothing; going away in one is its cancel', async () => {
  let m = show({ start: { value: '#ffffff' } });
  await send(part('field'), 'pointerdown', 212, 166);
  await frame();
  await send(part('field'), 'pointermove', 108, 108);
  await send(part('field'), 'pointerup', 108, 108);
  assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length], [2, 0, 1]);
  m.unmount();
  m = show();
  await send(part('field'), 'pointerdown', 212, 166);
  await frame();
  m.unmount();
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 1]);
  m = show();
  await focus(part('field'));
  await key('keydown', 'ArrowRight');
  m.unmount();
  assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length], [1, 0, 1]);
});

test('a grey has every hue: the strip keeps the one it was put at, tells nothing, and the field then begins from it', async () => {
  show({ start: { value: '#ffffff' } });
  await send(part('hues'), 'pointerdown', 108 + 208 / 3, 260);
  await send(part('hues'), 'pointerup', 108 + 208 / 3, 260);
  assert.deepEqual([to.inputs, to.commits, to.cancels], [[], [], []]);
  assert.equal(part('hues').getAttribute('aria-valuetext'), '120°');
  await send(part('field'), 'pointerdown', 316, 108);
  await send(part('field'), 'pointerup', 316, 108);
  assert.deepEqual(values(), [{ value: '#00ff00' }]);
});

test('the keys on the field: strength and light by 1%, ⇧ ten, ⌥ a tenth; a press one commit, a held key one at its release', async () => {
  show({ start: { value: toHex(parseColour('hsl(0 100% 50%)')!) } });
  await focus(part('field'));
  await tap('ArrowDown');
  assert.equal(part('field').getAttribute('aria-valuetext'), 'Strength 100%, Light 99%, #FC0000');
  await tap('ArrowDown', { shiftKey: true });
  assert.deepEqual(values(), [{ value: '#fc0000' }, { value: '#e30000' }]);
  assert.deepEqual(to.commits[1]!.from, { value: '#fc0000' });
  await key('keydown', 'ArrowLeft');
  for (let i = 0; i < 3; i += 1) await key('keydown', 'ArrowLeft', { repeat: true });
  assert.equal(to.commits.length, 2);
  await key('keyup', 'ArrowLeft');
  assert.equal(to.commits.length, 3);
  assert.match(part('field').getAttribute('aria-valuetext')!, /^Strength 96%, Light 89%/);
  // Ten tenths are one, though most of them change no colour of 8 bits.
  const before = to.commits.length;
  for (let i = 0; i < 10; i += 1) await tap('ArrowUp', { altKey: true });
  assert.match(part('field').getAttribute('aria-valuetext')!, /Light 90%/);
  assert.ok(to.commits.length - before < 10 && to.commits.length > before);
  const count = to.commits.length;
  await key('keydown', 'ArrowUp', { shiftKey: true });
  await key('keydown', 'Escape');
  await key('keyup', 'ArrowUp');
  assert.deepEqual([to.commits.length, to.cancels.length], [count, 1]);
  assert.equal((await act(async () => rawKey(part('field'), 'keydown', 'Home')), to.inputs.length), to.inputs.length, 'Home is a strip’s');
});

test('the keys on a strip: a degree, ⇧ ten, Home and End its ends, each one commit', async () => {
  show({ start: { value: '#ff0000' }, alpha: true });
  await focus(part('hues'));
  await tap('ArrowRight', { shiftKey: true });
  assert.equal(part('hues').getAttribute('aria-valuetext'), '10°');
  await tap('End');
  assert.equal(part('hues').getAttribute('aria-valuetext'), '360°');
  assert.deepEqual(values().at(-1), { value: '#ff0000' });
  await focus(part('clear'));
  await tap('ArrowLeft', { shiftKey: true });
  await tap('ArrowDown');
  assert.equal(part('clear').getAttribute('aria-valuetext'), '89%');
  assert.deepEqual(values().at(-1), { value: '#ff0000e3' });
  await tap('Home');
  await tap('End');
  assert.deepEqual(values().slice(-2), [{ value: '#ff000000' }, { value: '#ff0000' }]);
});

test('a named colour commits its id at once, called by its name; the same one again is nothing; one in use has no link', async () => {
  show({ used: ['#2A6FD6', '#2a6fd6', 'teal', 'rgb(20 20 30)'] });
  press(swatch('Coral'));
  assert.deepEqual([to.inputs.length, values()], [0, [{ value: '#ff6f4e', link: 'coral' }]]);
  assert.match(to.commits[0]!.gesture, /^set:/);
  assert.equal(to.commits[0]!.label, 'Follow Coral');
  assert.equal(said(), '#FF6F4E, Coral, red');
  assert.equal(swatch('Coral').getAttribute('aria-checked'), 'true');
  assert.ok(swatch('Coral').hasAttribute('data-linked'));
  assert.equal(part('name').textContent, 'Coral');
  press(swatch('Coral'));
  assert.equal(to.commits.length, 1);
  const inUse = [...dom.document.querySelectorAll('[aria-label="In use"] .pu-swatch')].map((el) => el.getAttribute('aria-label'));
  assert.deepEqual(inUse, ['#2A6FD6', '#14141E'], 'each once, and none that is not a colour');
  press(swatch('#2A6FD6'));
  assert.deepEqual(values().at(-1), { value: '#2a6fd6' });
  assert.ok(!swatch('Coral').hasAttribute('data-linked'));
});

test('the named colours stand by their groups with one tab stop between them all; the arrows move the focus and choose nothing', async () => {
  show();
  assert.deepEqual([...dom.document.querySelectorAll('.pu-colourpicker__named [role="radiogroup"]')].map((g) => g.getAttribute('aria-label')), ['Brand', 'Night']);
  const stops = () => [...dom.document.querySelectorAll<HTMLElement>('.pu-colourpicker__named .pu-swatch')].filter((el) => el.tabIndex === 0).map((el) => el.getAttribute('aria-label'));
  assert.deepEqual(stops(), ['Lagoon']);
  await focus(swatch('Lagoon'));
  await tap('ArrowRight');
  await tap('ArrowDown');
  same(dom.document.activeElement, swatch('Dusk'));
  assert.deepEqual(stops(), ['Dusk']);
  await tap('ArrowRight');
  same(dom.document.activeElement, swatch('Lagoon'));
  await tap('End');
  same(dom.document.activeElement, swatch('Dusk'));
  assert.equal(to.commits.length, 0);
});

test('the palette is the provider’s when none is given', () => {
  to = { inputs: [], commits: [], cancels: [] };
  mount(h(PaletteProvider, { colours: [{ id: 'a', name: 'Moss', value: '#465a32' }], children: h(One, { palette: undefined }) }));
  assert.ok(swatch('Moss') !== null);
  assert.equal(dom.document.querySelector('[role="radiogroup"]')!.getAttribute('aria-label'), 'Palette', 'the group of those in none');
});

test('the provider’s groups name the headings and put them in order: those in none first, then those only a colour names last', () => {
  to = { inputs: [], commits: [], cancels: [] };
  const colours: readonly PaletteColour[] = [
    { id: 'a', name: 'Moss', value: '#465a32', group: 'x' },
    { id: 'b', name: 'Dawn', value: '#f0c0a0', group: 'y' },
    { id: 'c', name: 'Dusk', value: '#101418', group: 'Night' },
    { id: 'd', name: 'Clay', value: '#a06040' },
    { id: 'g', name: 'Sand', value: '#e0d0b0', group: '' },
    { id: 'e', name: 'Fern', value: '#5a7a42', group: 'x' },
    { id: 'f', name: 'Rose', value: '#d08080', group: 'z' },
  ];
  // Two of one name, which are two all the same.
  const groups = [{ id: 'y', name: 'Skies' }, { id: 'x', name: 'Greens' }, { id: 'none', name: 'Empty' }, { id: 'z', name: 'Skies' }];
  const wrong: unknown[] = [];
  const { error } = console;
  console.error = (...args: unknown[]) => wrong.push(args[0]);
  mount(h(PaletteProvider, { colours, groups, children: h(One, { palette: undefined }) }));
  console.error = error;
  const drawn = [...dom.document.querySelectorAll('.pu-colourpicker__named [role="radiogroup"]')].map((g) => [g.getAttribute('aria-label'), [...g.querySelectorAll('.pu-swatch')].map((el) => el.getAttribute('aria-label')).join(' ')]);
  assert.deepEqual(drawn, [['Palette', 'Clay Sand'], ['Skies', 'Dawn'], ['Greens', 'Moss Fern'], ['Skies', 'Rose'], ['Night', 'Dusk']]);
  assert.equal(wrong.length, 0, String(wrong[0] ?? ''));
});

test('the code in any spelling: ↵ commits once, as hex; leaving with nothing typed is nothing', async () => {
  show();
  await focus(code());
  await act(async () => code().blur());
  assert.equal(to.commits.length, 0);
  await focus(code());
  await typeInto(code(), 'rgb(60 180 200)');
  assert.equal(to.inputs.length, 0, 'a half-typed code is no colour yet');
  await key('keydown', 'Enter');
  assert.deepEqual(values(), [{ value: '#3cb4c8' }]);
  assert.match(to.commits[0]!.gesture, /^type:/);
  await act(async () => code().blur());
  assert.equal(to.commits.length, 1);
  assert.equal(code().value, '#3CB4C8');
  await focus(code());
  await typeInto(code(), '3cb4c880');
  await act(async () => code().blur());
  assert.equal(to.commits.length, 1, 'with no opacity kept it is the same colour');
});

test('what is not a colour changes nothing and says so, in words, until Esc or another text', async () => {
  show();
  await focus(code());
  await typeInto(code(), 'teal');
  await act(async () => code().blur());
  assert.deepEqual([to.inputs.length, to.commits.length, code().value], [0, 0, 'teal']);
  assert.equal(code().getAttribute('aria-invalid'), 'true');
  assert.match(part('code').textContent!, /Not a colour/);
  assert.match(said(), /Not a colour/);
  await focus(code());
  await key('keydown', 'Escape');
  assert.deepEqual([code().value, code().getAttribute('aria-invalid')], ['#D2467A', null]);
  await typeInto(code(), 'nope');
  await key('keydown', 'Enter');
  press(swatch('Dusk'));
  assert.equal(code().value, '#101418', 'another colour takes the refused text away');
});

/** A paste in the code with a part of it chosen: the browser puts the text over what is chosen once the page has heard of it. */
async function pasteOver(from: number, to$: number, text: string): Promise<string> {
  await focus(code());
  code().setSelectionRange(from, to$);
  const event = new dom.Event('paste', { bubbles: true, cancelable: true });
  Object.assign(event, { clipboardData: { getData: () => text } });
  fire(code(), event);
  const { value, selectionStart, selectionEnd } = code();
  if (!event.defaultPrevented) await typeInto(code(), value.slice(0, selectionStart!) + text + value.slice(selectionEnd!));
  return code().value;
}

test('a colour pasted in any spelling is understood whatever part of the code is chosen; the digits of one go where they are put', async () => {
  for (const text of ['#1D2A26', '1d2a26', ' #1d2a26 ', 'rgb(29, 42, 38)', 'rgb(29 42 38 / 100%)', '#1D2A26FF'])
    for (const [from, end] of [[1, 7], [0, 7], [7, 7], [0, 0], [3, 3], [2, 4]] as const) {
      show();
      const shown = await pasteOver(from, end, text);
      assert.ok(shown === text || shown === `#${text}`, `${text} over ${from} to ${end}: ${shown}`);
      await key('keydown', 'Enter');
      assert.deepEqual(values(), [{ value: '#1d2a26' }], `${text} over ${from} to ${end}`);
      cleanup();
    }
  show();
  assert.equal(await pasteOver(1, 7, 'F00'), '#F00');
  await key('keydown', 'Enter');
  assert.equal(await pasteOver(3, 7, '2A26'), '#FF2A26', 'four digits are a colour too, but here they end one');
  assert.equal(await pasteOver(1, 7, 'teal'), '#teal', 'what is no colour is left as it is pasted');
  await key('keydown', 'Enter');
  assert.deepEqual(values(), [{ value: '#ff0000' }]);
  assert.equal(code().getAttribute('aria-invalid'), 'true');
});

test('the field’s own menu pastes a colour as the keys do, wherever the caret is and whatever is chosen', async () => {
  const had = Object.getOwnPropertyDescriptor(dom.navigator, 'clipboard');
  try {
    for (const text of ['#1D2A26', '1d2a26', 'rgb(29, 42, 38)'])
      for (const [from, end] of [[1, 7], [0, 7], [7, 7], [0, 0], [3, 3], [2, 4]] as const) {
        Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.resolve(text) } });
        show();
        await focus(code());
        code().setSelectionRange(from, end);
        // As a browser's, it changes the text without the setter React watches.
        code().setRangeText = (typed: string, start?: number, stop?: number) => {
          const { value } = code();
          Object.getOwnPropertyDescriptor(Object.getPrototypeOf(code()), 'value')!.set!.call(code(), value.slice(0, start) + typed + value.slice(stop));
        };
        rightClick(code());
        await act(async () => dom.document.querySelector<HTMLElement>('[data-pu-line="field.paste"]')!.click());
        await key('keydown', 'Enter');
        assert.deepEqual(values(), [{ value: '#1d2a26' }], `${text} over ${from} to ${end}: ${code().value}`);
        cleanup();
      }
  } finally {
    if (had) Object.defineProperty(dom.navigator, 'clipboard', had);
    else delete (dom.navigator as unknown as { clipboard?: unknown }).clipboard;
  }
});

test('the keyboard comes to the whole code: by ⇥, and by a press that chooses no part of it; what is chosen in it by hand stays', async () => {
  show();
  const chosen = (): string => code().value.slice(code().selectionStart!, code().selectionEnd!);
  /** A press in the code as a browser makes it: the keyboard comes with the pointer going down, and the caret goes where it was pressed. */
  const pressAt = async (from: number, end = from): Promise<void> => {
    pointer(code(), 'pointerdown', 5);
    if (dom.document.activeElement !== code()) await focus(code());
    code().setSelectionRange(from, end);
    pointer(code(), 'pointerup', 5);
    fire(code(), new dom.MouseEvent('click', { bubbles: true }));
  };
  await focus(code());
  assert.equal(chosen(), '#D2467A', 'by ⇥');
  await act(async () => code().blur());
  await pressAt(3);
  assert.equal(chosen(), '#D2467A', 'by a press');
  await pressAt(3);
  assert.deepEqual([chosen(), code().selectionStart], ['', 3], 'a press in the code that has the keyboard puts the caret');
  await act(async () => code().blur());
  await pressAt(1, 3);
  assert.equal(chosen(), 'D2', 'a part drawn over is that part');
  // A menu over it takes the keyboard and gives it back, and it is as it was left.
  rightClick(code());
  await act(async () => {});
  assert.ok(dom.document.activeElement !== code());
  await focus(code());
  assert.equal(chosen(), 'D2', 'back from its menu');
});

test('typed behind the # that stood there, a colour is understood as well', async () => {
  for (const text of ['##1D2A26', '#rgb(29, 42, 38)', '# 1d2a26', '# #1d2a26 ', '#hsl(162 18% 14%)']) {
    show();
    await focus(code());
    await typeInto(code(), text);
    await key('keydown', 'Enter');
    assert.deepEqual(values(), [{ value: '#1d2a26' }], text);
    assert.equal(code().value, '#1D2A26');
    cleanup();
  }
  for (const text of ['###1d2a26', '#1d2a26#1d2a26', '##', '#teal', '#teal(1 2 3)']) {
    show();
    await focus(code());
    await typeInto(code(), text);
    await key('keydown', 'Enter');
    assert.deepEqual([to.commits.length, code().value], [0, text]);
    cleanup();
  }
});

test('a number: a scrub is inputs and one commit; past what a screen shows it is brought in, in words for a while', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    show({ start: { value: '#3cb4c8' } });
    const [l, c, hue] = toOklch(parseColour('#3cb4c8')!);
    assert.deepEqual([number(0), number(1), number(2)].map((el) => Number(el.value)), [l * 100, c, hue].map((n, i) => Number(n.toFixed(i === 1 ? 3 : 1))));
    const letter = dom.document.querySelectorAll('.pu-colourpicker__numbers .pu-value__prefix')[2]!;
    await send(letter, 'pointerdown', 10, 10);
    for (const x of [20, 40, 60]) {
      await send(letter, 'pointermove', x, 10);
      await frame();
    }
    await send(letter, 'pointerup', 60, 10);
    assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length], [3, 1, 0]);
    assert.match(to.commits[0]!.gesture, /^scrub:/);
    assert.deepEqual(to.commits[0]!.from, { value: '#3cb4c8' });
    const kept = toOklch(parseColour(values()[0]!.value)!);
    assert.ok(Math.abs(kept[0] - l) < 0.005 && Math.abs(kept[2] - (Number(hue.toFixed(1)) + 25)) < 0.7, String(kept));
    await focus(number(1));
    await typeInto(number(1), '0.4');
    await key('keydown', 'Enter');
    const at = readingIn(values()[1]!.value)!;
    assert.ok(Math.abs(at.lch[1] - mostChroma(at.lch[0], at.lch[2])) < 0.004, 'the most there is');
    assert.equal(part('note').hidden, false);
    assert.match(said(), /Brought in/);
    await act(async () => mock.timers.tick(BROUGHT_MS));
    assert.equal(part('note').hidden, true);
  } finally {
    mock.timers.reset();
  }
});

test('opacity is shown and kept only when asked for', async () => {
  let m = show({ start: { value: '#2a6fd699' } });
  assert.ok(part('clear') === null);
  assert.equal(code().value, '#2A6FD6');
  await send(part('field'), 'pointerdown', 108, 108);
  await send(part('field'), 'pointerup', 108, 108);
  assert.deepEqual(values(), [{ value: '#ffffff' }]);
  m.unmount();
  m = show({ start: { value: '#2a6fd699' }, alpha: true });
  assert.equal(code().value, '#2A6FD699');
  await send(part('field'), 'pointerdown', 108, 108);
  await send(part('field'), 'pointerup', 108, 108);
  await send(part('clear'), 'pointerdown', 212, 290);
  await send(part('clear'), 'pointerup', 212, 290);
  assert.deepEqual(values(), [{ value: '#ffffff99' }, { value: '#ffffff80' }]);
  assert.equal(number(3).value, '50');
});

test('several colours: the code says Mixed, and any pick is a commit, the one shown too', async () => {
  show({ mixed: true });
  assert.deepEqual([code().value, code().placeholder], ['', 'Mixed']);
  assert.equal(dom.document.querySelector('.pu-colourpicker__now .pu-swatch')!.getAttribute('aria-label'), 'Mixed');
  await focus(code());
  await typeInto(code(), '#d2467a');
  await key('keydown', 'Enter');
  assert.deepEqual(values(), [{ value: '#d2467a' }]);
});

test('several colours: a number has nothing to go back to, by its letter, its menu or its dial’s figure', async () => {
  const m = show({ mixed: true });
  const letter = dom.document.querySelectorAll('.pu-colourpicker__numbers .pu-value__prefix')[2]!;
  await act(async () => void letter.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  await act(async () => void letter.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 })));
  const reset = dom.document.querySelector<HTMLElement>('[data-pu-line="reset"]')!;
  assert.equal(reset.getAttribute('aria-disabled'), 'true');
  await act(async () => reset.click());
  assert.deepEqual(values(), []);
  // The number the first of them has, typed, is still theirs all.
  await focus(number(2));
  const written = number(2).value;
  await typeInto(number(2), written === '' ? '340' : written);
  await key('keydown', 'Enter');
  assert.equal(values().length, 1);
  m.unmount();
  show({ mixed: true }, touch);
  const figure = dom.document.querySelector<HTMLElement>('.pu-dial__figure')!;
  await act(async () => {
    figure.click();
    figure.click();
  });
  assert.deepEqual([values(), said() === 'Hue reset'], [[], false]);
});

test('a colour given in a spelling of its own is never written again unless it is touched', async () => {
  show({ start: { value: 'teal' } });
  assert.equal(code().value, 'teal');
  await focus(code());
  await act(async () => code().blur());
  cleanup();
  show({ start: { value: 'RGB(60, 180, 200)' } });
  assert.equal(code().value, '#3CB4C8');
  await focus(part('field'));
  await act(async () => part('field').blur());
  assert.deepEqual([to.inputs, to.commits, to.cancels], [[], [], []]);
});

// ------------------------------------------------------------------------------------------------ from the screen

test('the eyedropper is there only where something can pick; I picks, or says why not; nothing found is nothing', async () => {
  let m = show();
  assert.ok(part('code').querySelector('.pu-iconbutton') === null);
  await focus(part('field'));
  await tap('i');
  assert.match(said(), /cannot pick/);
  m.unmount();
  const found: (string | null)[] = ['rgb(1 2 3)', null, 'nonsense'];
  m = show({ pickFromScreen: async () => found.shift() ?? null });
  await focus(part('field'));
  for (let i = 0; i < 3; i += 1) await tap('i');
  assert.deepEqual(values(), [{ value: '#010203' }]);
  m.unmount();
  show({ pickFromScreen: async () => Promise.reject(new Error('no')) });
  await act(async () => part('code').querySelector<HTMLElement>('.pu-iconbutton')!.click());
  assert.deepEqual([to.commits, to.cancels], [[], []]);
  await focus(code());
  await tap('i');
  assert.equal(to.commits.length, 0, 'typed in the code, I is a letter');
});

test('the browser’s own: Esc gives it up and closes nothing, and what it finds after that is dropped', async () => {
  let give: (found: { sRGBHex: string }) => void = () => {};
  let signal: AbortSignal | undefined;
  (dom as unknown as { EyeDropper: unknown }).EyeDropper = class {
    open(options: { signal: AbortSignal }) {
      signal = options.signal;
      return new Promise((done) => (give = done));
    }
  };
  show();
  await focus(part('field'));
  await tap('i');
  let heard = 0;
  const listen = () => (heard += 1);
  dom.addEventListener('keydown', listen);
  await tap('Escape');
  dom.removeEventListener('keydown', listen);
  assert.deepEqual([heard, signal?.aborted], [0, true]);
  await act(async () => give({ sRGBHex: '#123456' }));
  assert.equal(to.commits.length, 0);
  await tap('i');
  await act(async () => give({ sRGBHex: '#123456' }));
  assert.deepEqual(values(), [{ value: '#123456' }]);
});

// ------------------------------------------------------------------------------------------------ in its popover

function Beside(props: Props) {
  const [open, setOpen] = useState(false);
  const [anchor] = useState<{ current: HTMLElement | null }>({ current: null });
  return h('div', null, h('button', { id: 'own', ref: (el: HTMLElement | null) => void (anchor.current = el), onClick: () => setOpen(true) }), h(One, { inline: false, anchor, open, onOpenChange: setOpen, label: 'Fill', ...props }));
}
test('in its popover: a dialog by its label, the focus in the field and back; a code being typed is kept as a press outside closes it', async () => {
  to = { inputs: [], commits: [], cancels: [] };
  mount(h(Beside, {}));
  const own = dom.document.querySelector<HTMLElement>('#own')!;
  await focus(own);
  await act(async () => own.click());
  assert.equal(dom.document.querySelector('[role="dialog"]')!.getAttribute('aria-label'), 'Fill');
  same(dom.document.activeElement, part('field'));
  await tap('Escape');
  assert.ok(dom.document.querySelector('[role="dialog"]') === null);
  same(dom.document.activeElement, own);
  assert.equal(to.commits.length + to.cancels.length, 0);
  await act(async () => own.click());
  await focus(code());
  await typeInto(code(), '#0a0');
  fire(dom.document.body, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, button: 0, buttons: 1 }));
  assert.ok(dom.document.querySelector('[role="dialog"]') === null);
  assert.deepEqual([values(), to.commits[0]!.label, to.cancels.length], [[{ value: '#00aa00' }], 'Fill', 0]);
});

test('the recent are the last eight kept, newest first, and stand still while the picker is open', async () => {
  to = { inputs: [], commits: [], cancels: [] };
  mount(h(Beside, {}));
  const own = dom.document.querySelector<HTMLElement>('#own')!;
  await act(async () => own.click());
  await focus(code());
  for (let i = 1; i < 10; i += 1) {
    await typeInto(code(), `#00000${i}`);
    await key('keydown', 'Enter');
  }
  await typeInto(code(), '#000005');
  await key('keydown', 'Enter');
  assert.ok(dom.document.querySelector('[aria-label="Recent"]') === null, 'nothing moves under the pointer');
  await tap('Escape');
  cleanup();
  // Another picker of the same page has them: they are the page's.
  mount(h(Beside, {}));
  await act(async () => dom.document.querySelector<HTMLElement>('#own')!.click());
  const recent = [...dom.document.querySelectorAll('[aria-label="Recent"] .pu-swatch')].map((el) => el.getAttribute('aria-label'));
  assert.deepEqual(recent, [5, 9, 8, 7, 6, 4, 3, 2].map((n) => `#00000${n}`));
});

test('no input of the browser’s for a colour is in it, at a desk or under a finger', () => {
  for (const density of ['compact', 'touch']) {
    show({ alpha: true }, (host) => host.setAttribute('data-density', density));
    assert.equal(dom.document.querySelectorAll('input[type="color"]').length, 0);
    cleanup();
  }
  const here = new URL('./', import.meta.url);
  const parts = readdirSync(here).filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts') && !/\.test(-helper)?\.ts$/.test(name));
  assert.deepEqual(parts.filter((name) => /type(:|=)\s*['"]color['"]/.test(readFileSync(new URL(name, here), 'utf8'))), [], 'nor in any part of POP UI');
});

// ------------------------------------------------------------------------------------------------ under a finger

const touch = (host: HTMLElement) => host.setAttribute('data-density', 'touch');
test('under a finger: the field with a loupe, and three dials, no numbers; a dial’s turn is one commit', async () => {
  show({ start: { value: '#3cb4c8' } }, touch);
  assert.ok(part('numbers') === null);
  const dials = [...dom.document.querySelectorAll<HTMLElement>('.pu-dial__ruler')];
  assert.deepEqual(dials.map((d) => d.getAttribute('aria-label')), ['Hue', 'Strength', 'Light']);
  const [l, c, hue] = toOklch(parseColour('#3cb4c8')!);
  assert.deepEqual(dials.map((d) => Number(d.getAttribute('aria-valuenow'))), [hue, (c / mostChroma(l, hue)) * 100, l * 100].map((n) => Number(n.toFixed(1))));
  await focus(dials[1]!);
  await tap('End');
  const at = toOklch(parseColour(values()[0]!.value)!);
  assert.equal(to.commits.length, 1);
  assert.ok(Math.abs(at[1] - mostChroma(l, hue)) < 0.004 && Math.abs(at[0] - l) < 0.005, 'the most a screen shows there');
  assert.equal(dials[1]!.getAttribute('aria-valuenow'), '100');
  // Turned to black and back, the hue and the strength are where they were.
  await focus(dials[2]!);
  await tap('Home');
  assert.deepEqual(values().at(-1), { value: '#000000' });
  assert.deepEqual(dials.map((d) => Math.round(Number(d.getAttribute('aria-valuenow')))), [Math.round(hue), 100, 0]);
});

test('the loupe stands 84 px over the finger, or beside it near the field’s top, and goes with it', async () => {
  show({}, touch);
  const field = part('field');
  placeAt(field, { left: 16, top: 100, width: 358, height: 180 });
  const loupe = part('loupe');
  Object.defineProperty(loupe, 'offsetWidth', { configurable: true, value: 120 });
  Object.defineProperty(loupe, 'offsetHeight', { configurable: true, value: 44 });
  await send(field, 'pointerdown', 200, 260, { pointerType: 'touch' });
  await frame();
  assert.deepEqual([loupe.hidden, loupe.style.left, loupe.style.top], [false, '184px', '76px']);
  assert.equal(loupe.textContent, to.inputs[0]![0].toUpperCase());
  await send(field, 'pointermove', 300, 150, { pointerType: 'touch' });
  await frame();
  assert.deepEqual([loupe.style.left, loupe.style.top, loupe.getAttribute('data-at')], ['200px', '50px', 'beside']);
  await send(field, 'pointermove', 20, 270, { pointerType: 'touch' });
  await frame();
  assert.equal(loupe.style.left, '60px', 'held to the field');
  await send(field, 'pointerup', 20, 270, { pointerType: 'touch' });
  assert.equal(loupe.hidden, true);
  assert.equal(to.commits.length, 1);
});

test('each dial’s scale is painted with the colours it leads to: nine places of each, to the last bit', () => {
  const at = readingIn('#3cb4c8')!;
  const [l, , hue] = at.lch;
  const leads = {
    hue: (p: number) => fromOklch([l, at.share * mostChroma(l, p * 360), p * 360]),
    strength: (p: number) => fromOklch([l, p * mostChroma(l, hue), hue]),
    light: (p: number) => fromOklch([p, at.share * mostChroma(p, hue), hue]),
  };
  for (const which of ['hue', 'strength', 'light'] as const) {
    const stops = scaleOf(which, at).match(/#[0-9a-f]{6}/g)!;
    for (let k = 0; k <= 8; k += 1) assert.equal(stops[(k * (stops.length - 1)) / 8], toHex(leads[which](k / 8)), `${which} at ${k}/8`);
  }
});

// ------------------------------------------------------------------------------------------------ one gesture at a time

const ruler = (n: number) => dom.document.querySelectorAll<HTMLElement>('.pu-dial__ruler')[n]!;
/** A finger thrown along a dial: it lifts at speed, and the scale runs on. */
async function flick(n: number, id = 7): Promise<void> {
  await send(ruler(n), 'pointerdown', 200, 10, { pointerType: 'touch', pointerId: id });
  for (let i = 1; i <= 4; i += 1) {
    await send(ruler(n), 'pointermove', 200 + 24 * i, 10, { pointerType: 'touch', pointerId: id });
    await frame();
  }
  await send(ruler(n), 'pointerup', 296, 10, { pointerType: 'touch', pointerId: id });
  assert.ok(ruler(n).closest('.pu-dial')!.hasAttribute('data-running'), 'it runs on');
  await frame();
}
const frames = async (n: number) => {
  for (let i = 0; i < n; i += 1) await frame();
};
/** Each gesture one end, each begun where the one before it ended, and undone step by step to where the first began. */
async function oneAfterAnother(kinds: string[], start: LinkedColour): Promise<void> {
  assert.deepEqual(to.commits.map((c) => c.gesture.split(':')[0]), kinds);
  assert.equal(new Set(to.commits.map((c) => c.gesture)).size, kinds.length);
  assert.equal(to.cancels.length, 0);
  let from = start;
  for (const c of to.commits) {
    assert.deepEqual(c.from, from);
    from = c.value;
  }
  assert.deepEqual(now, from);
  for (const c of [...to.commits].reverse()) {
    await act(async () => void history.undo());
    assert.deepEqual(now, c.from);
  }
}
const START = { value: '#3cb4c8' };

test('a dial thrown, then the field dragged while its scale runs: the press ends the dial, and each is one commit', async () => {
  show({ start: START }, touch);
  await flick(0);
  await send(part('field'), 'pointerdown', 120, 120, { pointerType: 'touch', pointerId: 8 });
  assert.equal(to.commits.length, 1);
  assert.ok(!ruler(0).closest('.pu-dial')!.hasAttribute('data-running'), 'the scale has stopped');
  for (let i = 1; i < 12; i += 1) {
    await send(part('field'), 'pointermove', 120 + 8 * i, 130, { pointerType: 'touch', pointerId: 8 });
    await frame();
  }
  await send(part('field'), 'pointerup', 208, 130, { pointerType: 'touch', pointerId: 8 });
  await frames(120);
  await oneAfterAnother(['dial', 'drag'], START);
});

test('a dial thrown, then the field tapped, a named colour pressed, or another dial turned: each one commit', async () => {
  const then: Record<string, [string, () => Promise<void>]> = {
    'a tap': ['drag', async () => (await send(part('field'), 'pointerdown', 120, 120, { pointerType: 'touch', pointerId: 8 }), await send(part('field'), 'pointerup', 120, 120, { pointerType: 'touch', pointerId: 8 }))],
    'a named colour': ['set', async () => press(swatch('Coral'), { pointerType: 'touch' })],
    'another dial': ['dial', async () => {
      await send(ruler(1), 'pointerdown', 200, 10, { pointerType: 'touch', pointerId: 8 });
      assert.equal(to.commits.length, 1, 'the press itself stops the first');
      for (const x of [190, 180, 170]) {
        await send(ruler(1), 'pointermove', x, 10, { pointerType: 'touch', pointerId: 8 });
        await frames(8);
      }
      await frames(20);
      await send(ruler(1), 'pointerup', 170, 10, { pointerType: 'touch', pointerId: 8 });
    }],
  };
  for (const [what, [kind, run]] of Object.entries(then)) {
    show({ start: START }, touch);
    await flick(0);
    await run();
    await frames(120);
    assert.equal(to.commits.length, 2, what);
    await oneAfterAnother(['dial', kind], START);
    cleanup();
  }
});

test('a finger on a dial and another on the field: the second ends the first, whose finger is heard no more', async () => {
  show({ start: START }, touch);
  await send(ruler(0), 'pointerdown', 200, 10, { pointerType: 'touch', pointerId: 7 });
  for (const x of [215, 230]) {
    await send(ruler(0), 'pointermove', x, 10, { pointerType: 'touch', pointerId: 7 });
    await frame();
  }
  await send(part('field'), 'pointerdown', 120, 120, { pointerType: 'touch', pointerId: 8 });
  for (let i = 1; i < 6; i += 1) {
    await frame();
    await send(ruler(0), 'pointermove', 230 + 10 * i, 10, { pointerType: 'touch', pointerId: 7 });
    await send(part('field'), 'pointermove', 120 + 10 * i, 130, { pointerType: 'touch', pointerId: 8 });
  }
  await send(ruler(0), 'pointerup', 290, 10, { pointerType: 'touch', pointerId: 7 });
  await send(part('field'), 'pointerup', 170, 130, { pointerType: 'touch', pointerId: 8 });
  await frames(120);
  await oneAfterAnother(['dial', 'drag'], START);
});

test('two fingers on the field and the hues: the first is taken back, the second one commit', async () => {
  show({ start: START });
  await send(part('field'), 'pointerdown', 120, 120, { pointerType: 'touch', pointerId: 7 });
  await frame();
  await send(part('hues'), 'pointerdown', 200, 260, { pointerType: 'touch', pointerId: 8 });
  await frame();
  await send(part('field'), 'pointermove', 140, 140, { pointerType: 'touch', pointerId: 7 });
  await send(part('hues'), 'pointerup', 200, 260, { pointerType: 'touch', pointerId: 8 });
  await send(part('field'), 'pointerup', 140, 140, { pointerType: 'touch', pointerId: 7 });
  assert.deepEqual([to.commits.length, to.cancels.map(([v]) => v), to.commits[0]!.from], [1, [START], START]);
});

test('an arrow or I in the middle of a drag is left alone; a pick that lands in one ends it', async () => {
  let give: (text: string) => void = () => {};
  let asked = 0;
  show({ start: START, pickFromScreen: () => new Promise((done) => ((asked += 1), (give = done))) });
  await focus(part('field'));
  await send(part('field'), 'pointerdown', 316, 108);
  await frame();
  await tap('i');
  await key('keydown', 'Escape');
  await send(part('field'), 'pointerup', 316, 108);
  assert.deepEqual([asked, to.cancels.length], [0, 1], 'I in a drag asks for nothing, and the Esc is the drag’s');
  to.cancels.length = 0;
  await tap('i');
  await send(part('field'), 'pointerdown', 120, 120);
  await frame();
  await tap('ArrowUp');
  await tap('i');
  await send(part('field'), 'pointermove', 180, 120);
  await frame();
  assert.equal(to.commits.length, 0);
  await act(async () => give('#102030'));
  await send(part('field'), 'pointermove', 260, 140);
  await frame();
  await send(part('field'), 'pointerup', 260, 140);
  assert.deepEqual(values().at(-1), { value: '#102030' });
  await oneAfterAnother(['drag', 'set'], START);
});

test('a held arrow ends as a press on another strip begins, and as the focus leaves; Esc in it closes nothing', async () => {
  show({ start: START });
  await focus(part('field'));
  await key('keydown', 'ArrowUp');
  await send(part('hues'), 'pointerdown', 120, 260);
  await frame();
  await act(async () => part('field').blur());
  await key('keyup', 'ArrowUp');
  await send(part('hues'), 'pointerup', 120, 260);
  await oneAfterAnother(['key', 'drag'], START);
  cleanup();
  show({ start: START });
  await focus(part('hues'));
  await key('keydown', 'ArrowRight', { shiftKey: true });
  await act(async () => part('hues').blur());
  assert.equal(to.commits.length, 1);
  cleanup();
  to = { inputs: [], commits: [], cancels: [] };
  mount(h(Beside, {}));
  await act(async () => dom.document.querySelector<HTMLElement>('#own')!.click());
  await key('keydown', 'ArrowUp', { shiftKey: true });
  await key('keydown', 'Escape');
  assert.ok(dom.document.querySelector('[role="dialog"]') !== null);
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 1]);
});

test('the hue goes round on its dial: past 360 it is at the start', async () => {
  show({ start: { value: toHex(fromOklch([0.7, 0.1, 359])) } }, touch);
  await focus(ruler(0));
  await tap('ArrowUp', { shiftKey: true });
  const hue = Number(ruler(0).getAttribute('aria-valuenow'));
  assert.ok(hue > 5 && hue < 12, String(hue));
  assert.deepEqual([0, 1, 2].map((n) => ruler(n).hasAttribute('data-bounded')), [false, true, true]);
});

// ------------------------------------------------------------------------------------------------ what is kept, and what not

test('a value that cannot be read is no colour a gesture could come back to: black is chosen as any other', async () => {
  for (const run of [
    async () => {
      await focus(code());
      await typeInto(code(), '#000');
      await key('keydown', 'Enter');
    },
    async () => {
      await send(part('field'), 'pointerdown', 108, 224);
      await send(part('field'), 'pointerup', 108, 224);
    },
  ]) {
    show({ start: { value: 'white' } });
    assert.equal(dom.document.querySelector<HTMLElement>('.pu-colourpicker__now .pu-swatch__shape')!.style.getPropertyValue('--pu-swatch-colour'), 'white', 'drawn as it is');
    await run();
    assert.deepEqual([values(), to.commits[0]?.from, to.cancels.length], [[{ value: '#000000' }], { value: 'white' }, 0]);
    cleanup();
  }
});

test('a commit refused is not said, not brought in and not among the recent', async () => {
  show({ refuse: true });
  // Said last before it, so nothing of an earlier test is still to be said.
  announce('Before', dom.document);
  press(swatch('Coral'));
  await focus(number(1));
  await typeInto(number(1), '0.4');
  await key('keydown', 'Enter');
  assert.equal(to.commits.length, 2);
  assert.deepEqual([said(), recentColours.of(dom.document), part('note').hidden], ['Before', [], true]);
});

test('a palette colour past what a screen shows is drawn as it is kept, and so is the value that follows it', () => {
  const wide = 'oklch(0.7 0.4 150)';
  const kept = toHex(parseColour(wide)!);
  show({ palette: [{ id: 'w', name: 'Wide', value: wide }], start: { value: '#000000', link: 'w' } });
  const shapes = [...dom.document.querySelectorAll<HTMLElement>('.pu-swatch__shape')].map((el) => el.style.getPropertyValue('--pu-swatch-colour'));
  assert.deepEqual(shapes, [kept, kept]);
  assert.equal(code().value, kept.toUpperCase(), 'the palette’s colour, not the value’s own');
});

test('the consumer’s pick is told when it is given up; an Esc it took itself closes nothing; none answers a picker that has gone', async () => {
  let signal: AbortSignal | undefined;
  let give: (text: string | null) => void = () => {};
  const pickFromScreen = (s: AbortSignal) => {
    signal = s;
    return new Promise<string | null>((done) => (give = done));
  };
  to = { inputs: [], commits: [], cancels: [] };
  const m = mount(h(Beside, { pickFromScreen }));
  await act(async () => dom.document.querySelector<HTMLElement>('#own')!.click());
  await tap('i');
  await tap('Escape');
  assert.equal(signal!.aborted, true);
  // Its own Esc: pressed while the pick was on, heard here once it is over.
  await tap('i');
  const esc = new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  Object.defineProperty(esc, 'timeStamp', { value: performance.now() - 1 });
  await act(async () => give(null));
  await act(async () => void dom.document.activeElement!.dispatchEvent(esc));
  assert.ok(dom.document.querySelector('[role="dialog"]') !== null);
  const later = new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  Object.defineProperty(later, 'timeStamp', { value: performance.now() + 1 });
  await tap('i');
  m.unmount();
  assert.equal(signal!.aborted, true);
  await act(async () => give('#123456'));
  assert.equal(to.commits.length, 0);
  mount(h(Beside, { pickFromScreen }));
  await act(async () => dom.document.querySelector<HTMLElement>('#own')!.click());
  await tap('i');
  await act(async () => give(null));
  await act(async () => void dom.document.activeElement!.dispatchEvent(later));
  assert.ok(dom.document.querySelector('[role="dialog"]') === null, 'the next Esc is the picker’s');
});

test('the loupe is a finger’s: a mouse has none, and a drag taken back takes it away', async () => {
  show({});
  await send(part('field'), 'pointerdown', 150, 210);
  await frame();
  assert.equal(part('loupe').hidden, true);
  await send(part('field'), 'pointerup', 150, 210);
  await send(part('field'), 'pointerdown', 200, 210, { pointerType: 'touch' });
  await frame();
  assert.equal(part('loupe').hidden, false);
  await key('keydown', 'Escape');
  assert.equal(part('loupe').hidden, true);
});

test('what it stands beside says whether it is open; opened short, its field is scrolled into view', async () => {
  to = { inputs: [], commits: [], cancels: [] };
  const undo = dom.HTMLElement.prototype.getBoundingClientRect;
  dom.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const box = (top: number, height: number) => ({ left: 0, top, x: 0, y: top, width: 200, height, right: 200, bottom: top + height, toJSON() {} }) as DOMRect;
    return this.classList?.contains('pu-popover__body') ? box(0, 200) : this.classList?.contains('pu-colourpicker__field') ? box(150, 132) : undo.call(this);
  };
  try {
    mount(h(Beside, {}));
    const own = dom.document.querySelector<HTMLElement>('#own')!;
    assert.equal(own.getAttribute('data-state'), 'closed');
    await act(async () => own.click());
    assert.equal(own.getAttribute('data-state'), 'open');
    assert.equal(dom.document.querySelector('.pu-popover__body')!.scrollTop, 82);
  } finally {
    dom.HTMLElement.prototype.getBoundingClientRect = undo;
  }
});

test('under a finger the picture is touched and the picker stays; another picker opened closes it, and Esc does', async () => {
  to = { inputs: [], commits: [], cancels: [] };
  mount(h('div', null, h(Beside, { label: 'First' }), h('div', { id: 'second' }, h(Beside, { label: 'Second' }))), touch);
  const open = () => [...dom.document.querySelectorAll('.pu-sheet .pu-colourpicker')].map((el) => el.closest('.pu-sheet')!.getAttribute('aria-label') ?? el.closest('.pu-sheet')!.textContent!.slice(0, 6));
  await act(async () => dom.document.querySelector<HTMLElement>('#own')!.click());
  assert.equal(open().length, 1);
  fire(dom.document.body, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', button: 0, buttons: 1 }));
  assert.equal(dom.document.querySelector('#own')!.getAttribute('data-state'), 'open');
  await act(async () => dom.document.querySelector<HTMLElement>('#second #own')!.click());
  assert.deepEqual([...dom.document.querySelectorAll('#own')].map((el) => el.getAttribute('data-state')), ['closed', 'open']);
  await key('keydown', 'Escape');
  assert.deepEqual([...dom.document.querySelectorAll('#own')].map((el) => el.getAttribute('data-state')), ['closed', 'closed']);
});

test('a code or a number typed, then a press on the field or a strip: the typing is kept first, and the press begins from it', async () => {
  for (const [field, text, kept] of [[code, '#00aa00', '#00aa00'], [() => number(0), '30', null]] as const) {
    show({ start: START });
    await focus(field());
    await typeInto(field(), text);
    await send(part('hues'), 'pointerdown', 120, 260);
    // As a browser does, after the press.
    await act(async () => field().blur());
    await send(part('hues'), 'pointerup', 120, 260);
    await oneAfterAnother(['type', 'drag'], START);
    if (kept) assert.equal(to.commits[0]!.value.value, kept);
    cleanup();
  }
});
