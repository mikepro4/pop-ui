// Who a press on the picture is for. The picture is the application's and has no elements that POP UI could listen to, so
// one listener on the area hears every press and offers it, in their order, to the parts that take presses: the hand of
// Space, a box's handles, its turning zones, the things themselves, the ground. Where the handles end and the things
// begin is worked out from the numbers they are drawn by, never asked of the page.
//
// One press at a time, one input a frame. Two fingers are the view's: the second takes away what the first had in hand. A
// pen is a hand that means it: it takes the picture from the fingers of a resting palm, and they do nothing until they
// have lifted. While a press is on the picture, only the hand moves the picture under it (surface.pin).
//
// What a press is on is what was seen there as it came. Then the keyboard comes to the picture, and a field elsewhere
// keeps what is typed in it (typing.ts); what the press does begins from there, though a number that was kept has moved
// the very thing. A finger that drags nothing leaves what is typed alone.
import { flushSync } from 'react-dom';
import { fromPage, toPage, toUnits, type Placed, type Point } from './canvas-math.ts';
import type { CanvasDrawn, Surface } from './canvas-surface.ts';
import type { HandleAt } from './canvas-transform.ts';
import { wasAnswered } from './hold.ts';
import { pressedAway } from './layers.ts';
import { guardLift } from './lift-guard.ts';
import { hasCommand } from './match-keys.ts';
import type { MenuPlace } from './part-menu.ts';
import { guardGivenUp } from './second-press.ts';
import { leaveTyped } from './typing.ts';
import { createPointerDrag, type DragAt } from './use-pointer-drag.ts';

/** A cursor by its name in the stylesheet (`data-pu-cursor`, `data-pu-gesture`). */
export type Cursor = 'arrow' | 'grab' | 'resize-ns' | 'resize-ew' | 'resize-nwse' | 'resize-nesw' | `turn-${HandleAt}`;

/** A place of the picture a pointer is at, and the keys held with it. */
export type Spot = {
  /** In the area's own pixels. */
  px: Point;
  /** In the frame's units. */
  at: Point;
  /** How many of the area's pixels one unit takes there. */
  scale: number;
  /** How near a thing counts as on it, in the frame's units: 4 px of the screen, 14 under a finger. */
  slack: number;
  touch: boolean;
  shift: boolean;
  alt: boolean;
  /** ⌘ on a Mac, Ctrl elsewhere. */
  command: boolean;
  /** ⌃, or Ctrl. */
  control: boolean;
};

/** What a part does with a press it takes. */
export type Grab = {
  /** What the press does at once, by what the application gives now: a field elsewhere has kept what was typed in it. A
   *  mouse's and a pen's as they come down; a finger's, which may be the first of two or a hold, before its tap or its drag. */
  begin?(): void;
  /** The release, when the press has not travelled. */
  tap?(spot: Spot): void;
  /** It has travelled past the slop (3 px, 8 for a finger): what is dragged is this. False: there is nothing to drag after
   *  all. Left out, its travel is offered to the part asked next; `null`, nothing is dragged and nobody else is asked. */
  start?: ((from: Spot) => boolean | void) | null;
  /** At most once a frame. The picture may have moved under the pointer too: `spot` is where it is on it now. */
  move?(spot: Spot, gesture: string): void;
  end?(spot: Spot, gesture: string): void;
  /** Esc, a second finger, a pointer that is lost, the part or the view that goes. */
  cancel?(gesture: string): void;
  /** However it ended, a press that never travelled too. */
  done?(): void;
  /** The cursor wherever the pointer goes, from the drag's start to its end. */
  cursor?: Cursor | 'carry' | 'pan';
};

/**
 * A part that takes presses. A finger's hold is never offered to it (the ground's menu opens first), and `over` is asked as
 * the pointer moves, not as ⌘ goes down or up over one that rests.
 */
export type Taker = {
  /** Who is asked first: see `ORDER`. */
  order: number;
  /** What it does with a press there; null where that is not its own. Nothing is chosen yet: that is for `begin`. */
  press?(spot: Spot): Grab | null;
  /** The pointer rests here (null: elsewhere, or on what is asked before): the cursor, where the place is this part's. */
  over?(spot: Spot | null): Cursor | undefined;
  /** A double press; true when it is this part's. */
  double?(spot: Spot): boolean;
  /** A right click or a hold; true when it has opened its menu. */
  menu?(spot: Spot, place: MenuPlace): boolean;
  /** A hold there opens a menu of the part's own, whatever is round the picture. */
  holds?(spot: Spot): boolean;
};

/** The order presses are offered in. The rulers are drawn over all but the hand's; a guide in the picture is a mouse's before
 *  the things it lies over, and a finger's after them. */
export const ORDER = { hand: 0, rulers: 5, handles: 10, zones: 11, guides: 15, things: 20, guidesByFinger: 25, ground: 30 } as const;

/** How near a thing counts as on it, in pixels. */
const SLACK = { mouse: 4, touch: 14 };
/** What POP UI draws over the picture: a press that says it landed on one (a script's, a reader's) is the picture's, and the
 *  keyboard may stay on it. What an application draws on a box is its own. */
const MARKS = '.pu-selection, .pu-selection__handle, .pu-turn__knob';

/** The keys that are held with a press or another key, and do nothing alone. */
const HELD = ['Shift', 'Alt', 'Control', 'Meta'];
type Keys = { shiftKey: boolean; altKey: boolean; metaKey: boolean; ctrlKey: boolean };
const NO_KEYS: Keys = { shiftKey: false, altKey: false, metaKey: false, ctrlKey: false };
const keysOf = ({ shiftKey, altKey, metaKey, ctrlKey }: Keys): Keys => ({ shiftKey, altKey, metaKey, ctrlKey });

export type Presses = {
  /** Offers every press to a part, until it is let go: what it has in hand then is cancelled. */
  take(taker: Taker): () => void;
  /** Something is dragged on the picture now. */
  readonly dragging: boolean;
  /** Ends a drag as Esc does. */
  cancel(): void;
  /** What is under a resting pointer has changed. */
  again(): void;
  /** Another cursor for the drag in hand. */
  show(cursor: NonNullable<Grab['cursor']>): void;
  /** A right click or a hold at a place of the page: whether a part answered it. */
  menu(place: MenuPlace): boolean;
  /** Whether a finger's hold there is one of a part's that has a menu of its own. */
  holds(place: MenuPlace): boolean;
  /** Two fingers have come down on the picture, or fewer are left. */
  fingers(two: boolean): void;
  /** Whether the view is two fingers': not while a pen is down, whose hand rests there. */
  readonly pinched: boolean;
  /** The tap being made is the second of two. */
  doubleTap(): void;
  /** Whether an event is the picture's own, not a control's drawn over it. */
  mine(target: EventTarget | null): boolean;
  attach(area: HTMLElement): () => void;
};

/** What the presses ask of where the picture is drawn. */
export type PressSurface = Pick<Surface, 'drawn' | 'measured' | 'follow' | 'flush' | 'land' | 'rest' | 'pin' | 'unpin' | 'fit'>;

/** `marks` are what is drawn over the picture whose presses are the picture's own. */
export function createPresses(surface: PressSurface, marks: string = MARKS): Presses {
  const takers: Taker[] = [];
  let area: HTMLElement | null = null;
  let command: 'metaKey' | 'ctrlKey' = 'metaKey';

  type Press = {
    id: number;
    touch: boolean;
    from: Spot;
    /** Those that took it, in their order: at most the last has a drag to give. */
    grabs: { taker: Taker; grab: Grab }[];
    owner: Grab | null;
    gesture: string;
    last: DragAt | null;
    /** The keys held now, whether the pointer or the keyboard told it last. */
    keys: Keys;
    /** The area as the drag engine measured it at the press: its own pixels are turned back into the page's by it. */
    measured: Placed;
    /** The pointer has moved, and the engine tells it in the frame that comes. */
    waiting: boolean;
    /** The frame asked for because of a key: 0 once what it is for has been told. */
    frame: number;
    /** Something was scrolled: the area may stand elsewhere in the page. */
    scrolled: boolean;
    doubled: boolean;
    /** It has gone further than the slop: it is no tap. */
    travelled: boolean;
    /** A menu of the picture's was asked for while it was down. */
    held: boolean;
    /** The browser has taken its pointer away: no release of it comes. */
    gone: boolean;
    stop(): void;
  };
  let press: Press | null = null;
  /** The picture is being taken off the page. */
  let isGoing = false;
  let coming: PointerEvent | null = null;
  /** Ends the hearing of whether its pointer is taken away. */
  let unhear = (): void => {};
  /** The pen on the picture, and what listens for its lift: while it is down, fingers are a palm. */
  let pen: { id: number; stop(): void } | null = null;
  let two = false;
  let lastTouch = false;
  /** The last press was no tap. A browser that counts presses tells a drag that comes quickly after a click as the second
   *  of a double press all the same. */
  let noTap = false;
  /** Where a mouse or a pen rests. */
  let rests: { page: Point; keys: Keys } | null = null;
  let frameAsked = 0;
  /** A press came last, not a key: what has the keyboard on the picture has no ring. */
  let byPress: { stop(): void } | null = null;

  const mine = (target: EventTarget | null): boolean => target === area || Boolean((target as Element | null)?.matches?.(marks));

  /** Asked in an event, the area is measured (once a frame); in the frame that draws the picture nothing is. */
  const spotAt = (page: Point, keys: Keys, touch: boolean, now: CanvasDrawn | null = surface.measured()): Spot | null => {
    if (!now) return null;
    const px = fromPage(page, now.area);
    return {
      px,
      at: toUnits(px, now.place),
      scale: now.place.scale,
      slack: (touch ? SLACK.touch : SLACK.mouse) / now.place.scale,
      touch,
      shift: keys.shiftKey,
      alt: keys.altKey,
      command: keys[command],
      control: keys.ctrlKey,
    };
  };

  // ------------------------------------------------------------------------------------------------ a resting pointer

  const point = (now?: CanvasDrawn | null): void => {
    if (!area || press) return;
    let spot = rests && spotAt(rests.page, rests.keys, false, now);
    let cursor: Cursor | undefined;
    for (const taker of takers) {
      const answer = taker.over?.(spot);
      if (!answer) continue;
      cursor = answer;
      // The place is taken: whoever is asked after hears that the pointer is not on what is theirs.
      spot = null;
    }
    area.setAttribute('data-pu-cursor', cursor ?? 'arrow');
  };
  const again = (): void => {
    const view = area?.ownerDocument.defaultView;
    if (!view || frameAsked || press) return;
    frameAsked = view.requestAnimationFrame(() => {
      frameAsked = 0;
      point();
    });
  };

  // ------------------------------------------------------------------------------------------------ the press

  /** A press on the picture brings the keyboard without a ring. A browser goes by what moved the keyboard last, and here a
   *  script does: some would ring the box for every press. The next key has it back, wherever that is pressed. */
  const pressed = (): void => {
    const [el, view] = [area, area?.ownerDocument.defaultView];
    if (!el || !view || byPress) return;
    const keyed = (event: KeyboardEvent): void => {
      if (!HELD.includes(event.key)) byPress?.stop();
    };
    el.setAttribute('data-by-press', '');
    view.addEventListener('keydown', keyed, true);
    byPress = {
      stop: () => {
        byPress = null;
        el.removeAttribute('data-by-press');
        view.removeEventListener('keydown', keyed, true);
      },
    };
  };

  /** The keyboard comes to the picture before anything is chosen: a field keeps what is typed in it as it leaves. */
  const takeKeyboard = (): void => {
    pressed();
    const at = area?.ownerDocument.activeElement ?? null;
    if (!area || (area.contains(at) && mine(at))) return;
    flushSync(() => area?.focus({ preventScroll: true }));
  };

  const show = (cursor: NonNullable<Grab['cursor']>): void => area?.ownerDocument.documentElement.setAttribute('data-pu-gesture', cursor);

  /** A menu has opened while it was down, the picture's or that of what is round it (a row, whose hold it was then):
   *  whatever the pointer does after that chooses and drags nothing. */
  const isHeld = (p: Press): boolean => p.held || wasAnswered(p.id);

  /** The press is over: said once to all that took it. */
  const over = (): void => {
    const p = press;
    press = null;
    if (!p) return;
    noTap = p.travelled || isHeld(p);
    p.stop();
    if (p.owner?.cursor) area?.ownerDocument.documentElement.removeAttribute('data-pu-gesture');
    for (const { grab } of p.grabs) grab.done?.();
    surface.unpin();
    again();
  };

  /** Where the pointer is on the picture as it is drawn now: nothing is measured while the hand moves. */
  const spotOf = (p: Press, at: DragAt): Spot | null => {
    const now = p.scrolled ? surface.measured() : surface.drawn();
    p.scrolled = false;
    return spotAt(toPage(at, p.measured), p.keys, p.touch, now);
  };
  const move = (p: Press): void => {
    p.frame = 0;
    const spot = p.last && spotOf(p, p.last);
    if (spot) p.owner?.move?.(spot, p.gesture);
  };

  /** The press has travelled: whether that drags something. */
  const isDragged = (): boolean => {
    if (!press || !area) return false;
    press.travelled = true;
    if (!isHeld(press) && press.grabs.at(-1)?.grab.start) return true;
    leaveTyped(area.ownerDocument.defaultView!);
    return false;
  };
  /** The press acts. What was typed elsewhere is kept before it does. False: the press is over by now. */
  const begin = (p: Press): boolean => {
    takeKeyboard();
    for (const { grab } of p.grabs) if (press === p) grab.begin?.();
    return press === p;
  };

  /** A browser makes a tap's click for whatever is under the finger by then. What the tap itself has brought there (a
   *  control on the box, a sheet, another page) is not pressed by it. Not asked of the second of two taps: a field that it
   *  opens takes the keyboard by that click. */
  const guardTap = ({ x, y }: Point): void => {
    const doc = area!.ownerDocument;
    guardLift(doc.defaultView!, { on: area, when: () => !mine(doc.elementFromPoint?.(x, y) ?? area) });
  };

  const drag = createPointerDrag(() => ({
    accept: isDragged,
    onPress(at) {
      // One whose end was never heard at all.
      over();
      const [event, stop] = [coming, unhear];
      const touch = at.pointerType === 'touch';
      const from = event && spotAt({ x: event.clientX, y: event.clientY }, at, touch);
      if (!event || !area || !from) return;
      const rect = area.getBoundingClientRect();
      const view = area.ownerDocument.defaultView!;
      const own = (drawn: number, laid: number): number => (laid > 0 && drawn > 0 ? drawn / laid : 1);
      const p: Press = {
        id: event.pointerId,
        touch,
        from,
        grabs: [],
        owner: null,
        gesture: at.gesture,
        last: null,
        keys: keysOf(event),
        measured: { left: rect.left, top: rect.top, scaleX: own(rect.width, area.offsetWidth), scaleY: own(rect.height, area.offsetHeight) },
        waiting: false,
        frame: 0,
        scrolled: false,
        doubled: false,
        travelled: false,
        held: false,
        gone: false,
        stop,
      };
      const moved = (e: PointerEvent): void => {
        if (e.pointerId !== p.id) return;
        // It was let go of where nobody heard it, and the engine, which had nothing to drag, waits for it no longer.
        if (!touch && e.buttons === 0) return over();
        p.waiting = true;
        p.keys = keysOf(e);
      };
      // ⇧ or ⌥ pressed while the hand rests changes what is dragged there and then, in the next frame.
      const keyed = (e: KeyboardEvent): void => {
        if (!HELD.includes(e.key)) return;
        p.keys = keysOf(e);
        if (!p.owner) return;
        // On Windows it would open the window's own menu.
        if (e.key === 'Alt') e.preventDefault();
        p.frame ||= view.requestAnimationFrame(() => {
          if (press === p && p.frame && !p.waiting) move(p);
        });
      };
      // A list beside the picture that goes to what was chosen on it takes the picture nowhere.
      const scrolled = ({ target }: Event): void => void (p.scrolled ||= (target as Partial<Node>).contains?.(area) ?? true);
      // Heard after the engine, whose own listeners are on the window already: it has said what it had to. What it has
      // nothing to say of (a press that had not travelled) is over all the same.
      const lifted = (e: PointerEvent): void => {
        if (e.pointerId === p.id && press === p) over();
      };
      const lost = (e: Event): void => {
        if ((e.type === 'blur' ? e.target === view : (e as PointerEvent).pointerId === p.id) && press === p) cancel();
      };
      view.addEventListener('pointermove', moved, true);
      view.addEventListener('keydown', keyed, true);
      view.addEventListener('keyup', keyed, true);
      view.addEventListener('scroll', scrolled, true);
      view.addEventListener('pointerup', lifted, true);
      view.addEventListener('pointercancel', lost, true);
      view.addEventListener('blur', lost);
      p.stop = () => {
        stop();
        view.cancelAnimationFrame(p.frame);
        view.removeEventListener('pointermove', moved, true);
        view.removeEventListener('keydown', keyed, true);
        view.removeEventListener('keyup', keyed, true);
        view.removeEventListener('scroll', scrolled, true);
        view.removeEventListener('pointerup', lifted, true);
        view.removeEventListener('pointercancel', lost, true);
        view.removeEventListener('blur', lost);
      };
      press = p;
      surface.pin(() => p.owner !== null, () => p.scrolled);
      rests = touch ? null : { page: { x: event.clientX, y: event.clientY }, keys: at };
      for (const taker of [...takers]) {
        const grab = taker.press?.(from);
        // A part that took it may have ended it at once.
        if (press !== p) return;
        if (!grab) continue;
        p.grabs.push({ taker, grab });
        if (grab.start !== undefined) break;
      }
      if (!touch) begin(p);
    },
    onStart(at) {
      const p = press;
      if (!p || (p.touch && !begin(p))) return false;
      const { grab } = p.grabs.at(-1)!;
      p.owner = grab;
      if (grab.start!(p.from) === false) {
        p.owner = null;
        return false;
      }
      p.last = at;
      if (grab.cursor) show(grab.cursor);
      // The view may move under a drag (a wheel): the thing stays under the pointer. Told when the frame has been drawn,
      // which React may be doing, and before it is seen; once, where the pointer moves in that frame too.
      const stop = p.stop;
      let first = true;
      const unfollow = surface.follow(() => {
        if (first || p.waiting) return;
        queueMicrotask(() => {
          if (press === p && !p.waiting) move(p);
        });
      });
      first = false;
      p.stop = () => {
        unfollow();
        stop();
      };
      return true;
    },
    onMove(at) {
      const p = press;
      if (!p?.owner) return;
      p.last = at;
      surface.flush();
      p.waiting = false;
      move(p);
      // A hand that moves the picture itself: drawn in this frame, not the next.
      surface.flush();
    },
    onEnd(at, moved) {
      const p = press;
      if (!p) return;
      if (moved) {
        surface.flush();
        // A key let go of in the frame of the release still counts.
        if (p.frame) move(p);
        p.waiting = false;
        const spot = press === p && spotOf(p, at);
        if (spot) p.owner?.end?.(spot, at.gesture);
      } else if (!isHeld(p) && (!p.touch || begin(p))) {
        if (p.touch && !p.doubled) guardTap(toPage(at, p.measured));
        p.grabs.find(({ grab }) => grab.tap)?.grab.tap?.(p.from);
        if (p.doubled) double(p.from);
      }
      if (press === p) over();
    },
    onCancel(gesture) {
      // While its pointer is down still, the release would be a click on what is round the picture. (A picture that goes leaves
      // nothing.)
      const view = area?.ownerDocument.defaultView;
      if (press && !press.gone && view && !isGoing) guardGivenUp(view, press.id);
      // What the hand has moved is given back first, as it found it; then the picture goes where it has been asked to.
      press?.owner?.cancel?.(gesture);
      over();
    },
  }));

  const double = (spot: Spot): void => {
    if (spot.shift || spot.command || spot.alt) return;
    for (const taker of takers) if (taker.double?.(spot)) return;
    // Under a finger the ground pressed twice fits the picture.
    if (spot.touch) surface.fit();
  };

  // ------------------------------------------------------------------------------------------------ the area's own events

  const down = (event: PointerEvent): void => {
    const touch = event.pointerType === 'touch';
    lastTouch = touch;
    if (!area || !mine(event.target) || event.button !== 0) return;
    // A press that sent away what stood over the page (a menu, a popover) does nothing more here but bring the keyboard.
    if (pressedAway(event, area)) return takeKeyboard();
    if (touch && (pen || two)) return;
    if (event.pointerType === 'pen') takePen(event.pointerId, area.ownerDocument.defaultView!);
    // A zoom still easing is there: the press is on the picture as it stands.
    surface.land();
    const before = press;
    coming = event;
    // Heard before the engine, which gives the drag up by the same event.
    const view = area.ownerDocument.defaultView!;
    const gone = (e: PointerEvent): void => {
      if (press && e.pointerId === press.id) press.gone = true;
    };
    view.addEventListener('pointercancel', gone, true);
    unhear = () => view.removeEventListener('pointercancel', gone, true);
    drag.press(event, area);
    coming = null;
    // No press has come of it.
    if (!press || press === before) unhear();
  };
  const takePen = (id: number, view: Window): void => {
    pen?.stop();
    const lifted = (e: PointerEvent): void => {
      if (e.pointerId === id) pen?.stop();
    };
    view.addEventListener('pointerup', lifted, true);
    view.addEventListener('pointercancel', lifted, true);
    pen = {
      id,
      stop: () => {
        pen = null;
        view.removeEventListener('pointerup', lifted, true);
        view.removeEventListener('pointercancel', lifted, true);
      },
    };
    // What the fingers had, a drag or the view, ends here: they are the hand that holds the pen.
    if (press?.touch) cancel();
    if (two) surface.rest();
    two = false;
  };
  const hover = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    const { clientX: x, clientY: y, shiftKey, altKey, metaKey, ctrlKey } = event;
    rests = mine(event.target) ? { page: { x, y }, keys: { shiftKey, altKey, metaKey, ctrlKey } } : null;
    again();
  };
  const left = (): void => {
    rests = null;
    again();
  };
  const twice = (event: MouseEvent): void => {
    // A finger's is told by the touch view.
    const spot = !lastTouch && !noTap && mine(event.target) && spotAt({ x: event.clientX, y: event.clientY }, event, false);
    if (spot) double(spot);
  };
  /** The browser's own answers to a press: the keyboard taken where it likes, words selected, a picture dragged away. */
  const never = (event: Event): void => {
    if (mine(event.target)) event.preventDefault();
  };

  const cancel = (): void => {
    drag.cancel();
    over();
  };

  return {
    take(taker) {
      const at = takers.findIndex((one) => one.order > taker.order);
      takers.splice(at < 0 ? takers.length : at, 0, taker);
      again();
      return () => {
        const i = takers.indexOf(taker);
        if (i < 0) return;
        takers.splice(i, 1);
        if (press?.grabs.some((one) => one.taker === taker)) cancel();
        again();
      };
    },
    get dragging() {
      return press?.owner != null;
    },
    cancel,
    again,
    show(cursor) {
      if (press?.owner) show(cursor);
    },
    menu(place) {
      if (press) press.held = true;
      if (place.how !== 'keyboard') takeKeyboard();
      const spot = spotAt(place, NO_KEYS, place.how === 'hold');
      return spot !== null && takers.some((taker) => taker.menu?.(spot, place));
    },
    holds(place) {
      const spot = spotAt(place, NO_KEYS, true);
      return spot !== null && takers.some((taker) => taker.holds?.(spot));
    },
    fingers(down) {
      two = down && !pen;
      if (!two || !area) return;
      // The engine has given back what one finger had in hand; a press that had not travelled it leaves without a word.
      cancel();
      leaveTyped(area.ownerDocument.defaultView!);
    },
    get pinched() {
      return two;
    },
    doubleTap() {
      // Heard before the second tap itself: it is answered after it.
      if (press) press.doubled = true;
    },
    mine,
    attach(element) {
      const view = element.ownerDocument.defaultView;
      area = element;
      command = hasCommand(element.ownerDocument) ? 'metaKey' : 'ctrlKey';
      const heard: [string, (event: never) => void][] = [
        ['pointerdown', down],
        ['pointermove', hover],
        ['pointerleave', left],
        ['dblclick', twice],
        ['mousedown', never],
        ['dragstart', never],
      ];
      for (const [type, listener] of heard) element.addEventListener(type, listener as EventListener);
      // The view moves under a resting pointer: what is under it is asked again in the same frame.
      const unfollow = surface.follow((now) => {
        if (rests) point(now);
      });
      return () => {
        isGoing = true;
        cancel();
        isGoing = false;
        unfollow();
        drag.dispose();
        view?.cancelAnimationFrame(frameAsked);
        frameAsked = 0;
        for (const [type, listener] of heard) element.removeEventListener(type, listener as EventListener);
        pen?.stop();
        byPress?.stop();
        area = null;
        rests = null;
        two = false;
      };
    },
  };
}
