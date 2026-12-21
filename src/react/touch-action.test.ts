// A part that keeps a touch-action on purpose declares it to the hook (`touchAction`): the check in development then
// stays quiet for that value, says a different one with both named (a stylesheet changed it), and with nothing
// declared says what it said before. Each case loads the hook afresh: a hook says its warning once a page.
import { dom, pointer } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement, useRef } from 'react';
import { createRoot } from 'react-dom/client';

type DragModule = typeof import('./use-pointer-drag.ts');
type ViewModule = typeof import('./use-touch-view.ts');
let fresh = 0;
const load = async <T>(file: string): Promise<T> => (await import(new URL(`${file}?case=${(fresh += 1)}`, import.meta.url).href)) as T;

/** What console.warn heard while `run` ran. */
async function heard(run: () => Promise<void>): Promise<string[]> {
  const said: string[] = [];
  const warn = console.warn;
  console.warn = (message: string) => void said.push(message);
  try {
    await run();
  } finally {
    console.warn = warn;
  }
  return said;
}

/** A drag on an element with this touch-action, the part declaring `declared`; one press of a finger. */
async function pressDrag(action: string, declared: string | undefined): Promise<string[]> {
  const { usePointerDrag } = await load<DragModule>('./use-pointer-drag.ts');
  return heard(async () => {
    function Probe() {
      const drag = usePointerDrag<HTMLDivElement>({ onMove: () => {}, ...(declared !== undefined ? { touchAction: declared } : {}) });
      return createElement('div', { ref: drag.ref, 'data-part': 'box', style: { touchAction: action } });
    }
    const host = dom.document.createElement('div');
    dom.document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(createElement(Probe)));
    const box = host.querySelector('[data-part="box"]') as HTMLElement;
    await act(async () => pointer(box, 'pointerdown', 100, { pointerType: 'touch' }));
    await act(async () => pointer(box, 'pointerup', 100, { pointerType: 'touch' }));
    act(() => root.unmount());
    host.remove();
  });
}

/** A touch view on an area with this touch-action, the part declaring `declared`; one finger down and up. */
async function touchView(action: string, declared: string | undefined): Promise<string[]> {
  const { useTouchView } = await load<ViewModule>('./use-touch-view.ts');
  return heard(async () => {
    function Probe() {
      const area = useRef<HTMLDivElement>(null);
      useTouchView(area, { zoom: () => {}, pan: () => {} }, declared !== undefined ? { touchAction: declared } : {});
      return createElement('div', { ref: area, 'data-part': 'area', style: { touchAction: action } });
    }
    const host = dom.document.createElement('div');
    dom.document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(createElement(Probe)));
    const area = host.querySelector('[data-part="area"]') as HTMLElement;
    await act(async () => pointer(area, 'pointerdown', 100, { pointerType: 'touch', y: 100 }));
    await act(async () => pointer(area, 'pointerup', 100, { pointerType: 'touch', y: 100 }));
    act(() => root.unmount());
    host.remove();
  });
}

test('usePointerDrag: a declared touch-action that the element has is quiet, in any order of its words', async () => {
  assert.deepEqual(await pressDrag('auto', 'auto'), []);
  assert.deepEqual(await pressDrag('pan-y pan-x', 'pan-x pan-y'), []);
});

test('usePointerDrag: a declared touch-action the element does not have is said, with both named', async () => {
  const said = await pressDrag('pan-y', 'auto');
  assert.equal(said.length, 1);
  assert.match(said[0] ?? '', /touch-action "pan-y" where its part declared "auto"/);
});

test('usePointerDrag: undeclared, as before: none is quiet and auto is said', async () => {
  assert.deepEqual(await pressDrag('none', undefined), []);
  const said = await pressDrag('auto', undefined);
  assert.equal(said.length, 1);
  assert.match(said[0] ?? '', /touch-action "auto", so a browser on a touch screen may take the drag/);
});

test('useTouchView: a declared touch-action that the area has is quiet; another is said with both named; undeclared, as before', async () => {
  assert.deepEqual(await touchView('pan-x pan-y', 'pan-x pan-y'), []);
  const changed = await touchView('auto', 'pan-x pan-y');
  assert.equal(changed.length, 1);
  assert.match(changed[0] ?? '', /touch-action "auto" where its part declared "pan-x pan-y"/);
  assert.deepEqual(await touchView('none', undefined), []);
  const plain = await touchView('pan-x pan-y', undefined);
  assert.equal(plain.length, 1);
  assert.match(plain[0] ?? '', /area has touch-action "pan-x pan-y", so the browser/);
});
