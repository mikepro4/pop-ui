// The film without a mouse, and what opens over it: the keys of the strip and what is said aloud, one menu however it
// is asked for, a length and a name typed, Find by number and by words, and where the keyboard goes when a scene leaves.
import { contextMenu, dom, key, pointer } from './dom.test-helper.ts';
import { cleanup } from './render.test-helper.ts';
import { openFilm, ordered, withTimers, type FilmApp } from './scenes.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { createClock } from '../time/clock.ts';
import { ACTS, FILM, longFilm } from './film.test-helper.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import type { MenuEntry } from './menu.ts';
import { MessagesProvider } from './messages-provider.ts';
import type { Commit } from './types.ts';

afterEach(cleanup);

const menus = (): number => dom.document.querySelectorAll('[role="menu"]').length;
const lines = (): string[] => [...dom.document.querySelectorAll('[role="menu"] .pu-menu__word')].map((el) => el.textContent ?? '');
const line = (word: string): HTMLElement => [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.querySelector('.pu-menu__word, .pu-sheetmenu__word')?.textContent === word)!;
const click = (el: Element): Promise<void> => act(async () => void el.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
const strip = (app: FilmApp): Promise<void> => act(async () => app.strip.focus());
const onStrip = (app: FilmApp): boolean => dom.document.activeElement === app.strip;
/** The scene the keys are on, as a reader is told it. */
const on = (app: FilmApp): string | null => dom.document.getElementById(app.strip.getAttribute('aria-activedescendant') ?? '')?.getAttribute('data-pu-scene') ?? null;
/** ⌘ where the small DOM stands: no Mac. */
const MOD = { ctrlKey: true } as const;

/** The clock the strip reads, moved by the test alone. */
function stillTime(): { now: number; done(): void } {
  const real = performance.now;
  const time = { now: 1000, done: () => void (performance.now = real) };
  performance.now = () => time.now;
  return time;
}

/** Every line a scene's menu can have, each written down as it is run. */
function withLines(app: FilmApp): string[] {
  const { told } = app;
  app.set({
    onAdd: (after) => void told.push(`add ${after}`),
    onRename: (id, commit) => void told.push(`rename ${id} ${commit.from} to ${commit.value} (${commit.label})`),
    onDuplicate: (ids) => void told.push(`duplicate ${ids.join(' ')}`),
    onRemove: (ids) => void told.push(`remove ${ids.join(' ')}`),
    onSplit: (id, t) => void told.push(`split ${id} ${Math.round(t * 1000) / 1000}`),
  });
  return told;
}

// ------------------------------------------------------------------------------------------------------- the keys

test('← → Home and End open a scene and bring it into view; the reader is on it, and nothing is said twice', async () => {
  const app = openFilm({ open: 'scene-7' });
  await strip(app);
  await app.key('ArrowRight');
  await app.key('ArrowRight');
  assert.deepEqual([app.told, on(app)], [['open scene-8', 'open scene-9'], 'scene-9']);
  await app.key('ArrowLeft');
  await app.key('End');
  assert.deepEqual([app.told.slice(2), on(app)], [['open scene-8', 'open scene-45'], 'scene-45']);
  assert.ok(app.at(45).to <= 760, `its end at ${app.at(45).to}`);
  await app.key('ArrowRight');
  assert.equal(app.told.length, 4, 'nothing past the last');
  await app.key('Home');
  assert.deepEqual([app.told.at(-1), app.scroller.scrollLeft], ['open scene-1', 0]);
  assert.equal(app.said(), '');
  assert.ok(onStrip(app));
});

test('a scene whose press the application turned down is brought into view when the keys open it', async () => {
  let opens = false;
  const app = openFilm({ scenes: longFilm(300), open: 'scene-9', view: { onOpen: (id) => opens && app.change({ open: id }) } });
  await app.press(10);
  opens = true;
  await app.scrolled(3000);
  await app.key('ArrowRight');
  assert.deepEqual(app.having('data-open'), ['scene-10']);
  assert.ok(app.at(10).from >= 0 && app.at(10).to <= 760, `at ${app.at(10).from}`);
});

test('⇧ and an arrow choose from the open scene on, and back; ⌘ A all of them; Esc lets them go; the open scene stays', async () => {
  const app = openFilm({ open: 'scene-3' });
  await strip(app);
  await app.key('ArrowRight', { shiftKey: true });
  await app.key('ArrowRight', { shiftKey: true });
  assert.deepEqual(app.told, ['chosen scene-3 scene-4', 'chosen scene-3 scene-4 scene-5']);
  assert.equal(app.said(), '3 scenes, 9.15 seconds');
  assert.equal(on(app), 'scene-5');
  await app.key('ArrowLeft', { shiftKey: true });
  await app.key('ArrowLeft', { shiftKey: true });
  assert.deepEqual(app.told.slice(2), ['chosen scene-3 scene-4', 'chosen']);
  await app.key('ArrowLeft', { shiftKey: true });
  assert.equal(app.told.at(-1), 'chosen scene-2 scene-3');
  await app.key('Home', { shiftKey: true });
  assert.equal(app.told.at(-1), 'chosen scene-1 scene-2 scene-3');
  await app.key('a', MOD);
  assert.equal(app.told.at(-1), `chosen ${FILM.map(({ id }) => id).join(' ')}`);
  await app.key('Escape');
  assert.deepEqual([app.told.at(-1), on(app)], ['chosen', 'scene-3']);
  assert.deepEqual(app.told.filter((words) => words.startsWith('open')), []);
  // With nothing chosen Esc is not the strip's: a page may close what holds it.
  let past = 0;
  const heard = (): void => void (past += 1);
  dom.addEventListener('keydown', heard);
  await app.key('Escape');
  dom.removeEventListener('keydown', heard);
  assert.equal(past, 1);
});

test('↵ opens the scene ⇧ and the arrows reached; an arrow alone goes on from there and lets the others go', async () => {
  const app = openFilm({ open: 'scene-3' });
  await strip(app);
  await app.key('ArrowRight', { shiftKey: true });
  await app.key('ArrowRight', { shiftKey: true });
  await app.key('Enter');
  assert.equal(app.told.at(-1), 'open scene-5');
  await app.key('ArrowRight', { shiftKey: true });
  await app.key('ArrowRight');
  assert.deepEqual(app.told.slice(-2), ['chosen', 'open scene-7']);
});

test('⌥ and an arrow carry the scene one place, said, one commit a press; held down it goes once; at an end nothing', async () => {
  const commits: Commit<readonly string[]>[] = [];
  const app = openFilm({ open: 'scene-2' });
  await strip(app);
  await app.key('ArrowRight', { altKey: true });
  assert.deepEqual(app.told, [ordered(FILM, ['scene-2'], 2)]);
  assert.equal(app.said(), `${FILM[1]!.name} moved, 3 of 45`);
  await app.key('ArrowRight', { altKey: true, repeat: true } as object);
  assert.equal(app.told.length, 1);
  await app.key('ArrowLeft', { altKey: true });
  await app.key('ArrowLeft', { altKey: true });
  assert.equal(app.film()[0]!.id, 'scene-2');
  app.told.length = 0;
  await app.key('ArrowLeft', { altKey: true });
  assert.deepEqual([app.told, onStrip(app), on(app)], [[], true, 'scene-2']);
  app.set({ onOrderCommit: (commit) => void commits.push(commit) });
  await app.key('ArrowRight', { altKey: true });
  await app.key('ArrowRight', { altKey: true });
  assert.deepEqual(commits.map(({ label }) => label), ['Move scene', 'Move scene']);
  assert.match(commits[0]!.gesture, /^key:/);
  assert.notEqual(commits[0]!.gesture, commits[1]!.gesture, 'each press is a step of its own');
});

test('several chosen go together under ⌥ and an arrow, and scenes apart are gathered', async () => {
  const app = openFilm({ open: 'scene-3' });
  await app.press(6, { metaKey: true });
  await strip(app);
  app.told.length = 0;
  await app.key('ArrowRight', { altKey: true });
  assert.equal(app.told.length, 1);
  const ids = app.film().map(({ id }) => id);
  assert.equal(ids.indexOf('scene-6') - ids.indexOf('scene-3'), 1);
  assert.match(app.said(), /^2 scenes moved, \d+ to \d+ of 45$/);
});

test('⌘ D, ⇧ N, F2 and ⌫ run the lines of the scene’s menu, on every chosen scene; a line that is not there does nothing', async () => {
  const time = stillTime();
  try {
    const app = openFilm({ open: 'scene-7' });
    await strip(app);
    const without = [['d', MOD], ['N', { shiftKey: true }], ['F2'], ['Backspace'], ['Delete']] as [string, object?][];
    for (const [name, more] of without) await app.key(name, more);
    assert.deepEqual([app.told, dom.document.querySelectorAll('[role="dialog"]').length], [[], 0]);
    const told = withLines(app);
    await app.key('d', MOD);
    await app.key('N', { shiftKey: true });
    await app.key('Backspace');
    assert.deepEqual(told, ['duplicate scene-7', 'add scene-7', 'remove scene-7']);
    await app.press(9, { metaKey: true });
    told.length = 0;
    await app.key('d', MOD);
    await app.key('Delete');
    assert.deepEqual(told, ['duplicate scene-7 scene-9', 'remove scene-9'], 'the seventh was asked for a moment ago and has not been answered');
    await app.key('F2');
    assert.equal(dom.document.querySelector('[role="dialog"]')!.getAttribute('aria-label'), 'Rename, The keeper wakes');
  } finally {
    time.done();
  }
});

test('the scenes chosen are what the keys take, wherever the open one stands: taken out of them with ⌘, or opened since', async () => {
  const app = openFilm({ open: 'scene-7' });
  const told = withLines(app);
  for (const n of [10, 12, 7]) await app.press(n, { metaKey: true });
  assert.deepEqual([app.having('data-chosen'), app.having('data-open')], [['scene-10', 'scene-12'], ['scene-7']]);
  await strip(app);
  told.length = 0;
  await app.key('d', MOD);
  assert.deepEqual(told, ['duplicate scene-10 scene-12']);
  await app.key('F10', { shiftKey: true });
  await click(line('Duplicate'));
  assert.deepEqual(told.splice(0), ['duplicate scene-10 scene-12', 'duplicate scene-10 scene-12'], 'the same from the menu the keyboard opens');
  // What takes one scene is of the one the keys are on, as the button that has the key written on it.
  await app.key('N', { shiftKey: true });
  await click(app.m.find('.pu-scenes__tool[aria-keyshortcuts]')!);
  assert.deepEqual(told.splice(0), ['add scene-7', 'add scene-7']);
  await strip(app);
  await app.key('ArrowRight', { altKey: true });
  const ids = app.film().map(({ id }) => id);
  assert.deepEqual([ids.indexOf('scene-7'), ids.indexOf('scene-12') - ids.indexOf('scene-10')], [6, 1], 'they are carried, and the open one stays');
  told.length = 0;
  // Another is opened while they are chosen: by the ruler, or by the application.
  app.change({ open: 'scene-20', time: 0 });
  await app.key('Backspace');
  assert.deepEqual(told, ['remove scene-10 scene-12']);
  cleanup();
  // One of two let go: the other has the ring, and the keys with it.
  const two = openFilm({ open: 'scene-7' });
  const heard = withLines(two);
  for (const n of [10, 7]) await two.press(n, { metaKey: true });
  await strip(two);
  heard.length = 0;
  await two.key('Backspace');
  assert.deepEqual([two.having('data-chosen'), heard], [['scene-10'], ['remove scene-10']]);
  cleanup();
  // The chosen are so far from the view that they are not drawn: their menu opens where the open one stands.
  const far = openFilm({ scenes: longFilm(300), open: 'scene-7' });
  const lone = withLines(far);
  for (const n of [10, 12]) await far.press(n, { metaKey: true });
  await far.press(7, { metaKey: true });
  far.change({ open: 'scene-280', time: 0 });
  await strip(far);
  assert.ok(!far.m.host.querySelector('[data-pu-scene="scene-10"]'), 'not drawn');
  lone.length = 0;
  await far.key('F10', { shiftKey: true });
  await click(line('Duplicate'));
  assert.deepEqual(lone, ['duplicate scene-10 scene-12']);
});

test('keys that are not the strip’s go by: the timeline has Space, and the page the rest', async () => {
  const app = openFilm();
  await strip(app);
  const past: string[] = [];
  const heard = (event: Event): void => void past.push((event as KeyboardEvent).key);
  dom.addEventListener('keydown', heard);
  for (const [name, more] of [['x'], ['g'], ['1'], ['ArrowUp'], ['F5'], ['s', MOD], ['ArrowRight', MOD]] as [string, object?][]) await app.key(name, more);
  dom.removeEventListener('keydown', heard);
  assert.deepEqual(past, ['x', 'g', '1', 'ArrowUp', 'F5', 's', 'ArrowRight']);
  assert.deepEqual(app.told, []);
});

// ------------------------------------------------------------------------------------------------- scenes that leave

test('the open scene taken out: the keys are on the one in its place, then on the one before; the application opens', async () => {
  const app = openFilm({ scenes: FILM.slice(0, 5), open: 'scene-4' });
  await strip(app);
  const out = (id: string): void => app.change({ scenes: app.film().filter((scene) => scene.id !== id) });
  const pointedAt = app.strip.getAttribute('aria-activedescendant');
  const next = app.tile(5).id;
  out('scene-4');
  assert.deepEqual([on(app), onStrip(app)], ['scene-5', true]);
  assert.deepEqual([app.strip.getAttribute('aria-activedescendant'), pointedAt === next], [next, false], 'another option, so a reader says it');
  await app.key('ArrowLeft');
  assert.equal(app.told.at(-1), 'open scene-3', 'and the arrows go on from there');
  await app.key('End');
  out('scene-5');
  assert.equal(on(app), 'scene-3');
  for (const id of ['scene-3', 'scene-2', 'scene-1']) out(id);
  assert.deepEqual([on(app), onStrip(app)], [null, true]);
  cleanup();
  const spaced = openFilm({ scenes: FILM.slice(0, 2).map((scene) => ({ ...scene, id: `a ${scene.id}` })) });
  assert.match(spaced.tile(1).id, /^\S+$/, 'an id of yours with a space in it is one id here');
  assert.equal(spaced.strip.getAttribute('aria-activedescendant'), spaced.tile(1).id);
  cleanup();
  // Whatever its scenes are called, no two elements of the page have one id, and the keys point at a scene.
  const odd = openFilm({ scenes: ['a b', 'strip', 'a%32b'].map((id, i) => ({ ...FILM[i]!, id })), open: 'strip' });
  const ids = Array.from(dom.document.querySelectorAll('[id]'), (el) => el.id);
  assert.equal(new Set(ids).size, ids.length, ids.join(', '));
  assert.equal(on(odd), 'strip');
});

test('⌫ on a store that answers late asks once in 400 ms; a store that says no can be asked again at once, and keeps the keyboard', async () => {
  const time = stillTime();
  try {
    const app = openFilm({ open: 'scene-4' });
    const { told } = app;
    await strip(app);
    app.set({ onRemove: (ids) => void told.push(`remove ${ids.join(' ')}`) });
    for (let n = 0; n < 4; n += 1) await app.key('Backspace');
    assert.deepEqual(told, ['remove scene-4']);
    time.now += 399;
    await app.key('Backspace');
    assert.equal(told.length, 1, 'still waited for');
    time.now += 1;
    await app.key('Backspace');
    assert.deepEqual(told, ['remove scene-4', 'remove scene-4'], 'a store that never answered can be asked again');
    told.length = 0;
    app.set({
      onRemove: ((ids: readonly string[]) => {
        told.push(`no ${ids.join(' ')}`);
        return false;
      }) as never,
    });
    app.change({ open: 'scene-5' });
    await app.key('Backspace');
    await app.key('Backspace');
    assert.deepEqual(told, ['no scene-5', 'no scene-5']);
    assert.deepEqual([on(app), onStrip(app)], ['scene-5', true]);
  } finally {
    time.done();
  }
});

for (const how of ['its menu', 'its name being typed'] as const) {
  test(`a scene taken out with ${how} open: that goes with it, and the keyboard is on the strip, at the scene in its place`, async () => {
    const app = openFilm({ scenes: FILM.slice(0, 5), open: 'scene-3' });
    withLines(app);
    await strip(app);
    if (how === 'its menu') await app.key('F10', { shiftKey: true });
    else await app.key('F2');
    assert.equal(dom.document.querySelectorAll('[role="menu"], [role="dialog"]').length, 1);
    assert.equal(onStrip(app), false);
    app.change({ scenes: app.film().filter(({ id }) => id !== 'scene-3') });
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    assert.equal(dom.document.querySelectorAll('[role="menu"], [role="dialog"]').length, 0);
    assert.deepEqual([onStrip(app), on(app)], [true, 'scene-4']);
  });
}

// ------------------------------------------------------------------------------------------------------ the menus

test('one menu for a right click, for ⇧ F10 and for ⋯, with the same lines; none of them opens the scene, nor the browser’s own', async () => {
  const app = openFilm({ open: 'scene-7' });
  const told = withLines(app);
  const all = ['Open', 'Rename', 'Duplicate', 'Split at the playhead', 'Add a scene after', 'Change length…', 'Delete'];
  const asks: Record<string, () => Promise<void>> = {
    'a right click': () => act(async () => assert.equal(contextMenu(app.tile(12)).defaultPrevented, true)),
    '⇧ F10': async () => {
      await strip(app);
      await app.key('F10', { shiftKey: true });
    },
    'the menu key': async () => {
      await strip(app);
      await app.key('ContextMenu');
    },
  };
  for (const [how, ask] of Object.entries(asks)) {
    await ask();
    assert.deepEqual([menus(), lines()], [1, all], how);
    assert.equal(dom.document.querySelector('[role="menu"]')!.getAttribute('aria-label'), how === 'a right click' ? `${FILM[11]!.name} menu` : 'The keeper wakes menu');
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    assert.deepEqual([menus(), onStrip(app)], [0, true], how);
  }
  assert.deepEqual(told, []);
  cleanup();
  const wide = openFilm({ scenes: FILM.slice(35, 39) });
  await wide.press(2);
  wide.told.length = 0;
  await click(wide.tile(2).querySelector('[data-pu-more]')!);
  assert.deepEqual([menus(), lines()], [1, ['Open', 'Change length…']], 'what the application cannot do is not there');
  assert.deepEqual(wide.told, []);
});

test('folded with something open over the strip, that goes with it, and is not there again when the strip is', async () => {
  const app = openFilm({ open: 'scene-7' });
  const over = (): number => app.m.all('[role="menu"], [role="dialog"]').length;
  await act(async () => void contextMenu(app.tile(7), 100, 100));
  assert.equal(over(), 1);
  app.setTimeline({ folded: true });
  assert.equal(over(), 0);
  app.setTimeline({ folded: false });
  assert.equal(over(), 0, 'the menu');
  app.set({ onRename: () => {} });
  app.strip.focus();
  await app.key('F2');
  assert.equal(over(), 1);
  app.setTimeline({ folded: true });
  app.setTimeline({ folded: false });
  assert.equal(over(), 0, 'the name asked for');
});

test('inside a page with a menu of its own a scene’s menu is still one, and the scene’s', async () => {
  const registry = defineMenus({ commands: { paste: { label: 'Paste', run: () => undefined } }, menus: { page: ['paste'] }, window: 'page' });
  const app = openFilm({ alone: true, open: 'scene-7', wrap: (view) => h(ContextMenuProvider, { registry, children: view }) });
  await act(async () => void contextMenu(app.tile(12)));
  assert.deepEqual([menus(), lines()], [1, ['Open', 'Change length…']]);
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await strip(app);
  await app.key('F10', { shiftKey: true });
  assert.deepEqual([menus(), lines()], [1, ['Open', 'Change length…']]);
});

test('Split is there for the scene the playhead is in, on a frame of it, and says why it is off elsewhere', async () => {
  const app = openFilm({ open: 'scene-7', time: 1.01 });
  const told = withLines(app);
  await act(async () => void contextMenu(app.tile(12)));
  const off = line('Split at the playhead');
  assert.equal(off.getAttribute('aria-disabled'), 'true');
  assert.match(off.textContent!, /The playhead is not inside this scene/);
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await act(async () => void contextMenu(app.tile(7)));
  await click(line('Split at the playhead'));
  assert.deepEqual(told, ['split scene-7 1']);
  // At its first frame there is nothing before the cut, at its end nothing after it.
  for (const time of [0, 0.01, 4.1]) {
    app.change({ time });
    await act(async () => void contextMenu(app.tile(7)));
    assert.equal(line('Split at the playhead').getAttribute('aria-disabled'), 'true', `at ${time}`);
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  }
});

test('Split cuts where the playhead has come to while the menu was open, and nowhere once it has left the scene', async () => {
  const clock = createClock({ length: 4.1, fps: 30 });
  const app = openFilm({ open: 'scene-7', timeline: { clock } });
  const told = withLines(app);
  clock.seek(1);
  for (const [to, asked] of [[2, ['split scene-7 2']], [4.1, []]] as const) {
    clock.seek(1);
    await act(async () => void contextMenu(app.tile(7)));
    clock.seek(to);
    await click(line('Split at the playhead'));
    assert.deepEqual(told.splice(0), asked, `at ${to}`);
  }
});

test('the lines are the application’s to change: a line kept under its name is run by its key, one left out is not', async () => {
  const app = openFilm({ open: 'scene-7' });
  const told = withLines(app);
  app.set({
    menu: (scene, given) => [
      ...given.flatMap((entry): MenuEntry[] => {
        if (!('id' in entry) || entry.id === 'delete') return [];
        return [entry.id === 'duplicate' ? { ...entry, onSelect: () => void told.push(`my own copy of ${scene.id}`) } : entry];
      }),
      { id: 'publish', label: 'Publish this scene', onSelect: () => void told.push(`publish ${scene.id}`) },
    ],
  });
  await strip(app);
  await app.key('d', MOD);
  await app.key('Backspace');
  await app.key('F10', { shiftKey: true });
  assert.equal(lines().includes('Delete'), false);
  await click(line('Publish this scene'));
  assert.deepEqual(told, ['my own copy of scene-7', 'publish scene-7']);
  assert.equal(app.m.all('[data-pu-more]').length, app.m.all('[data-pu-scene]').length);
  app.set({ menu: () => [] });
  await app.key('F10', { shiftKey: true });
  assert.deepEqual([menus(), app.m.all('[data-pu-more]').length], [0, 0], 'no lines, no menu, and no ⋯ to open it');
});

test('an act has a menu of its own; the film’s ruler has the timeline’s', async () => {
  const app = openFilm({ open: 'scene-2', view: { acts: ACTS } });
  await act(async () => void contextMenu(app.m.find('.pu-scenes__act[data-pu-act="act-4"]')!));
  assert.deepEqual([menus(), lines()], [1, ['Fit the act']]);
  await click(line('Fit the act'));
  await app.scrolled();
  assert.ok(Math.abs(app.at(22).from - 12) < 1);
  assert.deepEqual(app.told, []);
  const asked = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  await act(async () => void app.m.find('.pu-scenes__ruler')!.dispatchEvent(asked));
  assert.equal(asked.defaultPrevented, true);
  assert.equal(menus(), 1);
  assert.ok(lines().includes('Fit') && !lines().includes('Open'));
  await click(line('Fit'));
  await app.scrolled();
  assert.ok(Math.abs(app.at(1).to - app.at(1).from - 24) < 0.01, 'and its Fit is the film’s');
});

// ----------------------------------------------------------------------------------------------- a length, a name

const field = (): HTMLInputElement => dom.document.querySelector<HTMLInputElement>('[role="dialog"] input')!;
const enter = async (el: Element): Promise<void> => {
  await act(async () => key(el, 'keydown', 'Enter'));
  await act(async () => key(dom.document.activeElement ?? el, 'keyup', 'Enter'));
};
const asked = (): number => dom.document.querySelectorAll('[role="dialog"]').length;

test('Change length…: typed and ↵ it is one commit, on a frame, no lower than it may be; Esc changes nothing', async () => {
  const app = openFilm({ open: 'scene-7', scenes: FILM.map((scene) => (scene.id === 'scene-6' ? { ...scene, join: 0.5 } : scene)) });
  const open = async (): Promise<void> => {
    await strip(app);
    await app.key('F10', { shiftKey: true });
    await click(line('Change length…'));
    // The ↵ that chose the line comes up in the field: it answers nothing.
    await act(async () => key(field(), 'keyup', 'Enter'));
  };
  await open();
  assert.equal(dom.document.querySelector('[role="dialog"]')!.getAttribute('aria-label'), 'Scene length, The keeper wakes');
  assert.equal(field().value, '4.1');
  assert.equal(dom.document.querySelector('[role="dialog"] .pu-value-row__word')?.textContent, 'Length', 'short enough for its row');
  await typeInto(field(), '6.51');
  await enter(field());
  assert.deepEqual([app.told, asked(), onStrip(app)], [['length scene-7 4.1 to 6.5'], 0, true]);
  app.told.length = 0;
  await open();
  await typeInto(field(), '0');
  await enter(field());
  assert.equal(app.told.at(-1), 'length scene-7 6.5 to 0.5', 'as long as its transition');
  app.told.length = 0;
  await open();
  await typeInto(field(), 'a while');
  await enter(field());
  assert.deepEqual([asked(), field().value], [1, '0.5'], 'no number: it asks again');
  await typeInto(field(), '9');
  for (let n = 0; n < 3 && asked(); n += 1) await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  assert.deepEqual([asked(), onStrip(app)], [0, true]);
  assert.deepEqual(app.told.filter((words) => !/input|back/.test(words)), []);
  assert.equal(app.film()[6]!.seconds, 0.5);
});

test('the row of a length: its name beside the field while it is whole there, over the field where it would be cut', async () => {
  const { prototype } = dom.HTMLElement;
  const was = ['scrollWidth', 'clientWidth'].map((name) => [name, Object.getOwnPropertyDescriptor(prototype, name)] as const);
  const isName = (el: HTMLElement): boolean => el.classList.contains('pu-value-row__word');
  const width = (name: string, of: (el: HTMLElement) => number): void =>
    void Object.defineProperty(prototype, name, { configurable: true, get(this: HTMLElement) { return isName(this) ? of(this) : 0; } });
  width('scrollWidth', (el) => el.textContent.length * 7);
  width('clientWidth', (el) => Math.min(72, el.textContent.length * 7));
  try {
    for (const [lengthShort, stacked] of [['Length', false], ['Durée de la scène', true]] as const) {
      const app = openFilm({ open: 'scene-7', wrap: (view) => h(MessagesProvider, { messages: { scenes: { lengthShort } }, children: view }) });
      await strip(app);
      await app.key('F10', { shiftKey: true });
      await click(line('Change length…'));
      const row = dom.document.querySelector('[role="dialog"] .pu-value-row')!;
      assert.deepEqual([row.querySelector('.pu-value-row__word')!.textContent, row.hasAttribute('data-stacked')], [lengthShort, stacked]);
      cleanup();
    }
  } finally {
    for (const [name, own] of was) if (own) Object.defineProperty(prototype, name, own);
  }
});

test('Rename: one commit with what it was, and the keyboard back on the strip; unchanged, empty or with Esc nothing is told', async () => {
  const app = openFilm({ open: 'scene-7' });
  const told = withLines(app);
  const open = async (words: string): Promise<void> => {
    await strip(app);
    await app.key('F2');
    const { value, selectionStart, selectionEnd } = field();
    assert.deepEqual([value, selectionStart, selectionEnd], ['The keeper wakes', 0, value.length], 'taken whole, to be typed over');
    await typeInto(field(), words);
  };
  await open('Morning');
  await enter(field());
  assert.deepEqual([told, asked(), onStrip(app)], [['rename scene-7 The keeper wakes to Morning (Rename)'], 0, true]);
  told.length = 0;
  await open('The keeper wakes');
  await enter(field());
  assert.deepEqual([asked(), onStrip(app)], [0, true]);
  await open('Evening');
  for (let n = 0; n < 3 && asked(); n += 1) await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  assert.deepEqual([told, asked(), onStrip(app)], [[], 0, true]);
});

test('under a finger a length is asked for on its dial, in one sheet: a run of its steps is one commit, and Reset goes back to what it was', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-7', wrap: (view) => h('div', { 'data-density': 'touch' }, view) });
    await strip(app);
    await app.key('F10', { shiftKey: true });
    await click(line('Change length…'));
    await tick(400);
    const sheets = [...dom.document.querySelectorAll('.pu-sheet')].filter((el) => el.querySelector('.pu-dial'));
    assert.equal(sheets.length, 1);
    const [less, more] = sheets[0]!.querySelectorAll('.pu-dial__step');
    assert.equal(sheets[0]!.querySelector('.pu-dial__label')!.textContent, 'Length');
    for (let n = 0; n < 3; n += 1) await click(more!);
    assert.deepEqual(app.told, ['length scene-7 4.133 input', 'length scene-7 4.167 input', 'length scene-7 4.2 input']);
    await tick(500);
    assert.deepEqual(app.told.slice(3), ['length scene-7 4.1 to 4.2']);
    await click(less!);
    await tick(500);
    assert.equal(app.told.at(-1), 'length scene-7 4.2 to 4.167');
    await click(sheets[0]!.querySelector('.pu-dial__reset')!);
    await tick(500);
    assert.equal(app.told.at(-1), 'length scene-7 4.167 to 4.1');
  }));

test('under a finger Rename has the keyboard at once, and the name whole', async () => {
  const app = openFilm({ open: 'scene-7', wrap: (view) => h('div', { 'data-density': 'touch' }, view) });
  withLines(app);
  await strip(app);
  await app.key('F2');
  const on = dom.document.activeElement as HTMLInputElement;
  assert.deepEqual([on.localName, on.closest('.pu-sheet') !== null, on.value, on.selectionStart, on.selectionEnd], ['input', true, 'The keeper wakes', 0, 16]);
});

// ------------------------------------------------------------------------------------------------------- find

const find = (app: FilmApp): HTMLInputElement => app.m.find<HTMLInputElement>('.pu-scenes__side .pu-scenes__field')!;

test('Find: a number and ↵ go to the scene of that number; the field is empty again and the keyboard on the strip', async () => {
  const app = openFilm({ open: 'scene-7' });
  await act(async () => find(app).focus());
  await typeInto(find(app), '30');
  assert.deepEqual([app.having('data-dim').length, app.having('data-dim').includes('scene-30')], [app.strip.querySelectorAll('[role="option"]').length - 1, false]);
  assert.equal(app.m.find('.pu-scenes__found')!.textContent, '1 of 45');
  assert.equal(app.said(), '1 of 45');
  await enter(find(app));
  assert.deepEqual([app.told, app.said()], [['open scene-30'], 'Scene 30, The rope, 6.8 seconds'.replace('The rope, 6.8 seconds', `${FILM[29]!.name}, ${FILM[29]!.seconds} seconds`)]);
  assert.deepEqual([find(app).value, onStrip(app), app.having('data-dim').length], ['', true, 0]);
  assert.ok(app.at(30).to <= 760 && app.at(30).from >= 0);
});

test('Find: words keep the scenes that hold them, ↑ and ↓ walk those, ↵ opens the one, Esc empties and gives the keyboard back', async () => {
  const app = openFilm({ open: 'scene-7' });
  await act(async () => find(app).focus());
  await typeInto(find(app), 'LAMP');
  const kept = [...app.strip.querySelectorAll('[role="option"]:not([data-dim])')].map((el) => el.getAttribute('data-pu-scene'));
  assert.deepEqual(kept.filter(Boolean).slice(0, 2), ['scene-11', 'scene-21']);
  assert.equal(app.said(), '3 of 45');
  const at = (): string | null => dom.document.getElementById(find(app).getAttribute('aria-activedescendant')!)!.getAttribute('data-pu-scene');
  assert.deepEqual(['role', 'aria-controls', 'aria-autocomplete'].map((name) => find(app).getAttribute(name)), ['combobox', app.strip.id, 'list']);
  assert.equal(at(), 'scene-11');
  const go = (name: string): Promise<void> => act(async () => key(find(app), 'keydown', name));
  await go('ArrowDown');
  assert.equal(at(), 'scene-21');
  await go('ArrowUp');
  await go('ArrowUp');
  assert.equal(at(), 'scene-11');
  await go('ArrowDown');
  await go('Enter');
  assert.deepEqual(app.told, ['open scene-21']);
  await act(async () => find(app).focus());
  await typeInto(find(app), 'storm');
  await go('Escape');
  assert.deepEqual([find(app).value, onStrip(app), app.told.length], ['', true, 1]);
});

test('Find that keeps none says so, and ↵ does nothing', async () => {
  const app = openFilm({ open: 'scene-7' });
  await act(async () => find(app).focus());
  await typeInto(find(app), 'zebra');
  assert.equal(app.said(), '0 of 45');
  assert.equal(app.m.find('.pu-scenes__chosen')!.textContent, 'No scene holds “zebra”');
  await enter(find(app));
  assert.deepEqual([app.told, find(app).value], [[], 'zebra']);
});

test('no key typed in Find reaches the page; one being composed is the keyboard’s own', async () => {
  const app = openFilm({ open: 'scene-7' });
  withLines(app);
  await act(async () => find(app).focus());
  await typeInto(find(app), '3');
  const past: string[] = [];
  const heard = (event: Event): void => void past.push((event as KeyboardEvent).key);
  dom.addEventListener('keydown', heard);
  for (const name of ['3', 'g', 'n', ' ', 'Backspace', 'Delete', 'ArrowLeft', 'ArrowDown', 'Home', 'x']) await act(async () => key(find(app), 'keydown', name));
  const composing = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', isComposing: true } as KeyboardEventInit);
  await act(async () => void find(app).dispatchEvent(composing));
  assert.deepEqual([past, app.told, find(app).value, composing.defaultPrevented], [[], [], '3', false]);
  for (const name of ['Enter', 'Escape']) await act(async () => key(find(app), 'keydown', name));
  dom.removeEventListener('keydown', heard);
  assert.deepEqual(past, []);
});

test('Find is there past twelve scenes, when it is asked for, and never when it is not wanted', () => {
  const has = (count: number, more: object = {}): boolean => {
    const app = openFilm({ scenes: FILM.slice(0, count), view: more });
    const there = find(app) !== null;
    cleanup();
    return there;
  };
  assert.deepEqual([has(12), has(13), has(3, { find: true }), has(45, { find: false })], [false, true, true, false]);
});

test('under a finger: the numbers are keys in the film’s order under their acts, the finder’s hits are rows; each opens its scene', async () => {
  const app = openFilm({ open: 'scene-7', view: { acts: ACTS } });
  const button = (name: string): HTMLElement => app.m.find<HTMLElement>(`.pu-scenes__goes [aria-label="${name}"]`)!;
  await click(button('Go to a scene'));
  const keys = app.m.all('.pu-scenes__key');
  assert.deepEqual([keys.length, keys[0]!.textContent, keys[44]!.getAttribute('aria-label')], [45, '1', `Scene 45, ${FILM[44]!.name}, ${FILM[44]!.seconds} seconds`]);
  assert.deepEqual(app.m.all('.pu-scenes__group').map((el) => [el.getAttribute('aria-label'), el.children.length]).slice(0, 2), [[ACTS[0]!.name, 5], [ACTS[1]!.name, 9]]);
  assert.deepEqual(app.m.all('.pu-scenes__key[aria-current]').map((el) => el.textContent), ['7']);
  await click(keys[29]!);
  assert.deepEqual([app.told, app.m.all('[role="dialog"]').length], [['open scene-30'], 0]);
  await click(button('Find or go to a scene'));
  const typed = app.m.find<HTMLInputElement>('[role="dialog"] .pu-scenes__field')!;
  await typeInto(typed, 'lamp');
  const rows = app.m.all('.pu-scenes__row');
  assert.deepEqual(rows.map((el) => el.querySelector('.pu-scenes__row-number')!.textContent), ['11', '21', '42']);
  assert.equal(typed.getAttribute('aria-activedescendant'), rows[0]!.id);
  await click(rows[2]!);
  assert.deepEqual([app.told.at(-1), app.m.all('[role="dialog"]').length], ['open scene-42', 0]);
});

test('acts that leave scenes out: those stand in groups of their own among the numbers', async () => {
  const app = openFilm({ scenes: FILM.slice(0, 8), view: { acts: [{ id: 'a', name: 'Middle', first: 'scene-3', last: 'scene-5' }] } });
  await click(app.m.find('[aria-label="Go to a scene"]')!);
  assert.deepEqual(app.m.all('.pu-scenes__group').map((el) => [el.getAttribute('aria-label'), el.textContent]), [[null, '12'], ['Middle', '345'], [null, '678']]);
});

test('Find in use stays however short the film has grown, so no key meant for it is the strip’s; left and empty, it goes', async () => {
  const app = openFilm({ open: 'scene-2', scenes: FILM.slice(0, 13) });
  withLines(app);
  await act(async () => find(app).focus());
  app.change({ scenes: FILM.slice(0, 12) });
  assert.ok(dom.document.activeElement === find(app));
  // The window is left for a while: the keyboard comes back to the field with it.
  await act(async () => void find(app).dispatchEvent(new dom.FocusEvent('focusout', { bubbles: true })));
  assert.ok(find(app) !== null);
  await typeInto(find(app), 'lamp');
  await act(async () => app.strip.focus());
  assert.equal(find(app).value, 'lamp', 'what dims the scenes is still there to be read');
  await act(async () => find(app).focus());
  await act(async () => key(find(app), 'keydown', 'Escape'));
  assert.deepEqual([find(app) === null, onStrip(app), app.told], [true, true, []]);
  // Folded with the keyboard in it, it is not in use any more.
  app.change({ scenes: FILM.slice(0, 13) });
  await act(async () => find(app).focus());
  app.setTimeline({ folded: true });
  app.change({ scenes: FILM.slice(0, 12) });
  app.setTimeline({ folded: false });
  assert.ok(find(app) === null);
});

test('Find taken away by who gave it, with the keyboard in it: the strip has it; wanted again, it is empty', async () => {
  const app = openFilm({ open: 'scene-7' });
  await act(async () => find(app).focus());
  app.set({ find: false });
  assert.deepEqual([find(app) === null, onStrip(app)], [true, true]);
  // The keyboard elsewhere by then, it stays there.
  app.set({ find: true });
  await act(async () => find(app).focus());
  const ruler = app.m.find<HTMLElement>('.pu-scenes__ruler')!;
  await act(async () => ruler.focus());
  app.set({ find: false });
  assert.ok(dom.document.activeElement === ruler);
});

test('the finder’s sheet stays while the film grows short under it; closed, the keyboard is on its button, or on Go to where that has gone', async () => {
  for (const from of ['its field', 'the sheet itself'] as const) {
    const app = openFilm({ open: 'scene-2', scenes: FILM.slice(0, 13) });
    const button = (name: string): HTMLElement | null => app.m.find<HTMLElement>(`.pu-scenes__goes [aria-label="${name}"]`);
    const finder = (): HTMLElement | null => button('Find or go to a scene');
    await act(async () => finder()!.focus());
    await click(finder()!);
    app.change({ scenes: FILM.slice(0, 3) });
    assert.deepEqual([app.m.all('[role="dialog"] .pu-scenes__row').length, dom.document.activeElement?.className], [3, 'pu-scenes__field']);
    app.change({ scenes: [] });
    assert.equal(app.m.find('[role="dialog"] .pu-scenes__none')!.textContent, 'No scenes yet');
    app.change({ scenes: FILM.slice(0, 3) });
    if (from === 'the sheet itself') await act(async () => app.m.find<HTMLElement>('[role="dialog"]')!.focus());
    assert.ok(finder() !== null, from);
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    assert.equal(app.m.all('[role="dialog"]').length, 0);
    assert.equal(dom.document.activeElement?.getAttribute('aria-label'), from === 'its field' ? 'Find or go to a scene' : 'Go to a scene', from);
    await act(async () => app.strip.focus());
    assert.ok(finder() === null, `${from}: left, its button goes`);
    cleanup();
  }
});

test('a number that leaves its sheet with the keyboard on it gives it to the key of that number, to the last one, to what says there is none', async () => {
  const act$ = (first: number, last: number) => ({ acts: [{ id: 'a', name: 'Middle', first: `scene-${first}`, last: `scene-${last}` }] });
  const app = openFilm({ scenes: FILM.slice(0, 8), view: act$(3, 5) });
  const button = app.m.find<HTMLElement>('.pu-scenes__goes [aria-label="Go to a scene"]')!;
  const on = (): string | null | undefined => dom.document.activeElement?.textContent;
  await act(async () => button.focus());
  await click(button);
  await act(async () => app.m.all<HTMLElement>('.pu-scenes__key')[5]!.focus());
  app.set(act$(4, 6));
  assert.equal(on(), '6', 'its act begins elsewhere: the keys stand anew');
  app.change({ scenes: FILM.slice(0, 4) });
  assert.equal(on(), '4');
  app.change({ scenes: [] });
  assert.equal(on(), 'No scenes yet');
  app.change({ scenes: FILM.slice(0, 2) });
  assert.equal(on(), '2');
  // Gone elsewhere by itself, it is not brought back.
  const title = app.m.find<HTMLElement>('[role="dialog"]')!;
  await act(async () => title.focus());
  app.change({ scenes: [] });
  assert.ok(dom.document.activeElement === title);
  await act(async () => key(title, 'keydown', 'Escape'));
  assert.equal(app.m.all('[role="dialog"]').length, 0);
  assert.ok(button.isConnected && dom.document.activeElement === button, 'the same button all along');
});

test('a hold of a finger is the same menu, as a sheet’s lines under the touch density', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-2', wrap: (view) => h('div', { 'data-density': 'touch' }, view), alone: true });
    act(() => pointer(app.tile(7), 'pointerdown', app.at(7).middle, { pointerType: 'touch', pointerId: 5 }));
    await tick(460);
    act(() => pointer(app.scroller, 'pointerup', app.at(7).middle, { pointerType: 'touch', pointerId: 5 }));
    assert.deepEqual([...dom.document.querySelectorAll('.pu-sheetmenu__word')].map((el) => el.textContent), ['Open', 'Change length…']);
  }));
