// PanelGroup's development hint about a loose child, in a file of its own: a hint is said once per process, so the
// quiet case must come before any test that says it.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, wait } from './render.test-helper.ts';
import { measure } from './frame.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useEffect, useState, type ReactNode } from 'react';
import { PanelGroup } from './panel-group.ts';
import { Panel } from './panel.ts';

let undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
});

let arrive: (() => void) | null = null;
function Late(): ReactNode {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    arrive = () => setReady(true);
    return () => void (arrive = null);
  }, []);
  return ready ? h(Panel, { id: 'late', title: 'Late', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: 'rows' }) : null;
}

function heard(): { said: string[]; stop(): void } {
  const warn = console.warn;
  const said: string[] = [];
  console.warn = (...args: unknown[]) => void said.push(String(args[0]));
  return { said, stop: () => void (console.warn = warn) };
}

const loose = (said: string[]) => said.some((w) => /neither a Panel with a dock/.test(w));

test('a region still empty, its panel to come late, is not said to be loose, before or after it comes', async () => {
  const ear = heard();
  try {
    undo.push(measure('pu-group', 1440, 800));
    mount(h(PanelGroup, { children: [h(Late, { key: 'a' }), h(PanelGroup.Fill, { key: 'f', children: 'picture' })] }));
    await wait(20);
    assert.equal(loose(ear.said), false, ear.said.join(' / '));
    act(() => arrive?.());
    await wait(5);
    assert.ok(dom.document.getElementById('late')?.closest('.pu-dock[data-side]'), 'docked');
    assert.equal(loose(ear.said), false);
  } finally {
    ear.stop();
  }
});

test('a region that has drawn something that is not a panel is said to be loose', async () => {
  const ear = heard();
  try {
    undo.push(measure('pu-group', 1440, 800));
    mount(h(PanelGroup, { children: [h('aside', { key: 'a', id: 'aside' }, 'side'), h(PanelGroup.Fill, { key: 'f', children: 'picture' })] }));
    await wait(20);
    assert.equal(loose(ear.said), true);
  } finally {
    ear.stop();
  }
});
