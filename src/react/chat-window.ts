// A chat's window on the page, outside React. It measures what the window stands in, asks the arithmetic
// (chat-place.ts) where the window goes, and writes the answer on the window's root as CSS variables: once a frame
// while a person moves or sizes it, and again whenever the page round it changes. React draws none of that. The
// application hears of a place twice: at each frame, if it asks to, and once when the window is let go.
//
// What the person made of the window is kept as they made it. A page too small for it shows less of it and tells
// nobody; when there is room again, the window is what it was.
import { glide, seenIn, type Glide } from './chat-glide.ts';
import {
  CORNERS,
  FLOAT,
  MARGIN,
  carried,
  caughtAt,
  cornerCalled,
  dockTrack,
  dockWidthIn,
  firstPlace,
  foldedPlace,
  groundOf,
  inCorner,
  keep,
  largePlace,
  placeIn,
  resized,
  restingPlace,
  samePlace,
  sizeByKey,
  stand,
  stretched,
  type ChatBounds,
  type ChatDock,
  type ChatPlace,
  type Corner,
  type Ground,
  type Kept,
  type NamedCorner,
  type Pull,
  type Room,
} from './chat-place.ts';
import { isRtl, watchSize } from './float.ts';
import { showCursor } from './gesture.ts';
import type { DragAt } from './use-pointer-drag.ts';

/** Where a chat is: a column of the page, a window over it, or folded to its field. */
export type ChatHousing = 'docked' | 'floating' | 'folded';

/** What the window is asked to be: read when it is used, never kept. */
export type WindowAsk = {
  housing: ChatHousing;
  large: boolean;
  /** Folded, it is a round button and not its field. */
  round: boolean;
  /** What it was before it was folded. */
  from: 'docked' | 'floating';
  place: ChatPlace | undefined;
  bounds: Partial<ChatBounds> | undefined;
  top: number | undefined;
  dock: ChatDock | undefined;
  dockWidth: number | undefined;
  /** A size in words: an edge's value, and the tag beside it. */
  size(width: number, height?: number): string;
  onPlaceInput: ((place: ChatPlace) => void) | undefined;
  onPlace: ((place: ChatPlace) => void) | undefined;
  onDockInput: ((width: number) => void) | undefined;
  onDockWidth: ((width: number) => void) | undefined;
};

/** What of the window is in the hand: its head, one of its edges or corners, or the docked column's inner edge. */
export type Grip = 'move' | 'dock' | Pull;

/** The window's elements: its root, the frame in it, and in the frame the body with the room of what is said, and the
 *  foot, where it is typed. */
export type WindowParts = { root: HTMLElement; frame: HTMLElement; body: HTMLElement; room: HTMLElement; foot: HTMLElement };

export type ChatWindow = {
  /** Its elements have come to the page. Returns what lets go of them. */
  attach(parts: WindowParts): () => void;
  /** An edge that takes the keyboard has come, or gone: its value is kept on it. */
  edge(grip: Grip, element: HTMLElement | null): void;
  /** Just before the page changes: where the window is seen. */
  look(): void;
  /** Just after: it stands where it is asked to, and comes there from where it was seen. */
  settle(): void;
  /** The pointer has gone down on the head. */
  press(): void;
  /** A drag begins; false where there is nothing to drag. `tag` says the size beside the edge. */
  take(grip: Grip, at: DragAt, tag?: HTMLElement | null): boolean;
  move(at: DragAt): void;
  drop(): void;
  /** The drag was given up: back to where it was. */
  back(): void;
  /** A key on an edge; false for one that is not the edge's. */
  key(grip: Grip, press: { key: string; shiftKey: boolean }): boolean;
  /** An edge or a corner back to the size it rests at. */
  rest(grip: Grip): void;
  /** Into a corner. */
  corner(name: NamedCorner): void;
  /** The corner it stands in, if it does. */
  cornered(): NamedCorner | undefined;
  /** The page it is in reads from right to left. */
  mirrored(): boolean;
};

type Hand = {
  grip: Grip;
  /** The window as the drag found it. (Of a docked column only its width is meant.) */
  base: ChatPlace;
  now: ChatPlace;
  /** How far the pointer had come when `base` was right. */
  from: { x: number; y: number };
  at: DragAt;
  tag: HTMLElement | null;
  /** Gives the page its cursor back. */
  free(): void;
};

const GESTURES: Readonly<Record<Grip, string>> = {
  move: 'carry',
  dock: 'edge-col',
  n: 'resize-ns',
  s: 'resize-ns',
  e: 'resize-ew',
  w: 'resize-ew',
  ne: 'resize-nesw',
  sw: 'resize-nesw',
  nw: 'resize-nwse',
  se: 'resize-nwse',
};

const px = (n: number): string => `${n}px`;

/** Whether what floats inside `el` is placed by it. */
function placesWhatFloats(el: HTMLElement, view: Window): boolean {
  const { position, transform, contain } = view.getComputedStyle(el);
  return (Boolean(position) && position !== 'static') || (Boolean(transform) && transform !== 'none') || /paint|layout|strict|content/.test(contain ?? '');
}

/** What a window at `root` floats in: the nearest thing round it that is placed itself, or null, the browser's window. */
function holderOf(root: HTMLElement): HTMLElement | null {
  const view = root.ownerDocument.defaultView;
  for (let el = root.parentElement; view && el && el !== root.ownerDocument.documentElement; el = el.parentElement) {
    if (placesWhatFloats(el, view)) return el;
  }
  return null;
}

export function createChatWindow(read: () => WindowAsk): ChatWindow {
  let parts: WindowParts | null = null;
  let holder: HTMLElement | null = null;
  let room: Room = { w: 0, h: 0, top: 0 };
  /** Null while what it stands in has no size: a panel that is not shown. */
  let ground: Ground | null = null;
  let mirrored = false;
  /** As the person made it, or the application gave it; null before either did. */
  let kept: Kept | null = null;
  let width: number | undefined;
  /** What the application gave last. Given again, it is no news. */
  const given: { place?: ChatPlace; width?: number } = {};
  let hand: Hand | null = null;
  let going: Glide | null = null;
  let seen: DOMRect | null = null;
  /** Where the head was when the pointer went down on it, across what the window stands in. */
  let pressed = 0;
  /** The room of what is said, as large as it was when the window was last open. */
  let open: { w: number; h: number } | null = null;
  /** What was last drawn: the housing, and the numbers written on the root. */
  let form = '';
  /** It goes into the round button, is one, or comes out of it. */
  let rounding = false;
  const written = new Map<string, string>();
  const edges = new Map<Grip, HTMLElement>();

  // ---------------------------------------------------------------------------------------------- where it stands
  const place = (): ChatPlace => (kept ? stand(kept, ground!) : firstPlace(ground!, mirrored));
  const track = (): ReturnType<typeof dockTrack> => dockTrack(read().dock, ground?.across.whole);
  const docked = (): number => dockWidthIn(width, track());
  /** The docked column's inner edge is its right one. */
  const innerRight = (): boolean => (read().dock?.side === 'start') !== mirrored;

  const measure = (): void => {
    const { root } = parts!;
    const el = holder ?? root.ownerDocument.documentElement;
    const { top = MARGIN, bounds } = read();
    room = { w: el.clientWidth, h: el.clientHeight, top };
    mirrored = isRtl(root);
    ground = room.w > 0 && room.h > 0 ? groundOf(room, bounds) : null;
  };

  /**
   * What the application asks for, where it is another than it was. While the window is in the hand it is the hand's:
   * an application that keeps every step of a drag gives each of them back, and none of them is where the drag began.
   */
  const hear = (): void => {
    const ask = read();
    if (ask.place && ground && !(given.place && samePlace(ask.place, given.place))) {
      given.place = { ...ask.place };
      if (!hand) kept = keep(placeIn(ask.place, ground, mirrored), ground);
    }
    if (ask.dockWidth !== undefined && ask.dockWidth !== given.width) {
      given.width = ask.dockWidth;
      if (!hand) width = ask.dockWidth;
    }
  };

  // ------------------------------------------------------------------------------------------------ what is written
  const put = (name: `--pu-chat-${'inset' | 'w' | 'h'}`, value: string): void => {
    if (written.get(name) !== value) parts!.root.style.setProperty(name, value);
    written.set(name, value);
  };
  /** From which sides, and how far. A window at the right is written from the right: as the page gets wider it is there
   *  before anything has been measured. */
  const hang = (corner: Corner, x: number, y: number): void =>
    put('--pu-chat-inset', [corner.foot ? 'auto' : px(y), corner.right ? px(x) : 'auto', corner.foot ? px(y) : 'auto', corner.right ? 'auto' : px(x)].join(' '));
  const write = (at: ChatPlace, corner: Corner): void => {
    const { across, down } = ground!;
    hang(corner, corner.right ? across.whole - at.x - at.w : at.x, corner.foot ? down.whole - at.y - at.h : at.y);
    put('--pu-chat-w', px(at.w));
    put('--pu-chat-h', px(at.h));
  };
  const TOP_LEFT: Corner = { right: false, foot: false };

  const draw = (): void => {
    const { housing, large, round, dock, from: before } = read();
    const { root } = parts!;
    if (housing === 'docked') put('--pu-chat-w', px(docked()));
    else if (!ground) return;
    else if (housing === 'folded') {
      const at = foldedPlace(
        round || before === 'docked' ? null : (kept ?? keep(place(), ground)),
        { w: round ? root.offsetWidth : track().rest, h: root.offsetHeight },
        ground,
        mirrored !== (dock?.side === 'start'),
      );
      hang(at.corner, at.x, at.y);
      if (!round) put('--pu-chat-w', px(at.w));
      root.setAttribute('data-corner', `${at.corner.foot ? 'bottom' : 'top'} ${at.corner.right ? 'right' : 'left'}`);
    } else if (large) write(largePlace(ground), TOP_LEFT);
    else {
      const at = place();
      const by = kept ?? keep(at, ground);
      write(at, { right: by.across.far, foot: by.down.far });
    }
    tell();
  };

  /** The edges say how large the window is. */
  const tell = (): void => {
    if (!edges.size || (!ground && read().housing !== 'docked')) return;
    for (const [grip, el] of edges) {
      // Docked before the ground is known, the dock's edge has its size and the others have nothing to say yet.
      if (!ground && grip !== 'dock') continue;
      const { now, least, most } = measured(grip);
      const said = { now: String(now), min: String(least), max: String(most), text: read().size(now) };
      for (const [name, value] of Object.entries(said)) if (el.getAttribute(`aria-value${name}`) !== value) el.setAttribute(`aria-value${name}`, value);
    }
  };
  /** The size an edge stands for, and its bounds. */
  const measured = (grip: Grip): { now: number; least: number; most: number; rest: number } => {
    if (grip === 'dock') return { now: docked(), ...track() };
    const down = grip === 's' || grip === 'n';
    const { least, most } = down ? ground!.down : ground!.across;
    return { now: down ? place().h : place().w, least, most, rest: Math.max(least, Math.min(most, down ? FLOAT.h : FLOAT.w)) };
  };

  // ------------------------------------------------------------------------------------------------ on its way
  /**
   * The room of what is said. At rest it is what the window leaves it. Folded, it stays as large as it was, out of
   * sight: nothing in it is laid out anew, and it is where it was when the window opens. Under way it has at once the
   * size it will have, so that its lines break anew once and not at every frame. What is typed goes along with the
   * window's own width, but into the button and out of it: there it is as wide as it was.
   */
  const fit = (size: { w: number; h: number } | null): void => {
    const { room, foot } = parts!;
    room.style.width = size ? px(size.w) : '';
    room.style.height = size ? px(size.h) : '';
    foot.style.width = size && rounding ? px(size.w) : '';
  };
  const stop = (): void => {
    going?.stop();
    going = null;
    fit(read().housing === 'folded' ? open : null);
  };
  const go = (since: DOMRect): void => {
    const { root, frame, body } = parts!;
    if (!since.width) return;
    const size = { w: body.offsetWidth, h: body.offsetHeight };
    going = glide(root, frame, since, () => {
      going = null;
      stop();
    });
    if (going?.sized && read().housing !== 'folded') fit(size);
  };

  const look = (): void => {
    if (!parts) return;
    open = { w: parts.room.offsetWidth, h: parts.room.offsetHeight };
    seen = parts.frame.getBoundingClientRect();
  };

  const settle = (): void => {
    if (!parts) return;
    const since = seen;
    seen = null;
    const { housing, large, round } = read();
    const next = `${housing} ${housing === 'folded' ? (round ? 'round' : 'field') : large}`;
    const turned = next !== form;
    if (turned) rounding = next.endsWith('round') || form.endsWith('round');
    form = next;
    if (hand && !holds(hand.grip)) letGo();
    measure();
    hear();
    if (hand) return again();
    if (turned) stop();
    const before = [...written.values()].join();
    draw();
    // Asked for what it is already, or is on its way to be, it goes on as it does.
    if (!turned && [...written.values()].join() === before) return;
    if (!turned) stop();
    if (since) go(since);
  };

  /** What it stands in has another size. */
  const changed = (): void => {
    if (!parts) return;
    const [before, was] = [ground, room];
    measure();
    // Its room is gone in the middle of a drag (its panel was hidden): there is nowhere to hold it.
    if (!ground && hand && hand.grip !== 'dock') letGo();
    // (An observer tells of a thing once as it begins to watch it.)
    if (!ground || (before && room.w === was.w && room.h === was.h && room.top === was.top)) return;
    hear();
    if (hand) {
      if (before && hand.grip !== 'dock') hand.base = stand(keep(hand.base, before), ground);
      return again();
    }
    const since = going && parts.frame.getBoundingClientRect();
    stop();
    draw();
    if (since) go(since);
  };

  const attach = (its: WindowParts): (() => void) => {
    parts = its;
    const { root } = its;
    const view = root.ownerDocument.defaultView;
    holder = holderOf(root);
    root.toggleAttribute('data-in-window', holder === null);
    const unwatch = watchSize([holder], changed);
    if (!holder) view?.addEventListener('resize', changed);
    return () => {
      letGo();
      going?.stop();
      going = null;
      unwatch();
      view?.removeEventListener('resize', changed);
      parts = null;
      form = '';
      written.clear();
    };
  };

  // ------------------------------------------------------------------------------------------------ by hand
  const holds = (grip: Grip): boolean => {
    const { housing, large } = read();
    return grip === 'dock' ? housing === 'docked' : housing === 'floating' && !large;
  };

  const press = (): void => {
    if (parts && ground) pressed = place().x + (going ? seenIn(parts.root, parts.frame.getBoundingClientRect()).x : 0);
  };

  const take = (grip: Grip, at: DragAt, tag: HTMLElement | null = null): boolean => {
    if (!parts || hand || !holds(grip) || (!ground && grip !== 'dock')) return false;
    const { root, frame } = parts;
    let base = grip === 'dock' ? { x: 0, y: 0, w: docked(), h: 0 } : place();
    let since: DOMRect | null = null;
    if (going && grip !== 'dock') {
      // Taken hold of on its way, it is moved from where it is seen; by its head, it goes on growing under the pointer.
      since = frame.getBoundingClientRect();
      const { x, y, w, h } = seenIn(root, since);
      const here = { x: base.x + x, y: base.y + y, w, h };
      base = grip === 'move' ? caughtAt(pressed + at.x, here, base, ground!) : placeIn(here, ground!, mirrored);
    }
    hand = { grip, base, now: base, from: since ? { x: at.dx, y: at.dy } : { x: 0, y: 0 }, at, tag, free: showCursor(root.ownerDocument, GESTURES[grip]) };
    root.setAttribute('data-dragging', grip);
    if (since) {
      stop();
      show(base);
      if (grip === 'move') go(since);
    }
    return true;
  };

  /** Where the drag has the window now. */
  const reached = ({ grip, base, from: start, at }: Hand): ChatPlace => {
    const [dx, dy] = [at.dx - start.x, at.dy - start.y];
    if (grip === 'dock') return { ...base, w: dockWidthIn(base.w + (innerRight() ? dx : -dx), track()) };
    return grip === 'move' ? carried(base, dx, dy, ground!) : stretched(grip, base, dx, dy, ground!);
  };
  const show = (now: ChatPlace): void => {
    const { grip, tag } = hand!;
    const ask = read();
    hand!.now = now;
    if (grip === 'dock') put('--pu-chat-w', px(now.w));
    else write(now, TOP_LEFT);
    if (tag) tag.textContent = grip === 'dock' ? ask.size(now.w) : ask.size(now.w, now.h);
    if (grip === 'dock') ask.onDockInput?.(now.w);
    else ask.onPlaceInput?.(now);
  };
  /** The drag's last point once more: the ground may have changed under it. */
  const again = (): void => {
    const now = reached(hand!);
    if (!samePlace(now, hand!.now)) show(now);
  };

  const move = (at: DragAt): void => {
    if (!hand) return;
    hand.at = at;
    const { grip, tag } = hand;
    const now = reached(hand);
    if (!samePlace(now, hand.now) || tag?.textContent === '') show(now);
    // The tag is beside the pointer, along the edge that is pulled.
    if (tag && grip.length === 1) tag.style.setProperty(grip === 'n' || grip === 's' ? 'left' : 'top', px(Math.round(grip === 'n' || grip === 's' ? at.x : at.y)));
    else if (tag && grip === 'dock') tag.style.setProperty('top', px(Math.round(at.y)));
  };

  /** Nothing is in the hand, and the page is told so. */
  const letGo = (): void => {
    if (!hand) return;
    hand.free();
    parts?.root.removeAttribute('data-dragging');
    if (hand.tag) hand.tag.textContent = '';
    hand = null;
  };

  /** To another place, seen on its way there or (`at once`) not; the application is told of it, once. */
  const arrive = (next: ChatPlace, atOnce = false): void => {
    const since = parts!.frame.getBoundingClientRect();
    const news = !samePlace(next, place());
    if (news) kept = keep(next, ground!);
    stop();
    draw();
    if (!atOnce) go(since);
    if (news) read().onPlace?.(next);
  };
  const widen = (next: number, atOnce = false): void => {
    const since = parts!.frame.getBoundingClientRect();
    const news = next !== docked();
    if (news) width = next;
    stop();
    draw();
    if (!atOnce) go(since);
    if (news) read().onDockWidth?.(next);
  };

  const drop = (): void => {
    if (!hand) return;
    const { grip, now } = hand;
    letGo();
    if (grip === 'dock') widen(now.w);
    else arrive(grip === 'move' ? restingPlace(now, ground!) : now);
  };
  const back = (): void => {
    if (!hand) return;
    const { grip } = hand;
    letGo();
    if (grip === 'dock') {
      widen(docked());
      read().onDockInput?.(docked());
    } else {
      arrive(place());
      read().onPlaceInput?.(place());
    }
  };

  // ------------------------------------------------------------------------------------------------ by the keyboard
  const key = (grip: Grip, press: { key: string; shiftKey: boolean }): boolean => {
    if (!parts || hand || !holds(grip) || (!ground && grip !== 'dock')) return false;
    const down = grip === 's';
    const [more, less] = down ? ['ArrowDown', 'ArrowUp'] : (grip === 'dock' ? innerRight() : grip === 'e') ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
    const limits = measured(grip);
    const next = sizeByKey(press, limits.now, limits, { more: more!, less: less! });
    if (next === null) return false;
    const atOnce = press.key.startsWith('Arrow');
    if (grip === 'dock') widen(next, atOnce);
    else if (grip !== 'move') arrive(resized(grip, place(), down ? { h: next } : { w: next }, ground!), atOnce);
    return true;
  };
  const rest = (grip: Grip): void => {
    if (!parts || hand || !holds(grip)) return;
    if (grip === 'dock') widen(track().rest);
    else if (grip !== 'move' && ground) arrive(resized(grip, place(), { ...(/[ew]/.test(grip) ? { w: FLOAT.w } : {}), ...(/[ns]/.test(grip) ? { h: FLOAT.h } : {}) }, ground));
  };
  const corner = (name: NamedCorner): void => {
    if (parts && ground && !hand && holds('move')) arrive(inCorner(cornerCalled(name, mirrored), place(), ground));
  };
  const cornered = (): NamedCorner | undefined => {
    if (!ground || !holds('move')) return undefined;
    const at = place();
    return CORNERS.find((name) => samePlace(at, inCorner(cornerCalled(name, mirrored), at, ground!)));
  };

  const edge = (grip: Grip, element: HTMLElement | null): void => {
    if (!element) edges.delete(grip);
    else {
      edges.set(grip, element);
      if (parts) tell();
    }
  };

  return { attach, edge, look, settle, press, take, move, drop, back, key, rest, corner, cornered, mirrored: () => mirrored };
}
