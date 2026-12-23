// Handle and Frame, rendered by React 19 over a small DOM: a handle's drag in shares of the picture at any scale and
// zoom, one commit, Esc and a second finger, the arrows, a bar's axis, the edge ring, its name and value, touch, its
// menu; the frame's view (placement, pinch, keys), its presses, its states, and nothing left listening.
import { dom, drawAt, frame, implicitCapture, key, pointer, wheel } from './dom.test-helper.ts';
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { contrast, over, parseColour } from '../../scripts/styles/colour.ts';
import { Frame, type FrameProps } from './frame.ts';
import type { Mods, View } from './frame-view.ts';
import { Handle, type HandleProps } from './handle.ts';
import { cleanup, mountTree, sizeAll, wait } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import type { Commit } from './types.ts';

type Place = { x: number; y: number };
type Heard = { press: Mods[]; inputs: Place[]; commits: Commit<Place>[]; cancels: Place[]; removed: number };

let unsize: (() => void) | null = null;
afterEach(() => {
  cleanup();
  unsize?.();
  unsize = null;
});

/** A frame 400 × 200 (its laid-out size) with one handle the test keeps the place of. */
function setup(more: Partial<HandleProps> = {}, frameMore: Partial<FrameProps> = {}, extra?: ReactNode) {
  unsize = sizeAll('pu-frame__picture', 400, 200);
  const heard: Heard = { press: [], inputs: [], commits: [], cancels: [], removed: 0 };
  function Probe() {
    const [at, setAt] = useState<Place>({ x: more.x ?? 0.5, y: more.y ?? 0.5 });
    return h(
      Frame,
      { title: 'Glow', ...frameMore },
      h(Handle, {
        kind: 'point',
        label: 'Glow',
        value: `across ${at.x.toFixed(2)}, down ${at.y.toFixed(2)}`,
        onPress: (m: Mods) => void heard.press.push(m),
        onInput: (p: Place) => {
          heard.inputs.push(p);
          setAt(p);
        },
        onCommit: (c: Commit<Place>) => {
          heard.commits.push(c);
          setAt(c.value);
        },
        onCancel: (from: Place) => {
          heard.cancels.push(from);
          setAt(from);
        },
        onRemove: () => void (heard.removed += 1),
        ...more,
        x: at.x,
        y: at.y,
      }),
      extra,
    );
  }
  const t = mountTree(h(Probe));
  const button = t.q<HTMLButtonElement>('.pu-handle');
  return { ...t, heard, button };
}

async function drag(el: Element, from: Place, moves: readonly Place[], more: { pointerType?: string; release?: boolean; target?: Element } = {}) {
  const target = more.target ?? el;
  const pointerType = more.pointerType ?? 'mouse';
  await act(async () => pointer(target, 'pointerdown', from.x, { y: from.y, pointerType }));
  for (const p of moves)
    await act(async () => {
      pointer(target, 'pointermove', p.x, { y: p.y, pointerType });
      await frame();
    });
  if (more.release !== false) await act(async () => pointer(target, 'pointerup', moves.at(-1)?.x ?? from.x, { y: moves.at(-1)?.y ?? from.y, pointerType }));
}

test('a drag of 50 px on a frame drawn at scale 0.5 moves the place 100 of its own pixels, in shares; one commit', async () => {
  const t = setup({ action: 'Move the glow' });
  drawAt(t.button, 0.5, 20, 20);
  await drag(t.button, { x: 5, y: 5 }, [{ x: 15, y: 5 }, { x: 35, y: 5 }, { x: 55, y: 5 }]);
  assert.ok(t.heard.inputs.length >= 3, `${t.heard.inputs.length} inputs`);
  assert.equal(t.heard.commits.length, 1);
  const c = t.heard.commits[0]!;
  assert.deepEqual([c.value, c.from, c.label], [{ x: 0.75, y: 0.5 }, { x: 0.5, y: 0.5 }, 'Move the glow']);
  assert.match(c.gesture, /^drag:\d+$/);
  assert.deepEqual(t.heard.press.length, 1);
  assert.equal(t.button.style.left, '75%', 'placed where the consumer put it');
});

test('Esc during a drag cancels it: the place goes back and nothing is committed', async () => {
  const t = setup();
  await drag(t.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 10 }], { release: false });
  await act(async () => key(t.button, 'keydown', 'Escape'));
  await act(async () => pointer(t.button, 'pointerup', 50, { y: 10 }));
  assert.deepEqual(t.heard.cancels, [{ x: 0.5, y: 0.5 }]);
  assert.equal(t.heard.commits.length, 0);
});

test('a drag that ends where it began commits nothing', async () => {
  const t = setup();
  await drag(t.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 10, y: 10 }]);
  assert.ok(t.heard.inputs.length >= 1);
  assert.equal(t.heard.commits.length, 0);
});

test('the arrows: 0.01, ⇧ 0.1, ⌥ 0.001, a commit each press; a held arrow commits once on key up', async () => {
  const t = setup();
  await act(async () => {
    key(t.button, 'keydown', 'ArrowRight');
    key(t.button, 'keyup', 'ArrowRight');
  });
  await act(async () => {
    key(t.button, 'keydown', 'ArrowDown', { shiftKey: true });
    key(t.button, 'keyup', 'ArrowDown', { shiftKey: true });
  });
  await act(async () => {
    key(t.button, 'keydown', 'ArrowLeft', { altKey: true });
    key(t.button, 'keyup', 'ArrowLeft', { altKey: true });
  });
  assert.deepEqual(t.heard.commits.map((c) => c.value), [{ x: 0.51, y: 0.5 }, { x: 0.51, y: 0.6 }, { x: 0.509, y: 0.6 }]);
  assert.ok(t.heard.commits.every((c) => /^key:\d+$/.test(c.gesture)));
  await act(async () => {
    for (let i = 0; i < 5; i += 1) key(t.button, 'keydown', 'ArrowUp', { repeat: i > 0 });
  });
  assert.equal(t.heard.commits.length, 3, 'nothing committed while it is held');
  await act(async () => key(t.button, 'keyup', 'ArrowUp'));
  assert.equal(t.heard.commits.length, 4);
  assert.deepEqual(t.heard.commits[3]!.value, { x: 0.509, y: 0.55 });
});

test('a bar moves only along its axis, by the pointer and by the arrows', async () => {
  const t = setup({ kind: 'bar' });
  assert.equal(t.button.getAttribute('data-axis'), 'x');
  await drag(t.button, { x: 10, y: 10 }, [{ x: 30, y: 40 }, { x: 50, y: 70 }]);
  assert.deepEqual(t.heard.commits[0]!.value, { x: 0.6, y: 0.5 });
  await act(async () => {
    key(t.button, 'keydown', 'ArrowDown');
    key(t.button, 'keyup', 'ArrowDown');
  });
  assert.equal(t.heard.commits.length, 1, 'the other axis is ignored');
});

test('a place outside the picture is drawn at its edge as a ring, and dragged from there without a jump', async () => {
  const t = setup({ x: 1.3, y: 0.5 });
  assert.ok(t.button.hasAttribute('data-edge'));
  assert.equal(t.button.style.left, '100%');
  await drag(t.button, { x: 10, y: 10 }, [{ x: 14, y: 10 }, { x: 30, y: 10 }]);
  // The first input is the true place moved by the pointer's travel: from 1.3, never from the edge (1).
  assert.ok(Math.abs(t.heard.inputs[0]!.x - (1.3 + 4 / 400)) < 1e-9, String(t.heard.inputs[0]!.x));
  assert.ok(Math.abs(t.heard.commits[0]!.value.x - 1.35) < 1e-9);
});

test('a slider of two values, named by its label and value; chosen is said, never pressed', () => {
  const t = setup({ selected: true, x: 0.62, y: 0.4 });
  assert.equal(t.button.getAttribute('role'), 'slider');
  assert.equal(t.button.getAttribute('aria-roledescription'), 'handle');
  assert.equal(t.button.getAttribute('aria-label'), 'Glow, across 0.62, down 0.40');
  assert.equal(t.button.getAttribute('aria-valuetext'), 'across 0.62, down 0.40');
  assert.equal(t.button.getAttribute('aria-valuenow'), '0.62');
  assert.equal(t.button.getAttribute('aria-pressed'), null);
  assert.equal(t.button.getAttribute('aria-description'), 'Chosen');
  assert.ok(t.button.hasAttribute('data-chosen'));
});

test('under a finger: a drag on a child of the handle is many inputs and one commit (the child’s lost capture is a hand-over)', async () => {
  const t = setup({ selected: true });
  const mark = t.q('.pu-handle__mark');
  implicitCapture(t.button, mark);
  await drag(t.button, { x: 100, y: 10 }, [{ x: 110, y: 10 }, { x: 120, y: 10 }, { x: 130, y: 10 }, { x: 140, y: 10 }], { pointerType: 'touch', target: mark });
  assert.equal(t.heard.cancels.length, 0);
  assert.ok(t.heard.inputs.length >= 3, `${t.heard.inputs.length}`);
  assert.equal(t.heard.commits.length, 1);
});

test('under a finger a handle not yet chosen does not move: the tap chooses first', async () => {
  const t = setup({ selected: false });
  await drag(t.button, { x: 100, y: 10 }, [{ x: 120, y: 10 }, { x: 140, y: 10 }], { pointerType: 'touch' });
  assert.equal(t.heard.press.length, 1, 'the press is heard (it chooses)');
  assert.equal(t.heard.inputs.length, 0);
  assert.equal(t.heard.commits.length, 0);
});

test('under a finger the tap-first rule reads whether it was chosen before the press, though the press chooses it', async () => {
  let chosen = false;
  const t = setup({ selected: false, onPress: () => void (chosen = true) });
  // The consumer chooses it at the press and draws it chosen at once; the drag of that same press still does not move it.
  function rerender() {
    t.button.setAttribute('data-chosen', '');
  }
  await act(async () => pointer(t.button, 'pointerdown', 100, { y: 10, pointerType: 'touch' }));
  rerender();
  for (const x of [120, 140]) await act(async () => (pointer(t.button, 'pointermove', x, { y: 10, pointerType: 'touch' }), await frame()));
  await act(async () => pointer(t.button, 'pointerup', 140, { y: 10, pointerType: 'touch' }));
  assert.ok(chosen);
  assert.equal(t.heard.inputs.length, 0);
});

test('two fingers on the picture are the view’s: a finger that lands second on a handle never starts its drag', async () => {
  const t = setup({ selected: true });
  const picture = t.q('.pu-frame__picture');
  await act(async () => pointer(picture, 'pointerdown', 60, { y: 40, pointerType: 'touch', pointerId: 1 }));
  await act(async () => pointer(t.button, 'pointerdown', 200, { y: 100, pointerType: 'touch', pointerId: 2 }));
  for (const x of [220, 240, 260]) await act(async () => (pointer(t.button, 'pointermove', x, { y: 100, pointerType: 'touch', pointerId: 2 }), await frame()));
  await act(async () => {
    pointer(t.button, 'pointerup', 260, { y: 100, pointerType: 'touch', pointerId: 2 });
    pointer(picture, 'pointerup', 60, { y: 40, pointerType: 'touch', pointerId: 1 });
  });
  assert.equal(t.heard.inputs.length, 0);
  assert.equal(t.heard.commits.length, 0);
});

test('a second finger during a drag cancels it and puts it back', async () => {
  const t = setup({ selected: true });
  await drag(t.button, { x: 100, y: 10 }, [{ x: 120, y: 10 }, { x: 140, y: 10 }], { pointerType: 'touch', release: false });
  await act(async () => pointer(t.button, 'pointerdown', 200, { y: 50, pointerType: 'touch', pointerId: 2 }));
  assert.deepEqual(t.heard.cancels, [{ x: 0.5, y: 0.5 }]);
  await act(async () => pointer(t.button, 'pointerup', 50, { y: 10, pointerType: 'touch' }));
  assert.equal(t.heard.commits.length, 0);
});

test('a path’s point: ⌫ removes it; its menu by a right click and by ⇧ F10, never the browser’s', async () => {
  const t = setup({ kind: 'path', menu: [{ id: 'remove', label: 'Remove the point', onSelect() {} }] });
  await act(async () => key(t.button, 'keydown', 'Backspace'));
  assert.equal(t.heard.removed, 1);
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 20, clientY: 20 });
  await act(async () => void t.button.dispatchEvent(event));
  assert.ok(event.defaultPrevented);
  const menu = () => dom.document.querySelector('[role="menu"]');
  assert.ok(menu(), 'opened by a right click');
  await act(async () => key(menu()!, 'keydown', 'Escape'));
  await act(async () => key(t.button, 'keydown', 'F10', { shiftKey: true }));
  assert.ok(menu(), 'opened by ⇧ F10');
  assert.equal(menu()!.getAttribute('aria-label'), 'Glow menu');
});

test('a disabled control draws no handles; a disabled handle stays at 40% with its reason, and does not move', async () => {
  const off = setup({}, { disabled: 'Locked by the layout' });
  assert.equal(off.q('.pu-handle'), null);
  assert.equal(off.q('.pu-frame__reason').textContent, 'Locked by the layout');
  assert.ok(off.q('.pu-frame').hasAttribute('data-disabled'));
  off.unmount();
  unsize?.();
  const one = setup({ disabled: 'Held' });
  assert.equal(one.button.getAttribute('aria-disabled'), 'true');
  await drag(one.button, { x: 10, y: 10 }, [{ x: 50, y: 10 }]);
  await act(async () => key(one.button, 'keydown', 'ArrowRight'));
  assert.equal(one.heard.inputs.length, 0);
});

test('contrast: the white mark with its dark ring reads at 3 : 1 or more on white, black and a mid grey', () => {
  const dark = parseColour('rgb(0 0 0 / 0.55)');
  const white = parseColour('#ffffff');
  for (const ground of ['#ffffff', '#000000', '#808080', '#5b45e0', '#ffd24a']) {
    const g = parseColour(ground);
    const ring = over(dark, g);
    // The mark is told from the picture by its face or by its ring, whichever stands out more.
    const best = Math.max(contrast(white, g), contrast(ring, g), contrast(white, ring));
    assert.ok(best >= 3, `${ground}: ${best.toFixed(2)}`);
  }
  assert.ok(contrast(over(dark, white), white) > 4.7, 'the dark ring on white');
});

/** The listeners added to the window and the document from now on and not yet taken off, by identity. */
function watchListeners(): { live(): number; stop(): void } {
  const held = new Set<string>();
  const ids = new WeakMap<object, number>();
  let next = 0;
  const idOf = (f: unknown) => {
    if (!f || typeof f !== 'object' && typeof f !== 'function') return 0;
    if (!ids.has(f as object)) ids.set(f as object, (next += 1));
    return ids.get(f as object)!;
  };
  const targets = [dom, dom.document] as unknown as EventTarget[];
  const kept = targets.map((target) => ({ target, add: target.addEventListener, remove: target.removeEventListener }));
  kept.forEach(({ target, add, remove }, n) => {
    const capture = (o: unknown) => (typeof o === 'boolean' ? o : Boolean((o as { capture?: boolean } | undefined)?.capture));
    target.addEventListener = function (this: EventTarget, type: string, f: unknown, o?: unknown) {
      held.add(`${n} ${type} ${idOf(f)} ${capture(o)}`);
      return add.call(this, type, f as EventListener, o as AddEventListenerOptions);
    } as EventTarget['addEventListener'];
    target.removeEventListener = function (this: EventTarget, type: string, f: unknown, o?: unknown) {
      held.delete(`${n} ${type} ${idOf(f)} ${capture(o)}`);
      return remove.call(this, type, f as EventListener, o as EventListenerOptions);
    } as EventTarget['removeEventListener'];
  });
  return {
    live: () => held.size,
    stop: () => kept.forEach(({ target, add, remove }) => Object.assign(target, { addEventListener: add, removeEventListener: remove })),
  };
}

test('no listener stays on the window or the document after a drag, an arrow and a menu', async () => {
  const watch = watchListeners();
  try {
    const t = setup({ menu: [{ id: 'x', label: 'Something', onSelect() {} }] });
    await drag(t.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }]);
    await act(async () => key(t.button, 'keydown', 'F10', { shiftKey: true }));
    await act(async () => key(dom.document.querySelector('[role="menu"]')!, 'keydown', 'Escape'));
    await wait(450);
    t.unmount();
    assert.equal(watch.live(), 0);
  } finally {
    watch.stop();
  }
});

// ---------------------------------------------------------------------------------------------------- the Frame

test('the frame: a group named by its title; the picture in its well; data-surface; the foot', () => {
  const t = setup({}, { foot: h('div', { className: 'foot-row' }, 'Across') });
  const root = t.q('.pu-frame');
  assert.equal(root.getAttribute('role'), 'group');
  assert.equal(dom.document.getElementById(root.getAttribute('aria-labelledby')!)!.textContent, 'Glow');
  assert.ok(t.q('.pu-frame__picture').hasAttribute('data-surface'));
  assert.equal(t.q('.pu-frame__foot').textContent, 'Across');
  // ⇥ order: the handles as given, then the foot's controls (document order).
  const order = [...root.querySelectorAll('.pu-handle, .foot-row')];
  assert.ok(order[0]!.classList.contains('pu-handle') && order.at(-1)!.classList.contains('foot-row'));
});

test('zoomed to 3 about a point, a handle stays on its spot of the picture within 0.5 px', () => {
  const view: View = { zoom: 3, x: 0.55, y: 0.45 };
  const t = setup({ x: 0.6, y: 0.4 }, { view });
  assert.ok(t.q('.pu-frame').hasAttribute('data-zoomed'));
  const px = (parseFloat(t.button.style.left) / 100) * 400;
  const py = (parseFloat(t.button.style.top) / 100) * 200;
  assert.ok(Math.abs(px - ((0.6 - 0.55) * 3 + 0.5) * 400) < 0.5, String(px));
  assert.ok(Math.abs(py - ((0.4 - 0.45) * 3 + 0.5) * 200) < 0.5, String(py));
  // The picture is drawn through the same view: the place under the handle lands at the same pixel.
  const transform = t.q('.pu-frame__view').style.transform;
  assert.match(transform, /scale\(3\)/);
});

test('a drag on a zoomed frame moves by the view: 40 px at zoom 2 is 40 ÷ (400 × 2) of the picture', async () => {
  const t = setup({ x: 0.5, y: 0.5 }, { view: { zoom: 2, x: 0.5, y: 0.5 } });
  await drag(t.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 10 }]);
  assert.deepEqual(t.heard.commits[0]!.value, { x: 0.55, y: 0.5 });
});

test('a pinch (a wheel with Control) zooms about the pointer, keeps the page’s zoom, and tells onView once at its end', async () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const views: View[] = [];
  const t = setup({}, { onView: (v) => void views.push(v) });
  const picture = t.q('.pu-frame__picture');
  for (let i = 0; i < 5; i += 1) {
    const event = await act(async () => wheel(picture, { ctrlKey: true, deltaY: -20, x: 100, y: 50 }));
    void event;
  }
  const last = wheel(picture, { ctrlKey: true, deltaY: -20, x: 100, y: 50 });
  assert.ok(last.defaultPrevented, 'the page does not zoom');
  assert.equal(views.length, 0, 'nothing while it goes on');
  await wait(260);
  assert.equal(views.length, 1);
  assert.ok(views[0]!.zoom > 1.5 && views[0]!.x < 0.5, JSON.stringify(views[0]));
  // ⇧ 1 fits.
  await act(async () => void picture.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '!', code: 'Digit1', shiftKey: true })));
  assert.deepEqual(views.at(-1), { zoom: 1, x: 0.5, y: 0.5 });
  // ⌘ + zooms about the middle; ⌘ − back out.
  await act(async () => void picture.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '=', metaKey: true })));
  assert.deepEqual(views.at(-1), { zoom: 1.25, x: 0.5, y: 0.5 });
  await act(async () => void picture.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '-', metaKey: true })));
  assert.deepEqual(views.at(-1), { zoom: 1, x: 0.5, y: 0.5 });
});

test('a press and a double press on the empty picture are told in shares; a right click there opens its menu', async () => {
  const told: string[] = [];
  const t = setup({}, { onPicture: (at, how) => void told.push(`${how} ${at.x.toFixed(2)} ${at.y.toFixed(2)}`), menu: [{ id: 'fit', label: 'Fit the view', onSelect() {} }] });
  const picture = t.q('.pu-frame__picture');
  await act(async () => {
    pointer(picture, 'pointerdown', 100, { y: 50 });
    pointer(picture, 'pointerup', 100, { y: 50 });
  });
  await act(async () => void picture.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: 300, clientY: 150 })));
  assert.deepEqual(told, ['press 0.25 0.25', 'double 0.75 0.75']);
  // A press on a handle is not the picture's.
  await act(async () => {
    pointer(t.button, 'pointerdown', 200, { y: 100 });
    pointer(t.button, 'pointerup', 200, { y: 100 });
  });
  assert.equal(told.length, 2);
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 40 });
  await act(async () => void picture.dispatchEvent(event));
  assert.ok(event.defaultPrevented);
  assert.equal(dom.document.querySelector('[role="menu"] [role="menuitem"]')?.textContent, 'Fit the view');
});

test('Esc on a handle (no drag) leaves the picture: focus goes to the picture itself', async () => {
  const t = setup();
  await act(async () => t.button.focus());
  await act(async () => key(t.button, 'keydown', 'Escape'));
  same(dom.document.activeElement, t.q('.pu-frame__picture'));
});

test('loading: the well breathes (data-loading, aria-busy); the handles still work', async () => {
  const t = setup({}, { loading: true });
  assert.ok(t.q('.pu-frame').hasAttribute('data-loading'));
  assert.equal(t.q('.pu-frame').getAttribute('aria-busy'), 'true');
  await drag(t.button, { x: 10, y: 10 }, [{ x: 50, y: 10 }]);
  assert.equal(t.heard.commits.length, 1);
});

test('a zoomed view pans by the wheel until its edge; there the wheel is the page’s again, the way the view cannot go', async () => {
  const views: View[] = [];
  const t = setup({}, { view: { zoom: 3, x: 0.5, y: 5 / 6 }, onView: (v) => void views.push(v) });
  const picture = t.q('.pu-frame__picture');
  // At the bottom edge: the wheel down cannot pan, so the page scrolls; up still pans.
  const down = wheel(picture, { deltaY: 60, x: 100, y: 50 });
  assert.equal(down.defaultPrevented, false, 'down at the bottom edge: the page’s');
  const up = wheel(picture, { deltaY: -60, x: 100, y: 50 });
  assert.equal(up.defaultPrevented, true, 'up: the view’s');
  await wait(260);
  assert.equal(views.length, 1);
  assert.ok(views[0]!.y < 5 / 6);
  // (Sideways at an edge the trackpad still keeps the swipe, so it is never the browser's Back.)
});

test('a tag: drawn beside the mark at the corner asked (the upper right by default), seen only, taking no press', () => {
  const t = setup({ tag: '7' });
  const tag = t.q('.pu-handle .pu-handle__tag');
  assert.equal(tag.textContent, '7');
  assert.equal(tag.getAttribute('data-at'), 'top-right');
  assert.equal(tag.getAttribute('aria-hidden'), 'true');
  assert.equal(t.q('.pu-handle').getAttribute('aria-label')?.includes('7'), false, 'its name is the handle’s own');
  t.unmount();
  unsize?.();
  const u = setup({ tag: '2', tagAt: 'bottom-left' });
  assert.equal(u.q('.pu-handle__tag').getAttribute('data-at'), 'bottom-left');
  u.unmount();
  unsize?.();
  const none = setup();
  assert.ok(none.host.querySelector('.pu-handle__tag') === null, 'no tag, nothing drawn');
});

test('a tag’s look: a plate of the rings’ dark laid twice, clear of the chosen ring and the halo, in forced colours as it was', () => {
  const css = readFileSync(new URL('../styles/components/handle.css', import.meta.url), 'utf8');
  const rule = /\.pu-handle__tag \{([^}]*)\}/.exec(css)![1]!;
  // Its near corner: three quarters of the chosen ring's reach (the mark's radius, the ring and the halo) each way.
  const reach = '50% \\+ \\(var\\(--pu-handle-size\\) \\* var\\(--pu-handle-grow\\) \\/ 2 \\+ var\\(--pu-handle-chosen\\) \\+ var\\(--pu-handle-halo-width\\)\\) \\* 0\\.75 \\+ 1px';
  assert.match(rule, new RegExp(`bottom: calc\\(${reach}\\);\\s*left: calc\\(${reach}\\);`));
  assert.match(rule, /background: linear-gradient\(var\(--pu-handle-dark\) 0 0\), var\(--pu-handle-dark\);/);
  assert.match(rule, /pointer-events: none;/);
  assert.match(css, new RegExp(`\\.pu-handle__tag\\[data-at="top-left"\\],\\s*\\.pu-handle__tag\\[data-at="bottom-left"\\] \\{\\s*right: calc\\(${reach}\\);\\s*left: auto;`));
  assert.match(css, new RegExp(`\\.pu-handle__tag\\[data-at="bottom-right"\\],\\s*\\.pu-handle__tag\\[data-at="bottom-left"\\] \\{\\s*top: calc\\(${reach}\\);\\s*bottom: auto;`));
  assert.match(css, /@media \(forced-colors: active\) \{[\s\S]*\.pu-handle__tag \{\s*forced-color-adjust: none;[^}]*background: Canvas;\s*color: CanvasText;/);
});

test('Esc during a held arrow stays with the handle: the frame does not take the focus to the picture', async () => {
  const t = setup();
  await act(async () => t.button.focus());
  await act(async () => key(t.button, 'keydown', 'ArrowRight'));
  await act(async () => key(t.button, 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(t.button, 'keydown', 'Escape'));
  same(dom.document.activeElement, t.button);
  assert.deepEqual([t.heard.commits.length, t.heard.cancels.length], [0, 1]);
  await act(async () => key(t.button, 'keyup', 'ArrowRight'));
  assert.equal(t.heard.commits.length, 0, 'the release after Esc does nothing');
});

test('a held arrow ends as its own step when a drag of the handle begins; Esc after the drag takes nothing back', async () => {
  const t = setup();
  await act(async () => key(t.button, 'keydown', 'ArrowRight'));
  await act(async () => key(t.button, 'keydown', 'ArrowRight', { repeat: true }));
  await drag(t.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 10 }]);
  assert.deepEqual(
    t.heard.commits.map((c) => [c.from.x, c.value.x]),
    [
      [0.5, 0.52],
      [0.52, 0.62],
    ],
    'the keys, then the drag from where they left it',
  );
  await act(async () => key(t.button, 'keydown', 'Escape'));
  await act(async () => key(t.button, 'keyup', 'ArrowRight'));
  assert.deepEqual([t.heard.commits.length, t.heard.cancels.length], [2, 0]);
});
