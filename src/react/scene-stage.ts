'use client';
// What of a film's strip moves while the hand moves, written straight to its elements: the scenes' places, the acts
// over them, the band of what is ready, the playhead with its flag and the length held by its end. React draws the
// same things where they come to rest; between two rests nothing is drawn by it. Whatever else follows the strip (its
// ruler, what is near enough to be drawn, a map of the whole) listens here.
import { whenWords } from './film-words.ts';
import { sceneCamera, scrollToShow, type FilmAnchor, type SceneCamera } from './scene-camera.ts';
import { lasting, samePlaces, type FilmMoment, type ScenePlaces } from './scene-places.ts';
import type { Making } from './scene-room.ts';
import { INSET } from './timeline-math.ts';

/** From this width a tile has its scene's name on it, and from this one its length. */
export const NAMED = 56;
export const TIMED = 96;
/** How much of what stands beside a scene shows when the view goes to it. */
const BESIDE = 24;
/** Nearer to a side of the view than this, a moment or a length written over its line may not fit in the middle of it. */
const WORDS = 60;

/** How a tile is drawn at its width: the number alone, the length too, wider than its scene lasts. */
export type TileLook = { narrow: boolean; timed: boolean; widened: boolean };

/** Where a tile stands on the sheet, `seam` px in from its scene's place at either side, and how it is drawn there. */
export function tileAt(places: ScenePlaces, i: number, seconds: number, seam: number): TileLook & { left: number; width: number } {
  const w = places.w[i] ?? 0;
  return { left: INSET + (places.x[i] ?? 0) + seam, width: Math.max(0, w - 2 * seam), narrow: w < NAMED, timed: w >= TIMED, widened: seconds * places.pps < w - 0.01 };
}

/** Where a run of scenes stands on the sheet, from its first to its last. */
export function runAt(places: ScenePlaces, from: number, to: number, seam = 0): { left: number; width: number } {
  const start = places.x[from] ?? 0;
  const end = (places.x[to] ?? 0) + (places.w[to] ?? 0);
  return { left: INSET + start + seam, width: Math.max(0, end - start - 2 * seam) };
}

export type FilmStage = {
  camera: SceneCamera;
  /** The elements, as they are drawn; each is written to only while it is there. The strip's own scroll is the view. */
  scroller: HTMLElement | null;
  sheet: HTMLElement | null;
  playhead: HTMLElement | null;
  flag: HTMLElement | null;
  label: HTMLElement | null;
  /** Tiles by their scene's place in the film; acts and runs of ready scenes by theirs. */
  tiles: Map<number, HTMLElement>;
  runs: Map<HTMLElement, { from: number; to: number }>;
  /** What a lane has standing on the cuts, by the scene before each. */
  cuts: ReadonlyMap<string, HTMLElement> | null;
  /** Everything here is on its way from where it stood, as scenes came or went (scene-room.ts); null: it is in its place. */
  making: Making | null;
  /** How far in from its scene's place a tile stands, at either side: half the room between two (--pu-scenes-gap). */
  seam: number;
  /** While scenes are carried: how far from its own place each stands, in px, by its place in the film; null: none is. */
  shifts: ReadonlyMap<number, number> | null;
  /** Two fingers are on the strip: it is the view that they move, and neither presses anything. */
  two: boolean;
  /** How a moment (in seconds of the film) is written on the flag. */
  write(seconds: number): string;
  /** Where the view stands on the sheet: known here, never asked of the page in the middle of a frame. */
  scroll(): number;
  scrollTo(left: number): void;
  /** Everything at its place, as the camera has it now. */
  paint(): void;
  /** The moment shown, and the way to show another; null: the film has none to show. */
  readonly moment: FilmMoment | null;
  show(moment: FilmMoment | null): void;
  /** The words over an end while it is held, in the middle of its place on the sheet; null: none. */
  tag(x: number | null, words?: string): void;
  zoomTo(zoom: number, anchor?: FilmAnchor): void;
  /** What a zoom from the keys keeps still: the playhead while it is in view, else the middle of the view. */
  anchor(): FilmAnchor;
  fitTo(from: number, to: number): void;
  /** Whether anything of a scene is in the view. */
  sees(i: number): boolean;
  /** Brings scenes, or the moment, into view, moving as little as it can. */
  reveal(from: number, to?: number): void;
  revealMoment(): void;
  /** Hears the strip each time it is drawn elsewhere: scrolled, zoomed, or its scenes at other places. */
  listen(heard: () => void): () => void;
  /** Hears the moment. */
  listenMoment(heard: (moment: FilmMoment | null) => void): () => void;
  /** The scroller scrolled: where it stands now is heard, and told, unless it was put there from here. */
  moved(): void;
  /** The strip has another size, or a box again: while the page hid it, it stood nowhere. It is put where it is known to stand. */
  resized(): void;
};

export function filmStage(): FilmStage {
  const camera = sceneCamera();
  const listeners = new Set<() => void>();
  const watchers = new Set<(moment: FilmMoment | null) => void>();
  let moment: FilmMoment | null = null;
  const tell = (): void => {
    for (const heard of [...listeners]) heard();
  };
  let scroller: HTMLElement | null = null;
  /**
   * Where the view stands on the sheet, as it was last put (to a fraction of a pixel) or last heard. To ask the element
   * instead would have a browser lay the page out each time, in the middle of what a frame writes.
   */
  let seen = 0;
  /** What the element made of that: a browser stands at whole pixels of the screen. Anything else is another's doing. */
  let stood = 0;
  /** Last of all that a change writes: here the page is laid out, once. */
  const put = (): void => {
    if (!scroller) return;
    scroller.scrollLeft = seen;
    stood = scroller.scrollLeft;
  };
  /** Where the length held by its end is written, on the sheet. */
  let tagged: number | null = null;
  /**
   * Puts words over their line, in its middle; and whole, at an end of the film and at a side of the view. Once the line
   * has left the view they go after it.
   */
  const over = (el: HTMLElement | null, x: number): void => {
    if (!el) return;
    const end = seen + camera.room;
    const from = x - seen < WORDS ? Math.min(x, seen) : 0;
    const to = end - x < WORDS ? Math.max(x, end) : camera.width;
    const at = `clamp(${from}px, calc(${x}px - 50%), calc(${to}px - 100%)) 0`;
    if (el.style.translate !== at) el.style.translate = at;
  };
  const placeWords = (): void => {
    if (moment) over(stage.flag, camera.xOf(moment));
    if (tagged !== null) over(stage.label, tagged);
  };
  const drawMoment = (): void => {
    const { playhead, flag } = stage;
    if (playhead) playhead.hidden = moment === null;
    if (flag) flag.hidden = moment === null;
    if (!moment) return;
    if (playhead) playhead.style.translate = `${camera.xOf(moment)}px 0`;
    if (flag) flag.textContent = stage.write(camera.axis.timeOf(moment));
    placeWords();
  };
  /** The strip as the camera now has it, and the view where it then stands. */
  const redraw = (left: number): void => {
    seen = scroller ? left : 0;
    stage.paint();
    put();
  };
  const stage: FilmStage = {
    camera,
    get scroller() {
      return scroller;
    },
    set scroller(el) {
      scroller = el;
      seen = stood = el?.scrollLeft ?? 0;
    },
    sheet: null,
    playhead: null,
    flag: null,
    label: null,
    tiles: new Map(),
    runs: new Map(),
    cuts: null,
    making: null,
    seam: 1,
    shifts: null,
    two: false,
    write: (seconds) => whenWords(seconds),
    scroll: () => seen,
    scrollTo(left) {
      if (!scroller) return;
      const to = camera.hem(left);
      if (to !== seen) {
        seen = to;
        placeWords();
        tell();
      }
      put();
    },
    paint() {
      const { sheet } = stage;
      if (!sheet) return;
      const { places, drawn } = camera;
      // Made for other places than these, or something is in a hand: it is over.
      if (stage.making && (stage.shifts || !samePlaces(stage.making.places, places))) stage.making.stop();
      const was = seen;
      seen = camera.hem(was);
      sheet.style.width = `${camera.width}px`;
      for (const [i, el] of stage.tiles) {
        const at = tileAt(places, i, drawn[i] ? lasting(drawn[i]) : 0, stage.seam);
        el.style.left = `${at.left}px`;
        el.style.width = `${at.width}px`;
        const aside = stage.shifts?.get(i);
        el.style.translate = aside ? `${aside}px` : '';
        el.toggleAttribute('data-narrow', at.narrow);
        el.toggleAttribute('data-timed', at.timed);
        el.toggleAttribute('data-widened', at.widened);
      }
      for (const [el, { from, to }] of stage.runs) {
        const at = runAt(places, from, to, stage.seam);
        el.style.left = `${at.left}px`;
        el.style.width = `${at.width}px`;
      }
      drawMoment();
      tell();
      stage.making?.join();
      // The sheet no longer reaches where the view stood: it goes back with the sheet's end.
      if (seen !== was) put();
    },
    get moment() {
      return moment;
    },
    show(next) {
      moment = next;
      drawMoment();
      for (const heard of [...watchers]) heard(next);
    },
    tag(x, words = '') {
      const { label } = stage;
      tagged = x;
      if (!label) return;
      label.hidden = x === null;
      label.textContent = words;
      placeWords();
    },
    zoomTo(zoom, anchor = stage.anchor()) {
      // Scenes in hand were measured at the scale they were taken at.
      if (!stage.shifts) redraw(camera.zoomTo(zoom, anchor));
    },
    anchor() {
      const at = moment ? camera.xOf(moment) - seen : -1;
      if (moment && at >= 0 && at <= camera.room) return { ...moment, at };
      return { ...camera.under(seen + camera.room / 2), at: camera.room / 2 };
    },
    fitTo(from, to) {
      redraw(camera.fitTo(from, to));
    },
    sees(i) {
      const { left, width } = runAt(camera.places, i, i);
      return left < seen + camera.room && left + width > seen;
    },
    reveal(from, to = from) {
      const at = runAt(camera.places, from, to);
      stage.scrollTo(scrollToShow(at.left, at.left + at.width, seen, camera.room, Math.min(BESIDE, Math.max(0, (camera.room - at.width) / 2))));
    },
    revealMoment() {
      if (!moment) return;
      const x = camera.xOf(moment);
      stage.scrollTo(scrollToShow(x, x, seen, camera.room, BESIDE));
    },
    listen(heard) {
      listeners.add(heard);
      return () => void listeners.delete(heard);
    },
    listenMoment(heard) {
      watchers.add(heard);
      return () => void watchers.delete(heard);
    },
    moved() {
      if (!scroller || scroller.scrollLeft === stood) return;
      seen = stood = scroller.scrollLeft;
      placeWords();
      tell();
    },
    resized: put,
  };
  return stage;
}
