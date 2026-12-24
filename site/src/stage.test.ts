// A stage under a reader's hands: what was changed inside the part is put back by Start over, which the panel alone cannot
// know of; and a part that throws leaves the page it stands on, with a way to begin again.
import { dom } from '../../src/react/dom.test-helper.ts';
import { cleanup, mount } from '../../src/react/render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ComponentType } from 'react';
import { useKnobs } from './knob.ts';
import { Stage } from './stage.ts';

afterEach(cleanup);

// The small DOM measures nothing.
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

const code = `import { useState } from 'react';\n\nexport default function Part() {\n  const [spread, setSpread] = useState(20);\n  return <button />;\n}`;

const stand = (part: ComponentType) => {
  const m = mount(h('main', null, h('h1', null, 'A part'), h(Stage, { name: 'Part', code, knobs: [{ name: 'on', kind: 'switch', says: '', optional: true, fallback: false }], first: 1, start: { on: false }, part })));
  const over = () => m.all<HTMLButtonElement>('button').filter((one) => one.textContent === 'Start over');
  const press = (one: Element): void => act(() => void one.dispatchEvent(new (dom as unknown as typeof globalThis).MouseEvent('click', { bubbles: true, cancelable: true })));
  return { m, over, press };
};

test('Start over can be pressed once the part was touched, and mounts it anew with what it began with', () => {
  const { m, over, press } = stand(function Part() {
    const [spread, setSpread] = useState(20);
    return h('button', { id: 'part', onClick: () => setSpread(64) }, spread);
  });
  assert.ok(over()[0]!.disabled, 'nothing was touched yet');
  press(m.find('#part')!);
  assert.equal(m.find('#part')!.textContent, '64');
  assert.ok(!over()[0]!.disabled, 'the part was touched');
  press(over()[0]!);
  assert.equal(m.find('#part')!.textContent, '20');
  assert.ok(over()[0]!.disabled, 'it stands as it began');
});

test('a part that throws is put away by itself, in one line, and Start over brings it back', () => {
  const said = console.error;
  console.error = () => undefined;
  try {
    let broken = true;
    const { m, over, press } = stand(function Part() {
      useKnobs();
      const [bad, setBad] = useState(false);
      if (bad && broken) throw new Error('the part’s own');
      return h('button', { id: 'part', onClick: () => setBad(true) }, 'Break');
    });
    press(m.find('#part')!);
    assert.equal(m.find('#part'), null);
    assert.equal(m.find('h1')!.textContent, 'A part', 'the page stays');
    assert.ok(m.find('.doc-code'), 'and so does the code');
    assert.match(m.find('[role=alert]')!.textContent ?? '', /^The part stopped with an error\./);
    broken = false;
    press(over()[0]!);
    assert.ok(m.find('#part'));
    assert.equal(m.find('[role=alert]'), null);
  } finally {
    console.error = said;
  }
});
