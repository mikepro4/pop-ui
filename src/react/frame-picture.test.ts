// What Frame tells of its picture besides a press: a drag where no handle is, in shares of the picture, its end and what
// gives it up; and a frame with no head of its own.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { cleanup, mount, sizeAll } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { Frame, type FrameProps } from './frame.ts';
import { Handle } from './handle.ts';

useTestClock();
let unsize = (): void => {};
afterEach(() => {
  cleanup();
  unsize();
});

function open(more: Partial<FrameProps> = {}) {
  unsize = sizeAll('pu-frame__picture', 400, 200);
  const told: string[] = [];
  const m = mount(
    h(Frame, {
      title: 'Glow',
      onPicture: (_at, how) => void told.push(how),
      onPictureDragInput: ({ from, at, mods }) => void told.push(`${from.x},${from.y} to ${at.x},${at.y}${mods.shift ? ' ⇧' : ''}`),
      onPictureDragCommit: ({ at }) => void told.push(`end ${at.x},${at.y}`),
      onPictureDragCancel: () => void told.push('cancel'),
      children: [
        h(Handle, { key: 'h', kind: 'point', label: 'Light', x: 0.5, y: 0.5, onInput() {}, onCommit() {} }),
        h('input', { key: 'i', id: 'words' }),
      ],
      ...more,
    }),
  );
  const picture = m.find('.pu-frame__picture')!;
  const drag = async (on: Element, to: readonly number[], keys: { shiftKey?: boolean } = {}): Promise<void> => {
    await act(async () => pointer(on, 'pointerdown', 100, { y: 100 }));
    for (const x of to) await act(async () => (pointer(on, 'pointermove', x, { y: 100, ...keys }), frame()));
  };
  const up = (on: Element, x: number): Promise<void> => act(async () => pointer(on, 'pointerup', x, { y: 100 }));
  return { m, told, picture, drag, up };
}

test('a drag on the picture is told in its shares, a press still as a press, and Esc gives it up', async () => {
  const { told, picture, drag, up } = open();
  await drag(picture, [200], { shiftKey: true });
  await up(picture, 200);
  assert.deepEqual(told.splice(0), ['0.25,0.5 to 0.5,0.5 ⇧', 'end 0.5,0.5']);
  await drag(picture, [200, 100]);
  await up(picture, 100);
  assert.deepEqual(told.splice(0), ['0.25,0.5 to 0.5,0.5', '0.25,0.5 to 0.25,0.5', 'end 0.25,0.5'], 'let go where it began it is no press');
  await drag(picture, []);
  await up(picture, 101);
  assert.deepEqual(told.splice(0), ['press']);
  await drag(picture, [200]);
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  await up(picture, 200);
  assert.deepEqual(told, ['0.25,0.5 to 0.5,0.5', 'cancel']);
});

test('a drag of a handle, or in words being typed over the picture, is none of the picture’s; nor is any on a frame that is off', async () => {
  const { m, told, drag, up } = open();
  for (const on of ['.pu-handle', '#words']) {
    await drag(m.find(on)!, [200]);
    await up(m.find(on)!, 200);
  }
  assert.deepEqual(told, []);
  cleanup();
  const off = open({ disabled: true });
  await off.drag(off.picture, [200]);
  await off.up(off.picture, 200);
  assert.deepEqual(off.told, []);
});

test('a finger held still opens the menu, and slid on from there it draws no drag under it', async () => {
  const { m, told, picture } = open({ menu: [{ id: 'reset', label: 'Reset', onSelect() {} }] });
  const finger = (type: string, x: number): Promise<void> => act(async () => (pointer(picture, type, x, { y: 100, pointerType: 'touch' }), frame()));
  await finger('pointerdown', 100);
  await wait(470);
  assert.equal(m.all('[role="menu"]').length, 1);
  await finger('pointermove', 130);
  await finger('pointerup', 130);
  assert.deepEqual(told, []);
  cleanup();
  const free = open({ menu: [{ id: 'reset', label: 'Reset', onSelect() {} }] });
  await act(async () => pointer(free.picture, 'pointerdown', 100, { y: 100, pointerType: 'touch' }));
  await act(async () => (pointer(free.picture, 'pointermove', 200, { y: 100, pointerType: 'touch' }), frame()));
  await act(async () => pointer(free.picture, 'pointerup', 200, { y: 100, pointerType: 'touch' }));
  assert.deepEqual(free.told, ['0.25,0.5 to 0.5,0.5', 'end 0.5,0.5'], 'the same finger, not held first, drags');
});

test('with no head, the title is its name all the same', () => {
  const { m } = open({ head: false });
  assert.equal(m.find('.pu-frame__head') === null, true);
  assert.deepEqual([m.find('.pu-frame')!.getAttribute('aria-label'), m.find('.pu-frame')!.hasAttribute('aria-labelledby')], ['Glow', false]);
});
