// How a film's strip makes room. A scene that comes in, or goes, changes where every other stands and, with the whole film
// in view, how wide each is drawn. They are there at once, and whatever reads the strip reads that. What a person sees is
// each on its way from where it stood, with all that stands on it, in --pu-duration-open and by transforms alone: nothing
// is laid out on the way, and nothing waits for it. A press, a zoom or whatever else puts them elsewhere ends it. With less
// motion asked for the time is 0, and nothing is on its way.
import { durationOf } from './leaving.ts';
import type { ScenePlaces } from './scene-places.ts';
import { runAt, tileAt, type FilmStage } from './scene-stage.ts';

/** A strip as it stood: its scenes by their ids, their places, and how far along it the view was. */
export type Stood = { ids: readonly string[]; places: ScenePlaces; scroll: number };

/** Two places nobody can tell apart. */
const alike = (a: number, b: number): boolean => Math.abs(a - b) < 0.01;

/**
 * Where each scene sets off from, on the strip as it stood: one that was there, from its place; those that have come, from
 * between the two they came in between, which is a cut, or the room of what went from there. Null where nobody makes room:
 * the film is another one, or its scenes stand in another order (which may make it longer or shorter: a transition counts by the
 * two scenes it is between), or it is as long as it was and drawn at the same scale (one scene cut in two, one in the place of
 * another).
 */
export function roomFrom(was: Omit<Stood, 'scroll'>, now: Omit<Stood, 'scroll'>): ScenePlaces | null {
  const at = new Map(was.ids.map((id, i) => [id, i]));
  const { x, w, total, pps } = now.places;
  const stay = now.ids.flatMap((id) => at.get(id) ?? []);
  if (!stay.length || stay.some((i, n) => i < stay[n - 1]!) || (Math.abs(pps - was.places.pps) < 1e-9 && alike(total, was.places.total))) return null;
  const from = { x: [] as number[], w: [] as number[] };
  /** Where the last of them that was there ended. */
  let end = 0;
  for (let i = 0; i < now.ids.length; i += 1) {
    const stood = at.get(now.ids[i]!);
    if (stood !== undefined) {
      from.x.push(was.places.x[stood]!);
      from.w.push(was.places.w[stood]!);
      end = was.places.x[stood]! + was.places.w[stood]!;
      continue;
    }
    // All that came in one place, side by side as they now are.
    let next = i;
    while (next < now.ids.length && !at.has(now.ids[next]!)) next += 1;
    const room = Math.max(0, (next < now.ids.length ? was.places.x[at.get(now.ids[next]!)!]! : was.places.total) - end);
    const share = room / (x[next - 1]! + w[next - 1]! - x[i]! || 1);
    for (const first = x[i]!; i < next; i += 1) {
      from.x.push(end + (x[i]! - first) * share);
      from.w.push(w[i]! * share);
    }
    i -= 1;
  }
  return { ...from, total: was.places.total, pps: was.places.pps, widened: 0 };
}

type Stretch = { left: number; width: number };
/** The inverse of a scale on its way to 1, at as many moments as nobody sees between. */
const undone = (scale: number): string[] => [0, 0.25, 0.5, 0.75, 1].map((p) => `${1 / (scale + (1 - scale) * p)} 1`);

export type Making = {
  /** The places it is made for. */
  readonly places: ScenePlaces;
  /** What has been drawn on the strip since it began sets off with the rest. */
  join(): void;
  /** Everything in its place. */
  stop(): void;
};

/** Sends everything on the strip off from where it stood, as the strip has just been drawn. Null: nothing moves. */
export function makeRoom(stage: FilmStage, was: Stood, ids: readonly string[], ended: () => void): Making | null {
  const { camera, sheet, seam } = stage;
  const { places } = camera;
  const from = sheet && roomFrom(was, { ids, places });
  const duration = sheet ? durationOf(sheet, '--pu-duration-open') : 0;
  if (!from || !(duration > 0) || typeof sheet.animate !== 'function') return null;
  /** How far the view has gone along the strip meanwhile: what a person sees sets off from where it was seen. */
  const gone = stage.scroll() - was.scroll;
  // Somewhere else on the strip nothing that was in view is.
  if (Math.abs(gone) > camera.room) return null;
  const easing = sheet.ownerDocument.defaultView!.getComputedStyle(sheet).getPropertyValue('--pu-ease-out').trim() || 'ease-out';
  const runs: Animation[] = [];
  const sent = new Set<Element>();
  const send = (el: Element | null | undefined, frames: Keyframe[] | PropertyIndexedKeyframes): void => {
    if (!el) return;
    const run = el.animate(frames, { duration, easing });
    const { currentTime } = runs[0] ?? {};
    if (typeof currentTime === 'number' && currentTime > 0) run.currentTime = currentTime;
    runs.push(run);
  };
  const aside = (by: number): Keyframe[] => [{ transform: `translateX(${by}px)` }, { transform: 'none' }];
  /** From one stretch of the sheet to where it now stands. `words`: what is inside it and keeps its shape, by the side it holds to. */
  const stretch = (el: HTMLElement, old: Stretch, now: Stretch, words: readonly [selector: string, origin: string][]): void => {
    const left = old.left + gone;
    // It was nowhere: it comes into view between the two that go apart.
    if (old.width < 1) {
      send(el, [{ transform: `translateX(${left - now.left}px)`, clipPath: 'inset(-2px 100% -2px -2px)' }, { transform: 'none', clipPath: 'inset(-2px)' }]);
      return;
    }
    const scale = old.width / now.width;
    if (alike(left, now.left) && alike(old.width, now.width)) return;
    send(el, [{ transform: `translateX(${left + old.width / 2 - now.left - now.width / 2}px) scaleX(${scale})` }, { transform: 'none' }]);
    if (Math.abs(scale - 1) < 0.01) return;
    for (const [selector, transformOrigin] of words) for (const word of el.querySelectorAll(selector)) send(word, { scale: undone(scale), transformOrigin: [transformOrigin, transformOrigin] });
    // A picture is not stretched: it is drawn larger, or as large as it will be, and cut where its tile is.
    for (const picture of el.querySelector('.pu-scenes__picture')?.children ?? []) send(picture, { scale: scale > 1 ? [`1 ${scale}`, '1 1'] : undone(scale) });
  };
  const join = (): void => {
    const news = (el: Element): boolean => !sent.has(el) && Boolean(sent.add(el));
    for (const [i, el] of stage.tiles) {
      if (!news(el)) continue;
      const side = el.hasAttribute('data-narrow') ? '50% 50%' : '0 50%';
      stretch(el, tileAt(from, i, 0, seam), tileAt(places, i, 0, seam), [['.pu-scenes__said, .pu-scenes__mark', side], ['.pu-scenes__length', '100% 50%']]);
    }
    for (const [el, { from: first, to }] of stage.runs) if (news(el)) stretch(el, runAt(from, first, to, seam), runAt(places, first, to, seam), [['.pu-scenes__act-words', '0 50%']]);
    /** How far from its place something at the end of scene `i` stood. */
    const cut = (i: number): number => from.x[i]! + from.w[i]! + gone - places.x[i]! - places.w[i]!;
    for (const [scene, el] of stage.cuts ?? []) {
      const i = ids.indexOf(scene);
      if (i < 0 || !news(el)) continue;
      const by = aside(cut(i));
      send(el, from.w[i]! < 1 ? [{ ...by[0], opacity: 0 }, by[1]!] : by);
    }
    const { moment } = stage;
    if (!moment || !(places.w[moment.i]! > 0)) return;
    const { left, width } = runAt(places, moment.i, moment.i);
    const x = camera.xOf(moment);
    const by = runAt(from, moment.i, moment.i).left + ((x - left) / width) * from.w[moment.i]! + gone - x;
    for (const el of [stage.playhead, stage.flag]) if (el && news(el)) send(el, aside(by));
  };
  join();
  if (!runs[0]) return null;
  const making: Making = {
    places,
    join,
    stop() {
      runs[0]!.onfinish = null;
      for (const run of runs) run.cancel();
      ended();
    },
  };
  runs[0].onfinish = making.stop;
  return making;
}
