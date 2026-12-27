// Who keeps the scroll at its end, and who lets it go (base.css): the lists, read as text, and what a wheel does in a real
// Chrome. What a wheel does is the browser's to say, and the small DOM of the other tests scrolls nothing; where there is no
// Chrome that part is passed over, but never in CI.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { loadSheets, selectors, type Block } from '../../scripts/styles/css.ts';
import { findChrome, startChrome, type Chrome } from '../audit/chrome.ts';
import type { Asks, Gives, Method } from '../audit/protocol.ts';

const sheets = loadSheets();
const base = sheets.find((one) => one.file === 'base.css')!.blocks;
const parts = sheets.filter((one) => one.file.startsWith('components/')).flatMap((one) => one.blocks);
const said = (block: Block): string[] => block.decls.map(({ prop, value }) => `${prop}: ${value}`);
/** Every selector of a rule, those it is nested in written out. */
const whole = (block: Block): string[] => {
  const chain = block.path.filter((one) => !one.startsWith('@'));
  return chain.slice(1).reduce((all, one) => all.flatMap((outer) => selectors(one).map((inner) => (inner.includes('&') ? inner.replaceAll('&', outer) : `${outer} ${inner}`))), selectors(chain[0] ?? ''));
};
/** What a selector is of: the last of its chain, without what is said in parentheses. */
const subject = (selector: string): string => selector.replace(/\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '').split(/[\s>+~]+/).at(-1)!;
const classOf = (selector: string): string => /\.pu-[\w-]+/.exec(subject(selector))![0];

const SCROLLS = '@supports (animation-timeline: scroll())';
const [down, either, across, ...more] = base.filter((one) => one.decls.some(({ prop, value }) => prop.startsWith('overscroll-behavior') && value === 'contain'));
const told = (list: Block): string[] => said(base.find((one) => one.prelude === SCROLLS && one.path.at(-2) === list.prelude)!);
/** What keeps the scroll of a box that goes these ways: an animation of ours for each, after three places left to a page's own. */
const keeps = (prop: string, value: string, ...ways: ('x' | 'y')[]): string[] => {
  const each = (free: string, ours: (way: 'x' | 'y') => string): string => [free, free, free, ...ways.map(ours)].join(', ');
  return [`${prop}: ${value}`, `animation-name: ${each('none', (way) => (way === 'y' ? 'pu-keeps' : 'pu-keeps-x'))}`, `animation-timeline: ${each('auto', (way) => `scroll(self ${way})`)}`, `animation-range: ${each('normal', () => '0% 200%')}`];
};

test('a box in a page keeps the scroll while it has something to scroll, and always in a browser that cannot tell', () => {
  assert.ok(down && either && across && !more.length);
  assert.deepEqual([down, either, across].map(said), [['overscroll-behavior: contain'], ['overscroll-behavior: contain'], ['overscroll-behavior-x: contain']]);
  const both = 'var(--pu-keeps-x, auto) var(--pu-keeps-y, auto)';
  assert.deepEqual(told(down), keeps('overscroll-behavior', both, 'y'));
  assert.deepEqual(told(either), keeps('overscroll-behavior', both, 'y', 'x'));
  assert.deepEqual(told(across), keeps('overscroll-behavior-x', 'var(--pu-keeps-x, auto)', 'x'));
  // Held back from what is in the box: a list in a list has its own.
  for (const name of ['--pu-keeps-x', '--pu-keeps-y']) assert.deepEqual(said(base.find((one) => one.prelude === `@property ${name}`)!), ['syntax: "*"', 'inherits: false']);
});

test('what is in the lists scrolls that way, and nothing else says it by itself but what lies over the page', () => {
  const scrolls = (name: string, way: 'x' | 'y'): boolean =>
    parts.some((one) => whole(one).some((selector) => subject(selector).startsWith(name)) && one.decls.some(({ prop, value }) => (prop === `overflow-${way}` && value === 'auto') || (prop === 'overflow' && value.split(' ').at(way === 'x' ? 0 : -1) === 'auto')));
  for (const selector of [...selectors(down!.prelude), ...selectors(either!.prelude)]) assert.ok(scrolls(classOf(selector), 'y'), selector);
  for (const selector of selectors(across!.prelude)) assert.ok(scrolls(classOf(selector), 'x') && !scrolls(classOf(selector), 'y'), selector);
  const OVER = ['choice-turn', 'command-palette', 'dialog', 'font-picker', 'keys-sheet', 'library-browser', 'menu', 'popover', 'select', 'sheet'];
  const say = sheets.filter((one) => one.file.startsWith('components/') && one.blocks.some((block) => block.decls.some(({ prop }) => prop.startsWith('overscroll-behavior'))));
  assert.deepEqual(say.map((one) => one.file.slice(11, -4)).sort(), OVER, 'a box that scrolls in a page goes into a list of base.css');
});

test('an animation of such a box’s own names those that keep its scroll, whose place it would take', () => {
  const listed = [down, either, across].flatMap((one) => selectors(one!.prelude)).map(classOf);
  const theirs = parts.filter((one) => one.decls.some(({ prop }) => prop === 'animation') && whole(one).some((selector) => /^\*/.test(subject(selector)) || listed.some((name) => subject(selector).split(/[.[:]/)[1] === name.slice(1) && !subject(selector).includes('::'))));
  assert.ok(theirs.length >= 5, 'the strip of a tool rail, and what a side panel holds');
  for (const one of theirs) assert.match(one.decls.find(({ prop }) => prop === 'animation')!.value, /, pu-keeps-x linear$|^none$/, one.path.join(' > '));
});

// ------------------------------------------------------------------------------------------------------ in a Chrome

const hasChrome = ((): boolean => {
  try {
    return Boolean(findChrome());
  } catch {
    return false;
  }
})();
if (process.env.CI) assert.ok(hasChrome, 'CI has a Chrome');
const skip = hasChrome ? false : 'there is no Chrome here';

/** A page that scrolls both ways, and in it a long panel, a short one, a wide one, a long and a short one in a dock at the side, and
 *  two rows of tabs. */
const PAGE = (() => {
  const box = (id: string, holds: string, name = 'pu-panel__body'): string => `<div class="${name}" id="${id}" style="box-sizing: border-box; flex: none; width: 200px; max-height: 200px"><div style="${holds}"></div></div>`;
  const docked = (inner: string): string => `<div class="pu-dock" data-direction="row" data-side="start" style="width: 240px; height: 260px"><div class="pu-dock__body"><div class="pu-panel" style="height: 240px">${inner}</div></div></div>`;
  return `<div style="width: 3000px; height: 3000px; padding: 400px; display: grid; justify-items: start; align-content: start; gap: 20px">
    ${box('long', 'height: 900px')}${box('short', 'height: 60px')}${box('wide', 'width: 900px; height: 60px')}
    ${docked(box('dock-long', 'height: 900px'))}${docked(box('dock-short', 'height: 60px'))}
    ${box('tabs-long', 'flex: none; width: 900px; height: 30px', 'pu-tabs')}${box('tabs-short', 'width: 60px; height: 30px', 'pu-tabs')}
  </div>`;
})();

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
    const made = await build({ entryPoints: [fileURLToPath(new URL('index.css', import.meta.url))], bundle: true, write: false, loader: { '.woff2': 'empty', '.svg': 'empty' }, logLevel: 'silent' });
    // Nothing is asked of any other computer, and a wheel's step is taken at once.
    chrome = await startChrome(findChrome(), ['--host-resolver-rules=MAP * ~NOTFOUND', '--disable-smooth-scrolling']);
    const { browserContextId } = await chrome.send('Target.createBrowserContext', { disposeOnDetach: false });
    const { targetId } = await chrome.send('Target.createTarget', { url: 'data:text/html,<!doctype html><title>Boxes</title><main></main>', browserContextId, width: 800, height: 600 });
    const { sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
    send = (method, asks) => chrome.send(method, asks, sessionId);
    await say(`new Promise((done) => (document.readyState === 'complete' ? done() : addEventListener('load', done)))`);
    await say(`document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(made.outputFiles[0]!.text)} })); document.querySelector('main').innerHTML = ${JSON.stringify(PAGE)}; ${FRAMES}`);
  },
  { timeout: 120_000 },
);
after(() => chrome?.stop());

/** What a step of the wheel over the middle of a box moves, once the box is at its start or its end (and what is round it in a
 *  popover, at its start). */
async function turn(id: string, from: 'start' | 'end', across = false): Promise<'the page' | 'the popover' | 'the box' | 'nothing'> {
  const [x, y] = await say<[number, number]>(`(async () => {
    const box = document.getElementById('${id}');
    const round = box.closest('.pu-popover__body');
    if (round) round.scrollTo(0, 0);
    else box.scrollIntoView({ block: 'center', inline: 'center' });
    box.scrollTo(${from === 'end' ? '1e6, 1e6' : '0, 0'});
    await ${FRAMES};
    window.stood = [scrollX + scrollY, box.scrollLeft + box.scrollTop, round?.scrollTop];
    const { x, y, width, height } = box.getBoundingClientRect();
    return [x + width / 2, y + height / 2];
  })()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: across ? 50 : 0, deltaY: across ? 0 : 50 });
  return say(`(async () => {
    const box = document.getElementById('${id}');
    for (const until = performance.now() + 300; performance.now() < until; await new Promise(requestAnimationFrame)) {
      if (scrollX + scrollY !== stood[0]) return 'the page';
      if (box.closest('.pu-popover__body')?.scrollTop !== stood[2]) return 'the popover';
      if (box.scrollLeft + box.scrollTop !== stood[1]) return 'the box';
    }
    return 'nothing';
  })()`);
}

for (const less of [false, true])
  test(`a wheel over a short box moves the page; a long one scrolls, and at its end the page stands still${less ? ', with less motion asked for too' : ''}`, { skip }, async () => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: less ? 'reduce' : 'no-preference' }] });
    for (const one of ['', 'dock-']) {
      assert.equal(await turn(`${one}short`, 'start'), 'the page', one);
      assert.deepEqual([await turn(`${one}long`, 'start'), await turn(`${one}long`, 'end')], ['the box', 'nothing'], one);
    }
    assert.deepEqual([await turn('tabs-short', 'start', true), await turn('tabs-long', 'start', true), await turn('tabs-long', 'end', true)], ['the page', 'the box', 'nothing']);
    // Up and down over tabs, however many, is the page's, and so it is over a panel with something wide in it.
    assert.deepEqual([await turn('tabs-short', 'start'), await turn('tabs-long', 'start')], ['the page', 'the page']);
    assert.deepEqual([await turn('wide', 'start', true), await turn('wide', 'end', true), await turn('wide', 'start')], ['the box', 'nothing', 'the page']);
  });

test('a box keeps the scroll from when it has something to scroll, and lets go of it when it has no more', { skip }, async () => {
  const grow = (height: number): Promise<void> => say(`(document.querySelector('#short > div').style.height = '${height}px', ${FRAMES})`);
  // Short again from its start, and from its end, where an animation that is over would go on as it was.
  for (const last of ['start', 'end'] as const) {
    await grow(900);
    assert.deepEqual([await turn('short', 'start'), await turn('short', 'end')], ['the box', 'nothing'], last);
    await say(`(document.getElementById('short').scrollTo(0, ${last === 'end' ? '1e6' : '0'}), ${FRAMES})`);
    await grow(60);
    assert.equal(await turn('short', 'start'), 'the page', last);
  }
});

test('an animation of a page’s own on such a box goes by the time, as it was written, and takes the place of ours', { skip }, async () => {
  await say(`document.head.append(Object.assign(document.createElement('style'), { textContent: '@keyframes come { from { opacity: 0 } } @keyframes rise { from { translate: 0 9px } } @keyframes grow { from { scale: 0.9 } }' }))`);
  for (const [as, own, many] of [['whole', 'animation: come 50ms', 1], ['by its name', 'animation-name: come; animation-duration: 50ms', 1], ['three by their names', 'animation-name: come, rise, grow; animation-duration: 50ms', 3]] as const) {
    const [by, shows] = await say<[boolean[], string[]]>(`(async () => {
      const box = document.getElementById('long');
      box.style.cssText += ';${own}';
      const running = box.getAnimations();
      const by = running.map((one) => one.timeline === document.timeline);
      if (!by.includes(false)) await Promise.all(running.map((one) => one.finished));
      const { opacity, translate, scale } = getComputedStyle(box);
      return [by, [opacity, translate, scale]];
    })()`);
    assert.deepEqual([by, shows], [Array(many).fill(true), ['1', 'none', 'none']], as);
    assert.deepEqual([await turn('long', 'start'), await turn('long', 'end')], ['the box', 'the page'], as);
    await say(`(document.getElementById('long').style.animation = '', ${FRAMES})`);
    assert.equal(await turn('long', 'end'), 'nothing', 'and ours is back when it is gone');
  }
});

test('the library of easings in a popover takes the room it is left; with too little, its list gives the popover the scroll at its end', { skip }, async () => {
  // As a row has it: something over it (its pad), and the popover held to a room.
  const open = (over: number): Promise<number> => say(`(async () => {
    document.getElementById('over')?.remove();
    document.body.insertAdjacentHTML('beforeend', '<div class="pu-popover" id="over" data-placed style="left: 540px; max-height: 300px"><div class="pu-popover__body"><div class="pu-easerow__popover" style="width: 220px"><div style="flex: none; height: ${over}px"></div><div class="pu-easelibrary" data-layout="dock"><div class="pu-easelibrary__head"></div><div class="pu-easelibrary__body" id="library"><div style="height: 900px"></div></div></div></div></div></div>');
    await ${FRAMES};
    const round = document.querySelector('#over > .pu-popover__body');
    return round.scrollHeight - round.clientHeight;
  })()`);
  assert.equal(await open(60), 0, 'it fits');
  assert.deepEqual([await turn('library', 'start'), await turn('library', 'end')], ['the box', 'nothing']);
  assert.ok((await open(160)) > 30, 'it does not');
  assert.deepEqual([await turn('library', 'start'), await turn('library', 'end')], ['the box', 'the popover']);
  await say(`document.getElementById('over').remove()`);
});
