// Under a finger, a row's hold lifts it and its carry is a drag, whatever holds the row: a long press round it that
// lets the same hold go keeps the row's lift, and a sheet round it leaves alone a pointer that a drag inside has taken.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { forgetLift, holdAt, markDragging } from './hold.ts';
import { useLongPress } from './use-long-press.ts';
import { Sheet, type Detent } from './sheet.ts';

useTestClock();
afterEach(cleanup);

function Nested(props: { lifted: string[] }) {
  const inner = useLongPress(() => props.lifted.push('menu'), { onLift: () => props.lifted.push('lift') });
  // What is round it (a panel's ground) takes no hold that lands on the row: it lets this one go.
  const outer = useLongPress(() => props.lifted.push('outer'), { accept: () => false, yieldInside: true });
  return h('div', { id: 'outer', ...outer.handlers }, h('div', { id: 'inner', ...inner.handlers }, 'row'));
}

test('a long press round a lifted row that lets the same hold go does not take the row’s lift away', async () => {
  // A hold's 450 ms run on the test's own timers, never on the machine's speed.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const lifted: string[] = [];
    mount(h(Nested, { lifted }));
    const row = dom.document.getElementById('inner')!;
    act(() => pointer(row, 'pointerdown', 40, { y: 40, pointerType: 'touch', pointerId: 3 }));
    act(() => mock.timers.tick(450));
    assert.deepEqual(lifted, ['lift']);
    assert.equal(holdAt(3, 40, 40), 'lifted', 'still lifted after the one round it let the hold go');
    assert.equal(holdAt(3, 40, 60), 'carried', 'so a carry is a carry');
    act(() => pointer(dom, 'pointerup', 40, { y: 60, pointerType: 'touch', pointerId: 3 }));
    forgetLift(3);
  } finally {
    mock.timers.reset();
  }
});

let outerHandlers: ReturnType<typeof useLongPress>['handlers'] | null = null;
function Outer() {
  // A hold of its own still being timed for the same pointer (a slow one), on an element of the page.
  const { handlers } = useLongPress(() => undefined, { ms: 5000 });
  outerHandlers = handlers;
  return h('div', { id: 'slow' });
}
function Pair(props: { outer: boolean }) {
  const inner = useLongPress(() => undefined, { onLift: () => undefined });
  return h('div', null, h('div', { id: 'lifter', ...inner.handlers }, 'row'), props.outer ? h(Outer) : null);
}

test('a long press unmounted while it times a hold does not take away the lift another made for the same pointer', async () => {
  // A hold's 450 ms run on the test's own timers, never on the machine's speed.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const m = mount(h(Pair, { outer: true }));
    const row = dom.document.getElementById('lifter')!;
    const slow = dom.document.getElementById('slow')!;
    act(() => pointer(row, 'pointerdown', 40, { y: 40, pointerType: 'touch', pointerId: 4 }));
    // The same press heard by the slow one too.
    act(() =>
      outerHandlers!.onPointerDown({ pointerId: 4, isPrimary: true, button: 0, pointerType: 'touch', clientX: 40, clientY: 40, currentTarget: slow, target: slow } as never),
    );
    act(() => mock.timers.tick(450));
    assert.equal(holdAt(4, 40, 40), 'lifted');
    m.render(h(Pair, { outer: false }));
    assert.equal(holdAt(4, 40, 40), 'lifted', 'still lifted after the slow one went');
    act(() => pointer(dom, 'pointerup', 40, { y: 40, pointerType: 'touch', pointerId: 4 }));
    forgetLift(4);
  } finally {
    mock.timers.reset();
  }
});

function Held() {
  const [detent, setDetent] = useState<Detent | 'closed'>('half');
  return h(Sheet, { title: 'Layers', detent, onDetent: setDetent, children: h('div', { id: 'rows' }, 'rows') });
}

test('a sheet does not move by its body on a pointer a drag inside it has taken (a row carried after a hold)', async () => {
  mount(h(Held));
  const body = dom.document.querySelector<HTMLElement>('.pu-sheet__body')!;
  const sheet = dom.document.querySelector<HTMLElement>('.pu-sheet')!;
  const before = sheet.style.getPropertyValue('--pu-sheet-h');
  await act(async () => pointer(body, 'pointerdown', 200, { y: 500, pointerType: 'touch', pointerId: 9 }));
  markDragging(9, true);
  for (const y of [480, 420, 300]) {
    await act(async () => {
      pointer(body, 'pointermove', 200, { y, pointerType: 'touch', pointerId: 9 });
      await frame();
    });
  }
  assert.equal(sheet.hasAttribute('data-dragging'), false, 'the sheet did not take the drag');
  assert.equal(sheet.style.getPropertyValue('--pu-sheet-h'), before, 'nor moved');
  markDragging(9, false);
  await act(async () => pointer(body, 'pointerup', 200, { y: 300, pointerType: 'touch', pointerId: 9, buttons: 0 }));
  // With no drag inside, the same pull moves it as before.
  await act(async () => pointer(body, 'pointerdown', 200, { y: 500, pointerType: 'touch', pointerId: 9 }));
  for (const y of [480, 420, 300]) {
    await act(async () => {
      pointer(body, 'pointermove', 200, { y, pointerType: 'touch', pointerId: 9 });
      await frame();
    });
  }
  assert.equal(sheet.hasAttribute('data-dragging'), true, 'a body drag of its own still moves it');
  await act(async () => pointer(body, 'pointerup', 200, { y: 300, pointerType: 'touch', pointerId: 9, buttons: 0 }));
});
