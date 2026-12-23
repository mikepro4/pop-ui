// The value contract, driven by real pointer and key events in React 19 over a small DOM: one gesture is many
// inputs and exactly one commit, and Esc commits nothing.
import { dom, drawAt, frame, hearEsc, key, pointer, watchWindowListeners } from './dom.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { Window as HappyWindow } from 'happy-dom';
import { AGAIN_AFTER, announce } from './announce.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { MessagesProvider } from './messages-provider.ts';
import type { Commit, UseValue, UseValueOptions } from './types.ts';
import { useValue } from './use-value.ts';

type Log = { inputs: [number, string][]; commits: Commit<number>[]; cancels: [number, string][]; renders: number };

function mount(start: number, options: Partial<UseValueOptions> = {}, settings: { follow?: boolean; words?: Parameters<typeof MessagesProvider>[0]['messages'] } = {}) {
  const { follow = true, words } = settings;
  const log: Log = { inputs: [], commits: [], cancels: [], renders: 0 };
  let latest: UseValue | null = null;
  let current = start;
  function Probe() {
    const [value, setValue] = useState(start);
    current = value;
    log.renders += 1;
    const v = useValue({
      label: 'Size',
      value,
      step: 1,
      resetValue: 0,
      onInput: (next, gesture) => {
        log.inputs.push([next, gesture]);
        if (follow) setValue(next);
      },
      onCommit: (commit) => {
        log.commits.push(commit);
        setValue(commit.value);
      },
      onCancel: (from, gesture) => {
        log.cancels.push([from, gesture]);
        setValue(from);
      },
      ...options,
    });
    latest = v;
    return createElement(
      'div',
      null,
      createElement('span', { 'data-part': 'name', style: { touchAction: 'none' }, ...v.scrubProps }, 'Size'),
      createElement('input', { 'data-part': 'input', ...v.inputProps }),
      createElement('div', { 'data-part': 'track', tabIndex: 0, style: { touchAction: 'pan-y' }, ...v.trackProps }),
      createElement('div', { 'data-part': 'own', tabIndex: 0, onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => v.onKeyDown(event, true) }),
    );
  }
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  const tree = createElement(Probe);
  act(() => root.render(words ? createElement(MessagesProvider, { messages: words, children: tree }) : tree));
  const part = (name: string) => host.querySelector(`[data-part="${name}"]`) as HTMLElement;
  return {
    log,
    hook: () => latest!,
    value: () => current,
    name: part('name'),
    input: part('input') as HTMLInputElement,
    track: part('track'),
    own: part('own'),
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

/** A press at `from`, moves of `by` px with a frame between each, a release at the last point. */
async function scrub(element: Element, from: number, moves: readonly number[], keys: { shiftKey?: boolean; altKey?: boolean } = {}, release = true) {
  await act(async () => pointer(element, 'pointerdown', from, keys));
  for (const x of moves) {
    await act(async () => {
      pointer(element, 'pointermove', x, keys);
      await frame();
    });
  }
  if (release) await act(async () => pointer(element, 'pointerup', moves.at(-1) ?? from, keys));
}

const travel = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) }, (_, i) => from + (i + 1) * by);

function type(input: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
  setter.call(input, text);
  input.dispatchEvent(new dom.Event('input', { bubbles: true }));
}

const announced = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';

test('a scrub of 100 px gives 50 steps: many inputs and exactly one commit, with from, gesture and label', async () => {
  const t = mount(100);
  await act(async () => pointer(t.name, 'pointerdown', 100));
  await act(async () => {
    pointer(t.name, 'pointermove', 110);
    await frame();
  });
  assert.equal(t.hook().scrubbing, true, 'scrubbing once the slop is passed');
  assert.ok(t.name.hasAttribute('data-dragging'));
  for (const x of travel(110, 200, 10)) {
    await act(async () => {
      pointer(t.name, 'pointermove', x);
      await frame();
    });
  }
  assert.equal(t.log.commits.length, 0, 'nothing is committed while the gesture goes on');
  await act(async () => pointer(t.name, 'pointerup', 200));
  assert.ok(t.log.inputs.length >= 10, `many inputs (${t.log.inputs.length})`);
  assert.equal(t.log.inputs.at(-1)![0], 150);
  assert.equal(t.log.commits.length, 1);
  const [commit] = t.log.commits;
  assert.equal(commit!.value, 150);
  assert.equal(commit!.from, 100);
  assert.equal(commit!.label, 'Size');
  assert.match(commit!.gesture, /^scrub:\d+$/);
  assert.ok(t.log.inputs.every(([, gesture]) => gesture === commit!.gesture), 'every input carries the commit’s gesture');
  assert.equal(t.hook().scrubbing, false);
  assert.ok(!t.name.hasAttribute('data-dragging'));
  assert.equal(t.input.value, '150');
  t.unmount();
});

test('⇧ moves ten steps and ⌥ a tenth of one, read on every move', async () => {
  const shift = mount(0);
  await scrub(shift.name, 100, travel(100, 200, 10), { shiftKey: true });
  assert.equal(shift.log.commits.length, 1);
  assert.equal(shift.log.commits[0]!.value, 500);
  shift.unmount();

  const fine = mount(0);
  await scrub(fine.name, 100, travel(100, 200, 10), { altKey: true });
  assert.equal(fine.log.commits.length, 1);
  assert.equal(fine.log.commits[0]!.value, 5, 'a tenth of a step is kept: the precision is one decimal past the step');
  fine.unmount();

  const glow = mount(0.64, { step: 0.01 });
  await scrub(glow.name, 100, [104], { altKey: true });
  assert.equal(glow.log.commits[0]!.value, 0.642, '⌥ at step 0.01 moves by 0.001');
  glow.unmount();

  // ⇧ pressed in the middle carries on from where the value is: no jump back to the press.
  const mid = mount(0);
  await scrub(mid.name, 100, [110, 120], {}, false);
  assert.equal(mid.log.inputs.at(-1)![0], 10);
  for (const x of [124, 128]) {
    await act(async () => {
      pointer(mid.name, 'pointermove', x, { shiftKey: true });
      await frame();
    });
  }
  await act(async () => pointer(mid.name, 'pointerup', 128, { shiftKey: true }));
  assert.equal(mid.log.commits.length, 1);
  assert.equal(mid.log.commits[0]!.value, 10 + 4 * 10, 'eight more pixels under ⇧ are four steps of ten');
  mid.unmount();
});

test('Esc in the middle of a scrub calls onCancel, commits nothing, puts the value back and is heard by nothing else', async () => {
  const t = mount(20);
  let heard = 0;
  const listener = (event: Event) => {
    if ((event as KeyboardEvent).key === 'Escape') heard += 1;
  };
  dom.addEventListener('keydown', listener as never);
  await scrub(t.name, 100, travel(100, 160, 10), {}, false);
  assert.equal(t.value(), 50);
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.equal(t.log.cancels.length, 1);
  assert.deepEqual(t.log.cancels[0]![0], 20);
  assert.match(t.log.cancels[0]![1], /^scrub:/);
  assert.equal(t.log.commits.length, 0);
  assert.equal(t.value(), 20);
  assert.equal(t.input.value, '20', 'the shown number is back');
  assert.equal(heard, 0, 'a window listener does not see the Esc');
  assert.equal(t.hook().scrubbing, false);
  await act(async () => pointer(t.name, 'pointerup', 160));
  assert.equal(t.log.commits.length, 0, 'the release after a cancel commits nothing');
  dom.removeEventListener('keydown', listener as never);
  t.unmount();
});

test('a lost pointer capture and a second finger cancel a scrub', async () => {
  const lost = mount(5);
  await scrub(lost.name, 100, [110, 120], {}, false);
  await act(async () => pointer(lost.name, 'lostpointercapture', 120));
  assert.equal(lost.log.cancels.length, 1);
  assert.equal(lost.log.commits.length, 0);
  lost.unmount();

  const touch = mount(5);
  await act(async () => pointer(touch.name, 'pointerdown', 100, { pointerType: 'touch' }));
  for (const x of [105, 110, 120]) {
    await act(async () => {
      pointer(touch.name, 'pointermove', x, { pointerType: 'touch' });
      await frame();
    });
  }
  await act(async () => pointer(touch.name, 'pointerdown', 300, { pointerType: 'touch', pointerId: 2 }));
  assert.equal(touch.log.cancels.length, 1, 'two fingers are the view, not the value');
  assert.equal(touch.log.commits.length, 0);
  touch.unmount();
});

test('a scrub on an element drawn at half its size moves as at full size for the same travel in its own pixels', async () => {
  const t = mount(0);
  drawAt(t.name, 0.5);
  await scrub(t.name, 50, travel(50, 100, 5));
  assert.equal(t.log.commits[0]!.value, 50, '50 px on the screen are 100 px of the element: 50 steps');
  t.unmount();
});

test('a press that does not travel focuses the field and commits nothing; a scrub that returns commits nothing', async () => {
  const t = mount(7);
  await scrub(t.name, 100, [101]);
  assert.equal(t.log.commits.length, 0);
  assert.equal(t.log.inputs.length, 0);
  same(dom.document.activeElement, t.input);
  t.unmount();

  const back = mount(7);
  await scrub(back.name, 100, [120, 140, 100]);
  assert.ok(back.log.inputs.length > 0);
  assert.equal(back.log.commits.length, 0, 'no empty undo step');
  back.unmount();
});

test('only the primary button starts a scrub; a disabled value starts nothing', async () => {
  const t = mount(1);
  await act(async () => pointer(t.name, 'pointerdown', 100, { button: 2 }));
  await act(async () => pointer(t.name, 'pointermove', 140));
  await act(async () => pointer(t.name, 'pointerup', 140));
  assert.equal(t.log.inputs.length + t.log.commits.length, 0);
  t.unmount();

  const off = mount(1, { disabled: true });
  await scrub(off.name, 100, [140]);
  await act(async () => key(off.track, 'keydown', 'ArrowUp'));
  await act(async () => key(off.track, 'keyup', 'ArrowUp'));
  await act(async () => off.name.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.equal(off.log.inputs.length + off.log.commits.length, 0);
  off.unmount();
});

test('React renders at most twice for a 30-move scrub whose onInput sets no state', async () => {
  const t = mount(0, {}, { follow: false });
  const before = t.log.renders;
  await scrub(t.name, 100, travel(100, 190, 3));
  assert.equal(t.log.commits.length, 1);
  assert.ok(t.log.renders - before <= 2, `renders: ${t.log.renders - before}`);
  t.unmount();
});

test('a track moves by the travel’s share of its width times the range; ⌥ is finer', async () => {
  const t = mount(0.5, { min: 0, max: 1, step: 0.01 });
  drawAt(t.track, 1, 200, 24);
  await scrub(t.track, 100, travel(100, 150, 10));
  assert.equal(t.log.commits.length, 1);
  assert.equal(t.log.commits[0]!.value, 0.75, 'a quarter of the width is a quarter of the range');
  assert.match(t.log.commits[0]!.gesture, /^drag:/);
  t.unmount();

  const fine = mount(0.5, { min: 0, max: 1, step: 0.01 });
  drawAt(fine.track, 1, 200, 24);
  await scrub(fine.track, 100, travel(100, 150, 10), { altKey: true });
  assert.equal(fine.log.commits[0]!.value, 0.525);
  fine.unmount();
});

test('arrow keys: one commit a press; a held key’s repeats are inputs and one commit on key up', async () => {
  const t = mount(10);
  await act(async () => key(t.track, 'keydown', 'ArrowUp'));
  assert.equal(t.log.inputs.at(-1)![0], 11, 'the press is input at once');
  assert.equal(t.log.commits.length, 0);
  await act(async () => key(t.track, 'keyup', 'ArrowUp'));
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual([t.log.commits[0]!.from, t.log.commits[0]!.value], [10, 11]);
  assert.match(t.log.commits[0]!.gesture, /^key:/);

  await act(async () => key(t.track, 'keydown', 'ArrowDown'));
  await act(async () => key(t.track, 'keyup', 'ArrowDown'));
  assert.equal(t.log.commits.length, 2, 'two separate presses are two commits');
  assert.equal(t.log.commits[1]!.value, 10);

  await act(async () => key(t.track, 'keydown', 'ArrowUp'));
  for (let i = 0; i < 3; i += 1) await act(async () => key(t.track, 'keydown', 'ArrowUp', { repeat: true }));
  assert.equal(t.log.commits.length, 2);
  await act(async () => key(t.track, 'keyup', 'ArrowUp'));
  assert.equal(t.log.commits.length, 3);
  assert.deepEqual([t.log.commits[2]!.from, t.log.commits[2]!.value], [10, 14], 'a held key is one step of undo');

  const press = async (name: string, keys: { shiftKey?: boolean; altKey?: boolean } = {}) => {
    await act(async () => key(t.track, 'keydown', name, keys));
    await act(async () => key(t.track, 'keyup', name, keys));
    return t.log.commits.at(-1)!.value;
  };
  assert.equal(await press('ArrowUp', { shiftKey: true }), 24);
  assert.equal(await press('ArrowDown', { altKey: true }), 23.9);
  assert.equal(await press('ArrowRight'), 24.9, 'across: → steps up on a track');
  assert.equal(await press('PageUp'), 34.9);
  assert.equal(await press('PageDown'), 24.9);
  t.unmount();

  const bounded = mount(5, { min: 0, max: 8 });
  await act(async () => key(bounded.track, 'keydown', 'End'));
  await act(async () => key(bounded.track, 'keyup', 'End'));
  await act(async () => key(bounded.track, 'keydown', 'Home'));
  await act(async () => key(bounded.track, 'keyup', 'Home'));
  assert.deepEqual(bounded.log.commits.map((c) => c.value), [8, 0]);
  await act(async () => key(bounded.track, 'keydown', 'ArrowDown'));
  await act(async () => key(bounded.track, 'keyup', 'ArrowDown'));
  assert.equal(bounded.log.commits.length, 2, 'a step past the minimum ends where it began and commits nothing');
  bounded.unmount();
});

test('typed sums: one commit when kept; text that is not a number commits nothing and is announced', async () => {
  const t = mount(40);
  await act(async () => t.input.focus());
  await act(async () => type(t.input, '*2'));
  assert.equal(t.log.commits.length, 0, 'typing is not a commit');
  await act(async () => key(t.input, 'keydown', 'Enter'));
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual([t.log.commits[0]!.from, t.log.commits[0]!.value], [40, 80]);
  assert.match(t.log.commits[0]!.gesture, /^type:/);
  same(dom.document.activeElement, t.input, '↵ keeps the focus in the field');

  for (const [text, want] of [['+10', 90], ['50%', 45], ['--5', 40], ['(1080-96)/2', 492]] as const) {
    await act(async () => type(t.input, text));
    await act(async () => key(t.input, 'keydown', 'Enter'));
    assert.equal(t.log.commits.at(-1)!.value, want, text);
  }
  const count = t.log.commits.length;
  await act(async () => type(t.input, 'abc'));
  await act(async () => key(t.input, 'keydown', 'Enter'));
  assert.equal(t.log.commits.length, count);
  assert.equal(announced(), 'Not a number: nothing changed');
  assert.equal(t.input.value, '492', 'the field shows the number again');
  await act(async () => type(t.input, '492'));
  await act(async () => key(t.input, 'keydown', 'Enter'));
  assert.equal(t.log.commits.length, count, 'the same number typed again commits nothing');
  t.unmount();

  const seconds = mount(1, { step: 0.01, unit: 's' });
  await act(async () => seconds.input.focus());
  await act(async () => type(seconds.input, '500ms'));
  await act(async () => seconds.input.blur());
  assert.deepEqual(seconds.log.commits.map((c) => c.value), [0.5], 'leaving the field keeps it; 500ms is 0.5 s');
  seconds.unmount();

  const bounded = mount(10, { min: 0, max: 100 });
  await act(async () => bounded.input.focus());
  await act(async () => type(bounded.input, '*20'));
  await act(async () => key(bounded.input, 'keydown', 'Enter'));
  assert.equal(bounded.log.commits[0]!.value, 100, 'clamped to the maximum');
  await act(async () => type(bounded.input, '12.3456'));
  await act(async () => key(bounded.input, 'keydown', 'Enter'));
  assert.equal(bounded.log.commits[1]!.value, 12.3, 'rounded to the precision, not snapped to the step');
  bounded.unmount();
});

test('in a focused field, ↑ and ↓ are input of the typing gesture; leaving commits once; Esc puts it back', async () => {
  const t = mount(3);
  await act(async () => t.input.focus());
  await act(async () => key(t.input, 'keydown', 'ArrowUp'));
  await act(async () => key(t.input, 'keyup', 'ArrowUp'));
  await act(async () => key(t.input, 'keydown', 'ArrowUp', { shiftKey: true }));
  assert.deepEqual(t.log.inputs.map((i) => i[0]), [4, 14]);
  assert.equal(t.log.commits.length, 0);
  assert.equal(t.input.value, '14');
  await act(async () => t.input.blur());
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual([t.log.commits[0]!.from, t.log.commits[0]!.value], [3, 14]);

  await act(async () => t.input.focus());
  await act(async () => key(t.input, 'keydown', 'ArrowDown'));
  let heard = 0;
  const listener = () => (heard += 1);
  dom.document.body.addEventListener('keydown', listener as never);
  await act(async () => key(t.input, 'keydown', 'Escape'));
  dom.document.body.removeEventListener('keydown', listener as never);
  assert.equal(t.log.commits.length, 1, 'Esc commits nothing');
  assert.equal(t.log.cancels.length, 1);
  assert.equal(t.log.cancels[0]![0], 14);
  assert.equal(t.value(), 14);
  assert.ok(dom.document.activeElement !== t.input, 'Esc leaves the field');
  assert.equal(heard, 0, 'the Esc that put the value back does nothing else');

  await act(async () => t.input.focus());
  await act(async () => type(t.input, '99'));
  // Off a Mac, as here, ⌘ Z is Ctrl Z.
  await act(async () => key(t.input, 'keydown', 'z', { ctrlKey: true }));
  assert.equal(t.input.value, '14', '⌘ Z drops what was typed');
  same(dom.document.activeElement, t.input, 'and stays in the field');
  await act(async () => t.input.blur());
  assert.equal(t.log.commits.length, 1);
  t.unmount();
});

test('reset: a double-click on the name commits resetValue once, labelled and announced', async () => {
  const t = mount(42, { resetValue: 10 });
  await act(async () => t.name.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual([t.log.commits[0]!.from, t.log.commits[0]!.value], [42, 10]);
  assert.match(t.log.commits[0]!.gesture, /^reset:/);
  assert.equal(t.log.commits[0]!.label, 'Size reset');
  assert.equal(announced(), 'Size reset');
  await act(async () => t.name.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.equal(t.log.commits.length, 1, 'a reset where it already is commits nothing');

  await act(async () => t.hook().set(30, 'Size from a menu'));
  assert.equal(t.log.commits.length, 2);
  assert.match(t.log.commits[1]!.gesture, /^set:/);
  assert.equal(t.log.commits[1]!.label, 'Size from a menu');
  t.unmount();
});

test('mixed: a number typed, a reset or a paste sets them all, also to the one the value has; a click and ⇥ set nothing', async () => {
  const t = mount(4, { label: 'Width', mixed: true, resetValue: 4 });
  const told = (): unknown => t.log.commits.map(({ value, from, gesture, label }) => [value, from, gesture.split(':')[0], label]);
  const type4 = async (leave: () => void): Promise<void> => {
    await act(async () => t.input.focus());
    await act(async () => type(t.input, '4'));
    await act(async () => leave());
    await act(async () => t.input.blur());
  };
  await act(async () => t.input.focus());
  await act(async () => t.input.blur());
  assert.deepEqual(told(), [], 'nothing typed');
  await type4(() => key(t.input, 'keydown', 'Enter'));
  assert.deepEqual(told(), [[4, 4, 'type', 'Width']], 'one commit, not another as the field is left');
  await type4(() => t.input.blur());
  await act(async () => void t.name.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.equal(announced(), 'Width reset');
  await act(async () => t.hook().set(4, 'Paste'));
  assert.deepEqual(told(), [[4, 4, 'type', 'Width'], [4, 4, 'type', 'Width'], [4, 4, 'reset', 'Width reset'], [4, 4, 'set', 'Paste']]);
  assert.equal(new Set(t.log.commits.map((c) => c.gesture)).size, 4);
  // A step before the number typed was input: the commit is that gesture's end, and no cancel comes after it.
  await act(async () => t.input.focus());
  await act(async () => key(t.input, 'keydown', 'ArrowUp'));
  assert.equal(t.log.inputs.length, 1);
  await act(async () => type(t.input, '4'));
  await act(async () => key(t.input, 'keydown', 'Enter'));
  assert.deepEqual([t.log.commits.length, t.log.cancels.length], [5, 0]);
  assert.equal(t.log.commits[4]!.gesture, t.log.inputs[0]![1]);
  // What is no number sets nothing, and a scrub that comes back is a cancel, as ever.
  await act(async () => type(t.input, 'four'));
  await act(async () => key(t.input, 'keydown', 'Enter'));
  await scrub(t.name, 100, [120, 100]);
  assert.deepEqual([t.log.commits.length, t.log.cancels.length], [5, 1]);
  // Another number than the one given is one commit too.
  await act(async () => t.input.focus());
  await act(async () => type(t.input, '7'));
  await act(async () => key(t.input, 'keydown', 'Enter'));
  assert.deepEqual([t.log.commits.length, t.log.commits[5]?.value, t.log.cancels.length], [6, 7, 1]);
  t.unmount();
  // One value: to what it has is no change, however it is set.
  const one = mount(4, { resetValue: 4 });
  await act(async () => one.input.focus());
  await act(async () => type(one.input, '4'));
  await act(async () => key(one.input, 'keydown', 'Enter'));
  await act(async () => void one.name.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  await act(async () => one.hook().set(4));
  assert.equal(one.log.commits.length, 0);
  one.unmount();
});

test('a reset the application refuses is not said, one number or several, and a reset value that is no number sets nothing', async () => {
  const twice = (el: Element): Promise<void> => act(async () => void el.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  for (const [mixed, resetValue] of [[true, 4], [false, 1]] as const) {
    const asked: number[] = [];
    const t = mount(4, { label: 'Depth', mixed, resetValue, onCommit: (c) => (asked.push(c.value), false) as unknown as void });
    await twice(t.name);
    assert.deepEqual(asked, [resetValue]);
    assert.notEqual(announced(), 'Depth reset');
    t.unmount();
  }
  const none = mount(4, { label: 'Depth', mixed: true, resetValue: NaN });
  await twice(none.name);
  assert.equal(none.log.commits.length, 0);
  assert.notEqual(announced(), 'Depth reset');
  none.unmount();
});

test('cancel() ends a live scrub as Esc does', async () => {
  const t = mount(0);
  await scrub(t.name, 100, [110, 130], {}, false);
  await act(async () => t.hook().cancel());
  assert.equal(t.log.cancels.length, 1);
  await act(async () => pointer(t.name, 'pointerup', 130));
  assert.equal(t.log.commits.length, 0);
  t.unmount();
});

test('shown and said: the unit’s spoken name, words replaced by MessagesProvider, the document’s language', async () => {
  const t = mount(0.64, { step: 0.01, unit: 's' });
  assert.equal(t.hook().shown, '0.64');
  assert.equal(t.hook().said, '0.64 seconds');
  t.unmount();

  const local = mount(0.64, { step: 0.01, unit: 's', mixed: true }, { words: { mixed: 'Gemischt', units: { s: 'Sekunden' } } });
  assert.equal(local.hook().said, 'Gemischt');
  assert.equal(local.hook().shown, '');
  local.unmount();

  const named = mount(2, { unit: 's' }, { words: { units: { s: 'Sekunden' } } });
  assert.equal(named.hook().said, '2 Sekunden');
  named.unmount();

  dom.document.documentElement.lang = 'fr';
  const fr = mount(0.5, { step: 0.1 });
  assert.equal(fr.input.value, '0,5');
  await act(async () => fr.input.focus());
  await act(async () => type(fr.input, '0,75'));
  await act(async () => key(fr.input, 'keydown', 'Enter'));
  await act(async () => type(fr.input, '0.25'));
  await act(async () => key(fr.input, 'keydown', 'Enter'));
  assert.deepEqual(fr.log.commits.map((c) => c.value), [0.75, 0.25], 'a comma and a point both read');
  fr.unmount();
  dom.document.documentElement.lang = '';
});

test('unmounting mid-scrub leaves nothing behind: no commit, no listener, and Esc reaches the page again', async () => {
  const watch = watchWindowListeners();
  try {
    const t = mount(10);
    await scrub(t.name, 100, [120, 140], {}, false);
    assert.ok(watch.live() > 0);
    t.unmount();
    assert.equal(watch.live(), 0, 'no listener left on the window');
    const esc = hearEsc();
    await act(async () => key(dom.document.body, 'keydown', 'Escape'));
    await act(async () => pointer(dom.document.body, 'pointerup', 140));
    esc.stop();
    assert.equal(esc.count(), 1, 'Esc is no longer swallowed');
    assert.equal(t.log.commits.length + t.log.cancels.length, 0, 'nothing is said to a hook that is gone');
  } finally {
    watch.stop();
  }
});

test('unmounting while a key is held leaves nothing behind and commits nothing on key up', async () => {
  const watch = watchWindowListeners();
  try {
    const t = mount(10);
    await act(async () => key(t.track, 'keydown', 'ArrowUp'));
    assert.ok(watch.live() > 0);
    t.unmount();
    assert.equal(watch.live(), 0);
    await act(async () => key(dom.document.body, 'keyup', 'ArrowUp'));
    assert.equal(t.log.commits.length, 0);
  } finally {
    watch.stop();
  }
});

test('a value that is not a finite number is never committed', async () => {
  const t = mount(10);
  for (const bad of [NaN, Infinity, -Infinity]) await act(async () => t.hook().set(bad));
  assert.equal(t.log.commits.length, 0);
  t.unmount();

  const lost = mount(10, { resetValue: NaN });
  await act(async () => lost.name.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  await act(async () => lost.hook().reset());
  assert.equal(lost.log.commits.length, 0);
  lost.unmount();
});

test('Esc while idle reaches the page; Esc during a held key cancels it, is stopped, and the key up commits nothing', async () => {
  const t = mount(10);
  const esc = hearEsc();
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.equal(esc.count(), 1);
  await act(async () => key(t.track, 'keydown', 'ArrowUp'));
  await act(async () => key(t.track, 'keydown', 'ArrowUp', { repeat: true }));
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.equal(esc.count(), 1, 'the Esc that cancelled the key is heard by nothing else');
  assert.deepEqual(t.log.cancels.map((c) => c[0]), [10]);
  await act(async () => key(t.track, 'keyup', 'ArrowUp'));
  assert.equal(t.log.commits.length, 0);
  assert.equal(t.value(), 10);
  esc.stop();
  t.unmount();
});

test('onKeyDown on an element of your own commits on the key up heard by the window, and its listeners go after', async () => {
  const t = mount(3);
  const watch = watchWindowListeners();
  await act(async () => key(t.own, 'keydown', 'ArrowRight'));
  assert.equal(t.log.commits.length, 0);
  assert.ok(watch.live() > 0);
  await act(async () => key(dom.document.body, 'keyup', 'ArrowRight'));
  assert.deepEqual(t.log.commits.map((c) => c.value), [4]);
  assert.equal(watch.live(), 0, 'key up, Esc and blur listeners removed');

  await act(async () => key(t.own, 'keydown', 'ArrowUp'));
  await act(async () => void dom.dispatchEvent(new dom.Event('blur')));
  assert.deepEqual(t.log.commits.map((c) => c.value), [4, 5], 'leaving the window ends a held key with its commit');
  assert.equal(watch.live(), 0);
  watch.stop();
  t.unmount();
});

test('the release commits the final point even when no frame came between the moves', async () => {
  const t = mount(0);
  await act(async () => {
    pointer(t.name, 'pointerdown', 100);
    pointer(t.name, 'pointermove', 120);
    pointer(t.name, 'pointermove', 160);
    pointer(t.name, 'pointerup', 160);
  });
  assert.deepEqual(t.log.commits.map((c) => c.value), [30]);
  assert.equal(t.log.inputs.at(-1)![0], 30);
  t.unmount();
});

test('a track under ⇧ holds the value to every tenth step', async () => {
  const t = mount(0.5, { min: 0, max: 1, step: 0.01 });
  drawAt(t.track, 1, 200, 24);
  await scrub(t.track, 100, [107, 113, 126], { shiftKey: true });
  assert.ok(t.log.inputs.every(([v]) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9), JSON.stringify(t.log.inputs));
  assert.equal(t.log.commits[0]!.value, 0.6);
  t.unmount();
});

test('onInput is not sent again for a value that did not change', async () => {
  const t = mount(0);
  await scrub(t.name, 100, [104, 104.5, 104.8, 106]);
  assert.deepEqual(t.log.inputs.map(([v]) => v), [2, 3]);
  t.unmount();
});

test('keys are left alone while a pointer gesture is live', async () => {
  const t = mount(0);
  await scrub(t.name, 100, [110], {}, false);
  await act(async () => key(t.track, 'keydown', 'ArrowUp'));
  await act(async () => key(t.track, 'keyup', 'ArrowUp'));
  await act(async () => pointer(t.name, 'pointerup', 110));
  assert.deepEqual(t.log.commits.map((c) => [c.value, c.gesture.split(':')[0]]), [[5, 'scrub']]);
  assert.ok(t.log.inputs.every(([, g]) => g.startsWith('scrub:')));
  t.unmount();
});

test('the same words said twice are heard twice: the region is really emptied, then set again', async () => {
  announce('Something else');
  const region = dom.document.querySelector('[data-pop-ui-announcer]')!;
  const seen: string[] = [];
  const watch = new dom.MutationObserver(() => seen.push(region.textContent ?? ''));
  watch.observe(region, { childList: true, subtree: true, characterData: true });
  announce('Size reset');
  await new Promise((done) => setTimeout(done, 0));
  announce('Size reset');
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(region.textContent, '', 'the second time, the region is emptied first');
  await new Promise((done) => setTimeout(done, AGAIN_AFTER + 20));
  assert.equal(region.textContent, 'Size reset', 'and the same words are written again');
  watch.disconnect();
  assert.deepEqual(seen.filter((text, i) => i === 0 || text !== seen[i - 1]), ['Size reset', '', 'Size reset']);

  const other = new HappyWindow().document as unknown as Document;
  announce('Size reset', other);
  assert.equal(other.querySelector('[data-pop-ui-announcer]')!.textContent, 'Size reset');
  assert.equal(dom.document.querySelectorAll('[data-pop-ui-announcer]').length, 1);
});

test('a held key that spans a scrub ends as its own commit when the scrub starts, and the scrub carries on from it', async () => {
  const t = mount(10, {}, { follow: false });
  await act(async () => key(t.track, 'keydown', 'ArrowUp'));
  await act(async () => key(t.track, 'keydown', 'ArrowUp', { repeat: true }));
  // The consumer has not drawn the held key's inputs (follow: false), so its `value` is still 10.
  await scrub(t.name, 100, [110], {}, false);
  assert.deepEqual(t.log.commits.map((c) => [c.from, c.value, c.gesture.split(':')[0]]), [[10, 12, 'key']], 'the key commits first');
  await act(async () => key(t.track, 'keyup', 'ArrowUp'));
  await act(async () => pointer(t.name, 'pointerup', 110));
  assert.deepEqual(
    t.log.commits.map((c) => [c.from, c.value, c.gesture.split(':')[0]]),
    [[10, 12, 'key'], [12, 17, 'scrub']],
    'the scrub starts where the key left the value, and the key up writes nothing over it',
  );
  t.unmount();
});

test('↑ ↓ in the focused field during a drag change nothing; a step typed before the drag commits before it', async () => {
  const t = mount(3);
  await act(async () => t.input.focus());
  await scrub(t.name, 100, [110], {}, false);
  await act(async () => key(t.input, 'keydown', 'ArrowUp'));
  await act(async () => key(t.input, 'keydown', 'ArrowDown'));
  await act(async () => pointer(t.name, 'pointerup', 110));
  assert.ok(t.log.inputs.every(([, g]) => g.startsWith('scrub:')), 'no input of the typing gesture');
  assert.deepEqual(t.log.commits.map((c) => [c.from, c.value]), [[3, 8]]);
  await act(async () => t.input.blur());
  assert.equal(t.log.commits.length, 1, 'leaving the field writes nothing over the scrub');

  await act(async () => t.input.focus());
  await act(async () => key(t.input, 'keydown', 'ArrowUp'));
  await scrub(t.name, 100, [110]);
  await act(async () => t.input.blur());
  assert.deepEqual(
    t.log.commits.slice(1).map((c) => [c.from, c.value, c.gesture.split(':')[0]]),
    [[8, 9, 'type'], [9, 14, 'scrub']],
  );
  t.unmount();
});

test('a value prop that is not a finite number sends no input during a scrub', async () => {
  const t = mount(NaN, {}, { follow: false });
  await scrub(t.name, 100, [110, 120, 130]);
  assert.deepEqual(t.log.inputs, []);
  assert.deepEqual(t.log.commits, []);
  t.unmount();
});

test('the hook speaks in the document the value is drawn in, not the global one', async () => {
  const other = new HappyWindow({ url: 'http://localhost/' });
  const doc = other.document as unknown as Document;
  const commits: Commit<number>[] = [];
  let hook: UseValue | null = null;
  function Probe() {
    const [value, setValue] = useState(42);
    const v = useValue({ label: 'Size', value, step: 1, resetValue: 0, onCommit: (c) => (commits.push(c), setValue(c.value)) });
    hook = v;
    return createElement('div', null, createElement('span', { 'data-part': 'name', ...v.scrubProps }, 'Size'), createElement('input', v.inputProps));
  }
  const host = doc.createElement('div');
  doc.body.append(host);
  const root = createRoot(host);
  act(() => root.render(createElement(Probe)));
  const before = dom.document.querySelectorAll('[data-pop-ui-announcer]').length;
  const globalText = announced();
  const name = host.querySelector('[data-part="name"]')!;
  await act(async () => name.dispatchEvent(new other.MouseEvent('dblclick', { bubbles: true }) as unknown as Event));
  assert.equal(commits.length, 1);
  assert.equal(doc.querySelector('[data-pop-ui-announcer]')?.textContent, 'Size reset');
  assert.equal(dom.document.querySelectorAll('[data-pop-ui-announcer]').length, before);
  assert.equal(announced(), globalText, 'nothing was said in the global document');
  assert.ok(hook);
  act(() => root.unmount());
  await other.happyDOM.close();
});

test('an undo that changes the value while the field has focus: the next ↑ steps from the value shown', async () => {
  let setFromOutside: (value: number) => void = () => {};
  const commits: Commit<number>[] = [];
  function Probe() {
    const [value, setValue] = useState(10);
    setFromOutside = setValue;
    const v = useValue({ label: 'Size', value, step: 1, resetValue: 0, onInput: setValue, onCommit: (c) => (commits.push(c), setValue(c.value)) });
    return createElement('input', { 'data-part': 'input', ...v.inputProps });
  }
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(createElement(Probe)));
  const input = host.querySelector('input') as HTMLInputElement;
  await act(async () => input.focus());
  await act(async () => key(input, 'keydown', 'ArrowUp'));
  await act(async () => key(input, 'keydown', 'Enter'));
  assert.deepEqual(commits.map((c) => [c.from, c.value]), [[10, 11]]);
  // The consumer's history undoes that step while the field keeps focus.
  await act(async () => setFromOutside(10));
  await act(async () => key(input, 'keydown', 'ArrowUp'));
  await act(async () => key(input, 'keydown', 'Enter'));
  assert.deepEqual(commits.map((c) => [c.from, c.value]), [[10, 11], [10, 11]], 'from the undone value, not from 11');
  act(() => root.unmount());
  host.remove();
});
