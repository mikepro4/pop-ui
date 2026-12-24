// What opens from a transition: one menu however it is asked for, with a reason on each line that cannot act; its card
// and the library of easings; and what is tried on there, which the application only hears of until it is kept. Then the
// keys that need none of them, and what a chip says after a rest.
import { contextMenu, dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, hover, leave, mount } from './render.test-helper.ts';
import { withTimers } from './scenes.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState, type JSX, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import type { MenuEntry } from './menu.ts';
import { MessagesProvider } from './messages-provider.ts';
import { ScenesView } from './scenes-view.ts';
import { TransitionLane, type Join, type JoinKind } from './transition-lane.ts';
import { kindsInGroups } from './transition-lines.ts';
import { filmOf, FPS, joinOf, KINDS, NARROW, openLane, THREE, written, type LaneApp } from './transitions.test-helper.ts';
import { Transport } from './transport.ts';
import { Value } from './value.ts';

afterEach(cleanup);

const all = <E extends HTMLElement>(selector: string): E[] => [...dom.document.querySelectorAll<E>(selector)];
const one = <E extends HTMLElement>(selector: string): E => dom.document.querySelector<E>(selector)!;
const click = (el: Element): Promise<void> => act(async () => void el.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
const wordOf = (el: Element): string => el.querySelector('.pu-menu__word, .pu-sheetmenu__word')?.textContent ?? '';
const menus = (): HTMLElement[] => all('[role="menu"]');
/** The lines of the menu opened last, each with the reason it cannot act: "Longer by a frame (At most 24 frames)", "Shorter by a frame (off)". */
const lines = (): string[] =>
  [...menus().at(-1)!.querySelectorAll('[role^="menuitem"]')].map((el) => {
    const why = dom.document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent;
    return wordOf(el) + (el.getAttribute('aria-disabled') ? ` (${why || 'off'})` : '');
  });
const ticked = (): string[] => [...menus().at(-1)!.querySelectorAll('[aria-checked="true"]')].map(wordOf);
const line = (word: string): HTMLElement => [...menus().at(-1)!.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((el) => wordOf(el) === word)!;
const ask = (app: LaneApp, scene: string): Promise<void> => act(async () => void contextMenu(app.chip(scene)));
const choose = async (app: LaneApp, scene: string, ...way: readonly string[]): Promise<void> => {
  await ask(app, scene);
  for (const word of way) await click(line(word));
};
const card = (): HTMLElement => one('.pu-transitions__card');
/** What the application was told, without the names of the gestures. */
const plain = (told: readonly string[]): string[] => told.map((words) => words.replace(/ \[.*/, ''));
const option = (name: string): HTMLElement => all('[role="option"]').find((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').startsWith(name))!;
/** One of the easings that stand in the card itself. */
const easing = (name: string): HTMLElement => one(`.pu-transitions__ease .pu-easelibrary__pick[aria-label="${name}"]`);
let x = 0;
/** The pointer comes to an element and stays on it: a list does not hear one that has not moved. */
const rest = async (el: Element): Promise<void> => {
  x += 5;
  await act(async () => void el.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, clientX: x, clientY: 5 })));
  hover(el);
  await act(async () => new Promise<void>((done) => dom.requestAnimationFrame(() => done())));
};
/** What the application is asked to try on, a line each time. */
const trying = (): { worn: string[]; lane: { onPreview(join: Join | null): void } } => {
  const worn: string[] = [];
  return { worn, lane: { onPreview: (join) => void worn.push(join ? written([join]) : 'nothing') } };
};
const touch = (view: ReactNode): JSX.Element => h('div', { 'data-density': 'touch' }, view);

// ------------------------------------------------------------------------------------------------------- the menu

test('its menu: what it is, a frame more or less, none of it; a line that cannot act says why', async () => {
  const app = openLane({ joins: [joinOf('a', 24)], lane: { onPlay: () => {} }, view: { tempo: { bpm: 60 } } });
  await ask(app, 'a');
  assert.deepEqual(lines(), [
    'Length and easing…', 'Choose a transition…', 'Its easing', 'Play it',
    'Longer by a frame (At most 24 frames)', 'Shorter by a frame', 'Cut a frame earlier (A scene beside it is too short for that)', 'Cut a frame later', 'Put the cut on the beat (It is on the beat)',
    'Cut, no transition',
  ]);
  assert.equal(menus()[0]!.getAttribute('aria-label'), 'Dissolve menu');
  assert.deepEqual([...menus()[0]!.querySelectorAll('[aria-keyshortcuts]')].map((el) => el.getAttribute('aria-keyshortcuts')), ['Enter', 'Space', 'Alt+ArrowLeft', 'Alt+ArrowRight', 'Shift+ArrowLeft', 'Shift+ArrowRight', 'Backspace']);
  assert.equal(menus()[0]!.querySelectorAll('[role="separator"]').length, 2);
  await app.key('Escape');
  // A plain cut has no easing and nothing to take away. It falls 12 frames past a beat, as far from one as from the next.
  await ask(app, 'b');
  assert.deepEqual(lines(), [
    'Length and easing…', 'Choose a transition…', 'Play it',
    'Longer by a frame', 'Shorter by a frame (off)', 'Cut a frame earlier', 'Cut a frame later', 'Put the cut on the beat',
    'Cut, no transition (off)',
  ]);
  assert.equal(menus()[0]!.getAttribute('aria-label'), 'Cut menu');
});

test('only what the application lets be changed is in it: with no commits a look at it and its easing to copy; without kinds, a tempo or cuts to move, none of theirs', async () => {
  const none = { onJoinsInput: undefined, onJoinsCommit: undefined, onJoinsCancel: undefined, onCutInput: undefined, onCutCommit: undefined, onCutCancel: undefined };
  const app = openLane({ lane: { ...none, onPlay: () => {} } as never });
  await ask(app, 'a');
  assert.deepEqual(lines(), ['Copy easing', 'Copy as CSS', 'Play it']);
  await app.key('Escape');
  app.set({ onPlay: undefined as never });
  await ask(app, 'b');
  assert.equal(menus().length, 0, 'with no line there is no menu');
  app.m.unmount();
  const few = openLane({ lane: { kinds: [], onCutCommit: undefined } as never });
  await ask(few, 'a');
  assert.deepEqual(lines(), ['Length and easing…', 'Its easing', 'Longer by a frame', 'Shorter by a frame', 'Cut, no transition']);
});

test('a right click, ⇧ F10 and the menu key ask for the same one, of the chip they are on, and choose it; Esc gives it the keyboard back', async () => {
  const app = openLane();
  const ways: [string, () => Promise<void>][] = [
    ['a right click', () => act(async () => assert.equal(contextMenu(app.chip('b')).defaultPrevented, true))],
    ['⇧ F10', async () => (await app.focus('b'), await app.key('F10', { shiftKey: true }))],
    ['the menu key', async () => (await app.focus('b'), await app.key('ContextMenu'))],
  ];
  for (const [how, open] of ways) {
    app.change({ chosen: null });
    app.news();
    await open();
    assert.deepEqual([menus().length, lines().length, app.news()], [1, 7, ['chosen b']], how);
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    assert.deepEqual([menus().length, dom.document.activeElement?.getAttribute('data-pu-join')], [0, 'b'], how);
  }
});

test('each line is one commit under its own name', async () => {
  const changes: [string, string[], string, Partial<Parameters<typeof openLane>[0] & object>?][] = [
    ['a', ['Longer by a frame'], 'Lengthen the transition: a dissolve 13 in-out'],
    ['a', ['Shorter by a frame'], 'Shorten the transition: a dissolve 11 in-out'],
    ['a', ['Cut a frame earlier'], 'Move the cut: a 1.9583 b 2.5417 from a 2 b 2.5'],
    ['a', ['Cut a frame later'], 'Move the cut: a 2.0417 b 2.4583 from a 2 b 2.5'],
    ['a', ['Cut, no transition'], 'Cut, no transition: a dissolve 0 in-out'],
    ['a', ['Choose a transition…', 'Wipe'], 'Change the transition: a wipe 12 in-out'],
    ['a', ['Its easing', 'Linear'], 'Transition easing: a dissolve 12 linear'],
    // A plain cut is given half a second of the kind chosen.
    ['b', ['Choose a transition…', 'Push'], 'Lengthen the transition: a dissolve 12 in-out + b push 12 in-out'],
    ['b', ['Longer by a frame'], 'Lengthen the transition: a dissolve 12 in-out + b dissolve 1 in-out'],
    // The second cut plays at the 96th frame, the transition before it taken off: 4 before a beat of every 20.
    ['b', ['Put the cut on the beat'], 'Move the cut: b 2.6667 c 3 from b 2.5 c 3.1667', { view: { tempo: { bpm: 72 } } }],
  ];
  for (const [scene, way, told, more] of changes) {
    const app = openLane(more);
    await choose(app, scene, ...way);
    assert.deepEqual(plain(app.news()).filter((words) => !words.startsWith('chosen')), [told], way.join(', '));
    // A list with a tick stays open, with the tick where it is now, as in every menu.
    if (way[0] === 'Choose a transition…') assert.deepEqual([menus().length, ticked()], [2, [way[1]]], way.join(', '));
    else assert.equal(menus().length, 0, way.join(', '));
    app.m.unmount();
  }
});

test('the kinds in the menu stand in their groups with the one it has ticked; the application’s own picker is asked in their place', async () => {
  const app = openLane({ joins: [joinOf('a', 12, { kind: 'push' })] });
  await choose(app, 'a', 'Choose a transition…');
  const list = menus().at(-1)!;
  assert.deepEqual([...list.querySelectorAll('[role^="menuitem"], .pu-menu__group')].map((el) => (el.matches('.pu-menu__group') ? `${el.textContent}:` : `${wordOf(el)}${el.getAttribute('aria-checked') === 'true' ? ' ✓' : ''}`)), ['Dissolve', 'Moves:', 'Push ✓', 'Shapes:', 'Wipe']);
  const asked: string[] = [];
  app.set({ onChooseKind: (scene) => void asked.push(scene) });
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await choose(app, 'b', 'Choose a transition…');
  assert.deepEqual([asked, menus().length], [['b'], 0]);
});

test('`menu` is given the transition and the lines, and says which are shown; with none a hold goes by, to what is round the strip, and is that and no more: going on it moves nothing, and its lift is no tap', () =>
  withTimers(async (tick) => {
    const seen: string[] = [];
    const more: MenuEntry = { id: 'match', label: 'Match the last one', onSelect: () => void seen.push('matched') };
    const app = openLane({ lane: { menu: (join, given) => (seen.push(`${written([join])}, ${given.length} lines`), [...given.slice(0, 1), more]) } });
    await ask(app, 'b');
    assert.deepEqual([seen.at(-1), lines()], ['b dissolve 0 in-out, 9 lines', ['Length and easing…', 'Match the last one']]);
    await click(line('Match the last one'));
    assert.equal(seen.at(-1), 'matched');
    app.m.unmount();
    cleanup();

    let round = 0;
    const page = defineMenus({ commands: { page: { label: 'Of the page', run: () => {} } }, menus: { window: ['page'] }, window: 'window' });
    for (const chosen of [null, 'b']) {
      const bare = openLane({ chosen, lane: { menu: () => (round += 1, null) }, round: (view) => h(ContextMenuProvider, { registry: page, children: touch(view) }) });
      await bare.down(bare.chip('b'), 444, { pointerType: 'touch', pointerId: 7 });
      await tick(460);
      assert.equal(all('[role="menuitem"]').length, 1, 'the page’s menu');
      if (chosen) await bare.move(450, 480);
      await bare.up(chosen ? 480 : 444);
      assert.ok(round > 0);
      assert.deepEqual(plain(bare.news()), [], `${chosen} chosen`);
      bare.m.unmount();
      cleanup();
    }
  }));

test('a finger held still on a chip opens its menu as a sheet; the lift that follows neither chooses again nor scrubs', () =>
  withTimers(async (tick) => {
    const app = openLane({ chosen: null, round: touch });
    await app.down(app.chip('a'), 190, { pointerType: 'touch', pointerId: 7 });
    await tick(449);
    assert.equal(all('.pu-sheetmenu__word').length, 0);
    await tick(1);
    assert.equal(all('.pu-sheetmenu__word')[0]?.textContent, 'Length and easing…');
    await app.move(196, 220);
    await app.up(220);
    assert.deepEqual(app.news(), ['chosen a'], 'nor does travel after it take the cut, or the moment, along');
  }));

test('what a second tap opens has the keyboard and keeps it as the finger lifts; a first tap, and a press with no finger, stop nothing', async () => {
  const lift = (on: Element, cancelable = true): boolean => !on.dispatchEvent(new dom.Event('touchend', { bubbles: true, cancelable }));
  const tap = async (app: LaneApp): Promise<void> => {
    await app.down(app.chip('a'), 190, { pointerType: 'touch' });
    await app.up(190);
  };
  for (const round of [touch, undefined]) {
    const app = openLane({ ...(round ? { round } : {}) });
    const has = (): boolean => card().closest('.pu-sheet, .pu-popover')!.contains(dom.document.activeElement);
    await tap(app);
    assert.equal(lift(app.chip('a')), false, 'the chip takes the keyboard by the first');
    await tap(app);
    assert.ok(has());
    assert.equal(lift(app.chip('a')), true, 'no mouse press is made of the second');
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    assert.deepEqual([all('.pu-transitions__card').length, app.news()], [0, ['chosen a']], 'Esc closes it, and the cut stays chosen');
    // A lift that cannot be stopped: the chip is pressed by the mouse the browser makes up, and the keyboard goes back.
    await tap(app);
    assert.equal(lift(app.chip('a'), false), false);
    await app.focus('a');
    await click(app.chip('a'));
    assert.ok(has());
    app.m.unmount();
  }
  // By assistive technology, twice: opened too, and the next finger's lift is its own.
  const app = openLane();
  for (let n = 0; n < 2; n += 1) await act(async () => app.chip('a').click());
  assert.equal(all('.pu-transitions__card').length, 1);
  assert.equal(lift(app.chip('a')), false);
  app.m.unmount();
  // The application's own picker, in the place of the lane: the touch still ends on the chip that is gone.
  const own = openLane({ chosen: 'a', lane: { onChooseKind: () => own.change({ lane: false }) } });
  const chip = own.chip('a');
  await tap(own);
  assert.equal(chip.isConnected, false);
  assert.equal(lift(chip), true, 'nothing in the picker is pressed by it');
});

// ------------------------------------------------------------------------------------------------------- the card

test('↵ opens its card: the kinds as a list, its length, its easing, and a look at it; each change is one commit', async () => {
  const plays: string[] = [];
  const app = openLane({ lane: { onPlay: (scene) => void plays.push(scene) } });
  await app.focus('a');
  await app.key('Enter');
  const dialog = card().closest('[role="dialog"]')!;
  assert.equal(dialog.getAttribute('aria-label') ?? dom.document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')?.textContent, 'Dissolve, 12 frames');
  assert.equal(card().querySelector('[role="combobox"]')!.textContent, 'Dissolve');
  app.news();
  const length = card().querySelector<HTMLInputElement>('input, [role="spinbutton"]')!;
  assert.equal(length.value, '12');
  await act(async () => length.focus());
  // A second is 24 frames of this film, and the most it takes.
  await typeInto(length, '1s');
  await act(async () => key(length, 'keydown', 'Enter'));
  assert.deepEqual(plain(app.news()), ['Lengthen the transition: a dissolve 24 in-out']);
  await click(card().querySelector('[role="combobox"]')!);
  await click(option('Wipe'));
  assert.deepEqual(plain(app.news()), ['Change the transition: a wipe 24 in-out']);
  assert.equal(app.chip('a').getAttribute('aria-label'), 'Wipe from scene 1 to scene 2, 24 frames');
  await click(easing('Ease out'));
  assert.deepEqual(plain(app.news()), ['Transition easing: a wipe 24 out']);
  await click([...card().querySelectorAll('button')].at(-1)!);
  assert.deepEqual(plays, ['a']);
  await app.key('Escape');
  assert.deepEqual([all('.pu-transitions__card').length, dom.document.activeElement?.getAttribute('data-pu-join')], [0, 'a']);
});

test('the length stepped in the card is drawn on the chip as it goes, held to its most; Esc there puts it back, and a reset goes to how long it was as the card opened', async () => {
  const app = openLane();
  await app.focus('a');
  await app.key('Enter');
  const length = card().querySelector<HTMLInputElement>('input, [role="spinbutton"]')!;
  await act(async () => length.focus());
  await act(async () => key(length, 'keydown', 'ArrowUp'));
  await act(async () => key(length, 'keydown', 'ArrowUp', { repeat: true }));
  assert.deepEqual([app.at('a').width, plain(app.news()).filter((words) => words.startsWith('input'))], [56, ['input a dissolve 13 in-out', 'input a dissolve 14 in-out']]);
  await act(async () => key(length, 'keydown', 'Escape'));
  assert.deepEqual([app.at('a').width, plain(app.news()), all('.pu-transitions__card').length], [48, ['back to a dissolve 12 in-out'], 1]);
  await act(async () => length.focus());
  await typeInto(length, '99');
  await act(async () => key(length, 'keydown', 'Enter'));
  assert.deepEqual([app.at('a').width, plain(app.news()).at(-1)], [96, 'Lengthen the transition: a dissolve 24 in-out']);
  await act(async () => void card().querySelector('.pu-value-row__name')!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, detail: 2 })));
  assert.deepEqual([app.at('a').width, plain(app.news())], [48, ['Shorten the transition: a dissolve 12 in-out']]);
});

test('kinds of no group come before every group, wherever they stand in the list', () => {
  const [dissolve, push, wipe] = KINDS as [JoinKind, JoinKind, JoinKind];
  assert.deepEqual(kindsInGroups([push, wipe, dissolve]).map(({ name, kinds }) => [name, kinds.map(({ id }) => id)]), [[undefined, ['dissolve']], ['Moves', ['push']], ['Shapes', ['wipe']]]);
  assert.deepEqual(kindsInGroups([push]).map(({ name }) => name), ['Moves']);
});

test('a kind rested on is tried on: the chip has its name and the application plays it; left, what was is back; pressed, one commit', async () => {
  const { worn, lane } = trying();
  const app = openLane({ lane });
  await app.focus('a');
  await app.key('Enter');
  app.news();
  const name = (): string | null => app.chip('a').querySelector('.pu-transitions__name')!.textContent;
  await click(card().querySelector('[role="combobox"]')!);
  await rest(option('Push'));
  await rest(option('Wipe'));
  assert.deepEqual([worn, name(), app.news()], [['a push 12 in-out', 'a wipe 12 in-out'], 'Wipe', []]);
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  assert.deepEqual([worn.slice(2), name(), app.news()], [['nothing'], 'Dissolve', []]);
  await click(card().querySelector('[role="combobox"]')!);
  await rest(option('Push'));
  await click(option('Push'));
  assert.deepEqual([worn.slice(3), name(), plain(app.news())], [['a push 12 in-out', 'nothing'], 'Push', ['Change the transition: a push 12 in-out']]);
});

test('an easing rested on is tried on: its curve is on the chip until the pointer leaves; one kept is the first of the last ones', async () => {
  const { worn, lane } = trying();
  const app = openLane({ lane });
  const curve = (): string | null | undefined => app.chip('a').querySelector('.pu-easeglyph path')?.getAttribute('d');
  const was = curve();
  await app.focus('a');
  await app.key('e');
  assert.deepEqual([all('.pu-easelibrary[data-layout="dock"]').length, (dom.document.activeElement as HTMLElement).getAttribute('role')], [1, 'combobox'], 'the field that finds one has the keyboard');
  app.news();
  await rest(option('Linear'));
  assert.deepEqual([worn, curve() === was, app.news()], [['a dissolve 12 linear'], false, []]);
  leave(option('Linear'));
  assert.deepEqual([worn.slice(1), curve() === was], [['nothing'], true]);
  await rest(option('Out, expo'));
  await click(option('Out, expo'));
  assert.deepEqual([plain(app.news()), worn.slice(2)], [['Transition easing: a dissolve 12 cubic-bezier(0.16, 1, 0.3, 1)'], ['a dissolve 12 cubic-bezier(0.16, 1, 0.3, 1)', 'nothing']]);
  assert.equal(app.said(), 'Transition easing, Out, expo');
  // The keys go through them too; Esc puts back what was, and only then closes.
  const find = dom.document.activeElement as HTMLElement;
  await act(async () => key(find, 'keydown', 'ArrowDown'));
  assert.match(worn.at(-1)!, /^a dissolve 12 (?!cubic-bezier\(0\.16, 1, 0\.3, 1\))/);
  await act(async () => key(find, 'keydown', 'Escape'));
  assert.equal(worn.at(-1), 'nothing');
  assert.deepEqual(app.news(), []);
});

test('an easing kept stands in the card of every cut, the last one kept first; one turned down does not', async () => {
  const esc = (): Promise<void> => act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  const picks = async (refuses: boolean): Promise<(string | null)[]> => {
    const app = openLane({ joins: [joinOf('a', 12), joinOf('b', 12)], refuses, takes: 'commits' });
    for (const name of ['Out, expo', 'In, quint']) {
      await app.focus('a');
      await app.key('e');
      await rest(option(name));
      await click(option(name));
      while (all('.pu-transitions__card').length) await esc();
    }
    await app.focus('b');
    await app.key('Enter');
    const found = all('.pu-transitions__ease .pu-easelibrary__pick').map((el) => el.getAttribute('aria-label'));
    app.m.unmount();
    return found;
  };
  const usual = ['Linear', 'Ease in', 'Ease out', 'Ease in and out'];
  assert.deepEqual(await picks(false), [...usual, 'In, quint', 'Out, expo']);
  assert.deepEqual(await picks(true), usual);
});

test('what is tried on is over with what it was tried on in, with its scene and with the lane', async () => {
  const esc = (): Promise<void> => act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  const ends: [string, (app: LaneApp) => Promise<void>][] = [
    ['Esc', async () => (await esc(), await esc())],
    ['its scene', async (app) => app.change({ scenes: THREE.slice(1), joins: [] })],
    ['the lane', async (app) => app.change({ lane: false })],
  ];
  const tries: [string, string, string, () => Promise<void>][] = [
    ['in the library', 'e', 'a dissolve 12 linear', () => rest(option('Linear'))],
    ['in the card', 'Enter', 'a dissolve 12 out', () => rest(easing('Ease out'))],
    ['in the list of kinds', 'Enter', 'a push 12 in-out', async () => (await click(card().querySelector('[role="combobox"]')!), await rest(option('Push')))],
  ];
  for (const [end, ends_] of ends) {
    for (const [where, opens, tried, on] of tries) {
      const { worn, lane } = trying();
      const app = openLane({ lane });
      await app.focus('a');
      await app.key(opens);
      await on();
      assert.deepEqual(worn, [tried], `${where}, ${end}`);
      await ends_(app);
      assert.deepEqual(worn, [tried, 'nothing'], `${where}, ${end}`);
      assert.equal(all('.pu-transitions__card').length, 0, `${where}, ${end}`);
      app.m.unmount();
    }
  }
});

test('an application that turns a kind or an easing down keeps what it had, on the chip and in the card', async () => {
  const { worn, lane } = trying();
  const app = openLane({ lane, refuses: true, takes: 'commits' });
  await app.focus('a');
  await app.key('Enter');
  await click(card().querySelector('[role="combobox"]')!);
  await rest(option('Push'));
  await click(option('Push'));
  assert.deepEqual([worn, app.chip('a').querySelector('.pu-transitions__name')!.textContent, card().querySelector('[role="combobox"]')!.textContent], [['a push 12 in-out', 'nothing'], 'Dissolve', 'Dissolve']);
  await click(easing('Ease out'));
  assert.equal(app.chip('a').getAttribute('aria-label'), 'Dissolve from scene 1 to scene 2, 12 frames');
  assert.equal(app.said(), '');
});

// -------------------------------------------------------------------------------------------------------- the keys

test('⌃ ⌘ C and ⌃ ⌘ V copy and paste its easing: one commit, none for words that are no easing nor on a plain cut', async () => {
  let clip = '';
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void (clip = text), readText: async () => clip } });
  try {
    const app = openLane({ joins: [joinOf('a', 12, { ease: 'spring(0.6, 0.3)' }), joinOf('b', 6)] });
    // Where this DOM stands it is no Mac: ⌃ C and ⌃ V.
    await app.focus('a');
    await app.key('c', { ctrlKey: true });
    assert.equal(clip, 'spring(0.6, 0.3)');
    await app.focus('b');
    app.news();
    await app.key('v', { ctrlKey: true });
    assert.deepEqual(plain(app.news()), ['Transition easing: a dissolve 12 spring(0.6, 0.3) + b dissolve 6 spring(0.6, 0.3)']);
    clip = 'a shopping list';
    await app.key('v', { ctrlKey: true });
    assert.deepEqual(app.news(), []);
    app.change({ joins: [] });
    clip = '';
    await app.key('c', { ctrlKey: true });
    clip ||= 'linear';
    await app.key('v', { ctrlKey: true });
    await app.key('e');
    assert.deepEqual([clip, app.news(), all('.pu-transitions__card').length], ['linear', [], 0]);
  } finally {
    Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: undefined });
  }
});

test('Space plays the cut the keyboard is on; with nothing to play there it is the Timeline’s, as anywhere in it', async () => {
  const plays: string[] = [];
  const transport = h(Transport, { playing: false, onPlay: (playing) => void plays.push(playing ? 'the film' : 'nothing') });
  const app = openLane({ timeline: { children: transport }, lane: { onPlay: (scene) => void plays.push(`the cut after ${scene}`) } });
  await app.focus('b');
  await app.key(' ');
  assert.deepEqual(plays, ['the cut after b']);
  app.set({ onPlay: undefined as never });
  await app.key(' ');
  assert.deepEqual(plays.slice(1), ['the film']);
});

test('while a hand holds a cut the keys wait, and Esc is the hand’s', async () => {
  const app = openLane();
  await app.focus('a');
  await app.down(app.chip('a'), 190);
  await app.move(196, 202);
  app.news();
  for (const [name, more] of [['ArrowRight', {}], ['ArrowLeft', { altKey: true }], ['Backspace', {}], ['Enter', {}], ['F10', { shiftKey: true }]] as const) await app.key(name, more);
  assert.deepEqual([app.news(), menus().length, all('.pu-transitions__card').length], [[], 0, 0]);
  await app.key('Escape');
  assert.deepEqual(plain(app.news()), ['cut back to a 2 b 2.5']);
  await app.up(202);
  assert.deepEqual(app.news(), []);
});

// ------------------------------------------------------------------------------------------- beside the rest of a page

test('what is typed elsewhere is kept before a press on a chip chooses, by a mouse as it goes down and by a finger as it lifts: it was typed for the one chosen until then', async () => {
  for (const pointerType of ['mouse', 'touch']) {
    const told: string[] = [];
    function Page(): JSX.Element {
      const [joins, setJoins] = useState<readonly Join[]>([joinOf('a', 12), joinOf('b', 6)]);
      const [chosen, setChosen] = useState<string | null>('a');
      return h(
        'div',
        null,
        h(Value, { label: 'Frames', value: joins.find((join) => join.scene === chosen)?.frames ?? 0, min: 0, max: 99, step: 1, onCommit: ({ value }: { value: number }) => (told.push(`${chosen} ${value}`), setJoins((was) => was.map((join) => (join.scene === chosen ? { ...join, frames: value } : join)))) } as never),
        h(ScenesView, { scenes: THREE, open: 'a', onOpen: () => {}, fps: FPS, children: h(TransitionLane, { joins, kinds: KINDS, selected: chosen, onSelect: (scene) => (told.push(`chosen ${scene}`), setChosen(scene)), onJoinsCommit: () => {}, onCutCommit: () => {} }) }),
      );
    }
    const m = mount(h(Page));
    const field = one<HTMLInputElement>('input');
    await act(async () => field.focus());
    await typeInto(field, '20');
    const chip = one('[data-pu-join="b"]');
    await act(async () => pointer(chip, 'pointerdown', 440, { pointerType }));
    if (pointerType === 'mouse') assert.deepEqual(told, ['a 20', 'chosen b']);
    else assert.deepEqual(told, []);
    await act(async () => pointer(chip, 'pointerup', 440, { pointerType }));
    assert.deepEqual(told, ['a 20', 'chosen b'], pointerType);
    m.unmount();
  }
});

test('a timeline folded with its menu, its card or its library open, or with a cut in hand: all of it goes, what is tried on is over, and the drag is one cancel', async () => {
  const { worn, lane } = trying();
  const app = openLane({ lane, timeline: {} });
  const floats = (): number => menus().length + all('.pu-transitions__card').length;
  const refold = (): void => {
    app.setTimeline({ folded: true });
    assert.equal(floats(), 0);
    app.setTimeline({ folded: false });
    assert.equal(floats(), 0);
  };
  await ask(app, 'a');
  assert.equal(floats(), 1);
  refold();
  await app.focus('a');
  await app.key('Enter');
  assert.equal(floats(), 1);
  refold();
  await app.focus('a');
  await app.key('e');
  await rest(option('Linear'));
  assert.deepEqual([floats(), worn], [1, ['a dissolve 12 linear']]);
  refold();
  assert.deepEqual(worn, ['a dissolve 12 linear', 'nothing']);
  await app.down(app.chip('a'), 190);
  await app.move(196, 202);
  app.news();
  refold();
  assert.deepEqual(plain(app.news()), ['cut back to a 2 b 2.5']);
  // The one the keyboard was on is the one it comes to again.
  assert.equal(app.chip('a').tabIndex, 0);
});

test('in strict mode, which takes the lane away and puts it back as it begins, a drag, a tap and a menu are as anywhere', async () => {
  const app = openLane({ wrap: (lane) => h(StrictMode, null, lane) });
  await app.drag(app.edge('a'), [150, 140, 138]);
  await app.drag(app.chip('a'), [190, 200, 202]);
  assert.deepEqual(plain(app.told).filter((words) => /^(Lengthen|Move)/.test(words)), ['Lengthen the transition: a dissolve 15 in-out', 'Move the cut: a 2.125 b 2.375 from a 2 b 2.5']);
  await ask(app, 'a');
  assert.equal(menus().length, 1);
});

test('a rest on a chip says what it is, how long, and how it falls on the beat; on a press it goes', () =>
  withTimers(async (tick) => {
    const app = openLane({ scenes: NARROW, joins: [joinOf('a', 12), joinOf('b', 2)], view: { tempo: { bpm: 60 } } });
    const tip = (): string[] => all('.pu-tooltip').map((el) => el.textContent ?? '');
    hover(app.chip('b'));
    await tick(340);
    assert.deepEqual(tip(), []);
    await tick(10);
    assert.equal(tip().length, 1);
    assert.match(tip()[0]!, /Dissolve.*2 frames.*before the beat|Dissolve.*2 frames.*after the beat|Dissolve.*2 frames.*On the beat/);
    await app.down(app.chip('b'), 444);
    await tick(400);
    assert.deepEqual(tip(), []);
    await app.up(444);
  }));

test('of a long film only the chips near the view are drawn, and a scroll or a zoom draws none of them again', async () => {
  let drawn = 0;
  const many = filmOf(...Array.from({ length: 10 }, () => 48));
  const scenes = Array.from({ length: 300 }, (_, i) => ({ ...many[i % 10]!, id: `s${i}`, name: `Scene ${i + 1}` }));
  const joins = scenes.map(({ id }) => joinOf(id, 12));
  const app = openLane({ scenes, joins, lane: { renderKind: () => ((drawn += 1), h('i')) } });
  const chips = (): string[] => app.m.all('[data-pu-join]').map((el) => el.getAttribute('data-pu-join')!);
  // 24 px a scene: the view of 760 px holds 32 of them, and what is drawn beyond each side of it, up to 560 px, 23 more.
  assert.ok(chips().length < 80, `${chips().length} chips`);
  const first = drawn;
  await app.scrolled(30);
  assert.equal(drawn, first, 'a scroll within what is drawn');
  await app.scrolled(3600);
  assert.ok(chips().includes('s150') && !chips().includes('s20'), chips().slice(0, 3).join(' '));
  assert.ok(chips().includes('s0'), 'the one the keyboard comes to is always there');
  assert.ok(drawn - first < 80, `${drawn - first} drawn for a scroll of many views`);
  assert.deepEqual([app.at('s150').x, app.at('s150').x], [151 * 24 + 12 - 3600, 151 * 24 + 12 - 3600]);
});

test('its words are the application’s where it gives them: the names, the reasons and what is said', async () => {
  const app = openLane({
    wrap: (lane) => h(MessagesProvider, { messages: { transitions: { cut: 'Schnitt', frames: (n: number) => `${n} Bilder`, noTransition: 'Harter Schnitt', transitionAt: (kind: string, from: number, to: number) => `${kind}: ${from} zu ${to}` } } } as never, lane),
  });
  assert.equal(app.chip('b').getAttribute('aria-label'), 'Schnitt: 2 zu 3');
  await app.focus('a');
  await app.key('Backspace');
  assert.match(app.said(), /^Harter Schnitt/);
});

test('under a finger one tap on a tile takes an easing where it is asked to (tapKeeps), and All holds the team’s too (ownInAll); not asked, neither', async () => {
  for (const asked of [true, false]) {
    const app = openLane({ round: touch, lane: { house: [{ name: 'Brand', ease: 'cubic-bezier(0.3, 0, 0.1, 1)' }], ...(asked ? { ownInAll: true, tapKeeps: true } : {}) } });
    await app.focus('a');
    await app.key('e');
    assert.deepEqual([all('.pu-easelibrary[data-layout="sheet"]').length, Boolean(option('Brand'))], [1, asked]);
    app.news();
    await click(option(asked ? 'Brand' : 'Out, expo'));
    assert.deepEqual(plain(app.news()), asked ? ['Transition easing: a dissolve 12 cubic-bezier(0.3, 0, 0.1, 1)'] : []);
    cleanup();
  }
});

test('the easings a team keeps are on a shelf of the card’s library, by the team’s name, and are called by their names', async () => {
  const brand = 'cubic-bezier(0.3, 0, 0.1, 1)';
  const app = openLane({ lane: { house: [{ name: 'Brand', ease: brand }], houseName: 'Studio' } });
  await app.focus('a');
  await app.key('Enter');
  await click(one('.pu-transitions__ease .pu-easelibrary__all'));
  await click(all('.pu-easelibrary__shelf').find((shelf) => shelf.textContent === 'Studio')!);
  await click(option('Brand'));
  assert.deepEqual([plain(app.news()).at(-1), app.said()], [`Transition easing: a dissolve 12 ${brand}`, 'Transition easing, Brand']);
  assert.equal(one('.pu-transitions__ease .pu-easerow__name').textContent, 'Brand');
});

test('the easings a transition may have: none but those are offered, in the card, in the library, in the menu or by a paste; the application’s own have their names', async () => {
  const brand = 'cubic-bezier(0.3, 0, 0.1, 1)';
  let clip = 'smooth';
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async () => {}, readText: async () => clip } });
  try {
    const allows = (ease: string): boolean => ease !== 'in-out' && ease !== 'hold' && ease !== 'smooth' && !ease.startsWith('steps');
    const app = openLane({ joins: [joinOf('a', 12, { ease: 'out' })], lane: { allows, own: [{ name: 'Brand', ease: brand }, { name: 'Clock', ease: 'steps(60)' }] } });
    await ask(app, 'a');
    await click(line('Its easing'));
    assert.deepEqual(lines(), ['Every easing', 'Copy easing', 'Paste easing', 'Copy as CSS', 'Linear']);
    await click(line('Paste easing'));
    assert.deepEqual([app.news().filter((told) => !told.startsWith('chosen')), app.said()], [[], 'No easing to paste']);
    await app.focus('a');
    await app.key('v', { ctrlKey: true });
    assert.deepEqual(app.news(), []);
    clip = 'linear';
    await app.key('v', { ctrlKey: true });
    assert.deepEqual(plain(app.news()), ['Transition easing: a dissolve 12 linear']);
    await app.key('Enter');
    assert.deepEqual(all('.pu-transitions__ease .pu-easelibrary__pick').map((el) => el.getAttribute('aria-label')), ['Linear', 'Ease in', 'Ease out']);
    assert.equal(one('.pu-transitions__ease .pu-easelibrary__all').textContent, 'All 52');
    await click(one('.pu-transitions__ease .pu-easelibrary__all'));
    await click(all('.pu-easelibrary__shelf').at(-1)!);
    assert.equal(all('.pu-easelibrary [role="option"]').length, 1);
    await click(option('Brand'));
    assert.deepEqual([plain(app.news()), app.said()], [[`Transition easing: a dissolve 12 ${brand}`], 'Transition easing, Brand']);
    assert.equal(one('.pu-transitions__ease .pu-easerow__name').textContent, 'Brand');
    // A transition that is given a length begins with one it may have.
    const plainCut = openLane({ joins: [], lane: { allows } });
    await choose(plainCut, 'b', 'Longer by a frame');
    assert.deepEqual(plain(plainCut.news()).at(-1), 'Lengthen the transition: b dissolve 1 linear');
  } finally {
    Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: undefined });
  }
});

test('the card’s quick picks lose an easing the application no longer allows, also one that was kept from there', async () => {
  const app = openLane({ joins: [joinOf('a', 12)] });
  await app.focus('a');
  await app.key('Enter');
  const names = (): (string | null)[] => all('.pu-transitions__ease .pu-easelibrary__pick').map((el) => el.getAttribute('aria-label'));
  await click(one('.pu-transitions__ease .pu-easelibrary__all'));
  await click(option('Four steps'));
  assert.deepEqual(names(), ['Linear', 'Ease in', 'Ease out', 'Ease in and out', 'Four steps']);
  app.set({ allows: (ease) => !ease.startsWith('steps') });
  assert.deepEqual(names(), ['Linear', 'Ease in', 'Ease out', 'Ease in and out']);
});
