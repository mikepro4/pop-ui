// What a hand does on the film's strip: a scene's end dragged on frames, scenes carried to another place alone and
// several at once, a finger that holds the moment, lifts a scene or opens its menu; each gesture ends once, in its last
// word or in a cancel, whatever happens under it meanwhile.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, rightClick } from './render.test-helper.ts';
import { openFilm, ordered, withTimers, type FilmApp } from './scenes.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { ACTS, FILM, longFilm } from './film.test-helper.ts';
import { lengthOnFrame, type SceneSnapAt } from './scene-hands.ts';
import type { Commit } from './types.ts';
import { ValueRow } from './value-row.ts';

afterEach(cleanup);

/** Four scenes of 9.7, 27.87, 7.8 and 3.15 s in 736 px: near fifteen a second, half a pixel a frame. */
const WIDE = FILM.slice(35, 39);
const PPS = 736 / 48.52;
const near = (a: number, b: number, by = 0.5): void => assert.ok(Math.abs(a - b) <= by, `${a} for ${b}`);
/** Where a hand has a scene by its end: on the grip, which is inside the tile, and a tile ends a pixel before the cut. */
const endOf = (app: FilmApp, n: number): number => app.at(n).to - 2;
const aside = (app: FilmApp, n: number): number => parseFloat(app.tile(n).style.translate) || 0;
const playhead = (app: FilmApp): number => parseFloat(app.m.find('.pu-scenes__playhead')!.style.translate) - app.scroller.scrollLeft;
const tag = (app: FilmApp): string | null => {
  const el = app.m.find('.pu-scenes__tag')!;
  return el.hidden ? null : el.textContent;
};

// -------------------------------------------------------------------------------------------------------- a length

test('a scene’s end dragged 40 px: its length goes along on frames, the scenes after it follow, and one word ends it', async () => {
  const app = openFilm({ scenes: WIDE, open: 'scene-37', time: 4 });
  const end = app.at(1).to;
  await app.down(app.grip(1), end - 2);
  assert.deepEqual(app.told, [], 'taken by its end, a scene is not opened');
  await app.move(end + 18, end + 38);
  // 40 px are 2.64 s, and 12.33 s the nearest frame.
  assert.deepEqual(app.told, ['length scene-36 11.033 input', 'length scene-36 12.333 input']);
  near(app.at(1).to - app.at(1).from, (12 + 10 / 30) * PPS, 0.01);
  near(app.at(2).from, app.at(1).to, 0.001);
  near(app.at(2).to - app.at(2).from, 27.87 * PPS, 0.01);
  assert.equal(tag(app), '12.33 s');
  assert.equal(app.tile(1).querySelector('.pu-scenes__length')!.textContent, '12.33 s');
  near(playhead(app), app.at(2).from + 4 * PPS, 0.01);
  await app.up(end + 38);
  assert.deepEqual(app.told.slice(2), ['length scene-36 9.7 to 12.333']);
  assert.equal(tag(app), null);
  near(app.at(4).to, 748, 0.01);
});

test('one gesture has one name, and what undo is given: where it ended, where it began, and what it was', async () => {
  const heard: string[] = [];
  const commits: Commit<{ scene: string; seconds: number }>[] = [];
  const app = openFilm({ scenes: WIDE, view: { onLengthInput: (_, gesture) => void heard.push(gesture), onLengthCommit: (commit) => void commits.push(commit) } });
  const end = endOf(app, 1);
  await app.drag(app.grip(1), [end, end - 30, end - 60]);
  await app.drag(app.grip(1), [end, end + 30]);
  assert.match(heard[0]!, /^drag:\d+$/);
  assert.deepEqual([heard[0] === heard[1], heard[1] === heard[2]], [true, false]);
  assert.deepEqual(commits.map(({ label, gesture }) => [label, gesture]), [['Scene length', heard[0]], ['Scene length', heard[2]]]);
  assert.deepEqual(commits[0]!.from, { scene: 'scene-36', seconds: 9.7 });
  near(commits[0]!.value.seconds, 9.7 - 60 / PPS, 1 / 60);
  near(commits[0]!.value.seconds * 30, Math.round(commits[0]!.value.seconds * 30), 1e-9);
});

test('the start of a scene is the end of the one before it; the first scene has no start to drag', async () => {
  const app = openFilm({ scenes: WIDE });
  const { from } = app.at(3);
  await app.drag(app.grip(3, 'start'), [from + 1, from - 100]);
  assert.match(app.told.at(-1)!, /^length scene-37 27\.87 to 21\.2/);
  assert.equal(app.tile(1).querySelectorAll('[data-pu-grip="start"]').length, 0);
});

test('a length ends no lower than the transitions the scene is in, nor than a frame', async () => {
  const joined = WIDE.map((scene, i) => (i === 1 ? { ...scene, join: 1.01 } : scene));
  const app = openFilm({ scenes: joined });
  for (const [n, least] of [[2, '1.033'], [3, '1.033'], [4, '0.033']] as const) {
    const { to } = app.at(n);
    await app.drag(app.grip(n), [to - 2, -900]);
    assert.match(app.told.at(-1)!, new RegExp(`to ${least}$`), `scene ${n}`);
    app.change({ scenes: joined });
  }
  assert.deepEqual([lengthOnFrame(joined, 1, 0, 30), lengthOnFrame(joined, 2, 0, 30), lengthOnFrame(joined, 0, 0, 30)], [31 / 30, 31 / 30, 1 / 30]);
});

test('at the end of a film drawn near, an end pulled back stays under the hand, and is still when the hand is; let go, the view goes back with the film', async () => {
  const app = openFilm({ open: 'scene-2' });
  for (let i = 0; i < 3; i += 1) await act(async () => app.m.find<HTMLElement>('[aria-label="Zoom in"]')!.click());
  const wide = (): number => parseFloat(app.m.find('.pu-scenes__sheet')!.style.width);
  for (const n of [45, 43]) {
    await app.scrolled(wide() - 760);
    const { scrollLeft } = app.scroller;
    const { to } = app.at(n);
    await app.down(app.grip(n), to - 2);
    await app.move(to - 6, to - 12, to - 22);
    // Two thirds of a pixel a frame.
    near(app.at(n).to, to - 20, 0.7);
    near(app.scroller.scrollLeft, scrollLeft, 1e-6);
    const { length } = app.told;
    for (let i = 0; i < 3; i += 1) await app.scrolled();
    assert.equal(app.told.length, length, 'nothing goes on by itself');
    await app.up(to - 22);
    near(app.at(45).to, 748);
    near(app.scroller.scrollLeft, scrollLeft - 20, 0.7);
  }
});

test('a cut is drawn to what your own snap says, asked in the film’s seconds', async () => {
  const asked: [number, SceneSnapAt][] = [];
  const snap = (seconds: number, at: SceneSnapAt): number => {
    asked.push([seconds, at]);
    return at.keys.metaKey ? seconds : 45;
  };
  const app = openFilm({ scenes: WIDE, view: { snap } });
  const end = endOf(app, 2);
  await app.down(app.grip(2), end);
  await app.move(end + 90);
  assert.deepEqual([asked[0]![1].what, asked[0]![1].scene, asked[0]![1].fps], ['cut', 'scene-37', 30]);
  near(asked[0]![0], 37.57 + 90 / PPS, 0.001);
  near(asked[0]![1].pps, PPS, 0.001);
  assert.equal(app.told.at(-1), 'length scene-37 35.3 input', '45 s of the film');
  assert.deepEqual(asked.at(-1)![1].keys, { shiftKey: false, altKey: false, metaKey: false, ctrlKey: false });
  app.holdKeys({ metaKey: true, shiftKey: true });
  await app.move(end + 91);
  assert.deepEqual(asked.at(-1)![1].keys, { shiftKey: true, altKey: false, metaKey: true, ctrlKey: false }, 'as an event names them');
  assert.equal(app.told.at(-1), `length scene-37 ${+lengthOnFrame(WIDE, 2, 27.87 + 91 / PPS, 30).toFixed(3)} input`, 'a key can let go of it');
  app.holdKeys({ metaKey: false, shiftKey: false });
  await app.up(end + 90);
  assert.equal(app.told.at(-1), 'length scene-37 27.87 to 35.3');
});

test('the playhead is drawn to a moment by the scale its scene is seen at: within 6 px of it in a scene drawn wider than it lasts too', async () => {
  for (const n of [14, 37]) {
    const mark = FILM.slice(0, n - 1).reduce((sum, { seconds }) => sum + seconds, 0) + FILM[n - 1]!.seconds / 2;
    const app = openFilm({ view: { snap: (seconds, { pps }) => (Math.abs(seconds - mark) * pps <= 6 ? mark : seconds) } });
    const { from, middle } = app.at(n);
    await app.down(app.m.find('.pu-scenes__ruler')!, from + 1);
    await app.move(middle - 5);
    near(playhead(app), middle, 0.6);
    for (const x of [middle - 8, middle + 8]) {
      await app.move(x);
      near(playhead(app), x, 0.6);
    }
    await app.up(middle + 8);
    cleanup();
  }
});

test('a marker 3 px beyond a cut holds a hand that comes from the other side at 5 px and not at 7.5, though each scene has a scale of its own', async () => {
  // Thirty scenes in 736 px: the one of 9.7 s is 24 px wide and the one of 27.87 after it 40, 2.5 px a second and then 1.4.
  const film = FILM.slice(9, 39);
  const cut = film.slice(0, 27).reduce((sum, { seconds }) => sum + seconds, 0);
  for (const [beyond, side] of [[28, 1], [27, -1]] as const) {
    let mark = 0;
    const app = openFilm({ scenes: film, view: { snap: (seconds, { px }) => (px(mark) <= 6 ? mark : seconds) } });
    const { from, to } = app.at(beyond);
    const at = side > 0 ? from : to;
    mark = cut + (side * 3 * film[beyond - 1]!.seconds) / (to - from);
    await app.down(app.m.find('.pu-scenes__ruler')!, at - side * 20);
    for (const [away, held] of [[2, true], [4.5, false], [2.9, true], [3.1, false]] as const) {
      await app.move(at - side * away);
      near(playhead(app), held ? at + side * 3 : at - side * away, 0.01);
    }
    await app.up(at - side * 3.1);
    cleanup();
  }
});

test('an end is held by a marker as far from the hand as the hand has to go to it, at the scale it is dragged by', async () => {
  // The cut of the second scene and the third is at 37.57 s of this film; the marker is a second on.
  const mark = 38.57;
  const app = openFilm({ scenes: WIDE, view: { snap: (seconds, { px }) => (px(mark) <= 6 ? mark : seconds) } });
  const end = endOf(app, 2);
  await app.down(app.grip(2), end);
  for (const [away, held] of [[7, false], [5, true], [-5, true], [-7, false]] as const) {
    await app.move(end + PPS - away);
    near(app.at(2).to - app.at(2).from, held ? 28.87 * PPS : (27.87 + 1) * PPS - away, 0.3);
  }
  await app.up(end + PPS + 7);
});

test('a length between two frames stays as it is until the hand asks for another frame', async () => {
  const app = openFilm({ scenes: WIDE });
  const end = endOf(app, 2);
  await app.down(app.grip(2), end);
  await app.move(end + 5, end);
  assert.equal(app.told.at(-1), 'length scene-37 27.87 input', '27.87 s, which is no frame of thirty a second');
  await app.up(end);
  assert.equal(app.told.at(-1), 'length scene-37 back to 27.87', 'let go where it began: nothing to undo');
});

test('a length is told once for each frame of the film the hand comes to, however many moves that takes', async () => {
  const app = openFilm({ scenes: WIDE });
  const end = endOf(app, 1);
  await app.down(app.grip(1), end);
  await app.move(end + 30, end + 30.05, end + 30.02, end + 31);
  assert.deepEqual(app.told, ['length scene-36 11.667 input', 'length scene-36 11.733 input']);
  await app.up(end + 31);
});

test('a scene before the one in hand is taken out: what is put back is the one the hand had', async () => {
  const app = openFilm({ scenes: WIDE });
  const { to: end } = app.at(2);
  await app.down(app.grip(2), end - 2);
  await app.move(end + 60);
  app.told.length = 0;
  app.change({ scenes: WIDE.slice(1) });
  assert.deepEqual(app.told, ['length scene-37 back to 27.87']);
  assert.equal(app.tile(1).querySelector('.pu-scenes__length')!.textContent, '27.87 s');
  await app.up(end + 60);
  // And a scene that was carried lies down where it stands now.
  await app.down(app.tile(2), app.at(2).middle);
  await app.move(app.at(2).middle + 60);
  assert.deepEqual(app.having('data-lifted'), ['scene-38']);
  app.change({ scenes: [FILM[2]!, ...WIDE.slice(1)] });
  assert.equal(app.m.all('[data-lifted]').length, 0);
});

test('a length told as it goes and applied: what is written on the tile is what the application has, to the end', async () => {
  const app = openFilm({ scenes: WIDE });
  app.set({ onLengthInput: ({ scene, seconds }) => app.change({ scenes: WIDE.map((s) => (s.id === scene ? { ...s, seconds } : s)) }) });
  const { to: end } = app.at(1);
  await app.drag(app.grip(1), [end - 2, end + 18, end + 38]);
  assert.equal(app.told.at(-1), 'length scene-36 9.7 to 12.333');
  assert.equal(app.tile(1).querySelector('.pu-scenes__length')!.textContent, '12.33 s');
});

for (const how of ['Esc', 'the pointer taken away', 'another set of scenes', 'the part gone', 'folded'] as const) {
  test(`a length in hand is put back by ${how}: said once, drawn as it was, and what the hand does next is nothing`, async () => {
    const app = openFilm({ scenes: WIDE });
    const end = endOf(app, 1);
    await app.down(app.grip(1), end);
    await app.move(end + 60);
    app.told.length = 0;
    if (how === 'Esc') await app.key('Escape');
    if (how === 'the pointer taken away') await act(async () => pointer(app.scroller, 'pointercancel', end + 60));
    if (how === 'another set of scenes') app.change({ scenes: [...WIDE, FILM[2]!] });
    if (how === 'the part gone') app.m.render(null);
    if (how === 'folded') app.setTimeline({ folded: true });
    assert.deepEqual(app.told, ['length scene-36 back to 9.7']);
    await app.move(end + 90);
    await app.up(end + 90);
    assert.equal(app.told.length, 1);
    if (how !== 'Esc' && how !== 'the pointer taken away') return;
    near(endOf(app, 1), end, 0.01);
    assert.deepEqual([tag(app), app.tile(1).querySelector('.pu-scenes__length')!.textContent], [null, '9.7 s']);
    await app.drag(app.grip(1), [end, end + 40]);
    assert.match(app.told.at(-1)!, /^length scene-36 9\.7 to /, 'and the next begins afresh');
  });
}

test('a length refused leaves nothing of itself, and can be asked for again at once', async () => {
  const app = openFilm({ scenes: WIDE, refuses: true });
  const end = endOf(app, 1);
  for (let n = 0; n < 2; n += 1) {
    app.told.length = 0;
    await app.drag(app.grip(1), [end, end + 40]);
    assert.equal(app.told.at(-1), 'length scene-36 9.7 to 12.333');
    near(endOf(app, 1), end, 0.01);
    assert.equal(app.tile(1).querySelector('.pu-scenes__length')!.textContent, '9.7 s');
  }
});

test('a press on the scene that is open is the moment under it, on a frame; on another it opens that, and leaves the moment to it', async () => {
  const app = openFilm({ scenes: WIDE, open: 'scene-37' });
  const { from } = app.at(2);
  await app.drag(app.tile(2), [from + 100]);
  const [words] = app.told;
  assert.match(words!, /^time 6\.\d+ scrub$/);
  const t = Number(words!.split(' ')[1]);
  near(t, 100 / PPS, 1 / 60 + 1e-3);
  near(t * 30, Math.round(t * 30), 0.02);
  near(playhead(app), from + t * PPS, 0.05);
  app.told.length = 0;
  await app.press(3);
  assert.deepEqual(app.told, ['open scene-38'], 'the press that opened it is no moment');
  // Pressed at its end, chosen with ⌘, or one of several let go: none of these is a press on it alone.
  app.told.length = 0;
  await app.drag(app.grip(3), [endOf(app, 3)]);
  assert.deepEqual(app.told, []);
  await app.press(2, { metaKey: true });
  await app.press(3);
  assert.deepEqual(app.told, ['chosen scene-37 scene-38', 'chosen']);
  await app.press(3);
  assert.match(app.told.at(-1)!, /^time .* scrub$/);
  // Carried a little way and back, it is where it was, and so is the moment.
  app.told.length = 0;
  const { middle } = app.at(3);
  await app.drag(app.tile(3), [middle, middle + 40, middle]);
  assert.deepEqual(app.told, ['order back']);
});

test('in a film that keeps its own moment a press on the open scene tells it in seconds of the film', async () => {
  const ended: [number, string][] = [];
  const app = openFilm({ scenes: WIDE, open: 'scene-37', alone: true, view: { onTime: (seconds, how) => void ended.push([seconds, how]) } });
  await app.drag(app.tile(2), [app.at(2).from + 100]);
  assert.deepEqual([app.told, ended.length, ended[0]![1]], [[], 1, 'scrub']);
  near(ended[0]![0], 9.7 + 100 / PPS, 1 / 60 + 1e-3);
});

test('an end pressed and let go where it was is a press on its scene', async () => {
  const app = openFilm({ scenes: WIDE });
  const { to } = app.at(3);
  await app.drag(app.grip(3), [to - 2]);
  assert.deepEqual(app.told, ['open scene-38']);
  await app.drag(app.grip(2), [app.at(2).to - 2], { metaKey: true });
  assert.equal(app.told.at(-1), 'chosen scene-37 scene-38');
});

test('without the two callbacks there is no end to drag and no scene to carry: a press opens, and that is all', async () => {
  const app = openFilm({ scenes: WIDE, view: { onLengthCommit: undefined, onOrderCommit: undefined } as object });
  assert.equal(app.m.all('[data-pu-grip]').length, 0);
  const { middle } = app.at(3);
  await app.down(app.tile(3), middle);
  await app.move(middle - 100, middle - 300);
  assert.deepEqual([app.having('data-lifted'), app.m.all('[data-carrying]').length, aside(app, 3), aside(app, 2)], [[], 0, 0, 0]);
  await app.up(middle - 300);
  assert.deepEqual(app.told, ['open scene-38']);
});

// ------------------------------------------------------------------------------------------------------- the order

test('a scene carried four places on: the others make room, and one word says the order', async () => {
  const commits: Commit<readonly string[]>[] = [];
  const app = openFilm({ open: 'scene-20', view: { acts: [] } });
  const { middle } = app.at(5);
  await app.down(app.tile(5), middle);
  await app.move(middle + 50, middle + 96);
  assert.deepEqual(app.told, ['open scene-5'], 'nothing is told of the order while it is carried');
  assert.deepEqual(app.having('data-lifted'), ['scene-5']);
  assert.equal(app.m.find('.pu-scenes__sheet')!.hasAttribute('data-carrying'), true);
  near(aside(app, 5), 96);
  assert.deepEqual([4, 6, 7, 8, 9, 10].map((n) => aside(app, n)), [0, -24, -24, -24, -24, 0]);
  await app.up(middle + 96);
  assert.deepEqual(app.told, ['open scene-5', ordered(FILM, ['scene-5'], 8)]);
  assert.equal(app.said(), `${FILM[4]!.name} moved, 9 of 45`);
  assert.deepEqual([app.having('data-lifted'), aside(app, 5), aside(app, 7)], [[], 0, 0]);
  assert.equal(app.tile(9).getAttribute('data-pu-scene'), 'scene-5');
  app.set({ onOrderCommit: (commit) => void commits.push(commit) });
  await app.drag(app.tile(9), [app.at(9).middle, app.at(9).middle - 50]);
  assert.deepEqual([commits.length, commits[0]!.label, commits[0]!.from.indexOf('scene-5'), commits[0]!.value.indexOf('scene-5')], [1, 'Move scene', 8, 6]);
  assert.match(commits[0]!.gesture, /^drag:\d+$/);
});

test('a scene carried past an end of the film stays on the strip: its side comes to the sheet’s, and no farther', async () => {
  const app = openFilm({ scenes: WIDE });
  const { middle } = app.at(4);
  await app.down(app.tile(4), middle);
  await app.move(middle + 20, 900);
  near(app.at(4).to + aside(app, 4), 760);
  await app.move(-200);
  near(app.at(4).from + aside(app, 4), 0);
  await app.up(-200);
  assert.deepEqual(app.told, ['open scene-39', ordered(WIDE, ['scene-39'], 0)]);
});

test('one of several chosen carries them all, side by side in their own order', async () => {
  const app = openFilm({ open: 'scene-3' });
  await app.press(5, { metaKey: true });
  await app.press(8, { metaKey: true });
  app.told.length = 0;
  const { middle } = app.at(8);
  await app.down(app.tile(8), middle);
  await app.move(middle + 40, middle + 120);
  assert.deepEqual(app.having('data-lifted'), ['scene-3', 'scene-5', 'scene-8']);
  // The one in hand is the last of the three: 48 px of the others stand before it.
  near(app.at(8).from + aside(app, 8), middle - 12 + 120, 0.01);
  near(app.at(5).from + aside(app, 5), middle - 12 + 96, 0.01);
  near(app.at(3).from + aside(app, 3), middle - 12 + 72, 0.01);
  await app.up(middle + 120);
  assert.deepEqual(app.told, ['open scene-8', ordered(FILM, ['scene-3', 'scene-5', 'scene-8'], 10)]);
  assert.equal(app.said(), '3 scenes moved, 11 to 13 of 45');
  assert.deepEqual(app.having('data-chosen'), ['scene-3', 'scene-5', 'scene-8'], 'and they stay chosen');
});

test('let go in its own place, or all of the scenes at once: the order stays as it was', async () => {
  const app = openFilm({ scenes: FILM.slice(0, 6) });
  const { middle } = app.at(2);
  await app.drag(app.tile(2), [middle, middle + 90, middle + 10]);
  assert.deepEqual(app.told, ['open scene-2', 'order back']);
  await app.key('a', { ctrlKey: true });
  app.told.length = 0;
  await app.drag(app.tile(4), [app.at(4).middle, app.at(4).middle + 200]);
  assert.deepEqual(app.told.filter((words) => words.startsWith('order')), []);
});

test('scenes in hand are put back by Esc, by scenes that change under them and by a commit refused', async () => {
  const app = openFilm();
  const { middle } = app.at(9);
  await app.down(app.tile(9), middle);
  await app.move(middle + 70);
  await app.key('Escape');
  assert.deepEqual(app.told, ['open scene-9', 'order back']);
  assert.deepEqual([app.having('data-lifted'), aside(app, 9), aside(app, 11)], [[], 0, 0]);
  await app.move(middle + 90);
  await app.up(middle + 90);
  assert.equal(app.told.length, 2);

  await app.down(app.tile(9), middle);
  await app.move(middle + 70);
  app.change({ scenes: FILM.slice(0, 40) });
  await app.move(middle + 90);
  await app.up(middle + 90);
  assert.deepEqual(app.told.slice(2), ['order back']);
  assert.deepEqual(app.film().map(({ id }) => id), FILM.slice(0, 40).map(({ id }) => id));
  cleanup();

  const no = openFilm({ refuses: true, open: 'scene-9' });
  await no.drag(no.tile(9), [middle, middle + 70]);
  assert.match(no.told.at(-1)!, /^order /);
  assert.equal(no.tile(9).getAttribute('data-pu-scene'), 'scene-9');
  assert.equal(aside(no, 9), 0);
});

test('near a side of the view the strip runs on under the hand, the scene stays in it, and nothing runs once it is let go', async () => {
  const app = openFilm({ scenes: longFilm(100) });
  const { middle } = app.at(4);
  await app.down(app.tile(4), middle);
  await app.move(300);
  assert.equal(app.scroller.scrollLeft, 0);
  await app.move(752, 752, 752, 752, 752, 752);
  const gone = app.scroller.scrollLeft;
  assert.ok(gone > 30, `${gone} px in six frames`);
  near(app.at(4).from + aside(app, 4) + 12, 752, 0.01);
  await app.up(752);
  const after = app.scroller.scrollLeft;
  assert.equal(app.told.at(-1), ordered(longFilm(100), ['scene-4'], Math.round((752 + after - 24) / 24)));
  await app.scrolled();
  await app.scrolled();
  assert.equal(app.scroller.scrollLeft, after);
});

// ------------------------------------------------------------------------------------------------------- a finger

const finger = { pointerType: 'touch' } as const;

test('a finger anywhere on the strip holds the moment: a tap puts it there, a drag takes it through the scenes', async () => {
  const app = openFilm({ open: 'scene-2' });
  await app.drag(app.tile(7), [app.at(7).middle + 1], finger);
  assert.deepEqual(app.told, ['open scene-7', 'time 2.233 scrub']);
  app.told.length = 0;
  await app.down(app.tile(7), app.at(7).middle, finger);
  await app.move(app.at(9).middle, app.at(12).middle);
  assert.deepEqual(app.told.map((words) => words.split(' ')[0]), ['film', 'film'], 'told as it goes, and nothing opened');
  await app.up(app.at(12).middle);
  assert.deepEqual(app.told.slice(2).map((words) => words.split(' ')[0]), ['open', 'time']);
  assert.equal(app.told.some((words) => words.startsWith('order') || words.startsWith('length')), false);
});

test('a drag of the moment ends on a frame of the scene it stops in, whoever keeps the time', async () => {
  const ended: number[] = [];
  const app = openFilm({ scenes: WIDE, alone: true, view: { onTime: (seconds) => void ended.push(seconds) } });
  await app.drag(app.tile(1), [100, 180, 301.3], finger);
  assert.equal(app.told.at(-1), 'open scene-37');
  near(ended[0]!, 9.7 + 281 / 30, 1e-9);
  assert.equal(ended.length, 1);
});

test('under a finger the act the playhead is in is pressed as the finger takes it there; put back, the act it was in is', async () => {
  const app = openFilm({ open: 'scene-7', view: { acts: ACTS }, wrap: (view) => h('div', { 'data-density': 'touch' }, view) });
  const pressed = (): (string | null)[] => app.m.all('.pu-scenes__chip[aria-pressed="true"]').map((el) => el.textContent);
  assert.deepEqual(pressed(), ['The keeper']);
  await app.down(app.tile(7), app.at(7).middle, finger);
  await app.move(app.at(3).middle);
  assert.deepEqual([pressed(), app.told.filter((words) => !words.startsWith('film'))], [['The harbour'], []]);
  await app.key('Escape');
  assert.deepEqual(pressed(), ['The keeper']);
  await app.up(app.at(3).middle);
  await app.drag(app.tile(7), [app.at(7).middle, app.at(2).middle], finger);
  assert.deepEqual([pressed(), app.told.at(-2)], [['The harbour'], 'open scene-2']);
  app.change({ open: 'scene-7', time: 0 });
  assert.deepEqual(pressed(), ['The keeper']);
});

test('held 450 ms a scene is lifted: let go there it opens its menu, carried it goes to another place, and the moment stays', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-2' });
    const { middle } = app.at(7);
    await app.down(app.tile(7), middle, finger);
    await tick(449);
    assert.equal(app.having('data-lifted').length, 0);
    await tick(1);
    assert.deepEqual(app.having('data-lifted'), ['scene-7']);
    assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0);
    await app.up(middle);
    assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1);
    assert.deepEqual([app.having('data-lifted'), app.told], [[], []]);
    await app.key('Escape');
    await tick(400);

    await app.down(app.tile(7), middle, finger);
    await tick(450);
    await app.move(middle + 20, middle + 70);
    assert.deepEqual(app.having('data-lifted'), ['scene-7']);
    near(aside(app, 7), 70, 8.01);
    await app.up(middle + 70);
    assert.deepEqual(app.told, [ordered(FILM, ['scene-7'], 9)]);
    await tick(400);
    assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0, 'carried: no menu after it');
  }));

test('a scene whose menu has no lines is still lifted by a hold and carried; let go where it was, nothing opens', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-2', view: { menu: () => [] } });
    const { middle } = app.at(7);
    await app.down(app.tile(7), middle, finger);
    await tick(450);
    assert.deepEqual(app.having('data-lifted'), ['scene-7']);
    await app.up(middle);
    assert.deepEqual([dom.document.querySelectorAll('[role="menu"]').length, app.having('data-lifted'), app.told], [0, [], []]);
    await tick(400);
    await app.down(app.tile(7), middle, finger);
    await tick(450);
    await app.move(middle + 20, middle + 70);
    await app.up(middle + 70);
    assert.deepEqual(app.told, [ordered(FILM, ['scene-7'], 9)]);
  }));

test('a scene before the one held still goes: no other is lifted in its place, and the menu is of the one under the finger', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-2' });
    const { middle } = app.at(7);
    await app.down(app.tile(7), middle, finger);
    await tick(200);
    app.change({ scenes: FILM.filter(({ id }) => id !== 'scene-4') });
    await tick(250);
    assert.deepEqual(app.having('data-lifted'), []);
    await app.move(middle + 60);
    await app.up(middle + 60);
    assert.deepEqual([app.told, app.having('data-lifted')], [[], []]);
  }));

test('a finger that travels before the hold holds the moment, and a second one takes the view: the moment goes back', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-7', time: 1 });
    const { middle } = app.at(20);
    await app.down(app.tile(20), middle, finger);
    await app.move(middle + 12);
    await tick(600);
    assert.equal(app.having('data-lifted').length, 0);
    await act(async () => pointer(app.tile(22), 'pointerdown', app.at(22).middle, { ...finger, pointerId: 2 }));
    assert.equal(app.flag(), '16.75');
    app.told.length = 0;
    await act(async () => pointer(app.scroller, 'pointerup', middle + 12, finger));
    await act(async () => pointer(app.scroller, 'pointerup', app.at(22).middle, { ...finger, pointerId: 2 }));
    await tick(600);
    assert.deepEqual(app.told, []);
  }));

test('a finger on the film’s ruler goes as one on the strip does; held still it opens the timeline’s menu of the ruler, and the moment stays', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-7' });
    const ruler = app.m.find('.pu-scenes__ruler')!;
    const menus = (): number => dom.document.querySelectorAll('[role="menu"]').length;
    const was = app.flag();
    const at = app.at(20).middle;
    await app.down(ruler, at, finger);
    assert.deepEqual([app.flag(), app.told], [was, []], 'not before it lifts or travels: it may be held');
    await app.up(at);
    assert.equal(app.told[0], 'open scene-20');
    await tick(400);
    await app.drag(ruler, [at, app.at(12).middle], finger);
    assert.equal(app.told.at(-2), 'open scene-12');
    await tick(400);

    const there = app.flag();
    app.told.length = 0;
    const from = app.at(30).middle;
    await app.down(ruler, from, finger);
    await tick(450);
    assert.equal(menus(), 1);
    assert.match(dom.document.querySelector('[role="menu"]')!.textContent!, /Timecode/);
    await app.move(from + 20, from + 60);
    await app.up(from + 60);
    assert.deepEqual([menus(), app.flag(), app.told], [1, there, []], 'nothing goes along under the menu');
  }));

test('a mouse’s other button in the middle of a scrub opens the ruler’s menu, and the moment is where it was', async () => {
  const app = openFilm({ open: 'scene-7', time: 1 });
  const ruler = app.m.find('.pu-scenes__ruler')!;
  const was = app.flag();
  await app.down(ruler, app.at(20).middle);
  await app.move(app.at(22).middle);
  assert.notEqual(app.flag(), was);
  await act(async () => void rightClick(ruler, app.at(22).middle));
  assert.deepEqual([dom.document.querySelectorAll('[role="menu"]').length, app.flag(), app.told.at(-1)], [1, was, 'film 16.75 input']);
  app.told.length = 0;
  await app.move(app.at(24).middle);
  await app.up(app.at(24).middle);
  assert.deepEqual([app.flag(), app.told], [was, []]);
});

test('a hold that opens the menu of what the film stands in is no press on the strip: the moment stays, whatever the finger does then', () =>
  withTimers(async (tick) => {
    for (const on of ['.pu-scenes__ruler', '[data-pu-scene="scene-20"]']) {
      const app = openFilm({ alone: true, open: 'scene-7', view: { menu: () => [], onOrderCommit: undefined } as object, wrap: (view) => h(ValueRow.Custom, { label: 'Row', onReset: () => {}, children: view }) });
      const { middle } = app.at(20);
      const menu = (): string | null | undefined => dom.document.querySelector('[role="menu"]')?.getAttribute('aria-label');
      for (const to of [middle, middle + 60]) {
        await app.down(app.m.find(on)!, middle, finger);
        await tick(460);
        assert.equal(menu(), 'Row menu', on);
        if (to !== middle) await app.move(middle + 20, to);
        await app.up(to);
        assert.deepEqual(app.told, [], `${on}, let go ${to - middle} px on`);
        await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
        await tick(1000);
      }
      // Not held so long, it is a press as ever.
      await app.down(app.m.find(on)!, middle, finger);
      await tick(100);
      await app.up(middle);
      assert.equal(app.told[0], 'open scene-20', on);
      cleanup();
    }
  }));

test('a finger held on an act opens its menu, as a right click does, and the act is not pressed as it lifts', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-2', view: { acts: ACTS } });
    const wide = (): number => parseFloat(app.m.find('.pu-scenes__sheet')!.style.width);
    const whole = wide();
    for (const form of ['.pu-scenes__act', '.pu-scenes__chip']) {
      const act$ = app.m.find<HTMLElement>(`${form}[data-pu-act="act-4"]`)!;
      const held = { ...finger, pointerId: 7 };
      await act(async () => pointer(act$, 'pointerdown', 400, held));
      await tick(450);
      const lines = [...dom.document.querySelectorAll('[role="menuitem"]')].map((line) => line.textContent!);
      assert.ok(lines.length === 1 && lines[0]!.startsWith('Fit the act'), `${form}: ${lines}`);
      await act(async () => pointer(act$, 'pointerup', 400, held));
      await act(async () => void act$.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
      assert.deepEqual([app.told, wide()], [[], whole], form);
      await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
      await tick(1000);
      await act(async () => pointer(act$, 'pointerdown', 400, held));
      await act(async () => pointer(act$, 'pointerup', 400, held));
      await act(async () => void act$.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
      assert.ok(wide() > 2 * whole, `${form}, pressed`);
      await act(async () => app.m.find<HTMLElement>('[aria-label="The whole film in view"]')!.click());
      app.told.length = 0;
    }
  }));

test('a finger that lifts before its hold, or takes the row of acts along, asks for no menu; nor does a right click beside the acts', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-2', view: { acts: ACTS } });
    const held = { ...finger, pointerId: 7 };
    const menus = (): number => dom.document.querySelectorAll('[role="menu"]').length;
    for (const [form, row] of [['.pu-scenes__act', '.pu-scenes__acts'], ['.pu-scenes__chip', '.pu-scenes__chips']] as const) {
      const on = app.m.find(`${form}[data-pu-act="act-4"]`)!;
      await act(async () => pointer(on, 'pointerdown', 400, held));
      await tick(200);
      await act(async () => pointer(on, 'pointerup', 400, held));
      await tick(400);
      assert.equal(menus(), 0, `${form}, lifted`);
      await act(async () => pointer(on, 'pointerdown', 400, held));
      await act(async () => pointer(on, 'pointermove', 380, held));
      await tick(500);
      assert.equal(menus(), 0, `${form}, taken along`);
      await act(async () => pointer(on, 'pointerup', 380, held));
      const broken: string[] = [];
      const hear = (event: Event): void => void broken.push((event as ErrorEvent).message);
      dom.addEventListener('error', hear);
      rightClick(app.m.find(row)!);
      dom.removeEventListener('error', hear);
      assert.deepEqual([menus(), broken], [0, []], `${row}, a right click`);
      rightClick(on);
      assert.equal(menus(), 1, `${form}, a right click`);
      await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
      await tick(1000);
    }
  }));

test('a second finger while a scene is carried puts it back', () =>
  withTimers(async (tick) => {
    const app = openFilm({ open: 'scene-2' });
    const { middle } = app.at(7);
    await app.down(app.tile(7), middle, finger);
    await tick(450);
    await app.move(middle + 60);
    await act(async () => pointer(app.tile(20), 'pointerdown', app.at(20).middle, { ...finger, pointerId: 2 }));
    assert.deepEqual(app.told, ['order back']);
    assert.deepEqual([app.having('data-lifted'), aside(app, 7)], [[], 0]);
  }));

test('two taps close together show the whole film again, and leave the moment where the first one put it', async () => {
  const app = openFilm({ open: 'scene-2' });
  await act(async () => app.m.find<HTMLElement>('[aria-label="Zoom in"]')!.click());
  const wide = (): number => parseFloat(app.m.find('.pu-scenes__sheet')!.style.width);
  const was = wide();
  const { middle } = app.at(9);
  await app.drag(app.tile(9), [middle], finger);
  const { flag, told } = { flag: app.flag(), told: app.told.length };
  await app.drag(app.tile(9), [middle], finger);
  assert.ok(wide() < was);
  near(app.at(1).to - app.at(1).from, 24, 0.01);
  assert.deepEqual([app.flag(), app.told.length], [flag, told]);
});

test('the keys wait while a hand holds the strip, and Esc is the hand’s', async () => {
  const app = openFilm({ scenes: WIDE, open: 'scene-37' });
  await act(async () => app.strip.focus());
  const end = endOf(app, 1);
  await app.down(app.grip(1), end);
  await app.move(end + 30);
  app.told.length = 0;
  for (const name of ['ArrowRight', 'End', 'Delete', 'Enter']) await app.key(name);
  await app.key('ArrowRight', { altKey: true });
  assert.deepEqual(app.told, []);
  let past = 0;
  const heard = (event: Event): void => void ((event as KeyboardEvent).key === 'Escape' && (past += 1));
  dom.addEventListener('keydown', heard);
  await act(async () => key(app.strip, 'keydown', 'Escape'));
  dom.removeEventListener('keydown', heard);
  assert.deepEqual([app.told, past], [['length scene-36 back to 9.7'], 0], 'and it goes no further');
});
