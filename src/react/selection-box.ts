'use client';
// SelectionBox: what is chosen on a picture, and what a hand does to it. A press chooses, ⇧ adds and takes out, ⌘ reaches
// through groups and on through the pile; the box round what is chosen moves it, its handles resize it, the places just
// outside its corners turn it (under a finger a knob does), and the arrows move it. The application says what is where
// (hit-test.ts) and applies what comes of a gesture; it draws the picture, this draws the box.
//
// While a hand moves React draws nothing here: the box is a few styles written once a frame (selection-marks.ts), and
// the application is told once a frame, in the same one. A gesture is one commit, whose `from` undoes it bit for bit; a
// selection is never a step of history.
import {
  createElement as h,
  Fragment,
  useContext,
  useReducer,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { announce } from './announce.ts';
import { CanvasContext, OverPicture, type CanvasKit } from './canvas-context.ts';
import { DESK_SIZES, gripSizes } from './canvas-grips.ts';
import { createHand } from './canvas-hand.ts';
import { boxRound, isSameBox, type Boxes } from './canvas-held.ts';
import { clean, middleOf, type Box, type Point } from './canvas-math.ts';
import { useCanvasMessages, type CanvasMessages } from './canvas-messages.ts';
import { SnapContext } from './canvas-snap.ts';
import { HANDLES, isCorner, moveOf, spotOf, transformBox, turnOf, type HandleAt, type Transform } from './canvas-transform.ts';
import { useCommitHold, type CommitHold } from './commit-hold.ts';
import { isComposed } from './composed.ts';
import { densityAt, useTouchScope, type Density } from './density.ts';
import type { HitTest } from './hit-test.ts';
import { keySteps } from './key-steps.ts';
import { createLoupe, throughLoupe, type LoupePaint } from './loupe.ts';
import { useOwnMenu } from './part-menu.ts';
import { ownEvents, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import type { Choice, HowChosen } from './press-rules.ts';
import { createMarks } from './selection-marks.ts';
import { selectionTakers, type SelectionGiven } from './selection-press.ts';
import { onKnob, TurnKnob } from './turn-knob.ts';
import { createTurning } from './turning.ts';
import type { Commit } from './types.ts';

export type SelectionBoxProps = {
  /** What is where, from your own model: give a new one when the things change. */
  hit: HitTest;
  /** What is chosen, by id. While nothing is, a keyboard has nothing here to come to: offer the things in a list as well. */
  selected: readonly string[];
  /** `ids` is the whole selection after it. Never a step of history. Return false when you do not take it: what was
   *  pressed is not dragged then. */
  onSelect(ids: string[], how: HowChosen): void;
  /** Where a gesture is now: draw it, store nothing. At most once a frame. */
  onInput(transform: Transform, gesture: string): void;
  /** A gesture's end, once: apply `value`; `from` undoes it. Return false when you do not take it. */
  onCommit(commit: Commit<Transform>): void;
  /** The gesture is taken back. `back` leaves everything where it was, for a picture that has drawn its inputs. */
  onCancel?(gesture: string, back: Transform): void;
  /** Which handles the chosen things take: words may take sides and corners, a mark its corners only. Default all eight;
   *  under a finger, and on a box too small for more, the corners. */
  handles?: readonly HandleAt[] | ((ids: readonly string[]) => readonly HandleAt[]);
  /** A corner keeps the proportion of the box, and ⇧ lets it go; without it ⇧ keeps it. For some things alone, a function of
   *  those chosen. A side is always one way. */
  keepProportion?: boolean | ((ids: readonly string[]) => boolean);
  /** The least a side becomes, in the frame's units. Default 1. */
  minSize?: number;
  /** The words under the box, or false for none. Default its size, in the frame's units. */
  readout?: false | ((box: Box) => string);
  /** A double press on a chosen thing, or ↵ (then `at` is null): go into the group, or type in place. */
  onOpen?(id: string, at: Point | null): void;
  /** Whether it can be turned: by the places outside its corners, by a knob under a finger, by ⌥ ⌘ ↑ and ↓. `step`: the
   *  degrees ⇧ keeps to (15); `pivot`: what it turns about (its middle). */
  turn?: boolean | { step?: number; pivot?: Point };
  /** Draft, and may still change. While a finger moves, resizes or turns, a small loupe over it shows what it covers: paint
   *  the picture into it, in the frame's units (`LoupePaint`). In its middle is the place under the finger; of a resize, the
   *  handle that is pulled. Left out, there is none. */
  loupe?: LoupePaint;
  /** What the selection is called, where the things have no names of their own (`HitTest.nameOf`). */
  label?: string;
  /** Drawn on the box, in its own pixels and turned with it. A control among them is given `pointer-events: auto`: its
   *  presses and its keys are its own. */
  children?: ReactNode;
};

/** The way an arrow goes. */
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Shown and said to a tenth of a unit at most. */
const tenth = (n: number): number => Math.round(n * 10) / 10 + 0;

/** Boxes of the same things: those only one of the two names say nothing. */
const sameBoxes = (a: Boxes, b: Boxes): boolean => Object.keys(a).every((id) => !b[id] || isSameBox(a[id]!, b[id]));

/** What is chosen, as it is drawn at rest. */
type Rest = {
  ids: readonly string[];
  /** Those a hand may change, and the locked ones. */
  free: readonly string[];
  locked: readonly string[];
  boxes: Boxes;
  box: Box | null;
};

function restOf(hit: HitTest, ids: readonly string[], hold: CommitHold<Boxes>, late: readonly string[]): Rest {
  const given: Record<string, Box> = {};
  for (const id of hold.inside ? [...ids, ...late] : ids) {
    const box = hit.boxOf(id);
    if (box) given[id] = box;
  }
  const kept = hold.read(given);
  const boxes = kept === given ? given : { ...given, ...kept };
  // A thing that is no longer there is not chosen either, whatever the application still says.
  const there = ids.filter((id) => given[id]);
  const locked = there.filter((id) => hit.locked?.(id));
  const free = locked.length ? there.filter((id) => !locked.includes(id)) : there;
  return { ids: there, free, locked, boxes, box: boxRound(free.length ? free : locked, boxes) };
}

/** What React gave last. */
type Now = SelectionGiven & {
  rest: Rest;
  words: CanvasMessages;
  readout: SelectionBoxProps['readout'];
  turnBy: { step?: number; pivot?: Point };
  /** What things are called, one or several. */
  nameOf(ids: readonly string[]): string;
  choice: CommitHold<readonly string[]>;
  /** The selection in force: as given, or as the hold has it. */
  inForce: readonly string[];
  onSelect(ids: string[], how: HowChosen): unknown;
  loupe: LoupePaint | undefined;
};
type Parts = {
  group: RefObject<HTMLDivElement | null>;
  each: RefObject<SVGPathElement | null>;
  still: RefObject<SVGPathElement | null>;
  ground: RefObject<SVGPathElement | null>;
  readout: RefObject<HTMLDivElement | null>;
};

/** What lives as long as the box does, outside React: its gestures, and where they draw it. */
function createSelection(kit: CanvasKit, now: () => Now, parts: Parts) {
  const { surface, presses } = kit;
  const mark = createMarks(() => ({ box: parts.group.current, each: parts.each.current, still: parts.still.current, ground: parts.ground.current, readout: parts.readout.current }));
  let density: Density | null = null;
  let sizes = DESK_SIZES;

  // ------------------------------------------------------------------------------------------------ the drawing
  const wordsUnder = (box: Box): string => {
    const { readout, words, free } = now();
    if (readout === false) return '';
    if (hand.kind === 'turn') return words.angle(tenth(box.turn ?? 0));
    // Who moves a thing by hand looks at where it goes; the arrows leave the words where they are.
    if (hand.kind === 'move' && presses.dragging) return '';
    if (!free.length) return words.locked;
    // A picture on a phone is small: at rest the words would lie over what stands under the box.
    if (density === 'touch' && !hand.held) return '';
    return readout ? readout(box) : words.size(tenth(box.w), tenth(box.h));
  };
  const paint = (): void => {
    const [at, group] = [surface.drawn(), parts.group.current];
    if (!at || !group) return;
    const { rest, turns } = now();
    const standing = hand.standing();
    const box = standing?.box ?? rest.box;
    const ids = hand.held?.ids ?? rest.free;
    mark(at, {
      box,
      sizes,
      each: ids.length > 1 ? { ids, boxes: standing?.each ?? rest.boxes, of: standing?.of ?? rest.box! } : null,
      still: rest.free.length ? rest.locked.map((id) => rest.boxes[id]!) : [],
      words: box ? wordsUnder(box) : '',
      knob: turns === 'knob',
    });
    const gesture = presses.dragging ? hand.kind : null;
    if (gesture) group.setAttribute('data-gesture', gesture);
    else group.removeAttribute('data-gesture');
    surface.tellSelected();
  };
  const hand = createHand(now, paint);
  /** The box of what can be changed, as it is drawn. */
  const boxNow = (): Box | null => hand.standing()?.box ?? (now().free.length ? now().rest.box : null);

  // ------------------------------------------------------------------------------------------------ what is chosen
  /** The last few selections told: a slow application may give one of them in the middle of the next gesture. */
  let told: (readonly string[])[] = [];
  const mine = (): readonly (readonly string[])[] => [now().inForce, ...told];
  const choose = ({ ids, how }: Choice): boolean => {
    const { choice, inForce, onSelect, redraw, words, nameOf } = now();
    const group = parts.group.current;
    told = [...told.slice(-3), ids];
    choice.keep({ value: ids, from: inForce });
    const answer = onSelect(ids, how);
    choice.answer(answer);
    if (choice.inside) redraw();
    if (answer === false) return false;
    // A reader says a box as the keyboard comes to it; there already, it hears nothing of what the box is round now.
    if (ids.length && group?.contains(group.ownerDocument.activeElement)) announce(words.selected(nameOf(ids), ids.length), group.ownerDocument);
    return true;
  };

  // ------------------------------------------------------------------------------------------------ the keys, and turning
  const moves = keySteps<Point>(() => ({
    input({ x, y }, gesture) {
      const { held } = hand;
      if (held) hand.tell(moveOf(held, x, y), { ...held.box, x: clean(held.box.x + x), y: clean(held.box.y + y) }, gesture);
    },
    commit: ({ gesture }) => hand.finish(gesture),
    cancel: (_, gesture) => hand.giveBack(gesture),
    label: () => '',
    same: (a, b) => a.x === b.x && a.y === b.y,
  }));
  /** One thing turns from as it is; several from upright, as one. */
  let from: { turn: number; about: Point } = { turn: 0, about: { x: 0, y: 0 } };
  const turning = createTurning(kit, {
    begin(stop) {
      flushSync(moves.leave);
      const { free, turnBy } = now();
      const held = hand.begin('turn', free, stop, mine());
      return held && (from = { turn: (held.ids.length === 1 && held.box.turn) || 0, about: turnBy.pivot ?? middleOf(held.box) });
    },
    tell(turn, gesture) {
      const { held } = hand;
      if (!held) return;
      const transform = turnOf(held, turn - from.turn, from.about);
      hand.tell(transform, transformBox(transform, held.box), gesture);
    },
    finish: hand.finish,
    giveBack: hand.giveBack,
    now: () => boxNow()?.turn ?? 0,
    step: () => now().turnBy.step ?? 15,
  });
  const leaveKeys = (): void => {
    moves.leave();
    turning.leave();
  };
  /** The keyboard goes on to what is chosen where the picture has it, and back to the picture before the box goes. */
  const passKeyboard = (): void => {
    const [group, area] = [parts.group.current, surface.element];
    const at = group?.ownerDocument.activeElement ?? null;
    if (!group) return;
    const isShown = now().rest.box !== null;
    if (!isShown && group.contains(at)) area?.focus({ preventScroll: true });
    group.hidden = !isShown;
    if (isShown && at === area) group.focus({ preventScroll: true });
  };

  const loupe = createLoupe(() => parts.group.current, () => now().loupe);
  /** The handle pressed last: a resize pulls it. */
  let pulled: HandleAt | null = null;
  /** Where it stands: a finger takes hold of it up to 22 px off. */
  const pulledTo = (): Point | null => {
    const box = hand.kind === 'resize' && pulled ? boxNow() : null;
    return box && spotOf(box, pulled!);
  };
  const takers = selectionTakers({
    surface,
    presses,
    hand,
    turning,
    read: now,
    sizes: () => sizes,
    box: boxNow,
    choose,
    mine,
    mark(what, at) {
      if (what === 'pressed') pulled = at ?? pulled;
      for (const handle of parts.group.current?.querySelectorAll('[data-handle]') ?? []) handle.toggleAttribute(`data-${what}`, handle.getAttribute('data-handle') === at);
    },
    leaveKeys,
  });

  return {
    turning,
    leaveKeys,
    /** What the last commit changed: asked after while a slow application may still be on its way to it. */
    late: (): readonly string[] => hand.last,
    /** A key pressed on the box: whether it is one of its own. */
    key(event: KeyboardEvent): boolean {
      const { key, shiftKey, altKey, ctrlKey, metaKey, repeat } = event;
      moves.heed(event);
      if (key === 'Escape') return moves.cancel() || turning.cancel();
      const { turns, free, ids, hit, onOpen } = now();
      if (turns && turning.key(event)) return true;
      if (altKey || ctrlKey || metaKey) return false;
      const isBusy = presses.dragging;
      const way = ARROWS[key];
      if (way) {
        // Its own even where it does nothing: the page would scroll. A key down since before starts nothing.
        const far = shiftKey ? 10 : 1;
        if (!isBusy && (moves.live() || (!repeat && hand.begin('move', free, () => void moves.cancel(), mine()))))
          moves.step(key, { x: 0, y: 0 }, (at) => ({ x: at.x + way[0] * far, y: at.y + way[1] * far }), repeat);
        return true;
      }
      if (key === 'Enter' && !shiftKey && !repeat && onOpen && ids.length === 1 && free.length === 1) {
        if (!isBusy) onOpen(ids[0]!, null);
        return true;
      }
      const next = key === 'Tab' && ids.length ? (hit.nextOf?.(shiftKey ? ids[0]! : ids.at(-1)!, shiftKey) ?? null) : null;
      if (next === null) return false;
      if (!isBusy) {
        leaveKeys();
        choose({ ids: [next], how: 'replace' });
      }
      return true;
    },
    released(event: KeyboardEvent): void {
      moves.release(event.key);
      turning.released(event);
    },
    /** React has drawn it. */
    drawn(): void {
      const group = parts.group.current;
      if (!group) return;
      const next = densityAt(group);
      if (next !== density) {
        const style = group.ownerDocument.defaultView?.getComputedStyle(group);
        [density, sizes] = [next, gripSizes(next === 'touch', (token) => style?.getPropertyValue(token) ?? '')];
      }
      passKeyboard();
      hand.drawn();
      paint();
      presses.again();
    },
    attach(): () => void {
      const area = surface.element;
      // A press on what is chosen already changes nothing React would draw. Passed on when the press has had its say: a
      // reader says the box as the keyboard comes to it, and then what is chosen need not be said as well.
      const come = (): void => queueMicrotask(passKeyboard);
      area?.addEventListener('focus', come);
      const off = [surface.selection(() => hand.standing()?.box ?? now().rest.box), surface.follow(paint), ...takers.map((taker) => presses.take(throughLoupe(taker, loupe, surface, pulledTo)))];
      return () => {
        moves.cancel();
        turning.cancel();
        for (const one of off) one();
        area?.removeEventListener('focus', come);
      };
    },
  };
}

function Selection(props: SelectionBoxProps & { kit: CanvasKit }): JSX.Element {
  const { kit, hit, selected, handles, keepProportion = false, minSize = 1, turn = false, readout, label, onOpen, children } = props;
  const words = useCanvasMessages();
  const snapper = useContext(SnapContext);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const parts: Parts = { group: useRef(null), each: useRef(null), still: useRef(null), ground: useRef(null), readout: useRef(null) };
  const { group } = parts;
  const touch = useTouchScope(() => group.current);
  const latest = useRef<Now>(null!);
  const [own] = useState(() => createSelection(kit, () => latest.current, parts));

  // What is chosen and where it is, as given; inside <HoldCommits>, for a moment as told.
  const window = (): Window | null | undefined => group.current?.ownerDocument.defaultView;
  const choice = useCommitHold<readonly string[]>(window);
  const inForce = choice.read(selected);
  const hold = useCommitHold<Boxes>(window, sameBoxes);
  const rest = restOf(hit, inForce, hold, own.late());
  const { ids, free, locked, boxes } = rest;

  const nameOf = (of: readonly string[]): string => (of.length === 1 && hit.nameOf?.(of[0]!)) || label || (of.length === 1 ? words.thing : words.things(of.length));
  const name = ids.length ? nameOf(ids) : '';
  const owned = useOwnMenu(group, false, 'selection', { name });
  const all = typeof handles === 'function' ? handles(free) : (handles ?? HANDLES);
  const drawn = free.length ? all.filter((at) => !touch || isCorner(at)) : [];
  const turns = turn && free.length ? (touch ? 'knob' : 'zones') : null;

  const now: Now = {
    hit,
    boxes,
    hold,
    chosen: selected,
    ids,
    free,
    handles: drawn,
    turns,
    inShape: typeof keepProportion === 'function' ? keepProportion(free) : keepProportion,
    least: minSize,
    snapper,
    rest,
    words,
    readout,
    turnBy: typeof turn === 'object' ? turn : {},
    nameOf,
    choice,
    inForce,
    onSelect: props.onSelect,
    loupe: props.loupe,
    label: (kind) => words[kind],
    onInput: props.onInput,
    onCommit: props.onCommit,
    onCancel: (gesture, back) => props.onCancel?.(gesture, back),
    onOpen,
    menu(place) {
      if (owned.joined) owned.show(place);
      return owned.joined;
    },
    say(kind, transform, at) {
      const box = boxRound(transform.ids, at);
      if (!box || (kind === 'turn' && onKnob(group.current))) return;
      const [x, y, w, h$] = [box.x, box.y, box.w, box.h].map(tenth) as [number, number, number, number];
      const said = { move: () => words.placeOf(nameOf(transform.ids), x, y), resize: () => words.sizeOf(w, h$), turn: () => words.turnedTo(tenth(box.turn ?? transform.turn)) }[kind]();
      announce(said, group.current?.ownerDocument);
    },
    redraw,
  };
  useBrowserLayoutEffect(() => {
    latest.current = now;
  });
  useBrowserLayoutEffect(() => own.attach(), [own]);
  useBrowserLayoutEffect(() => own.drawn());

  return h(
    Fragment,
    null,
    free.length && locked.length ? h('svg', { className: 'pu-selection__lines', 'data-locked': '', 'aria-hidden': true }, h('path', { ref: parts.ground, className: 'pu-selection__ground' }), h('path', { ref: parts.still })) : null,
    h(
      'div',
      {
        ref: group,
        className: 'pu-selection',
        role: 'group',
        tabIndex: 0,
        'aria-label': ids.length ? `${words.selected(name, ids.length)}${free.length ? '' : ` ${words.isLocked}`}` : undefined,
        'data-locked': free.length || !ids.length ? undefined : '',
        ...owned.attributes,
        // For how many the registry's lines are ("Delete 3 things").
        'data-menu-count': owned.joined && ids.length ? ids.length : undefined,
        ...ownEvents({
          onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
            // An input method's keys are its own, and those of what is drawn on the box are not the box's.
            if (event.target !== event.currentTarget || event.defaultPrevented || isComposed(event.nativeEvent)) return;
            if (!own.key(event.nativeEvent)) return owned.handlers.onKeyDown(event);
            event.preventDefault();
            event.stopPropagation();
          },
          onKeyUp: (event: ReactKeyboardEvent<HTMLDivElement>) => own.released(event.nativeEvent),
          onBlur: own.leaveKeys,
        }),
      },
      free.length > 1 ? h('svg', { className: 'pu-selection__lines', 'aria-hidden': true }, h('path', { ref: parts.each })) : null,
      turns === 'knob' ? h(TurnKnob, { turn: tenth((free.length === 1 && rest.box?.turn) || 0), label: words.turn, words, turning: own.turning }) : null,
      drawn.map((at) => h('span', { key: at, className: 'pu-selection__handle', 'data-handle': at, 'aria-hidden': true })),
      children,
    ),
    h('div', { ref: parts.readout, className: 'pu-selection__readout', 'aria-hidden': true, hidden: true }),
  );
}

/** What is chosen on a picture, inside its `CanvasView`: chosen by a press, moved, resized and turned by a hand or the
 *  keys, one commit a gesture. */
export function SelectionBox(props: SelectionBoxProps): JSX.Element {
  const kit = useContext(CanvasContext);
  try {
    if (process.env.NODE_ENV !== 'production') {
      if (!kit) warnOnce('SelectionBox stands on a picture: draw it inside a CanvasView.');
    }
  } catch {
    // A page with no bundler has no process: nobody is developing there.
  }
  return h(Fragment, null, kit ? h(OverPicture, null, h(Selection, { ...props, kit })) : null);
}
