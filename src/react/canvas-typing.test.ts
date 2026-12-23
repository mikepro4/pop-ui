// What is typed and not yet kept, and a press on a picture (typing.ts): in a field beside it, in one on what is chosen, in a
// layer's name; then the ground, a thing, what is chosen, a handle and what turns it, pressed and dragged, by a mouse and by
// a finger. The text is kept once, before anything is chosen or moved; a finger that drags nothing, and two that move the
// view, leave it as it is, with the keyboard. What was kept may change the picture: the press is on what was seen there.
import { dom, key, pointer } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { frame, useTestClock } from './clock.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { areaOf, drawnAt, fingers, layArea, onPage, type With } from './canvas.test-helper.ts';
import type { Point } from './canvas-math.ts';
import { Layers } from './layer-tree.ts';
import { cleanup } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { at, FINGER, mountPicture, type Picture, type Shown } from './selection.test-helper.ts';
import { TextField } from './text-field.ts';
import { CLICK_WAIT } from './typing.ts';
import { Value } from './value.ts';

useTestClock();
let laid: ReturnType<typeof layArea>;
beforeEach(() => {
  laid = layArea();
  heard = [];
  mock.timers.enable({ apis: ['setTimeout'] });
});
afterEach(() => {
  mock.timers.reset();
  cleanup();
  laid.undo();
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
});

/** What the application hears, in order. */
let heard: string[] = [];
const $ = <E extends Element = HTMLElement>(selector: string): E => dom.document.querySelector<E>(selector)!;
const text = (): ReactNode => h(TextField, { label: 'Name', defaultValue: 'Title', onCommit: () => void heard.push('text') });
const inTouch = (node: ReactNode): ReactNode => h('div', { 'data-density': 'touch' }, node);

type Field = { shown?: Shown; round(node: ReactNode): ReactNode; field: string; open?(): void };
const FIELDS: Record<string, Field> = {
  'a field beside the picture': { round: (node) => h('div', null, node, text()), field: '.pu-textfield__input' },
  'a field on what is chosen': { shown: { children: h('div', { style: { pointerEvents: 'auto' } }, text()) }, round: (node) => node, field: '.pu-textfield__input' },
  "a layer's name": {
    round: (node) => h('div', null, node, h(Layers, { nodes: [{ id: 'a', kind: 'text', name: 'Title' }], kinds: { text: { name: 'Text', icon: () => h('svg'), hue: 1 } }, selected: [], onSelect() {}, onMove() {}, onRename: () => void heard.push('text') } as never)),
    field: '.pu-layerrow__field',
    open: () => act(() => ($('[data-id="a"]').focus(), void key($('[data-id="a"]'), 'keydown', 'F2'))),
  },
};

/** The picture with its title chosen, and letters half typed. */
async function typed({ shown = {}, round, field, open }: Field, touch: boolean): Promise<{ p: Picture; input: HTMLInputElement }> {
  const p = mountPicture('C', { selected: ['title'], turn: true, ...shown }, { wrap: (node) => round(touch ? inTouch(node) : node) });
  for (const [list, word] of [[p.chosen, 'choose'], [p.inputs, 'input'], [p.commits, 'commit'], [p.cancels, 'cancel']] as const)
    list.push = (...items: never[]) => (heard.push(word), Array.prototype.push.apply(list, items));
  open?.();
  const input = $<HTMLInputElement>(field);
  act(() => input.focus());
  await typeInto(input, 'Titles');
  return { p, input };
}

/** A press, its travel and its release, with the mouse events a browser makes of it: a finger's only for a tap. */
async function hand(places: readonly Point[], how: With): Promise<void> {
  const touch = how.pointerType === 'touch';
  const send = (type: string, { x, y }: Point): Promise<void> => act(async () => pointer(areaOf(), type, x, { y, ...how }));
  const mouse = (type: string, { x, y }: Point): Promise<void> =>
    act(async () => {
      const event = new dom.MouseEvent(type, { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: x, clientY: y });
      Object.defineProperty(event, 'isTrusted', { value: true });
      areaOf().dispatchEvent(event);
    });
  const [first, last] = [places[0]!, places.at(-1)!];
  await send('pointerdown', first);
  if (!touch) await mouse('mousedown', first);
  for (const one of places.slice(1)) {
    await send('pointermove', one);
    await frame();
  }
  await send('pointerup', last);
  if (touch && places.length > 1) return;
  if (touch) await mouse('mousedown', first);
  await mouse('mouseup', last);
  await mouse('click', last);
}

/** The title is 400 by 100 at 200, 200: 200 by 50 pixels on the screen. */
const PLACES: Record<string, { mouse: () => Point; finger?: () => Point; chooses?: string; drags?: 'both' | 'mouse' }> = {
  'the ground': { mouse: () => onPage(at(700, 700)), chooses: '' },
  'a thing': { mouse: () => onPage(at(1000, 350)), chooses: 'photo', drags: 'mouse' },
  'what is chosen': { mouse: () => onPage(at(300, 250)), drags: 'both' },
  'a handle': { mouse: () => onPage(at(600, 300)), drags: 'both' },
  'what turns it': { mouse: () => ({ x: onPage(at(600, 300)).x + 11, y: onPage(at(600, 300)).y + 11 }), finger: () => ({ x: onPage(at(400, 200)).x, y: onPage(at(400, 200)).y - 24 }), drags: 'both' },
};

for (const [where, field] of Object.entries(FIELDS))
  for (const [what, { mouse, finger = mouse, chooses, drags }] of Object.entries(PLACES))
    test(`letters half typed in ${where}, then ${what} pressed, and dragged: kept once, before anything is chosen or moved`, async () => {
      for (const touch of [false, true])
        for (const dragged of [false, true]) {
          const { p, input } = await typed(field, touch);
          const from = (touch ? finger : mouse)();
          const way = dragged ? [from, { x: from.x + 30, y: from.y + 12 }, { x: from.x + 60, y: from.y + 24 }] : [from];
          await hand(way, touch ? FINGER : {});
          act(() => mock.timers.tick(CLICK_WAIT));
          const name = `${touch ? 'a finger' : 'a mouse'}, ${dragged ? 'dragged' : 'pressed'}: ${heard.join(', ')}`;
          const moved = dragged && (drags === 'both' || (drags === 'mouse' && !touch));
          if (dragged && touch && !moved) {
            assert.deepEqual([heard, input.isConnected && input.value], [[], 'Titles'], name);
            same(dom.document.activeElement, input, name);
          } else {
            assert.deepEqual([heard[0], heard.filter((word) => word === 'text').length], ['text', 1], name);
            assert.equal(p.commits.length, moved ? 1 : 0, name);
            // A drag of the ground is left to whoever draws an area on it.
            assert.deepEqual(p.selected(), chooses === undefined || (dragged && !moved) ? ['title'] : chooses ? [chooses] : [], name);
            assert.ok(dom.document.activeElement !== input, name);
          }
          cleanup();
          heard = [];
        }
    });

test('a number typed that moves the very thing pressed next: it is that thing that is taken, from where the number has put it', async () => {
  const [title, corner] = [at(300, 250), at(600, 300)];
  for (const touch of [false, true])
    for (const [what, from, ends] of [['the thing', title, { x: 1020, y: 224 }], ['its corner', corner, { x: 900, y: 200 }]] as const) {
      const p = mountPicture('C', { selected: ['title'] }, {
        wrap: (node) => h('div', null, touch ? inTouch(node) : node, h(Value, { label: 'X', value: 200, step: 1, resetValue: 0, min: 0, max: 1920, onCommit: () => (heard.push('text'), p.probe.set({ ...p.probe.value(), title: { ...p.boxOf('title'), x: 900 } })) } as never)),
      });
      const input = $<HTMLInputElement>('.pu-value__input');
      act(() => input.focus());
      await typeInto(input, '900');
      const on = onPage(from);
      await hand([on, { x: on.x + 30, y: on.y + 6 }, { x: on.x + 60, y: on.y + 12 }], touch ? FINGER : {});
      const name = `${touch ? 'a finger' : 'a mouse'}, ${what}`;
      assert.deepEqual([heard, p.commits.length, p.selected()], [['text'], 1, ['title']], name);
      const { x, y } = p.commits[0]!.value.boxes!.title!;
      assert.deepEqual({ x, y }, ends, name);
      cleanup();
      heard = [];
    }
});

test('two fingers move the view and leave what is typed as it is, with the keyboard, however far they go', async () => {
  for (const [where, field] of Object.entries(FIELDS)) {
    const { input } = await typed(field, true);
    const [a, b] = [onPage(at(300, 250)), onPage(at(900, 700))];
    const { scale } = drawnAt();
    await fingers([[a, b], [{ x: a.x - 40, y: a.y - 30 }, { x: b.x + 40, y: b.y + 30 }], [{ x: a.x - 60, y: a.y - 45 }, { x: b.x + 60, y: b.y + 45 }]]);
    act(() => mock.timers.tick(CLICK_WAIT));
    assert.ok(drawnAt().scale > scale * 1.2, where);
    assert.deepEqual([heard, input.isConnected && input.value], [[], 'Titles'], where);
    same(dom.document.activeElement, input, where);
    cleanup();
  }
});

test('what was typed chooses something else as it is kept: ⇧ adds to that, by a mouse and by a finger', async () => {
  const photo = onPage.bind(null, at(1000, 350));
  for (const touch of [false, true]) {
    const p = mountPicture('C', { selected: ['title'] }, {
      wrap: (node) => h('div', null, node, h(TextField, { label: 'Find', defaultValue: '', onCommit: () => p.select(['dot']) })),
    });
    const input = $<HTMLInputElement>('.pu-textfield__input');
    act(() => input.focus());
    await typeInto(input, 'dot');
    await hand([photo()], { ...(touch ? FINGER : {}), shiftKey: true });
    assert.deepEqual(p.chosen, [[['dot', 'photo'], 'toggle']], touch ? 'a finger' : 'a mouse');
    cleanup();
  }
});
