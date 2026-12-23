// The long press, driven by real pointer, context menu and click events in React 19 over a small DOM, with the
// clock mocked so 449 ms and 450 ms can be told apart.
import { contextMenu, dom, drawAt, frame, pointer, watchWindowListeners } from './dom.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { askedBy } from './hold.ts';
import { useLongPress, type LongPressAt, type LongPressOptions } from './use-long-press.ts';
import { usePointerDrag, type DragAt } from './use-pointer-drag.ts';

type Heard = { long: LongPressAt[]; lift: LongPressAt[]; clicks: number; renders: number };

function mount(options: LongPressOptions = {}) {
  const heard: Heard = { long: [], lift: [], clicks: 0, renders: 0 };
  let fired: { current: boolean } = { current: false };
  function Probe() {
    heard.renders += 1;
    const press = useLongPress((at) => void heard.long.push(at), {
      ...options,
      ...(options.onLift ? { onLift: (at: LongPressAt) => void heard.lift.push(at) } : {}),
    });
    fired = press.fired;
    return createElement('div', {
      'data-part': 'row',
      style: { userSelect: 'none', touchAction: 'none' },
      onClick: () => void (heard.clicks += 1),
      ...press.handlers,
    });
  }
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(createElement(Probe)));
  const row = host.querySelector('[data-part="row"]') as HTMLElement;
  return {
    heard,
    row,
    fired: () => fired.current,
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

const touch = { pointerType: 'touch' } as const;

function click(target: Element): void {
  target.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
}

test('a touch held 450 ms calls onLong once with the press’s place; at 449 ms nothing; 9 px of travel stops it', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount();
    act(() => pointer(t.row, 'pointerdown', 100, { ...touch, y: 40 }));
    mock.timers.tick(449);
    assert.equal(t.heard.long.length, 0);
    mock.timers.tick(1);
    assert.equal(t.heard.long.length, 1);
    assert.deepEqual([t.heard.long[0]!.x, t.heard.long[0]!.y, t.heard.long[0]!.pointerType], [100, 40, 'touch']);
    same(t.heard.long[0]!.target, t.row);
    assert.equal(t.fired(), true);
    mock.timers.tick(2000);
    assert.equal(t.heard.long.length, 1, 'once');
    act(() => pointer(t.row, 'pointerup', 100, { ...touch, y: 40 }));
    mock.timers.tick(100);

    act(() => pointer(t.row, 'pointerdown', 100, touch));
    assert.equal(t.fired(), false, 'false again at the next press');
    act(() => pointer(t.row, 'pointermove', 109, touch));
    mock.timers.tick(1000);
    assert.equal(t.heard.long.length, 1, '9 px of travel was a drag or a scroll');
    act(() => pointer(t.row, 'pointerup', 109, touch));

    act(() => pointer(t.row, 'pointerdown', 100, touch));
    act(() => pointer(t.row, 'pointermove', 107, touch));
    mock.timers.tick(450);
    assert.equal(t.heard.long.length, 2, '7 px is still');
    act(() => pointer(t.row, 'pointerup', 107, touch));
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('the slop is counted in the element’s own pixels', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount();
    drawAt(t.row, 2, 200, 40);
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    act(() => pointer(t.row, 'pointermove', 114, touch));
    mock.timers.tick(450);
    assert.equal(t.heard.long.length, 1, '14 screen px at scale 2 are 7 of its own');
    act(() => pointer(t.row, 'pointerup', 114, touch));
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('a release, a cancel or an early lift stops the timer', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount();
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    mock.timers.tick(300);
    act(() => pointer(t.row, 'pointerup', 100, touch));
    mock.timers.tick(500);
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    act(() => pointer(t.row, 'pointercancel', 100, touch));
    mock.timers.tick(500);
    assert.equal(t.heard.long.length, 0);
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('a right click calls onLong at once with pointerType mouse and prevents the browser’s menu', () => {
  const t = mount();
  let event: MouseEvent | undefined;
  act(() => {
    pointer(t.row, 'pointerdown', 30, { button: 2, buttons: 2 });
    event = contextMenu(t.row, 30, 12);
  });
  assert.equal(event!.defaultPrevented, true);
  assert.equal(t.heard.long.length, 1);
  assert.deepEqual([t.heard.long[0]!.x, t.heard.long[0]!.y, t.heard.long[0]!.pointerType], [30, 12, 'mouse']);
  t.unmount();
});

test('a mouse held still calls nothing by default; with pointers it does', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount();
    act(() => pointer(t.row, 'pointerdown', 100));
    mock.timers.tick(1000);
    act(() => pointer(t.row, 'pointerup', 100));
    assert.equal(t.heard.long.length, 0);
    t.unmount();

    const all = mount({ pointers: ['mouse', 'pen', 'touch'] });
    act(() => pointer(all.row, 'pointerdown', 100));
    mock.timers.tick(450);
    assert.equal(all.heard.long.length, 1);
    assert.equal(all.heard.long[0]!.pointerType, 'mouse');
    act(() => pointer(all.row, 'pointerup', 100));
    all.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('Android’s contextmenu: after the timer fired it calls nothing more; before 450 ms it counts and stops the timer', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount();
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    mock.timers.tick(450);
    let after: MouseEvent | undefined;
    act(() => void (after = contextMenu(t.row, 100)));
    assert.equal(after!.defaultPrevented, true, 'the browser’s menu never shows');
    assert.equal(t.heard.long.length, 1);
    act(() => pointer(t.row, 'pointerup', 100, touch));
    mock.timers.tick(100);

    act(() => pointer(t.row, 'pointerdown', 100, touch));
    mock.timers.tick(300);
    act(() => void contextMenu(t.row, 100));
    assert.equal(t.heard.long.length, 2, 'the contextmenu came first: it is the long press');
    assert.equal(t.heard.long[1]!.pointerType, 'touch');
    mock.timers.tick(1000);
    assert.equal(t.heard.long.length, 2, 'the timer was stopped');
    act(() => pointer(t.row, 'pointerup', 100, touch));
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('a contextmenu that names no pointer (a plain MouseEvent) is a mouse’s: heard at once and told as one, though no finger’s hold is taken there', () => {
  const t = mount({ accept: () => false });
  const plain = contextMenu(t.row, 40, 20);
  assert.equal('pointerType' in plain, false);
  assert.deepEqual([plain.defaultPrevented, t.heard.long.map((at) => at.pointerType)], [true, ['mouse']]);
  const finger = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, button: -1, pointerType: 'touch', pointerId: 31, clientX: 40, clientY: 20 });
  act(() => void t.row.dispatchEvent(finger));
  assert.deepEqual([finger.defaultPrevented, t.heard.long.length], [false, 1], 'a finger’s is asked about, and left to the system');
  t.unmount();
});

test('a phone’s own word for a hold is heard by all that time the press, the one inside first, wherever it lands: taken, it goes no further; taken by none, it goes on as a finger’s', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const told: string[] = [];
  let takes: string[] = [];
  const Part = ({ name, children }: { name: string; children?: ReactNode }) => {
    const { handlers } = useLongPress((at) => void told.push(`${name}, a ${at.pointerType}`), { accept: () => takes.includes(name), yieldInside: true });
    return createElement('div', { id: name, style: { userSelect: 'none' }, ...handlers }, children);
  };
  const host = dom.document.createElement('div');
  const beside = dom.document.createElement('button');
  dom.document.body.append(host, beside);
  const root = createRoot(host);
  act(() => root.render(createElement(Part, { name: 'round' }, createElement(Part, { name: 'inside' }))));
  const heard: string[] = [];
  beside.addEventListener('contextmenu', (event) => void heard.push(askedBy(event)));
  /** A finger held still on the part inside; the phone's word, given to what lies beside both, 300 or 460 ms after the press. */
  const hold = (after: number, pointerType?: string): boolean => {
    const at = { ...touch, pointerId: (id += 1) };
    act(() => pointer(host.querySelector('#inside')!, 'pointerdown', 100, at));
    act(() => mock.timers.tick(after));
    const said = pointerType === undefined ? new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true }) : new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType });
    act(() => void beside.dispatchEvent(said));
    act(() => mock.timers.tick(1000));
    act(() => pointer(host.querySelector('#inside')!, 'pointerup', 100, at));
    act(() => mock.timers.tick(100));
    return said.defaultPrevented;
  };
  let id = 70;
  try {
    for (const [taken, by] of [[['inside', 'round'], 'inside'], [['round'], 'round']] as const)
      for (const after of [300, 460])
        for (const type of ['touch', undefined]) {
          takes = [...taken];
          assert.equal(hold(after, type), true, 'never the browser’s own');
          assert.deepEqual([told.splice(0), heard.splice(0)], [[`${by}, a touch`], []], `${after} ms, named ${type}`);
        }
    takes = [];
    for (const type of ['touch', undefined]) {
      assert.equal(hold(300, type), false, 'the system’s');
      assert.deepEqual([told.splice(0), heard.splice(0)], [[], ['touch']], 'and still a finger’s, for what hears it next');
    }
    assert.equal(hold(300, 'mouse'), false);
    assert.deepEqual(heard.splice(0), ['mouse'], 'a mouse’s right click meanwhile is its own');
  } finally {
    act(() => root.unmount());
    host.remove();
    beside.remove();
    mock.timers.reset();
  }
});

test('what a phone says of a hold that was answered is stopped wherever it lands, until 80 ms after the lift; a pen’s other button, with nothing held, asks at once', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const heard: string[] = [];
  const hear = (event: Event): void => void heard.push((event as PointerEvent).pointerType);
  dom.document.body.addEventListener('contextmenu', hear);
  const say = (pointerType: string, on: Element = dom.document.body): boolean => {
    const event = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType });
    act(() => void on.dispatchEvent(event));
    return event.defaultPrevented;
  };
  try {
    const t = mount();
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    mock.timers.tick(450);
    assert.deepEqual([say('touch'), say('touch'), heard.length], [true, true, 0], 'as often as it says so');
    assert.deepEqual([say('mouse'), heard.splice(0)], [false, ['mouse']], 'a mouse’s is a right click');
    act(() => pointer(t.row, 'pointerup', 100, touch));
    mock.timers.tick(79);
    assert.deepEqual([say('touch'), heard.length], [true, 0], 'a touch screen on a desk says it as the finger lifts');
    mock.timers.tick(1);
    assert.deepEqual([say('touch'), heard.splice(0)], [false, ['touch']], 'a new one is a new one');
    assert.equal(t.heard.long.length, 1);
    assert.equal(say('pen', t.row), true);
    assert.deepEqual(t.heard.long.map((at) => at.pointerType), ['touch', 'pen']);
    t.unmount();
  } finally {
    dom.document.body.removeEventListener('contextmenu', hear);
    mock.timers.reset();
  }
});

test('the click after a long press is stopped, wherever it falls; the next real click is not', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount();
    let elsewhere = 0;
    const other = dom.document.createElement('button');
    other.addEventListener('click', () => void (elsewhere += 1));
    dom.document.body.append(other);
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    mock.timers.tick(450);
    act(() => pointer(t.row, 'pointerup', 100, touch));
    act(() => click(other));
    assert.equal(elsewhere, 0, 'the release’s click was swallowed');
    act(() => click(t.row));
    assert.equal(t.heard.clicks, 1, 'the next click is heard');
    other.remove();

    act(() => pointer(t.row, 'pointerdown', 100, touch));
    mock.timers.tick(450);
    act(() => pointer(t.row, 'pointerup', 100, touch));
    mock.timers.tick(80);
    act(() => click(t.row));
    assert.equal(t.heard.clicks, 2, 'taken off 80 ms after the release even when no click came');
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('with onLift: onLift at 450 ms and no onLong; a carry gives no onLong; a still release gives onLong once at the press’s place', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount({ onLift: () => {} });
    act(() => pointer(t.row, 'pointerdown', 100, { ...touch, y: 30 }));
    mock.timers.tick(450);
    assert.equal(t.heard.lift.length, 1);
    assert.equal(t.heard.long.length, 0);
    act(() => pointer(t.row, 'pointermove', 109, { ...touch, y: 30 }));
    act(() => pointer(t.row, 'pointerup', 140, { ...touch, y: 30 }));
    assert.equal(t.heard.long.length, 0, 'it was carried');
    mock.timers.tick(100);

    act(() => pointer(t.row, 'pointerdown', 100, { ...touch, y: 30 }));
    mock.timers.tick(450);
    act(() => pointer(t.row, 'pointermove', 104, { ...touch, y: 30 }));
    act(() => pointer(t.row, 'pointerup', 104, { ...touch, y: 30 }));
    assert.equal(t.heard.lift.length, 2);
    assert.equal(t.heard.long.length, 1);
    assert.deepEqual([t.heard.long[0]!.x, t.heard.long[0]!.y], [100, 30]);
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('a long press and a drag of the same element: a hold carried by usePointerDrag with afterHold, one meaning at each moment', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const heard = { long: 0, lift: 0, start: 0, move: [] as DragAt[], end: [] as boolean[] };
    function Row() {
      const press = useLongPress(() => void (heard.long += 1), { onLift: () => void (heard.lift += 1) });
      const drag = usePointerDrag<HTMLDivElement>({
        afterHold: true,
        onStart: () => void (heard.start += 1),
        onMove: (at) => void heard.move.push(at),
        onEnd: (_, moved) => void heard.end.push(moved),
      });
      return createElement('div', { ref: drag.ref, 'data-part': 'row', style: { touchAction: 'pan-y', userSelect: 'none' }, ...press.handlers });
    }
    const host = dom.document.createElement('div');
    dom.document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(createElement(Row)));
    const row = host.querySelector('[data-part="row"]') as HTMLElement;

    // Travel before the lift: the browser's scroll; no drag, no hold.
    act(() => pointer(row, 'pointerdown', 100, touch));
    act(() => pointer(row, 'pointermove', 130, touch));
    mock.timers.tick(500);
    act(() => pointer(row, 'pointerup', 130, touch));
    assert.deepEqual([heard.start, heard.lift, heard.long], [0, 0, 0]);
    mock.timers.tick(100);

    // Held, then carried: the drag starts once the hold says carry, and the menu never opens.
    act(() => pointer(row, 'pointerdown', 100, touch));
    act(() => pointer(row, 'pointermove', 104, touch));
    assert.equal(heard.start, 0, 'not before the lift, even past nothing');
    mock.timers.tick(450);
    assert.equal(heard.lift, 1);
    act(() => pointer(row, 'pointermove', 107, touch));
    assert.equal(heard.start, 0, 'lifted, not yet carried');
    act(() => pointer(row, 'pointermove', 120, touch));
    assert.equal(heard.start, 1, 'the carry starts the drag');
    await act(async () => {
      pointer(row, 'pointermove', 160, touch);
      await new Promise((done) => dom.requestAnimationFrame(() => done(undefined)));
    });
    act(() => pointer(row, 'pointerup', 160, touch));
    assert.deepEqual(heard.end, [true]);
    assert.equal(heard.move.at(-1)!.dx, 60, 'measured from the press');
    assert.equal(heard.long, 0);
    mock.timers.tick(100);

    // Held and released still: the menu, and the drag ends as a click.
    act(() => pointer(row, 'pointerdown', 100, touch));
    mock.timers.tick(450);
    act(() => pointer(row, 'pointerup', 102, touch));
    assert.equal(heard.long, 1);
    assert.equal(heard.start, 1);
    assert.deepEqual(heard.end, [true, false]);
    mock.timers.tick(100);

    // A mouse drags at once; its held press opens nothing.
    act(() => pointer(row, 'pointerdown', 100));
    act(() => pointer(row, 'pointermove', 110));
    assert.equal(heard.start, 2);
    act(() => pointer(row, 'pointerup', 110));

    act(() => root.unmount());
    host.remove();
  } finally {
    mock.timers.reset();
  }
});

test('a drag that has started stops a long press of the same pointer from firing', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let long = 0;
    function Row() {
      const press = useLongPress(() => void (long += 1), { pointers: ['mouse', 'pen', 'touch'] });
      const drag = usePointerDrag<HTMLDivElement>({ onMove: () => {} });
      return createElement('div', { ref: drag.ref, 'data-part': 'row', style: { touchAction: 'none', userSelect: 'none' }, ...press.handlers });
    }
    const host = dom.document.createElement('div');
    dom.document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(createElement(Row)));
    const row = host.querySelector('[data-part="row"]') as HTMLElement;
    act(() => pointer(row, 'pointerdown', 100, { pointerType: 'pen' }));
    act(() => pointer(row, 'pointermove', 105, { pointerType: 'pen' }));
    mock.timers.tick(1000);
    act(() => pointer(row, 'pointerup', 105, { pointerType: 'pen' }));
    assert.equal(long, 0, 'a pen that dragged 5 px and held still was dragging');
    act(() => root.unmount());
    host.remove();
  } finally {
    mock.timers.reset();
  }
});

test('unmounting mid-hold or after a lift leaves no listener and calls nothing; no render per move', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const watch = watchWindowListeners();
  try {
    const t = mount({ onLift: () => {} });
    const renders = t.heard.renders;
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    for (let x = 101; x < 106; x += 1) act(() => pointer(t.row, 'pointermove', x, touch));
    mock.timers.tick(450);
    assert.equal(t.heard.lift.length, 1);
    assert.ok(watch.live() > 0, 'a lifted hold listens on the window until the release');
    t.unmount();
    assert.equal(watch.live(), 0);
    mock.timers.tick(1000);
    assert.equal(t.heard.long.length, 0);
    assert.equal(t.heard.renders, renders, 'the hook never rendered');

    const u = mount();
    act(() => pointer(u.row, 'pointerdown', 100, touch));
    u.unmount();
    mock.timers.tick(1000);
    assert.equal(u.heard.long.length, 0);
    assert.equal(watch.live(), 0);
  } finally {
    watch.stop();
    mock.timers.reset();
  }
  await frame();
});

test('disabled: nothing, and the right click is left to the browser', () => {
  const t = mount({ disabled: true });
  let event: MouseEvent | undefined;
  act(() => void (event = contextMenu(t.row)));
  assert.equal(event!.defaultPrevented, false);
  assert.equal(t.heard.long.length, 0);
  t.unmount();
});

test('a second finger gives up a hold still being timed and starts none of its own', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount();
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    mock.timers.tick(200);
    act(() => pointer(t.row, 'pointerdown', 200, { ...touch, pointerId: 2 }));
    mock.timers.tick(1000);
    assert.equal(t.heard.long.length, 0);
    act(() => {
      pointer(t.row, 'pointerup', 100, touch);
      pointer(t.row, 'pointerup', 200, { ...touch, pointerId: 2 });
    });
    // A finger that moved away, then a second that lands and holds still: still two fingers, no hold.
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    act(() => pointer(t.row, 'pointermove', 140, touch));
    act(() => pointer(t.row, 'pointerdown', 200, { ...touch, pointerId: 2 }));
    mock.timers.tick(1000);
    assert.equal(t.heard.long.length, 0);
    act(() => {
      pointer(t.row, 'pointerup', 140, touch);
      pointer(t.row, 'pointerup', 200, { ...touch, pointerId: 2 });
    });
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    mock.timers.tick(450);
    assert.equal(t.heard.long.length, 1, 'the next press is timed again');
    act(() => pointer(t.row, 'pointerup', 100, touch));
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('with onLift, the carry is not a scroll: a non-passive touchmove listener prevents the move only from the lift to the release', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const added: AddEventListenerOptions[] = [];
  const add = dom.addEventListener;
  dom.addEventListener = function (this: Window, ...args: Parameters<Window['addEventListener']>) {
    if (args[0] === 'touchmove') added.push(args[2] as AddEventListenerOptions);
    return add.apply(this, args);
  } as Window['addEventListener'];
  const watch = watchWindowListeners();
  try {
    const t = mount({ onLift: () => {} });
    const touchmove = () => {
      const event = new dom.Event('touchmove', { bubbles: true, cancelable: true });
      t.row.dispatchEvent(event);
      return event.defaultPrevented;
    };
    act(() => pointer(t.row, 'pointerdown', 100, touch));
    assert.equal(touchmove(), false, 'before the lift a swipe is the list’s scroll');
    assert.equal(added.length, 0);
    mock.timers.tick(450);
    assert.equal(added.length, 1);
    assert.equal(added[0]!.passive, false);
    assert.equal(touchmove(), true, 'lifted: the carry does not scroll');
    act(() => pointer(t.row, 'pointermove', 130, touch));
    act(() => pointer(t.row, 'pointerup', 130, touch));
    assert.equal(touchmove(), false, 'released: the next swipe scrolls');
    mock.timers.tick(100);
    assert.equal(watch.live(), 0, 'nothing left on the window');
    t.unmount();
  } finally {
    watch.stop();
    dom.addEventListener = add;
    mock.timers.reset();
  }
});

test('with onLift, a pen that drags a few pixels after the lift is a carry: the drag ends moved and no menu opens', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const heard = { long: 0, lift: 0, end: [] as boolean[] };
    function Row() {
      const press = useLongPress(() => void (heard.long += 1), { onLift: () => void (heard.lift += 1) });
      const drag = usePointerDrag<HTMLDivElement>({ afterHold: true, onMove: () => {}, onEnd: (_, moved) => void heard.end.push(moved) });
      return createElement('div', { ref: drag.ref, 'data-part': 'row', style: { touchAction: 'pan-y', userSelect: 'none' }, ...press.handlers });
    }
    const host = dom.document.createElement('div');
    dom.document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(createElement(Row)));
    const row = host.querySelector('[data-part="row"]') as HTMLElement;
    const pen = { pointerType: 'pen' } as const;
    act(() => pointer(row, 'pointerdown', 100, pen));
    mock.timers.tick(450);
    assert.equal(heard.lift, 1);
    act(() => pointer(row, 'pointermove', 105, pen));
    act(() => pointer(row, 'pointerup', 105, pen));
    assert.deepEqual(heard.end, [true]);
    assert.equal(heard.long, 0, 'a drag started: no menu');
    act(() => root.unmount());
    host.remove();
  } finally {
    mock.timers.reset();
  }
});

test('accept: a hold it refuses is let go by: no onLong, not marked answered, the click after the lift is not swallowed', async () => {
  const { wasAnswered } = await import('./hold.ts');
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let accepting = false;
    const t = mount({ accept: () => accepting });
    act(() => pointer(t.row, 'pointerdown', 100, { ...touch, pointerId: 61 }));
    mock.timers.tick(450);
    assert.equal(t.heard.long.length, 0, 'refused');
    assert.equal(wasAnswered(61), false, 'left for what is round it');
    act(() => pointer(t.row, 'pointerup', 100, { ...touch, pointerId: 61 }));
    act(() => click(t.row));
    assert.equal(t.heard.clicks, 1, 'its click is a click');
    // A contextmenu that comes before the timer, for a hold it refuses, is not prevented.
    act(() => pointer(t.row, 'pointerdown', 100, { ...touch, pointerId: 62 }));
    const early = contextMenu(t.row, 100, 10);
    assert.equal(early.defaultPrevented, false);
    assert.equal(t.heard.long.length, 0);
    act(() => pointer(t.row, 'pointerup', 100, { ...touch, pointerId: 62 }));
    accepting = true;
    act(() => pointer(t.row, 'pointerdown', 100, { ...touch, pointerId: 63 }));
    mock.timers.tick(450);
    assert.equal(t.heard.long.length, 1, 'accepted');
    assert.equal(wasAnswered(63), true);
    act(() => pointer(t.row, 'pointerup', 100, { ...touch, pointerId: 63 }));
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('yieldInside: a hold a part inside answered first is that part’s alone', async () => {
  const { markAnswered } = await import('./hold.ts');
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount({ yieldInside: true });
    act(() => pointer(t.row, 'pointerdown', 100, { ...touch, pointerId: 64 }));
    markAnswered(64);
    mock.timers.tick(450);
    assert.equal(t.heard.long.length, 0, 'the part inside answered');
    act(() => pointer(t.row, 'pointerup', 100, { ...touch, pointerId: 64 }));
    act(() => pointer(t.row, 'pointerdown', 100, { ...touch, pointerId: 65 }));
    mock.timers.tick(450);
    assert.equal(t.heard.long.length, 1, 'nothing inside answered: its own');
    act(() => pointer(t.row, 'pointerup', 100, { ...touch, pointerId: 65 }));
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});
