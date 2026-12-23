// Where a chat's window stands and how large it is, as arithmetic: no page, no element and no React in here, so a
// test and a browser get the same numbers. chat.ts measures what the window stands in, asks here, and writes the
// answer down.
//
// A window is two spans, one across and one down, and each is worked out by itself on a track: from where to where it
// may stand, and how short and how long it may be. Whatever is asked of a span, the answer is whole pixels, inside
// its track.
//
// A window is kept as its size and its distance from the two sides it is nearest to, not as a point: when the page
// gets wider, a window at the right is still at the right. What is kept is what the person made; a page too small for
// it draws less of it, and forgets nothing.

/** A floating window's place in its container: from the container's top left, in CSS pixels. */
export type ChatPlace = { x: number; y: number; w: number; h: number };

/** How small and how large a person can make a floating window. */
export type ChatBounds = { minW: number; minH: number; maxW: number; maxH: number };

/** The column a docked chat is: its side, how narrow and how wide it can be made, and what a double press gives back. */
export type ChatDock = { side?: 'start' | 'end'; min?: number; max?: number; rest?: number };

/** What a window stands in: the container's size, and what is kept free at its top. */
export type Room = { w: number; h: number; top: number };

/** The edge or the corner that is pulled, by the points of the compass. */
export type Pull = 'n' | 'e' | 's' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/** A corner of the container, as it is seen. */
export type Corner = { right: boolean; foot: boolean };

/** The same corners as they are read: the start of a line is the right in a page that reads from the right. */
export type NamedCorner = 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end';

/** Between a window and the container's edges. */
export const MARGIN = 8;
/** Let go this near to a corner, a window goes into it. */
export const SNAP = 48;
/** A floating window before anybody made it another size. */
export const FLOAT = { w: 380, h: 560 } as const;
/** The least a floating window is, and the widest; how much of the container's height it takes at most. */
export const LEAST = { w: 320, h: 400 } as const;
export const WIDEST = 640;
export const TALLEST = 0.85;
/** The large window is no wider than this. */
export const LARGE = 960;
/** The docked column. */
export const DOCK = { least: 300, most: 480, rest: 340 } as const;
/** The folded field, away from the corner it stands in, when it was not folded from a floating window. */
export const FOLD_IN = 16;

/** One axis of a window: where it begins, and how long it is. */
type Span = { at: number; size: number };

/** One axis of the room: its whole length, where a span may begin and must end, and how long a span may be. */
type Track = { whole: number; from: number; to: number; least: number; most: number };

/** A room with its bounds worked in: what every question below is asked of. */
export type Ground = { across: Track; down: Track };

/** One axis of a window as it is kept: how long, and how far from the nearer side (`far` is the right, or the foot). */
type Hung = { size: number; gap: number; far: boolean };

/** A window as it is kept while the page round it changes. */
export type Kept = { across: Hung; down: Hung };

/** A number held between two; where they cross, the first of them wins. */
const held = (n: number, least: number, most: number): number => Math.max(least, Math.min(most, n));

/** A size somebody gave, or the one that stands for it when it is no size at all. */
const sound = (given: number | undefined, instead: number): number => (given !== undefined && given >= 0 ? given : instead);

function trackOf(whole: number, from: number, to: number, least: number, most: number): Track {
  // A container shorter than its own margins has nothing left between them; and then nothing is less than nothing.
  const end = Math.max(0, to);
  const start = Math.min(from, end);
  const low = Math.min(Math.ceil(least), end - start);
  return { whole, from: start, to: end, least: low, most: held(Math.floor(most), low, end - start) };
}

/** The room and the bounds as two tracks. The container wins over the bounds, and a least over a greatest. */
export function groundOf(room: Room, bounds: Partial<ChatBounds> = {}): Ground {
  const w = Math.floor(sound(room.w, 0));
  const h = Math.floor(sound(room.h, 0));
  return {
    across: trackOf(w, MARGIN, w - MARGIN, sound(bounds.minW, LEAST.w), sound(bounds.maxW, WIDEST)),
    down: trackOf(
      h,
      Math.ceil(sound(room.top, MARGIN)),
      h - MARGIN,
      sound(bounds.minH, LEAST.h),
      sound(bounds.maxH, h * TALLEST),
    ),
  };
}

const across = (place: ChatPlace): Span => ({ at: place.x, size: place.w });
const down = (place: ChatPlace): Span => ({ at: place.y, size: place.h });
const placeOf = (x: Span, y: Span): ChatPlace => ({ x: x.at, y: y.at, w: x.size, h: y.size });

/** A span made to fit: its length first, and then where it begins. */
function seat(span: Span, track: Track): Span {
  const size = held(Math.round(span.size), track.least, track.most);
  return { at: held(Math.round(span.at), track.from, track.to - size), size };
}

/** The two places are one. */
export const samePlace = (a: ChatPlace, b: ChatPlace): boolean =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** The corners by the way they are read, and the corner one of them is. */
export const CORNERS: readonly NamedCorner[] = ['top-start', 'top-end', 'bottom-start', 'bottom-end'];
export const cornerCalled = (name: NamedCorner, mirrored: boolean): Corner => ({
  right: name.endsWith('end') !== mirrored,
  foot: name.startsWith('bottom'),
});

/** A window of this size in a corner, at the margin. */
export function inCorner(corner: Corner, size: { w: number; h: number }, ground: Ground): ChatPlace {
  const end = (far: boolean, size: number, track: Track): Span => seat({ at: far ? track.whole : 0, size }, track);
  return placeOf(end(corner.right, size.w, ground.across), end(corner.foot, size.h, ground.down));
}

/** Where a window opens that was never placed: in the corner at the end of the foot. */
export const firstPlace = (ground: Ground, mirrored = false): ChatPlace =>
  inCorner({ right: !mirrored, foot: true }, FLOAT, ground);

/** A place somebody gave, whole and inside. What is no number in it is as in the first place. */
export function placeIn(given: Partial<ChatPlace>, ground: Ground, mirrored = false): ChatPlace {
  const first = firstPlace(ground, mirrored);
  const or = (n: number | undefined, instead: number): number => (Number.isFinite(n) ? (n as number) : instead);
  const size = { w: sound(or(given.w, first.w), first.w), h: sound(or(given.h, first.h), first.h) };
  return placeOf(
    seat({ at: or(given.x, first.x), size: size.w }, ground.across),
    seat({ at: or(given.y, first.y), size: size.h }, ground.down),
  );
}

/** A window as it is kept: by the sides it is nearest to. Exactly in the middle, by the right and the foot. */
export function keep(place: ChatPlace, ground: Ground): Kept {
  const hang = (span: Span, track: Track): Hung => {
    const after = track.whole - span.at - span.size;
    const far = after <= span.at;
    return { size: span.size, gap: far ? after : span.at, far };
  };
  return { across: hang(across(place), ground.across), down: hang(down(place), ground.down) };
}

/** Where a kept window stands in a room, that one or another. */
export function stand(kept: Kept, ground: Ground): ChatPlace {
  const unhang = (hung: Hung, track: Track): Span => {
    // Its length first: a window that has to be shorter is still as far from the side it hangs on.
    const size = held(hung.size, track.least, track.most);
    return seat({ at: hung.far ? track.whole - hung.gap - size : hung.gap, size }, track);
  };
  return placeOf(unhang(kept.across, ground.across), unhang(kept.down, ground.down));
}

/** Carried so far, its size as it was. */
export function carried(place: ChatPlace, dx: number, dy: number, ground: Ground): ChatPlace {
  return placeOf(
    seat({ at: place.x + dx, size: place.w }, ground.across),
    seat({ at: place.y + dy, size: place.h }, ground.down),
  );
}

/** Which end of each axis a pull has hold of: -1 its beginning, 1 its end, 0 neither. */
type Hold = -1 | 0 | 1;
const holdsOf = (pull: Pull): { x: Hold; y: Hold } => ({
  x: pull.endsWith('w') ? -1 : pull.endsWith('e') ? 1 : 0,
  y: pull.startsWith('n') ? -1 : pull.startsWith('s') ? 1 : 0,
});

/** Pulled so far by an edge or a corner: what is opposite stays where it is, and the margin stops what is pulled. */
export function stretched(pull: Pull, place: ChatPlace, dx: number, dy: number, ground: Ground): ChatPlace {
  const stretch = (span: Span, hold: Hold, by: number, track: Track): Span => {
    if (hold === 0) return seat(span, track);
    const end = span.at + span.size;
    const space = hold > 0 ? track.to - span.at : end - track.from;
    const size = held(Math.round(span.size + hold * by), track.least, Math.min(track.most, space));
    return seat({ at: hold > 0 ? span.at : end - size, size }, track);
  };
  const holds = holdsOf(pull);
  return placeOf(stretch(across(place), holds.x, dx, ground.across), stretch(down(place), holds.y, dy, ground.down));
}

/**
 * Given a size outright (by a key on an edge, by a double press on one): what is opposite stays where it is as long as
 * there is room, and then the window comes in from the margin. So a window in a corner can be made larger by keys.
 */
export function resized(pull: Pull, place: ChatPlace, size: { w?: number; h?: number }, ground: Ground): ChatPlace {
  const resize = (span: Span, hold: Hold, wanted: number | undefined, track: Track): Span => {
    if (wanted === undefined) return seat(span, track);
    const length = held(Math.round(wanted), track.least, track.most);
    return seat({ at: hold < 0 ? span.at + span.size - length : span.at, size: length }, track);
  };
  const holds = holdsOf(pull);
  return placeOf(resize(across(place), holds.x, size.w, ground.across), resize(down(place), holds.y, size.h, ground.down));
}

/** The corner a window let go here goes into, or null: near a side and near the top or the foot, both. */
export function cornerNear(place: ChatPlace, ground: Ground): Corner | null {
  /** The end that is near, true for the far one; null when neither is. */
  const near = (span: Span, track: Track): boolean | null => {
    const before = span.at - track.from;
    const after = track.to - span.at - span.size;
    if (Math.min(before, after) > SNAP) return null;
    return after <= before;
  };
  const right = near(across(place), ground.across);
  const foot = near(down(place), ground.down);
  return right === null || foot === null ? null : { right, foot };
}

/** Where a window let go here comes to rest: in a corner that is near, or where it is. */
export function restingPlace(place: ChatPlace, ground: Ground): ChatPlace {
  const corner = cornerNear(place, ground);
  return corner ? inCorner(corner, place, ground) : place;
}

/** The large window: as tall as the room, as wide as it can be read, in the middle. */
export function largePlace(ground: Ground): ChatPlace {
  const { across: x, down: y } = ground;
  const w = Math.min(LARGE, x.to - x.from);
  return { x: held(Math.round((x.whole - w) / 2), x.from, x.to - w), y: y.from, w, h: y.to - y.from };
}

/**
 * A window caught on its way, by a point `hold` across the container. It stands from now on so that the point it was
 * taken at stays under the pointer while its size goes on to what it will be.
 */
export function caughtAt(hold: number, seen: ChatPlace, going: ChatPlace, ground: Ground): ChatPlace {
  const part = seen.w > 0 ? held((hold - seen.x) / seen.w, 0, 1) : 0;
  return carried({ ...going, x: hold - part * going.w, y: seen.y }, 0, 0, ground);
}

/** The folded field in its corner: the sides it is measured from, how far from each, and how wide it is. */
export type FoldedPlace = { corner: Corner; x: number; y: number; w: number };

/**
 * Where a window folds: in its own corner, as far from the sides as it was; or, when it was no floating window
 * (`kept` is null), at the end of the foot, a little further in. `size` is the folded field's own.
 */
export function foldedPlace(
  kept: Kept | null,
  size: { w: number; h: number },
  ground: Ground,
  mirrored = false,
): FoldedPlace {
  const corner = kept ? { right: kept.across.far, foot: kept.down.far } : { right: !mirrored, foot: true };
  const w = Math.min(size.w, ground.across.to - ground.across.from);
  /** As far as it was from its side, and still inside at the other. */
  const gap = (wanted: number, far: boolean, length: number, track: Track): number =>
    far
      ? held(wanted, track.whole - track.to, track.whole - track.from - length)
      : held(wanted, track.from, track.to - length);
  return {
    corner,
    x: gap(kept ? kept.across.gap : FOLD_IN, corner.right, w, ground.across),
    y: gap(kept ? kept.down.gap : FOLD_IN, corner.foot, size.h, ground.down),
    w,
  };
}

/**
 * The docked column's least, greatest and resting width: the consumer's or the regular ones, put in order, and none of
 * them wider than `whole`, what the column stands in.
 */
export function dockTrack(dock: ChatDock = {}, whole = Infinity): { least: number; most: number; rest: number } {
  const least = Math.min(Math.round(sound(dock.min, DOCK.least)), whole);
  const most = held(Math.round(sound(dock.max, DOCK.most)), least, whole);
  return { least, most, rest: held(Math.round(sound(dock.rest, DOCK.rest)), least, most) };
}

/** A docked width somebody gave, held to its column. What is no number is the resting width. */
export function dockWidthIn(given: number | undefined, track: { least: number; most: number; rest: number }): number {
  return Number.isFinite(given) ? held(Math.round(given as number), track.least, track.most) : track.rest;
}

/** What a key on an edge that is focused does to the size it stands for, or null for a key that is not the edge's. */
export function sizeByKey(
  press: { key: string; shiftKey: boolean },
  size: number,
  limits: { least: number; most: number; rest: number },
  /** Which way the edge is made larger: the key that does it, and the one that does the opposite. */
  keys: { more: string; less: string },
  /** What one press adds; with ⇧ five times as much. */
  by = 8,
): number | null {
  const step = press.shiftKey ? 5 * by : by;
  const wanted =
    press.key === keys.more ? size + step
    : press.key === keys.less ? size - step
    : press.key === 'Home' ? limits.least
    : press.key === 'End' ? limits.most
    : press.key === 'Enter' ? limits.rest
    : null;
  return wanted === null ? null : held(wanted, limits.least, limits.most);
}
