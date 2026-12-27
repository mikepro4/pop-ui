// The whole film on one strip: what is drawn of 45 scenes, what opens one and what chooses several, how the moment
// crosses them, an act that fills the view, how ready each picture is and which are asked for, the strip folded, alone,
// on a server, and films of no scene, one, three hundred, of a frame and of ten minutes.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { hiding, openFilm, withTimers } from './scenes.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { createClock } from '../time/clock.ts';
import { HOLD_MOST, HoldCommits } from './commit-hold.ts';
import { ACTS, FILM, FILM_SECONDS, HARD_NAMES, layersOf, longFilm } from './film.test-helper.ts';
import { lengthWords, whenWords } from './film-words.ts';
import { LiveLimit } from './live-limit.ts';
import { Minimap } from './minimap.ts';
import { ScenesView } from './scenes-view.ts';
import type { Scene } from './scene-places.ts';
import { Timeline } from './timeline.ts';

afterEach(cleanup);

const near = (a: number, b: number, by = 0.5): void => assert.ok(Math.abs(a - b) <= by, `${a} for ${b}`);

// ------------------------------------------------------------------------------------------------- what is drawn

test('45 scenes: every one a target of its own at least 24 px wide, in the film’s order, together as wide as the strip', () => {
  const app = openFilm({ view: { acts: ACTS } });
  const tiles = [...app.strip.querySelectorAll<HTMLElement>('[role="option"]')];
  assert.ok(tiles.length > 30, `${tiles.length} drawn`);
  let edge = 12;
  for (const [i, el] of tiles.entries()) {
    const { from, to } = app.at(i + 1);
    assert.ok(Math.abs(from - edge) < 1e-3, `scene ${i + 1} begins where the one before ends`);
    assert.ok(to - from >= 24 - 1e-6);
    assert.equal(el.getAttribute('aria-posinset'), String(i + 1));
    edge = to;
  }
});

test('a scene is an option with its number, its name and its length; the open one is current; the keys are on it', () => {
  const app = openFilm({ open: 'scene-7', view: { acts: ACTS } });
  assert.deepEqual(['role', 'aria-orientation', 'aria-multiselectable', 'aria-label', 'tabindex'].map((name) => app.strip.getAttribute(name)), ['listbox', 'horizontal', 'true', 'Scenes', '0']);
  const tile = app.tile(7);
  assert.equal(tile.getAttribute('aria-label'), 'Scene 7, The keeper wakes, 4.1 seconds');
  assert.deepEqual(['aria-setsize', 'aria-posinset', 'aria-current', 'aria-selected'].map((name) => tile.getAttribute(name)), ['45', '7', 'true', 'false']);
  assert.equal(app.strip.getAttribute('aria-activedescendant'), tile.id);
  assert.deepEqual(app.having('data-open'), ['scene-7']);
  assert.equal(app.strip.querySelectorAll('[tabindex]').length, 0, 'one tab stop');
  assert.equal(app.m.find('.pu-scenes__corner')!.textContent, '45 scenes3:03');
  assert.equal(app.m.all('[role="toolbar"] [aria-label="The keeper, 9 scenes, 35 seconds"]').length, 2, 'a bracket, and a chip under a finger');
});

test('a wide scene has its name and its length on it, a narrow one its number; what is drawn wider than it lasts says so', () => {
  const app = openFilm({ scenes: FILM.slice(35, 39) });
  // The children visit 9.7 s, How a lens bends light 27.87 s, Drawing the coast 7.8 s, A new keeper 3.15 s in 736 px.
  near(app.at(2).to - app.at(2).from, (27.87 / 48.52) * 736, 0.01);
  assert.deepEqual([app.having('data-timed'), app.having('data-narrow'), app.having('data-widened')], [['scene-36', 'scene-37', 'scene-38'], ['scene-39'], []]);
  assert.equal(app.tile(1).querySelector('.pu-scenes__length')!.textContent, '9.7 s');
  const long = openFilm();
  assert.deepEqual([...long.strip.querySelectorAll('[role="option"]:not([data-widened])')].map((el) => el.getAttribute('data-pu-scene')), ['scene-37'], 'too many for the view: all at their least, which the longest just reaches');
  assert.equal(long.tile(1).getAttribute('aria-description'), 'Drawn wider than it lasts');
});

test('films of one scene, of three hundred, of a frame and of ten minutes, of no length, and of none', async () => {
  const one = openFilm({ scenes: FILM.slice(2, 3), view: { onAdd: () => {} } });
  near(one.at(1).to - one.at(1).from, 736, 0.01);
  assert.equal(one.m.all('.pu-scenes__search').length, 0, 'nothing to find in it');
  cleanup();

  const many = openFilm({ scenes: longFilm(300), open: 'scene-290' });
  assert.ok(many.strip.querySelectorAll('[role="option"]').length < 80, 'only what is near the view is drawn');
  const { from, to } = many.at(290);
  assert.ok(from >= 0 && to <= 760, 'the open scene is in view');
  await many.scrolled(0);
  assert.ok(many.strip.querySelector('[aria-posinset="1"]') !== null);
  assert.ok(many.strip.querySelector(`#${many.strip.getAttribute('aria-activedescendant')!.replaceAll(':', '\\:').replaceAll('«', '\\«').replaceAll('»', '\\»')}`) !== null, 'the one the keys are on is there however far the view goes');
  cleanup();

  const uneven = openFilm({ scenes: [{ id: 'a', name: 'A frame', seconds: 1 / 30 }, { id: 'b', name: 'Ten minutes', seconds: 600 }, { id: 'c', name: 'A frame', seconds: 1 / 30 }] });
  assert.deepEqual([1, 3].map((n) => Math.round(uneven.at(n).to - uneven.at(n).from)), [24, 24]);
  near(uneven.at(3).to, 748, 0.01);
  cleanup();

  const still = openFilm({ scenes: ['a', 'b', 'c'].map((id) => ({ id, name: '', seconds: 0 })) });
  near(still.at(2).to - still.at(2).from, 736 / 3, 0.01);
  assert.equal(still.tile(2).getAttribute('aria-label'), 'Scene 2, 0 seconds');
  await still.press(3);
  assert.deepEqual(still.told, ['open c']);
  cleanup();

  const none = openFilm({ scenes: [], view: { acts: ACTS, children: h(Minimap), onAdd: (after) => void added.push(after) } });
  const added: string[] = [];
  assert.equal(none.m.find('.pu-scenes__empty')!.textContent, 'No scenes yet');
  assert.equal(none.m.find('.pu-scenes__playhead')!.hidden, true);
  for (const name of ['ArrowRight', 'End', 'Enter', 'Delete', 'F10']) await act(async () => void none.key(name));
  await none.drag(none.m.find('.pu-scenes__ruler')!, [100, 200]);
  assert.deepEqual(none.told, []);
  await act(async () => none.m.find<HTMLElement>('[aria-label="Add a scene"]')!.click());
  assert.deepEqual(added, ['']);
});

test('names in every script stand on their tiles as they are written, each in its own direction', () => {
  const app = openFilm({ scenes: HARD_NAMES.map((name, i) => ({ id: `n${i}`, name, seconds: 6 })) });
  HARD_NAMES.forEach((name, i) => {
    const drawn = app.tile(i + 1).querySelector<HTMLElement>('.pu-scenes__name')!;
    assert.equal(drawn.textContent, name);
    assert.equal(drawn.getAttribute('dir'), 'auto');
  });
});

// -------------------------------------------------------------------------------------------- opened and chosen

test('a press opens a scene, once and as it goes down, says its number and name, and moves nothing', async () => {
  const app = openFilm({ open: 'scene-7' });
  const { middle } = app.at(20);
  await app.down(app.tile(20), middle);
  assert.deepEqual(app.told, ['open scene-20']);
  assert.equal(app.said(), 'Scene 20, Lightning, 0.35 seconds');
  await app.up(middle);
  assert.deepEqual(app.told, ['open scene-20'], 'one press, one word');
  assert.deepEqual(app.having('data-open'), ['scene-20']);
  assert.equal(app.scroller.scrollLeft, 0);
  await app.press(20);
  assert.deepEqual(app.told, ['open scene-20', 'time 0.167 scrub'], 'the open one is open: pressed again, it is the moment under the pointer, on a frame');
  cleanup();
  // An application that loads a scene first, or asks before it leaves one: asked once by a press, and by one on an end.
  const slow = openFilm({ open: 'scene-7', refuses: true });
  await slow.press(20);
  assert.deepEqual(slow.told, ['open scene-20']);
  await slow.drag(slow.grip(24), [slow.at(24).to - 2]);
  assert.deepEqual(slow.told, ['open scene-20', 'open scene-24']);
});

test('⌘ and a press choose beside the open scene, ⇧ the run up to it; the side says how many and how long; neither opens', async () => {
  const app = openFilm({ open: 'scene-7' });
  await app.press(9, { metaKey: true });
  assert.deepEqual(app.told, ['chosen scene-7 scene-9']);
  assert.equal(app.m.find('.pu-scenes__chosen')!.textContent, '2 scenes · 4.95 s');
  assert.equal(app.said(), '2 scenes, 4.95 seconds');
  await app.press(12, { shiftKey: true });
  assert.equal(app.told.at(-1), 'chosen scene-9 scene-10 scene-11 scene-12', 'from the last one chosen');
  assert.deepEqual(app.having('aria-selected="true"'), ['scene-9', 'scene-10', 'scene-11', 'scene-12']);
  await app.press(10, { ctrlKey: true });
  assert.equal(app.told.at(-1), 'chosen scene-9 scene-11 scene-12');
  assert.deepEqual(app.told.filter((words) => words.startsWith('open')), []);
  // Any other press lets them go, and opens.
  await app.press(11);
  assert.deepEqual(app.told.slice(-2), ['open scene-11', 'chosen'], 'one of them, which a drag might have carried with it: the others on the release');
  assert.equal(app.m.all('.pu-scenes__chosen').length, 0);
});

test('chosen by the application: drawn so, and only what is asked for changes it', async () => {
  const app = openFilm({ open: 'scene-2', view: { selected: ['scene-3', 'scene-2', 'gone'] } });
  assert.deepEqual(app.having('data-chosen'), ['scene-2', 'scene-3']);
  await app.press(4, { metaKey: true });
  assert.deepEqual(app.told, ['chosen scene-2 scene-3 scene-4']);
  assert.deepEqual(app.having('data-chosen'), ['scene-2', 'scene-3'], 'until it is given');
  app.set({ selected: ['scene-2', 'scene-3', 'scene-4'] });
  assert.equal(app.having('data-chosen').length, 3);
});

test('⌃ and a press on a Mac, or an iPad, is its right click: it neither opens nor chooses; what the page says of the system is believed first', async () => {
  const was = Object.getOwnPropertyDescriptor(dom.navigator, 'platform');
  const on = (platform: string, os = ''): void => {
    Object.defineProperty(dom.navigator, 'platform', { configurable: true, value: platform });
    dom.document.documentElement.toggleAttribute('data-os', os !== '');
    if (os) dom.document.documentElement.setAttribute('data-os', os);
  };
  try {
    const app = openFilm();
    for (const [platform, os] of [['MacIntel'], ['iPad'], ['Win32', 'mac']] as const) {
      on(platform, os);
      await app.press(5, { ctrlKey: true });
      await app.press(5, { button: 2 });
      assert.deepEqual(app.told, [], `${platform} ${os}`);
    }
    on('MacIntel', 'windows');
    await app.press(5, { ctrlKey: true });
    assert.equal(app.told.length, 1, 'there ⌃ and a press choose one more');
    assert.match(app.told[0]!, /^chosen /);
  } finally {
    dom.document.documentElement.removeAttribute('data-os');
    if (was) Object.defineProperty(dom.navigator, 'platform', was);
    else delete (dom.navigator as unknown as Record<string, unknown>).platform;
  }
});

// ----------------------------------------------------------------------------------------------------- the moment

const ruler = (app: ReturnType<typeof openFilm>): HTMLElement => app.m.find('.pu-scenes__ruler')!;

test('a scrub crosses the scenes: the scene it stops in is opened first, then the moment in it is told, on a frame', async () => {
  const app = openFilm({ open: 'scene-2' });
  const { from, middle } = app.at(7);
  await app.down(ruler(app), app.at(2).middle);
  assert.equal(app.told.length, 1, 'the press itself is a moment');
  await app.move(app.at(4).middle, from + 5);
  assert.ok(app.told.every((words) => /^film [\d.]+ input$/.test(words)), 'only the live moment while the hand moves');
  assert.deepEqual(app.having('data-open'), ['scene-2']);
  assert.match(app.flag(), /^16\.\d\d$/, 'and the flag has it through every scene’s own scale');
  app.told.length = 0;
  await app.move(middle);
  await app.up(middle);
  assert.equal(app.told.length, 3);
  assert.deepEqual(app.told.slice(1), ['open scene-7', `time ${Math.round((Math.round(2.05 * 30) / 30) * 1000) / 1000} scrub`]);
  assert.equal(app.said(), 'Scene 7, The keeper wakes, 4.1 seconds');
});

test('the Timeline hears a scrub only while it is in the scene whose moment it keeps', async () => {
  const heard: number[] = [];
  const app = openFilm({ scenes: FILM.slice(35, 39), open: 'scene-37', timeline: { onTimeInput: (t) => void heard.push(t) } });
  const pps = 736 / 48.52;
  const { from } = app.at(2);
  await app.down(ruler(app), from + 30);
  await app.move(from + 45);
  assert.equal(heard.length, 2);
  near(heard[1]!, 45 / pps, 0.001);
  await app.move(app.at(3).middle, app.at(1).middle);
  assert.equal(heard.length, 2, 'in the scenes beside it only your own `onTimeInput` is told');
  assert.equal(app.told.filter((words) => words.startsWith('film')).length, 4);
  await app.move(from + 60);
  near(heard[2]!, 60 / pps, 0.001);
  await app.key('Escape');
});

test('Esc in a scrub puts the moment back where it was, and nothing is told but that', async () => {
  const app = openFilm({ open: 'scene-7', time: 1 });
  assert.equal(app.flag(), '16.75');
  await app.down(ruler(app), 100);
  await app.move(300, 500);
  await app.key('Escape');
  assert.equal(app.flag(), '16.75');
  app.told.length = 0;
  await app.move(200);
  await app.up(200);
  assert.deepEqual(app.told, [], 'and what has ended hears nothing more');
});

test('a scrub put back after the application has opened another scene: the moment is where the application has it', async () => {
  for (const alone of [false, true]) {
    const heard: number[] = [];
    const app = openFilm({ open: 'scene-7', time: alone ? 16.25 : 0.5, alone, timeline: { onTimeInput: (t) => void heard.push(t) } });
    assert.equal(app.flag(), '16.25');
    await app.down(ruler(app), app.at(7).middle);
    await app.move(app.at(10).middle, app.at(12).middle);
    app.change({ open: 'scene-3', time: alone ? 4 : 0.3 });
    await app.move(app.at(14).middle);
    await app.key('Escape');
    assert.equal(app.flag(), '4.00', alone ? 'alone' : 'in a Timeline');
    if (!alone) assert.equal(heard.at(-1), 0.3, 'the Timeline’s own moment with it');
    await app.up(app.at(14).middle);
    assert.deepEqual(app.told.filter((said) => !said.startsWith('film')), []);
    cleanup();
  }
});

test('a store that opens a scene late: until it does the playhead stays where it was put, and a step goes on from there', async () => {
  await withTimers(async () => {
    for (const alone of [false, true]) {
      const what = alone ? 'alone' : 'in a Timeline';
      const asked: string[] = [];
      let told = 0;
      const app = openFilm({ open: 'scene-7', time: alone ? 16.25 : 0.5, alone, view: { onOpen: (id) => void asked.push(id), ...(alone ? { onTime: (seconds) => void (told = seconds) } : {}) } });
      // Two frames before the end of the ninth.
      const by = app.at(9).to - 2;
      await app.down(ruler(app), app.at(7).middle);
      await app.move(by);
      const under = Number(app.flag());
      await app.up(by);
      near(Number(app.flag()), under, 1 / 30);
      near(Number(ruler(app).getAttribute('aria-valuenow')), under, 1 / 30);
      assert.deepEqual([asked, app.having('data-open')], [['scene-9'], ['scene-7']], what);
      // Four frames on, over the cut: from where the playhead is, not from the scene that is still open.
      await act(async () => ruler(app).focus());
      for (let i = 0; i < 4; i += 1) await app.key('ArrowRight');
      assert.deepEqual([...new Set(asked)], ['scene-9', 'scene-10'], what);
      const put = app.flag();
      app.change({ open: 'scene-10', ...(alone ? { time: told } : {}) });
      assert.equal(app.flag(), put, `${what}: opened, it has not moved`);
      // Answered, that moment is the application's: gone back, it is of the scene that is open.
      app.change({ open: 'scene-7', ...(alone ? { time: 16 } : {}) });
      assert.match(app.flag(), /^1[56]\.\d\d$/, what);
      cleanup();
    }
  });
});

test('over a cut and back before the store has answered: the scene left is asked for again, and no other', async () => {
  await withTimers(async () => {
    const asked: string[] = [];
    const app = openFilm({ open: 'scene-7', time: 4.1, view: { onOpen: (id) => void asked.push(id) } });
    await act(async () => ruler(app).focus());
    const last = app.flag();
    for (const name of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']) await app.key(name);
    assert.deepEqual(asked, ['scene-8', 'scene-7'], 'each once');
    near(Number(app.flag()), Number(last), 1.5 / 30);
    app.change({ open: 'scene-8' });
    app.change({ open: 'scene-7' });
    near(Number(app.flag()), Number(last), 1.5 / 30);
  });
});

test('a scene asked for that the application does not open: once it opens another, or has another moment, the playhead is there', async () => {
  for (const to of [{ open: 'scene-3', time: 0 }, { time: 0.6 }]) {
    await withTimers(async () => {
      const app = openFilm({ open: 'scene-7', time: 0.5, view: { onOpen: () => {} } });
      await app.drag(ruler(app), [app.at(7).middle, app.at(20).middle]);
      app.change(to);
      assert.equal(app.flag(), to.open ? '3.70' : '16.35');
    });
  }
});

test('one that never opens it is waited for as long as for a commit, and no longer: then the playhead is where the application has it', async () => {
  for (const ms of [HOLD_MOST, 1500]) {
    await withTimers(async (tick) => {
      // It takes the moment, and leaves the scene that is open as it is.
      const app = openFilm({ open: 'scene-7', time: 0.5, view: { onOpen: () => {} }, wrap: (view) => (ms === HOLD_MOST ? view : h(HoldCommits, { ms }, view)) });
      await app.drag(ruler(app), [app.at(7).middle, app.at(13).middle]);
      const put = app.flag();
      near(Number(put), 42.3 + 1.675, 1 / 30);
      await tick(ms - 1);
      assert.equal(app.flag(), put, 'where it was put');
      await tick(1);
      near(Number(app.flag()), 15.75 + 1.675, 1 / 30);
      // Asked for again, it is told again.
      const asked: string[] = [];
      app.set({ onOpen: (id) => void asked.push(id) });
      await app.drag(ruler(app), [app.at(7).middle, app.at(13).middle]);
      assert.deepEqual(asked, ['scene-13']);
    });
  }
});

test('a scrub put back after the application has moved the moment in the same scene: it is where the application has it', async () => {
  const app = openFilm({ open: 'scene-7', time: 2 });
  await app.down(ruler(app), app.at(7).middle);
  await app.move(app.at(10).middle);
  app.change({ time: 0.5 });
  await app.move(app.at(12).middle);
  await app.key('Escape');
  assert.equal(app.flag(), '16.25');
  await app.up(app.at(12).middle);
  // And the next one is put back to where it began, as ever.
  await app.down(ruler(app), app.at(9).middle);
  await app.move(app.at(10).middle);
  await app.key('Escape');
  assert.equal(app.flag(), '16.25');
});

test('with a player, a scrub put back is where the player was, unless the application has said otherwise meanwhile', async () => {
  const clock = createClock({ length: 4.1, fps: 30 });
  const app = openFilm({ open: 'scene-7', timeline: { clock } });
  const tried = async (meanwhile: () => void = () => {}): Promise<string> => {
    await app.down(ruler(app), app.at(7).middle);
    await app.move(app.at(10).middle);
    meanwhile();
    await app.key('Escape');
    await app.up(app.at(10).middle);
    return app.flag();
  };
  clock.seek(2);
  assert.equal(await tried(), '17.75');
  assert.equal(await tried(() => app.change({ time: 0.5 })), '16.25');
  clock.seek(1.5);
  assert.equal(await tried(), '17.25');
  assert.equal(await tried(() => app.change({ open: 'scene-3' })), '4.20');
});

test('with no scene of the film open there is no moment: one tried and given up leaves none, one let go opens its scene', async () => {
  const app = openFilm({ open: 'gone' });
  const hidden = (): boolean[] => ['playhead', 'flag'].map((part) => app.m.find(`.pu-scenes__${part}`)!.hidden === true);
  assert.deepEqual(hidden(), [true, true]);
  assert.equal(ruler(app).getAttribute('aria-valuetext'), '45 scenes', 'there are scenes, and none of them is open');
  await app.down(ruler(app), 100);
  await app.move(300);
  assert.deepEqual(hidden(), [false, false]);
  await app.key('Escape');
  assert.deepEqual(hidden(), [true, true]);
  assert.deepEqual(app.told.filter((said) => !said.startsWith('film')), []);
  await app.up(300);
  await app.down(ruler(app), app.at(7).middle);
  await app.up(app.at(7).middle);
  assert.deepEqual(hidden(), [false, false]);
  assert.deepEqual(app.having('data-open'), ['scene-7']);
});

test('the moment is never past the end of its scene, on the flag and on the strip', () => {
  const app = openFilm({ open: 'scene-20', time: 9 });
  assert.equal(app.flag(), '1:07.80');
  near(parseFloat(app.m.find('.pu-scenes__playhead')!.style.translate), app.at(20).to, 0.01);
});

test('alone, a film cut short under its moment: the moment is the film’s end, in the last scene there is', () => {
  const app = openFilm({ scenes: longFilm(6), alone: true, time: 0 });
  const starts = [0];
  for (const { seconds } of app.film()) starts.push(starts.at(-1)! + seconds);
  app.change({ time: starts[5]! + 0.1 });
  const ruler$ = (): HTMLElement => ruler(app);
  assert.match(ruler$().getAttribute('aria-valuetext')!, /scene 6 of 6/i);
  app.change({ scenes: app.film().slice(0, 4) });
  assert.match(ruler$().getAttribute('aria-valuetext')!, /scene 4 of 4/i);
  assert.equal(app.flag(), whenWords(starts[4]!));
  near(parseFloat(app.m.find('.pu-scenes__playhead')!.style.translate), app.at(4).to, 0.01);
  app.change({ scenes: [] });
  assert.equal(app.m.find('.pu-scenes__playhead')!.hidden, true);
});

test('the film’s length is said as it is now, also where no scene stands elsewhere for it', () => {
  const app = openFilm({ scenes: longFilm(300) });
  const whole = (): string => app.m.find('.pu-scenes__whole')!.textContent!;
  const was = app.film().reduce((sum, { seconds }) => sum + seconds, 0);
  assert.equal(whole(), lengthWords(was, 's'));
  app.change({ scenes: app.film().map((scene, i) => (i === 9 ? { ...scene, seconds: scene.seconds + 1 } : scene)) });
  assert.equal(whole(), lengthWords(was + 1, 's'));
});

test('the player’s clock moves the playhead within the open scene, outside React', () => {
  let drawn = 0;
  const clock = createClock({ length: 4.1, fps: 30 });
  const app = openFilm({
    open: 'scene-7',
    timeline: { clock },
    wrap: (view) => {
      drawn += 1;
      return view;
    },
  });
  const was = drawn;
  clock.seek(2.05);
  near(parseFloat(app.m.find('.pu-scenes__playhead')!.style.translate), app.at(7).middle, 0.01);
  assert.equal(app.flag(), '17.80');
  assert.equal(drawn, was);
});

test('a film that plays on past a cut takes the view along; one that a hand has scrolled elsewhere stays under it', async () => {
  const real = performance.now;
  let now = 1000;
  performance.now = () => now;
  try {
    const clock = createClock({ length: 4.1, fps: 30 });
    const app = openFilm({ scenes: longFilm(300), open: 'scene-7', timeline: { clock } });
    for (let i = 0; i < 3; i += 1) await act(async () => app.m.find<HTMLElement>('[aria-label="Zoom in"]')!.click());
    const play = (): void => {
      for (const t of [1, 1.02, 1.04]) {
        now += 17;
        clock.seek(t);
      }
    };
    // The cut comes at the side of the view: the next scene is brought in.
    await app.scrolled(app.at(7).to + app.scroller.scrollLeft - 760);
    play();
    app.change({ open: 'scene-8', time: 0 });
    assert.ok(app.at(8).to <= 760, 'taken along');
    await app.scrolled(3000);
    play();
    app.change({ open: 'scene-9', time: 0 });
    assert.equal(app.scroller.scrollLeft, 3000, 'a hand looks at another part meanwhile');
    // Nothing plays: a scene opened from elsewhere is brought into view, as ever.
    now += 1000;
    app.change({ open: 'scene-10', time: 0 });
    assert.ok(app.at(10).from >= 0 && app.at(10).to <= 760);
  } finally {
    performance.now = real;
  }
});

test('the ruler is a slider of the film’s own time: a frame, ten, a second, both ends, through the cuts', async () => {
  const app = openFilm({ open: 'scene-1', time: 0 });
  const at = ruler(app);
  assert.deepEqual(['role', 'aria-label', 'aria-valuemax', 'aria-valuetext'].map((name) => at.getAttribute(name)), ['slider', 'Time in the film', String(FILM_SECONDS), '0.00, scene 1 of 45, Black screen']);
  await act(async () => at.focus());
  await app.key('ArrowRight');
  assert.deepEqual(app.told, ['time 0.033 step']);
  await app.key('ArrowRight', { shiftKey: true });
  await app.key('ArrowRight', { shiftKey: true });
  assert.deepEqual(app.told.slice(1), ['time 0.367 step', 'open scene-2', 'time 0.2 step'], '21 frames on: 15 of the first scene, 6 of the second');
  await app.key('End');
  assert.deepEqual(app.told.slice(-2), ['open scene-45', 'time 5.35 jump']);
  await app.key('Home');
  assert.deepEqual(app.told.slice(-2), ['open scene-1', 'time 0 jump']);
  // With ⌘, ⌃ or ⌥ an arrow is not the ruler's: it goes on to the page.
  app.told.length = 0;
  const past: boolean[] = [];
  const page = (event: Event): void => void past.push(event.defaultPrevented);
  dom.addEventListener('keydown', page);
  for (const held of ['metaKey', 'ctrlKey', 'altKey']) await app.key('ArrowRight', { [held]: true });
  dom.removeEventListener('keydown', page);
  assert.deepEqual([app.told, past], [[], [false, false, false]]);
});

// --------------------------------------------------------------------------------------------------------- acts

test('an act pressed fills the view with its scenes, its first at the start; it opens nothing and is no step of history', async () => {
  const app = openFilm({ open: 'scene-2', view: { acts: ACTS } });
  const bracket = app.m.find<HTMLElement>('.pu-scenes__act[data-pu-act="act-4"]')!;
  assert.equal(bracket.getAttribute('aria-label'), 'In the dark, 7 scenes, 7.15 seconds');
  await act(async () => bracket.click());
  await app.scrolled();
  near(app.at(22).from, 12, 1);
  near(app.at(28).to, 748, 1);
  assert.deepEqual(app.told, []);
  // And all of it again.
  await act(async () => app.m.find<HTMLElement>('[aria-label="The whole film in view"]')!.click());
  await app.scrolled();
  near(app.at(1).to - app.at(1).from, 24, 0.01);
});

test('acts are one toolbar with one tab stop, on the open scene’s; the arrows walk them and bring them into view', async () => {
  const app = openFilm({ open: 'scene-30', view: { acts: ACTS } });
  const stops = () => app.m.all('.pu-scenes__acts [tabindex="0"]').map((el) => el.getAttribute('data-pu-act'));
  assert.deepEqual(stops(), ['act-5']);
  assert.equal(app.m.find('.pu-scenes__act[data-open]')!.getAttribute('data-pu-act'), 'act-5');
  await act(async () => app.m.find<HTMLElement>('.pu-scenes__act[data-pu-act="act-5"]')!.focus());
  await app.key('ArrowLeft');
  assert.deepEqual(stops(), ['act-4']);
  await app.key('End');
  await app.key('ArrowRight');
  assert.deepEqual(stops(), ['act-7']);
  assert.ok(app.scroller.scrollLeft > 200);
  assert.deepEqual(app.told, []);
});

test('an act that leaves with the keyboard on it hands it to the one in its place; the last one to the strip', async () => {
  const app = openFilm({ view: { acts: ACTS } });
  const focus = (id: string) => act(async () => app.m.find<HTMLElement>(`.pu-scenes__act[data-pu-act="${id}"]`)!.focus());
  await focus('act-3');
  app.set({ acts: ACTS.filter(({ id }) => id !== 'act-3') });
  assert.equal(dom.document.activeElement!.getAttribute('data-pu-act'), 'act-4');
  app.set({ acts: [] });
  assert.ok(dom.document.activeElement === app.strip);
});

test('acts are the runs between two scenes that are there: one of a scene that has gone is not drawn', () => {
  const app = openFilm({ view: { acts: [{ id: 'a', name: 'A', first: 'scene-1', last: 'gone' }, { id: 'b', name: 'B', first: 'scene-5', last: 'scene-4' }, { id: 'c', name: 'C', first: 'scene-6', last: 'scene-6', about: 'One scene' }] } });
  const drawn = app.m.all('.pu-scenes__act');
  assert.deepEqual(drawn.map((el) => el.getAttribute('data-pu-act')), ['c']);
  assert.equal(drawn[0]!.getAttribute('aria-description'), 'One scene');
});

// ------------------------------------------------------------------------------------------- pictures, readiness

test('a picture is asked for within 240 px of the view, and told live for at most three scenes at once', async () => {
  const asked = new Map<string, { live: boolean; near: boolean; width: number }>();
  const picture = (scene: Scene, state: { live: boolean; near: boolean; width: number }) => {
    asked.set(scene.id, state);
    return state.near ? h('i', { className: 'still' }) : null;
  };
  const app = openFilm({ scenes: longFilm(100), open: 'scene-5', view: { picture }, wrap: (view) => h(LiveLimit, { most: 3 }, view) });
  const nearOnes = (): number[] => [...asked].filter(([, state]) => state.near).map(([id]) => Number(id.split('-')[1]));
  assert.deepEqual([Math.min(...nearOnes()), Math.max(...nearOnes()) <= (760 + 240) / 24], [1, true]);
  assert.equal(asked.get('scene-45')?.near, false, '300 px beyond the view');
  assert.equal(asked.get('scene-5')!.width, 22);
  await act(async () => app.scroller.dispatchEvent(new dom.Event('scroll')));
  assert.ok([...asked.values()].filter(({ live }) => live).length <= 3);
  assert.equal(asked.get('scene-5')!.live, true, 'the open one');
  asked.clear();
  await app.scrolled(1400);
  assert.equal(asked.get('scene-40')?.near, false, 'let go once it is behind');
  assert.equal(asked.get('scene-70')?.near, true);
  assert.equal(app.m.all('.pu-scenes__tile[data-pictured]').length, app.m.all('.still').length);
});

/** Four scenes on their way, and one that never came. */
const HALFWAY = { 'scene-2': 'waiting', 'scene-3': { state: 'loading', share: 0.35 }, 'scene-4': 'loading', 'scene-5': 'preparing', 'scene-6': { state: 'failed', reason: 'the font never came' } } as const;
const WORDS = ['waiting', 'loading, 35%', 'loading', 'loading, 100%', 'could not load: the font never came'];
const saidOf = (app: ReturnType<typeof openFilm>): string[] => [2, 3, 4, 5, 6].map((n) => app.tile(n).getAttribute('aria-description')!.split(', Drawn')[0]!);

test('how ready each scene is: its mark, its words, and one band over the runs that are', () => {
  const app = openFilm({ view: { ready: HALFWAY, picture: ({ id }) => (id in HALFWAY && id !== 'scene-6' ? null : h('i')) } });
  const mark = (n: number) => app.tile(n).querySelector<HTMLElement>('.pu-scenes__mark');
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => app.tile(n).getAttribute('data-ready')), ['ready', 'waiting', 'loading', 'loading', 'preparing', 'failed']);
  assert.ok(mark(1) === null && mark(2) === null, 'ready: the picture; waiting: a still tile');
  assert.equal(mark(3)!.querySelector<HTMLElement>('.pu-scenes__share')!.style.getPropertyValue('--pu-scenes-share'), '0.35');
  assert.ok(mark(4)!.querySelector('.pu-spinner') !== null, 'a share that is not known');
  assert.equal(mark(5)!.querySelector<HTMLElement>('.pu-scenes__share')!.style.getPropertyValue('--pu-scenes-share'), '1', 'all of it is here');
  assert.ok(mark(6)!.querySelector('.pu-scenes__failed') !== null);
  assert.deepEqual(saidOf(app), WORDS);
  assert.deepEqual(app.having('data-pictured').slice(0, 3), ['scene-1', 'scene-6', 'scene-7'], 'blank where there is no still yet');
  const band = app.m.all('.pu-scenes__ready');
  assert.equal(band.length, 2);
  near(parseFloat(band[1]!.style.left) - 1, app.at(7).from, 0.01);
  assert.match(ruler(app).getAttribute('aria-description')!, /40 of 45 scenes ready/);
  app.set({ ready: {} });
  assert.equal(app.m.all('.pu-scenes__ready').length, 1, 'all of them: one band');
});

test('a scene on its way keeps its still, as soon as there is one, under a ring; it plays once it is here, and one that failed keeps its own', () => {
  const live = new Map<string, boolean>();
  const picture = (scene: Scene, state: { live: boolean }) => {
    live.set(scene.id, state.live);
    return h('i', { className: 'still' });
  };
  const app = openFilm({ open: 'scene-3', view: { ready: HALFWAY, picture: () => null }, wrap: (view) => h(LiveLimit, { most: 3 }, view) });
  assert.deepEqual([app.having('data-pictured'), app.m.all('.pu-spinner').length], [[], 1]);
  app.set({ picture });
  assert.deepEqual(app.having('data-pictured').slice(0, 7), [1, 2, 3, 4, 5, 6, 7].map((n) => `scene-${n}`));
  // One kind of ring over a still: its share where one is known, else even all round; none on what is here.
  const share = (n: number) => app.tile(n).querySelector<HTMLElement>('.pu-scenes__mark > .pu-scenes__share')?.style.getPropertyValue('--pu-scenes-share') ?? null;
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(share), [null, '0', '0.35', '0', '1', null]);
  assert.equal(app.m.all('.pu-spinner').length, 0);
  assert.deepEqual([1, 6].map((n) => app.tile(n).querySelector('.pu-scenes__mark')?.firstElementChild!.className), [undefined, 'pu-scenes__failed']);
  assert.deepEqual(saidOf(app), WORDS, 'said as on a blank tile');
  // The open one would play; the still stays the one it is as its scene comes.
  const still = app.tile(3).querySelector('.still');
  assert.equal(live.get('scene-3'), false);
  app.set({ ready: { ...HALFWAY, 'scene-3': 'ready' } });
  assert.equal(live.get('scene-3'), true);
  assert.equal(app.tile(3).querySelector('.still'), still);
  assert.equal(app.tile(3).querySelector('.pu-scenes__mark'), null);
});

test('a scene on its way takes no place among the live ones: with room for one, a scene that was rested on plays while the open one is waited for', () => {
  const live = new Map<string, boolean>();
  const picture = (scene: Scene, state: { live: boolean }) => {
    live.set(scene.id, state.live);
    return h('i');
  };
  const app = openFilm({ open: 'scene-3', view: { ready: HALFWAY, picture }, wrap: (view) => h(LiveLimit, { most: 1 }, view) });
  const now = () => [1, 3].map((n) => live.get(`scene-${n}`));
  for (const type of ['pointerover', 'pointerout']) act(() => void app.tile(1).dispatchEvent(new dom.PointerEvent(type, { bubbles: true, pointerType: 'mouse' })));
  assert.deepEqual(now(), [true, false]);
  app.set({ ready: { ...HALFWAY, 'scene-3': 'ready' } });
  assert.deepEqual(now(), [false, true], 'come, the open one goes first');
});

test('rested on for 350 ms, a scene too narrow for its name says it whole; one with all of it written says nothing', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const app = openFilm({ open: 'scene-7' });
    const tip = (): string => dom.document.querySelector('.pu-tooltip')?.textContent ?? '';
    const rest = async (el: Element, ms = 350): Promise<string> => {
      await act(async () => void el.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })));
      await act(async () => mock.timers.tick(ms));
      return tip();
    };
    assert.equal(await rest(app.tile(17), 349), '');
    await act(async () => mock.timers.tick(1));
    assert.equal(tip(), '17 · Boats turn back3.6 s');
    await act(async () => pointer(app.tile(17), 'pointerdown', app.at(17).middle));
    assert.equal(dom.document.querySelectorAll('.pu-tooltip').length, 0, 'a press takes it away');
    await app.up(app.at(17).middle);
    cleanup();
    const wide = openFilm({ scenes: FILM.slice(35, 38) });
    assert.equal(await rest(wide.tile(2)), '');
  } finally {
    cleanup();
    mock.timers.reset();
  }
});

// --------------------------------------------------------------------------------- in a timeline, and outside one

test('it stands in place of the rows; back among the layers, the timeline has its rows, its choice, its zoom and its moment', () => {
  let views = 0;
  const page = (scenes: boolean) => h(Timeline, { rows: layersOf(FILM[2]!), length: 5.4, fps: 30, time: 2, onTime: () => {}, defaultZoom: 3, defaultSelected: ['scene-3-layer-2'] } as never, scenes ? h(ScenesView, { scenes: FILM, open: 'scene-3', onOpen: () => void (views += 1) }) : null);
  const m = mount(page(false));
  const sheet = (): string => m.find('.pu-timeline__sheet')!.style.width;
  const was = sheet();
  m.render(page(true));
  assert.equal(m.all('.pu-timeline__sheet, [data-pu-bar]').length, 0);
  m.render(page(false));
  assert.equal(sheet(), was, 'the zoom');
  assert.equal(m.find('[data-pu-bar][data-chosen]')!.getAttribute('data-pu-bar'), 'scene-3-layer-2');
  assert.equal(views, 0);
});

test('the timeline’s own + and Fit zoom the strip; its zoom is one for the film and another for the lanes', async () => {
  const app = openFilm({ timeline: { defaultZoom: 2 } });
  const wide = (): number => parseFloat(app.m.find('.pu-scenes__sheet')!.style.width);
  const was = wide();
  await act(async () => app.m.find<HTMLElement>('[aria-label="Zoom in"]')!.click());
  assert.ok(wide() > was * 1.1);
  await act(async () => app.m.find<HTMLElement>('.pu-timeline__readout')!.click());
  near(wide(), was, 0.01);
});

test('gone to the layers and back, the film is where it was left: as near, and as far along', async () => {
  const film = h(ScenesView, { scenes: FILM, open: 'scene-3', onOpen: () => {} });
  const page = (scenes: boolean) => h(Timeline, { rows: [], length: 5.4, fps: 30, time: 0, onTime: () => {} } as never, scenes ? film : null);
  const m = mount(page(true));
  await act(async () => m.find<HTMLElement>('[aria-label="Zoom in"]')!.click());
  const scroller = m.find<HTMLElement>('.pu-scenes__scroller')!;
  scroller.scrollLeft = 60;
  await act(async () => void scroller.dispatchEvent(new dom.Event('scroll')));
  const wide = m.find('.pu-scenes__sheet')!.style.width;
  m.render(page(false));
  m.render(page(true));
  assert.equal(m.find('.pu-scenes__sheet')!.style.width, wide);
  assert.equal(m.find('.pu-scenes__scroller')!.scrollLeft, 60);
});

test('in strict mode, which takes the strip away and puts it back as it begins, the open scene is in view, and the film is where it was left', async () => {
  const film = h(ScenesView, { scenes: longFilm(300), open: 'scene-290', onOpen: () => {} });
  const page = (scenes: boolean) => h(StrictMode, null, h(Timeline, { rows: [], length: 5.4, fps: 30, time: 0, onTime: () => {} } as never, scenes ? film : null));
  const m = mount(page(true));
  const scroller = (): HTMLElement => m.find('.pu-scenes__scroller')!;
  const open = parseFloat(m.find('[data-pu-scene="scene-290"]')!.style.left) - scroller().scrollLeft;
  assert.ok(open >= 0 && open <= 760 - 24, `the open scene at ${open}`);
  await act(async () => m.find('[aria-label="Zoom in"]')!.click());
  scroller().scrollLeft = 60;
  await act(async () => void scroller().dispatchEvent(new dom.Event('scroll')));
  const wide = m.find('.pu-scenes__sheet')!.style.width;
  m.render(page(false));
  m.render(page(true));
  assert.deepEqual([m.find('.pu-scenes__sheet')!.style.width, scroller().scrollLeft], [wide, 60]);
});

test('a strip the page hides and shows again stands where it stood, and is drawn for nobody meanwhile', async () => {
  const page = hiding('pu-scenes__scroller', 900);
  try {
    let drawn = 0;
    const app = openFilm({ scenes: longFilm(300), open: 'scene-3', view: { picture: () => ((drawn += 1), null) } });
    await act(async () => app.m.find('[aria-label="Zoom in"]')!.click());
    await app.scrolled(2500);
    const [wide, was] = [app.m.find('.pu-scenes__sheet')!.style.width, drawn];
    await page.to(0);
    assert.deepEqual([app.scroller.scrollLeft, app.m.find('.pu-scenes__sheet')!.style.width, drawn], [0, wide, was]);
    await page.to(900);
    assert.deepEqual([app.scroller.scrollLeft, drawn], [2500, was]);
    app.change({ open: 'scene-4' });
    await page.to(0);
    app.change({ open: 'scene-200' });
    await page.to(900);
    const { from, to } = app.at(200);
    assert.ok(from >= 0 && to <= 900, 'another scene opened meanwhile is in view');
  } finally {
    page.stop();
  }
});

test('mounted where the page hides it, the strip begins once it is shown: the open scene is in the view it then has', async () => {
  const page = hiding('pu-scenes__scroller', 0);
  try {
    const app = openFilm({ scenes: longFilm(300), open: 'scene-290' });
    await page.to(300);
    const { from, to } = app.at(290);
    assert.ok(from >= 0 && to <= 300, `${from} to ${to}`);
    // It began once: another size leaves it where a hand took it.
    await app.scrolled(400);
    await page.to(320);
    assert.equal(app.scroller.scrollLeft, 400);
  } finally {
    page.stop();
  }
});

test('folded, the timeline’s strip is the film: its scenes, 4 px between two acts, and its moment', async () => {
  const app = openFilm({ open: 'scene-7', view: { acts: ACTS }, timeline: { folded: true } });
  assert.equal(app.m.all('.pu-scenes').length, 0);
  const strip = app.m.find('.pu-foldstrip')!;
  const spans = [...strip.querySelectorAll<HTMLElement>('.pu-foldstrip__span')];
  assert.equal(spans.length, 45);
  assert.deepEqual(spans.flatMap((el, i) => (/\+ 2px\)$/.test(el.style.left) ? [i + 1] : [])), [6, 15, 22, 29, 34, 39], 'where an act begins');
  near(Number(strip.getAttribute('aria-valuemax')), FILM_SECONDS, 1e-6);
  assert.match(strip.getAttribute('aria-valuetext')!, /^15\.75 .*7 of 45, The keeper wakes$/);
  assert.match(strip.style.getPropertyValue('--pu-foldstrip-at'), /^8\.6/);
  app.setTimeline({ folded: false });
  assert.equal(app.m.all('.pu-scenes').length, 1);
});

test('alone it is a strip of its own: the moment is the film’s, and what is told is in the film’s seconds', async () => {
  const app = openFilm({ alone: true, open: 'scene-7', time: 20 });
  assert.equal(app.root.hasAttribute('data-alone'), true);
  assert.equal(app.flag(), '20.00');
  const { middle } = app.at(10);
  await app.drag(ruler(app), [100, middle]);
  const starts = FILM.slice(0, 9).reduce((sum, { seconds }) => sum + seconds, 0);
  assert.deepEqual(app.told.slice(-2), ['open scene-10', `time ${Math.round((starts + 6.2) * 1000) / 1000} scrub`]);
  const menu = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  ruler(app).dispatchEvent(menu);
  assert.equal(menu.defaultPrevented, true, 'never the browser’s own menu');
});

test('a server draws the film as it will stand; the browser takes it over without a word, in every state', async () => {
  const { hydrateRoot } = await import('react-dom/client');
  const ready = { 'scene-3': { state: 'loading', share: 0.5 }, 'scene-5': 'failed' } as const;
  const view = (more: object) => h(ScenesView, { scenes: FILM, open: 'scene-7', onOpen: () => {}, acts: ACTS, ...more });
  const line = (body: unknown, more: object = {}) => h(Timeline, { rows: [], length: 4.1, fps: 30, time: 1, onTime: () => {}, ...more } as never, body as never);
  const pages = {
    'in a timeline': line(view({ children: h(Minimap) })),
    folded: line(view({}), { folded: true }),
    alone: view({ time: 20, onTime: () => {}, children: h(Minimap) }),
    ready: view({ ready, picture: () => h('i'), selected: ['scene-7', 'scene-8'], onAdd: () => {}, onLengthCommit: () => {}, onOrderCommit: () => {} }),
    'no scenes': view({ scenes: [] }),
  };
  for (const [name, page] of Object.entries(pages)) {
    const html = renderToString(page);
    if (name === 'alone') {
      assert.match(html, /aria-label="Scene 7, The keeper wakes, 4\.1 seconds"/);
      assert.match(html, />20\.00</, 'the flag');
      assert.match(html, /left:13px;width:22px/, 'at its place before it is measured');
    }
    const host = dom.document.createElement('div');
    host.innerHTML = html;
    dom.document.body.append(host);
    const errors: unknown[] = [];
    const was = console.error;
    console.error = (...words: unknown[]) => void errors.push(words[0]);
    try {
      const root = await act(async () => hydrateRoot(host, page, { onRecoverableError: (error) => void errors.push(String(error)) }));
      assert.deepEqual(errors, [], name);
      await act(async () => root.unmount());
    } finally {
      console.error = was;
      host.remove();
    }
  }
});

test('the names stand under the pictures where they are asked to', () => {
  const app = openFilm({ view: { picture: () => h('i') } });
  assert.equal(app.root.hasAttribute('data-names'), false);
  app.set({ names: 'under' });
  assert.equal(app.root.getAttribute('data-names'), 'under');
});

test('told that scenes overlap by their transitions, the strip is as long as the film: an end pulled and a moment told are that film’s', async () => {
  const scenes = [{ id: 'a', name: 'One', seconds: 4, join: 1 }, { id: 'b', name: 'Two', seconds: 4 }];
  const app = openFilm({ alone: true, scenes, open: 'a', time: 0, view: { overlap: true } });
  const whole = () => app.m.find('.pu-scenes__whole')!.textContent;
  assert.equal(whole(), '7 s');
  near(app.at(1).to - app.at(1).from, 736 * (3 / 7));
  assert.match(app.tile(1).getAttribute('aria-label')!, /4 s/, 'its own length is all of it');
  await app.drag(ruler(app), [app.at(1).middle, app.at(2).from + 1]);
  assert.match(app.told.at(-1)!, /^time 3(\.0\d+)? scrub$/);
  const { to } = app.at(1);
  await app.drag(app.grip(1), [to, to + 736 / 7]);
  assert.equal(app.told.at(-1), 'length a 4 to 5', 'a second of the film for a second of the scene');
  assert.equal(whole(), '8 s');
  app.set({ overlap: false });
  assert.equal(whole(), '9 s');
});

test('told that scenes overlap, an end pulled back leaves its scene twice its transition, so the transition stays as long as it is', async () => {
  const scenes = [{ id: 'a', name: 'One', seconds: 4, join: 1 }, { id: 'b', name: 'Two', seconds: 4 }];
  const app = openFilm({ alone: true, scenes, open: 'a', time: 0, view: { overlap: true } });
  for (const n of [1, 2]) {
    await app.drag(app.grip(n), [app.at(n).to, -900]);
    assert.match(app.told.at(-1)!, / 4 to 2$/, `scene ${n}`);
    app.change({ scenes });
  }
});
