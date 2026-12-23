// The drag under useValue's scrub and track, driven by real pointer and key events in React 19 over a small DOM.
import { dom, drawAt, frame, hearEsc, implicitCapture, key, pointer, watchWindowListeners } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { createPointerDrag, usePointerDrag, type DragAt, type PointerDragOptions } from './use-pointer-drag.ts';

type Heard = { press: DragAt[]; start: DragAt[]; move: DragAt[]; end: [DragAt, boolean][]; cancel: string[] };

function mount(options: Partial<PointerDragOptions> = {}) {
  const heard: Heard = { press: [], start: [], move: [], end: [], cancel: [] };
  let cancel = () => {};
  function Probe() {
    const drag = usePointerDrag<HTMLDivElement>({
      onPress: (at) => void heard.press.push(at),
      onStart: (at) => void heard.start.push(at),
      onMove: (at) => void heard.move.push(at),
      onEnd: (at, moved) => void heard.end.push([at, moved]),
      onCancel: (gesture) => void heard.cancel.push(gesture),
      ...options,
    });
    cancel = drag.cancel;
    return createElement('div', { ref: drag.ref, 'data-part': 'box', style: { touchAction: 'none' } });
  }
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(createElement(Probe)));
  const box = host.querySelector('[data-part="box"]') as HTMLElement;
  return {
    heard,
    box,
    cancel: () => cancel(),
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

async function moveTo(element: Element, x: number, more: Parameters<typeof pointer>[3] = {}) {
  await act(async () => {
    pointer(element, 'pointermove', x, more);
    await frame();
  });
}

test('a drag of 50 px on an element drawn at scale 0.5 reports dx 100 in its own pixels, and captures the pointer', async () => {
  const t = mount();
  drawAt(t.box, 0.5, 400, 100);
  let captured = -1;
  t.box.setPointerCapture = (id: number) => void (captured = id);
  await act(async () => pointer(t.box, 'pointerdown', 10));
  assert.equal(t.heard.press.length, 1);
  await moveTo(t.box, 35);
  await moveTo(t.box, 60);
  assert.equal(captured, 1, 'captured after the slop');
  assert.ok(t.box.hasAttribute('data-dragging'));
  await act(async () => pointer(t.box, 'pointerup', 60));
  assert.equal(t.heard.start.length, 1);
  assert.equal(t.heard.move.at(-1)!.dx, 100);
  assert.equal(t.heard.end.length, 1);
  assert.equal(t.heard.end[0]![1], true);
  assert.equal(t.heard.end[0]![0].dx, 100);
  assert.match(t.heard.end[0]![0].gesture, /^drag:\d+$/);
  assert.ok(!t.box.hasAttribute('data-dragging'));
  t.unmount();
});

test('shares of the element, and the other axis ignored after the slop', async () => {
  const t = mount({ units: 'share', axis: 'x' });
  drawAt(t.box, 1, 200, 100);
  await act(async () => pointer(t.box, 'pointerdown', 50, { y: 50 }));
  await moveTo(t.box, 100, { y: 52 });
  await act(async () => pointer(t.box, 'pointerup', 150, { y: 90 }));
  const [at] = t.heard.end.at(-1)!;
  assert.equal(at.x, 0.75);
  assert.equal(at.dx, 0.5);
  assert.equal(at.dy, 0);
  t.unmount();
});

test('under the slop: onEnd(at, false), no onStart, no capture', async () => {
  const t = mount();
  let captured = false;
  t.box.setPointerCapture = () => void (captured = true);
  await act(async () => pointer(t.box, 'pointerdown', 10));
  await moveTo(t.box, 12);
  await act(async () => pointer(t.box, 'pointerup', 12));
  assert.equal(t.heard.start.length, 0);
  assert.equal(t.heard.move.length, 0);
  assert.deepEqual(t.heard.end.map(([, moved]) => moved), [false]);
  assert.equal(captured, false);
  t.unmount();
});

test('onStart returning false: no capture, no onMove', async () => {
  const t = mount({ onStart: () => false });
  let captured = false;
  t.box.setPointerCapture = () => void (captured = true);
  await act(async () => pointer(t.box, 'pointerdown', 10));
  await moveTo(t.box, 40);
  await moveTo(t.box, 80);
  await act(async () => pointer(t.box, 'pointerup', 80));
  assert.equal(captured, false);
  assert.equal(t.heard.move.length, 0);
  assert.equal(t.heard.end.length, 0);
  t.unmount();
});

test('Esc during a drag: onCancel once, unseen by a window listener, and no onEnd', async () => {
  const t = mount();
  let heard = 0;
  const listener = (event: KeyboardEvent) => {
    if (event.key === 'Escape') heard += 1;
  };
  dom.addEventListener('keydown', listener);
  await act(async () => pointer(t.box, 'pointerdown', 10));
  await moveTo(t.box, 40);
  await act(async () => key(t.box, 'keydown', 'Escape'));
  await act(async () => key(t.box, 'keydown', 'Escape'));
  await moveTo(t.box, 60);
  await act(async () => pointer(t.box, 'pointerup', 60));
  dom.removeEventListener('keydown', listener);
  assert.equal(t.heard.cancel.length, 1);
  assert.equal(heard, 1, 'only the second Esc, after the drag was over, reached the window');
  assert.equal(t.heard.end.length, 0);
  assert.ok(!t.box.hasAttribute('data-dragging'));
  t.unmount();
});

test('a second finger cancels; a function for it hears it instead; a touch at the screen’s edge starts nothing', async () => {
  const t = mount();
  await act(async () => pointer(t.box, 'pointerdown', 100, { pointerType: 'touch' }));
  await moveTo(t.box, 104, { pointerType: 'touch' });
  assert.equal(t.heard.start.length, 0, 'a finger needs 8 px');
  await moveTo(t.box, 120, { pointerType: 'touch' });
  await act(async () => pointer(t.box, 'pointerdown', 300, { pointerType: 'touch', pointerId: 2 }));
  assert.equal(t.heard.cancel.length, 1);
  assert.equal(t.heard.press.length, 1, 'the second finger does not start a drag of its own');
  t.unmount();

  const seconds: DragAt[] = [];
  const fine = mount({ secondPointer: (at) => void seconds.push(at) });
  await act(async () => pointer(fine.box, 'pointerdown', 100, { pointerType: 'touch' }));
  await moveTo(fine.box, 120, { pointerType: 'touch' });
  await act(async () => pointer(fine.box, 'pointerdown', 300, { pointerType: 'touch', pointerId: 2 }));
  await act(async () => pointer(fine.box, 'pointerup', 130, { pointerType: 'touch' }));
  assert.equal(seconds.length, 1);
  assert.equal(fine.heard.cancel.length, 0);
  assert.equal(fine.heard.end.length, 1);
  fine.unmount();

  const edge = mount();
  await act(async () => pointer(edge.box, 'pointerdown', 10, { pointerType: 'touch' }));
  await moveTo(edge.box, 60, { pointerType: 'touch' });
  await act(async () => pointer(edge.box, 'pointerup', 60, { pointerType: 'touch' }));
  assert.equal(edge.heard.press.length + edge.heard.start.length + edge.heard.end.length, 0);
  edge.unmount();
});

test('at most one onMove a frame, with the latest point', async () => {
  const t = mount();
  await act(async () => pointer(t.box, 'pointerdown', 0));
  await act(async () => {
    for (const x of [10, 20, 30, 40, 50]) pointer(t.box, 'pointermove', x);
    await frame();
  });
  assert.equal(t.heard.move.length, 1);
  assert.equal(t.heard.move[0]!.dx, 50);
  await act(async () => pointer(t.box, 'pointerup', 50));
  assert.equal(t.heard.move.length, 1, 'the release at the same point adds no move');
  t.unmount();
});

test('⇧ ⌥ ⌃ ⌘ are read on every move; the right button and a disabled drag start nothing', async () => {
  const t = mount();
  await act(async () => pointer(t.box, 'pointerdown', 0));
  await moveTo(t.box, 20);
  await moveTo(t.box, 30, { shiftKey: true, altKey: true });
  await act(async () => pointer(t.box, 'pointerup', 30, { shiftKey: true, altKey: true }));
  assert.deepEqual([t.heard.move[0]!.shiftKey, t.heard.move.at(-1)!.shiftKey, t.heard.move.at(-1)!.altKey], [false, true, true]);
  t.unmount();

  const right = mount();
  await act(async () => pointer(right.box, 'pointerdown', 0, { button: 2 }));
  await moveTo(right.box, 40);
  assert.equal(right.heard.press.length + right.heard.move.length, 0);
  right.unmount();

  const off = mount({ disabled: true });
  await act(async () => pointer(off.box, 'pointerdown', 0));
  await moveTo(off.box, 40);
  assert.equal(off.heard.press.length + off.heard.move.length, 0);
  off.unmount();
});

test('cancel() and pointercancel end a drag with onCancel; nothing is heard after it', async () => {
  const t = mount();
  await act(async () => pointer(t.box, 'pointerdown', 0));
  await moveTo(t.box, 20);
  await act(async () => t.cancel());
  await moveTo(t.box, 40);
  await act(async () => pointer(t.box, 'pointerup', 40));
  assert.equal(t.heard.cancel.length, 1);
  assert.equal(t.heard.end.length, 0);
  await act(async () => pointer(t.box, 'pointerdown', 0, { pointerId: 3 }));
  await moveTo(t.box, 20, { pointerId: 3 });
  await act(async () => pointer(t.box, 'pointercancel', 20, { pointerId: 3 }));
  assert.equal(t.heard.cancel.length, 2);
  t.unmount();
});

test('unmounting in the middle of a drag removes every listener it added', async () => {
  const watch = watchWindowListeners();
  try {
    const t = mount();
    await act(async () => pointer(t.box, 'pointerdown', 0));
    await moveTo(t.box, 20);
    assert.ok(watch.live() > 0, 'the drag listens on the window while it lives');
    t.unmount();
    assert.equal(watch.live(), 0);
    assert.equal(t.heard.cancel.length + t.heard.end.length, 0, 'nothing is called after unmounting');
  } finally {
    watch.stop();
  }
});

test('Esc while idle, and before the slop, is left to the page', async () => {
  const t = mount();
  const esc = hearEsc();
  await act(async () => key(t.box, 'keydown', 'Escape'));
  await act(async () => pointer(t.box, 'pointerdown', 0));
  await moveTo(t.box, 1);
  await act(async () => key(t.box, 'keydown', 'Escape'));
  esc.stop();
  assert.equal(esc.count(), 2);
  assert.equal(t.heard.cancel.length, 0);
  await act(async () => pointer(t.box, 'pointerup', 1));
  assert.deepEqual(t.heard.end.map(([, moved]) => moved), [false], 'the press goes on to be a click');
  t.unmount();
});

test('the window losing focus cancels a drag; a mouse moving with no button held is the release; the next press works', async () => {
  const t = mount();
  await act(async () => pointer(t.box, 'pointerdown', 0));
  await moveTo(t.box, 20);
  await act(async () => void dom.dispatchEvent(new dom.Event('blur')));
  assert.equal(t.heard.cancel.length, 1);
  assert.ok(!t.box.hasAttribute('data-dragging'));
  await moveTo(t.box, 40);
  assert.equal(t.heard.move.length, 1, 'nothing moves after the cancel');

  await act(async () => pointer(t.box, 'pointerdown', 0));
  await moveTo(t.box, 30);
  await moveTo(t.box, 45, { buttons: 0 });
  assert.equal(t.heard.end.length, 1, 'the release that was never heard');
  assert.deepEqual([t.heard.end[0]![0].dx, t.heard.end[0]![1]], [30, true], 'it ends at the last point given, not where the late move found the mouse');
  assert.equal(t.heard.move.at(-1)!.dx, 30, 'and the late point is never sent as a move');
  await moveTo(t.box, 60, { buttons: 0 });
  assert.equal(t.heard.end.length, 1);

  await act(async () => pointer(t.box, 'pointerdown', 0));
  await moveTo(t.box, 25);
  await act(async () => pointer(t.box, 'pointerup', 25));
  assert.equal(t.heard.press.length, 3);
  assert.equal(t.heard.end.length, 2, 'a drag after them works');
  t.unmount();
});

test('the release delivers the last point at once, without waiting for a frame', async () => {
  const t = mount();
  await act(async () => {
    pointer(t.box, 'pointerdown', 0);
    pointer(t.box, 'pointermove', 20);
    pointer(t.box, 'pointermove', 35);
    pointer(t.box, 'pointerup', 35);
  });
  assert.equal(t.heard.move.length, 1);
  assert.equal(t.heard.move[0]!.dx, 35);
  assert.equal(t.heard.end[0]![0].dx, 35);
  await frame();
  assert.equal(t.heard.move.length, 1, 'the frame that was asked for sends nothing more');
  t.unmount();
});

test('the pointer capture is released at the end', async () => {
  const t = mount();
  const released: number[] = [];
  const real = t.box.releasePointerCapture.bind(t.box);
  t.box.releasePointerCapture = (id: number) => {
    released.push(id);
    real(id);
  };
  await act(async () => pointer(t.box, 'pointerdown', 0, { pointerId: 7 }));
  await moveTo(t.box, 20, { pointerId: 7 });
  assert.equal(t.box.hasPointerCapture(7), true);
  await act(async () => pointer(t.box, 'pointerup', 20, { pointerId: 7 }));
  assert.deepEqual(released, [7]);
  assert.equal(t.box.hasPointerCapture(7), false);
  t.unmount();
});

test('a second finger that cancelled a drag is forgotten when it lifts, even away from the element', async () => {
  const t = mount();
  const watch = watchWindowListeners();
  await act(async () => pointer(t.box, 'pointerdown', 100, { pointerType: 'touch' }));
  await moveTo(t.box, 120, { pointerType: 'touch' });
  await act(async () => pointer(t.box, 'pointerdown', 300, { pointerType: 'touch', pointerId: 2 }));
  assert.equal(t.heard.cancel.length, 1);
  await act(async () => pointer(dom.document.body, 'pointerup', 300, { pointerType: 'touch', pointerId: 2 }));
  assert.equal(watch.live(), 0, 'nothing is left listening for it');
  watch.stop();
  await act(async () => pointer(t.box, 'pointerdown', 100, { pointerType: 'touch', pointerId: 2 }));
  await moveTo(t.box, 130, { pointerType: 'touch', pointerId: 2 });
  await act(async () => pointer(t.box, 'pointerup', 130, { pointerType: 'touch', pointerId: 2 }));
  assert.equal(t.heard.end.length, 1, 'the same finger can start a drag of its own later');
  t.unmount();
});

test('a press whose hold was answered, by the part or by what is round it, is no drag as it goes on and no click as it lifts, for a part that hears of a lapse; a drag of an application’s own goes on as it did', async () => {
  const { markAnswered } = await import('./hold.ts');
  const heard: string[] = [];
  const box = dom.document.createElement('div');
  dom.document.body.append(box);
  let press = (_event: PointerEvent): void => {};
  box.addEventListener('pointerdown', (event) => press(event));
  const goes = async (answered: boolean, to = 100): Promise<string[]> => {
    pointer(box, 'pointerdown', 100, { pointerType: 'touch' });
    if (answered) markAnswered(1);
    if (to !== 100) pointer(dom, 'pointermove', to, { pointerType: 'touch' });
    await frame();
    pointer(dom, 'pointerup', to, { pointerType: 'touch' });
    await frame();
    return heard.splice(0);
  };
  for (const lapses of [true, false]) {
    const drag = createPointerDrag(() => ({
      onMove: () => void heard.push('move'),
      onEnd: (_at, moved) => void heard.push(moved ? 'end' : 'click'),
      onCancel: () => void heard.push('cancel'),
      ...(lapses ? { onLapse: () => void heard.push('lapsed') } : {}),
    }));
    press = (event) => drag.press(event, box);
    assert.deepEqual(await goes(true), lapses ? ['lapsed'] : ['click'], 'lifted where it was held');
    assert.deepEqual(await goes(true, 160), lapses ? ['lapsed'] : ['move', 'end'], 'gone on');
    assert.deepEqual([await goes(false), await goes(false, 160)], [['click'], ['move', 'end']], 'the same pointer’s next press is a new one');
  }
  box.remove();
});

test('what a phone says of a finger held still in the middle of its drag is the drag’s, and goes no further; before the drag, after it, and a mouse’s other button, it goes on', async () => {
  const t = mount();
  let heard = 0;
  t.box.addEventListener('contextmenu', () => void (heard += 1));
  const say = (pointerType: string): [boolean, number] => {
    const event = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType });
    t.box.dispatchEvent(event);
    return [event.defaultPrevented, heard];
  };
  const finger = { pointerType: 'touch' };
  await act(async () => pointer(t.box, 'pointerdown', 100, finger));
  assert.deepEqual(say('touch'), [false, 1], 'no drag yet: whoever answers a hold');
  await moveTo(t.box, 140, finger);
  assert.deepEqual([say('touch'), say('')], [[true, 1], [true, 1]]);
  await act(async () => pointer(t.box, 'pointerup', 140, finger));
  assert.deepEqual(say('touch'), [false, 2]);
  await act(async () => pointer(t.box, 'pointerdown', 100));
  await moveTo(t.box, 140);
  assert.deepEqual([say('mouse'), say('')], [[false, 3], [false, 4]]);
  await act(async () => pointer(t.box, 'pointerup', 140));
  t.unmount();
});

test('afterHold: under touch nothing starts without a lift, and travel hands the gesture back; a mouse drags as usual', async () => {
  const t = mount({ afterHold: true });
  t.box.style.touchAction = 'pan-y';
  let captured = false;
  t.box.setPointerCapture = () => void (captured = true);
  await act(async () => pointer(t.box, 'pointerdown', 100, { pointerType: 'touch' }));
  await moveTo(t.box, 104, { pointerType: 'touch' });
  await moveTo(t.box, 140, { pointerType: 'touch' });
  await moveTo(t.box, 180, { pointerType: 'touch' });
  await act(async () => pointer(t.box, 'pointerup', 180, { pointerType: 'touch' }));
  assert.deepEqual([t.heard.start.length, t.heard.move.length, t.heard.end.length, captured], [0, 0, 0, false], 'a swipe before any hold is the browser’s');
  assert.equal(t.heard.press.length, 1);

  await act(async () => pointer(t.box, 'pointerdown', 100));
  await moveTo(t.box, 120);
  await act(async () => pointer(t.box, 'pointerup', 120));
  assert.equal(t.heard.start.length, 1);
  assert.deepEqual(t.heard.end.map(([, moved]) => moved), [true]);
  t.unmount();
});

test('the drag renders nothing while it moves', async () => {
  let renders = 0;
  function Counted() {
    renders += 1;
    const drag = usePointerDrag<HTMLDivElement>({ onMove: () => {} });
    return createElement('div', { ref: drag.ref, 'data-part': 'counted', style: { touchAction: 'none' } });
  }
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(createElement(Counted)));
  const box = host.querySelector('[data-part="counted"]') as HTMLElement;
  const before = renders;
  await act(async () => pointer(box, 'pointerdown', 0));
  for (let x = 5; x <= 100; x += 5) await moveTo(box, x);
  await act(async () => pointer(box, 'pointerup', 100));
  assert.equal(renders, before);
  act(() => root.unmount());
  host.remove();
});

test('afterHold recommends touch-action pan-y: none is warned of under touch, pan-y is not', async () => {
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (message: string) => void warnings.push(message);
  try {
    const t = mount({ afterHold: true });
    t.box.style.touchAction = 'pan-y';
    await act(async () => pointer(t.box, 'pointerdown', 100, { pointerType: 'touch' }));
    await act(async () => pointer(t.box, 'pointerup', 100, { pointerType: 'touch' }));
    assert.deepEqual(warnings, []);
    t.box.style.touchAction = 'none';
    await act(async () => pointer(t.box, 'pointerdown', 100, { pointerType: 'touch' }));
    await act(async () => pointer(t.box, 'pointerup', 100, { pointerType: 'touch' }));
    assert.equal(warnings.length, 1);
    assert.match(warnings[0]!, /pan-y/);
    t.unmount();
  } finally {
    console.warn = warn;
  }
});

test('a release found by a buttonless move ends at a move still waiting for its frame, and sends it once', async () => {
  const t = mount();
  await act(async () => pointer(t.box, 'pointerdown', 0));
  await moveTo(t.box, 20);
  // A move with the button held, then at once (no frame between) a move with none: the button came up after the first.
  await act(async () => {
    pointer(t.box, 'pointermove', 34);
    pointer(t.box, 'pointermove', 90, { buttons: 0 });
  });
  assert.equal(t.heard.end.length, 1);
  assert.equal(t.heard.end[0]![0].dx, 34);
  assert.deepEqual(t.heard.move.map((m) => m.dx), [20, 34]);
  await frame();
  assert.equal(t.heard.move.length, 2, 'nothing is sent after the end');
  t.unmount();
});

/** A box with a child, as a row's name holds its word: a finger lands on the child. */
function mountWithChild() {
  const heard: Heard = { press: [], start: [], move: [], end: [], cancel: [] };
  function Probe() {
    const drag = usePointerDrag<HTMLDivElement>({
      onStart: (at) => void heard.start.push(at),
      onMove: (at) => void heard.move.push(at),
      onEnd: (at, moved) => void heard.end.push([at, moved]),
      onCancel: (gesture) => void heard.cancel.push(gesture),
    });
    return createElement('div', { ref: drag.ref, 'data-part': 'box', style: { touchAction: 'none' } }, createElement('span', { 'data-part': 'word' }, 'Glow'));
  }
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(createElement(Probe)));
  return {
    heard,
    box: host.querySelector('[data-part="box"]') as HTMLElement,
    word: host.querySelector('[data-part="word"]') as HTMLElement,
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

test('a finger on a child: the child losing its implicit capture to the element is a hand-over, and the drag ends once', async () => {
  const t = mountWithChild();
  implicitCapture(t.box, t.word);
  await act(async () => pointer(t.word, 'pointerdown', 40, { pointerType: 'touch' }));
  for (const x of [52, 64, 76, 88]) await moveTo(t.word, x, { pointerType: 'touch' });
  assert.deepEqual(t.heard.cancel, [], 'the child’s lostpointercapture did not cancel it');
  assert.ok(t.box.hasPointerCapture(1), 'the element holds the pointer');
  await act(async () => pointer(t.word, 'pointerup', 88, { pointerType: 'touch' }));
  assert.ok(t.heard.move.length >= 3, `moves ${t.heard.move.length}`);
  assert.equal(t.heard.end.length, 1);
  assert.deepEqual([t.heard.end[0]![0].dx, t.heard.end[0]![1]], [48, true]);
  t.unmount();
});

test('a child’s lostpointercapture bubbling up mid-drag is not the element’s; the element’s own still cancels the drag', async () => {
  const t = mountWithChild();
  t.box.setPointerCapture = () => {};
  t.box.hasPointerCapture = () => true;
  t.box.releasePointerCapture = () => {};
  await act(async () => pointer(t.box, 'pointerdown', 40));
  await moveTo(t.box, 60);
  await act(async () => void t.word.dispatchEvent(new dom.PointerEvent('lostpointercapture', { bubbles: true, pointerId: 1 })));
  await moveTo(t.box, 70);
  assert.deepEqual(t.heard.cancel, []);
  await act(async () => pointer(t.box, 'pointerup', 70));
  assert.equal(t.heard.end.length, 1, 'it carried on and ended once');

  await act(async () => pointer(t.box, 'pointerdown', 40));
  await moveTo(t.box, 60);
  await act(async () => void t.box.dispatchEvent(new dom.PointerEvent('lostpointercapture', { bubbles: true, pointerId: 1 })));
  assert.equal(t.heard.cancel.length, 1, 'the element’s own loss of the pointer is a cancel');
  await act(async () => pointer(t.box, 'pointerup', 60));
  assert.equal(t.heard.end.length, 1, 'nothing after the cancel');
  t.unmount();
});

test('only the window’s own blur cancels a drag: a field inside losing focus does not', async () => {
  const t = mountWithChild();
  t.box.setPointerCapture = () => {};
  await act(async () => pointer(t.box, 'pointerdown', 40));
  await moveTo(t.box, 60);
  const field = dom.document.createElement('input');
  dom.document.body.append(field);
  await act(async () => void field.dispatchEvent(new dom.FocusEvent('blur', { bubbles: true })));
  assert.deepEqual(t.heard.cancel, [], 'a blur that bubbled from an element');
  await act(async () => void dom.dispatchEvent(new dom.Event('blur')));
  assert.equal(t.heard.cancel.length, 1, 'the window’s');
  field.remove();
  t.unmount();
});

test('fromPress: the press starts the drag and is given at the next frame; let go where it was, it is a whole drag; Esc before that frame cancels it', async () => {
  // Pressed, and read, with no turn of the page's between: this file's frames are the page's own.
  const t = mount({ fromPress: true });
  drawAt(t.box, 1, 200, 100);
  let captured = -1;
  t.box.setPointerCapture = (id: number) => void (captured = id);
  act(() => pointer(t.box, 'pointerdown', 40));
  assert.deepEqual([t.heard.start.length, t.heard.move.length, captured], [1, 0, 1]);
  await act(async () => frame());
  assert.deepEqual(t.heard.move.map((at) => [at.x, at.dx]), [[40, 0]]);
  act(() => pointer(t.box, 'pointerup', 40));
  assert.deepEqual([t.heard.move.length, t.heard.end.map(([, moved]) => moved), t.heard.cancel.length], [1, [true], 0]);
  act(() => pointer(t.box, 'pointerdown', 40));
  act(() => key(dom.document.body, 'keydown', 'Escape'));
  act(() => pointer(t.box, 'pointerup', 90));
  assert.deepEqual([t.heard.end.length, t.heard.cancel.length], [1, 1]);
  t.unmount();
  const no = mount({ fromPress: true, onStart: () => false });
  act(() => pointer(no.box, 'pointerdown', 40));
  act(() => pointer(no.box, 'pointerup', 40));
  assert.deepEqual([no.heard.move.length, no.heard.end.length, no.heard.cancel.length], [0, 0, 0]);
  no.unmount();
});

test('a press that comes to neither a drag nor a click is told of once, however it goes; a click, a drag and what is taken off the page are not', async () => {
  const finger = { pointerType: 'touch' };
  const heard: string[] = [];
  let options: Partial<PointerDragOptions> = {};
  const box = dom.document.createElement('div');
  const elsewhere = dom.document.createElement('div');
  dom.document.body.append(box, elsewhere);
  const drag = createPointerDrag(() => ({
    onPress: () => void heard.push('press'),
    onMove: () => void heard.push('move'),
    onEnd: (_at, moved) => void heard.push(moved ? 'end' : 'click'),
    onCancel: () => void heard.push('cancel'),
    onLapse: () => void heard.push('lapsed'),
    ...options,
  }));
  box.addEventListener('pointerdown', (event) => drag.press(event, box));
  type More = Parameters<typeof pointer>[3];
  const goes = async (what: string, told: string[], act: () => unknown, more: More = {}, given: Partial<PointerDragOptions> = {}, x = 100): Promise<void> => {
    heard.length = 0;
    options = given;
    pointer(box, 'pointerdown', x, more);
    await act();
    pointer(dom, 'pointerup', x, more);
    await frame();
    assert.deepEqual(heard, told, what);
  };
  await goes('the pointer taken back', ['press', 'lapsed'], () => pointer(dom, 'pointercancel', 100));
  await goes('the window left', ['press', 'lapsed'], () => dom.dispatchEvent(new dom.Event('blur')));
  await goes('cancel()', ['press', 'lapsed'], () => drag.cancel());
  await goes('refused', ['press', 'lapsed'], () => pointer(dom, 'pointermove', 140), {}, { onStart: () => false });
  await goes('not its own', ['press', 'lapsed'], () => pointer(dom, 'pointermove', 140), {}, { accept: () => false });
  await goes('across its axis', ['press', 'lapsed'], () => pointer(dom, 'pointermove', 100, { y: 50 }), {}, { axis: 'x' });
  await goes('a swipe before the hold', ['press', 'lapsed'], () => pointer(dom, 'pointermove', 140, finger), finger, { afterHold: true });
  await goes('a second finger', ['press', 'lapsed'], () => {
    pointer(elsewhere, 'pointerdown', 300, { ...finger, pointerId: 2 });
    pointer(elsewhere, 'pointerup', 300, { ...finger, pointerId: 2 });
  }, finger);
  await goes('another button', ['lapsed'], () => undefined, { button: 2 });
  await goes('the edge of the screen', ['lapsed'], () => undefined, finger, {}, 15);
  await goes('its other edge', ['lapsed'], () => undefined, finger, {}, dom.innerWidth - 15);
  Object.defineProperty(dom.navigator, 'platform', { configurable: true, value: 'MacIntel' });
  await goes('a press with ⌃ on a Mac, which is the menu’s', ['lapsed'], () => undefined, { ctrlKey: true });
  delete (dom.navigator as { platform?: string }).platform;
  await goes('a press with ⌃ anywhere else', ['press', 'click'], () => undefined, { ctrlKey: true });
  await goes('a click', ['press', 'click'], () => undefined);
  await goes('a drag', ['press', 'move', 'end'], () => pointer(dom, 'pointermove', 140), {});
  await goes('a drag given up', ['press', 'move', 'cancel'], async () => {
    pointer(dom, 'pointermove', 140);
    await frame();
    drag.cancel();
  });
  await goes('another press in the middle of one', ['press', 'click'], () => pointer(box, 'pointerdown', 120, { pointerType: 'pen', pointerId: 5 }));
  await goes('taken off the page', ['press'], () => drag.dispose());
  box.remove();
  elsewhere.remove();
});
