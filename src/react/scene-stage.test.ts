// What of a film's strip is written straight to its elements: each tile at its place, the acts, the moment with its
// flag, a zoom that keeps a moment still, and what listens.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { dom } from './dom.test-helper.ts';
import { FILM } from './film.test-helper.ts';
import { filmStage, runAt, tileAt, type FilmStage } from './scene-stage.ts';
import { INSET } from './timeline-math.ts';

const { document } = dom;
afterEach(() => document.body.replaceChildren());

const px = (value: string): number => Number.parseFloat(value);
/** A browser keeps a length to a few decimals: the same to a thousandth of a pixel. */
const near = (a: number, b: number, words?: string): void => assert.ok(Math.abs(a - b) < 1e-3, `${words ?? ''} ${a} and ${b}`);
const box = (): HTMLElement => document.body.appendChild(document.createElement('div')) as unknown as HTMLElement;

/** A stage over the film of 45 scenes, 1,100 px of it in view, with a tile for each scene. */
function set(least = 24): FilmStage {
  const stage = filmStage();
  stage.scroller = box();
  stage.sheet = box();
  stage.playhead = box();
  stage.flag = box();
  for (const i of FILM.keys()) stage.tiles.set(i, box());
  stage.camera.set(FILM, least, 1100);
  stage.paint();
  return stage;
}

test('every tile stands 1 px in from its scene, says how it is drawn, and the sheet is as wide as the strip', () => {
  const stage = set();
  const { places } = stage.camera;
  near(px(stage.sheet!.style.width), places.total + 2 * INSET);
  for (const [i, el] of stage.tiles) {
    near(px(el.style.left), INSET + places.x[i]! + 1);
    near(px(el.style.width), places.w[i]! - 2);
    assert.equal(el.hasAttribute('data-narrow'), places.w[i]! < 56);
    assert.equal(el.hasAttribute('data-timed'), places.w[i]! >= 96);
  }
  assert.ok([...stage.tiles.values()].some((el) => el.hasAttribute('data-widened')), 'some are wider than they last');
  // Drawn at the scale of the film, none is.
  stage.camera.set(FILM, 0, 1100);
  stage.paint();
  assert.ok([...stage.tiles.values()].every((el) => !el.hasAttribute('data-widened')));
});

test('a scene that lasts what its width says is not marked as widened by a rounding', () => {
  assert.equal(tileAt({ x: [0], w: [30.000000004], total: 30, pps: 10, widened: false } as never, 0, 3, 1).widened, false);
  assert.equal(tileAt({ x: [0], w: [30.2], total: 30.2, pps: 10, widened: true } as never, 0, 3, 1).widened, true);
});

test('an act stands over its scenes, and moves with them', () => {
  const stage = set();
  const act = box();
  stage.runs.set(act, { from: 5, to: 13 });
  stage.paint();
  const { places } = stage.camera;
  near(px(act.style.left), INSET + places.x[5]! + 1);
  near(px(act.style.left) + px(act.style.width), INSET + places.x[13]! + places.w[13]! - 1);
  const was = px(act.style.width);
  stage.zoomTo(3);
  assert.ok(px(act.style.width) > was);
  assert.deepEqual(runAt(places, 0, FILM.length - 1), { left: INSET, width: places.total });
});

test('scenes that make room stand aside of their places, and come back to them', () => {
  const stage = set();
  stage.shifts = new Map([
    [4, -60],
    [5, 31.5],
  ]);
  stage.paint();
  assert.equal(stage.tiles.get(4)!.style.translate, '-60px');
  assert.equal(stage.tiles.get(5)!.style.translate, '31.5px');
  assert.equal(stage.tiles.get(6)!.style.translate, '');
  near(px(stage.tiles.get(4)!.style.left), INSET + stage.camera.places.x[4]! + 1, 'its place is its own');
  stage.shifts = null;
  stage.paint();
  assert.equal(stage.tiles.get(4)!.style.translate, '');
});

test('the moment is written straight on the playhead, its flag in the film’s own time', () => {
  const stage = set();
  const heard: (number | null)[] = [];
  const stop = stage.listenMoment((moment) => heard.push(moment && moment.i));
  assert.equal(stage.playhead!.hidden, true, 'nothing to show yet');
  stage.show({ i: 6, t: 0.5 });
  const x = stage.camera.xOf({ i: 6, t: 0.5 });
  assert.equal(stage.playhead!.hidden, false);
  near(px(stage.playhead!.style.translate), x);
  assert.equal(stage.flag!.textContent, (stage.camera.axis.starts[6]! + 0.5).toFixed(2));
  // It stays on its moment as the strip is drawn nearer.
  stage.zoomTo(4);
  near(px(stage.playhead!.style.translate), stage.camera.xOf({ i: 6, t: 0.5 }));
  assert.notEqual(stage.camera.xOf({ i: 6, t: 0.5 }), x);
  stop();
  stage.show(null);
  assert.equal(stage.playhead!.hidden, true);
  assert.equal(stage.flag!.hidden, true);
  assert.deepEqual(heard, [6]);
});

/** Where words `wide` px wide stand by their style: its least, its middle and its most, as a browser works them out. */
function leftOf(el: HTMLElement, wide: number): number {
  const [least, x, most] = [...el.style.translate.matchAll(/(-?[\d.]+)px/g)].map(([, n]) => Number(n)) as [number, number, number];
  return Math.max(least, Math.min(x - wide / 2, most - wide));
}

test('the flag is whole at an end of the film and at a side of the view; once its line has left the view it goes after it', () => {
  const stage = set();
  const flag = (): number => leftOf(stage.flag!, 40) - stage.scroll();
  const line = (): number => px(stage.playhead!.style.translate) - stage.scroll();
  stage.show({ i: 0, t: 0 });
  assert.deepEqual([line(), flag()], [INSET, 0], 'the film’s start');
  stage.show({ i: 44, t: FILM[44]!.seconds });
  near(flag(), 1100 - 40, 'its end');
  stage.show({ i: 20, t: 1 });
  near(flag(), line() - 20, 'in the middle of its line');
  // An act fitted under a finger has its first scene, and the playhead, at the side of the view.
  stage.fitTo(5, 13);
  stage.show({ i: 5, t: 0 });
  near(line(), INSET);
  near(flag(), 0, 'whole');
  // Scrolled by hand: the line leaves, and its words after it, with no jump.
  const start = stage.scroll();
  let was = flag();
  for (let by = 0; by <= 80; by += 1) {
    stage.scroller!.scrollLeft = start + by;
    stage.moved();
    assert.ok(was - flag() >= -1e-6 && was - flag() <= 1 + 1e-6, `at ${by} px it moved ${was - flag()}`);
    was = flag();
  }
  near(flag(), line(), 'after its line');
  assert.ok(flag() < -40, 'and out of the view');
  // The other side, and the words of a length held by its end.
  stage.label = box();
  stage.scrollTo(0);
  stage.tag(1100 - 5, '3.2 s');
  near(leftOf(stage.label, 50), 1100 - 50);
  stage.scrollTo(300);
  near(leftOf(stage.label, 50), 1100 - 5 - 25, 'the view has gone on: in the middle again');
});

test('a zoom keeps the playhead where it stands in the view, or the middle of the view when it is not in it', () => {
  const stage = set();
  stage.show({ i: 20, t: 0 });
  const at = stage.camera.xOf({ i: 20, t: 0 }) - stage.scroll();
  stage.zoomTo(5);
  assert.ok(Math.abs(stage.camera.xOf({ i: 20, t: 0 }) - stage.scroll() - at) < 1e-6);
  // The playhead at the film's start, the view far from it: the middle stays.
  stage.show({ i: 0, t: 0 });
  const middle = stage.camera.under(stage.scroll() + 550);
  stage.zoomTo(8);
  assert.ok(Math.abs(stage.camera.xOf(middle) - stage.scroll() - 550) < 1e-6);
});

/** A scroller as a browser has it: it stands at whole pixels, no further than its sheet goes; what it is asked and told is written down. */
function browserLike(stage: FilmStage): { log: string[]; by(px: number): void } {
  const log: string[] = [];
  let at = 0;
  Object.defineProperty(stage.scroller!, 'scrollLeft', {
    configurable: true,
    get: () => (log.push('asked'), at),
    set(to: number) {
      log.push('put');
      at = Math.round(Math.max(0, Math.min(to, px(stage.sheet!.style.width) - 1100)));
    },
  });
  return { log, by: (more) => void (at += more) };
}

test('where the view stands is known and not asked: a zoom writes everything first, tells whoever listens where it goes, and puts the view last, once', () => {
  const stage = set();
  const { log } = browserLike(stage);
  stage.show({ i: 20, t: 0 });
  const stop = stage.listen(() => log.push(`told ${stage.camera.zoom} ${Math.round(stage.scroll())}`));
  stage.zoomTo(3);
  const there = Math.round(stage.scroll());
  assert.ok(there > 500);
  assert.deepEqual(log.splice(0), [`told 3 ${there}`, 'put', 'asked']);
  stage.fitTo(5, 13);
  assert.deepEqual([log.length, log.at(-2), log.at(-1)], [3, 'put', 'asked']);
  log.length = 0;
  // Drawn again where it stands, the moment shown, what a zoom would keep still: the page is not asked at all.
  stage.paint();
  stage.show({ i: 21, t: 0.5 });
  stage.anchor();
  assert.deepEqual(log.filter((said) => !said.startsWith('told')), []);
  stop();
});

test('the view keeps the fractions a browser rounds away: a slow run goes on, and a pinch of many steps keeps its moment under the fingers', () => {
  const stage = set();
  browserLike(stage);
  stage.zoomTo(6);
  stage.scrollTo(0);
  for (let i = 0; i < 10; i += 1) stage.scrollTo(stage.scroll() + 0.3);
  near(stage.scroll(), 3);
  assert.equal(stage.scroller!.scrollLeft, 3);
  stage.scrollTo(2000);
  const under = stage.camera.under(stage.scroll() + 417);
  for (let i = 0; i < 200; i += 1) stage.zoomTo(stage.camera.zoom * (i % 2 ? 1.013 : 1.009), { ...stage.camera.under(stage.scroll() + 417), at: 417 });
  assert.ok(Math.abs(stage.camera.xOf(under) - stage.scroller!.scrollLeft - 417) <= 0.51, `${stage.camera.xOf(under) - stage.scroller!.scrollLeft}`);
});

test('what it put there itself is not told twice; what a hand scrolled is heard', () => {
  const stage = set();
  const { by } = browserLike(stage);
  stage.zoomTo(6, { i: 0, t: 0, at: 0 });
  const told: number[] = [];
  const stop = stage.listen(() => told.push(stage.scroll()));
  stage.scrollTo(700.4);
  assert.deepEqual(told.splice(0), [700.4]);
  stage.moved();
  stage.scrollTo(700.4);
  assert.deepEqual([told, stage.scroll()], [[], 700.4], 'its own, rounded by the browser');
  by(1);
  stage.moved();
  assert.deepEqual([told.splice(0), stage.scroll()], [[701], 701]);
  stop();
});

test('a sheet that no longer reaches the view takes it back with its end, and says so once', () => {
  const stage = set();
  const { log } = browserLike(stage);
  stage.zoomTo(4);
  stage.scrollTo(1e6);
  const was = stage.scroll();
  near(was, stage.camera.width - 1100);
  const told: number[] = [];
  const stop = stage.listen(() => told.push(stage.scroll()));
  log.length = 0;
  // Its last scene held shorter, the sheet still reaches; the film itself so much shorter, it does not.
  const seconds = FILM[44]!.seconds / 2;
  stage.camera.hold(44, seconds);
  stage.paint();
  assert.deepEqual([stage.scroll(), log.splice(0)], [was, []]);
  told.length = 0;
  stage.camera.hold(44, null);
  stage.camera.set([...FILM.slice(0, 44), { seconds }], 24, 1100);
  stage.paint();
  assert.ok(stage.scroll() < was - 10);
  near(stage.scroll(), stage.camera.width - 1100);
  assert.deepEqual([told.length, told[0], log], [1, stage.scroll(), ['put', 'asked']]);
  assert.equal(stage.scroller!.scrollLeft, Math.round(stage.scroll()));
  stop();
});

test('hidden by the page a strip stands nowhere; with a box again it is put where it stood, and nobody is told', () => {
  const stage = set();
  stage.zoomTo(6, { i: 0, t: 0, at: 0 });
  stage.scrollTo(900);
  const told: number[] = [];
  const stop = stage.listen(() => told.push(stage.scroll()));
  // What a browser that forgets makes of it, with no word of it.
  stage.scroller!.scrollLeft = 0;
  stage.resized();
  assert.deepEqual([stage.scroller!.scrollLeft, stage.scroll(), told], [900, 900, []]);
  stage.moved();
  assert.deepEqual(told, []);
  stop();
});

test('while scenes are in hand the strip keeps its scale: they were measured at it', () => {
  const stage = set();
  const { width } = stage.camera;
  stage.shifts = new Map([[3, 40]]);
  stage.zoomTo(4);
  assert.deepEqual([stage.camera.zoom, stage.camera.width], [1, width]);
  stage.shifts = null;
  stage.zoomTo(4);
  near(stage.camera.zoom, 4);
});

test('with no strip there is no view: it stands at the start, and where the next strip does', () => {
  const stage = set();
  stage.zoomTo(6, { i: 0, t: 0, at: 0 });
  stage.scrollTo(900);
  stage.scroller = null;
  assert.equal(stage.scroll(), 0);
  stage.scrollTo(300);
  stage.zoomTo(8, { i: 20, t: 0, at: 0 });
  stage.moved();
  assert.equal(stage.scroll(), 0);
  const next = box();
  next.scrollLeft = 120;
  stage.scroller = next;
  assert.equal(stage.scroll(), 120);
});

test('a scene out of view is brought in with some of its neighbour, one in view moves nothing', () => {
  const stage = set();
  stage.zoomTo(6, { i: 0, t: 0, at: 0 });
  const told: number[] = [];
  const stop = stage.listen(() => told.push(stage.scroll()));
  stage.reveal(30);
  const at = runAt(stage.camera.places, 30, 30);
  assert.ok(at.left >= stage.scroll() && at.left + at.width <= stage.scroll() + 1100);
  assert.ok(stage.scroll() + 1100 - (at.left + at.width) >= 23.9, 'and 24 px beside it');
  const was = stage.scroll();
  stage.reveal(30);
  assert.equal(stage.scroll(), was);
  stage.show({ i: 44, t: 1 });
  stage.revealMoment();
  const x = stage.camera.xOf({ i: 44, t: 1 });
  assert.ok(x >= stage.scroll() && x <= stage.scroll() + 1100);
  stage.fitTo(5, 13);
  assert.ok(Math.abs(runAt(stage.camera.places, 5, 13).left - INSET - stage.scroll()) < 1, 'an act fitted begins at the view’s start');
  assert.ok(told.length > 0, 'whoever listens hears the strip drawn elsewhere');
  stop();
});
