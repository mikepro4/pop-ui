// What is typed and not kept yet, and a press on the film (typing.ts): scenes, their ends, the ruler and the map act
// before any click. The text is kept first, once, and drawn, so each begins from the film as it then is, and the scene
// that was pressed is the one it acts on, wherever it stands by then. What acts on nothing leaves the text as it is.
// (This DOM moves no focus by itself: the field has the keyboard all along, as where a page holds it or under a finger.)
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { openFilm, withTimers, type FilmApp, type FilmOptions } from './scenes.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { FILM } from './film.test-helper.ts';
import { Minimap } from './minimap.ts';
import type { Scene } from './scene-places.ts';
import { TextField } from './text-field.ts';
import { ValueRow } from './value-row.ts';

afterEach(cleanup);

type Kind = 'mouse' | 'pen' | 'touch';

/** Four scenes of 9.7, 27.87, 7.8 and 3.15 s in 736 px. */
const WIDE = FILM.slice(35, 39);
const near = (a: number, b: number, by = 0.5): void => assert.ok(Math.abs(a - b) <= by, `${a} for ${b}`);
const map = (): HTMLElement => dom.document.querySelector<HTMLElement>('.pu-minimap')!;
const ruler = (app: FilmApp): HTMLElement => app.m.find('.pu-scenes__ruler')!;
const menus = (): number => dom.document.querySelectorAll('[role="menu"]').length;

/** A film with its map, each scene 100 px or more: about seven in view. */
const mapped = (options: FilmOptions = {}): FilmApp => openFilm({ open: 'scene-2', ...options, view: { least: 100, children: h(Minimap), ...options.view } });

// ------------------------------------------------------------------------------------------- kept once, and first

/** Letters typed somewhere on the page: what tells the application of them, "text", is heard once they are kept. */
const FIELDS: Record<string, (app: FilmApp, heard: () => void) => Promise<HTMLInputElement>> = {
  async 'a text elsewhere on the page'(_app, heard) {
    const { host } = mount(h(TextField, { label: 'Note', defaultValue: 'Title', onCommit: heard, onCancel: heard }));
    const field = host.querySelector('input')! as unknown as HTMLInputElement;
    act(() => field.focus());
    await typeInto(field, 'Titles');
    return field;
  },
  async 'a scene’s name'(app, heard) {
    app.set({ onRename: heard });
    await act(async () => app.strip.focus());
    await app.key('F2');
    const field = dom.document.querySelector<HTMLInputElement>('[role="dialog"] input')!;
    await typeInto(field, 'Another name');
    return field;
  },
};

type Press = { by: readonly Kind[]; act(app: FilmApp, by: { pointerType: Kind }, tick: (ms: number) => Promise<void>): Promise<void>; tells: RegExp };
const PRESSES: Record<string, Press> = {
  'a scene pressed': { by: ['mouse', 'pen'], act: (app, by) => app.press(5, by), tells: /^open scene-5$/ },
  'scenes chosen with ⇧': { by: ['mouse'], act: (app, by) => app.press(5, { ...by, shiftKey: true }), tells: /^chosen scene-2 scene-3 scene-4 scene-5$/ },
  'a scene carried': { by: ['mouse', 'pen'], act: (app, by) => app.drag(app.tile(5), [app.at(5).middle, app.at(5).middle + 60, app.at(5).middle + 130], by), tells: /^order / },
  'an end of a scene pulled': { by: ['mouse', 'pen'], act: (app, by) => app.drag(app.grip(5), [app.at(5).to - 2, app.at(5).to + 20, app.at(5).to + 60], by), tells: /^length scene-5 .* input$/ },
  'an end of a scene pressed': { by: ['mouse'], act: (app, by) => app.drag(app.grip(5), [app.at(5).to - 2], by), tells: /^open scene-5$/ },
  'the ruler dragged': { by: ['mouse', 'pen', 'touch'], act: (app, by) => app.drag(ruler(app), [300, 340, 380], by), tells: /^film .* input$/ },
  'the ruler pressed': { by: ['mouse', 'touch'], act: (app, by) => app.drag(ruler(app), [300], by), tells: /^time .* scrub$/ },
  'a scene tapped': { by: ['touch'], act: (app, by) => app.press(5, by), tells: /^open scene-5$/ },
  'a finger along the strip': { by: ['touch'], act: (app, by) => app.drag(app.tile(5), [app.at(5).middle, app.at(5).middle + 60, app.at(5).middle + 130], by), tells: /^film .* input$/ },
  'a scene held, and carried': {
    by: ['touch'],
    async act(app, by, tick) {
      const { middle } = app.at(5);
      await app.down(app.tile(5), middle, by);
      await tick(450);
      await app.move(middle + 60, middle + 130);
      await app.up(middle + 130);
    },
    tells: /^order /,
  },
  'the map, by a finger': { by: ['touch'], act: (_app, by) => onMap([400, 500], by), tells: /^film .* input$/ },
};
/** A press on the map, moves along it, and the release. */
async function onMap([first, ...rest]: readonly number[], by: { pointerType: Kind }, letGo = true): Promise<void> {
  await act(async () => pointer(map(), 'pointerdown', first!, by));
  for (const x of rest) {
    await act(async () => {
      pointer(dom, 'pointermove', x, by);
      await new Promise((done) => dom.requestAnimationFrame(() => done(undefined)));
    });
  }
  if (letGo) await act(async () => pointer(dom, 'pointerup', rest.at(-1) ?? first!, by));
}

for (const [where, typed] of Object.entries(FIELDS))
  for (const [what, { by, act: press, tells }] of Object.entries(PRESSES))
    test(`${where} typed, then ${what}: the text is kept once, before anything is told`, () =>
      withTimers(async (tick) => {
        for (const pointerType of by) {
          const app = mapped();
          const field = await typed(app, () => void app.told.push('text'));
          app.told.length = 0;
          await press(app, { pointerType }, tick);
          await tick(400);
          assert.deepEqual([app.told[0], app.told.filter((words) => words === 'text').length], ['text', 1], `${pointerType}: ${app.told.join(', ')}`);
          assert.ok(app.told.some((words) => tells.test(words)), `${pointerType}: ${app.told.join(', ')}`);
          if (field.isConnected) assert.ok(dom.document.activeElement === field, 'the field goes on with the keyboard');
          cleanup();
        }
      }));

for (const [where, typed] of Object.entries(FIELDS))
  test(`${where} typed, then the map pressed: the text is kept once, before the view goes anywhere`, async () => {
    const app = mapped();
    const stood: number[] = [];
    await typed(app, () => void stood.push(app.scroller.scrollLeft));
    await onMap([500, 520], { pointerType: 'mouse' });
    assert.deepEqual(stood, [0]);
    assert.ok(app.scroller.scrollLeft > 1000, `${app.scroller.scrollLeft}`);
    assert.deepEqual(app.told, []);
  });

test('a text typed, then a scene held where it is: the text is kept as the hold is reached, and the menu opens', () =>
  withTimers(async (tick) => {
    const app = mapped();
    await FIELDS['a text elsewhere on the page']!(app, () => void app.told.push('text'));
    const { middle } = app.at(5);
    await app.down(app.tile(5), middle, { pointerType: 'touch' });
    await tick(449);
    assert.deepEqual(app.told, []);
    await tick(1);
    assert.deepEqual([app.told, app.having('data-lifted')], [['text'], ['scene-5']]);
    await app.up(middle);
    assert.deepEqual([app.told, menus()], [['text'], 1]);
  }));

test('letters typed while a mouse holds an end that has not moved are kept before the press is told', async () => {
  const app = mapped();
  const { to } = app.at(5);
  await app.down(app.grip(5), to - 2);
  await FIELDS['a text elsewhere on the page']!(app, () => void app.told.push('text'));
  await app.up(to - 2);
  assert.deepEqual(app.told, ['text', 'open scene-5']);
});

test('a map with the whole in view moves nothing: a press on it leaves the text to the end of the press', async () => {
  for (const pointerType of ['mouse', 'touch'] as const) {
    const heard: string[] = [];
    mount(h(Minimap, { length: 60, spans: [{ id: 'a', from: 0, to: 60 }], onView: () => void heard.push('view') }));
    await FIELDS['a text elsewhere on the page']!({} as FilmApp, () => void heard.push('text'));
    await onMap([400], { pointerType }, false);
    assert.deepEqual(heard, [], pointerType);
    // A mouse's press ends as any other; a finger's may still be a scroll.
    await act(async () => pointer(dom, 'pointerup', 400, { pointerType }));
    assert.deepEqual(heard, pointerType === 'mouse' ? ['text'] : [], pointerType);
    cleanup();
  }
});

// -------------------------------------------------------------------------------------------- typed for this film

/** A number of the application's own beside the film, typed over and not kept yet: what it changes is changed as it is kept. */
async function typeNumber(value: number, text: string, kept: (value: number) => void): Promise<void> {
  const { host } = mount(h(ValueRow, { label: 'Number', value, resetValue: value, min: 0, max: 999, step: 0.01, onCommit: ({ value: n }: { value: number }) => kept(n) }));
  const field = host.querySelector('.pu-value__input')! as unknown as HTMLInputElement;
  act(() => field.focus());
  await typeInto(field, text);
}
const lasting = (scenes: readonly Scene[], id: string, seconds: number): readonly Scene[] => scenes.map((scene) => (scene.id === id ? { ...scene, seconds } : scene));

test('a length typed for one scene, then another pressed: it is the one that opens, wherever it stands by then', async () => {
  for (const pointerType of ['mouse', 'pen', 'touch'] as const) {
    const app = openFilm({ scenes: WIDE, open: 'scene-36' });
    await typeNumber(9.7, '90', (seconds) => app.change({ scenes: lasting(app.film(), 'scene-36', seconds) }));
    const { middle } = app.at(3);
    await app.press(3, { pointerType });
    assert.ok(app.at(3).from > middle, 'what was under the pointer is another scene now');
    // Under a finger with the moment that was under it, in the middle of the scene.
    assert.deepEqual(app.told, pointerType === 'touch' ? ['open scene-38', 'time 3.9 scrub'] : ['open scene-38'], pointerType);
    cleanup();
  }
});

test('a scene made too short for the moment under the finger: a tap goes to its last frame, not into the next', async () => {
  const app = openFilm({ scenes: WIDE, open: 'scene-36' });
  await typeNumber(7.8, '2', (seconds) => app.change({ scenes: lasting(app.film(), 'scene-38', seconds) }));
  await app.press(3, { pointerType: 'touch' });
  assert.deepEqual(app.told, ['open scene-38', 'time 1.967 scrub']);
});

test('a length typed, then the end of the same scene pulled: it is pulled from what was typed, by as far as the hand went', async () => {
  const app = openFilm({ scenes: WIDE, open: 'scene-37' });
  await typeNumber(9.7, '20', (seconds) => app.change({ scenes: lasting(app.film(), 'scene-36', seconds) }));
  const { to } = app.at(1);
  await app.down(app.grip(1), to - 2);
  await app.move(to + 10, to + 38);
  // 58.82 s in 736 px.
  near(parseFloat(app.told.at(-1)!.split(' ')[2]!), 20 + (40 * 58.82) / 736, 0.04);
  await app.up(to + 38);
  assert.match(app.told.at(-1)!, /^length scene-36 20 to 23\.2/);
});

test('a store that has what was typed only once the hand is down: the end is pulled from what it is by then, by as far as the hand went', async () => {
  for (const [id, was, typed] of [['scene-37', 27.87, '20'], ['scene-38', 7.8, '5']] as const) {
    const app = openFilm({ scenes: WIDE, open: 'scene-39' });
    await act(async () => app.m.find<HTMLElement>('[aria-label="Zoom in"]')!.click());
    await app.scrolled(parseFloat(app.m.find('.pu-scenes__sheet')!.style.width) - 760);
    const { scrollLeft } = app.scroller;
    let store = (): void => {};
    await typeNumber(was, typed, (seconds) => (store = () => app.change({ scenes: lasting(app.film(), id, seconds) })));
    // The last scene's start, which is the end of the one before it.
    const { from } = app.at(4);
    await app.down(app.grip(4, 'start'), from + 2);
    store();
    assert.ok(app.scroller.scrollLeft < scrollLeft - 40, 'the film is shorter, and the view goes back with its end');
    const { from: stands } = app.at(4);
    await app.move(from - 28);
    near(app.at(4).from, stands - 30, 0.5);
    await app.up(from - 28);
    assert.match(app.told.at(-1)!, id === 'scene-38' ? /^length scene-38 5 to / : /^length scene-38 7\.8 to /);
    cleanup();
  }
});

test('scenes put in another order as the text is kept: the scene pressed is the one carried, by as far as the hand went', async () => {
  const app = openFilm({ scenes: WIDE, open: 'scene-36' });
  // The last scene goes to the front.
  await typeNumber(4, '1', () => app.change({ scenes: [app.film()[3]!, ...app.film().slice(0, 3)] }));
  const { from } = app.at(4);
  await app.down(app.tile(4), from + 5);
  assert.deepEqual([app.told, app.at(1).from], [['open scene-39'], 12]);
  // Its middle past the middle of the scene of 9.7 s now after it.
  await app.move(from + 45, from + 5 + 110);
  assert.deepEqual(app.having('data-lifted'), ['scene-39']);
  near(parseFloat(app.tile(1).style.translate), 110, 0.01);
  await app.up(from + 5 + 110);
  assert.equal(app.told.at(-1), 'order scene-36 scene-39 scene-37 scene-38');
});

test('a scene that goes as the text is kept: a press on it does nothing, and holds nothing', async () => {
  for (const pointerType of ['mouse', 'touch'] as const) {
    const app = openFilm({ scenes: WIDE, open: 'scene-36' });
    await typeNumber(4, '2', (count) => app.change({ scenes: app.film().slice(0, count) }));
    const { middle } = app.at(3);
    await app.press(3, { pointerType });
    assert.equal(app.film().length, 2);
    assert.deepEqual(app.told, [], pointerType);
    await app.move(middle - 100, middle - 200);
    assert.deepEqual([app.told, app.having('data-lifted')], [[], []], pointerType);
    cleanup();
  }
});

test('the start of a scene that comes first as the text is kept is no end: it is a press on the scene', async () => {
  const app = openFilm({ scenes: WIDE, open: 'scene-36' });
  await typeNumber(4, '1', () => app.change({ scenes: [app.film()[2]!, app.film()[0]!, app.film()[1]!, app.film()[3]!] }));
  const { from } = app.at(3);
  await app.drag(app.grip(3, 'start'), [from + 2, from + 30, from + 60]);
  assert.deepEqual(app.told.filter((words) => words.startsWith('length')), []);
  assert.equal(app.told[0], 'open scene-38');
});

test('the strip goes as the text is kept: nothing is told of a press on it, and no drag begins', async () => {
  for (const [on, pointerType] of [['tile', 'mouse'], ['tile', 'touch'], ['ruler', 'mouse']] as const) {
    const app = openFilm({ scenes: WIDE, open: 'scene-36' });
    await typeNumber(4, '1', () => app.setTimeline({ folded: true }));
    const { middle } = app.at(3);
    await app.down(on === 'tile' ? app.tile(3) : ruler(app), middle, { pointerType });
    await app.move(middle + 30, middle + 60);
    await app.up(middle + 60);
    assert.deepEqual([app.told, app.m.all('.pu-scenes').length], [[], 0], `${on}, ${pointerType}`);
    cleanup();
  }
});

test('a moment typed, then the ruler taken and given up: the moment is the one that was typed', async () => {
  for (const pointerType of ['mouse', 'touch'] as const) {
    const app = openFilm({ scenes: WIDE, alone: true, time: 2 });
    await typeNumber(2, '20', (time) => app.change({ time }));
    await app.down(ruler(app), 600, { pointerType });
    await app.move(640);
    assert.notEqual(app.flag(), '20.00');
    await app.key('Escape');
    assert.equal(app.flag(), '20.00', pointerType);
    assert.equal(app.told.at(-1), 'film 20 input', pointerType);
    cleanup();
  }
});

test('a length typed that brings the whole into view, then the map pressed: there is nowhere to go, and nothing is told', async () => {
  const views: number[] = [];
  const drawn = (length: number): Parameters<typeof mount>[0] => h(Minimap, { length, view: { from: 0, to: Math.min(20, length) }, onView: (from) => void views.push(from) });
  const m = mount(drawn(60));
  await typeNumber(60, '20', (length) => m.render(drawn(length)));
  await onMap([500, 600], { pointerType: 'mouse' });
  assert.deepEqual([views, map().getAttribute('aria-disabled')], [[], 'true']);
});
