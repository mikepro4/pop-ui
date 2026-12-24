// ValueRow, rendered by React 19 over a small DOM: its group and names, every state it marks, a drag through the name
// that scrubs and commits once, the reset, K, its menu by a right click, ⇧ F10 and a long press, and the Custom row.
import { dom, drawAt, frame, implicitCapture, key, pointer } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import type { Commit } from './types.ts';
import { ValueRow, type ValueRowProps } from './value-row.ts';
import { mountTree, placeAt, sizeAll } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';

type Log = { inputs: number[]; commits: Commit<number>[]; cancels: number[]; keys: number };

const base = (more: Partial<ValueRowProps> = {}): ValueRowProps =>
  ({ label: 'Glow', look: 'track', min: 0, max: 2, step: 0.01, resetValue: 0, unit: 's', value: 0.64, onCommit() {}, ...more }) as ValueRowProps;

function row(start: number, more: Partial<ValueRowProps> = {}) {
  const log: Log = { inputs: [], commits: [], cancels: [], keys: 0 };
  function Probe() {
    const [value, setValue] = useState(start);
    return h(ValueRow, {
      ...base(more),
      value,
      onKey: () => void (log.keys += 1),
      onInput: (v: number) => {
        log.inputs.push(v);
        setValue(v);
      },
      onCommit: (c: Commit<number>) => {
        log.commits.push(c);
        setValue(c.value);
      },
      onCancel: (from: number) => {
        log.cancels.push(from);
        setValue(from);
      },
      ...more,
    } as ValueRowProps);
  }
  const t = mountTree(h(Probe));
  return { log, ...t, name: t.q('.pu-value-row__name'), root: t.q('.pu-value-row') };
}

async function drag(element: Element, from: number, moves: readonly number[], release = true) {
  await act(async () => pointer(element, 'pointerdown', from));
  for (const x of moves) {
    await act(async () => {
      pointer(element, 'pointermove', x);
      await frame();
    });
  }
  if (release) await act(async () => pointer(element, 'pointerup', moves.at(-1) ?? from));
}

const menu = () => dom.document.querySelector('[role="menu"]') as HTMLElement | null;
const lines = () => [...(menu()?.querySelectorAll('[role="menuitem"]') ?? [])].map((l) => (l.querySelector('.pu-menu__word')?.textContent ?? '') + (l.querySelector('.pu-menu__keys') ? ` ${l.querySelector('.pu-menu__keys')!.textContent}` : ''));

test('a group named by the visible name; the control labelled by it and described by the row’s states, in order', () => {
  const t = row(0.64, { about: 'How far the light reaches.', keyed: 'here', linked: 'Primary' });
  assert.equal(t.root.getAttribute('role'), 'group');
  const nameId = t.root.getAttribute('aria-labelledby')!;
  assert.equal(t.name.id, nameId);
  assert.equal(t.q('.pu-value-row__word').textContent, 'Glow');
  const slider = t.q('[role="slider"]');
  assert.equal(slider.getAttribute('aria-labelledby'), nameId);
  assert.equal(slider.getAttribute('aria-label'), null);
  assert.equal(slider.getAttribute('aria-valuetext'), '0.64 seconds');
  const said = dom.document.getElementById(slider.getAttribute('aria-describedby')!)!.textContent;
  assert.equal(said, 'How far the light reaches. A keyframe here. Follows Primary. Changed.');
  assert.equal(t.q('.pu-keyframe').getAttribute('aria-label'), 'Delete the keyframe: Glow');
  t.unmount();
});

test('every state the row marks: one data-state, with keyed, linked and changed also as their own marks', () => {
  const cases: [Partial<ValueRowProps>, string][] = [
    [{ value: 0 }, 'rest'],
    [{ value: 0.64 }, 'overridden'],
    [{ value: 0, linked: 'Primary' }, 'linked'],
    [{ keyed: 'here' }, 'keyed'],
    [{ keyed: 'some' }, 'between'],
    [{ mixed: true }, 'mixed'],
    [{ error: 'Too much' }, 'error'],
    [{ disabled: 'Set by a variable' }, 'disabled'],
    [{ loading: true }, 'loading'],
  ];
  for (const [more, state] of cases) {
    const t = mountTree(h(ValueRow, base(more)));
    assert.equal(t.q('.pu-value-row').getAttribute('data-state'), state, JSON.stringify(more));
    t.unmount();
  }
  const marks = mountTree(h(ValueRow, base({ keyed: 'some', linked: 'Primary', stacked: true })));
  const root = marks.q('.pu-value-row');
  assert.equal(root.getAttribute('data-keyed'), 'some');
  assert.equal(root.getAttribute('data-linked'), '');
  assert.equal(root.getAttribute('data-changed'), '');
  assert.equal(root.getAttribute('data-stacked'), '');
  assert.ok(marks.q('.pu-value-row__chain'), 'a chain after the name');
  marks.unmount();
  const unchanged = mountTree(h(ValueRow, base({ value: 0.64, changed: false })));
  assert.equal(unchanged.q('.pu-value-row').getAttribute('data-changed'), null, 'changed may be said by the consumer');
  unchanged.unmount();
  const none = mountTree(h(ValueRow, base({ value: 0.64, resetValue: NaN })));
  assert.equal(none.q('.pu-value-row').getAttribute('data-changed'), null, 'nor is it changed from no reset value');
  none.unmount();
});

test('the key slot’s column is kept on a row with no keys and no onKey', () => {
  const t = mountTree(h(ValueRow, base()));
  assert.ok(t.q('.pu-value-row__key'));
  same(t.q('.pu-keyframe'), null);
  t.unmount();
});

test('a drag through the name scrubs: many inputs, exactly one commit; the name marks scrubbing while it runs', async () => {
  const t = row(0.4, { look: 'field' });
  await drag(t.name, 100, [104, 120, 140], false);
  assert.equal(t.root.getAttribute('data-state'), 'scrubbing');
  assert.equal(t.log.commits.length, 0);
  await act(async () => pointer(t.name, 'pointerup', 140));
  assert.ok(t.log.inputs.length >= 3);
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual([t.log.commits[0]!.from, t.log.commits[0]!.value], [0.4, 0.6]);
  assert.match(t.log.commits[0]!.gesture, /^scrub:/);
  assert.notEqual(t.root.getAttribute('data-state'), 'scrubbing');
  t.unmount();
});

test('Esc during a scrub on the name commits nothing and puts the value back', async () => {
  const t = row(0.5);
  await drag(t.name, 100, [110, 130], false);
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.deepEqual(t.log.cancels, [0.5]);
  assert.equal(t.log.commits.length, 0);
  assert.equal(t.q('[role="slider"]').getAttribute('aria-valuenow'), '0.5');
  t.unmount();
});

test('a drag on the track inside the row is the same contract; a double-click on the name resets once', async () => {
  const t = row(0.5);
  const well = t.q('.pu-value__well');
  drawAt(well, 1, 200, 24);
  await drag(well, 10, [30, 60]);
  assert.equal(t.log.commits.length, 1);
  assert.match(t.log.commits[0]!.gesture, /^drag:/);
  await act(async () => t.name.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.equal(t.log.commits.length, 2);
  assert.equal(t.log.commits[1]!.value, 0);
  assert.equal(t.log.commits[1]!.label, 'Glow reset');
  t.unmount();
});

test('K with the pointer over the row keys the value once; K typed in a focused field types; K on the track keys', async () => {
  const t = row(0.5);
  await act(async () => void t.root.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerId: 1, relatedTarget: dom.document.body })));
  await act(async () => key(dom.document.body, 'keydown', 'k'));
  assert.equal(t.log.keys, 1);
  await act(async () => key(dom.document.body, 'keydown', 'k', { metaKey: true }));
  assert.equal(t.log.keys, 1, '⌘ K is not K');
  await act(async () => void t.root.dispatchEvent(new dom.PointerEvent('pointerout', { bubbles: true, pointerId: 1, relatedTarget: dom.document.body })));
  await act(async () => key(dom.document.body, 'keydown', 'k'));
  assert.equal(t.log.keys, 1, 'not once the pointer has left');
  await act(async () => key(t.q('[role="slider"]'), 'keydown', 'k'));
  assert.equal(t.log.keys, 2, 'the track with the keyboard on it');
  t.unmount();

  const field = row(0.5, { look: 'field' });
  await act(async () => void field.root.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerId: 1, relatedTarget: dom.document.body })));
  const input = field.q<HTMLInputElement>('input');
  await act(async () => input.focus());
  await act(async () => key(input, 'keydown', 'k'));
  assert.equal(field.log.keys, 0, 'a letter typed into the field stays the field’s');
  field.unmount();
});

test('a right click opens the default menu at the pointer and never the browser’s; each line is one thing', async () => {
  const t = row(0.5);
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 12, clientY: 14 });
  await act(async () => void t.name.dispatchEvent(event));
  assert.equal(event.defaultPrevented, true);
  assert.deepEqual(lines(), ['Reset to default', 'Add a keyframe K', 'Copy the value', 'Paste the value']);
  assert.ok(menu()!.querySelector('[role="separator"]'));
  await act(async () => (menu()!.querySelector('[data-pu-line="key"]') as HTMLElement).click());
  assert.equal(t.log.keys, 1);
  same(menu(), null);

  let copied = '';
  const clipboard = { writeText: async (text: string) => void (copied = text), readText: async () => '1.25s' };
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: clipboard });
  await act(async () => void t.name.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  await act(async () => (menu()!.querySelector('[data-pu-line="copy"]') as HTMLElement).click());
  assert.equal(copied, '0.50s', 'the number as written, with its unit');
  await act(async () => void t.name.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  await act(async () => {
    (menu()!.querySelector('[data-pu-line="paste"]') as HTMLElement).click();
    await new Promise((done) => setTimeout(done, 0));
  });
  assert.equal(t.log.commits.length, 1, 'paste is one commit');
  assert.equal(t.log.commits[0]!.value, 1.25);
  assert.match(t.log.commits[0]!.gesture, /^menu:/);
  t.unmount();
});

test('⇧ F10 opens the menu from the control with focus on its first line; Esc gives focus back to the control', async () => {
  const t = row(0.5);
  const slider = t.q('[role="slider"]');
  await act(async () => slider.focus());
  await act(async () => key(slider, 'keydown', 'F10', { shiftKey: true }));
  assert.ok(menu());
  assert.equal(dom.document.activeElement?.textContent, 'Reset to default');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'ArrowDown'));
  assert.equal(dom.document.activeElement?.querySelector('.pu-menu__word')?.textContent, 'Add a keyframe');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'End'));
  assert.equal(dom.document.activeElement?.textContent, 'Paste the value');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  same(menu(), null);
  same(dom.document.activeElement, slider);

  await act(async () => key(slider, 'keydown', 'ContextMenu'));
  assert.ok(menu(), 'the Menu key too');
  await act(async () => void dom.document.body.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true })));
  same(menu(), null, 'a press outside closes it');
  t.unmount();
});

test('menu={false}: no menu of its own, and still never the browser’s; a menu of the consumer’s own replaces the default', async () => {
  const none = row(0.5, { menu: false });
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  await act(async () => void none.name.dispatchEvent(event));
  assert.equal(event.defaultPrevented, true);
  same(menu(), null);
  none.unmount();

  let unlinked = 0;
  const own = row(0.5, { menu: [{ id: 'unlink', label: 'Unlink', onSelect: () => void (unlinked += 1) }] });
  await act(async () => void own.name.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.deepEqual(lines(), ['Unlink']);
  await act(async () => key(menu()!, 'keydown', 'u'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Enter'));
  assert.equal(unlinked, 1, 'typeahead, then ↵ runs the line');
  own.unmount();
});

test('a long press under a finger opens the menu, and its release does not focus the field', async () => {
  const t = row(0.5, { look: 'field' });
  await act(async () => pointer(t.name, 'pointerdown', 20, { pointerType: 'touch', pointerId: 7 }));
  await act(async () => new Promise((done) => setTimeout(done, 480)));
  assert.ok(menu(), 'the menu after 450 ms');
  await act(async () => pointer(t.name, 'pointerup', 20, { pointerType: 'touch', pointerId: 7 }));
  assert.ok(dom.document.activeElement !== t.q('input'), 'the field is not focused');
  assert.equal(t.log.commits.length, 0);
  await act(async () => key(menu()!, 'keydown', 'Escape'));

  await act(async () => pointer(t.name, 'pointerdown', 20, { pointerType: 'touch', pointerId: 8 }));
  await act(async () => pointer(t.name, 'pointermove', 40, { pointerType: 'touch', pointerId: 8 }));
  await act(async () => new Promise((done) => setTimeout(done, 480)));
  same(menu(), null, 'a finger that moved 8 px or more is a scrub, not a long press');
  await act(async () => pointer(t.name, 'pointerup', 40, { pointerType: 'touch', pointerId: 8 }));
  t.unmount();
});

test('ValueRow.Custom: the same housing; a double-click on its name is the consumer’s reset, and nothing scrubs', async () => {
  let resets = 0;
  const t = mountTree(
    h(ValueRow.Custom, { label: 'Blend', changed: true, onReset: () => void (resets += 1), children: h('button', { type: 'button', className: 'mine' }, 'Normal') }),
  );
  const root = t.q('.pu-value-row');
  assert.equal(root.getAttribute('data-state'), 'overridden');
  assert.equal(t.q('.pu-value-row__name').getAttribute('data-pu-cursor'), null);
  await act(async () => t.q('.pu-value-row__name').dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.equal(resets, 1);
  await act(async () => void t.q('.pu-value-row__name').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.deepEqual(lines(), ['Reset to default']);
  await act(async () => key(menu()!, 'keydown', 'Escape'));
  t.unmount();
});

test('on a focused track only a plain K keys the value: ⌘ K, Ctrl K and ⌥ K do not', async () => {
  const t = row(0.5);
  const slider = t.q<HTMLElement>('[role="slider"]');
  await act(async () => slider.focus());
  for (const held of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }]) await act(async () => key(slider, 'keydown', 'k', held));
  assert.equal(t.log.keys, 0, 'a K with a modifier is some other command');
  await act(async () => key(slider, 'keydown', 'K'));
  assert.equal(t.log.keys, 1);
  t.unmount();
});

test('a line of the menu runs after focus is back on the control, so what it opens returns focus there', async () => {
  let focusWhenRun: Element | null = null;
  const t = row(0.5, { menu: [{ id: 'mine', label: 'Mine', onSelect: () => void (focusWhenRun = dom.document.activeElement) }] });
  const slider = t.q<HTMLElement>('[role="slider"]');
  await act(async () => slider.focus());
  await act(async () => key(slider, 'keydown', 'F10', { shiftKey: true }));
  assert.equal(dom.document.activeElement?.getAttribute('role'), 'menuitem');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Enter'));
  same(menu(), null);
  same(focusWhenRun, slider, 'focus was given back before the line ran');
  t.unmount();
});

test('a pen held still on the name opens the menu too; a hold on the diamond opens the diamond’s menu, not the row’s', async () => {
  const t = row(0.5, { look: 'field' });
  await act(async () => pointer(t.name, 'pointerdown', 20, { pointerType: 'pen' }));
  await act(async () => new Promise((done) => setTimeout(done, 480)));
  assert.deepEqual(lines(), ['Reset to default', 'Add a keyframe K', 'Copy the value', 'Paste the value'], 'the row’s menu');
  await act(async () => pointer(t.name, 'pointerup', 20, { pointerType: 'pen' }));
  assert.equal(t.log.commits.length, 0);
  await act(async () => key(menu()!, 'keydown', 'Escape'));

  const diamond = t.q<HTMLButtonElement>('.pu-keyframe');
  await act(async () => pointer(diamond, 'pointerdown', 5, { pointerType: 'touch' }));
  await act(async () => new Promise((done) => setTimeout(done, 480)));
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1, 'one menu');
  assert.deepEqual(lines(), ['Add a keyframe K'], 'the diamond’s');
  await act(async () => pointer(diamond, 'pointerup', 5, { pointerType: 'touch' }));
  await act(async () => void diamond.dispatchEvent(new dom.PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' })));
  assert.equal(t.log.keys, 0, 'the release’s click is not a press');
  await act(async () => key(menu()!, 'keydown', 'Escape'));
  t.unmount();
});

/** The tooltip of a name, after the pointer rests on it. */
async function nameTip(t: { q: (selector: string) => HTMLElement }): Promise<HTMLElement | null> {
  await act(async () => pointer(t.q('.pu-value-row__name'), 'pointerover', 10));
  await act(async () => new Promise((done) => setTimeout(done, 400)));
  return dom.document.querySelector<HTMLElement>('[role="tooltip"]');
}

test('the name’s tooltip: the name, then K beside what it does when the slot can be pressed, then the sentence', async () => {
  const t = row(0.5, { about: 'How far the light reaches.' });
  const tip = (await nameTip(t))!;
  assert.deepEqual([...tip.children].map((line) => line.textContent), ['Glow', 'Add a keyframeK', 'How far the light reaches.']);
  assert.equal(tip.querySelector('kbd')?.textContent, 'K');
  assert.equal(tip.getAttribute('aria-hidden'), 'true', 'its words are the row’s name and description already');
  t.unmount();

  const here = row(0.5, { keyed: 'here' });
  assert.equal((await nameTip(here))!.children[1]?.textContent, 'Delete the keyframeK');
  here.unmount();

  const none = mountTree(h(ValueRow, { ...base(), about: 'Plain.' }));
  assert.deepEqual([...(await nameTip(none))!.children].map((line) => line.textContent), ['Glow', 'Plain.'], 'no slot to press, no K');
  none.unmount();
});

test('the name’s tooltip stands at the line’s start, away from the control (the right in a right-to-left row), else below', async () => {
  const undo = sizeAll('pu-tooltip', 120, 40);
  const place = async (dir: 'ltr' | 'rtl', left: number) => {
    const t = mountTree(h('div', { dir }, h(ValueRow, { ...base() })));
    placeAt(t.q('.pu-value-row__name'), { left, top: 300, width: 76, height: 20 });
    const side = (await nameTip(t))?.getAttribute('data-side') ?? null;
    t.unmount();
    return side;
  };
  assert.equal(await place('ltr', 400), 'left', 'left to right: its start is the left');
  assert.equal(await place('rtl', 700), 'right', 'right to left: its start is the right, never over the control');
  assert.equal(await place('rtl', 900), 'bottom', 'no room at the start: below the name, not over its control');
  assert.equal(await place('ltr', 20), 'bottom', 'the same at the left edge');
  undo();
});

test('a finger that lands on the name’s word scrubs: many inputs and one commit, though the word held the pointer first', async () => {
  const t = row(0.5);
  const word = t.q('.pu-value-row__word');
  implicitCapture(t.name, word);
  await act(async () => pointer(word, 'pointerdown', 40, { pointerType: 'touch' }));
  for (const x of [52, 64, 76, 88, 100]) {
    await act(async () => {
      pointer(word, 'pointermove', x, { pointerType: 'touch' });
      await frame();
    });
  }
  await act(async () => pointer(word, 'pointerup', 100, { pointerType: 'touch' }));
  assert.ok(t.log.inputs.length >= 3, `inputs ${t.log.inputs.length}`);
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual(t.log.cancels, []);
  t.unmount();
});

test('the diamond says K only where the row listens for it: not in a disabled row, not in a row without onKey', async () => {
  const live = row(0.5, { keyed: 'some' });
  assert.equal(live.q('.pu-keyframe').getAttribute('aria-keyshortcuts'), 'K', 'a row with onKey');
  live.unmount();
  const off = row(0.5, { keyed: 'some', disabled: true });
  assert.equal(off.q('.pu-keyframe').getAttribute('aria-keyshortcuts'), null, 'a disabled row hears no K');
  await act(async () => pointer(off.q('.pu-keyframe'), 'pointerover', 10));
  await act(async () => new Promise((done) => setTimeout(done, 400)));
  assert.ok(dom.document.querySelector('[role="tooltip"]'), 'its tooltip');
  same(dom.document.querySelector('[role="tooltip"] .pu-tooltip__keys'), null, 'without K');
  off.unmount();
  const shown = mountTree(h(ValueRow, { ...base(), keyed: 'some' }));
  assert.ok(shown.q('.pu-keyframe'), 'the slot shows the keys elsewhere');
  assert.equal(shown.q('.pu-keyframe').getAttribute('aria-keyshortcuts'), null, 'nothing to press, no K');
  shown.unmount();
});

test('after a hold, focus is on the menu once the finger lifts, so Esc closes it', async () => {
  // Chrome, after a touch hold: pointerup, touchend, then mouse events made for pages that know no touch (a mousedown
  // on what is under the finger, which takes focus), mouseup, click. The menu cancels the touchend, which stops them.
  const t = row(0.5, { look: 'field' });
  await act(async () => pointer(t.name, 'pointerdown', 20, { pointerType: 'touch' }));
  await act(async () => new Promise((done) => setTimeout(done, 480)));
  assert.ok(menu());
  assert.ok(menu()!.contains(dom.document.activeElement), 'the menu has focus as it opens');
  await act(async () => pointer(t.name, 'pointerup', 20, { pointerType: 'touch' }));
  const lift = new dom.Event('touchend', { bubbles: true, cancelable: true });
  await act(async () => void t.name.dispatchEvent(lift));
  assert.equal(lift.defaultPrevented, true, 'the lift is cancelled: no mouse events follow it');
  assert.ok(menu()!.contains(dom.document.activeElement), 'focus is still in the menu');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  same(menu(), null, 'Esc closed it');
  t.unmount();
});

test('after a hold whose lift cannot be cancelled, the click that follows gives focus back to the menu', async () => {
  // The mousedown a browser adds after the lift takes focus from the menu; the click after it gives it back.
  const u = row(0.5, { look: 'field' });
  await act(async () => pointer(u.name, 'pointerdown', 20, { pointerType: 'touch' }));
  await act(async () => new Promise((done) => setTimeout(done, 480)));
  await act(async () => pointer(u.name, 'pointerup', 20, { pointerType: 'touch' }));
  const lift = new dom.Event('touchend', { bubbles: true, cancelable: false });
  await act(async () => void u.name.dispatchEvent(lift));
  assert.equal(lift.defaultPrevented, false);
  await act(async () => (dom.document.activeElement as HTMLElement | null)?.blur());
  assert.ok(!menu()!.contains(dom.document.activeElement), 'the mousedown took focus');
  await act(async () => void u.name.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
  assert.ok(menu()!.contains(dom.document.activeElement), 'focus is in the menu again');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  same(menu(), null, 'Esc closed it');
  u.unmount();
});

// The diamond's menu is drawn at the end of the body, but in React's tree it sits inside the row: what happens in it
// must reach none of the row's own handlers.
const menus = () => dom.document.querySelectorAll('[role="menu"]').length;
async function diamondMenu(t: ReturnType<typeof row>): Promise<HTMLElement> {
  await act(async () => void t.q('.pu-keyframe').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 10 })));
  assert.equal(menus(), 1, 'the diamond’s menu');
  assert.deepEqual(lines(), ['Add a keyframe K']);
  return menu()!.querySelector<HTMLElement>('[role="menuitem"]')!;
}

test('a right click on a line of the diamond’s menu runs that line and opens no row menu', async () => {
  const t = row(0.5);
  const line = await diamondMenu(t);
  await act(async () => void line.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.equal(t.log.keys, 1, 'the line ran');
  assert.equal(menus(), 0, 'and no row menu opened after it');
  t.unmount();
});

test('a finger held on a line of the diamond’s menu starts no hold of the row: no row menu, no scrub', async () => {
  const t = row(0.5);
  const line = await diamondMenu(t);
  await act(async () => pointer(line, 'pointerdown', 20, { pointerType: 'touch' }));
  await act(async () => new Promise((done) => setTimeout(done, 480)));
  assert.equal(menus(), 1, 'still only the diamond’s menu');
  assert.deepEqual(lines(), ['Add a keyframe K']);
  assert.deepEqual(t.log.inputs, [], 'no scrub');
  await act(async () => pointer(line, 'pointerup', 20, { pointerType: 'touch' }));
  t.unmount();
});

test('⇧ F10 on a line of the diamond’s menu does not open the row’s menu, and keys nothing', async () => {
  const t = row(0.5);
  const line = await diamondMenu(t);
  await act(async () => key(line, 'keydown', 'F10', { shiftKey: true }));
  assert.equal(menus(), 1, 'still only the diamond’s menu');
  assert.deepEqual(lines(), ['Add a keyframe K']);
  assert.equal(t.log.keys, 0);
  await act(async () => key(line, 'keydown', 'Escape'));
  t.unmount();
});

// K with the keyboard on a consumer's own control.
async function pressK(control: ReturnType<typeof h>, more: Record<string, unknown> = {}, presses: { repeat?: boolean; metaKey?: boolean }[] = [{}]) {
  let keys = 0;
  const t = mountTree(h(ValueRow.Custom, { label: 'Own', onKey: () => void (keys += 1), ...more, children: control }));
  const el = t.q('.pu-value-row__control > *');
  await act(async () => el.focus());
  const prevented: boolean[] = [];
  for (const press of presses) {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'k', ...press });
    await act(async () => void el.dispatchEvent(event));
    prevented.push(event.defaultPrevented);
  }
  t.unmount();
  return { keys, prevented };
}

test('Custom: K on a control that takes no letters is the row’s key, once however long it is held', async () => {
  assert.deepEqual(await pressK(h('button', null, 'Own'), {}, [{}, { repeat: true }, { repeat: true }]), { keys: 1, prevented: [true, false, false] });
  assert.deepEqual(await pressK(h('input', { type: 'checkbox' })), { keys: 1, prevented: [true] });
  assert.deepEqual(await pressK(h('button', null, 'Own'), {}, [{ metaKey: true }]), { keys: 0, prevented: [false] });
});

test('Custom: K typed into a text, a list or editable words of the consumer’s own is the letter', async () => {
  for (const [what, control] of Object.entries({
    input: h('input', null),
    textarea: h('textarea', null),
    select: h('select', null, h('option', null, 'Kind')),
    contenteditable: h('div', { contentEditable: true, suppressContentEditableWarning: true, tabIndex: 0 }, 'Words'),
  }))
    assert.deepEqual(await pressK(control), { keys: 0, prevented: [false] }, what);
});

test('Custom: K in a row that is off makes no key, nor where the control answered it itself', async () => {
  assert.equal((await pressK(h('button', null, 'Own'), { disabled: true })).keys, 0);
  assert.equal((await pressK(h('button', null, 'Own'), { disabled: 'Locked' })).keys, 0);
  assert.equal((await pressK(h('button', { onKeyDown: (event: { preventDefault(): void }) => event.preventDefault() }, 'Own'))).keys, 0);
});

test('under a finger, where a tap opens the Dial, an error or the reason it is off is written on the row', () => {
  const at = (more: Partial<ValueRowProps>) => {
    const t = mountTree(h('div', { 'data-density': 'touch' }, h(ValueRow, base(more))));
    const row = t.q('.pu-value-row');
    assert.ok(row.hasAttribute('data-dial'), 'the one-line form');
    return { why: row.querySelector('.pu-value-row__head > .pu-value-row__why'), state: row.getAttribute('data-state'), row };
  };
  const wrong = at({ error: 'Longer than the scene' });
  assert.deepEqual([wrong.why?.textContent, wrong.state], ['Longer than the scene', 'error']);
  assert.equal(wrong.why?.getAttribute('aria-hidden'), 'true', 'a reader has it from the value’s description, once');
  const described = wrong.row.querySelector('.pu-value-row__readout')!.getAttribute('aria-describedby')!;
  assert.match(dom.document.getElementById(described)!.textContent!, /Longer than the scene\./);
  const off = at({ disabled: 'Choose a light first' });
  assert.deepEqual([off.why?.textContent, off.state], ['Choose a light first', 'disabled']);
  assert.equal(at({ disabled: true }).why, null, 'nothing is said of a row that is off without a reason');
  assert.equal(at({}).why, null);
});

const HELD = [
  { value: 24, count: 3 },
  { value: 32, count: 12 },
  { value: 40, count: 1 },
  { value: 48, count: 3 },
  { value: 0, count: 0 },
  { value: 56, count: 1 },
];
const heldIn = (root: ParentNode): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('.pu-held__value')];

test('a value held by many: the most first, the rest in a menu, a press tells which to keep and changes nothing itself', async () => {
  const kept: number[] = [];
  const t = row(24, { unit: 'px', max: 100, step: 1, held: HELD, onKeep: (v) => void kept.push(v) });
  assert.equal(t.q('[role="slider"]').getAttribute('aria-valuetext'), 'Mixed', 'mixed by itself');
  // Those held by as many keep their order; one that nothing holds is not there.
  assert.deepEqual(heldIn(t.root).map((el) => el.getAttribute('aria-label') ?? el.textContent), ['32 px, 12 of 20', '24 px, 3 of 20', '48 px, 3 of 20', '2 more']);
  await act(async () => heldIn(t.root)[0]!.click());
  await act(async () => heldIn(t.root)[3]!.click());
  assert.deepEqual(lines(), ['40 px', '56 px']);
  await act(async () => (menu()!.querySelectorAll('[role="menuitem"]')[1] as HTMLElement).click());
  assert.deepEqual(kept, [32, 56]);
  assert.equal(t.log.commits.length, 0);
});

test('one value, or none, and the row is as ever; four are all drawn, since “1 more” would take the place of the fourth', () => {
  const one = row(24, { held: [{ value: 24, count: 9 }], onKeep() {} });
  assert.equal(heldIn(one.root).length, 0);
  assert.equal(one.q('[role="slider"]').getAttribute('aria-valuetext'), '24.00 seconds');
  const four = row(24, { held: HELD.slice(0, 4), onKeep() {} });
  assert.equal(heldIn(four.root).length, 4);
});

test('the held values are one stop of ⇥, walked by the arrows; kept by the keyboard, the focus goes on to the control', async () => {
  function Probe() {
    const [held, setHeld] = useState([{ value: 'left', count: 2 }, { value: 'right', count: 5, label: 'Right' }]);
    return h(ValueRow.Custom<string>, { label: 'Side', held, onKeep: (value) => setHeld([{ value, count: 7 }]), children: h('button', { type: 'button', id: 'control' }, 'Mixed') });
  }
  const t = mountTree(h(Probe));
  const [right, left] = heldIn(t.q('.pu-value-row'));
  assert.deepEqual([right!.tabIndex, left!.tabIndex], [0, -1]);
  await act(async () => right!.focus());
  await act(async () => key(right!, 'keydown', 'ArrowRight'));
  same(dom.document.activeElement, left);
  assert.deepEqual([right!.tabIndex, left!.tabIndex], [-1, 0]);
  await act(async () => left!.click());
  assert.equal(heldIn(t.q('.pu-value-row')).length, 0);
  assert.equal(dom.document.activeElement?.id, 'control');
});

test('the focus goes on to the control once: from then on the row, drawn anew, takes it from nobody', async () => {
  let again = (): void => {};
  const kept: number[] = [];
  function Probe() {
    const [held, setHeld] = useState([{ value: 5, count: 2 }, { value: 24, count: 17 }]);
    const [n, setN] = useState(0);
    again = () => setN(n + 1);
    const keep = (value: number): void => (kept.push(value), setHeld([{ value, count: 19 }]));
    return h(ValueRow, { ...base({ step: 1, max: 100 }), value: held[0]!.value, held, onKeep: keep } as ValueRowProps);
  }
  const t = mountTree(h(Probe));
  const [most] = heldIn(t.q('.pu-value-row'));
  await act(async () => most!.focus());
  await act(async () => most!.click());
  assert.deepEqual(kept, [24]);
  const control = dom.document.activeElement as HTMLElement;
  assert.ok(t.q('.pu-value-row').contains(control), 'the control has it');
  // A press on the page, and then the page is drawn anew for a reason of its own.
  await act(async () => control.blur());
  same(dom.document.activeElement, dom.document.body);
  await act(async () => again());
  same(dom.document.activeElement, dom.document.body);
});

test('a drag that sets one value for all keeps the room of the held values until the hand lets go, and none is kept by it', async () => {
  const kept: number[] = [];
  function Probe() {
    const [value, setValue] = useState<number | null>(null);
    const held = value === null ? [{ value: 1, count: 2 }, { value: 2, count: 1 }] : [{ value, count: 3 }];
    return h(ValueRow, { ...base({ step: 1, max: 100 }), value: value ?? 1, held, onKeep: (v: number) => void kept.push(v), onInput: setValue, onCommit: (c: Commit<number>) => setValue(c.value), onCancel: () => setValue(null) } as ValueRowProps);
  }
  const t = mountTree(h(Probe));
  await drag(t.q('.pu-value-row__name'), 0, [10, 20], false);
  assert.equal(heldIn(t.q('.pu-value-row')).length, 2);
  assert.ok(t.q('.pu-held').hasAttribute('data-busy'));
  heldIn(t.q('.pu-value-row'))[0]!.click();
  assert.equal(kept.length, 0);
  await act(async () => pointer(t.q('.pu-value-row__name'), 'pointerup', 20));
  assert.equal(heldIn(t.q('.pu-value-row')).length, 0);
});
