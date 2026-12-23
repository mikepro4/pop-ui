// A film in a Timeline that has markers, a span that loops and beats: they stand on the rows' moments, so nothing of them
// is drawn while the film stands there. Their keys are the page's, the ruler's menu has none of their lines, a drag of one
// is given back, and what the application asks of them is done; the rows back, all of it is there again.
import './dom.test-helper.ts';
import { cleanup, rightClick } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, useState, type JSX, type ReactNode } from 'react';
import { Beats } from './beats.ts';
import { down, mark, move, open, up, xAt, type Page } from './markers.test-helper.ts';
import { ScenesView } from './scenes-view.ts';
import { type } from './typist.test-helper.ts';
import { useKeys } from './use-keys.ts';

afterEach(cleanup);

/** The page's film, put in the rows' place and taken out of it, and what it was told. */
let film: (on: boolean) => void;
const told: string[] = [];
const say = (what: string) => (): void => void told.push(what);
function Film(): JSX.Element | null {
  const [on, setOn] = useState(false);
  film = (next) => act(() => setOn(next));
  const scenes = ['a', 'b', 'c'].map((id) => ({ id, name: `Scene ${id}`, seconds: 4 }));
  return on ? h(ScenesView, { scenes, open: 'b', onOpen: say('open'), onAdd: say('a scene added'), onRemove: say('a scene removed') }) : null;
}
/** Keys of the application's own, on the page. */
function Keys(): null {
  useKeys(['M', 'B', 'N'].map((keys) => ({ keys, run: say(keys) })));
  return null;
}
const M = ['', 'm', 'KeyM', 77] as const;
const B = ['', 'b', 'KeyB', 66] as const;
const N = ['', 'n', 'KeyN', 78] as const;
const BACKSPACE = ['', 'Backspace', 'Backspace'] as const;
const STAND = '.pu-markers, .pu-workarea, .pu-markers__lane, .pu-workarea__shade, .pu-beats__grid, .pu-beats__cut, .pu-timeline__measure';

function beside(): Page {
  told.length = 0;
  const moments: ReactNode = [h(Beats, { key: 'beats', tempo: { bpm: 120 }, cuts: [{ t: 1, label: 'In' }] }), h(Film, { key: 'film' })];
  return open({ time: 1, markers: [mark('a', 2)], area: { from: 0.5, to: 3 }, beside: moments, wrap: (page) => h(Fragment, null, page, h(Keys)) });
}

test('while a film stands in the rows’ place nothing of the markers, the loop and the beats is seen: their keys are the page’s, ⌫ is the film’s, the ruler’s menu has none of their lines; the acts go on, and the rows return with all of it', async () => {
  const p = beside();
  const counts = (): number[] => [p.told.markers.length, p.told.areas.length];
  const drawn = p.m.all(STAND).length;
  assert.ok(drawn >= 5, `${drawn}`);
  assert.equal(p.m.all('.pu-timeline__snap').length, 1);
  film(true);
  assert.equal(p.m.all(STAND).length, 0);
  assert.equal(p.m.all('.pu-timeline__snap').length, 0, 'nothing in the film holds by that switch');
  const strip = p.m.find('.pu-scenes__strip')!;
  act(() => strip.focus());
  for (const key of [M, B, N]) type(strip, key);
  assert.deepEqual([counts(), told], [[0, 0], ['M', 'B', 'N']], 'the page’s');
  type(strip, ['⇧', 'N', 'KeyN', 78]);
  // A marker chosen by an act, and a key of the film's: the scene goes, no marker does.
  await act(async () => p.acts.edit('a'));
  assert.equal(p.m.all('.pu-markerpopover').length, 0, 'there is no flag to open it beside');
  type(strip, BACKSPACE);
  assert.deepEqual([counts(), told.slice(3)], [[0, 0], ['a scene added', 'a scene removed']]);
  rightClick(p.m.find('.pu-scenes__ruler')!);
  const lines = p.m.all('[role^="menuitem"]').map((el) => el.textContent!);
  assert.ok(lines.length && !lines.some((line) => /marker|loop/i.test(line)), lines.join());
  type(p.m.find('[role="menu"]')!, ['', 'Escape', 'Escape']);
  await act(async () => p.acts.add(3));
  await act(async () => p.acts.loopTo(2));
  assert.deepEqual([p.now().markers.map((m) => m.t), p.now().area], [[2, 3], { from: 0.5, to: 2 }], 'what the application asks for is done');
  film(false);
  assert.equal(p.m.all('.pu-markers__tab').length, 2);
  assert.equal(p.m.all(STAND).length, drawn + 1, 'all that was there, and the line of the one added');
  assert.equal(p.m.all('.pu-markerpopover').length, 0, 'the name of one added unseen does not open now');
  assert.equal(p.m.all('.pu-timeline__snap').length, 1);
  const ruler = p.m.find('.pu-timeline__ruler')!;
  act(() => ruler.focus());
  type(ruler, N);
  assert.deepEqual([p.now().area, told.length], [{ from: 0.5, to: 1 }, 5], 'the timeline’s again');
});

test('a film that takes the rows’ place in the middle of a marker’s drag: the marker is given back, once, and nothing of the drag stays', async () => {
  const p = beside();
  await down(p.tab('a'), xAt(2) + 6);
  await move(xAt(2.6) + 6);
  assert.equal(p.root().getAttribute('data-dragging'), 'marker');
  film(true);
  assert.deepEqual(p.told.cancels, [[mark('a', 2)]]);
  assert.ok(!p.root().hasAttribute('data-dragging') && !p.root().hasAttribute('data-drag'));
  await up(xAt(2.6) + 6);
  film(false);
  assert.deepEqual([p.told.markers.length, p.told.cancels.length, p.now().markers], [0, 1, [mark('a', 2)]]);
  assert.equal(p.guide(), 'none');
});
