'use client';
// Focus: the point of a picture that stays in view when its box changes shape, and the part of the picture kept (the
// crop), set on the picture itself. A Frame, with the point as a handle, the crop as a ring over a shaded picture with
// a handle at each corner and a body that moves it whole, what boxes of other shapes would keep round the point, and
// under it the same numbers, in %.
//
// The value contract: whatever moves it (a handle, the body, a key, a number under it), one gesture is inputs of the
// whole value and one commit of it. One gesture at a time over the whole: a new press ends what still runs with its
// commit, and what still speaks of a gesture that has ended is not heard; keys are left alone while something is
// dragged. While a gesture runs, the picture's part of it is drawn by style, outside React.
import {
  createElement as h,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { announce } from './announce.ts';
import { useCommitHold } from './commit-hold.ts';
import { cornerEdges, CORNERS, edgesTo, isCropped, isShape, keptBox, leastOf, moveSpot, placeNames, pointTo, shapeName, standing, STEP, wellOf, type Corner, type Crop, type FocusValue, type Spot } from './focus-point-math.ts';
import { useTouchScope } from './density.ts';
import { isRtl } from './float.ts';
import { FrameBase } from './frame.ts';
import { FrameContext, type FrameGeometry, type Mods } from './frame-view.ts';
import { useGestureEnds } from './gesture-ends.ts';
import { nextGesture } from './gesture.ts';
import { Handle, placeHandle } from './handle.ts';
import { wasAnswered } from './hold.ts';
import { keySteps } from './key-steps.ts';
import { drawPicture, type PictureSlot } from './live-limit.ts';
import type { MenuEntry } from './menu-lines.ts';
import { Pair, type PairSide } from './pair.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { usePictureMessages } from './picture-messages.ts';
import { usePicturesMessages, type PicturesMessages } from './pictures-messages.ts';
import type { Two } from './two-numbers.ts';
import type { Commit, GestureKind, ValueEvents } from './types.ts';
import { useLatest, usePointerDrag } from './use-pointer-drag.ts';

export { keptBox, type Crop, type FocusValue } from './focus-point-math.ts';

export type FocusProps = ValueEvents<FocusValue> & {
  /** The point, and the crop or none, in shares of the picture. */
  value: FocusValue;
  /** Your still of the picture. A function is told it is near and not live: a still is asked for. */
  picture: PictureSlot;
  /** The picture's width over its height, as it is shown (a picture turned on its side: after the turn). */
  ratio: number;
  /** The crop's handles and numbers. Default true. A crop given is drawn either way. */
  crop?: boolean;
  /** The least the crop keeps, as a share of each side. Default 0.1; never less than 0.01, an arrow's step. */
  least?: number;
  /** Shapes of boxes (width over height) whose kept part is drawn round the point. */
  boxes?: readonly number[];
  title?: string;
  /** IconButtons in the head. */
  actions?: ReactNode;
  /** Its accessible name. Default the title, else "Focus". */
  label?: string;
  /** The still is on its way: the well breathes, the handles and the numbers work. An `img` still loading is seen by
   *  itself; say it for a picture you draw yourself. */
  loading?: boolean;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

/** What a gesture is called when it commits, how what it moved is said, and the spot it moves, if it moves one. */
type Named = { label: string; says: (value: FocusValue) => string; spot?: Spot };
/** A gesture in hand: the value it has reached. */
type Live = Named & { gesture: string; value: FocusValue };

type Control = {
  /** The value being drawn while a gesture runs, else null. */
  live(): FocusValue | null;
  subscribe(listener: () => void): () => void;
  /** A press: what still runs ends with its commit. */
  press(): void;
  /** A gesture has a spot (dx, dy) from where it began. */
  move(spot: Spot, dx: number, dy: number, gesture: string, shape?: boolean): void;
  /** A gesture steps a spot on from where it has got to. */
  step(value: FocusValue, spot: Spot, gesture: string): void;
  end(gesture: string): void;
  cancel(gesture: string): void;
  /** The numbers under the picture; with `commit` (its label), the gesture's end. */
  numbers(which: Numbers, two: Two, gesture: string, commit?: string): void;
  /** One commit of its own (a double press, a line of the menu). */
  set(make: (now: FocusValue) => FocusValue, kind: GestureKind, spot: Spot, label: string): void;
  /** Whether something is dragged now, over the picture or in a number. */
  dragged(): boolean;
  drop(): void;
};

type Numbers = 'point' | 'across' | 'down';

const percent = (share: number): string => `${Math.round(share * 1000) / 10}%`;
const inPercent = (share: number): number => Math.round(share * 1e8) / 1e6;
const DRAGS = /^(drag|scrub):/;

/** Edges of the crop and their places, in words: "left 8%, top 6%". */
const edgesAre = (crop: Crop, edges: readonly (keyof Crop)[], words: PicturesMessages): string => edges.map((edge) => `${words.cropEdge[edge]} ${percent(crop[edge])}`).join(', ');

/** Where things stand, in words: the point across and down, a corner by its two edges, the body by all four. */
function whereIs(value: FocusValue, spot: Spot, least: number, words: PicturesMessages): string {
  const now = standing(value, least);
  if (spot === 'point') return words.focusAt(percent(now.x), percent(now.y));
  return edgesAre(now.crop, spot === 'crop' ? ['left', 'top', 'right', 'bottom'] : cornerEdges(spot), words);
}

// ------------------------------------------------------------------------------------------- the marks on the picture

type MarksProps = {
  /** The value React draws: the one given, a commit not applied yet, or the one a gesture has reached. */
  shown: FocusValue;
  control: Control;
  least: number;
  crop: boolean;
  boxes: readonly number[];
  ratio: number;
  disabled: boolean | string;
  menu: readonly MenuEntry[];
  chosen: Spot | null;
  choose(spot: Spot | null): void;
};

/** A rectangle of the picture as the frame shows it, in shares of the well: null where nothing of it is seen. */
type Seen = { left: number; top: number; right: number; bottom: number };

const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const middle = (value: FocusValue, spot: Spot, least: number): { x: number; y: number } => {
  const now = standing(value, least);
  if (spot === 'point') return now;
  if (spot === 'crop') return { x: (now.crop.left + now.crop.right) / 2, y: (now.crop.top + now.crop.bottom) / 2 };
  const [along, down] = cornerEdges(spot);
  return { x: now.crop[along], y: now.crop[down] };
};

/** The handles, the shade, the crop and the kept parts. Drawn by React at rest, moved by style during a gesture. */
function Marks(props: MarksProps): JSX.Element {
  const { shown, control, least, crop: cropped, boxes, disabled, chosen, choose, menu } = props;
  const words = usePicturesMessages();
  const { handle: handleWord, chosen: chosenWord } = usePictureMessages();
  const geometry = useContext(FrameContext)!;
  const well = wellOf(props.ratio);
  const off = disabled !== false;
  const latest = useLatest({ props, geometry, words, well });

  /** A place of the picture in shares of the well, whose middle a wide picture stands across. */
  const inWell = (at: { x: number; y: number }): { x: number; y: number } => ({ x: at.x, y: well.top + at.y * well.height });

  const handles = useRef(new Map<Spot, HTMLButtonElement>()).current;
  const body = useRef<HTMLButtonElement | null>(null);
  const shade = useRef<HTMLDivElement | null>(null);
  const ring = useRef<HTMLDivElement | null>(null);
  const kept = useRef(new Map<number, HTMLElement>()).current;
  // The names in the kept boxes as they are laid out, read when they change and not as they move: which of two that would
  // lie on each other steps aside is worked out from their sizes.
  const names = useRef<{ rtl: boolean; sizes: Map<number, { width: number; height: number }> }>({ rtl: false, sizes: new Map() });
  useBrowserLayoutEffect(() => {
    const sizes = new Map([...kept].map(([i, el]) => {
      const name = el.firstElementChild as HTMLElement | null;
      return [i, { width: name?.offsetWidth ?? 0, height: name?.offsetHeight ?? 0 }] as const;
    }));
    names.current = { rtl: isRtl(shade.current), sizes };
  }, [boxes.map(shapeName).join(' '), geometry.width, geometry.height]);

  const paint = (value: FocusValue): void => {
    const { geometry: geo, props: p, words: w, well: box } = latest.current;
    const { view } = geo;
    const now = standing(value, p.least);
    const seen = (part: Crop): Seen => {
      const x = (n: number): number => (n - view.x) * view.zoom + 0.5;
      const y = (n: number): number => (box.top + n * box.height - view.y) * view.zoom + 0.5;
      return { left: x(part.left), top: y(part.top), right: x(part.right), bottom: y(part.bottom) };
    };
    const lay = (el: HTMLElement | null, at: Seen, held = false): void => {
      if (!el) return;
      const [left, top, right, bottom] = held ? [Math.max(0, at.left), Math.max(0, at.top), Math.min(1, at.right), Math.min(1, at.bottom)] : [at.left, at.top, at.right, at.bottom];
      const pct = (n: number): string => `${Math.round(Math.max(0, n) * 1e6) / 1e4}%`;
      el.style.left = `${Math.round(left * 1e6) / 1e4}%`;
      el.style.top = `${Math.round(top * 1e6) / 1e4}%`;
      el.style.width = pct(right - left);
      el.style.height = pct(bottom - top);
    };
    for (const [spot, el] of handles) {
      const at = middle(value, spot, p.least);
      placeHandle(el, { x: at.x, y: box.top + at.y * box.height }, geo);
      const where = whereIs(value, spot, p.least, w);
      el.setAttribute('aria-valuetext', where);
      el.setAttribute('aria-label', `${spot === 'point' ? w.focusPoint : w.crop}, ${where}`);
      el.setAttribute('aria-valuenow', String(inPercent(at.x)));
    }
    const some = isCropped(value, p.least);
    const at = seen(now.crop);
    // The crop taken away under the keyboard (an undo): the keyboard goes to the point, not to nothing.
    if (!some && body.current && body.current.ownerDocument.activeElement === body.current) handles.get('point')?.focus({ preventScroll: true });
    for (const el of [shade.current, ring.current, body.current]) if (el) el.hidden = !some;
    if (shade.current) {
      lay(shade.current, seen({ left: 0, top: 0, right: 1, bottom: 1 }));
      const { left, top, right, bottom } = now.crop;
      const pt = (x: number, y: number): string => `${inPercent(x)}% ${inPercent(y)}%`;
      // The picture with the part kept cut out of it.
      shade.current.style.clipPath = `polygon(evenodd, ${[pt(0, 0), pt(1, 0), pt(1, 1), pt(0, 1), pt(0, 0), pt(left, top), pt(right, top), pt(right, bottom), pt(left, bottom), pt(left, top)].join(', ')})`;
    }
    lay(ring.current, at);
    // The body takes a press only where the picture is seen.
    lay(body.current, at, true);
    if (body.current) {
      const where = whereIs(value, 'crop', p.least, w);
      body.current.setAttribute('aria-valuetext', where);
      body.current.setAttribute('aria-label', `${w.moveCrop}, ${where}`);
      body.current.setAttribute('aria-valuenow', String(inPercent(now.crop.left)));
    }
    const parts = [...kept].map(([i, el]) => ({ i, el, part: seen(keptBox(value, p.ratio, p.boxes[i] ?? 1)) }));
    for (const { el, part } of parts) lay(el, part);
    if (!parts.length || !(geo.width > 0) || !(geo.height > 0)) return;
    const { rtl, sizes } = names.current;
    const places = placeNames(
      parts.map(({ i, part }) => ({ left: part.left * geo.width, top: part.top * geo.height, right: part.right * geo.width, width: 0, height: 0, ...sizes.get(i) })),
      rtl,
    );
    parts.forEach(({ el }, n) => {
      const name = el.firstElementChild as HTMLElement | null;
      if (!name) return;
      name.style.insetInlineStart = `${Math.round(places[n]!.along)}px`;
      name.style.top = `${Math.round(places[n]!.down)}px`;
    });
  };
  const painter = useLatest(paint);

  // What React has drawn: where a handle's own press or key begins.
  const drawn = useRef(shown);
  /** Where a held arrow left its handle, as the handle has it, until that is drawn: a press on it begins there. */
  const left = useRef<{ spot: Spot; x: number; y: number } | null>(null);
  useBrowserLayoutEffect(() => {
    drawn.current = shown;
    left.current = null;
    paint(control.live() ?? shown);
  });
  useEffect(
    () =>
      control.subscribe(() => {
        const live = control.live();
        if (live) painter.current(live);
      }),
    [control, painter],
  );

  // ------------------------------------------------------------------------------------------------- the handles
  // A handle says where it would be; what counts is how far that is from where it was drawn as its gesture began.
  const grips = useRef(new Map<Spot, { gesture: string | null; x: number; y: number }>()).current;
  const gripOf = (spot: Spot, gesture: string | null): { gesture: string | null; x: number; y: number } => {
    const place = middle(drawn.current, spot, latest.current.props.least);
    const from = left.current?.spot === spot ? left.current : { x: place.x, y: latest.current.well.top + place.y * latest.current.well.height };
    const grip = { gesture, x: from.x, y: from.y };
    grips.set(spot, grip);
    return grip;
  };
  const lines = (): readonly MenuEntry[] => latest.current.props.menu;
  const handle = (spot: Spot): JSX.Element => {
    const at = middle(shown, spot, least);
    const where = whereIs(shown, spot, least, words);
    return h(Handle, {
      key: spot,
      ref: (el: HTMLButtonElement | null) => void (el ? handles.set(spot, el) : handles.delete(spot)),
      kind: spot === 'point' ? 'point' : 'shape',
      ...(spot === 'point' ? { colour: 'var(--pu-accent)' } : {}),
      ...inWell(at),
      label: spot === 'point' ? words.focusPoint : words.crop,
      value: where,
      range: { now: inPercent(at.x), min: 0, max: 100 },
      step: STEP,
      selected: chosen === spot,
      disabled,
      menu: lines,
      onPress: () => {
        gripOf(spot, null);
        control.press();
        choose(spot);
      },
      onInput: (to: { x: number; y: number }, mods: Mods, gesture: string) => {
        const keys = gesture.startsWith('key:');
        let grip = grips.get(spot);
        if (!grip || (grip.gesture !== gesture && (keys || grip.gesture !== null))) grip = gripOf(spot, gesture);
        grip.gesture = gesture;
        // An arrow's step is a share of the picture on both sides; a drag's travel is the well's.
        const tall = keys ? 1 : latest.current.well.height;
        control.move(spot, to.x - grip.x, (to.y - grip.y) / tall, gesture, !keys && mods.shift);
      },
      // The value as a whole is held for a late store, not one handle's place: the handle follows what it is given.
      onCommit: (c: Commit<{ x: number; y: number }>) => {
        if (c.gesture.startsWith('key:')) left.current = { spot, ...c.value };
        control.end(c.gesture);
        return false as unknown as void;
      },
      onCancel: (_from: unknown, gesture: string) => control.cancel(gesture),
    });
  };

  // ------------------------------------------------------------------------------------------------- the body
  const pressed = useRef({ id: -1, chosen: false });
  const drag = usePointerDrag<HTMLButtonElement>({
    disabled: off,
    onPress: () => {
      pressed.current.chosen = latest.current.props.chosen === 'crop';
      control.press();
      choose('crop');
    },
    // Under a finger a tap chooses before a drag moves; two fingers are the view's; a hold that opened the menu is over.
    onStart: (at) => (at.pointerType !== 'touch' || pressed.current.chosen) && !latest.current.geometry.twoFingers() && !wasAnswered(pressed.current.id),
    onMove: (at) => {
      const { geometry: geo, well: box } = latest.current;
      if (geo.width <= 0 || geo.height <= 0) return;
      control.move('crop', at.dx / (geo.width * geo.view.zoom), at.dy / (geo.height * geo.view.zoom * box.height), at.gesture);
    },
    onEnd: (at, moved) => {
      if (moved) control.end(at.gesture);
    },
    onCancel: (gesture) => control.cancel(gesture),
  });
  const [steps] = useState(() =>
    keySteps<FocusValue>(() => ({
      input: (value, gesture) => control.step(value, 'crop', gesture),
      commit: (c) => control.end(c.gesture),
      cancel: (_from, gesture) => control.cancel(gesture),
      label: () => latest.current.words.moveCrop,
    })),
  );
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    steps.heed(event);
    if (event.key === 'Escape') {
      if (!steps.cancel()) return;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const by = ARROWS[event.key];
    if (!by || off || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const size = STEP * (event.shiftKey ? 10 : event.altKey ? 0.1 : 1);
    steps.step(event.key, drawn.current, (now) => moveSpot(now, 'crop', by[0] * size, by[1] * size, least), event.repeat);
  };

  const some = isCropped(shown, least);
  // The body is hidden by `paint` alone, once the keyboard has left it: hidden by React first, as the crop went, a
  // browser would take the keyboard from it and give it to nothing. So what React writes is how it was first drawn.
  const [bare] = useState(!some);
  const where = whereIs(shown, 'crop', least, words);
  return h(
    'div',
    { className: 'pu-focuspoint__marks', 'data-disabled': off || undefined },
    h(
      'div',
      { className: 'pu-focuspoint__under' },
      h('div', { ref: shade, className: 'pu-focuspoint__shade', hidden: !some }),
      boxes.map((shape, i) =>
        h(
          'div',
          { key: i, ref: (el: HTMLDivElement | null) => void (el ? kept.set(i, el) : kept.delete(i)), className: 'pu-focuspoint__kept', role: 'img', 'aria-label': words.keptFor(shapeName(shape)) },
          h('span', { className: 'pu-focuspoint__shape', 'aria-hidden': true }, shapeName(shape)),
        ),
      ),
      h('div', { ref: ring, className: 'pu-focuspoint__crop', hidden: !some }),
    ),
    handle('point'),
    cropped
      ? h('button', {
          ref: joinRefs<HTMLButtonElement | null>(body, drag.ref),
          type: 'button',
          role: 'slider',
          className: 'pu-focuspoint__body',
          hidden: bare,
          'aria-roledescription': handleWord,
          'aria-label': `${words.moveCrop}, ${where}`,
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuenow': inPercent(standing(shown, least).crop.left),
          'aria-valuetext': where,
          'aria-disabled': off || undefined,
          'aria-description': chosen === 'crop' ? chosenWord : undefined,
          'data-chosen': chosen === 'crop' || undefined,
          onPointerDown: (event: ReactPointerEvent) => void (pressed.current.id = event.pointerId),
          onKeyDown,
          onKeyUp: (event: ReactKeyboardEvent) => {
            steps.heed(event);
            steps.release(event.key);
          },
          onBlur: () => steps.leave(),
        })
      : null,
    cropped ? CORNERS.map((corner: Corner) => handle(corner)) : null,
  );
}

// ---------------------------------------------------------------------------------------- the numbers under the picture

type FootProps = { rest: FocusValue; control: Control; least: number; crop: boolean; disabled: boolean | string; words: PicturesMessages };

/** The same value as numbers. Drawn once a frame while a gesture runs: nothing of the picture is drawn with it. */
function Foot(props: FootProps): JSX.Element {
  const { rest, control, least, crop, disabled, words } = props;
  const live = useSyncExternalStore(control.subscribe, control.live, () => null);
  const now = standing(live ?? rest, least);
  // Under a finger each number is a row of its own, with room for its name; at a desk a letter in its field.
  const root = useRef<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => root.current);
  const side = (label: string, letter: string, low: number, high: number, reset: number): PairSide => ({ label, ...(touch ? {} : { prefix: letter }), step: 1, precision: 1, unit: '%', min: inPercent(low), max: inPercent(high), resetValue: reset });
  const pair = (which: Numbers, label: string, value: Two, sides: readonly [PairSide, PairSide]): JSX.Element =>
    h(Pair, {
      key: which,
      label,
      value,
      sides,
      disabled,
      onInput: (two, gesture) => control.numbers(which, two, gesture),
      onCommit: (c) => {
        control.numbers(which, c.value, c.gesture, c.label === label ? '' : c.label);
        // Held as a whole for a late store, not by the numbers too.
        return false as unknown as void;
      },
      onCancel: (_from, gesture) => control.cancel(gesture),
    });
  const { x, y, crop: c } = now;
  const edge = (name: keyof Crop): string => words.cropNumber(words.cropEdge[name]);
  return h(
    'div',
    { ref: root, className: 'pu-focuspoint__foot' },
    pair('point', words.focus, [inPercent(x), inPercent(y)], [side(words.focusAcross, words.letters.across, c.left, c.right, 50), side(words.focusDown, words.letters.down, c.top, c.bottom, 50)]),
    crop ? pair('across', words.cropAcross, [inPercent(c.left), inPercent(c.right)], [side(edge('left'), words.letters.left, 0, c.right - least, 0), side(edge('right'), words.letters.right, c.left + least, 1, 100)]) : null,
    crop ? pair('down', words.cropDown, [inPercent(c.top), inPercent(c.bottom)], [side(edge('top'), words.letters.top, 0, c.bottom - least, 0), side(edge('bottom'), words.letters.bottom, c.top + least, 1, 100)]) : null,
  );
}

// ---------------------------------------------------------------------------------------------------- the part

const sameFocus = (a: FocusValue, b: FocusValue): boolean => {
  if (a === b) return true;
  const [c, d] = [a.crop ?? null, b.crop ?? null];
  return a.x === b.x && a.y === b.y && (c === d || (c !== null && d !== null && c.left === d.left && c.top === d.top && c.right === d.right && c.bottom === d.bottom));
};

export function Focus(props: FocusProps): JSX.Element {
  const { value: given, picture, ratio, crop = true, title, actions, label, loading = false, disabled = false } = props;
  const boxes = (props.boxes ?? []).filter(isShape);
  const words = usePicturesMessages();
  const least = leastOf(props.least);
  const off = disabled !== false;
  const root = useRef<HTMLDivElement | null>(null);
  const frame = useRef<HTMLElement | null>(null);
  const [, redraw] = useState(0);
  const [chosen, setChosen] = useState<Spot | null>(null);

  // -------------------------------------------------------------------------------------- one gesture over the whole
  const hold = useCommitHold<FocusValue>(() => root.current?.ownerDocument.defaultView, sameFocus);
  const rest = hold.read(given);
  // The commit just made, until the next drawing: a gesture begun before it begins from there.
  const fresh = useRef<FocusValue | null>(null);
  fresh.current = null;
  const latest = useRef({ props, given, words, least });
  latest.current = { props, given, words, least };
  const live = useRef<Live | null>(null);
  /** The name of the next input or commit, taken with it: the gesture it ends keeps its own. */
  const next = useRef<Named>({ label: '', says: () => '' });
  /** Gestures that have ended, however they did: what still speaks of one is not heard. */
  const over = useRef<string[]>([]);
  const listeners = useRef(new Set<() => void>()).current;
  const now = (): FocusValue => live.current?.value ?? fresh.current ?? hold.read(latest.current.given);
  const tell = (): void => {
    const { gesture = '', spot } = live.current ?? {};
    if (spot && gesture.startsWith('drag:')) root.current?.setAttribute('data-dragging', spot === 'point' || spot === 'crop' ? spot : 'corner');
    else root.current?.removeAttribute('data-dragging');
    for (const heard of [...listeners]) heard();
  };
  const close = (gesture: string): Live | null => {
    const was = live.current;
    over.current = [...over.current.slice(-31), gesture];
    live.current = null;
    return was;
  };
  const events: ValueEvents<FocusValue> = {
    onInput: (value, gesture) => {
      live.current = { gesture, value, ...next.current };
      tell();
      latest.current.props.onInput?.(value, gesture);
    },
    onCommit: (commit) => {
      const { says } = close(commit.gesture) ?? next.current;
      fresh.current = commit.value;
      const answer: unknown = latest.current.props.onCommit(commit);
      // What the application refused has not moved: a gesture that ended this one begins where it began, and it is not
      // said.
      if (answer === false) fresh.current = commit.from;
      else announce(latest.current.words.nowAt(commit.label, says(commit.value)), root.current?.ownerDocument);
      return answer as void;
    },
    onCancel: (from, gesture) => {
      close(gesture);
      latest.current.props.onCancel?.(from, gesture);
    },
  };
  const ends = useGestureEnds<FocusValue>({
    get label() {
      return live.current?.label ?? words.focus;
    },
    get value() {
      return now();
    },
    given,
    hold,
    events,
    ended: () => {
      tell();
      redraw((n) => n + 1);
    },
  });

  const control = useMemo<Control>(() => {
    const heard = (gesture: string): boolean => !over.current.includes(gesture);
    const named = (spot: Spot): Named => {
      const { words: w, least: room } = latest.current;
      return { spot, label: spot === 'point' ? w.focus : spot === 'crop' ? w.moveCrop : w.crop, says: (value) => whereIs(value, spot, room, w) };
    };
    /** Another gesture still in hand ends first, and this one begins where that left the value. */
    const begin = (gesture: string): FocusValue => {
      ends.finish(gesture);
      return ends.begun() ?? now();
    };
    const input = (gesture: string, name: Named, make: (base: FocusValue) => FocusValue): void => {
      if (!heard(gesture)) return;
      const value = make(begin(gesture));
      // Nothing moved since it was last sent, or yet.
      if (sameFocus(value, now())) return;
      next.current = name;
      ends.input(value, gesture);
    };
    const finish = (gesture: string): void => {
      if (live.current?.gesture === gesture) ends.finish();
      else if (heard(gesture)) over.current = [...over.current.slice(-31), gesture];
    };
    return {
      live: () => live.current?.value ?? null,
      subscribe(listener) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
      press: () => ends.finish(),
      move: (spot, dx, dy, gesture, shape) => input(gesture, named(spot), (base) => moveSpot(base, spot, dx, dy, latest.current.least, shape)),
      step: (value, spot, gesture) => input(gesture, named(spot), () => value),
      end: finish,
      cancel(gesture) {
        if (live.current?.gesture === gesture) ends.cancel(latest.current.given, gesture);
        else finish(gesture);
      },
      numbers(which, two, gesture, label) {
        if (!heard(gesture)) return;
        const { words: w, least: room } = latest.current;
        const edges = which === 'across' ? (['left', 'right'] as const) : (['top', 'bottom'] as const);
        // A number that was not touched stays as it was written.
        const share = (n: number, was: number): number => (n === inPercent(was) ? was : n / 100);
        const make = (base: FocusValue): FocusValue => {
          const was = standing(base, room);
          if (which === 'point') return pointTo(base, share(two[0], was.x), share(two[1], was.y), room);
          return edgesTo(base, { [edges[0]]: share(two[0], was.crop[edges[0]]), [edges[1]]: share(two[1], was.crop[edges[1]]) }, room);
        };
        const name: Named =
          which === 'point' ? { label: label || w.focus, says: (value) => whereIs(value, 'point', room, w) } : { label: label || w.crop, says: (value) => edgesAre(standing(value, room).crop, edges, w) };
        if (label === undefined) {
          input(gesture, name, make);
          return;
        }
        const from = begin(gesture);
        const value = make(from);
        next.current = name;
        if (!sameFocus(value, from)) ends.commit({ value, from, gesture, label: name.label });
        else if (live.current) ends.cancel(latest.current.given, gesture);
      },
      set(make, kind, spot, label) {
        const gesture = nextGesture(kind);
        const from = begin(gesture);
        const value = make(from);
        if (sameFocus(value, from)) return;
        next.current = named(spot);
        ends.commit({ value, from, gesture, label });
      },
      dragged: () => live.current !== null && DRAGS.test(live.current.gesture),
      drop() {
        if (live.current) ends.cancel(latest.current.given, live.current.gesture);
      },
    };
  }, []);

  // Turned off in the middle of a gesture: it is taken back.
  useEffect(() => {
    if (off) control.drop();
  }, [off, control]);

  const shown = live.current?.value ?? rest;

  // ------------------------------------------------------------------------------------------------ its picture
  // An image still coming, seen by itself: its load and its failure do not bubble, and are heard on their way down.
  const [coming, setComing] = useState(false);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const look = (): void => setComing(Array.from(el.querySelectorAll<HTMLImageElement>('.pu-focuspoint__picture img')).some((img) => !img.complete));
    look();
    el.addEventListener('load', look, true);
    el.addEventListener('error', look, true);
    return () => {
      el.removeEventListener('load', look, true);
      el.removeEventListener('error', look, true);
    };
  }, [picture]);
  const well = wellOf(ratio);
  const still = h(
    'div',
    { className: 'pu-focuspoint__picture', style: { top: `${well.top * 100}%`, height: `${well.height * 100}%` } },
    drawPicture(picture, { live: false, near: true }),
  );

  const reason = typeof disabled === 'string' ? disabled : undefined;
  useBrowserLayoutEffect(() => {
    if (reason) frame.current?.setAttribute('aria-description', reason);
    else frame.current?.removeAttribute('aria-description');
  }, [reason]);

  // ----------------------------------------------------------------------------------------- its menu, its keys
  const showWhole = (): void => {
    // The crop's own handle goes with it, and the closing menu could not give the keyboard back to it.
    root.current?.querySelector<HTMLElement>('.pu-handle')?.focus({ preventScroll: true });
    control.set((from) => ({ ...from, crop: null }), 'menu', 'crop', words.showWhole);
  };
  const menu: MenuEntry[] = [
    { id: 'middle', label: words.pointToMiddle, disabled: off, onSelect: () => control.set((from) => pointTo(from, 0.5, 0.5, latest.current.least), 'menu', 'point', words.pointToMiddle) },
    ...(crop ? [{ id: 'whole', label: words.showWhole, disabled: off || !isCropped(shown, least), onSelect: showWhole }] : []),
  ];
  /** While something is dragged the keys are left alone: only Esc is heard, which the drag takes. */
  const onKeyDownCapture = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (!control.dragged() || /^(Escape|Shift|Alt|Control|Meta)$/.test(event.key)) return;
    // The application's own chords (⌘ Z) are its own, but the view does not change under a drag.
    if ((event.metaKey || event.ctrlKey) && !/^[-+=_]$/.test(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, props.ref),
      className: 'pu-focuspoint',
      'data-disabled': off || undefined,
      // By which the picture narrows under a finger, to keep within its height.
      style: { '--pu-focuspoint-ratio': String(well.ratio) } as CSSProperties,
      onKeyDownCapture,
    },
    h(FrameBase, {
      ref: frame,
      title: title ?? words.focus,
      ...(title === undefined && !actions ? { bare: true } : {}),
      ...(actions ? { actions } : {}),
      ...(label ? { label } : {}),
      ratio: well.ratio,
      loading: loading || coming,
      picture: still,
      menu,
      onPicture: (at: { x: number; y: number }, how: 'press' | 'double') => {
        const place: { x: number; y: number } = { x: at.x, y: (at.y - well.top) / well.height };
        if (how === 'double') {
          if (!off) control.set((from) => pointTo(from, place.x, place.y, latest.current.least), 'set', 'point', words.focus);
          return;
        }
        const { crop: c } = standing(shown, least);
        const inside = crop && isCropped(shown, least) && place.x >= c.left && place.x <= c.right && place.y >= c.top && place.y <= c.bottom;
        if (!inside) setChosen(null);
      },
      foot: h(Foot, { rest: shown, control, least, crop, disabled, words }),
      children: h(Marks, { shown, control, least, crop, boxes, ratio, disabled, menu, chosen, choose: setChosen }),
    }),
  );
}
