'use client';
// Stops: a gradient's colours on a bar, each stop a swatch on the lane under it. A press on the bar adds the colour it
// shows there and holds it to be dragged on; a stop is dragged between its neighbours, or off the lane to be taken away;
// the chosen one has its colour (ColourValue's field and picker), its place and its bin in a row under the lane. What a
// sequence is, and every change of one, are colour/stops.ts's sums.
//
// The value is the list as it is given. One out of order, or that does not run the whole way, is drawn as orderStops
// reads it, and is written so only once something in it is changed.
//
// In a ValueRow.Custom it takes the row's name and is off with it; its menu is its own. Such a row is given `stacked`: the bar
// wants its whole width. Beside the name in a narrow one, the chosen stop's row takes two lines.
//
// A stop is that stop through every change of the list, made here or elsewhere: its element, its picker and what is typed
// for it go with it, by a key of its own (sameStops), and so does the choice of it. One that is gone leaves the choice to the
// nearest.
//
// One gesture at a time (`Run`), whatever it is made with: a drag, a held key, the picker, the place's field. Its moves are
// inputs; it ends in one commit, or in one cancel when it came back to where it began, at Esc, and when the part goes
// away. One that another has ended is heard no more, though its finger is still down.
import {
  createElement as h,
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type Ref,
} from 'react';
import { parseColour, toHex } from '../colour/colour.ts';
import { evenStops, fewerStops, FINELY, moveStop, nearestStop, orderStops, paintedStops, putStop, recolourStop, removeStop, resolveStops, reverseStops, sameStops, shownAt, stopReach, stopsFrom, stopsToCSS, widestPlace, type ColourStop } from '../colour/stops.ts';
import { MoreIcon, TrashIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { caption, useChoice, useStanding, whyTip } from './choice.ts';
import { useColourMessages } from './colour-messages.ts';
import { codeOf } from './colour-panel.ts';
import { ColourValueBase, type ColourHandle } from './colour-value.ts';
import { sameData } from './commit-hold.ts';
import { isDeleteKey } from './delete-key.ts';
import { useTouchScope } from './density.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { keySteps } from './key-steps.ts';
import { byPointer } from './lift-guard.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { typedFieldAt } from './menu-host.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { followed, usePalette, type LinkedColour, type PaletteColour } from './palette-context.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { RowContext } from './row-context.ts';
import { Skeleton } from './skeleton.ts';
import { writeValue } from './sums.ts';
import { lookOf } from './swatch.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit, GestureKind, ValueEvents } from './types.ts';
import { keepTyped } from './typing.ts';
import { usePointerDrag, type DragAt, type DragEngineOptions } from './use-pointer-drag.ts';
import { Value, type Controlled } from './value.ts';

type Sequence = readonly ColourStop[];

export type StopsProps = Controlled<readonly ColourStop[]> &
  ValueEvents<readonly ColourStop[]> & {
    label: string;
    /** Most stops. Default 128. */
    max?: number;
    /** The sequence is read round a loop: its first and last are one colour, and a change of either changes both. One given
     *  with two that differ is closed by the first change of it. */
    closes?: boolean;
    /** Reads count colours of the sequence evenly, as the consumer's renderer does: the bar is painted with them (33; 1,001
     *  where a stop stands between those or two stand near one another), and "Copy as CSS" copies what it then shows.
     *  Default: mixed in OKLab, as sampleStops. */
    sample?(stops: readonly ColourStop[], count: number): readonly string[];
    /** The named colours a stop can follow; default the PaletteProvider's. */
    palette?: readonly PaletteColour[];
    /** Whether a stop's colour keeps an opacity. Default true; false for a renderer that has none. The bar mixes it as it
     *  mixes the colours, straight; a renderer that paints the stops as plain CSS weighs each colour by its opacity, and
     *  shows another picture where opacities differ: give it sampleStops' colours, or say `sample`. */
    alpha?: boolean;
    /** Marks of other things over the bar, at places from 0 to 1, each named to a reader. */
    ticks?: readonly { at: number; label: string; chosen?: boolean }[];
    /** The chosen stop's place in the list, null for none. Left out, the part keeps it, the first to begin with. */
    selected?: number | null;
    /** Another stop is chosen, or the one chosen has another place in the list: after a change you make yourself (an undo, another
     *  person's edit) too, unless you change `selected` with it. */
    onSelect?(index: number | null): void;
    /** Its own menu in place of the one it has; false: none, and no button for it. */
    menu?: readonly MenuEntry[] | false;
    /** Several sequences that differ: the bar is empty, and any change sets them all. */
    mixed?: boolean;
    /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
    disabled?: boolean | string;
    loading?: boolean;
    ref?: Ref<HTMLDivElement>;
  };

/** Past this many stops the ones not chosen are drawn as ticks; past the next one the menu offers fewer. */
const DENSE = 16;
const MANY = 8;
/** How near a stop a press takes hold of it (px): a finger's, a mouse's; and in any scope, half of what it asks of a target. */
const REACH = { touch: 22, mouse: 12 } as const;
/** How far aside a finger goes before the stop it holds moves (px): a drag's own slop for one. */
const ASIDE = 8;
/** Two presses on the bar this near in time (ms), and within REACH of each other, are one: the second adds nothing. */
const TWICE_MS = 320;
/** The system's own swipes begin this near a side of the screen (px). */
const SCREEN_EDGE = 16;
/** A stop pulled down follows the pointer this far under the lane's middle (px), and no further. */
const FOLLOWS = 72;
/** What is left between the lane and a picker's sheet under it (px). */
const OVER_SHEET = 8;
/** The keys of the stop that has the keyboard, as a reader is told them, once for all of them. (⇧ with ⌥ and an arrow is the
 *  longer step.) */
const STOP_KEYS = ['⌥ ←', '⌥ →', '⌫', '↵', 'I'] as const;

const noWatch = (): (() => void) => () => {};
const languageHere = (): string => document.documentElement.lang || 'en';
const colourOf = (stop: ColourStop): LinkedColour => (stop[2] === undefined ? { value: stop[1] } : { value: stop[1], link: stop[2] });
const share = (at: number): number => Math.min(1, Math.max(0, at));
/** A loop closed: its last stop takes the first's colour, and what that follows. One closed already is handed back. */
const closed = (list: Sequence): Sequence => recolourStop(list, 0, list[0]![1], list[0]![2], true);
/** A place as the field writes it: in percent, to a tenth. */
const percentOf = (at: number): number => Number((at * 100).toFixed(1));

/** The stop chosen as it was drawn last, to be found again in the next list: its key, its place; and `selected` as it was
 *  given then. */
type Stood = { key: number; at: number; given: number | null | undefined };

/** A drag of the part's own, the stop under the pointer. */
type Drag = {
  /** Lets go of it, when another gesture ends it. */
  letGo(): void;
  /** The sequence with the stop its press has just added, and the one chosen before. */
  added?: { stops: Sequence; was: number | null; stood: Stood | null };
};

type Live = {
  gesture: string;
  /** What a history will call it. */
  label: string;
  /** The stop it is about, in `work`. */
  index: number;
  /** The value as it began, exactly as given; what a cancel hands back; and as it is read. */
  from: Sequence;
  back: () => Sequence;
  base: Sequence;
  /** What it changes (`base`, or that with the stop it added), and what it says now. */
  work: Sequence;
  now: Sequence;
  off: Off | null;
  told: boolean;
  drag: Drag | undefined;
};

/** The stop held off the lane, to be taken away: the sequence that still has it, and where the pointer has it, along the
 *  lane and under its middle (px). */
type Off = { held: Sequence; at: number; under: number };

type Run = {
  /** The gesture in hand, begun about a stop if it is new (whatever else is in hand ends first); null for one that has
   *  ended. */
  begin(gesture: string, label: string, index: number, drag?: Drag): Live | null;
  /** An input. */
  tell(next: Sequence, gesture: string, away?: Off | null): void;
  /** Its end, at `last` when given: one commit, or a cancel when it came back. False when nothing was committed. */
  end(gesture: string, last?: Sequence, label?: string): unknown;
  drop(gesture: string): void;
  /** Ends whatever is in hand with its commit. */
  settle(): void;
};

/**
 * Brings `element` over a sheet that has risen from the foot of the screen, once that is still: by scrolling what the
 * element stands in, the innermost first, as far as each has the room and never past the element's head. Not when nothing
 * of it would then be seen, when a hand has moved it meanwhile, nor over a sheet at the side (a phone turned), which no
 * scroll uncovers it from. Returns the way to give it up.
 */
function bringOver(element: HTMLElement, sheet: HTMLElement): () => void {
  let given = false;
  const was = element.getBoundingClientRect().top;
  void Promise.allSettled((sheet.getAnimations?.() ?? []).map((one) => one.finished)).then(() => {
    const view = element.ownerDocument.defaultView;
    const { top, bottom } = element.getBoundingClientRect();
    if (given || !view || sheet.hasAttribute('data-side') || Math.abs(top - was) > 1) return;
    const page = element.ownerDocument.scrollingElement;
    const edge = sheet.getBoundingClientRect().top;
    const steps: [box: Element, by: number][] = [];
    let head = top;
    let left = bottom + OVER_SHEET - edge;
    for (let box = element.parentElement; box && left > 0; box = box.parentElement) {
      const look = view.getComputedStyle(box);
      if (box === page || /auto|scroll/.test(look.overflowY)) {
        const start = (box === page ? 0 : box.getBoundingClientRect().top) + (parseFloat(look.scrollPaddingTop) || 0);
        const by = Math.floor(Math.min(left, box.scrollHeight - box.clientHeight - box.scrollTop, head - start));
        if (by > 0) {
          steps.push([box, by]);
          head -= by;
          left -= by;
        }
      }
      // What scrolls around it leaves it where it is.
      if (look.position === 'fixed') break;
    }
    if (head >= edge) return;
    const behavior = view.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    for (const [box, by] of steps) box.scrollBy({ top: by, behavior });
  });
  return () => {
    given = true;
  };
}

// ------------------------------------------------------------------------------------------------ one stop

type StopProps = {
  index: number;
  at: number;
  /** Its colour as a swatch draws it (swatch.ts). */
  paint: string;
  whole: string;
  clear: boolean;
  chosen: boolean;
  linked: boolean;
  /** Held off the lane by so much (px): let go there, it is taken away. */
  under: number | null;
  tab: number | undefined;
  /** Its name to a reader; its colour and its place, shown on rest. */
  name: string;
  colour: string;
  place: string;
  quiet: boolean;
  bind(index: number, element: HTMLElement | null): void;
};

const Stop = memo(function Stop(props: StopProps): JSX.Element {
  const { index, chosen, linked, under } = props;
  return h(Tooltip, {
    label: props.colour,
    more: props.place,
    kind: 'label',
    // Over it, it would cover the very colours.
    side: 'bottom',
    disabled: props.quiet,
    children: h(
      'div',
      {
        ref: (element: HTMLElement | null) => props.bind(index, element),
        role: 'option',
        className: 'pu-stops__stop',
        tabIndex: props.tab,
        'aria-selected': chosen,
        'aria-label': props.name,
        'data-index': index,
        // What a press here means is worked out: the nearest of them, as far as the scope asks of a target.
        'data-reach': '',
        'data-chosen': chosen || undefined,
        'data-off': under !== null || undefined,
        // A sheet it stands in is not dragged by it.
        'data-pu-no-drag': '',
        style: { '--pu-stops-at': String(props.at), '--pu-stops-away': `${under ?? 0}px` } as Record<string, string>,
      },
      h(
        'span',
        { className: 'pu-swatch', 'data-shape': 'squircle', 'data-chosen': chosen || undefined, 'data-linked': linked || undefined, 'data-clear': props.clear || undefined, 'aria-hidden': true },
        h('span', { className: 'pu-swatch__shape', style: { '--pu-swatch-colour': props.paint, '--pu-swatch-whole': props.whole } as Record<string, string> }),
      ),
    ),
  });
});

// ------------------------------------------------------------------------------------------------ the part

type Paint = { css: string; clear: boolean };

/**
 * A gradient's colours on a bar, as wide as its place. In a `ValueRow.Custom`, give that row `stacked`: the bar and the chosen
 * colour's row then have its whole width, under the name.
 */
export function Stops(props: StopsProps): JSX.Element {
  return h(StopsBase, props);
}

/** Stops as a part that writes a sentence about them holds them: the sentence, and the id of the element it stands in. */
export function StopsBase(props: StopsProps & { about?: { id: string; words: string } | undefined }): JSX.Element {
  const { label, max = 128, closes = false, alpha = true, ticks, mixed = false, loading = false } = props;
  const words = useColourMessages();
  const messages = useMessages();
  const around = usePalette();
  const palette = props.palette ?? around;
  const locale = useSyncExternalStore(noWatch, languageHere, () => 'en');
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const lane = useRef<HTMLDivElement | null>(null);
  const paint = useRef<HTMLSpanElement | null>(null);
  const more = useRef<HTMLButtonElement | null>(null);
  const [options] = useState(() => new Map<number, HTMLElement>());
  const colour = useRef<ColourHandle | null>(null);
  const touch = useTouchScope(() => root.current);
  const platform = useKeyPlatform();
  const [, redraw] = useState(0);
  const again = (): void => redraw((n) => n + 1);

  const { off: barred, reason, native, named, describedBy } = useStanding(label, props.disabled, root);
  const off = barred || loading;
  const choice = useChoice<Sequence>(props, stage);
  const given = choice.value;
  const ordered = useMemo(() => orderStops(given), [given]);
  try {
    if (process.env.NODE_ENV !== 'production' && ordered !== given && given.length > 0) warnOnce(`Stops "${label}" was given stops out of order, or that do not run from 0 to 1. It draws them as orderStops() reads them: give your renderer the same.`);
  } catch {
    // A page with no bundler has no `process`: not developing.
  }

  const live = useRef<Live | null>(null);
  const here = useRef(true);
  // Since the last drawing: where a commit of ours left the sequence, and the stop chosen.
  const reached = useRef<Sequence | null>(null);
  reached.current = null;
  const asked = useRef<{ index: number | null } | null>(null);
  asked.current = null;
  const [own, setOwn] = useState<number | null>(0);

  /** The keys of the list drawn last. */
  const keyed = useRef<{ of: Sequence; keys: readonly number[]; next: number }>({ of: [], keys: [], next: 0 });
  const list = live.current?.work ?? ordered;
  if (!sameData(keyed.current.of, list)) {
    let { of, keys: before, next } = keyed.current;
    keyed.current = { of: list, keys: sameStops(of, list).map((i) => before[i] ?? next++), next };
  }
  const { keys } = keyed.current;
  /** Null: nothing to follow. What is said is then an index of the list as it is. */
  const stood = useRef<Stood | null>(null);
  const picked = props.selected === undefined ? own : props.selected;
  const saidIndex = picked === null || !(picked >= 0) ? null : Math.min(picked, list.length - 1);
  const follows = saidIndex !== null && stood.current?.given === props.selected ? stood.current : null;
  const foundIndex = follows ? keys.indexOf(follows.key) : saidIndex;
  const gone = foundIndex === -1;
  const chosenIndex = gone ? nearestStop(list, follows!.at) : foundIndex;

  const newest = { props, words, messages, palette, choice, given, off, chosen: chosenIndex, locale };
  const latest = useRef(newest);
  latest.current = newest;

  /** The sequence as it stands: the one given, or the one just committed. */
  const standing = (): Sequence => reached.current ?? latest.current.given;
  const chosenNow = (): number | null => {
    const index = asked.current ? asked.current.index : latest.current.chosen;
    return index === null ? null : Math.min(index, (live.current?.work ?? orderStops(standing())).length - 1);
  };
  /** `anew`: one that stands where the one chosen before it stood is another stop all the same. */
  const choose = (index: number | null, anew = false): void => {
    const before = chosenNow();
    if (index === before && !anew) return;
    asked.current = { index };
    stood.current = null;
    setOwn(index);
    if (index !== before) latest.current.props.onSelect?.(index);
  };
  /** The key of the stop that has the keyboard; and the keyboard promised to the one chosen, once it is drawn: `pressed` by the
   *  pointer, without the ring that is the keyboard's. */
  const holds = useRef<number | null>(null);
  const promised = useRef<{ pressed: boolean } | null>(null);
  const giveKeys = (pressed = false): void => {
    promised.current = { pressed };
    again();
  };
  /** Chooses the stop that takes another's place, or that has come beside it, and gives it the keyboard if a stop has it. */
  const chooseInstead = (index: number | null, pressed = false): void => {
    choose(index, true);
    if (holds.current !== null) giveKeys(pressed);
  };
  const percent = (at: number): string => `${writeValue(at * 100, { locale: latest.current.locale, decimals: 0, precision: 1 })}%`;
  const say = (text: string): void => announce(text, root.current?.ownerDocument);
  /** What is said of a stop taken away: with what a history calls taking it back. */
  const takenSaid = (index: number): string => {
    const { words: w, messages: m } = latest.current;
    return w.stopTaken(index + 1, m.undo(w.removeStop));
  };

  // ---------------------------------------------------------------------------------------------- the paint

  /** The stops as they are seen: each with its named colour of the moment, and with no opacity where none is kept. */
  const seen = (list: Sequence): Sequence => {
    const { palette: colours, props: p } = latest.current;
    const shown = resolveStops(list, colours);
    if (p.alpha !== false) return shown;
    return shown.map((stop) => {
      const read = parseColour(stop[1]);
      return !read || read.a === 1 ? stop : stop[2] === undefined ? [stop[0], toHex({ ...read, a: 1 })] : [stop[0], toHex({ ...read, a: 1 }), stop[2]];
    });
  };
  const painted = useRef<{ of: readonly unknown[]; paint: Paint } | null>(null);
  /** What the bar is painted with, along the lane, and whether what is under it shows. */
  const paintOf = (list: Sequence): Paint => {
    const { palette: colours, props: p } = latest.current;
    const of = [list, colours, p.sample, p.alpha];
    // Asked for by hand as a gesture moves, then again as React draws.
    if (painted.current?.of.every((one, i) => one === of[i])) return painted.current.paint;
    const points = paintedStops(seen(list), p.sample);
    const css = `linear-gradient(to right, ${points.map(([at, hex]) => `${hex} calc(var(--pu-stops-inset) + var(--pu-stops-room) * ${Number(at.toFixed(5))})`).join(', ')})`;
    const made = { css, clear: points.some(([, hex]) => (parseColour(hex)?.a ?? 1) < 1) };
    painted.current = { of, paint: made };
    return made;
  };
  /** The colour the bar shows at a place, as it would be kept. */
  const colourAt = (list: Sequence, at: number): string => {
    const { props: p } = latest.current;
    const shown = seen(list);
    const all = p.sample?.(shown, FINELY);
    const read = parseColour(all?.[Math.round(at * (all.length - 1))] ?? '');
    return read ? toHex(p.alpha === false ? { ...read, a: 1 } : read) : shownAt(shown, at);
  };

  // ---------------------------------------------------------------------------------------------- the gesture

  /** What a gesture leaves of `base`: in a loop, one that is closed, though it came open; the very same when it came back. */
  const mended = (next: Sequence, base: Sequence): Sequence => (latest.current.props.closes && !sameData(next, base) ? closed(next) : next);
  /** The list a commit of ours was made from, until the application gives another: what it still gives is not a change. */
  const sent = useRef<Sequence | null>(null);
  const commit = (value: Sequence, from: Sequence, gesture: string, called: string): unknown => {
    const answer = latest.current.choice.commit(value, from, gesture, called);
    if (answer === false) return false;
    reached.current = value;
    sent.current = sameData(orderStops(from), value) ? null : orderStops(from);
    return answer;
  };

  // The picker's gestures ended from outside it: what stands in it begins anew with each, so that a dial still running or a
  // finger still down there shows nothing more either.
  const ended = useRef(0);
  /** The press on the bar that did something last: where (px along the lane), and when; null once what it added is given
   *  back. */
  const onBar = useRef<{ x: number; at: number } | null>(null);
  const run = useMemo<Run>(() => {
    // The gestures ended last. What still speaks of one of them is not heard.
    let over: string[] = [];
    const close = (gesture: string): void => {
      over = [...over.slice(-15), gesture];
      live.current = null;
      again();
    };
    /** Nothing came of it: the stop its press added is gone, and the one chosen before is chosen again. */
    const unchoose = (l: Live): void => {
      if (!l.drag?.added) return;
      onBar.current = null;
      chooseInstead(l.drag.added.was, true);
      stood.current = l.drag.added.stood;
    };
    const run: Run = {
      begin(gesture, called, index, drag) {
        const now = live.current;
        if (now?.gesture === gesture) return now;
        if (over.includes(gesture)) return null;
        run.settle();
        const from = standing();
        const base = orderStops(from);
        const next: Live = { gesture, label: called, index, from, back: latest.current.choice.hold.start(from), base, work: drag?.added?.stops ?? base, now: base, off: null, told: false, drag };
        live.current = next;
        return next;
      },
      tell(to, gesture, away = null) {
        const l = live.current;
        if (l?.gesture !== gesture) return;
        const next = mended(to, l.base);
        const changed = !sameData(next, l.now);
        l.now = next;
        l.off = away;
        brush(l);
        again();
        if (!changed) return;
        l.told = true;
        latest.current.props.onInput?.(next, gesture);
      },
      end(gesture, last, called) {
        const l = live.current;
        if (l?.gesture !== gesture) return false;
        const next = mended(last ?? l.now, l.base);
        close(gesture);
        if (sameData(next, l.base)) {
          unchoose(l);
          if (l.told) latest.current.props.onCancel?.(l.back(), gesture);
          return false;
        }
        const { words: w } = latest.current;
        const what = called ?? (l.off ? w.removeStop : l.label);
        const answer = commit(next, l.from, gesture, what);
        if (answer === false) {
          unchoose(l);
          return false;
        }
        if (l.off) {
          chooseInstead(Math.min(l.index, next.length - 1), true);
          say(takenSaid(l.index));
        } else say(w.stopSaid(what, l.index + 1, next.length, percent(next[l.index]?.[0] ?? 0)));
        return answer;
      },
      drop(gesture) {
        const l = live.current;
        if (l?.gesture !== gesture) return;
        close(gesture);
        unchoose(l);
        if (l.told) latest.current.props.onCancel?.(l.back(), gesture);
      },
      settle() {
        const l = live.current;
        if (!l) return;
        run.end(l.gesture);
        if (l.drag) l.drag.letGo();
        else ended.current += 1;
      },
    };
    return run;
  }, []);

  /** Steps by the keys: a press, or a key held, is one gesture (key-steps.ts), of the stop that has the keyboard. */
  const stepping = useRef(0);
  const steps = useMemo(
    () =>
      keySteps<Sequence>(() => ({
        input: (next, gesture) => {
          if (run.begin(gesture, latest.current.words.moveStop, stepping.current)) run.tell(next, gesture);
        },
        commit: (c: Commit<Sequence>) => run.end(c.gesture),
        cancel: (_, gesture) => run.drop(gesture),
        label: () => '',
        // Whether it came back is the run's to say.
        same: () => false,
      })),
    [],
  );
  /** Ends whatever is in hand, with its commit; what is being typed first. `on`: what has been pressed, given by a press that
   *  acts before it has ended, for only then would what is typed anywhere else be kept by itself (typing.ts). The field of
   *  this part's own row is left: the row may be another stop's next, and an input method's word is kept as its field is left. */
  const settle = (on: Element | null = null): void => {
    keepTyped(on);
    const field = typedFieldAt(root.current?.ownerDocument.activeElement ?? null);
    if (field && root.current?.contains(field)) field.blur();
    steps.leave();
    run.settle();
  };

  /** A change made at once: one commit. `to`: the stop chosen after it. */
  const act = (change: (list: Sequence) => Sequence, kind: GestureKind, called: string, to?: number, said?: string): boolean => {
    if (latest.current.off || !here.current) return false;
    const from = standing();
    const base = orderStops(from);
    const made = change(base);
    if (sameData(made, base) && !latest.current.props.mixed) return false;
    const next = latest.current.props.closes ? closed(made) : made;
    if (commit(next, from, nextGesture(kind), called) === false) return false;
    if (to !== undefined) chooseInstead(to);
    say(said ?? latest.current.words.stopsSaid(called, next.length));
    return true;
  };

  /** A stop put at a place, of the colour the bar shows there; null, and why said, when it cannot be. */
  const added = (at: number): { stops: Sequence; index: number } | null => {
    const list = orderStops(standing());
    const made = putStop(list, at, max, (place) => colourAt(list, place));
    if (!made) say(list.length >= max ? words.stopsFull(max) : words.noRoomForStop);
    return made;
  };
  const addAt = (at: number, kind: GestureKind): boolean => {
    settle();
    const made = latest.current.off ? null : added(at);
    if (!made) return false;
    const said = words.stopSaid(words.addStop, made.index + 1, made.stops.length, percent(made.stops[made.index]![0]));
    return act(() => made.stops, kind, words.addStop, made.index, said);
  };
  const take = (index: number, kind: GestureKind): void => {
    settle();
    const left = orderStops(standing()).length - 1;
    if (left < 2) say(words.twoStopsLeast);
    else act((list) => removeStop(list, index, closes), kind, words.removeStop, Math.min(index, left - 1), takenSaid(index));
  };

  // ---------------------------------------------------------------------------------------------- the pointer

  /** The sequence as it is drawn: a gesture's, while there is one. */
  const drawn = (): Sequence => live.current?.off?.held ?? live.current?.now ?? orderStops(standing());
  /** The stop drawn nearest a place, of those it stands within `reach` of (px); -1 for none. Of two as near, the one chosen. */
  const nearestTo = (place: number, reach: (index: number) => number): number => {
    const list = drawn();
    const wide = lane.current?.offsetWidth ?? 0;
    const chosen = chosenNow();
    const away = (i: number): number => Math.abs(list[i]![0] * wide - place * wide);
    return list.reduce((best, _, i) => (away(i) > reach(i) || (best >= 0 && (away(i) > away(best) || (away(i) === away(best) && i !== chosen))) ? best : i), -1);
  };
  /** Half of a stop's swatch as it is drawn (px): a tick's too, where there are many. */
  const halfOf = (index: number): number => ((options.get(index)?.firstElementChild as HTMLElement | null | undefined)?.offsetWidth || 12) / 2;

  /** The press that began last on the stage: by what, when, and on what; and the stop it came down on (-1 for none), of those
   *  drawn then. */
  const pressed = useRef<{ by: string; at: number; on: Element | null; stop: number; of: Sequence }>({ by: '', at: 0, on: null, stop: -1, of: [] });
  const readPress = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const track = lane.current;
    const box = track?.getBoundingClientRect();
    const place = box ? share((event.clientX - box.left) / (box.width || 1)) : 0;
    const on = event.target as Element;
    const far = track ? Math.max(REACH[event.pointerType === 'touch' ? 'touch' : 'mouse'], parseFloat(getComputedStyle(track).getPropertyValue('--pu-target')) / 2 || 0) : 0;
    const reach = track?.contains(on) ? () => far : halfOf;
    pressed.current = { by: event.pointerType, at: event.timeStamp, on, stop: latest.current.props.mixed ? -1 : nearestTo(place, reach), of: drawn() };
  };
  /** That stop, wherever it now stands: a place typed for it, kept as the press leaves its field, moves it from under the
   *  pointer; what else a press ends may take it away. */
  const stopPressed = (): number => {
    const { stop, of } = pressed.current;
    return stop < 0 ? -1 : sameStops(of, orderStops(standing())).indexOf(stop);
  };
  /** Whether a press on the bar adds a stop there. One over a stop chooses that stop; the second of a double press does
   *  nothing: the first has done it. */
  const mayAdd = (place: number, by: 'touch' | 'mouse', time: number): boolean => {
    const last = onBar.current;
    const x = place * (lane.current?.offsetWidth ?? 0);
    onBar.current = { x, at: time };
    if (last && time - last.at < TWICE_MS && Math.abs(x - last.x) < REACH[by]) return false;
    const under = stopPressed();
    const over = under >= 0 || latest.current.props.mixed ? under : nearestTo(place, halfOf);
    if (over < 0) return true;
    choose(over);
    giveKeys(true);
    return false;
  };

  /** The stop a drag has hold of, its place as it was taken, how far off the lane it is let go to be taken away, and whether
   *  the pointer has gone aside. A finger that has not, or less than down, moves it nowhere: a thumb drifts as it swipes. */
  const grip = useRef<{ index: number; at: number; far: number; aside: boolean } | null>(null);
  const farOff = (track: HTMLElement): number => parseFloat(getComputedStyle(track).getPropertyValue('--pu-stops-off')) || 32;
  /** `y`: the pointer under the lane's top. */
  const carry = (at: DragAt, y: number): void => {
    const l = live.current;
    const track = lane.current;
    const hold = grip.current;
    if (l?.gesture !== at.gesture || !track || !hold) return;
    hold.aside ||= Math.abs(at.dx) >= Math.max(ASIDE, at.dy);
    const along = hold.at + (hold.aside ? at.dx / (track.offsetWidth || 1) : 0);
    const held = moveStop(l.work, l.index, along);
    // Off the lane under it, or off the bar over it; a finger's by how far down it has pulled, and never up.
    const past = at.pointerType === 'touch' ? at.dy : Math.max(y - track.offsetHeight, -track.offsetTop - y);
    if (past < hold.far || l.work.length < 3) run.tell(held, at.gesture);
    else run.tell(removeStop(held, l.index, closes), at.gesture, { held, at: share(along), under: Math.min(FOLLOWS, Math.round(y - track.offsetHeight / 2)) });
  };

  const barDrag = usePointerDrag<HTMLDivElement>({
    // A press is the whole of it: the stop is there at once. A finger's is a tap (onBarClick), so that a swipe goes by, and
    // what is being typed anywhere with it.
    fromPress: true,
    touchAction: 'pan-y',
    disabled: off,
    accept: (at) => at.pointerType !== 'touch',
    onStart: (at): boolean => {
      const track = lane.current;
      if (!track) return false;
      settle();
      const place = share((at.x - track.offsetLeft) / (track.offsetWidth || 1));
      const made = mayAdd(place, 'mouse', pressed.current.at) ? added(place) : null;
      if (!made || !run.begin(at.gesture, words.addStop, made.index, { letGo: barDrag.cancel, added: { stops: made.stops, was: chosenNow(), stood: stood.current } })) return false;
      grip.current = { index: made.index, at: place, far: farOff(track), aside: true };
      run.tell(made.stops, at.gesture);
      choose(made.index, true);
      giveKeys(true);
      return true;
    },
    onMove: (at) => carry(at, at.y - (lane.current?.offsetTop ?? 0)),
    onEnd: (at) => void run.end(at.gesture),
    onCancel: (gesture) => run.drop(gesture),
  });

  /** Takes hold of the stop pressed, if one was: it is chosen, and has the keyboard, unless a menu is about to take it. What
   *  is typed, a key held, and the picker of a stop still dragged by another finger end here. A mouse's press does so at once;
   *  a finger's may be a swipe of the page, and does so when it carries the stop, holds it or has been a tap. */
  const grasp = (keys = true): void => {
    const track = lane.current;
    if (!track || pressed.current.stop < 0) return;
    settle(pressed.current.on);
    const near = stopPressed();
    if (near < 0) return;
    grip.current = { index: near, at: orderStops(standing())[near]![0], far: farOff(track), aside: pressed.current.by !== 'touch' };
    choose(near);
    if (keys) giveKeys(true);
  };
  const laneTaking: DragEngineOptions = {
    // A finger holds the stops; beside them its swipe scrolls what the lane stands in.
    touchAction: 'pan-y',
    disabled: off,
    // A hold that was answered, by its own menu or by what is round it, carries nothing as the finger goes on.
    onLapse: () => {},
    onPress: (at) => {
      grip.current = null;
      if (at.pointerType === 'mouse') grasp();
    },
    // A finger's swipe up scrolls the page, and one down where no stop can be pulled off; where the browser cannot be told so
    // it is nothing. No drag begins so, nor beside the stops, and what is being typed anywhere is left as it is.
    accept: (at) => pressed.current.stop >= 0 && (at.pointerType !== 'touch' || Math.abs(at.dx) >= Math.abs(at.dy) || (at.dy > 0 && drawn().length > 2)),
    onStart: (at): boolean => {
      if (!grip.current) grasp();
      const hold = grip.current;
      // The list may have changed since a mouse's press took hold: its stop is carried from where it now stands, unless it is gone.
      const near = stopPressed();
      if (!hold || near < 0) return false;
      [hold.index, hold.at] = [near, orderStops(standing())[near]![0]];
      return run.begin(at.gesture, words.moveStop, near, { letGo: laneDrag.cancel }) !== null;
    },
    onMove: (at) => carry(at, at.y),
    onEnd: (at, moved) => {
      if (moved) run.end(at.gesture);
    },
    onCancel: (gesture) => run.drop(gesture),
  };
  const laneDrag = usePointerDrag<HTMLDivElement>(laneTaking);
  // Bound once: a ref made anew each drawing would listen again each time.
  const laneRef = useMemo(() => joinRefs<HTMLDivElement | null>(lane, laneDrag.ref), [laneDrag.ref]);

  /** A finger's tap on a stop, and one on the bar: its press, which may be a swipe's, does nothing yet. */
  const onLaneClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (pressed.current.by !== 'mouse' && byPointer(event.nativeEvent)) grasp();
  };
  const onBarClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    const track = lane.current;
    const view = track?.ownerDocument.defaultView;
    if (off || pressed.current.by !== 'touch' || !track || !view) return;
    const x = event.clientX;
    if (x < SCREEN_EDGE || x > view.innerWidth - SCREEN_EDGE) return;
    settle();
    const box = track.getBoundingClientRect();
    const place = share((x - box.left) / (box.width || 1));
    if (mayAdd(place, 'touch', event.timeStamp) && addAt(place, 'set')) giveKeys(true);
  };

  // ---------------------------------------------------------------------------------------------- the menu
  const clipboard = () => root.current?.ownerDocument.defaultView?.navigator.clipboard;
  const count = ordered.length;
  const half = Math.max(2, Math.ceil(count / 2));
  /** Half as many stops, those that tell best what is seen. */
  const thin = (list: Sequence): Sequence => {
    const shown = seen(list);
    const kept = new Set(fewerStops(shown, half));
    return list.filter((_, i) => kept.has(shown[i]!));
  };
  /** The stop chosen is then found again as it is after a change made elsewhere: at its other place, or the nearest to it. */
  const byMenu = (change: (list: Sequence) => Sequence, called: string) => (): void => {
    settle();
    act(change, 'menu', called);
  };
  const pasted = (text: string): void => {
    const { props: p, words: w } = latest.current;
    const read = stopsFrom(text, p.max);
    if (!read) {
      say(w.noColours);
      return;
    }
    const fit = fewerStops(p.alpha === false ? read.map(([at, hex]): ColourStop => [at, hex.slice(0, 7)]) : read, p.max ?? 128);
    settle();
    act(() => fit, 'menu', w.pasteStops, 0);
  };
  const lines: MenuEntry[] = [
    { id: 'add', label: words.addStop, disabled: off || (count >= max ? words.stopsFull(max) : !putStop(ordered, widestPlace(ordered), max)), onSelect: () => void addAt(widestPlace(orderStops(standing())), 'menu') },
    { id: 'even', label: words.evenStops, disabled: off || mixed || evenStops(ordered) === ordered, onSelect: byMenu(evenStops, words.evenStops) },
    { id: 'reverse', label: words.reverseStops, disabled: off || mixed, onSelect: byMenu(reverseStops, words.reverseStops) },
    { id: 'fewer', label: words.fewerStops, ...(count > MANY ? { hint: words.fewerFromTo(count, half) } : {}), disabled: off || mixed || count <= MANY, onSelect: byMenu(thin, words.fewerStops) },
    { type: 'separator' },
    { id: 'copy', label: words.copyStops, disabled: loading || mixed, onSelect: () => void clipboard()?.writeText(stopsToCSS(seen(orderStops(standing())), latest.current.props.sample)).catch(() => undefined) },
    {
      id: 'paste',
      label: words.pasteStops,
      disabled: off,
      onSelect: () => {
        settle();
        void clipboard()?.readText().then(pasted).catch(() => undefined);
      },
    },
  ];
  const menu = props.menu === undefined ? lines : props.menu;
  const byButton = useRef(false);
  const hosted = useOwnMenu(root, loading ? [] : menu, 'stops', {
    name: label,
    disabled: loading,
    before: (how) => {
      // Of a stop a finger has held: chosen, for the menu is asked of it.
      if (how === 'touch' && lane.current?.contains(pressed.current.on)) grasp(false);
      // A hold is not a drag any more.
      barDrag.cancel();
      laneDrag.cancel();
    },
    from: () => (byButton.current ? more.current : (options.get(chosenNow() ?? -1) ?? more.current)),
  });
  const hasMenu = menu === false ? hosted.joined : menu.length > 0;
  // A press on its button while the menu is open closes it (as any press outside it), and does not open it again.
  const shutAt = useRef(-1);
  useBrowserLayoutEffect(() => {
    if (!hosted.open) return;
    return () => {
      shutAt.current = performance.now();
    };
  }, [hosted.open]);
  const shuts = useRef(false);

  // ---------------------------------------------------------------------------------------------- the keys
  const indexIn = (target: EventTarget | null): number => {
    const at = (target as Element | null)?.closest?.('.pu-stops__stop')?.getAttribute('data-index');
    return at === null || at === undefined ? -1 : Number(at);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const index = indexIn(event.target);
    if (index < 0 || event.defaultPrevented) return;
    steps.heed(event);
    const { key } = event;
    const mine = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (isMenuKey(event)) {
      if (!hosted.opens('keyboard', event.target as Element)) return;
      event.preventDefault();
      byButton.current = false;
      hosted.show(placeAt(event.target as Element), event.target as Element);
      return;
    }
    if (key === 'Escape') {
      if (steps.cancel()) mine();
      return;
    }
    if (event.metaKey || event.ctrlKey) return;
    // A stop under the pointer is the pointer's until it is let go.
    const dragged = live.current !== null && !steps.live();
    const by = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
    if (by !== 0 && event.altKey) {
      mine();
      if (off || dragged) return;
      const step = (event.shiftKey ? 0.1 : 0.01) * by;
      stepping.current = index;
      steps.step(key, orderStops(standing()), (list) => moveStop(list, index, (list[index]?.[0] ?? 0) + step), event.repeat);
      return;
    }
    const to = by !== 0 ? index + by : key === 'Home' ? 0 : key === 'End' ? count - 1 : null;
    if (to !== null) {
      mine();
      // ⌥ let go before the arrow: what repeats is still the step's.
      if (dragged || (steps.live() && event.repeat)) return;
      settle();
      if (to < 0 || to >= count) return;
      choose(to);
      giveKeys();
      return;
    }
    if (event.altKey) return;
    const picks = matchKeys(event.nativeEvent, 'I', keyboardOf(event.currentTarget.ownerDocument));
    const takes = isDeleteKey(event);
    if (!takes && !picks && key !== 'Enter') return;
    mine();
    if (event.repeat || off || dragged) return;
    if (takes) take(index, 'key');
    else if (picks) colour.current?.pick();
    else colour.current?.open();
  };

  // ---------------------------------------------------------------------------------------------- drawing
  const l = live.current;
  const now = l?.now ?? ordered;
  const held = l?.off?.held ?? now;
  const total = held.length;
  // Several that differ: nothing of this one is shown, until a gesture makes them one.
  const empty = mixed && !l;
  const at = l ? l.index : chosenIndex;
  const chosen = empty ? null : at;
  const bar = empty ? null : paintOf(now);
  /** Where a stop is drawn: the one held off the lane where the pointer has it, the rest as they would then stand. */
  function placeIn(of: Live | null, i: number): number {
    if (!of?.off) return (of?.now ?? ordered)[i]?.[0] ?? 0;
    return i === of.index ? of.off.at : (of.now[i > of.index ? i - 1 : i]?.[0] ?? 0);
  }
  const put = (of: Live | null): void => {
    for (const [i, element] of options) element.style.setProperty('--pu-stops-at', String(placeIn(of, i)));
  };
  /** Draws a gesture at once, without waiting for React: the bar, and where each stop stands. */
  function brush(of: Live): void {
    paint.current?.style.setProperty('--pu-stops-paint', paintOf(of.now).css);
    put(of);
  }
  // What a gesture drew by hand is put right after each drawing.
  useBrowserLayoutEffect(() => {
    if (bar) paint.current?.style.setProperty('--pu-stops-paint', bar.css);
    put(live.current);
  });
  // Once drawn, the keyboard goes where it was promised, and with a stop that is gone to the one chosen in its place; and
  // what came of a change made elsewhere is told: the stop chosen is found again, or its picker closes.
  useBrowserLayoutEffect(() => {
    // A commit not answered yet: the list from before it is drawn for the moment.
    const waits = sent.current !== null && sameData(sent.current, ordered);
    const lost = holds.current !== null && !keys.includes(holds.current);
    if (promised.current || lost) {
      const { pressed } = promised.current ?? { pressed: false };
      promised.current = waits ? { pressed } : null;
      if (lost) holds.current = null;
      if (chosen !== null) {
        asked.current = { index: chosen };
        options.get(chosen)?.focus({ preventScroll: true, ...(pressed ? { focusVisible: false } : {}) } as FocusOptions);
      }
    }
    if (l || waits) return;
    sent.current = null;
    // Where the application says which is chosen, its word stands until it says another.
    const anchor = props.selected === undefined ? chosenIndex : saidIndex;
    stood.current = anchor === null || mixed || loading || given.length < 2 ? null : { key: keys[anchor]!, at: ordered[anchor]![0], given: props.selected };
    if (gone && colour.current?.close()) giveKeys();
    if (chosenIndex === saidIndex) return;
    setOwn(chosenIndex);
    again();
    props.onSelect?.(chosenIndex);
  });
  // Turned off in the middle of a gesture, or gone: its cancel.
  useBrowserLayoutEffect(() => {
    const of = live.current;
    if (!off || !of) return;
    if (!steps.cancel()) run.drop(of.gesture);
    of.drag?.letGo();
  }, [off]);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      if (live.current) run.drop(live.current.gesture);
    };
  }, []);

  const [bind] = useState(() => (index: number, element: HTMLElement | null): void => {
    if (element) options.set(index, element);
    else options.delete(index);
  });
  const shown = seen(held);
  /** In a loop: the ends are one, as they are drawn and in what they follow. */
  const tied = closes && !empty && !loading && lookOf(shown[0]![1]).paint === lookOf(shown[total - 1]![1]).paint && held[0]![2] === held[total - 1]![2];
  const stops = empty
    ? null
    : held.map((stop, i) => {
        const [, text] = shown[i]!;
        const follows = followed(colourOf(stop), palette);
        const read = parseColour(text);
        const said = [follows?.name, read ? codeOf(toHex(read)) : text].filter(Boolean).join(', ');
        const under = l?.off && i === l.index ? l.off.under : null;
        // Said of one held off the lane: the place it left.
        const place = percent(under === null ? placeIn(l, i) : stop[0]);
        return h(Stop, {
          key: keys[i],
          index: i,
          at: placeIn(l, i),
          ...lookOf(text),
          chosen: i === chosen,
          linked: follows !== undefined,
          under,
          tab: native ? undefined : i === (chosen ?? 0) ? 0 : -1,
          name: words.stop(i + 1, total, said, place),
          colour: said,
          place,
          quiet: l !== null || reason !== undefined || hosted.open,
          bind,
        });
      });
  const marks = ticks?.map((tick, i) => {
    const place = share(Number(tick.at) || 0);
    return h('span', { key: i, className: 'pu-stops__tick', role: 'img', 'aria-label': `${tick.label}, ${percent(place)}`, 'data-chosen': tick.chosen || undefined, style: { '--pu-stops-at': String(place) } as Record<string, string> });
  });

  const dragging = l?.drag !== undefined;
  const spot = l ? ({ '--pu-stops-at': String(placeIn(l, l.index)), '--pu-stops-away': `${l.off?.under ?? 0}px` } as Record<string, string>) : undefined;
  const bed = loading
    ? h('div', { className: 'pu-stops__stage' }, h('div', { className: 'pu-stops__bar', role: 'status', ...named, 'aria-busy': true, 'aria-description': messages.loading }, h(Skeleton, { shape: 'block', height: '100%' })), h('div', { className: 'pu-stops__lane' }))
    : whyTip(
        reason,
        h(
          'div',
          {
            ref: stage,
            className: 'pu-stops__stage',
            onPointerDownCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
              readPress(event);
              byButton.current = false;
              // A right press on a stop chooses it: the menu that follows is asked of it.
              const index = event.button === 2 || event.ctrlKey ? indexIn(event.target) : -1;
              if (index < 0) return;
              pressed.current.stop = index;
              settle(event.target as Element);
              const near = stopPressed();
              if (near >= 0) choose(near);
            },
            // A press has given the keyboard to its stop: the browser does not then move it to what is under the pointer.
            onMouseDown: (event: ReactMouseEvent<HTMLDivElement>) => {
              if (event.button === 0 && !off) event.preventDefault();
            },
          },
          h(
            'div',
            { ref: barDrag.ref, className: 'pu-stops__bar', 'data-clear': bar?.clear || undefined, 'data-full': (!off && total >= max) || undefined, onClick: onBarClick },
            h('span', { ref: paint, className: 'pu-stops__paint', 'aria-hidden': true, style: bar ? ({ '--pu-stops-paint': bar.css } as Record<string, string>) : undefined }),
            empty ? h('span', { className: 'pu-stops__mixed' }, messages.mixed) : null,
            marks,
          ),
          h(
            'div',
            {
              ref: laneRef,
              className: 'pu-stops__lane',
              ...(empty ? {} : { role: 'listbox', ...named, 'aria-orientation': 'horizontal', 'aria-keyshortcuts': off ? undefined : STOP_KEYS.map((one) => ariaKeys(one, platform)).join(' '), 'aria-disabled': barred || undefined, 'aria-describedby': describedBy(reason && `${id}-why`, tied && `${id}-loop`) }),
              onKeyDown,
              onKeyUp: (event: ReactKeyboardEvent<HTMLDivElement>) => {
                steps.heed(event);
                steps.release(event.key);
              },
              onFocus: (event: { target: EventTarget }) => {
                const index = indexIn(event.target);
                if (index < 0) return;
                holds.current = keyed.current.keys[index] ?? null;
                choose(index);
              },
              onBlur: (event: { relatedTarget: EventTarget | null }) => {
                steps.leave();
                // From one stop to another it is still a stop's.
                if (indexIn(event.relatedTarget) >= 0) return;
                holds.current = null;
                promised.current = null;
              },
              onClick: onLaneClick,
              onDoubleClick: (event: ReactMouseEvent<HTMLDivElement>) => {
                if (!off && indexIn(event.target) >= 0) colour.current?.open();
              },
            },
            stops,
            dragging && l.off ? h('span', { className: 'pu-stops__bin', 'aria-hidden': true, style: spot }, h(TrashIcon, { size: 'sm' })) : null,
          ),
          dragging && !l.off ? h('span', { className: 'pu-stops__tag', 'aria-hidden': true, style: spot }, percent(placeIn(l, l.index))) : null,
        ),
        hosted.open || l !== null,
      );

  /** A press that may ask for its menu. A place being typed is its field's, whose menu is the browser's: a right click's, and
   *  the one a phone asks for once a tap has selected the number. One beside the stage is of no stop pressed before. */
  const asks =
    <E extends ReactMouseEvent<HTMLElement>>(heard: (event: E) => void) =>
    (event: E): void => {
      if (typedFieldAt(event.target as Element)) return;
      if (!stage.current?.contains(event.target as Element)) pressed.current.stop = -1;
      heard(event);
    };

  return h(
    // What stands in it is named by itself, not by a row it is in.
    RowContext.Provider,
    { value: null },
    h(
      'div',
      {
        ref: joinRefs<HTMLDivElement | null>(root, props.ref),
        className: 'pu-stops',
        role: 'group',
        ...named,
        'aria-describedby': empty ? undefined : props.about?.id,
        'aria-description': empty ? [messages.mixed, props.about?.words].filter(Boolean).join('. ') : undefined,
        'data-state': loading ? 'loading' : barred ? 'disabled' : dragging ? 'dragging' : empty ? 'mixed' : 'rest',
        'data-dense': total > DENSE || undefined,
        'data-closes': closes || undefined,
        'data-ticks': ticks !== undefined || undefined,
        'data-touch': touch || undefined,
        ...hosted.attributes,
        // Beside the stage too, and never for what is drawn elsewhere: the picker, the menu.
        ...ownEvents({
          ...hosted.handlers,
          onPointerDown: asks(hosted.handlers.onPointerDown),
          onContextMenu: asks(hosted.handlers.onContextMenu),
          onKeyDown: undefined,
        }),
      },
      h(
        'div',
        { className: 'pu-stops__head' },
        bed,
        hasMenu
          ? h(IconButton, {
              ref: more,
              icon: MoreIcon,
              label: words.moreStops(label),
              'aria-haspopup': 'menu',
              'aria-expanded': hosted.open,
              disabled: loading,
              onPointerDown: (event: ReactPointerEvent) => {
                shuts.current = hosted.open || shutAt.current >= event.timeStamp;
              },
              onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
                if (!isMenuKey(event) || !hosted.opens('keyboard', stage.current)) return;
                event.preventDefault();
                byButton.current = true;
                hosted.show(placeAt(event.currentTarget), stage.current);
              },
              onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
                if (shuts.current) {
                  shuts.current = false;
                  return;
                }
                byButton.current = true;
                hosted.show({ ...placeAt(event.currentTarget), how: event.detail === 0 ? 'keyboard' : 'pointer' }, stage.current);
              },
            })
          : null,
      ),
      // Its room is kept while there is no stop to show in it, so that nothing under it moves as one comes.
      at === null ? null : empty || loading ? h('div', { className: 'pu-stops__edit' }, h('div', { className: 'pu-stops__colour' }), h('div', { className: 'pu-stops__rest' })) : editRow(held[at]!, at),
      tied ? h('p', { id: `${id}-loop`, className: 'pu-stops__note' }, words.loopCloses) : null,
      caption(reason, `${id}-why`),
      hosted.menu,
    ),
  );

  /** The chosen stop's colour, its place, and its bin. Each gesture made in them is made one of the sequence, about the
   *  stop it began at, whatever is chosen since. */
  function editRow(stop: ColourStop, index: number): ReactElement {
    const name = words.stopName(index + 1);
    const place = percentOf(stop[0]);
    const [least, most] = stopReach(held, index);
    const recoloured = (of: Live, to: LinkedColour): Sequence => recolourStop(of.work, of.index, to.value, to.link, closes);
    const placed = (of: Live, to: number): Sequence => moveStop(of.work, of.index, to / 100);
    return h(
      'div',
      { className: 'pu-stops__edit', role: 'group', 'aria-label': name },
      h(
        'div',
        { className: 'pu-stops__colour' },
        h(ColourValueBase, {
          handle: colour,
          subject: `${keys[index]}/${ended.current}`,
          bare: true,
          label: name,
          value: colourOf(stop),
          palette,
          alpha,
          disabled: off,
          // The stop is seen while its colour is chosen: beside the whole part, or under a finger over the picker's sheet.
          beside: root,
          onSheet: (sheet: HTMLElement) => bringOver(stage.current!, sheet),
          onInput: (to: LinkedColour, gesture: string) => {
            const of = run.begin(gesture, words.changeStop, index);
            if (of) run.tell(recoloured(of, to), gesture);
          },
          onCommit: (c: Commit<LinkedColour>) => {
            const of = run.begin(c.gesture, words.changeStop, index);
            return (of ? run.end(c.gesture, recoloured(of, c.value), c.label === name ? undefined : c.label) : false) as void;
          },
          onCancel: (_: LinkedColour, gesture: string) => run.drop(gesture),
        }),
      ),
      h(
        'div',
        { className: 'pu-stops__rest' },
        h(Value, {
          key: `place-${keys[index]}`,
          label: words.stopPlace,
          value: place,
          // It has no place of its own to go back to.
          resetValue: place,
          step: 1,
          precision: 1,
          min: percentOf(least),
          max: percentOf(most),
          unit: '%',
          // An end's is its own.
          disabled: off || least === most,
          onInput: (to: number, gesture: string) => {
            const of = run.begin(gesture, words.moveStop, index);
            if (of) run.tell(placed(of, to), gesture);
          },
          onCommit: (c: Commit<number>) => {
            const of = run.begin(c.gesture, words.moveStop, index);
            return (of ? run.end(c.gesture, placed(of, c.value)) : false) as void;
          },
          onCancel: (_: number, gesture: string) => run.drop(gesture),
        }),
        h(IconButton, {
          icon: TrashIcon,
          label: words.removeStop,
          keys: '⌫',
          disabled: off ? true : total < 3 ? words.twoStopsLeast : false,
          onClick: () => take(index, 'set'),
          onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
            if (!isDeleteKey(event)) return;
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) take(index, 'key');
          },
        }),
      ),
    );
  }
}
