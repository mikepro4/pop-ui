// EaseLibrary, rendered by React 19 over a small DOM: rest, leave and press in order; find; the shelves; the keys
// through the find field; a row's menu and copy as CSS; the sheet's two taps and Keep; the strip; loading.
import { dom, key } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, createElement as h, useState } from 'react';
import { toCSS } from '../time/css.ts';
import { PRESETS } from '../time/presets.ts';
import type { Ease } from '../time/types.ts';
import { EaseLibrary, openAll, type EaseLibraryProps, type OwnEase } from './ease-library.ts';
import { hover, leave, mountTree, rightClick } from './render.test-helper.ts';

/** The pointer moves over an element (a real pointer moves before it rests: a list does not wear a row under a parked pointer). */
const moveOver = (el: Element) =>
  act(() => {
    el.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  });


type Heard = { preview: (Ease | null)[]; pick: Ease[]; saved: OwnEase[] };

function library(more: Partial<EaseLibraryProps> = {}) {
  const heard: Heard = { preview: [], pick: [], saved: [] };
  const t = mountTree(
    h(EaseLibrary, {
      onPreview: (e: Ease | null) => void heard.preview.push(e),
      onPick: (e: Ease) => void heard.pick.push(e),
      onSave: (s: OwnEase) => void heard.saved.push(s),
      ...more,
    }),
  );
  const options = () => [...t.host.querySelectorAll<HTMLElement>('[role="option"]')];
  const names = () => options().map((o) => o.querySelector('.pu-easelibrary__name')!.textContent);
  const find = t.q<HTMLInputElement>('.pu-easelibrary__find');
  return { ...t, heard, options, names, find, root: t.q('.pu-easelibrary') };
}

const type = (input: HTMLInputElement, text: string) =>
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, text);
    input.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });

test('the 58 presets in their 8 groups, a listbox of options in named groups, the chosen one marked', () => {
  const t = library({ value: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  assert.equal(t.options().length, 58);
  const groups = [...t.host.querySelectorAll('[role="group"][aria-labelledby]')].filter((g) => g.querySelector('[role="option"]'));
  assert.equal(groups.length, 8);
  assert.deepEqual(groups.map((g) => g.querySelectorAll('[role="option"]').length), [5, 10, 8, 10, 7, 9, 5, 4]);
  const listbox = t.q('[role="listbox"]');
  assert.equal(listbox.getAttribute('aria-label'), 'Easings');
  assert.equal(t.find.getAttribute('role'), 'combobox');
  assert.equal(t.find.getAttribute('aria-controls'), listbox.id);
  const chosen = t.options().filter((o) => o.getAttribute('aria-selected') === 'true');
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0]!.getAttribute('aria-label'), 'Out, expo, Arrive, 8 of 10');
  assert.ok(chosen[0]!.hasAttribute('data-chosen'));
  assert.equal(t.root.getAttribute('data-layout'), 'dock');
  assert.equal(t.root.getAttribute('data-shelf'), 'all');
  t.unmount();
});

test('rest, leave, press: onPreview(e), onPreview(null), onPick(e) in that order; no onPick on a rest', () => {
  const t = library();
  const option = t.options()[7]!;
  moveOver(option);
  hover(option);
  assert.equal(t.heard.pick.length, 0);
  leave(option);
  hover(option);
  act(() => option.click());
  assert.deepEqual(t.heard.preview, [PRESETS[7]!.ease, null, PRESETS[7]!.ease]);
  assert.deepEqual(t.heard.pick, [PRESETS[7]!.ease]);
  t.unmount();
});

test('find: “spring” gives the nine springs; “exp” finds the expo curves; “zz” says no easing is called that', async () => {
  const t = library();
  await type(t.find, 'spring');
  assert.equal(t.options().length, 9);
  await type(t.find, 'exp');
  assert.deepEqual(t.names(), ['Out, expo', 'In, expo', 'In and out, expo']);
  // One or two letters match the start of a name only, never inside its words.
  await type(t.find, 'e');
  assert.deepEqual(t.names(), ['Ease in', 'Ease out', 'Ease in and out', 'Emphasized', 'Eight steps']);
  await type(t.find, 'zz');
  assert.equal(t.options().length, 0);
  assert.equal(t.q('.pu-easelibrary__empty').textContent, 'No easing is called that. Try out, spring or snap.');
  // Without accents, in any case.
  await type(t.find, 'BOUNCÉ');
  assert.ok(t.names().includes('Bounce'));
  t.unmount();
});

test('the keys through the find field: ↓ ↑ preview, ↵ keeps, Esc puts back, Home and End', async () => {
  const t = library();
  await act(async () => key(t.find, 'keydown', 'ArrowDown'));
  await act(async () => key(t.find, 'keydown', 'ArrowDown'));
  assert.deepEqual(t.heard.preview, [PRESETS[0]!.ease, PRESETS[1]!.ease]);
  const active = t.find.getAttribute('aria-activedescendant')!;
  assert.equal(dom.document.getElementById(active)!.getAttribute('data-active'), 'keys');
  await act(async () => key(t.find, 'keydown', 'Escape'));
  assert.equal(t.heard.preview.at(-1), null);
  await act(async () => key(t.find, 'keydown', 'End'));
  assert.equal(t.heard.preview.at(-1), PRESETS[57]!.ease);
  await act(async () => key(t.find, 'keydown', 'Home'));
  await act(async () => key(t.find, 'keydown', 'Enter'));
  assert.deepEqual(t.heard.pick, [PRESETS[0]!.ease]);
  t.unmount();
});

test('shelves: Recent holds the picks newest first; Starred; Yours with Keep as…, which calls onSave with the typed name', async () => {
  const t = library({ value: 'out', own: [{ name: 'Mine', ease: 'cubic-bezier(0.1, 0.2, 0.3, 1)' }] });
  act(() => t.options()[3]!.click());
  act(() => t.options()[10]!.click());
  const shelf = (word: string) => [...t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__shelf')].find((b) => b.textContent === word)!;
  act(() => shelf('Recent').click());
  assert.deepEqual(t.names(), [PRESETS[10]!.name, PRESETS[3]!.name]);
  act(() => shelf('Starred').click());
  assert.equal(t.q('.pu-easelibrary__empty').textContent, 'Star an easing to keep it here.');
  act(() => shelf('Yours').click());
  assert.deepEqual(t.names(), ['Mine']);
  act(() => t.q('.pu-easelibrary__keep-as').click());
  const naming = t.q<HTMLInputElement>('.pu-easelibrary__naming');
  await type(naming, 'Soft landing');
  await act(async () => key(naming, 'keydown', 'Enter'));
  assert.deepEqual(t.heard.saved, [{ name: 'Soft landing', ease: 'out' }]);
  t.unmount();
});

test('the easings a team keeps are a shelf before the person’s own, by the team’s name; none of them is renamed or deleted; it goes with them', async () => {
  const heard: Ease[] = [];
  const page = (more: Partial<Parameters<typeof EaseLibrary>[0]>) => h(EaseLibrary, { own: [{ name: 'Mine', ease: 'out' }], onRename() {}, onDelete() {}, onPick: (ease) => void heard.push(ease), ...more });
  const t = mountTree(page({ house: [{ name: 'Gentle stop', ease: 'cubic-bezier(0.2, 0.9, 0.1, 1)' }] }));
  const all = (at: string): HTMLElement[] => [...t.host.querySelectorAll<HTMLElement>(at)];
  const shelves = (): (string | null)[] => all('.pu-easelibrary__shelf').map((one) => one.textContent);
  assert.deepEqual(shelves(), ['All', 'Starred', 'Recent', 'House', 'Yours']);
  act(() => all('.pu-easelibrary__shelf')[3]!.click());
  assert.deepEqual(all('.pu-easelibrary__name').map((one) => one.textContent), ['Gentle stop']);
  rightClick(all('[role="option"]')[0]!);
  assert.deepEqual([...dom.document.querySelectorAll('[role="menu"] .pu-menu__word')].map((one) => one.textContent), ['Use', 'Copy as CSS']);
  act(() => dom.document.querySelector<HTMLElement>('[role="menu"] [role="menuitem"]')!.click());
  assert.deepEqual(heard, ['cubic-bezier(0.2, 0.9, 0.1, 1)']);
  t.render(page({ house: [{ name: 'Lift', ease: 'in' }], houseName: 'Studio' }));
  assert.equal(shelves()[3], 'Studio');
  t.render(page({ house: [] }));
  assert.deepEqual([shelves(), all('.pu-easelibrary__shelf[aria-pressed="true"]')[0]!.textContent], [['All', 'Starred', 'Recent', 'Yours'], 'All']);
  t.unmount();
});

test('a star stars without picking; controlled stars are told', () => {
  let told: string[] = [];
  function Probe() {
    const [starred, setStarred] = useState<readonly string[]>([]);
    return h(EaseLibrary, { starred, onStarred: (ids: string[]) => { told = ids; setStarred(ids); }, onPick() {} });
  }
  const t = mountTree(h(Probe));
  const star = t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__star')[8]!;
  act(() => star.click());
  assert.deepEqual(told, [PRESETS[8]!.id]);
  assert.equal(star.getAttribute('aria-pressed'), 'true');
  t.unmount();
});

test('a row’s menu: Use, Star, Copy as CSS (toCSS’s text); for one of your own, Rename and Delete when given; ⇧ F10 too', async () => {
  let copied = '';
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void (copied = text), readText: async () => '' } });
  let deleted: OwnEase | null = null;
  const t = library({ own: [{ name: 'Mine', ease: 'spring(0.5, 0.2)' }], onDelete: (s: OwnEase) => void (deleted = s), onRename() {} });
  const spring = t.options().find((o) => o.getAttribute('data-pu-item') === 'p-spring-bouncy')!;
  rightClick(spring);
  const words = () => [...dom.document.querySelectorAll('[role="menu"] [role="menuitem"] .pu-menu__word')].map((l) => l.textContent);
  assert.deepEqual(words(), ['Use', 'Star Spring, bouncy', 'Copy as CSS']);
  const line = (w: string) => [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')].find((l) => l.textContent?.includes(w))!;
  await act(async () => {
    line('Copy as CSS').click();
    await new Promise((done) => setTimeout(done, 0));
  });
  assert.equal(copied, toCSS('spring(0.6, 0.3)'));
  act(() => [...t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__shelf')].find((b) => b.textContent === 'Yours')!.click());
  rightClick(t.options()[0]!);
  assert.deepEqual(words(), ['Use', 'Copy as CSS', 'Rename…', 'Delete']);
  act(() => line('Delete').click());
  assert.deepEqual(deleted, { name: 'Mine', ease: 'spring(0.5, 0.2)' });
  await act(async () => key(t.find, 'keydown', 'ArrowDown'));
  await act(async () => key(t.find, 'keydown', 'F10', { shiftKey: true }));
  assert.ok(dom.document.querySelector('[role="menu"]'), '⇧ F10 opens the menu of the row in hand');
  t.unmount();
});

test('every preset’s Copy as CSS equals toCSS’s text', async () => {
  const copies: string[] = [];
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void copies.push(text), readText: async () => '' } });
  const t = library();
  for (const option of t.options()) {
    rightClick(option);
    const line = [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')].find((l) => l.textContent?.includes('Copy as CSS'))!;
    await act(async () => {
      line.click();
      await new Promise((done) => setTimeout(done, 0));
    });
  }
  assert.deepEqual(copies, PRESETS.map((p) => toCSS(p.ease)));
  t.unmount();
});

test('the sheet: tiles; a tap shows, a second tap keeps; Keep keeps the one shown; group chips', () => {
  const t = library({ layout: 'sheet' });
  assert.equal(t.host.querySelectorAll('.pu-easelibrary__tile').length, 58);
  const tile = t.options()[12]!;
  act(() => tile.click());
  assert.deepEqual(t.heard.preview, [PRESETS[12]!.ease]);
  assert.equal(t.heard.pick.length, 0);
  assert.ok(tile.hasAttribute('data-shown'));
  act(() => tile.click());
  assert.deepEqual(t.heard.pick, [PRESETS[12]!.ease]);
  act(() => t.options()[20]!.click());
  act(() => t.q('.pu-easelibrary__keep').click());
  assert.deepEqual(t.heard.pick, [PRESETS[12]!.ease, PRESETS[20]!.ease]);
  const chip = [...t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__chip')].find((c) => c.textContent === 'Steps')!;
  act(() => chip.click());
  assert.equal(t.options().length, 4);
  t.unmount();
});

test('with shelvesInAll, All and what is found in it hold the team’s and the person’s own first; without it, the standard ones alone', async () => {
  const mine: Partial<EaseLibraryProps> = { house: [{ name: 'Gentle stop', ease: 'cubic-bezier(0.2, 0.9, 0.1, 1)' }], houseName: 'Atelier', own: [{ name: 'My exponential', ease: 'cubic-bezier(0.3, 0.8, 0.1, 1)' }], onRename: () => {} };
  const plain = library(mine);
  assert.equal(plain.options().length, 58);
  type(plain.find, 'gentle stop');
  assert.deepEqual(plain.names(), []);
  plain.unmount();
  const t = library({ ...mine, shelvesInAll: true });
  assert.deepEqual([t.options().length, t.names().slice(0, 2)], [60, ['Gentle stop', 'My exponential']]);
  assert.deepEqual([...t.host.querySelectorAll('.pu-easelibrary__title > span:first-child')].slice(0, 2).map((el) => el.textContent), ['Atelier', 'Yours']);
  type(t.find, 'exponential');
  assert.equal(t.names()[0], 'My exponential');
  type(t.find, 'atelier');
  assert.deepEqual(t.names(), ['Gentle stop'], 'by the shelf’s name, as by a group’s');
  act(() => t.options()[0]!.click());
  assert.deepEqual(t.heard.pick, ['cubic-bezier(0.2, 0.9, 0.1, 1)']);
  t.unmount();
  const tiles = library({ ...mine, shelvesInAll: true, layout: 'sheet' });
  assert.equal(tiles.options().length, 60);
  const chip = [...tiles.host.querySelectorAll<HTMLElement>('.pu-easelibrary__chip')].find((c) => c.textContent === 'Steps')!;
  act(() => chip.click());
  assert.equal(tiles.options().length, 4, 'a group is that group alone');
  tiles.unmount();
});

test('with tapKeeps one press on a tile takes it, and there is no Keep', () => {
  const t = library({ layout: 'sheet', tapKeeps: true });
  assert.equal(t.q('.pu-easelibrary__keep'), null);
  act(() => t.options()[12]!.click());
  assert.deepEqual([t.heard.preview, t.heard.pick], [[], [PRESETS[12]!.ease]]);
  t.unmount();
});

test('the strip: a toolbar of the starred then the recent, and the whole library behind its last button', () => {
  const t = library({ layout: 'strip', defaultStarred: ['out-expo', 'snap'], recent: ['in', 'spring(0.3, 0)'] });
  assert.equal(t.root.getAttribute('role'), 'toolbar');
  const picks = [...t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__pick')];
  assert.deepEqual(picks.map((p) => p.getAttribute('aria-label')), ['Out, expo', 'Snap', 'Ease in', 'Spring, calm']);
  act(() => picks[1]!.click());
  assert.deepEqual(t.heard.pick, ['cubic-bezier(0.9, 0, 0.1, 1)']);
  assert.equal(t.q('.pu-easelibrary__all').textContent, 'All 58');
  act(() => t.q('.pu-easelibrary__all').click());
  assert.ok(dom.document.querySelector('.pu-popover .pu-easelibrary[data-layout="dock"]'));
  t.unmount();
  assert.ok(dom.document.querySelector('.pu-popover') === null);
});

test('the strip leads with what it is given, under those names; then the starred and the recent, six in all', () => {
  const first = [{ name: 'Even', ease: 'linear' }, { name: 'Slowing', ease: 'in' }];
  const names = () => [...dom.document.querySelectorAll('.pu-easelibrary__pick')].map((p) => p.getAttribute('aria-label'));
  const t = library({ layout: 'strip', first, defaultStarred: ['in', 'snap'], recent: ['spring(0.3, 0)', 'linear', 'out', 'in-out', 'hold'] });
  // The one starred that is among the first keeps the first's name and place.
  assert.deepEqual(names(), ['Even', 'Slowing', 'Snap', 'Spring, calm', 'Ease out', 'Ease in and out']);
  act(() => t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__pick')[1]!.click());
  assert.deepEqual(t.heard.pick, ['in']);
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, 'Easing: Slowing');
  t.unmount();
});

test('a pick the consumer did not take leaves nothing: not said, and not one of the recent', () => {
  dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  let takes = false;
  const picks = (): string[] => [...dom.document.querySelectorAll('.pu-easelibrary__pick')].map((p) => p.getAttribute('aria-label')!);
  const t = library({ layout: 'strip', first: [{ name: 'Even', ease: 'linear' }], defaultStarred: ['in', 'out'], onPick: () => takes });
  const before = picks();
  act(() => t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__pick')[2]!.click());
  assert.deepEqual([picks(), dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? ''], [before, '']);
  takes = true;
  act(() => t.q('.pu-easelibrary__all').click());
  const row = [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__option')].find((el) => el.textContent!.includes('Spring, calm'))!;
  act(() => row.click());
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, 'Easing: Spring, calm');
  t.unmount();
});

test('the strip puts back what was as the keyboard leaves it, not from one pick to the next', () => {
  const t = library({ layout: 'strip', recent: ['in', 'out'] });
  const [one, two] = [...t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__pick')];
  act(() => one!.focus());
  act(() => two!.focus());
  assert.deepEqual(t.heard.preview, ['in', 'out']);
  act(() => two!.blur());
  assert.deepEqual(t.heard.preview, ['in', 'out', null]);
  assert.equal(t.heard.pick.length, 0);
  t.unmount();
});

test('a finger that lands on a pick and slides away (a scroll) wears nothing; a mouse at rest on it does', () => {
  const t = library({ layout: 'strip', recent: ['in'] });
  const pick = t.q('.pu-easelibrary__pick');
  const enter = (pointerType: string) => act(() => void pick.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType, pointerId: 5 })));
  enter('touch');
  assert.deepEqual(t.heard.preview, []);
  enter('mouse');
  assert.deepEqual(t.heard.preview, ['in']);
  t.unmount();
});

test('the whole library opens from the strip with its find field in hand, also inside a part that keeps a ref on it', () => {
  for (const ref of [undefined, () => {}]) {
    const t = library({ layout: 'strip', ...(ref ? { ref } : {}) });
    act(() => t.q('.pu-easelibrary__all').click());
    const find = dom.document.querySelector('.pu-popover .pu-easelibrary__find');
    assert.ok(find !== null && dom.document.activeElement === find, 'typed in at once');
    t.unmount();
  }
});

test('under a finger the whole library opens from the strip as a sheet with no field in hand, which would raise the keyboard', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  try {
    const t = library({ layout: 'strip' });
    await act(async () => t.q('.pu-easelibrary__all').click());
    const sheet = dom.document.querySelector('.pu-sheet');
    assert.ok(sheet?.querySelector('.pu-easelibrary__find'), 'the library is there');
    assert.ok(sheet!.contains(dom.document.activeElement), 'and the focus in it');
    assert.notEqual(dom.document.activeElement!.tagName, 'INPUT');
    t.unmount();
  } finally {
    dom.document.documentElement.removeAttribute('data-density');
  }
});

test('openAll opens a strip’s whole library as its last button does, once; where there is no strip it says so', () => {
  const t = library({ layout: 'strip' });
  let opened = false;
  act(() => void (opened = openAll(t.host)));
  assert.equal(opened, true);
  assert.equal(t.q('.pu-easelibrary__all').getAttribute('aria-expanded'), 'true');
  act(() => void (opened = openAll(t.host)));
  assert.equal(opened, false, 'open already: it is not closed');
  assert.equal(t.q('.pu-easelibrary__all').getAttribute('aria-expanded'), 'true');
  assert.equal(openAll(null), false);
  t.unmount();
});

test('loading: the own shelf shows three skeleton rows', () => {
  const t = library({ loading: true });
  act(() => [...t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__shelf')].find((b) => b.textContent === 'Yours')!.click());
  assert.equal(t.host.querySelectorAll('.pu-easelibrary__waiting .pu-skeleton').length, 3);
  assert.equal(t.q('[role="listbox"]').getAttribute('aria-busy'), 'true');
  t.unmount();
});

test('a contrast theme: every tile keeps an edge, the tile shown has the strongest; Keep, the chips and the find field keep theirs', () => {
  const css = readFileSync(new URL('../styles/components/ease-library.css', import.meta.url), 'utf8');
  const at = css.indexOf('@media (forced-colors: active)');
  assert.ok(at > 0);
  // The block of the media rule, to its closing brace.
  let depth = 0;
  let end = css.indexOf('{', at);
  for (let i = end; i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  const forced = css.slice(at, end).replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = forced
    .slice(forced.indexOf('{') + 1)
    .split('}')
    .filter((chunk) => chunk.includes('{'))
    .map((chunk) => {
      const [selectors, body] = chunk.split('{') as [string, string];
      return { selectors: selectors.split(',').map((x) => x.trim()), body };
    });
  const rule = (selector: string): string => {
    const found = rules.find((r) => r.selectors.includes(selector));
    assert.ok(found, `${selector} in the contrast theme`);
    return found!.body;
  };
  assert.match(rule('.pu-easelibrary__tile'), /outline: 1px solid CanvasText/);
  assert.match(rule('.pu-easelibrary__tile[data-chosen]'), /outline: 2px solid Highlight/);
  assert.match(rule('.pu-easelibrary__tile[data-shown]'), /outline: 4px solid Highlight/);
  assert.ok(forced.indexOf('.pu-easelibrary__tile[data-shown]') > forced.indexOf('.pu-easelibrary__tile[data-chosen]'), 'shown is drawn over chosen');
  assert.match(rule('.pu-easelibrary__keep'), /border: 1px solid ButtonText/);
  assert.match(rule('.pu-easelibrary__keep:disabled'), /GrayText/);
  assert.match(rule('.pu-easelibrary__find'), /border: 1px solid CanvasText/);
  for (const well of ['.pu-easelibrary__chip', '.pu-easelibrary__pick', '.pu-easelibrary__all']) assert.match(rule(well), /border: 1px solid ButtonText/, well);
});

/** A strip whose application may change what it allows; `log` holds what is worn and picked. */
function strip(more: Partial<EaseLibraryProps> = {}) {
  const log: string[] = [];
  let set!: (more: Partial<EaseLibraryProps>) => void;
  function App() {
    const [given, setGiven] = useState<Partial<EaseLibraryProps>>(more);
    set = (next) => act(() => setGiven((was) => ({ ...was, ...next })));
    const first = [{ name: 'Even', ease: 'linear' }, { name: 'Slowing', ease: 'in' }, { name: 'Quickening', ease: 'out' }];
    return h(EaseLibrary, { layout: 'strip', first, onPreview: (e: Ease | null) => void log.push(`worn ${e}`), onPick: (e: Ease) => void log.push(`picked ${e}`), ...given });
  }
  const t = mountTree(h(App));
  const picks = (): HTMLElement[] => [...t.host.querySelectorAll<HTMLElement>('.pu-easelibrary__pick')];
  const names = (): (string | null)[] => picks().map((el) => el.getAttribute('aria-label'));
  const hand = (): string | null => dom.document.activeElement?.getAttribute('aria-label') ?? dom.document.activeElement?.textContent ?? null;
  return { ...t, log, set, picks, names, hand };
}

test('an easing that stops being allowed is nowhere to be chosen, also where it was picked before', async () => {
  const own = 'cubic-bezier(0.3, 0, 0.1, 1)';
  const t = strip({ recent: [own, 'steps(4)'] });
  assert.deepEqual(t.names(), ['Even', 'Slowing', 'Quickening', 'Its own curve', 'Four steps']);
  t.set({ allows: (ease) => ease !== own && ease !== 'steps(4)' && ease !== 'in' });
  assert.deepEqual(t.names(), ['Even', 'Quickening']);
  await act(async () => t.q('.pu-easelibrary__all').click());
  await act(async () => [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__shelf')].find((el) => el.textContent === 'Recent')!.click());
  assert.equal(dom.document.querySelectorAll('.pu-easelibrary__option').length, 0);
  t.unmount();
  // The ones a library keeps itself too.
  const alone = library();
  act(() => alone.options()[2]!.click());
  assert.equal(alone.heard.pick.length, 1);
  alone.unmount();
});

test('a quick pick that goes while it is tried on: one cancel, and the keyboard goes to the one beside it, which tries nothing on', () => {
  const not = (...gone: Ease[]) => ({ allows: (ease: Ease): boolean => !gone.includes(ease) });
  const t = strip();
  act(() => t.picks()[1]!.focus());
  assert.deepEqual(t.log.splice(0), ['worn in']);
  t.set(not('in'));
  assert.deepEqual([t.log.splice(0), t.hand()], [['worn null'], 'Quickening']);
  // The last of them: the one before. None left: the button of the whole library.
  t.set(not('in', 'out'));
  assert.deepEqual([t.log.splice(0), t.hand()], [[], 'Even']);
  t.set(not('in', 'out', 'linear'));
  assert.deepEqual([t.log.splice(0), t.hand()], [[], 'All 55']);
  // Tried on by the pointer, with the keyboard elsewhere: put back, and the keyboard stays where it is.
  t.set({ allows: () => true });
  act(() => (dom.document.activeElement as HTMLElement).blur());
  hover(t.picks()[0]!);
  assert.deepEqual(t.log.splice(0), ['worn linear']);
  t.set(not('linear'));
  assert.deepEqual([t.log.splice(0), dom.document.activeElement === dom.document.body], [['worn null'], true]);
  t.unmount();
});
