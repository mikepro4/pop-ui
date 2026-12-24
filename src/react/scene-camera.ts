// How near a film's strip is drawn and where its scenes stand at that moment, kept outside React: a pinch, an act
// pressed and a length held by its end change it many times a second, and what draws the strip reads it after each.
// The strip begins and ends INSET px inside its sheet, as the lanes of a timeline do. No element is touched here: a
// change of zoom answers with where the view should then stand, and the view goes there.
import { filmAxis, lasting, placeAt, placeScenes, scaleToFill, widthAt, type FilmAxis, type FilmMoment, type Lasting as Timed, type ScenePlaces } from './scene-places.ts';
import { clamp, INSET, ZOOM_MAX, ZOOM_MIN } from './timeline-math.ts';

/** The widest a strip is drawn, in px: past it a browser no longer places things to a fraction of a pixel. */
export const STRIP_MOST = 2 ** 20;

/** What a zoom keeps still: a moment of the film, and the place in the view (px from its start) it stays at. */
export type FilmAnchor = FilmMoment & { at: number };

export type SceneCamera = {
  /**
   * The scenes, their least width and the view's width, as they are now. Another width keeps the zoom; other scenes
   * keep the pixels a second (a scene made longer does not redraw the rest at another scale), unless the whole film is
   * in view, which goes on filling it. True when anything stands elsewhere.
   */
  set(scenes: readonly Timed[], least: number, room: number): boolean;
  /**
   * Draws a scene as long as this while its end is held, every other as it was, at the scale of the press; null: over.
   * With `next`, the one after it as long as that: the cut between them is held, not the film's length. While either is
   * held the sheet gets no narrower: the view would go back with its end, and the scene go from under the hand. With
   * `under`, the next comes over it for as many seconds as that: the transition between them is held.
   */
  hold(scene: number, seconds: number | null, next?: number, under?: number): void;
  readonly places: ScenePlaces;
  readonly axis: FilmAxis;
  /** The scenes as they were given last; and as they are drawn: as given, but for the one held. */
  readonly given: readonly Timed[];
  readonly drawn: readonly Timed[];
  /** 1: the whole film in the view, or every scene as narrow as it may be. */
  readonly zoom: number;
  readonly most: number;
  readonly least: number;
  /** The view's width, and the sheet's under it. */
  readonly room: number;
  readonly width: number;
  /** Where a moment stands on the sheet, and the moment under a place on it. */
  xOf(moment: FilmMoment): number;
  under(x: number): FilmMoment;
  /** Draws at a zoom, and says where the view then stands to keep the anchor's moment at its place. */
  zoomTo(zoom: number, anchor: FilmAnchor): number;
  /** Draws a run of scenes as wide as the view (as near to that as the zoom goes), and says where the view then stands. */
  fitTo(from: number, to: number): number;
  /** The nearest place the view may stand to one asked for. */
  hem(scroll: number): number;
};

/** Where a view of `room` px, standing at `scroll`, goes to show a stretch with `margin` px beside it: as little as it can, and to its start when the stretch is wider than the view. */
export function scrollToShow(from: number, to: number, scroll: number, room: number, margin = 0): number {
  const lo = from - margin;
  const hi = to + margin;
  if (hi - lo > room || lo < scroll) return lo;
  return hi > scroll + room ? hi - room : scroll;
}

export function sceneCamera(): SceneCamera {
  let scenes: readonly Timed[] = [];
  let least = 0;
  let room = 0;
  let zoom = 1;
  /** The scene held by its end, how long it is drawn (with a cut, the one after it too), and the widest the sheet has been meanwhile. */
  let held: { scene: number; seconds: number; next: number | undefined; under: number | undefined; wide: number } | null = null;
  let drawn: readonly Timed[] = scenes;
  let places: ScenePlaces = placeScenes([], 0, 0);
  let axis: FilmAxis = filmAxis([], places);

  const inner = (): number => Math.max(1, room - 2 * INSET);
  /** The strip's width at a zoom of 1. */
  const base = (): number => Math.max(inner(), scenes.length * least);
  const most = (): number => Math.max(ZOOM_MAX, STRIP_MOST / base());
  const lengths = (from = 0, to = scenes.length - 1): number[] => scenes.slice(from, to + 1).map(lasting);
  const lay = (at: ScenePlaces, as: readonly Timed[]): void => {
    drawn = as;
    places = at;
    axis = filmAxis(as, at);
  };
  const place = (): void => {
    if (!held) return lay(placeScenes(scenes, base() * zoom, least), scenes);
    const { scene, seconds, next, under } = held;
    const as = scenes.map((s, i) => (i === scene ? { ...s, seconds, ...(under === undefined ? {} : { under }) } : i === scene + 1 && next !== undefined ? { ...s, seconds: next } : s));
    lay(placeAt(as, places.pps, least), as);
  };
  const zoomAs = (next: number): void => {
    zoom = clamp(next, ZOOM_MIN, most());
    place();
  };
  /** Other scenes, or other lengths, at the pixels a second they were drawn at; the whole film in view goes on filling it. */
  const keepScale = (): void => {
    if (zoom > 1 && places.pps > 0) zoom = widthAt(lengths(), places.pps, least) / base();
  };
  const xOf = ({ i, t }: FilmMoment): number => INSET + axis.place(i, t);
  const sheet = (): number => Math.max(places.total + 2 * INSET, held?.wide ?? 0);
  const hem = (scroll: number): number => clamp(scroll, 0, Math.max(0, sheet() - room));

  return {
    set(next, floor, width) {
      if (next === scenes && floor === least && width === room) return false;
      const were = places;
      const others = floor !== least || next.length !== scenes.length || next.some((s, i) => s.seconds !== scenes[i]!.seconds || s.under !== scenes[i]!.under);
      scenes = next;
      least = floor;
      room = width;
      if (held && held.scene >= next.length) held = null;
      if (others && !held) keepScale();
      zoomAs(zoom);
      return places.total !== were.total || places.x.length !== were.x.length || places.x.some((x, i) => x !== were.x[i] || places.w[i] !== were.w[i]);
    },
    hold(scene, seconds, next, under) {
      if (seconds !== null) {
        held = { scene, seconds, next, under, wide: sheet() };
        place();
      } else if (held) {
        held = null;
        keepScale();
        zoomAs(zoom);
      }
    },
    get places() {
      return places;
    },
    get axis() {
      return axis;
    },
    get given() {
      return scenes;
    },
    get drawn() {
      return drawn;
    },
    get zoom() {
      return zoom;
    },
    get most() {
      return most();
    },
    get least() {
      return least;
    },
    get room() {
      return room;
    },
    get width() {
      return sheet();
    },
    xOf,
    under: (x) => axis.momentUnder(x - INSET),
    zoomTo(next, anchor) {
      zoomAs(next);
      return hem(xOf(anchor) - anchor.at);
    },
    fitTo(from, to) {
      const run = lengths(from, to);
      const longest = Math.max(0, ...run);
      // The scale at which these scenes fill the view; too many for it at their least, the scale at which they all are.
      if (longest > 0) zoomAs(widthAt(lengths(), scaleToFill(run, inner(), least) ?? least / longest, least) / base());
      // Scenes of no length are drawn alike in a film of none, and at their least in any other, however near it is.
      else if (axis.length === 0 && run.length) zoomAs((scenes.length * inner()) / (run.length * base()));
      return hem(places.x[from] ?? 0);
    },
    hem,
  };
}
