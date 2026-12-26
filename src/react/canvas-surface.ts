// Where a picture stands in its area, kept outside React: the view as it is now (ahead of what React has drawn, while a
// hand or the keys move it), the area as it was last measured, and who follows it. One for each CanvasView. What stands on
// the picture (a selection, a read-out, a ruler, somebody else's pointer) asks it and measures nothing itself: the area
// is measured once a frame at most, and everything that follows the view is placed in the one frame that draws it.
import { DURATIONS } from '../styles/motion.ts';
import {
  canPan,
  fitScale,
  fromPage,
  heldView,
  holdLook,
  isFitted,
  keepView,
  LIMITS,
  lookAt,
  lookBetween,
  lookOf,
  nextScale,
  panLook,
  restLook,
  toPage,
  toPixels,
  toUnits,
  viewOf,
  zoomLook,
  type Area,
  type Box,
  type Limits,
  type FramePlace,
  type Point,
  type Size,
} from './canvas-math.ts';
import { lessMotion } from './ease-draw.ts';
import { FIT, type View } from './frame-view.ts';

/** What moved a view, as `onView` is told it. */
export type HowSeen = 'pinch' | 'pan' | 'keys' | 'fit' | 'resize';

/** The picture as it is drawn now. Read it when it is needed: the next frame may have another. */
export type CanvasDrawn = {
  /** The area's pixels one unit of the frame takes, and where the frame's corner stands in the area. */
  place: FramePlace;
  area: Area;
  frame: Size;
};

/** The view at rest, for what React draws by it. */
export type Settled = { view: View; scale: number };

/** How long after its last event a wheel or a change of size is over (ms). */
const SETTLES_AFTER = 180;

export type Surface = {
  /** The layer over the picture, in the area's own pixels, that the parts standing on it are drawn in. Null until then. */
  readonly over: HTMLElement | null;
  readonly element: HTMLElement | null;
  /** Null until the area is measured. */
  drawn(): CanvasDrawn | null;
  /** The same, the area's place in the page measured anew: once a frame, however often it is asked. */
  measured(): CanvasDrawn | null;
  /** Changes when a gesture of the view has ended, never while one goes on. */
  settled(): Settled;
  /** Hears `settled` and `over` change. */
  subscribe(listener: () => void): () => void;
  /** Calls `place` now, and once in every frame that draws the picture elsewhere. Outside React. */
  follow(place: (now: CanvasDrawn) => void): () => void;
  /** Draws now what waits for its frame. Says whether anything did. */
  flush(): boolean;
  /** The view is being moved now, by fingers, a wheel or a hand. */
  readonly moving: boolean;

  toFrame(page: Point): Point;
  toScreen(at: Point): Point;
  /** The zooms of the keys and the menu, about the middle: eased, and told at once. */
  step(up: boolean): void;
  zoomTo(scale: number, about?: Point): void;
  fit(): void;
  /** Whether there is a box to zoom to. */
  zoomToSelection(): boolean;
  /** Names the box ⇧ 2 shows, while a part has one; `first`, before any other. */
  selection(box: () => Box | null, first?: boolean): () => void;
  selected(): Box | null;
  /** What is chosen stands elsewhere, or is something else: told by the part that has it, as it draws it. */
  tellSelected(): void;
  /** Hears that, outside React. */
  hearSelected(listener: () => void): () => void;

  /** Moves the view as a hand does. It is over when `rest` is called, or `SETTLES_AFTER` its last move with `soon` (a
   *  wheel's: under a hand that has the view it is the hand's to end). */
  pan(dx: number, dy: number, soon?: boolean): boolean;
  /** Zooms about a point of the area. */
  zoomBy(factor: number, about: Point, soon?: boolean): void;
  /** The view is a hand's, and stands where it is put until `rest`. */
  hold(): void;
  rest(): void;
  /** Back to the view as the application has it, and nothing told of the hand. */
  release(): void;
  /** What still eases is there. */
  land(): void;
  /** A hand is on the picture: until `unpin`, only that hand moves it. What the press chose may open a panel beside the
   *  picture, or a sheet under it: the picture stays where it is in the page, under the hand, and is fitted to its new area
   *  as the hand lets go. A zoom that is asked for waits as long; a view that is given, until something is dragged
   *  (`drags`): from then on the application may scroll the picture, and what is dragged stays under the hand. So may the
   *  page (`scrolled`): it takes the picture along, where anything else that pushes its area does not. */
  pin(drags: () => boolean, scrolled: () => boolean): void;
  unpin(): void;
  /** How far the picture has been moved in its area, so far, to stand still in the page under a hand. A hand that counts in
   *  the area's pixels takes it off: that way is not its own. */
  readonly shifted: Point;

  attach(area: HTMLElement, over: HTMLElement): () => void;
  /** What React gives, after each drawing of the view. */
  give(frame: Size, limits: Limits): void;
  show(view: View): void;
  /** Who hears a view a gesture has ended at, and the true scale it stood at before. */
  told: (view: View, how: HowSeen, before: number) => void;
};

const sameView = (a: View, b: View): boolean => Math.abs(a.zoom / b.zoom - 1) < 1e-6 && Math.abs(a.x - b.x) < 1e-7 && Math.abs(a.y - b.y) < 1e-7;
const sameLook = (a: FramePlace, b: FramePlace): boolean => Math.abs(a.scale / b.scale - 1) < 1e-6 && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
/** The chrome's way out (cubic-bezier 0.22, 1, 0.36, 1), as an arithmetic. */
const eased = (part: number): number => 1 - (1 - part) ** 5;
const px = (n: number): string => `${Math.round(n * 1000) / 1000}px`;

/** Where an element stands and how it is drawn. One laid out at 1000.5 px says 1001 as its own whole pixels: that is no
 *  scale, and the half is kept. */
export function areaOf(element: HTMLElement): Area | null {
  const rect = element.getBoundingClientRect();
  if (!(rect.width > 0 && rect.height > 0)) return null;
  const scaled = (drawn: number, own: number): number => (own > 0 && Math.abs(drawn - own) >= 1 ? drawn / own : 1);
  const [scaleX, scaleY] = [scaled(rect.width, element.offsetWidth), scaled(rect.height, element.offsetHeight)];
  return { left: rect.left, top: rect.top, scaleX, scaleY, width: rect.width / scaleX, height: rect.height / scaleY };
}

/** `first` is the view it will be given: what is said of it before it is drawn (on a server). */
export function createSurface(first: View = FIT): Surface {
  let page: { area: HTMLElement; over: HTMLElement; window: Window } | null = null;
  let frame: Size = { width: 1, height: 1 };
  let limits: Limits = LIMITS;
  let area: Area | null = null;
  /** The view as it was last given or told; and where it is now, which a gesture is ahead of. */
  let view: View = first;
  let look: FramePlace | null = null;
  let drawn: CanvasDrawn | null = null;
  let settled: Settled = { view: first, scale: 1 };

  /** What moves the view now, where it was before, where it was drawn (the frame's corner on a whole pixel: the hand
   *  moves what it sees), and what says it is over. */
  let going: { by: 'hand' | 'resize'; from: FramePlace; drawn: FramePlace; timer: ReturnType<typeof setTimeout> | undefined } | null = null;
  /** Where a hand that holds the view would have it, limits or not, and the point it last zoomed about: the picture comes
   *  as near as it may stand, so what is under a finger is under it again as soon as it can be. A wheel has no such place. */
  let hand: { look: FramePlace; about: Point } | null = null;
  let glide: { from: FramePlace; to: FramePlace; start: number | null } | null = null;
  /** While a hand is on the picture: the frame and the area it was pinned in, whether either has another size by now, how far
   *  the picture's corner has been moved in the area to stay where it was in the page; and what was given meanwhile, and the
   *  zoom asked for after it. */
  let pinned: { frame: Size; area: Area; drags: () => boolean; scrolled: () => boolean; late: boolean; by: Point; given: View | null; then: (() => void) | null } | null = null;
  let shifted: Point = { x: 0, y: 0 };
  let frameAsked = 0;
  /** The frame in which the area has been measured, until it is over. */
  let measuredIn = 0;

  const listeners = new Set<() => void>();
  const followers = new Set<(now: CanvasDrawn) => void>();
  let boxes: (() => Box | null)[] = [];
  const hearing = new Set<() => void>();

  const tellAll = (): void => {
    for (const listener of [...listeners]) listener();
  };
  const aim = (): FramePlace | null => glide?.to ?? look;
  /** What React draws by is where the view is, or is on its way to. */
  const publish = (): void => {
    const at = aim();
    if (!at || !area) return;
    const next: Settled = { view: viewOf(at, frame, area), scale: at.scale };
    if (settled.scale === next.scale && sameView(settled.view, next.view)) return;
    settled = next;
    tellAll();
  };

  const viewing = (): boolean => going?.by === 'hand';

  /** Draws the picture where it is now, and everything that stands on it. */
  const paint = (): void => {
    if (!page || !area || !look) return;
    // At rest the frame's corner is on a whole pixel of the screen, so a picture of whole units is sharp.
    const at = viewing() || glide ? look : restLook(look, area, page.window.devicePixelRatio || 1);
    drawn = { place: at, area, frame };
    const { style } = page.area;
    style.setProperty('--pu-view-zoom', String(Math.round(at.scale * 1e7) / 1e7));
    style.setProperty('--pu-view-x', px(at.x));
    style.setProperty('--pu-view-y', px(at.y));
    page.area.toggleAttribute('data-placed', true);
    page.area.toggleAttribute('data-viewing', viewing());
    page.area.toggleAttribute('data-fitted', isFitted(glide?.to ?? look, frame, area));
    for (const place of [...followers]) place(drawn);
  };
  const ask = (): void => {
    if (!page || frameAsked) return;
    frameAsked = page.window.requestAnimationFrame((time) => {
      frameAsked = 0;
      if (glide) {
        glide.start ??= time;
        // The frame it is asked in is already part of the way.
        const part = Math.min(1, (time - glide.start + 1000 / 60) / DURATIONS.open);
        look = lookBetween(glide.from, glide.to, eased(part));
        if (part >= 1) glide = null;
        else ask();
      }
      paint();
    });
  };
  /** Drawn at once, in place of the frame asked for. */
  const paintNow = (): void => {
    if (page && frameAsked) page.window.cancelAnimationFrame(frameAsked);
    frameAsked = 0;
    paint();
  };
  /** Stands there at once, whatever was on its way. A hand that has the view goes on from there. */
  const put = (at: FramePlace): void => {
    glide = null;
    look = at;
    if (going) going.from = at;
    if (hand) hand.look = at;
    paintNow();
  };

  const measure = (): void => {
    const next = page && areaOf(page.area);
    if (!next) return;
    const before = area;
    area = next;
    if (!before || !look) {
      view = heldView(view, frame, area, limits);
      look = lookOf(view, frame, area);
      paintNow();
      publish();
      return;
    }
    const sized = before.width !== next.width || before.height !== next.height;
    const pushed = sized || ((before.left !== next.left || before.top !== next.top) && !pinned?.scrolled());
    if (pinned && pushed) stay({ x: (before.left - next.left) / next.scaleX, y: (before.top - next.top) / next.scaleY });
    else if (sized) refit({ frame, area: before });
    else if (drawn) drawn = { ...drawn, area };
  };
  /** Under a hand the picture is where it was in the page, though the area's corner is not. */
  const stay = (by: Point): void => {
    pinned!.late = true;
    pinned!.by = { x: pinned!.by.x + by.x, y: pinned!.by.y + by.y };
    shifted = { x: shifted.x + by.x, y: shifted.y + by.y };
    // The end of a change of size is said once it is seen.
    if (going?.by === 'resize') clearTimeout(going.timer);
    put({ ...look!, x: look!.x + by.x, y: look!.y + by.y });
  };
  /** Whether a zoom that is asked for waits: only the hand that is on the picture moves it. */
  const waits = (zoom: () => void): boolean => {
    if (pinned) pinned.then = zoom;
    return pinned !== null;
  };
  /** The area or the frame has another size: a fitted view stays fitted, any other keeps its scale and its middle. */
  const refit = (before: { frame: Size; area: Area }): void => {
    if (!area || !look) return;
    // Drawn before the browser shows the new size: the picture never jumps after it.
    put(lookOf(keepView(viewOf(aim()!, before.frame, before.area), before, { frame, area }, limits), frame, area));
    if (!going) going = { by: 'resize', from: look, drawn: look, timer: undefined };
    if (going.by === 'resize') soon();
  };

  const soon = (): void => {
    if (!going) return;
    clearTimeout(going.timer);
    going.timer = setTimeout(rest, SETTLES_AFTER);
  };
  const begin = (): void => {
    // A wheel takes the view over from the keys where they have brought it.
    glide = null;
    if (going?.by === 'resize') rest();
    if (going) return;
    going = { by: 'hand', from: look!, drawn: drawn!.place, timer: undefined };
    look = going.drawn;
  };
  const rest = (): void => {
    const was = going;
    if (!was) return;
    clearTimeout(was.timer);
    going = hand = null;
    if (!area || !look) return;
    // Held and not moved, it is where it was.
    if (was.by === 'hand' && sameLook(look, was.drawn)) look = was.from;
    const next = viewOf(look, frame, area);
    paintNow();
    if (sameView(next, view)) publish();
    // Fingers that moved the picture and left it as large as it was have panned.
    else tell(next, was.by === 'resize' ? 'resize' : Math.abs(look.scale / was.from.scale - 1) > 1e-6 ? 'pinch' : 'pan');
  };
  /** As near to what a hand asks for as the picture may stand. */
  const near = (to: FramePlace, about: Point): FramePlace => zoomLook(to, to.scale, about, frame, area!, limits);
  const tell = (next: View, how: HowSeen): void => {
    const before = settled.scale;
    view = next;
    publish();
    surface.told(next, how, before);
  };

  /** A zoom of the keys or the menu: told at once, and the picture on its way there. */
  const go = (to: FramePlace, how: 'keys' | 'fit'): void => {
    rest();
    if (!area || !look || !page) return;
    if (sameLook(to, aim()!)) return;
    if (lessMotion(page.area)) {
      glide = null;
      look = to;
      paintNow();
    } else {
      glide = { from: look, to, start: null };
      ask();
    }
    tell(viewOf(to, frame, area), how);
  };
  const middle = (): Point => ({ x: area!.width / 2, y: area!.height / 2 });

  const surface: Surface = {
    get over() {
      return page?.over ?? null;
    },
    get element() {
      return page?.area ?? null;
    },
    get moving() {
      return viewing();
    },
    get shifted() {
      return shifted;
    },
    drawn: () => drawn,
    measured() {
      if (page && !measuredIn) {
        measuredIn = page.window.requestAnimationFrame(() => {
          measuredIn = 0;
        });
        measure();
      }
      return drawn;
    },
    settled: () => settled,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    follow(place) {
      followers.add(place);
      if (drawn) place(drawn);
      return () => void followers.delete(place);
    },
    flush() {
      if (!frameAsked || glide) return false;
      paintNow();
      return true;
    },
    toFrame(at) {
      const now = surface.measured();
      return now ? toUnits(fromPage(at, now.area), now.place) : at;
    },
    toScreen(at) {
      const now = surface.measured();
      return now ? toPage(toPixels(at, now.place), now.area) : at;
    },

    step(up) {
      const from = aim();
      if (from && area && !waits(() => surface.step(up))) go(zoomLook(from, nextScale(from.scale, up, fitScale(frame, area), limits), middle(), frame, area, limits), 'keys');
    },
    zoomTo(scale, about) {
      const from = aim();
      if (from && area && scale > 0 && !waits(() => surface.zoomTo(scale, about))) go(zoomLook(from, scale, about ? toPixels(about, from) : middle(), frame, area, limits), 'keys');
    },
    fit() {
      if (area && !waits(surface.fit)) go(lookOf(FIT, frame, area), 'fit');
    },
    zoomToSelection() {
      const box = surface.selected();
      if (box && area && !waits(surface.zoomToSelection)) go(lookAt(box, frame, area, limits), 'keys');
      return box !== null;
    },
    selection(box, first = false) {
      boxes = first ? [box, ...boxes] : [...boxes, box];
      return () => {
        boxes = boxes.filter((one) => one !== box);
        surface.tellSelected();
      };
    },
    tellSelected: () => hearing.forEach((listener) => listener()),
    hearSelected(listener) {
      hearing.add(listener);
      return () => void hearing.delete(listener);
    },
    selected() {
      for (const read of boxes) {
        const box = read();
        if (box) return box;
      }
      return null;
    },

    pan(dx, dy, ends = false) {
      if (!area || !look) return false;
      if (hand) {
        hand.look = { ...hand.look, x: hand.look.x + dx, y: hand.look.y + dy };
        hand.about = { x: hand.about.x + dx, y: hand.about.y + dy };
      }
      // A run that has reached the end of its way stays the view's until it is over.
      if (!viewing() && !canPan(drawn!.place, dx, dy, frame, area, limits)) return false;
      begin();
      const to = hand ? near(hand.look, hand.about) : panLook(look, dx, dy, frame, area, limits);
      if (to.x !== look.x || to.y !== look.y) {
        look = to;
        ask();
      }
      if (ends && !hand) soon();
      return true;
    },
    zoomBy(factor, about, ends = false) {
      if (!area || !look) return;
      begin();
      if (hand) {
        const { scale, x, y } = hand.look;
        hand = { look: { scale: scale * factor, x: about.x - (about.x - x) * factor, y: about.y - (about.y - y) * factor }, about };
        look = near(hand.look, about);
      } else look = zoomLook(look, look.scale * factor, about, frame, area, limits);
      ask();
      if (ends && !hand) soon();
    },
    hold() {
      if (!look) return;
      rest();
      begin();
      hand = { look, about: { x: 0, y: 0 } };
      ask();
    },
    rest,
    release() {
      if (!going || !area) return;
      clearTimeout(going.timer);
      going = hand = null;
      // It is of the area the hand found, and stands where that stood; what has changed since is counted as the hand lets go.
      const was = pinned ?? { frame, area, by: { x: 0, y: 0 } };
      const at = lookOf(view, was.frame, was.area);
      put({ ...at, x: at.x + was.by.x, y: at.y + was.by.y });
      publish();
    },
    land() {
      if (!glide) return;
      look = glide.to;
      glide = null;
      paintNow();
    },
    pin(drags, scrolled) {
      if (area) pinned = { frame, area, drags, scrolled, late: false, by: { x: 0, y: 0 }, given: null, then: null };
    },
    unpin() {
      const was = pinned;
      pinned = null;
      if (!was || !area || !look) return;
      if (was.late) {
        look = { ...look, x: look.x - was.by.x, y: look.y - was.by.y };
        refit(was);
      }
      if (was.given) surface.show(was.given);
      was.then?.();
    },

    attach(element, over) {
      const window = element.ownerDocument.defaultView;
      if (!window) return () => {};
      page = { area: element, over, window };
      measure();
      tellAll();
      const Observer = (window as Window & typeof globalThis).ResizeObserver;
      const watch = Observer ? new Observer(measure) : null;
      watch?.observe(element);
      return () => {
        watch?.disconnect();
        window.cancelAnimationFrame(frameAsked);
        window.cancelAnimationFrame(measuredIn);
        clearTimeout(going?.timer);
        page = area = look = drawn = going = glide = hand = pinned = null;
        frameAsked = measuredIn = 0;
        tellAll();
      };
    },
    give(nextFrame, nextLimits) {
      const before = frame;
      const limited = limits.least !== nextLimits.least || limits.most !== nextLimits.most;
      limits = nextLimits;
      frame = nextFrame;
      if (!area || !look) return;
      if (before.width !== frame.width || before.height !== frame.height) {
        if (pinned) stay({ x: 0, y: 0 });
        else refit({ frame: before, area });
      } else if (limited && !sameLook(holdLook(look, frame, area, limits), look)) {
        // Limits that do not hold the view where it is: it is shown held to them, as a view given past them is.
        put(holdLook(look, frame, area, limits));
        view = viewOf(look, frame, area);
      } else return;
      publish();
    },
    show(given) {
      const next = area ? heldView(given, frame, area, limits) : given;
      // What was given before it counts no more. The view that was told, back again, does nothing else.
      if (pinned) pinned.given = null;
      if (area && look && sameView(next, view)) return;
      if (pinned && !pinned.drags()) {
        pinned = { ...pinned, given, then: null };
        return;
      }
      // It is meant for the area as it is by now.
      if (pinned) surface.pin(pinned.drags, pinned.scrolled);
      view = next;
      if (!area) return;
      put(lookOf(view, frame, area));
      publish();
    },
    told: () => {},
  };
  return surface;
}
