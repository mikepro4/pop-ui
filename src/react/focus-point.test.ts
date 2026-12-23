// Focus: its handles, its crop, its numbers, its words; two gestures at once; the keys while something is dragged; a
// picture wider than its well, scaled, still coming.
import { dom, hidingTakesFocus, key, pointer, wheel } from './dom.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { Focus, type FocusValue } from './focus-point.ts';
import { typeInto } from './consumers.test-helper.ts';
import { drag, down, lay, mountFocus, move, press, RATIO, START, up } from './focus.test-helper.ts';
import { cleanup, press as click, rightClick, sizeAll } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';

useTestClock();
let unlay = lay();
afterEach(() => {
  cleanup();
  unlay();
  unlay = lay();
  dom.document.documentElement.removeAttribute('data-density');
});

type S = ReturnType<typeof mountFocus>;
const ends = (s: S): [number, number] => [s.probe.commits.length, s.probe.cancels.length];
const words = (): (string | null)[] => Array.from(dom.document.querySelectorAll('.pu-menu__word')).map((el) => el.textContent);
const said = (): string | null | undefined => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent;
const crop = (s: S): FocusValue['crop'] => s.probe.commits.at(-1)!.value.crop;

test('a gesture is inputs of the whole value and one commit, named by what it moved', async () => {
  const s = mountFocus('C');
  await drag(s.point(), [[10, 10], [30, 10], [50, 10]]);
  await drag(s.corner(2), [[10, 10], [30, 10], [50, 10]]);
  await drag(s.body(), [[10, 10], [20, 10], [30, 10]]);
  assert.deepEqual(s.probe.commits.map((c) => c.label), ['Focus', 'Crop', 'Move the crop']);
  assert.equal(new Set(s.probe.commits.map((c) => c.gesture)).size, 3);
  assert.ok(s.probe.commits[0]!.from === START);
  for (const v of s.probe.inputs) assert.ok('x' in v && 'y' in v && v.crop, 'whole');
});

test('⇧ keeps the crop’s shape while a corner is dragged; with an arrow it is ten steps', async () => {
  const s = mountFocus('C');
  await drag(s.corner(2), [[10, 10], [-60, 10]], { shiftKey: true });
  assert.deepEqual(crop(s), { left: 0.2, top: 0.2, right: 0.625, bottom: 0.625 });
  await press(s.corner(2), 'ArrowLeft', 0, { shiftKey: true });
  assert.deepEqual(crop(s), { left: 0.2, top: 0.2, right: 0.525, bottom: 0.625 });
});

test('drawn at half its size, a handle stays under the pointer', async () => {
  const s = mountFocus('C');
  const el = s.t.q('.pu-frame__picture');
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 125, right: 200, bottom: 125, x: 0, y: 0 }) as DOMRect;
  for (const handle of [s.point(), s.body()]) {
    Object.defineProperty(handle, 'offsetWidth', { configurable: true, value: 40 });
    Object.defineProperty(handle, 'offsetHeight', { configurable: true, value: 40 });
    handle.getBoundingClientRect = () => ({ left: 0, top: 0, width: 20, height: 20, right: 20, bottom: 20, x: 0, y: 0 }) as DOMRect;
  }
  await drag(s.point(), [[10, 10], [20, 10], [30, 10]]);
  assert.equal(s.probe.commits[0]!.value.x, 0.6, '20 px on the screen are 40 of its own');
  await drag(s.body(), [[10, 10], [15, 10], [20, 10]]);
  assert.equal(crop(s)!.left, 0.25);
});

test('a picture wider than 16:9 stands across the middle of its well: a drag and an arrow count in the picture', async () => {
  unlay();
  unlay = lay(320, 180);
  const s = mountFocus('C', START, { ratio: 32 / 9 });
  assert.equal(s.t.q('.pu-focuspoint__picture').style.height, '50%');
  assert.deepEqual([s.corner(0).style.top, s.corner(2).style.top], ['35%', '65%']);
  await drag(s.point(), [[10, 10], [10, 14], [10, 19]]);
  assert.equal(s.probe.commits[0]!.value.y, 0.6, '9 px of a picture 90 px tall');
  await press(s.point(), 'ArrowDown');
  assert.equal(s.probe.commits[1]!.value.y, 0.61);
  await act(async () => void s.t.q('.pu-frame__well').dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: 160, clientY: 72 })));
  assert.deepEqual([s.probe.commits[2]!.value.x, s.probe.commits[2]!.value.y], [0.5, 0.3]);
});

test('while it moves nothing of the picture is drawn by React: the handles, the shade, the kept parts and the numbers follow', async () => {
  const s = mountFocus('C', START, { boxes: [3] });
  const before = s.draws.picture;
  const shade = s.t.q('.pu-focuspoint__shade');
  const cut = shade.style.clipPath;
  const box = s.t.q('.pu-focuspoint__kept').style.left;
  await down(s.corner(0), [10, 10]);
  for (const x of [20, 30, 40, 50]) await move(s.corner(0), [x, 10]);
  assert.equal(s.root().getAttribute('data-dragging'), 'corner');
  assert.equal(s.draws.picture, before + 1, 'the press that chose it, and no move');
  assert.equal(s.corner(0).style.left, '30%');
  assert.equal(s.corner(3).style.left, '30%', 'the corner below it too');
  assert.equal(s.t.q('.pu-focuspoint__crop').style.left, '30%');
  assert.notEqual(shade.style.clipPath, cut);
  assert.notEqual(s.t.q('.pu-focuspoint__kept').style.left, box);
  assert.equal(s.field(2).value, '30');
  assert.equal(s.corner(0).getAttribute('aria-label'), 'Crop, left 30%, top 20%');
  await up(s.corner(0), [50, 10]);
  assert.equal(s.root().getAttribute('data-dragging'), null);
});

// ------------------------------------------------------------------------------------------ two gestures at once

test('a gesture that ends another begins where that one ended, though the application draws no input', async () => {
  const s = mountFocus('C');
  await down(s.point(), [10, 10], { pointerId: 1 });
  await move(s.point(), [50, 10], { pointerId: 1 });
  // A number's scrub is not told by a press: its first input is what ends the drag, and begins in the same breath.
  s.probe.inputs.length = 0;
  await drag(s.letter(2), [[10, 10], [20, 10], [30, 10]], { pointerId: 2 });
  await up(s.point(), [50, 10], { pointerId: 1 });
  assert.deepEqual(ends(s), [2, 0]);
  assert.deepEqual(s.probe.inputs.map((v) => v.x), [0.6, 0.6], 'from its first input on');
  assert.deepEqual(s.probe.commits[1]!.from, s.probe.commits[0]!.value);
  assert.deepEqual(s.probe.commits[1]!.value, { x: 0.6, y: 0.5, crop: { ...START.crop!, left: 0.3 } });
});

test('two handles dragged at once, a finger’s and a mouse’s: the second ends the first with its commit, which is not heard again', async () => {
  const s = mountFocus('C');
  await down(s.point(), [10, 10], { pointerId: 1 });
  await move(s.point(), [50, 10], { pointerId: 1 });
  await down(s.body(), [100, 100], { pointerId: 2 });
  assert.deepEqual(ends(s), [1, 0], 'the press ends what still runs');
  for (let i = 1; i <= 12; i += 1) {
    await move(s.point(), [50 + i, 10], { pointerId: 1 });
    await move(s.body(), [100 + i * 4, 100], { pointerId: 2 });
  }
  await up(s.point(), [90, 10], { pointerId: 1 });
  assert.deepEqual(ends(s), [1, 0], 'its own release says nothing more');
  await up(s.body(), [148, 100], { pointerId: 2 });
  assert.deepEqual(ends(s), [2, 0]);
  const [first, second] = s.probe.commits;
  assert.equal(first!.value.x, 0.6);
  assert.deepEqual(second!.from, first!.value);
  assert.equal(second!.value.crop!.left, 0.32);
});

test('a number still scrubbed while a handle is pressed and dragged: two gestures, two commits, never dozens', async () => {
  for (const consumer of ['C', 'E'] as const) {
    const s = mountFocus(consumer);
    await down(s.letter(0), [10, 10], { pointerId: 1 });
    await move(s.letter(0), [20, 10], { pointerId: 1 });
    await down(s.corner(2), [10, 10], { pointerId: 2 });
    for (let i = 1; i <= 10; i += 1) {
      await move(s.letter(0), [20 + i * 2, 10], { pointerId: 1 });
      await move(s.corner(2), [10 - i * 2, 10], { pointerId: 2 });
    }
    await up(s.corner(2), [-10, 10], { pointerId: 2 });
    await up(s.letter(0), [40, 10], { pointerId: 1 });
    assert.deepEqual(ends(s), [2, 0], consumer);
    assert.equal(s.probe.commits[0]!.value.x, 0.55);
    assert.equal(s.probe.commits[1]!.value.crop!.right, 0.75);
    assert.deepEqual([s.point().style.left, s.field(0).value], ['55%', '55'], `${consumer}: the number is drawn as the value stands`);
    cleanup();
  }
});

test('an arrow held on one handle while another is pressed: the keys end with their commit, and their repeats do nothing', async () => {
  const s = mountFocus('C');
  await press(s.point(), 'ArrowRight', 2, {}, false);
  await down(s.corner(0), [10, 10]);
  assert.deepEqual(ends(s), [1, 0]);
  await move(s.corner(0), [30, 10]);
  for (let i = 0; i < 5; i += 1) await act(async () => key(s.point(), 'keydown', 'ArrowRight', { repeat: true }));
  await move(s.corner(0), [50, 10]);
  await act(async () => key(s.point(), 'keyup', 'ArrowRight'));
  await up(s.corner(0), [50, 10]);
  assert.deepEqual(ends(s), [2, 0]);
  assert.deepEqual(s.probe.commits[1]!.value, { ...START, x: 0.53, crop: { ...START.crop!, left: 0.3 } });
});

test('a press on the handle whose arrow is held begins where the keys left it', async () => {
  for (const consumer of ['C', 'E', 'N'] as const) {
    const s = mountFocus(consumer);
    await press(s.point(), 'ArrowRight', 4, {}, false);
    await drag(s.point(), [[10, 10], [30, 10], [50, 10]]);
    assert.equal(s.probe.commits.length, 2, consumer);
    assert.equal(s.probe.commits[1]!.value.x, consumer === 'N' ? 0.6 : 0.65, consumer);
    cleanup();
  }
});

test('while something is dragged the keys are left alone, on any of its parts; ⌘ Z goes on to the application', async () => {
  const s = mountFocus('C');
  let undo = 0;
  const hear = (event: KeyboardEvent): void => void (undo += event.key === 'z' ? 1 : 0);
  dom.addEventListener('keydown', hear);
  await down(s.point(), [10, 10]);
  await move(s.point(), [50, 10]);
  for (const el of [s.point(), s.corner(1), s.body(), s.field(3)]) for (const name of ['ArrowRight', 'ArrowUp', 'Enter', 'F10']) await press(el, name, 0, { shiftKey: name === 'F10' });
  await act(async () => key(s.point(), 'keydown', 'z', { metaKey: true }));
  assert.equal(undo, 1);
  assert.deepEqual(ends(s), [0, 0]);
  assert.equal(words().length, 0, 'no menu opens');
  await up(s.point(), [50, 10]);
  assert.deepEqual(ends(s), [1, 0]);
  assert.deepEqual(s.probe.commits[0]!.value, { ...START, x: 0.6 });
  await press(s.corner(1), 'ArrowRight');
  assert.equal(s.probe.commits.length, 2, 'and heard again after it');
  dom.removeEventListener('keydown', hear);
});

test('while something is dragged the view stays as it is: ⌘ with + and −, however they are typed; after it they zoom again', async () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const s = mountFocus('C');
  const view = (): string => s.t.q('.pu-frame__view').style.transform;
  const zoom = (name: string, el = s.point()): Promise<void> => act(async () => key(el, 'keydown', name, { metaKey: true }));
  await zoom('=');
  await zoom('=');
  const at = view();
  assert.notEqual(at, '');
  await down(s.point(), [10, 10]);
  await move(s.point(), [30, 10]);
  for (const name of ['=', '+', '-', '_']) {
    await zoom(name);
    assert.equal(view(), at, `⌘ ${name} in a drag`);
  }
  await up(s.point(), [30, 10]);
  await zoom('-');
  assert.notEqual(view(), at);
});

test('a number stepped in its field, pressed again, goes on in one gesture; a handle pressed ends it', async () => {
  const s = mountFocus('C');
  await act(async () => s.field(0).focus());
  await press(s.field(0), 'ArrowUp');
  await act(async () => pointer(s.field(0), 'pointerdown', 10));
  await press(s.field(0), 'ArrowUp');
  assert.deepEqual(ends(s), [0, 0]);
  await down(s.corner(0), [10, 10]);
  await act(async () => s.field(0).blur());
  await up(s.corner(0), [10, 10]);
  assert.deepEqual(ends(s), [1, 0]);
  assert.equal(s.probe.commits[0]!.value.x, 0.52);
});

test('a number typed and not yet kept, then the point pressed and dragged: the typing is its own commit, the drag begins from it', async () => {
  const s = mountFocus('C');
  await act(async () => s.field(0).focus());
  await typeInto(s.field(0), '70');
  await down(s.point(), [10, 10]);
  // The browser moves the focus only after the press.
  await act(async () => s.point().focus());
  await move(s.point(), [-30, 10]);
  await up(s.point(), [-30, 10]);
  assert.deepEqual(s.probe.commits.map((c) => [c.from.x, c.value.x]), [[0.5, 0.7], [0.7, 0.6]]);
});

test('a commit the application refused is not said', async () => {
  const s = mountFocus('R0');
  await press(s.corner(0), 'ArrowRight');
  assert.ok(!said()?.includes('21%'), String(said()));
});

// ------------------------------------------------------------------------------------------------ what ends a gesture

test('Esc, a lost pointer, a second finger, turned off, gone: each is one cancel of what was given', async () => {
  const ways: [string, (s: S) => Promise<void> | void][] = [
    ['Esc', () => act(async () => key(dom.document.body, 'keydown', 'Escape'))],
    ['a lost pointer', (s) => act(async () => pointer(s.point(), 'pointercancel', 50, { pointerType: 'touch' }))],
    ['a second finger', (s) => act(async () => pointer(s.t.q('.pu-frame__picture'), 'pointerdown', 90, { pointerId: 2, pointerType: 'touch' }))],
    ['turned off', (s) => s.set({ disabled: 'Locked' })],
    ['gone', (s) => s.t.unmount()],
  ];
  for (const [name, end] of ways) {
    const s = mountFocus('C');
    await down(s.point(), [30, 10], { pointerType: 'touch' });
    await up(s.point(), [30, 10], { pointerType: 'touch' });
    await drag(s.point(), [[30, 10], [60, 10], [80, 10]], { pointerType: 'touch', release: false });
    assert.ok(s.probe.inputs.length > 0, name);
    await end(s);
    assert.deepEqual(ends(s), [0, 1], name);
    assert.ok(s.probe.cancels[0] === START, name);
    if (name !== 'gone') {
      await move(s.point(), [120, 10], { pointerType: 'touch' });
      await up(s.point(), [120, 10], { pointerType: 'touch' });
      assert.deepEqual(ends(s), [0, 1], `${name}: nothing after it`);
    }
    cleanup();
  }
});

test('under a finger a tap chooses, and only what is chosen is dragged: a handle, and the crop by its body', async () => {
  const s = mountFocus('C');
  for (const el of [s.corner(0), s.body()]) {
    await drag(el, [[100, 100], [130, 100], [150, 100]], { pointerType: 'touch' });
    assert.equal(s.probe.inputs.length, 0, 'the first press only chose it');
    assert.ok(el.hasAttribute('data-chosen'));
    await drag(el, [[100, 100], [110, 100], [120, 100]], { pointerType: 'touch' });
    assert.equal(s.probe.commits.length, 1);
    s.probe.inputs.length = 0;
    s.probe.commits.length = 0;
  }
  assert.ok(!s.corner(0).hasAttribute('data-chosen'));
});

test('a finger held on the crop until its menu opens does not carry the crop with it as it moves on', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const s = mountFocus('C');
  const finger = { pointerType: 'touch' };
  await drag(s.body(), [[100, 100]], finger);
  assert.ok(s.body().hasAttribute('data-chosen'));
  // Held for less, it is carried.
  await drag(s.body(), [[100, 100], [120, 100], [140, 100]], finger);
  assert.deepEqual(ends(s), [1, 0]);
  s.probe.inputs.length = 0;
  await down(s.body(), [100, 100], finger);
  await act(async () => mock.timers.tick(450));
  assert.deepEqual(words(), ['Reset the point to the middle', 'Show it whole']);
  for (const x of [120, 140, 180]) await move(s.body(), [x, 100], finger);
  await up(s.body(), [180, 100], finger);
  assert.deepEqual([s.probe.inputs.length, ...ends(s)], [0, 1, 0]);
});

// ------------------------------------------------------------------------------------------ the picture and the menu

test('least={0} is one step: a corner pulled onto the one across leaves a crop, and ⇧ takes it out again in its shape, every number there', async () => {
  const s = mountFocus('E', START, { least: 0 });
  await drag(s.corner(2), [[300, 200], [200, 100], [20, 20]]);
  assert.deepEqual(crop(s), { left: 0.2, top: 0.2, right: 0.21, bottom: 0.21 });
  assert.deepEqual([s.field(3).getAttribute('aria-valuemin'), s.field(3).value], ['21', '21'], 'its number stops there too');
  await drag(s.corner(2), [[84, 52], [100, 60], [164, 60]], { shiftKey: true });
  assert.deepEqual(crop(s), { left: 0.2, top: 0.2, right: 0.41, bottom: 0.41 });
  await press(s.corner(0), 'ArrowRight', 40, { shiftKey: true });
  for (const v of [...s.probe.inputs, ...s.probe.commits.map((c) => c.value)]) for (const n of [v.x, v.y, ...Object.values(v.crop ?? {})]) assert.ok(Number.isFinite(n), JSON.stringify(v));
});

test('its numbers go as far as the crop may: no further than the least leaves, and the point within it', () => {
  const s = mountFocus('C', START, { least: 0.25 });
  const limits = [0, 1, 2, 3, 4, 5].map((i) => [s.field(i).getAttribute('aria-valuemin'), s.field(i).getAttribute('aria-valuemax')].join('–'));
  assert.deepEqual(limits, ['20–80', '20–80', '0–55', '45–100', '0–55', '45–100']);
});

test('a number under the picture leaves the others as they were written, however finely', async () => {
  const fine: FocusValue = { x: 0.123456789, y: 0.5, crop: { left: 0.0123456789, top: 0, right: 0.987654321, bottom: 1 } };
  const s = mountFocus('C', fine);
  await drag(s.letter(1), [[10, 10], [20, 10], [30, 10]]);
  assert.deepEqual(s.probe.commits[0]!.value, { ...fine, y: 0.6 });
  assert.ok(s.probe.commits[0]!.value.crop === fine.crop);
  await drag(s.letter(5), [[30, 10], [20, 10], [10, 10]]);
  assert.deepEqual(s.probe.commits[1]!.value, { ...fine, y: 0.6, crop: { ...fine.crop!, bottom: 0.9 } });
});

test('numbers that are missing in what it is given are none of what it gives, says or draws', async () => {
  const s = mountFocus('E', { x: Number.NaN, y: 0.5, crop: { left: Number.NaN, top: 0.2, right: 0.8, bottom: Infinity } }, { boxes: [Number.NaN, 1, 0, -2, Infinity] });
  assert.equal(s.t.host.querySelectorAll('.pu-focuspoint__kept').length, 1, 'a box of no shape keeps nothing');
  await press(s.point(), 'ArrowRight');
  assert.deepEqual(s.probe.commits[0]!.value.x, 0.51);
  await press(s.corner(0), 'ArrowDown');
  assert.deepEqual(crop(s), { left: 0, top: 0.21, right: 0.8, bottom: 1 });
  assert.ok(!/NaN|Infinity/.test(s.t.host.innerHTML));
});

test('the names of two kept boxes that start close do not lie on each other, as they are drawn and as they move', async (t) => {
  t.after(sizeAll('pu-focuspoint__shape', 28, 14));
  t.after(() => dom.document.documentElement.removeAttribute('dir'));
  for (const dir of ['ltr', 'rtl']) {
    dom.document.documentElement.setAttribute('dir', dir);
    // The picture is 400 by 250 and the crop 240 by 150: a box of 1.6 is 240 wide, a square 150, 45 px in from it.
    const s = mountFocus('C', START, { boxes: [1.6, 1] });
    const places = (): string[] => Array.from(s.t.host.querySelectorAll<HTMLElement>('.pu-focuspoint__shape')).map((el) => `${el.style.insetInlineStart} ${el.style.top}`);
    assert.deepEqual(places(), ['3px 3px', '3px 3px'], dir);
    // The crop pulled up to 50 px: 80 wide and 50 wide, 15 px in.
    await down(s.corner(2), [10, 200]);
    await move(s.corner(2), [10, 100]);
    assert.deepEqual(places(), ['3px 3px', '18px 3px'], dir);
    await up(s.corner(2), [10, 100]);
    cleanup();
  }
  // The point at one side of the crop: both boxes start there, and only on that side do their names meet.
  for (const [dir, x, second] of [['ltr', 0.2, '33px 3px'], ['ltr', 0.8, '3px 3px'], ['rtl', 0.2, '3px 3px'], ['rtl', 0.8, '33px 3px']] as const) {
    dom.document.documentElement.setAttribute('dir', dir);
    const s = mountFocus('C', { ...START, x }, { boxes: [1.6, 1] });
    assert.deepEqual(Array.from(s.t.host.querySelectorAll<HTMLElement>('.pu-focuspoint__shape')).map((el) => `${el.style.insetInlineStart} ${el.style.top}`), ['3px 3px', second], `${dir} ${x}`);
    cleanup();
  }
});

test('the page turned the other way under it: the names stand apart by its new direction at the next drawing', (t) => {
  t.after(sizeAll('pu-focuspoint__shape', 28, 14));
  t.after(() => dom.document.documentElement.removeAttribute('dir'));
  // The point at the left of the crop: both boxes start there, and only a page read from the left has their names meet.
  const s = mountFocus('C', { ...START, x: 0.2 }, { boxes: [1.6, 1] });
  const second = (): string => s.t.host.querySelectorAll<HTMLElement>('.pu-focuspoint__shape')[1]!.style.insetInlineStart;
  for (const [dir, start] of [['ltr', '33px'], ['rtl', '3px'], ['ltr', '33px']] as const) {
    dom.document.documentElement.setAttribute('dir', dir);
    s.set({});
    assert.equal(second(), start, dir);
  }
});

test('drawn on the server: with a crop its shade, its ring and its body are there to see; with none they are hidden before a script runs', () => {
  const parts = ['pu-focuspoint__shade', 'pu-focuspoint__crop', 'pu-focuspoint__body'];
  for (const crop of [START.crop!, null]) {
    const html = renderToString(h(Focus, { picture: null, ratio: RATIO, value: { ...START, crop }, onCommit: () => {} }));
    const page = dom.document.createElement('div');
    page.innerHTML = html;
    assert.deepEqual(parts.map((name) => page.querySelector<HTMLElement>(`.${name}`)!.hidden), parts.map(() => crop === null), crop ? 'a crop' : 'none');
  }
});

test('a double press puts the point there, one commit, held inside the crop; on a handle it does nothing', async () => {
  const s = mountFocus('C');
  const twice = (el: Element, x: number, y: number): Promise<void> => act(async () => void el.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: x, clientY: y })));
  await twice(s.body(), 240, 100);
  assert.deepEqual(s.probe.commits.map((c) => [c.value.x, c.value.y, c.label]), [[0.6, 0.4, 'Focus']]);
  await twice(s.t.q('.pu-frame__well'), 4, 4);
  assert.deepEqual([s.probe.commits[1]!.value.x, s.probe.commits[1]!.value.y], [0.2, 0.2]);
  await twice(s.point(), 300, 100);
  assert.equal(s.probe.commits.length, 2);
  s.set({ disabled: true });
  await twice(s.body(), 240, 100);
  assert.equal(s.probe.commits.length, 2);
});

test('its menu, on the picture, the crop and a handle: the point to the middle, the whole picture, one commit each', async () => {
  const s = mountFocus('E', { ...START, x: 0.7 });
  const line = (word: string): Element => Array.from(dom.document.querySelectorAll('.pu-menu__line')).find((el) => el.textContent?.includes(word))!;
  rightClick(s.body());
  assert.deepEqual(words(), ['Reset the point to the middle', 'Show it whole']);
  click(line('Reset'));
  assert.deepEqual(s.probe.value(), START);
  act(() => s.point().focus());
  await act(async () => key(s.point(), 'keydown', 'F10', { shiftKey: true }));
  click(line('whole'));
  assert.deepEqual(s.probe.value(), { x: 0.5, y: 0.5, crop: null });
  assert.deepEqual(s.probe.commits.map((c) => c.label), ['Reset the point to the middle', 'Show it whole']);
  assert.ok(s.body().hidden && s.t.q('.pu-focuspoint__shade').hidden, 'with no crop there is nothing to shade or to carry');
  rightClick(s.corner(0));
  assert.equal(line('whole').getAttribute('aria-disabled'), 'true');
});

test('the crop taken away under the keyboard, by its menu, by an undo or from outside: the point has the keyboard, never nothing', async (t) => {
  t.after(hidingTakesFocus());
  // Drawn first with a crop, and drawn first with none: the body is there either way, hidden while there is no crop.
  for (const start of [START, { x: 0.4, y: 0.4, crop: null }]) {
    const s = mountFocus('E', start);
    assert.equal(s.body().hidden, start.crop === null);
    act(() => s.probe.set(START));
    assert.equal(s.body().hidden, false);
    act(() => s.body().focus());
    same(dom.document.activeElement, s.body(), 'it takes the keyboard');
    await act(async () => key(s.body(), 'keydown', 'F10', { shiftKey: true }));
    click(Array.from(dom.document.querySelectorAll('.pu-menu__line')).find((el) => el.textContent?.includes('whole'))!);
    same(dom.document.activeElement, s.point(), 'its menu');
    assert.ok(s.body().hidden);
    await act(async () => void s.probe.history().undo());
    assert.equal(s.body().hidden, false, 'the crop back, its body is there');
    act(() => s.body().focus());
    await act(async () => void s.probe.history().redo());
    same(dom.document.activeElement, s.point(), 'an undo or a redo');
    act(() => s.probe.set(START));
    act(() => s.body().focus());
    act(() => s.probe.set({ x: 0.3, y: 0.3 }));
    same(dom.document.activeElement, s.point(), 'a value from outside');
    await press(s.point(), 'ArrowRight');
    assert.equal(s.probe.value().x, 0.31, 'and the next arrow is heard');
    // A gesture that brings the crop back shows its body at once, before anything is committed.
    await down(s.corner(2), [10, 10]);
    await move(s.corner(2), [-70, 10]);
    assert.equal(s.body().hidden, false);
    await up(s.corner(2), [-70, 10]);
    cleanup();
  }
});

test('an arrow held on the crop as its body loses the keyboard ends there, one commit; its repeats and its release do nothing', async () => {
  const s = mountFocus('C');
  act(() => s.body().focus());
  await press(s.body(), 'ArrowRight', 2, {}, false);
  assert.deepEqual(ends(s), [0, 0]);
  act(() => s.body().blur());
  assert.deepEqual(ends(s), [1, 0]);
  assert.equal(crop(s)!.left, 0.23);
  await act(async () => key(s.body(), 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(s.body(), 'keyup', 'ArrowRight'));
  assert.deepEqual(ends(s), [1, 0]);
});

test('with no crop a corner pulled in makes one, drawn as it is made; crop={false} leaves its handles and numbers out', async () => {
  const s = mountFocus('C', { x: 0.31, y: 0.44 });
  await down(s.corner(2), [10, 10]);
  await move(s.corner(2), [-90, 10]);
  assert.ok(!s.t.q('.pu-focuspoint__crop').hidden);
  await up(s.corner(2), [-90, 10]);
  assert.deepEqual(s.probe.commits[0]!.value, { x: 0.31, y: 0.44, crop: { left: 0, top: 0, right: 0.75, bottom: 1 } });
  cleanup();
  const bare = mountFocus('C', START, { crop: false });
  assert.equal(bare.t.host.querySelectorAll('.pu-handle').length, 1);
  assert.equal(bare.t.host.querySelectorAll('input').length, 2);
  assert.ok(!bare.t.q('.pu-focuspoint__crop').hidden, 'a crop given is drawn still');
});

test('a pinch is the frame’s view, never the value; the body takes a press only where the picture is seen', async () => {
  const s = mountFocus('C');
  for (let i = 0; i < 6; i += 1) {
    await act(async () => void wheel(s.t.q('.pu-frame__picture'), { deltaY: -120, ctrlKey: true, x: 200, y: 125 }));
    await move(s.t.q('.pu-frame__picture'), [1, 1]);
  }
  assert.ok(parseFloat(s.t.q('.pu-focuspoint__crop').style.left) < 0, 'the crop goes past what is seen');
  assert.ok(s.t.q('.pu-frame').hasAttribute('data-zoomed'));
  assert.equal(s.probe.inputs.length, 0);
  const { left, width } = s.body().style;
  assert.ok(parseFloat(left) >= 0 && parseFloat(left) + parseFloat(width) <= 100.001, `${left} ${width}`);
});

// ------------------------------------------------------------------------------------------------------ its words

test('its names and what is said: a group, sliders by place, the numbers by name, each commit with its new place', async () => {
  const s = mountFocus('E', START, { boxes: [1, 9 / 16] });
  const group = s.t.q('section');
  assert.deepEqual([group.getAttribute('role'), group.getAttribute('aria-label')], ['group', 'Focus']);
  const names = Array.from(s.t.host.querySelectorAll('[role="slider"]')).map((el) => el.getAttribute('aria-label'));
  assert.deepEqual(names, [
    'The point kept in view, across 50%, down 50%',
    'Move the crop, left 20%, top 20%, right 80%, bottom 80%',
    'Crop, left 20%, top 20%',
    'Crop, right 80%, top 20%',
    'Crop, right 80%, bottom 80%',
    'Crop, left 20%, bottom 80%',
  ]);
  assert.deepEqual(Array.from(s.t.host.querySelectorAll('input')).map((el) => el.getAttribute('aria-label')), ['Focus across', 'Focus down', 'Crop left', 'Crop right', 'Crop top', 'Crop bottom']);
  assert.deepEqual(Array.from(s.t.host.querySelectorAll('.pu-focuspoint__kept')).map((el) => el.getAttribute('aria-label')), ['Kept for 1:1', 'Kept for 9:16']);
  await press(s.corner(0), 'ArrowRight');
  assert.equal(said(), 'Crop, left 21%, top 20%');
  await drag(s.letter(5), [[10, 10], [14, 10], [20, 10]]);
  assert.equal(said(), 'Crop, top 20%, bottom 85%');
  s.set({ title: 'Focus and crop' });
  assert.equal(s.t.q('.pu-frame__title').textContent, 'Focus and crop');
  s.set({ label: 'Cover' });
  assert.equal(s.t.q('section').getAttribute('aria-label'), 'Cover');
});

test('off: no handle, no number and no key moves it; the reason is its description', async () => {
  const s = mountFocus('C', START, { disabled: 'Locked by Ana' });
  await drag(s.point(), [[10, 10], [30, 10], [50, 10]]);
  await drag(s.body(), [[10, 10], [30, 10], [50, 10]]);
  await press(s.body(), 'ArrowRight');
  await press(s.point(), 'ArrowRight');
  await drag(s.letter(0), [[10, 10], [30, 10], [50, 10]]);
  assert.equal(s.probe.inputs.length + s.probe.commits.length, 0);
  assert.equal(s.t.q('section').getAttribute('aria-description'), 'Locked by Ana');
});

test('an image still on its way is seen by itself: the well breathes until it loads or fails', async () => {
  const done = { complete: false };
  const coming = (name: string) =>
    h('img', {
      key: name,
      alt: '',
      src: `about:blank#${name}`,
      ref: (el: HTMLImageElement | null) => void (el && Object.defineProperty(el, 'complete', { configurable: true, get: () => done.complete })),
    });
  const s = mountFocus('C', START, { picture: coming('first') });
  assert.ok(s.t.q('.pu-frame').hasAttribute('data-loading'));
  await drag(s.point(), [[10, 10], [30, 10], [50, 10]]);
  assert.equal(s.probe.commits.length, 1, 'its handles work meanwhile');
  // It comes, or it cannot be had: a browser says it complete either way, and the well is still.
  for (const how of ['load', 'error']) {
    done.complete = false;
    s.set({ ratio: how === 'load' ? 1.6 : 1.5, picture: coming(how) });
    assert.ok(s.t.q('.pu-frame').hasAttribute('data-loading'), how);
    done.complete = true;
    await act(async () => void s.t.q('img').dispatchEvent(new dom.Event(how)));
    assert.ok(!s.t.q('.pu-frame').hasAttribute('data-loading'), how);
  }
});

test('one part: a point outside its crop, or a crop out of order, is drawn in order and given back untouched by a cancel', async () => {
  const odd: FocusValue = { x: 2, y: 0.5, crop: { left: 0.8, top: 0.2, right: 0.2, bottom: 0.8 } };
  const s = mountFocus('C', odd);
  assert.equal(s.point().style.left, '80%');
  await drag(s.point(), [[50, 10], [30, 10], [10, 10]], { release: false });
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.ok(s.probe.cancels[0] === odd);
});

test('under a finger the numbers are rows that open the Dial in a sheet', () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const s = mountFocus('C');
  const rows = Array.from(s.t.host.querySelectorAll<HTMLElement>('.pu-pair__row'));
  assert.deepEqual(rows.map((row) => row.querySelector('.pu-pair__name')?.textContent), ['Focus across', 'Focus down', 'Crop left', 'Crop right', 'Crop top', 'Crop bottom']);
  click(rows[0]!);
  const dial = dom.document.querySelector('.pu-dial');
  assert.ok(dial !== null);
  same(dial.closest('.pu-focuspoint'), null, 'at the end of the page, not in the picture');
});
