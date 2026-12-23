// What is typed in a field of the page's is kept by a press on anything of a chat's field, its next steps, who answers and
// the steps to take, once and before what was pressed hears it, though the press takes no keyboard (typing.ts).
import { dom } from './dom.test-helper.ts';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { tidy } from './composer.test-helper.ts';
import { mount } from './render.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { AnswererChip } from './answerer-chip.ts';
import { Composer } from './composer.ts';
import { SECOND_MS } from './second-press.ts';
import { StepsCard } from './steps-card.ts';
import { Suggestions } from './suggestions.ts';
import { TextField } from './text-field.ts';

const pass = (ms: number): void =>
  act(() => {
    for (let at = 0; at < ms; at += 16) runFrame();
    mock.timers.tick(ms);
  });
/** Nothing of a page is left, nor what was heard for a second press of its. */
const over = (): void => {
  tidy();
  pass(2 * SECOND_MS);
};
useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  over();
  mock.timers.reset();
});

const $ = <E extends Element = HTMLElement>(selector: string): E => dom.document.querySelector<E>(selector)!;
let heard: string[] = [];

function Page({ working = false }: { working?: boolean }): ReactNode {
  const [name, setName] = useState('Title');
  const tell = (what: string) => () => void heard.push(`${what}, with ${name}`);
  return h('div', { 'data-density': 'compact', onMouseDown: (event: { preventDefault(): void }) => event.preventDefault() },
    h(TextField, { label: 'Name', value: name, onCommit: (c: { value: string }) => (heard.push('commit'), setName(c.value)) } as never),
    h(StepsCard, { title: 'Turn it on', steps: [{ id: 'a', title: 'Open it', state: 'next', action: 'Open' }], onAction: tell('step') }),
    h(Suggestions, { items: [{ id: 's', text: 'Slower' }], onPick: tell('suggestion'), onDismiss: tell('not this') }),
    h(Composer, {
      defaultValue: working ? '' : 'Slower, please',
      onSend: tell('send'),
      working,
      onStop: tell('stop'),
      attachments: [{ id: 'p', label: 'bay.png' }],
      onRemoveAttachment: tell('leave out'),
      waiting: [{ id: 'w', text: 'And calmer' }],
      onWaiting: (_: string, what: string) => tell(what)(),
      addMenu: [{ id: 'file', label: 'A file', onSelect: tell('add') }],
      end: h(AnswererChip, { name: 'Ada', state: 'connected', sheet: 'About her', onOpenChange: tell('who answers') } as never),
      tools: h('button', { id: 'tool', type: 'button', onClick: tell('tool') }, 'Tool'),
    }),
  );
}

const event = (el: Element, type: string, by: 'mouse' | 'touch'): Promise<void> =>
  act(async () => {
    const pointer = type.startsWith('pointer');
    const at = { bubbles: true, cancelable: true, composed: true, clientX: 40, clientY: 40, button: 0, buttons: type.endsWith('down') ? 1 : 0, detail: pointer ? 0 : 1 };
    const e = pointer ? new dom.PointerEvent(type, { ...at, pointerId: by === 'mouse' ? 1 : 7, pointerType: by, isPrimary: true }) : new dom.MouseEvent(type, at);
    if (!pointer) Object.defineProperty(e, 'isTrusted', { value: true });
    el.dispatchEvent(e);
  });
async function press(el: Element, by: 'mouse' | 'touch'): Promise<void> {
  for (const type of by === 'mouse' ? ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'] : ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) await event(el, type, by);
}

const THINGS: Record<string, [selector: string, says: string | null, working?: boolean]> = {
  'the button of a step': ['.pu-stepscard button', 'step'],
  'a next step': ['.pu-suggestions__chip', 'suggestion'],
  Send: ['.pu-composer__send', 'send'],
  Stop: ['.pu-composer__send', 'stop', true],
  'the × of a chip': ['.pu-composer__chip button', 'leave out'],
  'Edit of a message that waits': ['.pu-composer__waiting button', 'edit'],
  'the × of a message that waits': ['.pu-composer__waiting button + button', 'remove'],
  'a tool of the page’s': ['#tool', 'tool'],
  Add: ['.pu-composer__side button', null],
  'who answers': ['.pu-answerer', null],
};
for (const [thing, [selector, says, working]] of Object.entries(THINGS))
  test(`a name typed, then ${thing} pressed, which takes no keyboard: the name kept once, before it is heard`, async () => {
    for (const by of ['mouse', 'touch'] as const) {
      heard = [];
      mount(h(Page, { working: working ?? false }));
      const field = $<HTMLInputElement>('.pu-textfield__input');
      act(() => field.focus());
      await typeInto(field, 'Titles');
      await press($(selector), by);
      const told = heard.filter((x) => !x.startsWith('who answers'));
      assert.deepEqual(told, says === null ? ['commit'] : ['commit', `${says}, with Titles`], by);
      over();
    }
  });

test('a next step held by a finger until its menu opens: the name is kept as the hold is reached', async () => {
  heard = [];
  mount(h(Page));
  const field = $<HTMLInputElement>('.pu-textfield__input');
  act(() => field.focus());
  await typeInto(field, 'Titles');
  await event($('.pu-suggestions__chip'), 'pointerdown', 'touch');
  assert.deepEqual(heard, []);
  await act(async () => mock.timers.tick(500));
  assert.deepEqual(heard, ['commit']);
});
