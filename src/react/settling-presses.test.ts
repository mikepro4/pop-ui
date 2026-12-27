// Presses on rows on their way, in a real Chrome: which of them hears a press is the browser's to say, by what it draws where,
// and the small DOM of the other tests draws nothing. The way of the rows is held still at a moment of it (and is a hundred times
// as slow, so that it is not over before it is held): no press is early or late, however busy the computer is. It needs a
// Chrome; where there is none it is passed over, but never in CI.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { findChrome, startChrome, type Chrome } from '../audit/chrome.ts';
import { GUARD } from '../audit/guard.ts';
import type { Asks, Gives, Method } from '../audit/protocol.ts';

const hasChrome = ((): boolean => {
  try {
    return Boolean(findChrome());
  } catch {
    return false;
  }
})();
if (process.env.CI) assert.ok(hasChrome, 'CI has a Chrome');
const skip = hasChrome ? false : 'there is no Chrome here';

/** A list of ten, each with a × that takes it out. What is pressed says so in `told`. */
const PAGE = `
import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CloseIcon } from './icons/icons.ts';
import { IconButton } from './react/icon-button.ts';
import { ListItem } from './react/list-item.ts';
window.told = [];
function Page() {
  const [ids, setIds] = useState([...'abcdefghij']);
  const out = (id) => () => { told.push('out ' + id); setIds((now) => now.filter((one) => one !== id)); };
  return h(ListItem.List, { label: 'Lights', order: ids, selected: [], onSelect: (now) => told.push('chose ' + now) },
    ids.map((id) => h(ListItem, { key: id, id, label: 'Light ' + id, actions: h(IconButton, { icon: CloseIcon, label: 'Take out', onClick: out(id) }) })));
}
createRoot(document.querySelector('main')).render(h(Page));
`;
const SLOW = 100;
const TIMES = `:root { --pu-duration-fast: ${140 * SLOW}ms; --pu-duration-open: ${200 * SLOW}ms; --pu-duration-close: ${100 * SLOW}ms }`;

let chrome: Chrome;
let send: <M extends Method>(method: M, asks: Asks<M>) => Promise<Gives<M>>;
async function say<T>(expression: string): Promise<T> {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  assert.equal(exceptionDetails?.exception?.description, undefined);
  return result.value as T;
}
const FRAMES = 'new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))';

before(
  async () => {
    if (skip) return;
    const src = fileURLToPath(new URL('..', import.meta.url));
    const made = await build({
      stdin: { contents: `import './styles/index.css';\n${PAGE}`, resolveDir: src, loader: 'js' },
      bundle: true,
      write: false,
      outdir: 'page',
      format: 'iife',
      loader: { '.woff2': 'empty', '.svg': 'empty' },
      define: { 'process.env.NODE_ENV': '"production"' },
      logLevel: 'silent',
    });
    const [script, sheet] = ['.js', '.css'].map((end) => made.outputFiles.find((one) => one.path.endsWith(end))!.text);
    // Nothing is asked of any other computer.
    chrome = await startChrome(findChrome(), ['--host-resolver-rules=MAP * ~NOTFOUND']);
    const { browserContextId } = await chrome.send('Target.createBrowserContext', { disposeOnDetach: false });
    const { targetId } = await chrome.send('Target.createTarget', { url: 'data:text/html,<!doctype html><title>Rows</title><main style="width: 260px"></main>', browserContextId, width: 400, height: 500 });
    const { sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
    send = (method, asks) => chrome.send(method, asks, sessionId);
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await say(`${GUARD}; new Promise((done) => (document.readyState === 'complete' ? done() : addEventListener('load', done)))`);
    await say(`document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(sheet + TIMES)} })); ${script}; ${FRAMES}`);
  },
  { timeout: 120_000 },
);
after(() => chrome?.stop());

/** The rows on their way, once they are, held as they are `ms` of its 200 after they set out: what is over by then has ended.
 *  How many there are. */
const heldAt = (ms: number): Promise<number> =>
  say(`(async () => {
    const at = ${ms * SLOW};
    const out = () => document.getAnimations().some((one) => one.playState === 'running' && one.effect.target.matches('[data-settling]'));
    for (let more = 300; !out(); more -= 1) {
      if (!more) throw new Error('No row is on its way.');
      await new Promise(requestAnimationFrame);
    }
    for (const one of document.getAnimations()) {
      if (one.effect.getComputedTiming().endTime <= at) one.finish();
      else { one.pause(); one.currentTime = at; }
    }
    await ${FRAMES};
    return document.querySelectorAll('[data-settling]').length;
  })()`);
/** Every row in its place. */
const stand = (): Promise<void> => say(`(document.getAnimations().forEach((one) => one.finish()), ${FRAMES})`);
/** The middle of something in the row that stands there, counted from the top, in the window. */
const placeOf = (row: number, what: string): Promise<[number, number]> =>
  say(`(() => { const { x, y, width, height } = document.querySelectorAll('.pu-listitem:not([data-pu-leaving])')[${row}].querySelector('${what}').getBoundingClientRect(); return [x + width / 2, y + height / 2]; })()`);
async function press([x, y]: readonly [number, number]): Promise<void> {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
const told = (): Promise<string[]> => say('told.splice(0)');

test('six presses at one place, each as the rows are 160 ms on their way: the × there takes out a row every time', { skip }, async () => {
  const at = await placeOf(1, 'button');
  await press(at);
  for (let more = 0; more < 5; more += 1) {
    assert.ok((await heldAt(160)) > 0, 'they are on their way still');
    await press(at);
  }
  assert.deepEqual(await told(), ['out b', 'out c', 'out d', 'out e', 'out f', 'out g']);
});

test('a press that comes at once is of the row that will stand there, and not of the one that is seen there', { skip }, async () => {
  // h, i and j have come up: another is taken out over them, and what is pressed is the place of the last but one.
  await stand();
  const at = await placeOf(2, '.pu-listitem__name');
  await press(await placeOf(1, 'button'));
  assert.ok((await heldAt(16)) > 0);
  await press(at);
  assert.deepEqual(await told(), ['out h', 'chose j']);
});
