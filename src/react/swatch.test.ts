// Swatch: a picture with a name, a button, or one of a radio group with one tab stop; its colour over a checker where it
// is not opaque; rings that change nothing of its box; its menu by a right click, a hold and the keyboard.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, hover, mount, press, rightClick, typeKey, wait } from './render.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { same } from './safe-assert.test-helper.ts';
import { Swatch, type SwatchProps } from './swatch.ts';

afterEach(() => cleanup());

const one = (props: Partial<SwatchProps> = {}) => h(Swatch, { value: '#3cb4c8', label: 'Lagoon', ...props });
const swatches = () => [...dom.document.querySelectorAll<HTMLElement>('.pu-swatch')];
const shape = (n = 0) => swatches()[n]!.querySelector<HTMLElement>('.pu-swatch__shape')!;

test('without a press it is a picture with its name, and takes no focus', () => {
  mount(one());
  const [el] = swatches();
  assert.deepEqual([el!.tagName, el!.getAttribute('role'), el!.getAttribute('aria-label'), el!.tabIndex], ['SPAN', 'img', 'Lagoon', -1]);
  assert.equal(shape().style.getPropertyValue('--pu-swatch-colour'), '#3cb4c8');
});

test('with one it is a button; a press calls onPress once, and so do ↵ and Space, which go no further', () => {
  let presses = 0;
  mount(one({ onPress: () => (presses += 1) }));
  const [el] = swatches();
  assert.deepEqual([el!.tagName, el!.getAttribute('role'), el!.hasAttribute('aria-checked')], ['BUTTON', null, false]);
  press(el!);
  assert.equal(presses, 1);
  let heard = 0;
  const listen = () => (heard += 1);
  dom.addEventListener('keydown', listen);
  typeKey(el!, ' ');
  typeKey(el!, 'Enter');
  dom.removeEventListener('keydown', listen);
  assert.equal(heard, 0);
});

test('a colour that is not opaque stands over a checker with its opaque self in the start half; an opaque one does not', () => {
  const unread = 'color(srgb 0.2 0.4 0.6)';
  mount(h('div', null, one({ value: '#3cb4c880' }), one({ value: 'rgb(60 180 200 / 50%)' }), one(), one({ value: unread }), one({ value: 'transparent' })));
  assert.deepEqual(swatches().map((el) => el.hasAttribute('data-clear')), [true, true, false, false, true]);
  assert.equal(shape().style.getPropertyValue('--pu-swatch-whole'), '#3cb4c8');
  assert.equal(shape(3).style.getPropertyValue('--pu-swatch-colour'), unread, 'whatever CSS reads is drawn');
});

test('linked and chosen are said and drawn; several colours are one split shape called Mixed', () => {
  mount(h('div', null, one({ linked: true, onPress() {} }), one({ kind: 'radio', chosen: true, onPress() {} }), one({ mixed: '#ff6f4e' }), one({ mixed: true })));
  const [linked, chosen, two, more] = swatches();
  assert.ok(linked!.hasAttribute('data-linked') && chosen!.hasAttribute('data-chosen'));
  assert.equal(dom.document.getElementById(linked!.getAttribute('aria-describedby')!)!.textContent, 'Follows Lagoon');
  assert.equal(chosen!.getAttribute('aria-checked'), 'true');
  assert.deepEqual([two!.getAttribute('aria-label'), more!.getAttribute('aria-label')], ['Mixed', 'Mixed']);
  assert.equal(shape(2).style.getPropertyValue('--pu-swatch-other'), '#ff6f4e');
});

test('its tooltip names it and gives its code; a token of the stylesheet, and no colour at all, have none to give', async () => {
  const more = async (value: string): Promise<string | undefined> => {
    const m = mount(one({ value, onPress() {} }));
    hover(swatches()[0]!);
    await wait(520);
    assert.equal(dom.document.querySelector('.pu-tooltip__name')?.textContent, 'Lagoon', value);
    const line = dom.document.querySelector('.pu-tooltip__more')?.textContent ?? undefined;
    m.unmount();
    return line;
  };
  assert.equal(await more('rgb(60 180 200)'), '#3CB4C8');
  assert.equal(await more('color(srgb 0.2 0.4 0.6)'), 'color(srgb 0.2 0.4 0.6)', 'as it was given');
  for (const value of ['var(--pu-kind-1)', 'color-mix(in srgb, var(--mine) 20%, white)', 'transparent', ' Transparent ']) assert.equal(await more(value), undefined, value);
});

test('off it is not pressed; with a reason it is still focused and heard', () => {
  let presses = 0;
  mount(h('div', null, one({ disabled: 'Locked', onPress: () => (presses += 1) }), one({ disabled: true, onPress: () => (presses += 1) })));
  const [why, off] = swatches() as HTMLButtonElement[];
  press(why!);
  assert.equal(presses, 0);
  assert.deepEqual([why!.disabled, why!.getAttribute('aria-disabled'), off!.disabled], [false, 'true', true]);
  assert.equal(dom.document.getElementById(why!.getAttribute('aria-describedby')!)!.textContent, 'Locked');
});

const COLOURS = [['a', '#ff0000'], ['b', '#00ff00'], ['c', '#0000ff']] as const;
function Group(props: { start: string | null; dir?: string }) {
  const [chosen, choose] = useState(props.start);
  return h('div', { role: 'radiogroup', 'aria-label': 'Ground', dir: props.dir }, COLOURS.map(([id, value]) => h(Swatch, { key: id, kind: 'radio', value, label: id, chosen: id === chosen, disabled: false, onPress: () => choose(id) })));
}
const stops = () => swatches().map((el) => el.tabIndex);
test('in a radio group: one tab stop, the chosen or the first; the arrows move the focus, a press chooses', () => {
  mount(h(Group, { start: null }));
  assert.deepEqual(stops(), [0, -1, -1]);
  act(() => swatches()[0]!.focus());
  typeKey(swatches()[0]!, 'ArrowRight');
  same(dom.document.activeElement, swatches()[1]);
  assert.deepEqual(stops(), [-1, 0, -1]);
  assert.ok(swatches().every((el) => el.getAttribute('aria-checked') === 'false'), 'passing over it chooses nothing');
  press(swatches()[1]!);
  assert.equal(swatches()[1]!.getAttribute('aria-checked'), 'true');
  typeKey(swatches()[1]!, 'ArrowUp');
  typeKey(swatches()[0]!, 'ArrowLeft');
  same(dom.document.activeElement, swatches()[2], 'round the end');
  cleanup();
  mount(h(Group, { start: 'c' }));
  assert.deepEqual(stops(), [-1, -1, 0]);
  cleanup();
  mount(h(Group, { start: 'a', dir: 'rtl' }));
  act(() => swatches()[0]!.focus());
  typeKey(swatches()[0]!, 'ArrowLeft');
  same(dom.document.activeElement, swatches()[1], 'the next is to the left where the page reads so');
});

test('its menu: a right click, ⇧ F10, and a finger’s hold, whose release is no press', async () => {
  let presses = 0;
  const menu = [{ id: 'copy', label: 'Copy code' }];
  mount(one({ menu, onPress: () => (presses += 1) }));
  const [el] = swatches();
  const open = () => dom.document.querySelector('[role="menu"]');
  assert.equal(rightClick(el!).defaultPrevented, true);
  assert.ok(open() !== null);
  typeKey(dom.document.activeElement!, 'Escape');
  assert.ok(open() === null);
  typeKey(el!, 'F10', { shiftKey: true });
  assert.ok(open() !== null);
  cleanup();
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    mount(one({ menu, onPress: () => (presses += 1) }));
    const [held] = swatches();
    const send = (type: string) => fire(held!, new dom.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerdown' ? 1 : 0, clientX: 40, clientY: 40 }));
    send('pointerdown');
    act(() => mock.timers.tick(450));
    assert.ok(open() !== null);
    send('pointerup');
    fire(held!, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    assert.equal(presses, 0);
  } finally {
    mock.timers.reset();
  }
});

test('with no menu of its own its surface’s answers; with menu={false} a provider’s rule for a swatch', () => {
  const registry = defineMenus({ commands: { rename: { label: 'Rename it', run() {} } }, menus: { swatch: ['rename'], window: ['rename'] }, window: 'window' });
  mount(h(ContextMenuProvider, { registry, children: one({ menu: false, onPress() {} }) }));
  rightClick(swatches()[0]!);
  assert.match(dom.document.querySelector('[role="menu"]')!.textContent!, /Rename it/);
  cleanup();
  let round = 0;
  mount(h('div', { onContextMenu: () => (round += 1) }, one({ onPress() {} })));
  rightClick(swatches()[0]!);
  assert.equal(round, 1);
});
