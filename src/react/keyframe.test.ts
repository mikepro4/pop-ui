// Keyframe, the diamond, rendered by React 19 over a small DOM: its three shapes, its names, one call a press, its keys
// that go no further, its own menu, and the render prop.
import { dom, key } from './dom.test-helper.ts';
import { mountTree } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { Keyframe, type KeyframeProps } from './keyframe.ts';
import { MessagesProvider } from './messages-provider.ts';

const menu = () => dom.document.querySelector('[role="menu"]') as HTMLElement | null;

test('three states, one box: the shape tells them apart (outline, a dot, filled), never colour alone', () => {
  for (const [state, dot, name] of [
    ['none', false, 'Add a keyframe: Glow'],
    ['some', true, 'Add a keyframe: Glow'],
    ['here', false, 'Delete the keyframe: Glow'],
  ] as const) {
    const t = mountTree(h(Keyframe, { state, label: 'Glow', onToggle() {} }));
    const button = t.q<HTMLButtonElement>('button');
    assert.equal(button.getAttribute('data-state'), state);
    assert.equal(button.getAttribute('type'), 'button');
    assert.equal(button.getAttribute('aria-label'), name);
    assert.equal(button.getAttribute('aria-pressed'), null, 'no aria-pressed: the name says the action');
    assert.equal(button.getAttribute('aria-keyshortcuts'), 'K');
    assert.equal(!!t.q('.pu-keyframe__dot'), dot);
    assert.equal(t.q('svg').getAttribute('viewBox'), '0 0 16 16');
    const described = button.getAttribute('aria-describedby');
    if (state === 'some') assert.equal(dom.document.getElementById(described!)?.textContent, 'Keyframes at other moments');
    else assert.equal(described, null);
    t.unmount();
  }
});

test('a press calls onToggle once; the diamond does not change its own state', async () => {
  let presses = 0;
  const t = mountTree(h(Keyframe, { state: 'none', label: 'Glow', onToggle: () => void (presses += 1) }));
  const button = t.q<HTMLButtonElement>('button');
  await act(async () => button.click());
  assert.equal(presses, 1);
  assert.equal(button.getAttribute('data-state'), 'none');
  t.unmount();

  function Owner() {
    const [state, setState] = useState<KeyframeProps['state']>('none');
    return h(Keyframe, { state, label: 'Glow', onToggle: () => setState((s) => (s === 'here' ? 'none' : 'here')) });
  }
  const owned = mountTree(h(Owner));
  await act(async () => owned.q<HTMLButtonElement>('button').click());
  assert.equal(owned.q('button').getAttribute('data-state'), 'here');
  assert.equal(owned.q('button').getAttribute('aria-label'), 'Delete the keyframe: Glow');
  owned.unmount();
});

test('↵ and Space go no further than the diamond: an application’s Play on Space does not also run', async () => {
  const t = mountTree(h(Keyframe, { state: 'none', onToggle() {} }));
  let heard = 0;
  const play = (event: KeyboardEvent) => {
    if (event.key === ' ' || event.key === 'Enter') heard += 1;
  };
  dom.addEventListener('keydown', play);
  dom.addEventListener('keyup', play);
  const button = t.q('button');
  await act(async () => key(button, 'keydown', ' '));
  await act(async () => key(button, 'keyup', ' '));
  await act(async () => key(button, 'keydown', 'Enter'));
  assert.equal(heard, 0);
  dom.removeEventListener('keydown', play);
  dom.removeEventListener('keyup', play);
  t.unmount();
});

test('disabled: no press, and the menu line is off', async () => {
  let presses = 0;
  const t = mountTree(h(Keyframe, { state: 'some', label: 'Glow', disabled: true, onToggle: () => void (presses += 1) }));
  await act(async () => t.q<HTMLButtonElement>('button').click());
  assert.equal(presses, 0);
  await act(async () => void t.q('button').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.equal(menu()?.querySelector('[role="menuitem"]')?.getAttribute('aria-disabled'), 'true');
  await act(async () => key(menu()!, 'keydown', 'Escape'));
  t.unmount();
});

test('its own menu by a right click and ⇧ F10: the one line of its press; a right click never reaches the row', async () => {
  let presses = 0;
  let rowHeard = 0;
  const t = mountTree(
    h('div', { onContextMenu: () => void (rowHeard += 1) }, h(Keyframe, { state: 'here', label: 'Glow', onToggle: () => void (presses += 1) })),
  );
  const button = t.q('button');
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
  await act(async () => void button.dispatchEvent(event));
  assert.equal(event.defaultPrevented, true);
  assert.equal(rowHeard, 0);
  assert.deepEqual([...menu()!.querySelectorAll('.pu-menu__word')].map((w) => w.textContent), ['Delete the keyframe']);
  await act(async () => (menu()!.querySelector('[role="menuitem"]') as HTMLElement).click());
  assert.equal(presses, 1);
  same(dom.document.activeElement, button, 'focus back on the diamond');

  await act(async () => key(button, 'keydown', 'F10', { shiftKey: true }));
  assert.ok(menu());
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Enter'));
  assert.equal(presses, 2);

  const quiet = mountTree(h(Keyframe, { state: 'none', menu: false, onToggle() {} }));
  const none = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  await act(async () => void quiet.q('button').dispatchEvent(none));
  assert.equal(none.defaultPrevented, true);
  same(menu(), null);
  quiet.unmount();
  t.unmount();
});

test('words come from the messages; a render prop draws another element with the same behaviour', async () => {
  const t = mountTree(h(MessagesProvider, { messages: { addKeyframe: 'Key it' }, children: h(Keyframe, { state: 'none', label: 'Glow' }) }));
  assert.equal(t.q('button').getAttribute('aria-label'), 'Key it: Glow');
  t.unmount();

  let presses = 0;
  const own = mountTree(h(Keyframe, { state: 'some', label: 'Glow', onToggle: () => void (presses += 1), render: h('span', { role: 'button', tabIndex: 0, className: 'mine' }) }));
  const span = own.q('span.mine');
  assert.equal(span.getAttribute('data-state'), 'some');
  assert.equal(span.getAttribute('aria-label'), 'Add a keyframe: Glow');
  await act(async () => (span as HTMLElement).click());
  assert.equal(presses, 1);
  own.unmount();

  const drawn = mountTree(h(Keyframe, { state: 'here', render: (props, state) => h('i', { ...props, 'data-mine': state.state }) }));
  assert.equal(drawn.q('i').getAttribute('data-mine'), 'here');
  drawn.unmount();
});
