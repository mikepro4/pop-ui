// Switch and Checkbox: the browser's own checkbox under each. A press on the control or its label is one commit, Space
// one of a key's; mixed and some turn everything on; off, wrong, loading; their place in a ValueRow.Custom.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, hover, mount } from './render.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type FunctionComponent } from 'react';
import { Checkbox, Switch, type CheckboxProps, type SwitchProps } from './toggle.ts';
import type { Commit } from './types.ts';
import { ValueRow } from './value-row.ts';

afterEach(() => cleanup());

type Props = Partial<SwitchProps & CheckboxProps> & { part?: unknown; start?: boolean; commits?: Commit<boolean>[]; refuse?: boolean };
function One(props: Props) {
  const { part = Switch, start = false, commits = [], refuse = false, ...more } = props;
  const [value, setValue] = useState(start);
  return h(part as FunctionComponent<SwitchProps>, {
    label: 'Loop',
    ...more,
    value,
    defaultValue: undefined,
    onCommit: (c: Commit<boolean>) => {
      commits.push(c);
      if (!refuse) setValue(c.value);
    },
  });
}
const input = () => dom.document.querySelector<HTMLInputElement>('.pu-toggle__input')!;
const state = () => dom.document.querySelector('.pu-switch, .pu-checkbox')!.getAttribute('data-state');
const click = (el: Element) => act(() => (el as HTMLElement).click());
/** Space as a browser gives it: the key goes down, comes up, and presses the checkbox. */
function space(): void {
  fire(input(), new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: ' ' }));
  fire(input(), new dom.KeyboardEvent('keyup', { bubbles: true, cancelable: true, key: ' ' }));
  click(input());
}

for (const [name, part] of [['Switch', Switch], ['Checkbox', Checkbox]] as const) {
  test(`${name}: a native checkbox named by its label; a press on it, or on its label, is one commit`, () => {
    const commits: Commit<boolean>[] = [];
    const m = mount(h(One, { part, commits }));
    assert.equal(input().type, 'checkbox');
    assert.equal(input().getAttribute('role'), name === 'Switch' ? 'switch' : null);
    assert.equal(dom.document.getElementById(input().getAttribute('aria-labelledby')!)?.textContent, 'Loop');
    click(input());
    assert.deepEqual([state(), input().checked], ['on', true]);
    click(m.find('.pu-toggle__label')!);
    assert.deepEqual(commits.map((c) => [c.from, c.value, c.label, c.gesture.split(':')[0]]), [[false, true, 'Loop', 'set'], [true, false, 'Loop', 'set']]);
    assert.equal(state(), 'off');
  });

  test(`${name}: Space is one commit of a key's gesture, and does not reach the application`, () => {
    const commits: Commit<boolean>[] = [];
    mount(h(One, { part, commits }));
    let app = 0;
    const listen = () => (app += 1);
    dom.addEventListener('keydown', listen);
    focusByKeys(input());
    space();
    click(input());
    dom.removeEventListener('keydown', listen);
    assert.deepEqual(commits.map((c) => c.gesture.split(':')[0]), ['key', 'set'], 'the press after it is a press again');
    assert.equal(app, 0);
  });

  test(`${name}: a commit the application does not take leaves it as it was`, () => {
    const commits: Commit<boolean>[] = [];
    mount(h(One, { part, commits, refuse: true, some: name === 'Checkbox', mixed: name === 'Switch' }));
    click(input());
    assert.equal(commits.length, 1);
    assert.deepEqual([input().checked, input().indeterminate], [false, name === 'Checkbox']);
  });

  test(`${name}: off natively it cannot be focused; off with a reason it can, says why, and does not change`, () => {
    const commits: Commit<boolean>[] = [];
    const m = mount(h(One, { part, commits, disabled: true }));
    assert.equal(input().disabled, true);
    m.render(h(One, { part, commits, disabled: 'Nothing to loop' }));
    assert.deepEqual([input().disabled, input().getAttribute('aria-disabled')], [false, 'true']);
    assert.equal(dom.document.getElementById(input().getAttribute('aria-describedby')!)?.textContent, 'Nothing to loop');
    click(input());
    click(m.find('.pu-toggle__label')!);
    focusByKeys(input());
    space();
    assert.deepEqual([commits.length, input().checked], [0, false]);
  });

  test(`${name}: loading it holds its place, busy, its label there, and does not change`, () => {
    const commits: Commit<boolean>[] = [];
    const m = mount(h(One, { part, commits, loading: true, start: true }));
    assert.deepEqual([state(), input().getAttribute('aria-busy'), input().disabled], ['loading', 'true', true]);
    assert.equal(m.find('.pu-toggle__label')!.textContent, 'Loop');
    click(input());
    assert.equal(commits.length, 0);
  });

  test(`${name}: a hint describes it; the label may stand first; an error is written under it and said`, () => {
    const m = mount(h(One, { part, hint: 'Again and again', labelFirst: true, error: 'It must be on' }));
    const said = input().getAttribute('aria-describedby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent);
    assert.deepEqual(said, ['Again and again', 'It must be on']);
    assert.equal(input().getAttribute('aria-invalid'), 'true');
    assert.equal(m.find('.pu-toggle__line')!.firstElementChild!.className, 'pu-toggle__lead');
  });

  test(`${name}: in a ValueRow.Custom the row’s name is its label, drawn once, and a keyed row tints it`, () => {
    const m = mount(h(ValueRow.Custom, { label: 'Loop', keyed: 'some', children: h(One, { part }) }));
    assert.equal(m.all('.pu-toggle__label').length, 0);
    assert.equal(dom.document.getElementById(input().getAttribute('aria-labelledby')!)?.textContent, 'Loop');
    assert.equal(m.find('[data-keyed="some"].pu-field') !== null, true);
  });
}

test('in a row at a desk the error is in the tooltip on rest, and its description; alone it has its line, and no tooltip', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const part of [Switch, Checkbox])
      for (const row of [true, false]) {
        const one = h(One, { part, error: 'It must be on' });
        const m = mount(row ? h(ValueRow.Custom, { label: 'Loop', children: one }) : one);
        hover(m.find('.pu-toggle__line')!);
        await act(async () => mock.timers.tick(400));
        assert.equal(m.find('.pu-tooltip')?.textContent ?? null, row ? 'It must be on' : null);
        assert.ok(input().getAttribute('aria-describedby')!.split(' ').some((id) => dom.document.getElementById(id)?.textContent === 'It must be on'));
        assert.equal(m.find('.pu-field')!.getAttribute('data-wrong'), 'true');
        m.unmount();
        await act(async () => mock.timers.tick(1000));
      }
  } finally {
    mock.timers.reset();
  }
});

test('a mixed Switch stands in the middle and says Mixed; a press turns everything on, from false', () => {
  const commits: Commit<boolean>[] = [];
  mount(h(One, { mixed: true, start: true, commits }));
  assert.deepEqual([state(), input().checked], ['mixed', false]);
  assert.equal(dom.document.getElementById(input().getAttribute('aria-describedby')!)?.textContent, 'Mixed');
  click(input());
  assert.deepEqual(commits.map((c) => [c.from, c.value]), [[false, true]]);
});

test('a Checkbox that is some says so by the browser’s own mixed state; a press ticks all', () => {
  const commits: Commit<boolean>[] = [];
  const m = mount(h(One, { part: Checkbox, some: true, commits }));
  assert.deepEqual([state(), input().indeterminate], ['some', true]);
  click(input());
  assert.deepEqual(commits.map((c) => [c.from, c.value]), [[false, true]]);
  m.render(h(One, { part: Checkbox, some: false, commits }));
  assert.equal(input().indeterminate, false);
});

test('uncontrolled they keep their state; a form gets them by name; a group is named', () => {
  const m = mount(
    h('form', null, h(Checkbox.Group, { label: 'Export', children: [h(Checkbox, { key: 1, label: 'Sound', name: 'sound', defaultValue: true, onCommit() {} }), h(Checkbox, { key: 2, label: 'Captions', name: 'captions', defaultValue: false, onCommit() {} })] })),
  );
  assert.equal(m.find('[role="group"]')!.getAttribute('aria-label'), 'Export');
  const boxes = m.all<HTMLInputElement>('.pu-toggle__input');
  act(() => boxes[1]!.click());
  assert.deepEqual(boxes.map((b) => [b.name, b.checked]), [['sound', true], ['captions', true]]);
});
