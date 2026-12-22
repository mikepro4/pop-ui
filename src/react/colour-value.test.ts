// ColourValue: the field that opens the picker beside it and is given the focus back; a named colour followed as the
// palette moves it; its menu and its keys, each act one commit; its states; bare, inside Lights, one step of the lights'
// own history.
import { dom, key as rawKey, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, placeAt, press, rightClick, typeKey } from './render.test-helper.ts';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import type { LightsValue } from '../lights/field.ts';
import { ColourValue, type ColourValueProps } from './colour-value.ts';
import { Lights } from './lights.ts';
import { PaletteProvider, resolveColour, type LinkedColour, type PaletteColour } from './palette-context.ts';
import { same } from './safe-assert.test-helper.ts';
import type { Commit } from './types.ts';
import { useHistory, type History } from './use-history.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
afterEach(() => cleanup());

const PALETTE: readonly PaletteColour[] = [{ id: 'lagoon', name: 'Lagoon', value: '#3cb4c8' }, { id: 'coral', name: 'Coral', value: '#ff6f4e' }];
type Heard = { inputs: LinkedColour[]; commits: Commit<LinkedColour>[]; cancels: LinkedColour[]; keys: number };
let to: Heard;
let setPalette: (p: readonly PaletteColour[]) => void;
let history: History;
type Props = Partial<ColourValueProps> & { start?: LinkedColour };
function One(props: Props) {
  const { start = { value: '#d2467a' }, ...more } = props;
  const [value, setValue] = useState(start);
  const [colours, set] = useState(PALETTE);
  setPalette = set;
  history = useHistory();
  return h(PaletteProvider, {
    colours,
    children: h(ColourValue, {
      label: 'Ground',
      ...more,
      value,
      defaultValue: undefined,
      onInput: (v) => {
        to.inputs.push(v);
        setValue(v);
      },
      onCommit: (c) => {
        to.commits.push(c);
        setValue(c.value);
        history.record(c, setValue);
      },
      onCancel: (v) => {
        to.cancels.push(v);
        setValue(v);
      },
    } as ColourValueProps),
  });
}
const show = (props: Props = {}, wrap?: (host: HTMLElement) => void) => {
  to = { inputs: [], commits: [], cancels: [], keys: 0 };
  return mount(h(One, props), wrap);
};
const field = () => dom.document.querySelector<HTMLButtonElement>('.pu-colourvalue__field')!;
const root = () => dom.document.querySelector<HTMLElement>('.pu-colourvalue')!;
const picker = () => dom.document.querySelector<HTMLElement>('.pu-popover');
const drawn = () => field().querySelector<HTMLElement>('.pu-swatch__shape')!.style.getPropertyValue('--pu-swatch-colour');
const line = (name: string) => [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent!.startsWith(name))!;
const focus = (el: HTMLElement) => act(async () => el.focus());
const said = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
/** What the clipboard holds, as the menu's lines read and write it. */
const clip = { text: '' };
Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: async () => clip.text, writeText: async (t: string) => void (clip.text = t) } });
/** The browser's own copy or paste, after its key. */
function clipboardEvent(type: 'copy' | 'paste', text = ''): { event: Event; copied(): string } {
  const event = new dom.Event(type, { bubbles: true, cancelable: true });
  let put = '';
  Object.assign(event, { clipboardData: { getData: () => text, setData: (_: string, t: string) => (put = t) } });
  fire(dom.document.body, event);
  return { event, copied: () => put };
}

test('a press opens the picker by its field; a colour chosen in it is one commit; Esc closes it and gives the focus back', async () => {
  show();
  assert.deepEqual([field().getAttribute('aria-label'), field().getAttribute('aria-haspopup'), field().getAttribute('aria-expanded')], ['Ground: #D2467A', 'dialog', 'false']);
  press(field());
  assert.equal(field().getAttribute('aria-expanded'), 'true');
  assert.equal(picker()!.getAttribute('aria-label'), 'Ground');
  press(dom.document.querySelector('.pu-swatch[aria-label="Coral"]')!);
  assert.deepEqual([to.commits.length, to.commits[0]!.value, to.commits[0]!.from], [1, { value: '#ff6f4e', link: 'coral' }, { value: '#d2467a' }]);
  assert.ok(picker() !== null, 'it stays, for another');
  fire(dom.document.activeElement!, new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.ok(picker() === null);
  same(dom.document.activeElement, field());
  assert.equal(to.commits.length + to.cancels.length, 1);
});

test('the field pressed again closes the picker, and that same press opens nothing', () => {
  show();
  press(field());
  // As a browser times them: each press is made before the picker, outside of which it lands, has heard it.
  const pressAt = (time: number): void => {
    const down = new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1 });
    Object.defineProperty(down, 'timeStamp', { value: time });
    fire(field(), down);
    fire(field(), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  };
  pressAt(performance.now());
  assert.ok(picker() === null);
  pressAt(performance.now() + 500);
  assert.ok(picker() !== null);
});

test('following Lagoon: its name, the chain, its ring; Lagoon changed moves it at once with no commit; gone, it keeps its own', () => {
  const link = { value: '#000000', link: 'lagoon' };
  show({ start: link });
  assert.deepEqual([field().getAttribute('aria-label'), drawn(), root().getAttribute('data-linked')], ['Ground: Lagoon', '#3cb4c8', 'true']);
  assert.ok(dom.document.querySelector('.pu-value-row__link') !== null);
  assert.match(dom.document.querySelector('.pu-value-row')!.textContent!, /Follows Lagoon/);
  act(() => setPalette([{ id: 'lagoon', name: 'Deep lagoon', value: '#1f6f80' }]));
  assert.deepEqual([field().getAttribute('aria-label'), drawn()], ['Ground: Deep lagoon', '#1f6f80']);
  assert.deepEqual([to.inputs, to.commits, to.cancels], [[], [], []]);
  act(() => setPalette([]));
  assert.deepEqual([field().getAttribute('aria-label'), drawn()], ['Ground: #000000', '#000000']);
  assert.equal(resolveColour(link, PALETTE), '#3cb4c8');
  assert.equal(resolveColour(link, []), '#000000');
});

test('the menu: a colour pasted, unlinked keeping the colour drawn, reset; each one commit that undo takes back', async () => {
  show({ start: { value: '#000000', link: 'lagoon' }, resetValue: { value: '#101418' } });
  rightClick(field());
  assert.deepEqual([...dom.document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent!.replace(/(⌘|Ctrl|I$).*$/, '').trim()), ['Pick from the screen', 'Copy colour', 'Paste colour', 'Unlink', 'Reset to default']);
  await act(async () => line('Copy colour').click());
  assert.equal(clip.text, '#3CB4C8');
  rightClick(field());
  await act(async () => line('Unlink').click());
  assert.deepEqual([to.commits.length, to.commits[0]!.value, to.commits[0]!.label], [1, { value: '#3cb4c8' }, 'Unlink']);
  act(() => void history.undo());
  assert.equal(field().getAttribute('aria-label'), 'Ground: Lagoon');
  clip.text = 'rgb(60 180 201)';
  rightClick(field());
  await act(async () => line('Paste colour').click());
  assert.deepEqual([to.commits.length, to.commits[1]!.value], [2, { value: '#3cb4c9' }]);
  assert.match(to.commits[1]!.gesture, /^menu:/);
  clip.text = 'a word';
  rightClick(field());
  await act(async () => line('Paste colour').click());
  assert.equal(to.commits.length, 2);
  assert.match(said(), /Not a colour/);
  rightClick(field());
  await act(async () => line('Reset').click());
  assert.deepEqual([to.commits.length, to.commits[2]!.value, to.commits[2]!.gesture.slice(0, 6)], [3, { value: '#101418' }, 'reset:']);
  fire(dom.document.querySelector('.pu-value-row__name')!, new dom.MouseEvent('dblclick', { bubbles: true }));
  assert.equal(to.commits.length, 3, 'already there');
});

test('the keys: ⌘ C and ⌘ V by the browser’s own clipboard, which asks for no leave; they are not the application’s', async () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  show({ alpha: true, start: { value: '#2a6fd699' } });
  assert.equal(field().getAttribute('aria-label'), 'Ground: #2A6FD6, 60%');
  await focus(field());
  let heard = 0;
  const listen = () => (heard += 1);
  dom.addEventListener('keydown', listen);
  const copy = new dom.KeyboardEvent('keydown', { key: 'c', code: 'KeyC', metaKey: true, bubbles: true, cancelable: true });
  fire(field(), copy);
  assert.equal(copy.defaultPrevented, false, 'or the browser would make no copy of it');
  const copied = clipboardEvent('copy');
  assert.deepEqual([copied.copied(), copied.event.defaultPrevented], ['#2A6FD699', true]);
  fire(field(), new dom.KeyboardEvent('keydown', { key: 'v', code: 'KeyV', metaKey: true, bubbles: true, cancelable: true }));
  clipboardEvent('paste', 'hsl(0 100% 50% / 50%)');
  dom.removeEventListener('keydown', listen);
  assert.deepEqual([heard, to.commits.map((c) => c.value)], [0, [{ value: '#ff000080' }]]);
  clipboardEvent('paste', '#00ff00');
  fire(field(), new dom.KeyboardEvent('keydown', { key: 'v', code: 'KeyV', metaKey: true, bubbles: true, cancelable: true }));
  fire(field(), new dom.KeyboardEvent('keyup', { key: 'v', bubbles: true }));
  clipboardEvent('paste', '#00ff00');
  assert.equal(to.commits.length, 1, 'only the paste of a key pressed here');
});

test('the keys: I picks from the screen, or says why not; K keys the value; ⇧ F10 its menu; ↵ is the button’s own', async () => {
  let m = show();
  await focus(field());
  typeKey(field(), 'i');
  assert.match(said(), /cannot pick/);
  m.unmount();
  let keys = 0;
  for (const bare of [false, true]) {
    m = show({ bare, pickFromScreen: async () => '#123456', onKey: () => (keys += 1) });
    await focus(field());
    await act(async () => rawKey(field(), 'keydown', 'i'));
    assert.deepEqual(to.commits.map((c) => c.value), [{ value: '#123456' }]);
    typeKey(field(), 'k');
    assert.equal(keys, bare ? 2 : 1);
    typeKey(field(), 'F10', { shiftKey: true });
    assert.ok(line('Unlink') === undefined && line('Paste colour') !== undefined);
    m.unmount();
  }
});

test('its states are told on it; off, no key and no press does anything', async () => {
  const states: [Props, string][] = [
    [{}, 'rest'],
    [{ keyed: 'here' }, 'keyed'],
    [{ keyed: 'some' }, 'between'],
    [{ mixed: true, start: { value: '#000000', link: 'lagoon' } }, 'mixed'],
    [{ error: 'Not in print' }, 'error'],
    [{ disabled: 'Locked' }, 'disabled'],
    [{ start: { value: '#000000', link: 'lagoon' } }, 'linked'],
    [{ loading: true }, 'loading'],
  ];
  for (const bare of [false, true])
    for (const [props, state] of states) {
      show({ ...props, bare });
      assert.equal(root().getAttribute('data-state'), state);
      cleanup();
    }
  show({ mixed: true });
  assert.equal(field().getAttribute('aria-label'), 'Ground: Mixed');
  cleanup();
  show({ disabled: 'Locked', pickFromScreen: async () => '#123456' });
  press(field());
  await act(async () => rawKey(field(), 'keydown', 'i'));
  assert.ok(picker() === null);
  assert.equal(to.commits.length, 0);
  assert.equal(dom.document.getElementById(field().getAttribute('aria-describedby')!.split(' ').at(-1)!)!.textContent, 'Locked');
});

test('turned off with its picker open, the picker goes, and a drag in it is taken back', async () => {
  const m = show();
  press(field());
  const plane = dom.document.querySelector<HTMLElement>('.pu-colourpicker__field')!;
  await act(async () => pointer(plane, 'pointerdown', 0, { y: 0 }));
  await frame();
  assert.equal(to.inputs.length, 1);
  m.render(h(One, { disabled: true }));
  assert.ok(picker() === null);
  assert.deepEqual([to.commits.length, to.cancels], [0, [{ value: '#d2467a' }]]);
});

test('bare in a row of the consumer’s it is named by that row; its picker’s fields are not', () => {
  mount(h(ValueRow.Custom, { label: 'Backdrop', keyed: 'some', children: h(ColourValue, { bare: true, label: 'Colour', value: { value: '#000000' }, onCommit() {} }) }));
  const names = field().getAttribute('aria-labelledby')!.split(' ').map((id) => dom.document.getElementById(id)!.textContent);
  assert.deepEqual(names, ['Backdrop', '#000000']);
  assert.equal(root().getAttribute('data-keyed'), 'some');
  press(field());
  assert.equal(dom.document.querySelector('.pu-colourpicker__code input')!.getAttribute('aria-label'), 'Code');
});

test('bare in a row of the consumer’s, held by a finger: its own menu opens, and not the row’s over it', async () => {
  const hold = async (el: HTMLElement, pointerId: number): Promise<(string | undefined)[]> => {
    const at = { bubbles: true, cancelable: true, pointerType: 'touch', pointerId, clientX: 150, clientY: 110 };
    fire(el, new dom.PointerEvent('pointerdown', { ...at, button: 0, buttons: 1 }));
    await wait(480);
    fire(el, new dom.PointerEvent('pointerup', at));
    return [...dom.document.querySelectorAll('[role="menu"]')].map((menu) => menu.querySelector('[role="menuitem"]')?.textContent?.slice(0, 5));
  };
  mount(h(ValueRow.Custom, { label: 'Backdrop', onReset() {}, children: h(ColourValue, { bare: true, label: 'Colour', defaultValue: { value: '#d2467a' }, onCommit() {} }) }), (host) => host.setAttribute('data-density', 'touch'));
  assert.deepEqual(await hold(field(), 21), ['Pick ']);
  cleanup();
  mount(h(ValueRow.Custom, { label: 'Backdrop', onReset() {}, children: h(ColourValue, { bare: true, label: 'Colour', menu: false, defaultValue: { value: '#d2467a' }, onCommit() {} }) }), (host) => host.setAttribute('data-density', 'touch'));
  assert.deepEqual(await hold(field(), 23), ['Reset'], 'with none of its own, the row’s');
  cleanup();
  mount(h(ValueRow.Custom, { label: 'Backdrop', onReset() {}, children: h('span', { id: 'plain' }, 'x') }), (host) => host.setAttribute('data-density', 'touch'));
  assert.deepEqual(await hold(dom.document.getElementById('plain')!, 22), ['Reset'], 'anything else in the row is still the row’s');
  cleanup();
  mount(h('div', { 'data-pu-own-menu': '' }, h(ValueRow.Custom, { label: 'Backdrop', onReset() {}, children: h('span', { id: 'plain' }, 'x') })), (host) => host.setAttribute('data-density', 'touch'));
  assert.deepEqual(await hold(dom.document.getElementById('plain')!, 24), ['Reset'], 'and so it is in a row that stands in such a thing itself');
});

test('under a finger: its picker is a sheet, and the field’s own menu a hold', () => {
  show({}, (host) => host.setAttribute('data-density', 'touch'));
  assert.equal(root().getAttribute('data-touch'), 'true');
  act(() => field().click());
  assert.ok(dom.document.querySelector('.pu-sheet .pu-colourpicker[data-touch]') !== null);
  assert.equal(dom.document.querySelectorAll('.pu-colourpicker .pu-dial').length, 3);
});

test('inside Lights: a colour drag is one commit of the whole arrangement, and one undo gives the light its colour back', async () => {
  const start: LightsValue = { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 16 / 9, reading: 'paint', ground: '#101418', sequence: [[0, '#000000'], [1, '#ffffff']], lights: [{ id: 'a', x: 0.6, y: 0.4, rx: 0.4, ry: 0.3, angle: 0, strength: 0.9, colour: '#ff6f4e' }] };
  let now = start;
  const commits: Commit<LightsValue>[] = [];
  let steps!: History;
  function Painted() {
    const [lights, setLights] = useState(start);
    now = lights;
    steps = useHistory();
    const paint = (colour: string): LightsValue => ({ ...lights, ground: colour });
    return h(Lights, {
      value: lights,
      onInput: setLights,
      onCommit: () => {},
      renderColour: (id, colour) =>
        h(ColourValue, {
          bare: true,
          label: id,
          value: { value: colour },
          onInput: (v) => setLights(paint(v.value)),
          onCancel: (v) => setLights(paint(v.value)),
          onCommit: (c) => {
            const next = { ...c, value: paint(c.value.value), from: paint(c.from.value) };
            commits.push(next);
            setLights(next.value);
            steps.record(next, setLights);
          },
        }),
    });
  }
  mount(h(Painted));
  press(field());
  const plane = dom.document.querySelector<HTMLElement>('.pu-colourpicker__field')!;
  placeAt(plane, { left: 0, top: 0, width: 224, height: 132 });
  Object.defineProperty(plane.querySelector('.pu-colourpicker__area')!, 'offsetWidth', { configurable: true, value: 208 });
  await act(async () => pointer(plane, 'pointerdown', 100, { y: 0 }));
  await frame();
  await act(async () => pointer(plane, 'pointermove', 180, { y: 0 }));
  await frame();
  assert.ok(now.ground !== start.ground && commits.length === 0, 'drawn as it goes');
  await act(async () => pointer(plane, 'pointerup', 180, { y: 0 }));
  assert.deepEqual([commits.length, commits[0]!.from, now], [1, start, commits[0]!.value]);
  await act(async () => void steps.undo());
  assert.deepEqual(now, start);
});

test('copied and pasted onto itself it is nothing: neither its notation nor its link is changed', async () => {
  const command = (key: string) => fire(field(), new dom.KeyboardEvent('keydown', { key, code: `Key${key.toUpperCase()}`, metaKey: true, bubbles: true, cancelable: true }));
  for (const start of [{ value: '#ABC' }, { value: 'hsl(200 50% 40%)' }, { value: '#000000', link: 'lagoon' }, { value: '#2a6fd699' }]) {
    dom.document.documentElement.setAttribute('data-os', 'mac');
    show({ start });
    await focus(field());
    command('c');
    const text = clipboardEvent('copy').copied();
    command('v');
    clipboardEvent('paste', text);
    assert.deepEqual([text.startsWith('#'), to.commits], [true, []], start.value);
    cleanup();
  }
});

test('pasted: an opacity is dropped where none is kept; off, nothing is taken; several colours are not copied but are pasted over', async () => {
  const paste = async (text: string) => {
    dom.document.documentElement.setAttribute('data-os', 'mac');
    await focus(field());
    fire(field(), new dom.KeyboardEvent('keydown', { key: 'v', code: 'KeyV', metaKey: true, bubbles: true, cancelable: true }));
    clipboardEvent('paste', text);
  };
  show();
  await paste('#11223344');
  assert.deepEqual(to.commits.map((c) => c.value), [{ value: '#112233' }]);
  cleanup();
  // Its menu was opened before it was turned off: a paste chosen then is still refused.
  let land: (text: string) => void = () => {};
  const m = show({ pickFromScreen: () => new Promise((done) => (land = done)) });
  await focus(field());
  await act(async () => rawKey(field(), 'keydown', 'i'));
  m.render(h(One, { disabled: 'Locked' }));
  await act(async () => land('#112233'));
  await paste('#445566');
  assert.equal(to.commits.length, 0);
  cleanup();
  dom.document.documentElement.setAttribute('data-os', 'mac');
  show({ mixed: true });
  await focus(field());
  fire(field(), new dom.KeyboardEvent('keydown', { key: 'c', code: 'KeyC', metaKey: true, bubbles: true, cancelable: true }));
  const copy = clipboardEvent('copy');
  assert.deepEqual([copy.copied(), copy.event.defaultPrevented], ['', false]);
  await paste('#d2467a');
  assert.deepEqual(to.commits.map((c) => c.value), [{ value: '#d2467a' }]);
});

test('the field says whether its picker is open', () => {
  show();
  assert.equal(field().getAttribute('data-state'), 'closed');
  press(field());
  assert.equal(field().getAttribute('data-state'), 'open');
});
