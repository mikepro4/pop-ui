// One row round a control, whichever part it is: K is the row's, once; a row that is off turns its control off; its key
// state tints it; a control shown elsewhere in the page is not in it; and what is typed is kept before the row's own
// lines run.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount, type Mounted } from './render.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { drag, laneOf, press } from './numbers.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useContext, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Angle } from './angle.ts';
import { Chips } from './chips.ts';
import { Pair } from './pair.ts';
import { Popover } from './popover.ts';
import { RowContext, type RowAround } from './row-context.ts';
import { Segmented } from './segmented.ts';
import { Select } from './select.ts';
import { Sheet } from './sheet.ts';
import { TextField } from './text-field.ts';
import { Switch } from './toggle.ts';
import { ValueRange } from './value-range.ts';
import { ValueRow, type CustomRowProps } from './value-row.ts';

useTestClock();
afterEach(() => {
  cleanup();
  mock.timers.reset();
  dom.document.documentElement.removeAttribute('data-density');
});

type Told = { inputs: number; commits: unknown[]; cancels: number };
const told = (): Told => ({ inputs: 0, commits: [], cancels: 0 });
const events = (to: Told) => ({ onInput: () => void (to.inputs += 1), onCommit: (c: { value: unknown }) => void to.commits.push(c.value), onCancel: () => void (to.cancels += 1) });
const SIDES = [{ label: 'Width', prefix: 'W', step: 1, resetValue: 0 }, { label: 'Height', prefix: 'H', step: 1, resetValue: 0 }] as const;

/** Each part: what takes the keyboard in it, its root, and whether it is off. */
type Part = { draw: (to: Told) => ReactElement; on: string; root: string };
const PARTS: Record<string, Part> = {
  Angle: { draw: (to) => h(Angle, { label: 'Own', value: 45, resetValue: 0, ...events(to) }), on: '.pu-angle__dial', root: '.pu-angle' },
  Pair: { draw: (to) => h(Pair, { label: 'Own', sides: SIDES, value: [4, 5], linked: true, onLink() {}, ...events(to) }), on: '.pu-pair__link', root: '.pu-pair' },
  ValueRange: { draw: (to) => h(ValueRange, { label: 'Own', min: 0, max: 1, step: 0.01, resetValue: [0, 1], value: [0.2, 0.5], ...events(to) }), on: '.pu-range__end', root: '.pu-range' },
  Segmented: { draw: (to) => h(Segmented, { label: 'Own', value: 'x', options: ['x', 'y'], onCommit: events(to).onCommit }), on: '[role="radio"]', root: '.pu-segmented' },
  Chips: { draw: (to) => h(Chips, { label: 'Own', multiple: true, value: ['x'], options: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }], onCommit: events(to).onCommit }), on: '[data-chip], .pu-chips button', root: '.pu-chips' },
  Switch: { draw: (to) => h(Switch, { label: 'Own', value: false, onCommit: events(to).onCommit }), on: '[role="switch"]', root: '.pu-toggle' },
};
const NUMBERS = ['Angle', 'Pair', 'ValueRange'];
const inRow = (part: ReactNode, more: Partial<CustomRowProps> = {}): ReactElement => h(ValueRow.Custom, { label: 'Outer', ...more, children: part });
const isOff = (el: Element): boolean => el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled');

for (const [name, { draw, on }] of Object.entries(PARTS))
  test(`${name}: K with the keyboard on it, the pointer over the row too, is the row's key, once`, async () => {
    let keys = 0;
    const m = mount(inRow(draw(told()), { onKey: () => (keys += 1) }));
    await act(async () => void m.find('.pu-value-row')!.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })));
    await press(m.find(on)!, 'k', 2);
    assert.equal(keys, 1);
  });

test('K in a number or a text being typed is the letter', async () => {
  let keys = 0;
  for (const part of [PARTS.Angle!.draw(told()), PARTS.Pair!.draw(told()), h(TextField, { label: 'Own', value: 'a', onCommit() {} })]) {
    const m = mount(inRow(part, { onKey: () => (keys += 1) }));
    const input = m.find('input')!;
    await act(async () => input.focus());
    await press(input, 'k');
    m.unmount();
  }
  assert.equal(keys, 0);
});

for (const reason of [true, 'Locked by a style'] as const)
  test(`a row that is off (${reason === true ? 'with no reason' : 'with a reason'}) turns every part off: nothing is sent, by the pointer or by keys`, async () => {
    for (const [name, { draw, on, root }] of Object.entries(PARTS)) {
      const to = told();
      const m = mount(inRow(draw(to), { disabled: reason, onKey() {} }));
      const control = m.find(on)!;
      assert.ok(isOff(control), `${name} is off`);
      if (name === 'ValueRange') laneOf({ q: m.find } as never);
      await drag(control, [[100, 10], [120, 30], [140, 60]]);
      if (name === 'Pair') await drag(m.find('.pu-value__prefix')!, [[100, 10], [140, 10]]);
      await press(control, 'ArrowUp', 2);
      await act(async () => void control.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
      assert.deepEqual([to.inputs, to.commits.length], [0, 0], name);
      if (NUMBERS.includes(name)) assert.equal(m.find(root)!.getAttribute('data-state'), 'disabled', name);
      m.unmount();
    }
  });

test('a row that is off, under a finger: a tap on it opens nothing, nor does a tap on what it says', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  for (const name of NUMBERS) {
    const m = mount(inRow(PARTS[name]!.draw(told()), { disabled: true }));
    await act(async () => m.find('.pu-value-row__name')!.click());
    await act(async () => m.find('.pu-value-row__control button')!.click());
    assert.equal(dom.document.querySelectorAll('[role="dialog"]').length, 0, name);
    m.render(inRow(PARTS[name]!.draw(told())));
    await act(async () => m.find('.pu-value-row__control button')!.click());
    assert.equal(dom.document.querySelectorAll('[role="dialog"]').length, 1, `${name}: on again, it opens`);
    m.unmount();
  }
});

test('the row’s key state is the part’s, unless it is given its own; its reason and sentence are said once', () => {
  for (const name of [...NUMBERS, 'Segmented']) {
    const { draw, root } = PARTS[name]!;
    for (const keyed of ['here', 'some'] as const) {
      const m = mount(inRow(draw(told()), { keyed }));
      assert.equal(m.find(root)!.getAttribute('data-keyed'), keyed, name);
      m.unmount();
    }
  }
  const own = mount(inRow(h(Angle, { label: 'Own', value: 0, resetValue: 0, keyed: 'here', onCommit() {} }), { keyed: 'some' }));
  assert.equal(own.find('.pu-angle')!.getAttribute('data-keyed'), 'here');
  own.unmount();
  for (const name of NUMBERS) {
    const m = mount(inRow(PARTS[name]!.draw(told()), { disabled: 'Locked by a style', about: 'A sentence' }));
    const control = m.find(name === 'Pair' ? 'input' : PARTS[name]!.on)!;
    const words = (control.getAttribute('aria-describedby') ?? '').split(' ').map((id) => dom.document.getElementById(id)?.textContent ?? '').join(' ');
    assert.deepEqual([words.match(/Locked by a style/g)?.length, words.match(/A sentence/g)?.length], [1, 1], `${name}: ${words}`);
    m.unmount();
  }
});

test('in a popover, a sheet or a consumer’s own portal opened from a row, no part is in the row', () => {
  const ways: Record<string, (part: ReactElement) => ReactNode> = {
    popover: (part) => h(Popover, { label: 'More', defaultOpen: true, trigger: h('button', null, 'More'), children: part }),
    sheet: (part) => h(Sheet, { title: 'More', detents: ['fit'], detent: 'fit', onDetent() {}, children: part }),
    portal: (part) => createPortal(part, dom.document.body),
  };
  const field: Part = { draw: () => h(TextField, { label: 'Own', value: 'a', onCommit() {} }), on: 'input', root: '.pu-textfield' };
  const select: Part = { draw: () => h(Select, { label: 'Own', value: 'x', options: [{ value: 'x', label: 'X' }], onCommit() {} }), on: '[role="combobox"]', root: '.pu-select' };
  for (const [way, put] of Object.entries(ways))
    for (const [name, { draw, on }] of Object.entries({ ...PARTS, TextField: field, Select: select })) {
      const m = mount(inRow(put(draw(told())), { disabled: 'Locked', keyed: 'here', about: 'A sentence' }));
      const control = m.find(on)!;
      assert.ok(!isOff(control), `${name} in a ${way} is not off with the row`);
      assert.equal(control.closest('[data-keyed]'), null, `${name} in a ${way} is not keyed`);
      assert.equal(m.find('.pu-value-row')!.hasAttribute('data-dial'), false);
      const named = control.closest('[aria-labelledby]')?.getAttribute('aria-labelledby') ?? '';
      assert.ok(!named.split(' ').includes(m.find('.pu-value-row__name')!.id), `${name} in a ${way} has its own name`);
      m.unmount();
    }
});

/** A page that keeps the value, and puts it back by the row's Reset. */
function Page<T>(props: { start: T; reset: T; log: string[]; part: (value: T, commit: (c: { value: T }) => void) => ReactElement }): ReactElement {
  const [value, setValue] = useState(props.start);
  return h(ValueRow.Custom, {
    label: 'Outer',
    onReset: () => {
      props.log.push(`reset from ${String(value)}`);
      setValue(props.reset);
    },
    children: props.part(value, (c) => {
      props.log.push(`commit ${String(c.value)}`);
      setValue(c.value);
    }),
  });
}

test('typed in a text or in a number, then the row’s Reset: the commit, then the reset from it, once each', async () => {
  const cases: [string, (log: string[]) => ReactElement, string, string[]][] = [
    ['TextField', (log) => h(Page<string>, { start: 'a', reset: '', log, part: (value, onCommit) => h(TextField, { label: 'Own', value, onCommit }) }), 'word', ['commit word', 'reset from word']],
    ['Angle', (log) => h(Page<number>, { start: 5, reset: 0, log, part: (value, onCommit) => h(Angle, { label: 'Own', value, resetValue: 0, onCommit }) }), '90', ['commit 90', 'reset from 90']],
  ];
  for (const [name, page, text, expected] of cases) {
    const log: string[] = [];
    const m = mount(page(log));
    const input = m.find<HTMLInputElement>('input')!;
    await act(async () => input.focus());
    await typeInto(input, text);
    await act(async () => key(input, 'keydown', 'F10', { shiftKey: true }));
    await act(async () => m.find('[data-pu-line="reset"]')!.click());
    assert.deepEqual(log, expected, name);
    m.unmount();
  }
});

const holdAt = async (m: Mounted, el: Element, x: number): Promise<void> => {
  // A finger beside the mouse is the first of its own kind: a primary pointer too.
  const down = new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 2, isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: 10 });
  await act(async () => void el.dispatchEvent(down));
  await act(async () => mock.timers.tick(500));
  assert.ok(m.find('.pu-menu, .pu-sheetmenu') !== null, 'the row’s menu is open');
};

test('a finger’s hold on a part opens the row’s menu, and a move after it sends nothing', async () => {
  for (const [name, on] of [['Angle', '.pu-angle__dial'], ['Pair', '.pu-value__prefix'], ['ValueRange', '.pu-range__end']] as const) {
    mock.timers.enable({ apis: ['setTimeout'] });
    const to = told();
    const m = mount(inRow(PARTS[name]!.draw(to)));
    if (name === 'ValueRange') laneOf({ q: m.find } as never);
    const el = m.find(on)!;
    await holdAt(m, el, 100);
    for (const x of [112, 130, 160])
      await act(async () => {
        pointer(el, 'pointermove', x, { pointerType: 'touch', pointerId: 2, y: x - 80 });
        await frame();
      });
    await act(async () => pointer(el, 'pointerup', 160, { pointerType: 'touch', pointerId: 2, y: 80 }));
    assert.deepEqual([to.inputs, to.commits.length], [0, 0], name);
    m.unmount();
    mock.timers.reset();
  }
});

test('a hold on the row while a part of it is dragged by the mouse is that drag’s one cancel', async () => {
  for (const [name, on] of [['Angle', '.pu-angle__dial'], ['Pair', '.pu-value__prefix'], ['ValueRange', '.pu-range__span']] as const) {
    mock.timers.enable({ apis: ['setTimeout'] });
    const to = told();
    const m = mount(inRow(PARTS[name]!.draw(to)));
    if (name === 'ValueRange') laneOf({ q: m.find } as never);
    const el = m.find(on)!;
    await drag(el, [[60, 10], [80, 30], [70, 60]], { release: false });
    assert.ok(to.inputs > 0, name);
    await holdAt(m, m.find('.pu-value-row__name')!, 10);
    const sent = to.inputs;
    await act(async () => {
      pointer(el, 'pointermove', 20, { y: 90 });
      await frame();
    });
    await act(async () => pointer(el, 'pointerup', 20, { y: 90 }));
    assert.deepEqual([to.cancels, to.commits.length, to.inputs - sent], [1, 0, 0], name);
    m.unmount();
    mock.timers.reset();
  }
});

test('a control that is loading as it is drawn elsewhere is asked again once it is there', () => {
  const page = (loading: boolean): ReactElement => inRow(createPortal(h(TextField, { label: 'Own', value: 'a', loading, onCommit() {} }), dom.document.body), { disabled: 'Locked' });
  const m = mount(page(true));
  m.render(page(false));
  const input = m.find<HTMLInputElement>('input')!;
  assert.deepEqual([input.getAttribute('aria-label'), isOff(input)], ['Own', false]);
});

test('a number being typed is kept when the row asks for it, though the keyboard has not left it: one commit', async () => {
  let row: RowAround | null = null;
  function Asks(): null {
    row = useContext(RowContext);
    return null;
  }
  for (const [name, text, value] of [['Angle', '90', 90], ['Pair', '7', [7, 8.8]]] as const) {
    const to = told();
    const m = mount(inRow([h(Asks, { key: 'asks' }), h('div', { key: 'part' }, PARTS[name]!.draw(to))]));
    const input = m.find<HTMLInputElement>('input')!;
    await act(async () => input.focus());
    await typeInto(input, text);
    await act(async () => {
      for (const keep of row!.typing) keep();
    });
    assert.deepEqual(to.commits, [value], name);
    m.unmount();
  }
});

test('K on an end in a range’s own sheet, drawn elsewhere, is the row’s key, once; not in a row that is off', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  let keys = 0;
  const m = mount(inRow(PARTS.ValueRange!.draw(told()), { onKey: () => (keys += 1) }));
  await act(async () => m.find('.pu-value-row__control button')!.click());
  const end = dom.document.querySelector('[role="dialog"] .pu-range__end')!;
  await press(end, 'k', 2);
  assert.equal(keys, 1);
  m.render(inRow(PARTS.ValueRange!.draw(told()), { onKey: () => (keys += 1), disabled: true }));
  await press(end, 'k');
  assert.equal(keys, 1);
});
