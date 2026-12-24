// EaseRow, rendered by React 19 over a small DOM: the bend by a drag (inputs, one commit, Esc), the press that opens
// the library (its own popover with the pad over the library, a sheet under a finger, or the consumer's dock), the
// keys' steps (one commit a press, a held key one on key up), its menu and copy as CSS, a finger's drag through the
// picture's own child, no render per move, no listener at rest, and nothing left behind.
import { dom, drawAt, frame, implicitCapture, key, pointer } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, useState } from 'react';
import { bezierOf, easeAt } from '../time/ease.ts';
import { toCSS } from '../time/css.ts';
import { feel, feelOf } from '../time/feel.ts';
import { spell } from '../time/ease.ts';
import type { Ease } from '../time/types.ts';
import { EaseRow, type EaseRowProps } from './ease-row.ts';
import { same } from './safe-assert.test-helper.ts';
import type { Commit } from './types.ts';
import { hover, leave, mountTree, press, rightClick, wait } from './render.test-helper.ts';
import { attachedListeners, TouchProbe } from './listeners.test-helper.ts';

/** The row's sheet while it is open (a closing one slides out marked data-closing). */
const openSheet = () => dom.document.querySelector<HTMLElement>('.pu-sheet-layer:not([data-closing]) .pu-sheet');


/** The pointer moves over an element (a real pointer moves before it rests: a list does not wear a row under a parked pointer). */
const moveOver = (el: Element) =>
  act(() => {
    el.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  });


type Log = { inputs: string[]; commits: Commit<Ease>[]; cancels: string[]; renders: number };

function row(start: Ease, more: Partial<EaseRowProps> = {}, follow = true) {
  const log: Log = { inputs: [], commits: [], cancels: [], renders: 0 };
  function Probe() {
    const [ease, setEase] = useState<Ease>(start);
    return h(
      Profiler,
      { id: 'row', onRender: () => void (log.renders += 1) },
      h(EaseRow, {
        label: 'Arrives',
        ease,
        onInput: (e: Ease) => {
          log.inputs.push(e);
          if (follow) setEase(e);
        },
        onCommit: (c: Commit<Ease>) => {
          log.commits.push(c);
          setEase(c.value);
        },
        onCancel: (from: Ease) => {
          log.cancels.push(from);
          setEase(from);
        },
        ...more,
      }),
    );
  }
  const t = mountTree(h(Probe));
  const glyph = t.q('.pu-easerow__glyph');
  drawAt(glyph, 1, 48, 28);
  return { log, ...t, glyph, root: t.q('.pu-easerow') };
}

async function drag(element: Element, moves: readonly [number, number][], more: { pointerType?: string; target?: Element; release?: boolean; from?: number } = {}) {
  const at = more.target ?? element;
  const pointerType = more.pointerType ?? 'mouse';
  await act(async () => pointer(at, 'pointerdown', more.from ?? 10, { y: 10, pointerType }));
  for (const [x, y] of moves) {
    await act(async () => {
      pointer(at, 'pointermove', x, { y, pointerType });
      await frame();
    });
  }
  if (more.release !== false) {
    const [x, y] = moves.at(-1) ?? [10, 10];
    await act(async () => pointer(at, 'pointerup', x, { y, pointerType }));
  }
}

const half = spell(feel(0, 0.5));

test('a group named by its name; the picture a button that opens a dialog, named by the easing', () => {
  const t = row('cubic-bezier(0.16, 1, 0.3, 1)');
  assert.equal(t.root.getAttribute('role'), 'group');
  assert.equal(t.root.getAttribute('aria-labelledby'), t.q('.pu-easerow__label').id);
  assert.equal(t.glyph.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(t.glyph.getAttribute('aria-expanded'), 'false');
  assert.equal(t.glyph.getAttribute('aria-label'), 'Easing: Out, expo');
  assert.equal(t.q('.pu-easerow__name').textContent, 'Out, expo');
  assert.equal(t.q('.pu-easerow__numbers').textContent, '.16 1 .30 1');
  assert.equal(t.root.getAttribute('data-state'), 'rest');
  t.unmount();
});

test('a 60 px drag right gives inputs and one commit whose curve arrives more (balance up by 1, held to 1)', async () => {
  const t = row(half);
  const before = feelOf(bezierOf(half)!);
  await drag(t.glyph, [[20, 10], [40, 10], [70, 10]]);
  assert.ok(t.log.inputs.length >= 2, `inputs ${t.log.inputs.length}`);
  assert.equal(t.log.commits.length, 1);
  const c = t.log.commits[0]!;
  assert.match(c.gesture, /^drag:\d+$/);
  assert.equal(c.label, 'Arrives');
  assert.equal(c.from, half);
  const after = feelOf(bezierOf(c.value)!);
  assert.ok(Math.abs(after.balance - Math.min(1, before.balance + 1)) < 0.02, `balance ${after.balance}`);
  assert.ok(dom.document.querySelector('.pu-popover') === null, 'a drag is not a press');
  t.unmount();
});

test('Esc in the middle of a bend cancels it: onCancel with where it began, nothing committed', async () => {
  const t = row(half);
  await drag(t.glyph, [[20, 10], [30, 0]], { release: false });
  assert.equal(t.root.getAttribute('data-state'), 'dragging');
  await act(async () => key(t.glyph, 'keydown', 'Escape'));
  await act(async () => pointer(t.glyph, 'pointerup', 30, { y: 0 }));
  assert.equal(t.log.commits.length, 0);
  assert.deepEqual(t.log.cancels, [half]);
  assert.equal(t.q('.pu-easerow__name').textContent, 'Its own curve');
  t.unmount();
});

test('a spring stays a spring: up adds bounce', async () => {
  const t = row('spring(0.6, 0.3)');
  await drag(t.glyph, [[10, 0], [10, -10]]);
  assert.equal(t.log.commits.length, 1);
  assert.match(t.log.commits[0]!.value, /^spring\(/);
  const bounce = Number(/, ([\d.]+)\)/.exec(t.log.commits[0]!.value)![1]);
  assert.ok(bounce > 0.3, `bounce ${bounce}`);
  t.unmount();
});

test('Out, back bent up by a drag and by ↑ keeps going past its end, and more of it', async () => {
  const back = 'cubic-bezier(0.34, 1.5, 0.64, 1)';
  const most = (e: Ease) => Math.max(...Array.from({ length: 501 }, (_, i) => easeAt(e, i / 500)));
  const own = most(back);
  assert.ok(own > 1.07, `its own ${own}`);
  const t = row(back);
  await drag(t.glyph, [[10, 4], [10, -14]]);
  assert.equal(t.log.commits.length, 1);
  assert.ok(t.log.inputs.every((e) => most(e) >= own - 1e-4), 'no input on the way loses it');
  assert.ok(most(t.log.commits[0]!.value) > own + 0.02, `after 24 px up ${most(t.log.commits[0]!.value)}`);
  t.unmount();
  const k = row(back);
  await act(async () => {
    key(k.glyph, 'keydown', 'ArrowUp');
    key(k.glyph, 'keyup', 'ArrowUp');
  });
  assert.equal(k.log.commits.length, 1);
  assert.ok(most(k.log.commits[0]!.value) > own, `after ↑ ${most(k.log.commits[0]!.value)}`);
  k.unmount();
});

test('no React render per move when the consumer stores only the commit', async () => {
  const t = row(half, {}, false);
  await act(async () => pointer(t.glyph, 'pointerdown', 10, { y: 10 }));
  await act(async () => {
    pointer(t.glyph, 'pointermove', 20, { y: 10 });
    await frame();
  });
  const at = t.log.renders;
  for (let x = 22; x < 80; x += 2) {
    await act(async () => {
      pointer(t.glyph, 'pointermove', x, { y: 10 });
      await frame();
    });
  }
  assert.equal(t.log.renders, at, 'moves caused no render');
  assert.ok(t.log.inputs.length > 20);
  assert.notEqual(t.q('.pu-easerow__name').textContent, '', 'the name follows by ref');
  await act(async () => pointer(t.glyph, 'pointerup', 80, { y: 10 }));
  assert.equal(t.log.commits.length, 1);
  t.unmount();
});

test('a press without travel opens the popover with the pad over the library; with onOpenLibrary it calls that instead', async () => {
  const t = row('out');
  await act(async () => press(t.glyph));
  const pop = dom.document.querySelector('.pu-popover');
  assert.ok(pop, 'the popover');
  assert.ok(pop!.querySelector('.pu-bezierpad'), 'the pad');
  assert.ok(pop!.querySelector('.pu-easelibrary[data-layout="dock"]'), 'the library');
  assert.equal(t.glyph.getAttribute('aria-expanded'), 'true');
  await act(async () => key(dom.document.activeElement ?? t.glyph, 'keydown', 'Escape'));
  assert.ok(dom.document.querySelector('.pu-popover') === null);
  t.unmount();
  let asked = 0;
  const docked = row('out', { onOpenLibrary: () => void (asked += 1), open: true });
  await act(async () => press(docked.glyph));
  assert.equal(asked, 1);
  assert.ok(dom.document.querySelector('.pu-popover') === null);
  assert.equal(docked.glyph.getAttribute('aria-expanded'), 'true');
  docked.unmount();
});

test('resting on a preset in its library wears it (one rest gesture); leaving puts it back; a press keeps it', async () => {
  const t = row('out');
  await act(async () => press(t.glyph));
  const option = dom.document.querySelector('.pu-easelibrary__option[data-pu-item="p-out-expo"]')!;
  moveOver(option);
  hover(option);
  assert.deepEqual(t.log.inputs, ['cubic-bezier(0.16, 1, 0.3, 1)']);
  leave(option);
  assert.deepEqual(t.log.cancels, ['out']);
  hover(option);
  await act(async () => void (option as HTMLElement).click());
  assert.equal(t.log.commits.length, 1);
  assert.equal(t.log.commits[0]!.from, 'out');
  assert.equal(t.log.commits[0]!.value, 'cubic-bezier(0.16, 1, 0.3, 1)');
  assert.match(t.log.commits[0]!.gesture, /^rest:\d+$/);
  t.unmount();
});

test('a press of → and of ↑ each commit once; ↑ held commits once on key up', async () => {
  const t = row(half);
  await act(async () => {
    key(t.glyph, 'keydown', 'ArrowRight');
    key(t.glyph, 'keyup', 'ArrowRight');
  });
  await act(async () => {
    key(t.glyph, 'keydown', 'ArrowUp');
    key(t.glyph, 'keyup', 'ArrowUp');
  });
  assert.equal(t.log.commits.length, 2);
  assert.match(t.log.commits[0]!.gesture, /^key:\d+$/);
  const b0 = feelOf(bezierOf(half)!);
  const b1 = feelOf(bezierOf(t.log.commits[0]!.value)!);
  assert.ok(Math.abs(b1.balance - b0.balance - 0.1) < 0.01, `balance ${b1.balance}`);
  const b2 = feelOf(bezierOf(t.log.commits[1]!.value)!);
  assert.ok(Math.abs(b2.strength - b1.strength - 0.05) < 0.01, `strength ${b2.strength}`);
  await act(async () => {
    for (let i = 0; i < 5; i++) key(t.glyph, 'keydown', 'ArrowUp', { repeat: i > 0 });
  });
  assert.equal(t.log.commits.length, 2, 'nothing committed while held');
  await act(async () => key(t.glyph, 'keyup', 'ArrowUp'));
  assert.equal(t.log.commits.length, 3);
  t.unmount();
});

test('`menu` as a function has the row’s own lines to add to; with none left the row has no menu', async () => {
  const words = () => [...dom.document.querySelectorAll('[role="menu"] [role="menuitem"] .pu-menu__word')].map((l) => l.textContent);
  let shared = 0;
  const t = row('out', { menu: (lines) => [...lines, { id: 'share', label: 'Share with the team', onSelect: () => void (shared += 1) }] });
  rightClick(t.glyph);
  assert.deepEqual(words(), ['Every easing', 'Copy easing', 'Paste easing', 'Copy as CSS', 'Linear', 'Hold', 'Share with the team']);
  await act(async () => [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')].at(-1)!.click());
  assert.equal(shared, 1);
  t.unmount();
  const none = row('out', { menu: () => [] });
  rightClick(none.glyph);
  assert.deepEqual(words(), []);
  none.unmount();
});

test('the default menu: Every easing, Copy, Paste, Copy as CSS, Linear, Hold; each line one thing', async () => {
  let copied = '';
  const clipboard = { writeText: async (text: string) => void (copied = text), readText: async () => 'ease-in' };
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: clipboard });
  const t = row('spring(0.6, 0.3)');
  rightClick(t.glyph);
  const words = () => [...dom.document.querySelectorAll('[role="menu"] [role="menuitem"] .pu-menu__word')].map((l) => l.textContent);
  assert.deepEqual(words(), ['Every easing', 'Copy easing', 'Paste easing', 'Copy as CSS', 'Linear', 'Hold']);
  const line = (word: string) => [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')].find((l) => l.textContent?.includes(word))!;
  await act(async () => {
    line('Copy as CSS').click();
    await new Promise((done) => setTimeout(done, 0));
  });
  assert.equal(copied, toCSS('spring(0.6, 0.3)'));
  rightClick(t.glyph);
  await act(async () => {
    line('Paste easing').click();
    await new Promise((done) => setTimeout(done, 0));
  });
  assert.equal(t.log.commits.at(-1)!.value, 'in');
  assert.match(t.log.commits.at(-1)!.gesture, /^menu:\d+$/);
  rightClick(t.glyph);
  await act(async () => line('Hold').click());
  assert.equal(t.log.commits.at(-1)!.value, 'hold');
  t.unmount();
});

test('under a finger: a tap opens a sheet of tiles; the drag works through the picture’s own child with 8 px of slop', async () => {
  const t = row(half);
  await act(async () => press(t.glyph, { pointerType: 'touch', clientX: 20, clientY: 10 }));
  const sheet = openSheet();
  assert.ok(sheet, 'a sheet');
  assert.ok(sheet!.querySelector('.pu-easelibrary[data-layout="sheet"] .pu-easelibrary__tile'));
  await act(async () => void (sheet!.querySelector('.pu-sheet__done') as HTMLElement).click());
  assert.ok(openSheet() === null);
  const child = t.q('.pu-easeglyph');
  implicitCapture(t.glyph, child);
  await drag(t.glyph, [[44, 10], [60, 10], [80, 10], [100, 10]], { pointerType: 'touch', target: child, from: 40 });
  assert.ok(t.log.inputs.length >= 2);
  assert.equal(t.log.commits.length, 1, 'one commit, the child’s lost capture did not cancel it');
  t.unmount();
});

test('no listener on the window or the document at rest, by type; mounted and unmounted 200 times, nothing is left in the body', async () => {
  // React listens for selectionchange on a document once, with its first root; the density scope is watched once for
  // every part that has a touch form (a media query, which this DOM hears on the window): neither is the row's.
  mountTree(h('div')).unmount();
  const scope = mountTree(h(TouchProbe));
  const watch = attachedListeners();
  const before = dom.document.body.children.length;
  for (let i = 0; i < 200; i++) {
    const t = row('out');
    if (i === 0) assert.deepEqual(watch.byType(), {}, 'at rest');
    if (i % 50 === 0) {
      await act(async () => press(t.glyph));
      await act(async () => key(dom.document.activeElement ?? t.glyph, 'keydown', 'Escape'));
    }
    t.unmount();
  }
  assert.deepEqual(watch.byType(), {}, 'nothing left, of any type');
  watch.stop();
  scope.unmount();
  const left = [...dom.document.body.children].filter((el) => !el.hasAttribute('data-pop-ui-announcer'));
  assert.ok(left.length <= before, `left in the body: ${left.length - before}`);
});

test('resting on each of the 58 presets in the row’s popover in turn moves nothing above or inside the list: one input each', async () => {
  const t = row('out');
  await act(async () => press(t.glyph));
  const pop = dom.document.querySelector('.pu-popover')!;
  const numbers = pop.querySelector('.pu-bezierpad__numbers');
  const head = pop.querySelector('.pu-easelibrary__head');
  const list = pop.querySelector('[role="listbox"]');
  /** The parts above the list and the list itself, by element and class: what a preview could move. */
  const shape = () => [...pop.querySelectorAll('.pu-easerow__popover > *, .pu-bezierpad > *, .pu-easelibrary > *')].map((el) => el.className).join(' | ');
  const was = shape();
  const options = [...pop.querySelectorAll('.pu-easelibrary__option')];
  assert.equal(options.length, 58);
  // The pointer comes in over the first row: the move wears it; resting on it again is no new preview.
  moveOver(options[0]!);
  for (const option of options) {
    hover(option);
    assert.ok(pop.querySelector('.pu-bezierpad__numbers') === numbers, 'the numbers’ room is the same element');
    assert.ok(pop.querySelector('.pu-easelibrary__head') === head && pop.querySelector('[role="listbox"]') === list);
    assert.equal(shape(), was, `resting on ${option.getAttribute('data-pu-item')}`);
  }
  assert.equal(t.log.inputs.length, 58, 'one input a row');
  t.unmount();
});

test('E on the picture opens its library; under a finger a tap within the slop opens the sheet, and a kept tile closes it', async () => {
  const t = row('out');
  await act(async () => key(t.glyph, 'keydown', 'e'));
  assert.ok(dom.document.querySelector('.pu-popover .pu-easelibrary'), 'E opens the library');
  await act(async () => key(dom.document.activeElement ?? t.glyph, 'keydown', 'Escape'));
  t.unmount();
  const f = row(half);
  // A finger that wiggles 6 px (under its 8 px of slop) and lifts, with no click after it.
  await act(async () => pointer(f.glyph, 'pointerdown', 40, { y: 10, pointerType: 'touch' }));
  await act(async () => {
    pointer(f.glyph, 'pointermove', 46, { y: 10, pointerType: 'touch' });
    await frame();
  });
  await act(async () => pointer(f.glyph, 'pointerup', 46, { y: 10, pointerType: 'touch' }));
  assert.ok(openSheet(), 'the sheet');
  assert.equal(f.log.commits.length, 0, 'no bend');
  const tile = openSheet()!.querySelector<HTMLElement>('.pu-easelibrary__tile[data-pu-item="p-snap"]')!;
  await act(async () => tile.click());
  await act(async () => tile.click());
  assert.equal(f.log.commits.length, 1);
  assert.ok(openSheet() === null, 'a kept tile closes the sheet');
  f.unmount();
});

test('typing in the find field brings a row under a parked pointer: nothing is worn until the pointer moves', async () => {
  const t = row('out');
  await act(async () => press(t.glyph));
  const pop = dom.document.querySelector('.pu-popover')!;
  const find = pop.querySelector<HTMLInputElement>('.pu-easelibrary__find')!;
  moveOver(pop.querySelector('.pu-easelibrary__option')!);
  const was = t.log.inputs.length;
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!.call(find, 'exp');
    find.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  // The list changed under the pointer: the browser tells the row now under it that the pointer is over it.
  const under = pop.querySelector('.pu-easelibrary__option')!;
  hover(under);
  assert.equal(t.log.inputs.length, was, 'no preview under a parked pointer');
  moveOver(under);
  assert.equal(t.log.inputs.length, was + 1, 'the first move wears it');
  t.unmount();
});

/** A finger's tap on the picture: down, a 6 px wiggle (inside its slop), up. */
async function tapByFinger(glyph: HTMLElement) {
  await act(async () => pointer(glyph, 'pointerdown', 40, { y: 10, pointerType: 'touch' }));
  await act(async () => {
    pointer(glyph, 'pointermove', 46, { y: 10, pointerType: 'touch' });
    await frame();
  });
  await act(async () => pointer(glyph, 'pointerup', 46, { y: 10, pointerType: 'touch' }));
}

const sheetHasFocus = () => Boolean(openSheet()?.contains(dom.document.activeElement));

test('a tap opens the sheet with focus in it; its lift is cancelled, so no mouse event reaches the page; Done gives focus back to the picture, which answers at once', async () => {
  const t = row(half);
  await tapByFinger(t.glyph);
  assert.ok(sheetHasFocus(), 'focus in the sheet');
  const lift = new dom.Event('touchend', { bubbles: true, cancelable: true });
  await act(async () => void t.glyph.dispatchEvent(lift));
  assert.equal(lift.defaultPrevented, true, 'the lift is cancelled: no compatibility mousedown or click');
  assert.ok(sheetHasFocus(), 'still in the sheet');
  await act(async () => (openSheet()!.querySelector('.pu-sheet__done') as HTMLElement).click());
  assert.ok(openSheet() === null);
  same(dom.document.activeElement, t.glyph, 'focus back on the picture');
  // ↵ on the picture is its click: the library opens again, nothing left armed by the tap.
  await act(async () => t.glyph.click());
  assert.ok(openSheet() !== null, 'opened again');
  t.unmount();
});

test('where the lift cannot be cancelled, the mousedown that follows takes focus away and the click puts it back in the sheet; keeping a tile gives it to the picture', async () => {
  const t = row(half);
  await tapByFinger(t.glyph);
  const lift = new dom.Event('touchend', { bubbles: true, cancelable: false });
  await act(async () => void t.glyph.dispatchEvent(lift));
  // The compatibility mousedown lands on the page under the sheet and focus goes to the body.
  await act(async () => {
    dom.document.body.dispatchEvent(new dom.MouseEvent('mousedown', { bubbles: true }));
    (dom.document.activeElement as HTMLElement | null)?.blur();
  });
  assert.ok(!sheetHasFocus());
  await act(async () => void dom.document.body.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, detail: 1 })));
  assert.ok(sheetHasFocus(), 'the click puts focus back in the sheet');
  const tile = openSheet()!.querySelector<HTMLElement>('.pu-easelibrary__tile[data-pu-item="p-snap"]')!;
  await act(async () => tile.click());
  await act(async () => tile.click());
  assert.ok(openSheet() === null, 'kept, closed');
  same(dom.document.activeElement, t.glyph, 'focus back on the picture');
  await act(async () => t.glyph.click());
  assert.ok(openSheet() !== null, 'the next activation opens it');
  t.unmount();
});

test('a row that goes while a tap’s lift is still awaited takes the lift’s guard off with it', async () => {
  const t = row(half);
  const watch = attachedListeners();
  await tapByFinger(t.glyph);
  assert.ok(openSheet(), 'the sheet is open, the guard armed');
  assert.equal(watch.byType()['window touchend'], 1, 'waiting for the lift');
  t.unmount();
  const left = watch.byType();
  watch.stop();
  assert.equal(left['window touchend'], undefined, 'nothing waits for a lift');
  assert.equal(left['window click'], undefined, 'nothing waits for a click');
});

test('a key, a press, a right click and a hold inside the row’s menu or its sheet do nothing to the row', async () => {
  const t = row(half);
  rightClick(t.glyph);
  const line = dom.document.querySelector<HTMLElement>('[role="menu"] [role="menuitem"]')!;
  await act(async () => key(line, 'keydown', 'ArrowRight'));
  await act(async () => key(line, 'keyup', 'ArrowRight'));
  await act(async () => void line.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.equal(t.log.commits.length, 0);
  assert.ok(dom.document.querySelectorAll('[role="menu"]').length <= 1, 'no second menu');
  await act(async () => key(line, 'keydown', 'Escape'));
  await tapByFinger(t.glyph);
  const tile = openSheet()!.querySelector<HTMLElement>('.pu-easelibrary__tile')!;
  for (const name of ['ArrowRight', 'ArrowUp', 'e']) {
    await act(async () => key(tile, 'keydown', name));
    await act(async () => key(tile, 'keyup', name));
  }
  await act(async () => pointer(tile, 'pointerdown', 50, { pointerType: 'touch' }));
  await wait(500);
  await act(async () => pointer(tile, 'pointerup', 50, { pointerType: 'touch' }));
  assert.equal(t.log.commits.length, 0, 'no bend of the row');
  assert.ok(dom.document.querySelector('[role="menu"][aria-label="Arrives menu"]') === null, 'not the row’s menu');
  t.unmount();
});

test('the row that holds the long press keeps a held finger from selecting its words or showing the callout', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../styles/components/ease-row.css', import.meta.url), 'utf8');
  const root = /\n  \.pu-easerow \{\n([\s\S]*?)\n  \}\n/.exec(css)?.[1] ?? '';
  assert.match(root, /^ {4}user-select: none;$/m);
  assert.match(root, /^ {4}-webkit-touch-callout: none;$/m);
});

/** A curve of an application's own, with its name, and one of the library's words that it cannot use. */
const BRAND = { name: 'Brand', ease: 'cubic-bezier(0.3, 0, 0.1, 1)' };

test('an application’s own easings: on their shelf of the row’s library, kept by a press, and called by their names', async () => {
  const t = row('out', { own: [BRAND] });
  const button = (word: string): HTMLElement => [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary button')].find((b) => b.textContent === word)!;
  const options = (): HTMLElement[] => [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary [role="option"]')];
  await act(async () => press(t.glyph));
  await act(async () => button('Yours').click());
  assert.deepEqual(options().map((o) => o.querySelector('.pu-easelibrary__name')!.textContent), ['Brand']);
  await act(async () => options()[0]!.click());
  assert.equal(t.log.commits.at(-1)!.value, BRAND.ease);
  assert.deepEqual([t.q('.pu-easerow__name').textContent, t.glyph.getAttribute('aria-label')], ['Brand', 'Easing: Brand']);
  t.unmount();
  // Under a finger they are a group of the sheet of tiles, beside the library's own.
  const touched = row(BRAND.ease, { own: [BRAND] });
  await act(async () => press(touched.glyph, { pointerType: 'touch', clientX: 20, clientY: 10 }));
  assert.equal(options().length, 58);
  await act(async () => button('Yours').click());
  assert.deepEqual([options().length, options()[0]!.hasAttribute('data-chosen'), button('Yours').getAttribute('aria-pressed'), button('All').getAttribute('aria-pressed')], [1, true, 'true', 'false']);
  await act(async () => button('Arrive').click());
  assert.equal(options().length, 10);
  touched.unmount();
  // One that gives none is not told of any.
  const plain = row('out');
  await act(async () => press(plain.glyph, { pointerType: 'touch', clientX: 20, clientY: 10 }));
  assert.equal(button('Yours'), undefined);
  plain.unmount();
});

test('the easings an application allows: the library is without the rest, the menu has no line that sets one, and none is pasted', async () => {
  let clip = 'steps(4)';
  const tick = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: async () => clip, writeText: async () => {} } });
  const allows = (ease: Ease): boolean => ease !== 'hold' && ease !== 'smooth' && !ease.startsWith('steps');
  const t = row('out', { own: [BRAND, { name: 'Clock', ease: 'steps(60)' }], allows });
  const words = (): (string | null)[] => [...dom.document.querySelectorAll('[role="menu"] [role="menuitem"] .pu-menu__word')].map((l) => l.textContent);
  rightClick(t.glyph);
  assert.deepEqual(words(), ['Every easing', 'Copy easing', 'Paste easing', 'Copy as CSS', 'Linear']);
  const paste = (): Promise<void> =>
    act(async () => {
      [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')].find((l) => l.textContent?.includes('Paste easing'))!.click();
      await tick();
    });
  await paste();
  assert.deepEqual([t.log.commits.length, dom.document.querySelector('[data-pop-ui-announcer]')?.textContent], [0, 'No easing to paste']);
  clip = 'ease-in';
  rightClick(t.glyph);
  await paste();
  assert.equal(t.log.commits.at(-1)!.value, 'in');
  await act(async () => press(t.glyph));
  const names = (): (string | null)[] => [...dom.document.querySelectorAll('.pu-easelibrary [role="option"] .pu-easelibrary__name')].map((n) => n.textContent);
  assert.equal(names().length, 53, 'all but Hold and the four of steps');
  await act(async () => [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__shelf')].at(-1)!.click());
  assert.deepEqual(names(), ['Brand']);
  // The pad over the library too.
  clip = 'hold';
  const had = t.log.commits.length;
  await act(async () => {
    key(dom.document.querySelector('.pu-popover .pu-bezierpad__handle')!, 'keydown', 'v', { ctrlKey: true });
    await tick();
  });
  assert.equal(t.log.commits.length, had);
  clip = 'linear';
  await act(async () => {
    key(dom.document.querySelector('.pu-popover .pu-bezierpad__handle')!, 'keydown', 'v', { ctrlKey: true });
    await tick();
  });
  assert.equal(t.log.commits.at(-1)!.value, 'linear');
  t.unmount();
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: undefined });
});
