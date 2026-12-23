// Segmented: a radio group of a few words. A press is one commit and a press on the chosen one none; the arrows move
// focus and choice as one gesture, a held one stopping at the ends; mixed, off with and without a reason, loading; its
// place in a ValueRow.Custom.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { same } from './safe-assert.test-helper.ts';
import { Popover } from './popover.ts';
import { Segmented, type SegmentedProps } from './segmented.ts';
import type { Commit } from './types.ts';
import { ValueRow, type CustomRowProps } from './value-row.ts';

afterEach(() => cleanup());

type Heard = { inputs: [string, string][]; commits: Commit<string>[]; cancels: [string, string][] };
const heard = (): Heard => ({ inputs: [], commits: [], cancels: [] });
const FITS = [{ value: 'fill', label: 'Fill' }, { value: 'fit', label: 'Fit' }, { value: 'crop', label: 'Crop' }];

function Chooser(props: Partial<SegmentedProps> & { heard: Heard; start?: string; row?: Partial<CustomRowProps> }) {
  const { heard: to, start = 'fill', row, ...more } = props;
  const [value, setValue] = useState(start);
  const part = h(Segmented, {
    label: 'Fit',
    options: FITS,
    ...more,
    value,
    defaultValue: undefined,
    onInput: (v: string, g: string) => to.inputs.push([v, g]),
    onCommit: (c: Commit<string>) => {
      to.commits.push(c);
      setValue(c.value);
    },
    onCancel: (v: string, g: string) => to.cancels.push([v, g]),
  });
  return row ? h(ValueRow.Custom, { label: 'Row', ...row, children: part }) : part;
}
const segments = () => Array.from(dom.document.querySelectorAll<HTMLButtonElement>('.pu-segmented__segment'));
const chosen = () => dom.document.querySelector('[data-chosen]')?.textContent ?? null;
const inHand = () => dom.document.activeElement?.textContent ?? '';
const key = (name: string, more: { repeat?: boolean } = {}) => fire(dom.document.activeElement!, new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more }));
const up = (name: string) => fire(dom.document.activeElement!, new dom.KeyboardEvent('keyup', { bubbles: true, cancelable: true, key: name }));

test('a radio group named by its label, each segment a radio, one tab stop', () => {
  const m = mount(h(Chooser, { heard: heard(), start: 'fit' }));
  const group = m.find('[role="radiogroup"]')!;
  assert.equal(group.getAttribute('aria-label'), 'Fit');
  assert.deepEqual(segments().map((s) => [s.getAttribute('role'), s.getAttribute('aria-checked'), s.tabIndex]), [['radio', 'false', -1], ['radio', 'true', 0], ['radio', 'false', -1]]);
  assert.equal(m.find('.pu-segmented')!.getAttribute('data-state'), 'rest');
});

test('a press on another segment is one commit with from, a "set:" gesture and the label; on the chosen one, none', () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  press(segments()[2]!);
  press(segments()[2]!);
  assert.equal(to.commits.length, 1);
  const c = to.commits[0]!;
  assert.deepEqual([c.value, c.from, c.label], ['crop', 'fill', 'Fit']);
  assert.match(c.gesture, /^set:\d+$/);
  assert.equal(chosen(), 'Crop');
  assert.deepEqual([to.inputs, to.cancels], [[], []]);
});

test('an arrow moves focus and the choice: one input as it goes down, one commit as it comes up; it wraps', () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  focusByKeys(segments()[0]!);
  key('ArrowRight');
  assert.equal(inHand(), 'Fit', 'focus moved at the time of the key');
  assert.equal(to.commits.length, 0);
  up('ArrowRight');
  key('ArrowLeft');
  up('ArrowLeft');
  key('ArrowUp');
  up('ArrowUp');
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['fill', 'fit'], ['fit', 'fill'], ['fill', 'crop']]);
  assert.match(to.commits[0]!.gesture, /^key:/);
  assert.equal(inHand(), 'Crop');
});

test('a held arrow is one gesture that stops at the end, one commit on key up; Esc takes it back with its focus', () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  focusByKeys(segments()[0]!);
  key('ArrowRight');
  for (let i = 0; i < 5; i += 1) key('ArrowRight', { repeat: true });
  up('ArrowRight');
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['fill', 'crop']]);
  key('ArrowLeft');
  key('ArrowLeft', { repeat: true });
  assert.equal(chosen(), 'Fill');
  key('Escape');
  assert.equal(to.commits.length, 1);
  assert.deepEqual(to.cancels.map(([v]) => v), ['crop']);
  assert.equal(chosen(), 'Crop');
  assert.equal(inHand(), 'Crop');
  up('ArrowLeft');
  assert.equal(to.commits.length, 1, 'its release commits nothing');
});

test('arrows held together that come back where they began are a cancel; mixed, a commit: it is new to some of them', () => {
  for (const mixed of [false, true]) {
    const to = heard();
    const m = mount(h(Chooser, { heard: to, mixed }));
    focusByKeys(segments()[0]!);
    key('ArrowRight');
    key('ArrowLeft');
    up('ArrowLeft');
    up('ArrowRight');
    assert.deepEqual([to.commits.map((c) => c.value), to.cancels.length], mixed ? [['fill'], 0] : [[], 1]);
    m.unmount();
  }
});

test('in a right-to-left page ← goes on and → goes back; ↓ goes on in both', () => {
  const to = heard();
  mount(h(Chooser, { heard: to }), (host) => host.setAttribute('dir', 'rtl'));
  focusByKeys(segments()[0]!);
  for (const name of ['ArrowLeft', 'ArrowRight', 'ArrowDown']) {
    key(name);
    up(name);
  }
  assert.deepEqual(to.commits.map((c) => c.value), ['fit', 'fill', 'fit']);
});

test('Home and End go to the ends, past a segment that is off; an arrow passes over it', () => {
  const to = heard();
  mount(h(Chooser, { heard: to, options: [{ value: 'fill', label: 'Fill' }, { value: 'fit', label: 'Fit', disabled: 'Not here' }, { value: 'crop', label: 'Crop' }, { value: 'tile', label: 'Tile', disabled: true }] }));
  focusByKeys(segments()[0]!);
  key('End');
  up('End');
  assert.equal(inHand(), 'Crop');
  key('Home');
  up('Home');
  key('ArrowRight');
  up('ArrowRight');
  assert.deepEqual(to.commits.map((c) => c.value), ['crop', 'fill', 'crop']);
  press(segments()[1]!);
  assert.equal(to.commits.length, 3);
  assert.equal(segments()[1]!.getAttribute('aria-disabled'), 'true');
  assert.equal(dom.document.getElementById(segments()[1]!.getAttribute('aria-describedby')!)?.textContent, 'Not here');
});

test('a press while an arrow is held commits the arrow’s step first, and begins from it', () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  focusByKeys(segments()[0]!);
  key('ArrowRight');
  press(segments()[2]!);
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['fill', 'fit'], ['fit', 'crop']]);
});

test('going away with an arrow held takes it back: one cancel, no commit; turned off, the same', () => {
  const to = heard();
  const m = mount(h(Chooser, { heard: to }));
  focusByKeys(segments()[0]!);
  key('ArrowRight');
  m.unmount();
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 1]);
  const again = heard();
  const n = mount(h(Chooser, { heard: again }));
  focusByKeys(segments()[0]!);
  key('ArrowRight');
  n.render(h(Chooser, { heard: again, disabled: 'Locked' }));
  assert.deepEqual([again.commits.length, again.cancels.length], [0, 1]);
});

test('mixed: no segment chosen, said as Mixed; any press commits, the value it was given too', () => {
  const to = heard();
  const m = mount(h(Chooser, { heard: to, mixed: true }));
  assert.equal(chosen(), null);
  assert.equal(m.find('.pu-segmented')!.getAttribute('data-state'), 'mixed');
  assert.equal(dom.document.getElementById(m.find('[role="radiogroup"]')!.getAttribute('aria-describedby')!)?.textContent, 'Mixed');
  assert.equal(segments()[0]!.tabIndex, 0, 'the first is the tab stop');
  press(segments()[0]!);
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['fill', 'fill']]);
});

test('off natively nothing takes focus; off with a reason it is focused and described, and nothing changes', () => {
  const to = heard();
  const m = mount(h(Chooser, { heard: to, disabled: true }));
  assert.ok(segments().every((s) => s.disabled));
  m.render(h(Chooser, { heard: to, disabled: 'Only for a picture' }));
  assert.ok(segments().every((s) => !s.disabled && s.getAttribute('aria-disabled') === 'true'));
  const group = m.find('[role="radiogroup"]')!;
  assert.equal(dom.document.getElementById(group.getAttribute('aria-describedby')!)?.textContent, 'Only for a picture');
  focusByKeys(segments()[0]!);
  key('ArrowRight');
  up('ArrowRight');
  press(segments()[1]!);
  assert.deepEqual([to.commits.length, to.inputs.length], [0, 0]);
});

test('loading: a still well, busy, with nothing to press; the words keep its width', () => {
  const m = mount(h(Chooser, { heard: heard(), loading: true }));
  assert.equal(m.find('[role="radiogroup"]')!.getAttribute('aria-busy'), 'true');
  assert.equal(m.all('button').length, 0);
  assert.equal(m.all('.pu-segmented__segment').length, 3);
});

test('uncontrolled it keeps the choice; plain strings are their own words; a form gets the value', () => {
  const commits: string[] = [];
  const m = mount(h(Segmented, { label: 'Unit', name: 'unit', defaultValue: 'px', options: ['px', 'em'], onCommit: (c) => void commits.push(c.value) }));
  press(segments()[1]!);
  assert.deepEqual([commits, chosen(), m.find<HTMLInputElement>('input[type="hidden"]')!.value], [['em'], 'em', 'em']);
});

test('an icon’s segment is named by its name; five options are few enough, and more warn once', () => {
  const warned = mock.method(console, 'warn', () => {});
  try {
    const options = ['a', 'b', 'c', 'd', 'e', 'f'].map((value) => ({ value, icon: h('i'), name: `Side ${value}` }));
    const m = mount(h(Segmented, { label: 'Side', defaultValue: 'a', options: options.slice(0, 5), onCommit() {} }));
    assert.equal(segments()[1]!.getAttribute('aria-label'), 'Side b');
    assert.equal(warned.mock.callCount(), 0);
    m.render(h(Segmented, { label: 'Side', defaultValue: 'a', options, onCommit() {} }));
    m.render(h(Segmented, { label: 'Side', defaultValue: 'a', options, onCommit() {} }));
    assert.equal(warned.mock.callCount(), 1);
    assert.match(String(warned.mock.calls[0]!.arguments[0]), /Segmented "Side" has 6 options.*Select/);
  } finally {
    warned.mock.restore();
  }
});

test('a segment’s key is said, and shown in its tooltip with its name, as the platform writes it; a word with none has no tooltip', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const os = dom.document.documentElement.getAttribute('data-os');
  try {
    for (const [on, aria, tiles] of [['mac', 'Meta+1', ['⌘', '1']], ['windows', 'Control+1', ['Ctrl', '1']]] as const) {
      dom.document.documentElement.setAttribute('data-os', on);
      mount(h(Chooser, { heard: heard(), options: [{ value: 'fill', label: 'Fill', keys: '⌘ 1' }, { value: 'fit', label: 'Fit' }] }));
      assert.deepEqual(segments().map((s) => s.getAttribute('aria-keyshortcuts')), [aria, null], on);
      const rest = (s: Element): void => {
        fire(s, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
        act(() => mock.timers.tick(400));
      };
      rest(segments()[1]!);
      assert.ok(dom.document.querySelector('.pu-tooltip') === null, on);
      rest(segments()[0]!);
      const tip = dom.document.querySelector('.pu-tooltip')!;
      assert.equal(tip.querySelector('.pu-tooltip__name')!.textContent, 'Fill');
      assert.deepEqual([...tip.querySelectorAll('.pu-key-tile')].map((x) => x.textContent), tiles);
      cleanup();
    }
  } finally {
    mock.timers.reset();
    if (os === null) dom.document.documentElement.removeAttribute('data-os');
    else dom.document.documentElement.setAttribute('data-os', os);
  }
});

test('Space presses the segment in focus, and neither it nor ↵ reaches the application', () => {
  mount(h(Chooser, { heard: heard() }));
  let app = 0;
  const listen = () => (app += 1);
  dom.addEventListener('keydown', listen);
  focusByKeys(segments()[0]!);
  key(' ');
  key('Enter');
  assert.equal(app, 0);
  key('x');
  assert.equal(app, 1, 'a key it does not use goes on');
  dom.removeEventListener('keydown', listen);
});

test('in a ValueRow.Custom: named by the row, as wide as its place, tinted when keyed; K on it is the row’s key, once', () => {
  let keyed = 0;
  const m = mount(h(Chooser, { heard: heard(), row: { label: 'Fit', keyed: 'here', onKey: () => (keyed += 1), about: 'How it fits' } }));
  const group = m.find('[role="radiogroup"]')!;
  assert.equal(dom.document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent, 'Fit');
  assert.match(dom.document.getElementById(group.getAttribute('aria-describedby')!)?.textContent ?? '', /How it fits.*keyframe here/i);
  const root = m.find('.pu-segmented')!;
  assert.deepEqual([root.getAttribute('data-fill'), root.getAttribute('data-keyed')], ['true', 'here']);
  // The pointer over the row too: one press of the key is one call.
  fire(m.find('.pu-value-row')!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  focusByKeys(segments()[0]!);
  typeKey(segments()[0]!, 'k');
  assert.equal(keyed, 1);
});

test('in a row that is off it is off, with the row’s reason; a right click on it opens the row’s menu', () => {
  const to = heard();
  const m = mount(h(Chooser, { heard: to, row: { disabled: 'Locked by the layer' } }));
  assert.equal(segments()[0]!.getAttribute('aria-disabled'), 'true');
  press(segments()[1]!);
  assert.equal(to.commits.length, 0);
  m.render(h(Chooser, { heard: to, row: {} }));
  rightClick(segments()[1]!);
  assert.equal(m.find('.pu-menu__line')?.textContent, 'Reset to default');
});

test('in a popover or a sheet opened from a row it is not the row’s control: its own label, and not off with the row', () => {
  for (const density of ['compact', 'touch']) {
    const inside = h(Popover, { label: 'More', defaultOpen: true, trigger: h('button', null, 'More'), children: h(Segmented, { label: 'Inner', defaultValue: 'x', options: ['x', 'y'], onCommit() {} }) });
    const m = mount(h(ValueRow.Custom, { label: 'Outer', disabled: 'Locked', keyed: 'here', children: inside }), (host) => host.setAttribute('data-density', density));
    const group = m.find('[role="radiogroup"]')!;
    assert.deepEqual([group.getAttribute('aria-label'), group.getAttribute('aria-labelledby'), group.getAttribute('aria-disabled')], ['Inner', null, null], density);
    assert.equal(m.find('.pu-segmented')!.getAttribute('data-keyed'), null);
    m.unmount();
  }
});

test('alone, a right click on it never shows the browser’s menu, and is left to what answers it round it', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let answered = true;
    mount(h('div', { onContextMenu: (event: { defaultPrevented: boolean }) => (answered = event.defaultPrevented) }, h(Chooser, { heard: heard() })));
    const event = rightClick(segments()[0]!);
    assert.equal(answered, false, 'not answered yet as it passes');
    assert.equal(event.defaultPrevented, true);
    await act(async () => mock.timers.tick(1));
    const other = rightClick(dom.document.body);
    assert.equal(other.defaultPrevented, false, 'its listener is gone');
  } finally {
    mock.timers.reset();
  }
});

test('the ref is the part’s root', () => {
  let root: HTMLElement | null = null;
  const m = mount(h(Segmented, { label: 'A', defaultValue: 'x', options: ['x', 'y'], onCommit() {}, ref: (el: HTMLDivElement | null) => void (root = el) }));
  same(root, m.find('.pu-segmented'));
});
