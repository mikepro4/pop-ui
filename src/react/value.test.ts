// Value, rendered by React 19 over a small DOM: the markup of every state, the roles and names a screen reader hears,
// a drag that is many inputs and one commit while React draws twice, Esc, controlled and uncontrolled, its menu, and a
// server render that hydrates without a mismatch.
import { dom, drawAt, frame, implicitCapture, key, pointer } from './dom.test-helper.ts';
import { mountTree } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, StrictMode, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import type { Commit } from './types.ts';
import { Value, fillOf, type ValueProps } from './value.ts';

type Log = { inputs: number[]; commits: Commit<number>[]; cancels: number[] };

const glow = (more: Partial<ValueProps> = {}): ValueProps =>
  ({ label: 'Glow', look: 'track', min: 0, max: 2, step: 0.01, resetValue: 0, unit: 's', value: 0.64, onCommit: () => {}, ...more }) as ValueProps;

/** A Value whose consumer keeps the number in state and follows every input, unless follow is false. */
function controlled(start: number, more: Partial<ValueProps> = {}, follow = true) {
  const log: Log = { inputs: [], commits: [], cancels: [] };
  function Probe() {
    const [value, setValue] = useState(start);
    return h(Value, {
      ...glow(more),
      value,
      onInput: (v: number) => {
        log.inputs.push(v);
        if (follow) setValue(v);
      },
      onCommit: (c: Commit<number>) => {
        log.commits.push(c);
        if (follow) setValue(c.value);
      },
      onCancel: (from: number) => {
        log.cancels.push(from);
        setValue(from);
      },
    } as ValueProps);
  }
  return { log, ...mountTree(h(Probe)) };
}

async function drag(element: HTMLElement, from: number, moves: readonly number[], release = true) {
  await act(async () => pointer(element, 'pointerdown', from));
  for (const x of moves) {
    await act(async () => {
      pointer(element, 'pointermove', x);
      await frame();
    });
  }
  if (release) await act(async () => pointer(element, 'pointerup', moves.at(-1) ?? from));
}

test('a track: role slider named by its label, the value said with its unit, the fill from the minimum', () => {
  const t = mountTree(h(Value, glow()));
  const root = t.q('.pu-value');
  const well = t.q('.pu-value__well');
  assert.equal(root.getAttribute('data-look'), 'track');
  assert.equal(root.getAttribute('data-state'), 'rest');
  assert.equal(well.getAttribute('role'), 'slider');
  assert.equal(well.getAttribute('aria-label'), 'Glow');
  assert.equal(well.getAttribute('aria-valuemin'), '0');
  assert.equal(well.getAttribute('aria-valuemax'), '2');
  assert.equal(well.getAttribute('aria-valuenow'), '0.64');
  assert.equal(well.getAttribute('aria-valuetext'), '0.64 seconds');
  assert.equal(well.tabIndex, 0, 'one tab stop: the track');
  assert.equal(t.q('.pu-value__number').textContent, '0.64');
  assert.equal(t.q('.pu-value__unit').textContent, 's');
  assert.equal(t.q<HTMLElement>('.pu-value__fill').style.width, '32%');
  t.unmount();
});

test('a field: a text input with role spinbutton, inputmode decimal, the prefix hidden from a screen reader', () => {
  const t = mountTree(h(Value, { label: 'Width', prefix: 'W', unit: 'px', value: 1080, step: 1, resetValue: 1080, min: 1, onCommit() {} }));
  const input = t.q<HTMLInputElement>('input');
  assert.equal(t.q('.pu-value').getAttribute('data-look'), 'field');
  assert.equal(input.getAttribute('role'), 'spinbutton');
  assert.equal(input.getAttribute('aria-label'), 'Width');
  assert.equal(input.getAttribute('inputmode'), 'decimal');
  assert.equal(input.getAttribute('aria-valuetext'), '1080 pixels');
  assert.equal(input.getAttribute('aria-valuemin'), '1');
  assert.equal(input.value, '1080');
  assert.equal(t.q('.pu-value__prefix').getAttribute('aria-hidden'), 'true');
  assert.equal(t.q('.pu-value__prefix').getAttribute('tabindex'), null, 'the prefix is not a tab stop');
  t.unmount();
});

test('every state a value draws has its one mark on the root, in both looks', () => {
  const cases: [Partial<ValueProps>, string][] = [
    [{}, 'rest'],
    [{ disabled: true }, 'disabled'],
    [{ disabled: 'Set by a variable' }, 'disabled'],
    [{ mixed: true }, 'mixed'],
    [{ keyed: 'here' }, 'keyed'],
    [{ keyed: 'some' }, 'between'],
    [{ error: 'Must be under 2' }, 'error'],
    [{ loading: true }, 'loading'],
    [{ loading: true, error: 'x', disabled: true }, 'loading'],
    [{ disabled: true, error: 'x' }, 'disabled'],
  ];
  for (const look of ['field', 'track'] as const)
    for (const [more, state] of cases) {
      const t = mountTree(h(Value, glow({ look, ...more })));
      assert.equal(t.q('.pu-value').getAttribute('data-state'), state, `${look} ${JSON.stringify(more)}`);
      t.unmount();
    }
  const between = mountTree(h(Value, glow({ keyed: 'some' })));
  assert.equal(between.q('.pu-value').getAttribute('data-keyed'), 'some');
  between.unmount();
});

test('mixed: the word, no number, no fill and no unit; said "Mixed"', () => {
  const track = mountTree(h(Value, glow({ mixed: true })));
  assert.equal(track.q('.pu-value__number').textContent, 'Mixed');
  assert.equal(track.q<HTMLElement>('.pu-value__fill').style.width, '0%');
  same(track.q('.pu-value__unit'), null);
  assert.equal(track.q('.pu-value__well').getAttribute('aria-valuetext'), 'Mixed');
  track.unmount();
  const field = mountTree(h(Value, glow({ look: 'field', mixed: true })));
  assert.equal(field.q<HTMLInputElement>('input').value, '');
  assert.equal(field.q<HTMLInputElement>('input').placeholder, 'Mixed');
  assert.equal(field.q('input').getAttribute('aria-valuetext'), 'Mixed');
  field.unmount();
});

test('error: aria-invalid, the reason in the description and as the caption a finger reads', () => {
  for (const look of ['field', 'track'] as const) {
    const t = mountTree(h(Value, glow({ look, error: 'Must be under 2' })));
    const control = look === 'field' ? t.q('input') : t.q('.pu-value__well');
    assert.equal(control.getAttribute('aria-invalid'), 'true');
    const described = control.getAttribute('aria-describedby')!;
    assert.equal(dom.document.getElementById(described)?.textContent, 'Must be under 2');
    assert.equal(t.q('.pu-value__caption').textContent, 'Must be under 2');
    act(() => control.focus());
    const tip = dom.document.querySelector('[role="tooltip"]');
    assert.equal(tip?.textContent, 'Must be under 2', 'in its tooltip too, at once from the keyboard');
    assert.equal(tip?.getAttribute('aria-hidden'), 'true', 'not read twice');
    t.unmount();
  }
});

test('disabled: natively off; with a reason, still focusable, aria-disabled, described, and nothing changes it', async () => {
  const off = mountTree(h(Value, glow({ look: 'field', disabled: true })));
  assert.equal(off.q<HTMLInputElement>('input').disabled, true);
  off.unmount();
  const offTrack = mountTree(h(Value, glow({ disabled: true })));
  assert.equal(offTrack.q('.pu-value__well').tabIndex, -1);
  offTrack.unmount();

  const t = controlled(0.64, { look: 'field', disabled: 'Set by a variable' });
  const input = t.q<HTMLInputElement>('input');
  assert.equal(input.disabled, false);
  assert.equal(input.readOnly, true);
  assert.equal(input.getAttribute('aria-disabled'), 'true');
  assert.equal(dom.document.getElementById(input.getAttribute('aria-describedby')!)?.textContent, 'Set by a variable');
  await act(async () => input.focus());
  await act(async () => key(input, 'keydown', 'ArrowUp'));
  await act(async () => input.blur());
  assert.deepEqual([t.log.inputs, t.log.commits], [[], []]);
  t.unmount();

  const track = controlled(0.64, { disabled: 'Set by a variable' });
  const well = track.q('.pu-value__well');
  assert.equal(well.tabIndex, 0);
  drawAt(well, 1, 200, 24);
  await drag(well, 10, [60, 110]);
  await act(async () => key(well, 'keydown', 'ArrowUp'));
  assert.deepEqual([track.log.inputs, track.log.commits], [[], []]);
  track.unmount();
});

test('loading: a still well, busy, not focusable, nothing to change', () => {
  const t = mountTree(h(Value, glow({ loading: true })));
  const well = t.q('.pu-value__well');
  assert.equal(well.getAttribute('aria-busy'), 'true');
  assert.equal(well.getAttribute('tabindex'), null);
  same(t.q('input'), null);
  same(t.q('.pu-value__number'), null);
  t.unmount();
});

test('a track drag is many inputs and one commit; the number and the fill follow by ref while React draws twice', async () => {
  const log: Log = { inputs: [], commits: [], cancels: [] };
  let renders = 0;
  const t = mountTree(
    h(
      Profiler,
      { id: 'v', onRender: () => void (renders += 1) },
      h(Value, glow({ value: undefined, defaultValue: 0, onInput: (v) => void log.inputs.push(v), onCommit: (c) => void log.commits.push(c) }) as ValueProps),
    ),
  );
  const well = t.q('.pu-value__well');
  drawAt(well, 1, 200, 24);
  renders = 0;
  await drag(well, 10, Array.from({ length: 30 }, (_, i) => 13 + i * 3), false);
  assert.equal(t.q('.pu-value').getAttribute('data-state'), 'dragging');
  assert.equal(log.commits.length, 0);
  assert.ok(log.inputs.length >= 20, `many inputs (${log.inputs.length})`);
  const last = log.inputs.at(-1)!;
  assert.equal(t.q('.pu-value__number').textContent, last.toFixed(2), 'the number follows without the consumer');
  assert.equal(t.q<HTMLElement>('.pu-value__fill').style.width, `${Number(((last / 2) * 100).toFixed(4))}%`);
  assert.equal(well.getAttribute('aria-valuenow'), String(last));
  await act(async () => pointer(well, 'pointerup', 100));
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]!.from, 0);
  assert.match(log.commits[0]!.gesture, /^drag:/);
  assert.equal(log.commits[0]!.label, 'Glow');
  assert.ok(renders <= 2, `React drew ${renders} times for 30 moves`);
  assert.equal(t.q('.pu-value').getAttribute('data-state'), 'rest');
  assert.equal(t.q('.pu-value__number').textContent, log.commits[0]!.value.toFixed(2), 'uncontrolled: it keeps the committed number');
  t.unmount();
});

test('Esc in the middle of a track drag: onCancel, no commit, the number and fill put back', async () => {
  const t = controlled(0.5, {}, false);
  const well = t.q('.pu-value__well');
  drawAt(well, 1, 200, 24);
  await drag(well, 10, [20, 60, 90], false);
  assert.notEqual(t.q('.pu-value__number').textContent, '0.50');
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.deepEqual(t.log.cancels, [0.5]);
  assert.equal(t.log.commits.length, 0);
  assert.equal(t.q('.pu-value__number').textContent, '0.50');
  assert.equal(t.q<HTMLElement>('.pu-value__fill').style.width, '25%');
  await act(async () => pointer(well, 'pointerup', 90));
  assert.equal(t.log.commits.length, 0);
  t.unmount();
});

test('controlled: a value that is not updated after a commit snaps the shown number back', async () => {
  const t = controlled(0.5, {}, false);
  const well = t.q('.pu-value__well');
  drawAt(well, 1, 200, 24);
  await drag(well, 10, [30, 60]);
  assert.equal(t.log.commits.length, 1);
  assert.equal(t.q('.pu-value__number').textContent, '0.50');
  assert.equal(t.q<HTMLElement>('.pu-value__fill').style.width, '25%');
  assert.equal(well.getAttribute('aria-valuenow'), '0.5');
  t.unmount();
});

test('keys on a track: ↑ → one step each, Home and End the limits, one commit a press', async () => {
  const t = controlled(1);
  const well = t.q('.pu-value__well');
  for (const [name, value] of [['ArrowUp', 1.01], ['ArrowRight', 1.02], ['Home', 0], ['End', 2], ['PageDown', 1.9]] as const) {
    await act(async () => key(well, 'keydown', name));
    await act(async () => key(well, 'keyup', name));
    assert.equal(t.log.commits.at(-1)!.value, value, name);
  }
  assert.equal(t.log.commits.length, 5);
  assert.equal(t.q('.pu-value__well').getAttribute('aria-valuetext'), '1.90 seconds');
  t.unmount();
});

test('a field: the prefix scrubs (inputs, one commit); typed text commits once on ↵', async () => {
  const t = controlled(10, { look: 'field', prefix: 'W', step: 1, unit: 'px', max: 1000 });
  await drag(t.q('.pu-value__prefix'), 100, [104, 120, 140]);
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual([t.log.commits[0]!.from, t.log.commits[0]!.value], [10, 30]);
  assert.match(t.log.commits[0]!.gesture, /^scrub:/);
  const input = t.q<HTMLInputElement>('input');
  await act(async () => input.focus());
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
  await act(async () => {
    setter.call(input, '*2');
    input.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  await act(async () => key(input, 'keydown', 'Enter'));
  assert.deepEqual(t.log.commits.map((c) => c.value), [30, 60]);
  t.unmount();
});

test('a field that has the keyboard as it comes hears what is typed: given it at once, in StrictMode too, and in a page from a server', async () => {
  const kept: number[] = [];
  function Given(props: { at?: boolean }) {
    const home = useRef<HTMLDivElement | null>(null);
    const [value, setValue] = useState(10);
    useLayoutEffect(() => {
      if (props.at) home.current!.querySelector('input')!.focus();
    }, []);
    const onCommit = (c: Commit<number>): void => {
      kept.push(c.value);
      setValue(c.value);
    };
    return h('div', { ref: home }, h(Value, { ...glow({ look: 'field', step: 1, unit: 'px', max: 1000 }), value, onCommit } as ValueProps));
  }
  const type = async (input: HTMLInputElement): Promise<void> => {
    same(dom.document.activeElement, input);
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
    await act(async () => {
      setter.call(input, '*2');
      input.dispatchEvent(new dom.Event('input', { bubbles: true }));
    });
    await act(async () => key(input, 'keydown', 'Enter'));
    await act(async () => input.blur());
  };
  for (const tree of [h(Given, { at: true }), h(StrictMode, null, h(Given, { at: true }))]) {
    const t = mountTree(tree);
    await type(t.q<HTMLInputElement>('input'));
    t.unmount();
  }
  const host = dom.document.createElement('div');
  host.innerHTML = renderToString(h(Given));
  dom.document.body.append(host);
  host.querySelector('input')!.focus();
  let root: ReturnType<typeof hydrateRoot> | undefined;
  await act(async () => {
    root = hydrateRoot(host, h(Given));
  });
  await type(host.querySelector('input')!);
  act(() => root!.unmount());
  host.remove();
  assert.deepEqual(kept, [20, 20, 20]);
});

test('its menu: a right click opens it at the pointer instead of the browser’s; Reset is one commit; Esc gives focus back', async () => {
  const t = controlled(0.64);
  const well = t.q('.pu-value__well');
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 30 });
  await act(async () => void well.dispatchEvent(event));
  assert.equal(event.defaultPrevented, true, 'never the browser’s menu');
  const menu = dom.document.querySelector('[role="menu"]') as HTMLElement;
  assert.ok(menu, 'the menu is drawn into the body');
  assert.equal(menu.getAttribute('aria-label'), 'Glow menu');
  const lines = [...menu.querySelectorAll('[role="menuitem"]')].map((l) => l.textContent);
  assert.deepEqual(lines, ['Reset to default', 'Copy the value', 'Paste the value']);
  await act(async () => (menu.querySelector('[data-pu-line="reset"]') as HTMLElement).click());
  same(dom.document.querySelector('[role="menu"]'), null, 'choosing a line closes it');
  assert.equal(t.log.commits.length, 1);
  assert.match(t.log.commits[0]!.gesture, /^reset:/);
  same(dom.document.activeElement, well, 'focus came back to the value');

  await act(async () => key(well, 'keydown', 'F10', { shiftKey: true }));
  const opened = dom.document.querySelector('[role="menu"]') as HTMLElement;
  assert.ok(opened, '⇧ F10 opens it');
  assert.equal(dom.document.activeElement?.getAttribute('role'), 'menuitem', 'opened by the keyboard, focus on a line');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  same(dom.document.querySelector('[role="menu"]'), null);
  same(dom.document.activeElement, well);
  t.unmount();
});

test('its menu while several are shown: Reset is on also where the value has the number it gives, and sets them all', async () => {
  const reset = (): HTMLElement => [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent === 'Reset to default')!;
  for (const mixed of [false, true]) {
    const { log, ...t } = controlled(0, { mixed });
    await act(async () => void t.q('.pu-value').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 })));
    assert.equal(reset().getAttribute('aria-disabled') === 'true', !mixed);
    await act(async () => reset().click());
    assert.deepEqual(log.commits.map((c) => [c.value, c.from]), mixed ? [[0, 0]] : []);
    t.unmount();
  }
});

test('the fill starts at zero when the range crosses it', () => {
  assert.deepEqual(fillOf(0.5, -1, 1), { left: 50, width: 25 });
  assert.deepEqual(fillOf(-0.5, -1, 1), { left: 25, width: 25 });
  assert.deepEqual(fillOf(5, 0, 1), { left: 0, width: 100 });
  assert.deepEqual(fillOf(NaN, 0, 1), { left: 0, width: 0 });
  assert.deepEqual(fillOf(15, 10, 20), { left: 0, width: 50 }, 'a range above zero fills from its minimum');
  assert.deepEqual(fillOf(-9, -2, 2), { left: 0, width: 50 }, 'held inside the range, below zero');
});

test('rendered on a server, it hydrates to the same markup with no mismatch', async () => {
  const tree = h('div', null, h(Value, glow({ keyed: 'some', error: 'Too much' })), h(Value, glow({ look: 'field', prefix: 'G', mixed: true })));
  const html = renderToString(tree);
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const before = host.innerHTML;
  const errors: unknown[] = [];
  // An attribute that differs is neither patched nor thrown by React 19: it says so through console.error.
  const said: string[] = [];
  const error = console.error;
  console.error = (...parts: unknown[]) => void said.push(parts.map(String).join(' ').slice(0, 300));
  let root: ReturnType<typeof hydrateRoot> | null = null;
  try {
    await act(async () => {
      root = hydrateRoot(host, tree, { onRecoverableError: (error) => void errors.push(error) });
    });
  } finally {
    console.error = error;
  }
  assert.deepEqual(errors.map(String), [], 'hydrated with no mismatch');
  assert.deepEqual(said, [], 'and React said nothing of an attribute that differs');
  // The fill's style is written again after hydration with the same values; only its spelling may differ.
  const plain = (html: string) => html.replace(/style="([^"]*)"/g, (_, css: string) => `style="${css.replace(/\s|;$/g, '')}"`);
  assert.equal(plain(host.innerHTML), plain(before));
  act(() => root!.unmount());
  host.remove();
});

test('a finger or a pen held still on a Value opens its menu; a mouse held still does not', async () => {
  for (const pointerType of ['touch', 'pen', 'mouse'] as const) {
    const t = controlled(0.5, { look: 'field', prefix: 'G' });
    const input = t.q<HTMLInputElement>('input');
    await act(async () => pointer(input, 'pointerdown', 20, { pointerType }));
    await act(async () => new Promise((done) => setTimeout(done, 480)));
    const opened = dom.document.querySelector('[role="menu"]');
    if (pointerType === 'mouse') same(opened, null, 'a mouse held still opens nothing');
    else assert.ok(opened, `${pointerType}: the menu after 450 ms`);
    await act(async () => pointer(input, 'pointerup', 20, { pointerType }));
    assert.equal(t.log.commits.length, 0);
    const still = dom.document.querySelector('[role="menu"]');
    if (still) await act(async () => key(still, 'keydown', 'Escape'));
    t.unmount();
  }
});

test('a value that is not a finite number is never written as NaN: a dash to see, “No value” to hear, a slider at its minimum', () => {
  const field = mountTree(h(Value, glow({ look: 'field', value: Number.NaN })));
  const input = field.q<HTMLInputElement>('input');
  assert.equal(input.value, '');
  assert.equal(input.placeholder, '–');
  assert.equal(input.getAttribute('aria-valuetext'), 'No value', 'the dash is not what is heard');
  assert.equal(input.getAttribute('aria-valuenow'), null);
  field.unmount();

  const track = mountTree(h(Value, glow({ min: 0.25, value: Number.POSITIVE_INFINITY })));
  assert.equal(track.q('.pu-value__number').textContent, '–');
  assert.equal(track.q('[role="slider"]').getAttribute('aria-valuetext'), 'No value');
  assert.equal(track.q('[role="slider"]').getAttribute('aria-valuenow'), '0.25', 'a slider always has a value now: its minimum');
  assert.equal(track.q<HTMLElement>('.pu-value__fill').style.width, '0%');
  assert.doesNotMatch(track.host.innerHTML, /NaN|Infinity/);
  track.unmount();

  const missing = mountTree(h(Value, glow({ min: -2, max: 3, value: Number.NaN })));
  assert.equal(missing.q('[role="slider"]').getAttribute('aria-valuenow'), '-2', 'NaN on a slider whose minimum is not zero: that minimum');
  assert.doesNotMatch(missing.host.innerHTML, /NaN/);
  missing.unmount();
});

test('a finger that lands on a track’s number drags the track: many inputs and one commit', async () => {
  const t = controlled(0.5);
  const well = t.q<HTMLElement>('.pu-value__well');
  drawAt(well, 1, 200, 24);
  implicitCapture(well, t.q('.pu-value__number'));
  const number = t.q('.pu-value__number');
  await act(async () => pointer(number, 'pointerdown', 40, { pointerType: 'touch' }));
  for (const x of [52, 64, 76, 88, 100]) {
    await act(async () => {
      pointer(number, 'pointermove', x, { pointerType: 'touch' });
      await frame();
    });
  }
  await act(async () => pointer(number, 'pointerup', 100, { pointerType: 'touch' }));
  assert.ok(t.log.inputs.length >= 3, `inputs ${t.log.inputs.length}`);
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual(t.log.cancels, []);
  t.unmount();
});

test('a right click by a mouse during a drag opens the menu and is not taken for a hold: the drag goes on and commits once', async () => {
  const t = controlled(0.5);
  const well = t.q<HTMLElement>('.pu-value__well');
  drawAt(well, 1, 200, 24);
  await drag(well, 10, [20, 30, 40], false);
  await act(async () => void well.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 10 })));
  assert.ok(dom.document.querySelector('[role="menu"]'), 'its menu');
  assert.deepEqual(t.log.cancels, [], 'a mouse’s right click cancels nothing');
  await act(async () => {
    pointer(well, 'pointermove', 50);
    await frame();
  });
  await act(async () => pointer(well, 'pointerup', 50));
  assert.equal(t.log.commits.length, 1);
  const open = dom.document.querySelector('[role="menu"]');
  if (open) await act(async () => key(open, 'keydown', 'Escape'));
  t.unmount();
});

test('what happens in its menu stays there: a right click, a held finger or ⇧ F10 on a line opens no second menu', async () => {
  const t = controlled(0.64);
  const well = t.q('.pu-value__well');
  const count = () => dom.document.querySelectorAll('[role="menu"]').length;
  const open = async () => {
    await act(async () => void well.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 30 })));
    assert.equal(count(), 1);
    return dom.document.querySelector<HTMLElement>('[data-pu-line="copy"]')!;
  };
  let line = await open();
  await act(async () => pointer(line, 'pointerdown', 20, { pointerType: 'touch' }));
  await act(async () => new Promise((done) => setTimeout(done, 480)));
  assert.equal(count(), 1, 'a hold on a line is not a hold on the value');
  assert.deepEqual(t.log.inputs, [], 'and no scrub');
  await act(async () => pointer(line, 'pointerup', 20, { pointerType: 'touch' }));
  await act(async () => key(line, 'keydown', 'F10', { shiftKey: true }));
  assert.equal(count(), 1, '⇧ F10 on a line opens nothing more');
  await act(async () => key(line, 'keydown', 'Escape'));
  line = await open();
  await act(async () => void line.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.equal(count(), 0, 'a right click on a line runs it and closes the menu, and opens none again');
  t.unmount();
});
