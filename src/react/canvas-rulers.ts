'use client';
// A picture's rulers and guides, over it in its area's own pixels. The rulers stand on the top and the left, in the frame's
// units at any zoom, with the extent of what is chosen marked on them. A guide is pulled out of one, moved, typed, and taken
// away by dropping it back; what is moved on the picture lines up with it through the snapping that is there
// (canvas-snap.ts, which GuideSnapping gives the guides to).
//
// While a hand moves the view or a guide React draws nothing: the marks, the numbers, the extent and the lines are written
// once a frame. Every press is heard by the picture's area, as every press on it is.
import {
  createElement as h,
  Fragment,
  useContext,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import type { CanvasKit } from './canvas-context.ts';
import { guideAt, guideSnapper, rulerSteps, sameGuides, sideOf, type Guide } from './canvas-guides.ts';
import { boundsOf, clean, hold as within, type Size } from './canvas-math.ts';
import { useCanvasMessages, type CanvasMessages } from './canvas-messages.ts';
import { ORDER, type Cursor, type Grab, type Presses, type Spot, type Taker } from './canvas-press.ts';
import { SnapContext } from './canvas-snap.ts';
import type { CanvasDrawn, Surface } from './canvas-surface.ts';
import { useCommitHold, type CommitHold } from './commit-hold.ts';
import { nextGesture } from './gesture.ts';
import { keySteps } from './key-steps.ts';
import { isComposed } from './match-keys.ts';
import { useOwnMenu, type MenuPlace } from './part-menu.ts';
import { ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { RenameField } from './rename-field.ts';
import { guardHeldKey } from './second-press.ts';
import { readTyped, roundTo, stepFactor } from './sums.ts';
import type { Commit, GestureKind } from './types.ts';
import { useLatest } from './use-pointer-drag.ts';

export type { Guide } from './canvas-guides.ts';

/** What the rulers are drawn by, and who hears the presses on them: a CanvasView's own, or CanvasRulers' (canvas-rulers-alone.ts). */
export type RulersKit = { surface: Pick<Surface, 'element' | 'drawn' | 'follow' | 'selected' | 'hearSelected'>; presses: Presses };

export type RulersProps = {
  kit: RulersKit;
  frame: Size;
  rulers?: boolean | undefined;
  guides?: readonly Guide[] | undefined;
  onGuidesInput?: ((guides: readonly Guide[], gesture: string) => void) | undefined;
  onGuidesCommit?: ((c: Commit<readonly Guide[]>) => void) | undefined;
  onGuidesCancel?: ((from: readonly Guide[], gesture: string) => void) | undefined;
};

type Axis = Guide['axis'];
const NONE: readonly Guide[] = [];
/** How wide a ruler is (px): --pu-rulers-size in canvas-rulers.css. A fitted picture has more air than that. */
const RULER = 20;
/** How near a press counts as on a guide (px). */
const NEAR = { mouse: 4, touch: 14 };
/** The room the number beside a guide takes: nearer than that to the area's end it stands on the guide's other side. */
const TAG = { x: 72, y: 32 };
const CURSOR: Readonly<Record<Axis, Cursor>> = { x: 'resize-ew', y: 'resize-ns' };
/** The arrows that move a guide; the other two go to the one before it and after. */
const ALONG: Readonly<Record<Axis, readonly [string, string]>> = { x: ['ArrowLeft', 'ArrowRight'], y: ['ArrowUp', 'ArrowDown'] };

/** A ruler's button keeps ⌫ to itself: pressed once more after a guide has gone, it is not the application's. */
const rulerKeys = {
  ...pressKeys,
  onKeyDown(event: ReactKeyboardEvent<HTMLElement>): void {
    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      event.stopPropagation();
    } else pressKeys.onKeyDown(event);
  },
};

const written = (n: number): string => (n < 0 ? `−${-n}` : String(n));
const newId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
};
const lineOf = (root: ParentNode | null | undefined, id: string): HTMLElement | undefined =>
  [...(root?.querySelectorAll<HTMLElement>('[data-guide]') ?? [])].find((one) => one.getAttribute('data-guide') === id);

/** What stands inside is lined up with the guides, and with whatever lines things up round the picture. */
export function GuideSnapping({ kit, guides = NONE, children }: { kit: CanvasKit; guides?: readonly Guide[] | undefined; children?: ReactNode }): JSX.Element {
  const outer = useContext(SnapContext);
  const latest = useLatest({ guides, outer });
  const [snapper] = useState(() =>
    guideSnapper(
      () => ({ ...latest.current, scale: kit.surface.drawn()?.place.scale ?? 1 }),
      (ids) => {
        for (const line of kit.surface.element?.querySelectorAll('[data-guide]') ?? []) line.toggleAttribute('data-holds', ids.includes(line.getAttribute('data-guide')!));
      },
    ),
  );
  return h(SnapContext.Provider, { value: guides.length ? snapper : outer }, children);
}

/** What React gave last. */
type Now = {
  props: RulersProps;
  guides: readonly Guide[];
  words: CanvasMessages;
  hold: CommitHold<readonly Guide[]>;
  /** Drawn while it is in the hand: the application may not have it yet, or have it no longer. */
  setHeld(guide: Guide | null): void;
  /** The one that ⇥ comes to and the menu is of. */
  setStop(id: string): void;
  setTyping(id: string | null): void;
  menu(place: MenuPlace, line: HTMLElement): void;
};

/** A guide in hand: what it was, and where the hand has it. */
type Run = {
  id: string;
  axis: Axis;
  /** As the gesture found it; null for one that is new. */
  first: Guide | null;
  /** Its place in the list; and the list its cancel gives back, of which only this guide is read. */
  index: number;
  back(): readonly Guide[];
  at: number;
  gone: boolean;
  told: boolean;
  /** It is in what is given, so that its going is the application's own doing; not known once an input has said it goes. */
  there: boolean;
  dipped: boolean;
};

/** The guides with this one as it is in a hand, or without it: whatever else has changed since the press stays changed. */
const withGuide = (guides: readonly Guide[], id: string, guide: Guide | null, index: number): readonly Guide[] => {
  if (!guide) return guides.filter((one) => one.id !== id);
  return guides.some((one) => one.id === id) ? guides.map((one) => (one.id === id ? { ...one, at: guide.at } : one)) : [...guides.slice(0, index), guide, ...guides.slice(index)];
};

/** What lives as long as the rulers do, outside React. */
function createRulers({ surface, presses }: RulersKit, now: () => Now, root: RefObject<HTMLDivElement | null>) {
  /** The guide in hand, by a pointer or the arrows. */
  let run: Run | null = null;
  /** The last key that was pressed on a guide. */
  let pressed: KeyboardEvent | null = null;
  /** Its gesture is cancelled because the application has taken the guide away. */
  let lost = false;
  /** The one that takes the keyboard as soon as it is drawn. */
  let wants: string | null = null;

  const isEditable = (): boolean => Boolean(now().props.onGuidesCommit);
  const isRuled = (): boolean => Boolean(now().props.rulers);
  const pxOf = (axis: Axis, at: number, { place: look }: CanvasDrawn): number => (axis === 'x' ? look.x : look.y) + at * look.scale;
  const roomOf = (axis: Axis, { area }: CanvasDrawn): number => (axis === 'x' ? area.width : area.height);

  // ------------------------------------------------------------------------------------------------ the drawing

  const drawRuler = (ruler: HTMLElement, at: CanvasDrawn): void => {
    const axis = ruler.getAttribute('data-axis') as Axis;
    const isAcross = axis === 'x';
    const [start, scale] = [pxOf(axis, 0, at), at.place.scale];
    const { number, mark } = rulerSteps(scale);
    const every = Math.round(number / mark);
    const numbers = ruler.querySelector('.pu-rulers__numbers')!;
    const last = (roomOf(axis, at) - start) / scale / mark;
    let [marks, count] = ['', 0];
    for (let i = Math.ceil((RULER - start) / scale / mark); i <= last; i += 1) {
      const px = Math.round(start + i * mark * scale);
      const isLong = i % every === 0;
      const from = RULER - (isLong ? 6 : 3);
      marks += isAcross ? `M${px + 0.5} ${from}V${RULER}` : `M${from} ${px + 0.5}H${RULER}`;
      if (!isLong) continue;
      const one = (numbers.children[count] ?? numbers.appendChild(ruler.ownerDocument.createElement('span'))) as HTMLElement;
      count += 1;
      const text = written(i * mark + 0);
      if (one.textContent !== text) one.textContent = text;
      one.style.translate = isAcross ? `${px}px 0` : `0 ${px}px`;
    }
    while (numbers.children.length > count) numbers.lastElementChild!.remove();
    ruler.querySelector('path')!.setAttribute('d', marks);
  };

  /** The extent of what is chosen, on each ruler. */
  const drawChosen = (at: CanvasDrawn | null = surface.drawn()): void => {
    if (!at || !isRuled()) return;
    const chosen = surface.selected();
    const box = chosen && boundsOf([chosen]);
    for (const band of root.current?.querySelectorAll<HTMLElement>('.pu-rulers__chosen') ?? []) {
      band.hidden = !box;
      if (!box) continue;
      const isAcross = band.getAttribute('data-axis') === 'x';
      const from = Math.round(isAcross ? pxOf('x', box.x, at) : pxOf('y', box.y, at));
      band.style.translate = isAcross ? `${from}px 0` : `0 ${from}px`;
      band.style[isAcross ? 'width' : 'height'] = `${Math.max(1, Math.round((isAcross ? box.w : box.h) * at.place.scale))}px`;
    }
  };

  const drawGuides = (at: CanvasDrawn | null = surface.drawn()): void => {
    if (!at) return;
    const { guides, words } = now();
    for (const line of root.current?.querySelectorAll<HTMLElement>('[data-guide], [data-guide-field]') ?? []) {
      const id = line.getAttribute('data-guide') ?? line.getAttribute('data-guide-field');
      const mine = run?.id === id ? run : null;
      const guide = mine ?? guides.find((one) => one.id === id);
      if (!guide) continue;
      const { axis } = guide;
      const [px, side] = [Math.round(pxOf(axis, guide.at, at)), roomOf(axis, at)];
      line.style.translate = axis === 'x' ? `${px}px 0` : `0 ${px}px`;
      line.toggleAttribute('data-out', !mine && (px < (isRuled() ? RULER : 0) || px > side));
      line.toggleAttribute('data-end', px > side - TAG[axis]);
      line.toggleAttribute('data-held', mine !== null);
      line.toggleAttribute('data-going', Boolean(mine?.gone));
      const tag = line.querySelector('.pu-guide__at');
      const text = mine?.gone ? words.removeGuide : written(guide.at);
      if (tag && tag.textContent !== text) tag.textContent = text;
    }
  };
  const paint = (at: CanvasDrawn | null = surface.drawn()): void => {
    if (!at) return;
    for (const ruler of root.current?.querySelectorAll<HTMLElement>('.pu-rulers__ruler') ?? []) drawRuler(ruler, at);
    drawChosen(at);
    drawGuides(at);
  };

  // ------------------------------------------------------------------------------------------------ one gesture

  const focus = (id: string): void => lineOf(root.current, id)?.focus({ preventScroll: true });
  const say = (words: string): void => announce(words, surface.element?.ownerDocument);
  const commit = (value: readonly Guide[], from: readonly Guide[], label: string, gesture: string): void => {
    const { hold, props } = now();
    hold.keep({ value, from });
    // Its answer is asked for by itself: `false` ends the hold.
    const answer: unknown = props.onGuidesCommit?.({ value, from, label, gesture });
    hold.answer(answer);
  };

  const begin = (axis: Axis, id: string | null): boolean => {
    const { guides, hold, setHeld } = now();
    const guide = guides.find((one) => one.id === id);
    if (!isEditable() || (id !== null && !guide)) return false;
    wants = null;
    run = { id: id ?? newId(), axis, first: guide ?? null, index: guide ? guides.indexOf(guide) : guides.length, back: hold.start(guides), at: guide?.at ?? 0, gone: !guide, told: false, there: Boolean(guide), dipped: false };
    setHeld({ id: run.id, axis, at: run.at });
    return true;
  };
  /** The guides as they are given now, with the one in hand where the hand has it. */
  const valueOf = ({ id, axis, first, at, gone, index }: Run): readonly Guide[] => withGuide(now().guides, id, gone ? null : { ...first, id, axis, at }, index);
  const tell = (at: number, gone: boolean, gesture: string): void => {
    if (!run) return;
    const isSame = gone ? run.gone : !run.gone && run.at === at;
    [run.at, run.gone] = [at, gone];
    drawGuides();
    if (isSame) return;
    run.told = true;
    run.dipped ||= gone;
    now().props.onGuidesInput?.(valueOf(run), gesture);
  };
  /** One commit, or one cancel where it is as it was. */
  const finish = (gesture: string): void => {
    const done = run;
    if (!done) return;
    const { first, id, at, gone, index } = done;
    if (first ? !gone && at === first.at : gone) return giveBack(gesture);
    run = null;
    const { words, setHeld, guides } = now();
    setHeld(null);
    commit(valueOf(done), withGuide(guides, id, first, index), gone ? words.removeGuide : first ? words.moveGuide : words.addGuide, gesture);
    if (gone) {
      surface.element?.focus({ preventScroll: true });
      say(words.guideGone);
    } else {
      wants = id;
      // (By the arrows a reader says the number itself.)
      if (gesture.startsWith('drag')) say(words.guideIs(words.guide(done.axis), written(at)));
    }
    drawGuides();
  };
  /** Nothing is kept: the guide as the application has it, or without it where the application has taken it away. */
  const giveBack = (gesture: string, isLost = false): void => {
    const done = run;
    run = null;
    const { setHeld, props } = now();
    setHeld(null);
    if (done?.told) props.onGuidesCancel?.(withGuide(props.guides ?? NONE, done.id, isLost ? null : (done.back().find((one) => one.id === done.id) ?? null), done.index), gesture);
    drawGuides();
  };
  /** The application has taken away the guide in hand, or the leave to move it: the gesture is over. */
  const checkRun = (): void => {
    if (!run) return;
    const { id, axis } = run;
    const isGiven = now().guides.some((one) => one.id === id);
    const isLost = run.there && !run.dipped && !isGiven;
    run.there ||= isGiven;
    if (!isLost && isEditable()) return;
    lost = isLost;
    const isByKeys = steps.cancel();
    if (!isByKeys) presses.cancel();
    lost = false;
    // The key is down still, and is no other thing's.
    if (isByKeys && pressed) guardHeldKey(pressed);
    const doc = surface.element?.ownerDocument;
    if (isLost && doc && (!doc.activeElement || doc.activeElement === doc.body)) toRuler(axis);
  };
  /** The keyboard goes to the ruler a guide comes from; with none, to the picture. */
  const toRuler = (axis: Axis): void => (root.current?.querySelector<HTMLElement>(`button[data-axis="${axis === 'x' ? 'y' : 'x'}"]`) ?? surface.element)?.focus({ preventScroll: true });

  // ------------------------------------------------------------------------------------------------ the presses

  /** The ruler a place is on: `x` the one across the top, `corner` where the two meet. */
  const rulerAt = ({ px }: Spot): Axis | 'corner' | null => {
    if (!isRuled()) return null;
    return px.x < RULER ? (px.y < RULER ? 'corner' : 'y') : px.y < RULER ? 'x' : null;
  };
  const guideUnder = (spot: Spot): Guide | null => {
    const at = surface.drawn();
    if (!at) return null;
    const ruler = rulerAt(spot);
    let near: { guide: Guide; off: number } | null = null;
    for (const guide of now().guides) {
      // On a ruler, where its line ends on it.
      if (ruler && ruler !== guide.axis) continue;
      const px = pxOf(guide.axis, guide.at, at);
      if (isRuled() && px < RULER) continue;
      const off = Math.abs(spot.px[guide.axis] - px);
      if (off <= (spot.touch ? NEAR.touch : NEAR.mouse) && (!near || off < near.off)) near = { guide, off };
    }
    return near?.guide ?? null;
  };
  const grab = (axis: Axis, guide: Guide | null): Grab => {
    let off = 0;
    return {
      cursor: CURSOR[axis],
      begin() {
        if (!guide) return;
        now().setStop(guide.id);
        focus(guide.id);
      },
      // It has the keyboard now: that is all a press does.
      tap() {},
      start(spot) {
        off = guide ? spot.at[axis] - guide.at : 0;
        return begin(axis, guide?.id ?? null);
      },
      move(spot, gesture) {
        const at = surface.drawn();
        const px = spot.px[axis];
        // Back on the ruler it came from; with none, out of the picture's area.
        const isGone = isRuled() ? px < RULER : at !== null && (px < 0 || px > roomOf(axis, at));
        const to = spot.at[axis] - off;
        tell(isGone ? to : guideAt(to, sideOf(axis, now().props.frame), spot.scale, spot.control), isGone, gesture);
      },
      end: (_, gesture) => finish(gesture),
      cancel: (gesture) => giveBack(gesture, lost),
    };
  };
  const taker = (order: number, isMine: (spot: Spot) => boolean): Taker => {
    let marked: HTMLElement | undefined;
    const mark = (line?: HTMLElement): void => {
      if (line === marked) return;
      marked?.removeAttribute('data-over');
      line?.setAttribute('data-over', '');
      marked = line;
    };
    const guideAtSpot = (spot: Spot): Guide | null => (isEditable() && isMine(spot) ? guideUnder(spot) : null);
    return {
      order,
      press(spot) {
        if (!isMine(spot)) return null;
        const [guide, ruler] = [guideAtSpot(spot), rulerAt(spot)];
        if (guide) return grab(guide.axis, guide);
        // Out of the ruler across the top comes a level one, and out of the other an upright one. What the rulers are drawn
        // over is not pressed through them.
        if (ruler && (ruler === 'corner' || !isEditable())) return { tap() {}, start: null };
        return ruler && grab(ruler === 'x' ? 'y' : 'x', null);
      },
      over(spot) {
        const guide = spot && guideAtSpot(spot);
        mark(guide ? lineOf(root.current, guide.id) : undefined);
        if (guide) return CURSOR[guide.axis];
        const ruler = spot && isMine(spot) ? rulerAt(spot) : null;
        return ruler ? (ruler === 'corner' || !isEditable() ? 'arrow' : CURSOR[ruler === 'x' ? 'y' : 'x']) : undefined;
      },
      double(spot) {
        const guide = guideAtSpot(spot);
        if (guide) now().setTyping(guide.id);
        return guide !== null || (isMine(spot) && rulerAt(spot) !== null);
      },
      holds: (spot) => guideAtSpot(spot) !== null,
      menu(spot, place) {
        const guide = guideAtSpot(spot);
        if (!guide) return false;
        // Drawn before the menu asks what it is for.
        flushSync(() => now().setStop(guide.id));
        const line = lineOf(root.current, guide.id);
        line?.focus({ preventScroll: true });
        if (line) now().menu(place, line);
        return line !== undefined;
      },
    };
  };
  // The two rulers come before all that they are drawn over. In the picture a guide comes before the things for a mouse,
  // whose place is exact, and after them for a finger, which has the guide's end on the ruler as well.
  const takers = [
    taker(ORDER.rulers, (spot) => rulerAt(spot) !== null),
    taker(ORDER.guides, (spot) => !spot.touch && rulerAt(spot) === null),
    taker(ORDER.guidesByFinger, (spot) => spot.touch && rulerAt(spot) === null),
  ];

  // ------------------------------------------------------------------------------------------------ the keys

  const steps = keySteps<number>(() => ({
    input: (at, gesture) => tell(at, false, gesture),
    commit: ({ gesture }) => finish(gesture),
    cancel: (_, gesture) => giveBack(gesture, lost),
    label: () => '',
  }));

  const remove = (id: string, kind: GestureKind): void => {
    const { guides, words } = now();
    const guide = guides.find((one) => one.id === id);
    if (!guide) return;
    // ⌫ pressed again takes nothing else away: the ruler keeps it to itself.
    toRuler(guide.axis);
    commit(guides.filter((one) => one !== guide), guides, words.removeGuide, nextGesture(kind));
    say(words.guideGone);
  };

  return {
    remove,
    leaveKeys: steps.leave,
    released(event: KeyboardEvent): void {
      steps.heed(event);
      steps.release(event.key);
    },
    /** One out of a ruler by the keyboard: in the middle of the picture, and the keyboard is on it. */
    add(axis: Axis): void {
      const { guides, props, words } = now();
      const guide = { id: newId(), axis, at: clean(sideOf(axis, props.frame) / 2) };
      wants = guide.id;
      commit([...guides, guide], guides, words.addGuide, nextGesture('key'));
    },
    /** What was typed for a guide: a number, or a sum of the one that is there. */
    typed(id: string, text: string | null): void {
      const { guides, props, words } = now();
      const guide = guides.find((one) => one.id === id);
      if (!guide || text === null) return;
      const side = sideOf(guide.axis, props.frame);
      const read = readTyped(text, { current: guide.at, min: 0, max: side });
      if (read === null) return;
      const at = within(roundTo(read, 2), 0, side);
      if (at !== guide.at) commit(guides.map((one) => (one === guide ? { ...guide, at } : one)), guides, words.moveGuide, nextGesture('type'));
    },
    /** The keyboard comes back to a guide once it is drawn. */
    want(id: string): void {
      wants = id;
    },
    /** A key pressed on a guide: whether it is one of its own. */
    key(event: KeyboardEvent, guide: Guide): boolean {
      const { key, ctrlKey, metaKey, repeat } = event;
      steps.heed(event);
      pressed = event;
      if (key === 'Escape') {
        if (!steps.cancel()) surface.element?.focus({ preventScroll: true });
        return true;
      }
      if (ctrlKey || metaKey) return false;
      const { guides, props, setTyping, setStop } = now();
      const way = ALONG[guide.axis].indexOf(key);
      if (way >= 0) {
        const side = sideOf(guide.axis, props.frame);
        const by = (way === 0 ? -1 : 1) * stepFactor(event);
        // A key down since before starts nothing.
        if (!presses.dragging && (steps.live() || (!repeat && begin(guide.axis, guide.id)))) steps.step(key, guide.at, (at) => within(clean(at + by), 0, side), repeat);
        return true;
      }
      const other = ALONG[guide.axis === 'x' ? 'y' : 'x'].indexOf(key);
      if (other >= 0) {
        const next = guides[guides.findIndex((one) => one.id === guide.id) + (other === 0 ? -1 : 1)];
        if (next) {
          setStop(next.id);
          focus(next.id);
        }
        return true;
      }
      const isGoing = key === 'Backspace' || key === 'Delete';
      if (key !== 'Enter' && !isGoing) return false;
      if (presses.dragging || repeat) return true;
      if (isGoing) {
        guardHeldKey(event);
        remove(guide.id, 'key');
      } else setTyping(guide.id);
      return true;
    },
    /** React has drawn it. */
    drawn(): void {
      checkRun();
      paint();
      const line = wants === null ? undefined : lineOf(root.current, wants);
      if (!line) return;
      wants = null;
      const at = line.ownerDocument.activeElement;
      // (Unless the person has gone elsewhere with it meanwhile.)
      if (!at || at === line.ownerDocument.body || surface.element?.contains(at)) line.focus({ preventScroll: true });
    },
    attach(): () => void {
      const off = [surface.follow(paint), surface.hearSelected(() => drawChosen()), ...takers.map(presses.take)];
      return () => {
        steps.cancel();
        for (const one of off) one();
      };
    },
  };
}

export function RulersOver(props: RulersProps): JSX.Element {
  const { kit, frame, rulers = false } = props;
  const words = useCanvasMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const hold = useCommitHold<readonly Guide[]>(() => root.current?.ownerDocument.defaultView, sameGuides);
  const guides = hold.read(props.guides ?? NONE);
  const isEditable = Boolean(props.onGuidesCommit);
  const [held, setHeld] = useState<Guide | null>(null);
  const [stopped, setStop] = useState<string | null>(null);
  const [asked, setTyping] = useState<string | null>(null);
  const typing = guides.find((one) => one.id === asked);
  const stop = guides.find((one) => one.id === stopped) ?? guides[0];

  const [own] = useState(() => createRulers(kit, () => latest.current, root));
  const menu = useOwnMenu(
    root,
    stop && isEditable
      ? [
          { id: 'place', label: words.placeGuide, keys: '↵', onSelect: () => setTyping(stop.id) },
          { id: 'remove', label: words.removeGuide, keys: '⌫', danger: true, onSelect: () => own.remove(stop.id, 'menu') },
        ]
      : false,
    'guide',
    {
      name: stop ? words.guide(stop.axis) : words.guides,
      accepts: (target) => target.closest('[data-guide]') !== null,
      from: () => (stop && lineOf(root.current, stop.id)) ?? null,
    },
  );
  const latest = useLatest<Now>({ props, guides, words, hold, setHeld, setStop, setTyping, menu: menu.show });
  useBrowserLayoutEffect(() => own.attach(), [own]);
  useBrowserLayoutEffect(() => own.drawn());

  const line = (guide: Guide): JSX.Element =>
    h(
      'div',
      {
        key: guide.id,
        className: 'pu-guide',
        role: 'slider',
        tabIndex: isEditable && guide.id === stop?.id ? 0 : -1,
        'aria-label': words.guide(guide.axis),
        'aria-orientation': guide.axis === 'x' ? 'horizontal' : 'vertical',
        'aria-valuemin': 0,
        'aria-valuemax': sideOf(guide.axis, frame),
        'aria-valuenow': guide.at,
        'aria-disabled': isEditable ? undefined : true,
        'data-guide': guide.id,
        'data-axis': guide.axis,
        'data-typing': guide === typing || undefined,
        ...ownEvents({
          onFocus: () => setStop(guide.id),
          onBlur: () => own.leaveKeys(),
          onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
            if (!isEditable || event.defaultPrevented || isComposed(event.nativeEvent)) return;
            if (!own.key(event.nativeEvent, guide)) return menu.handlers.onKeyDown(event);
            event.preventDefault();
            event.stopPropagation();
          },
          onKeyUp: (event: ReactKeyboardEvent<HTMLDivElement>) => own.released(event.nativeEvent),
        }),
      },
      h('span', { className: 'pu-guide__at', 'aria-hidden': true }),
    );
  const ruler = (axis: Axis): JSX.Element =>
    h(
      isEditable ? 'button' : 'div',
      {
        key: axis,
        className: 'pu-rulers__ruler',
        'data-axis': axis,
        ...(isEditable ? { type: 'button', ...rulerKeys, 'aria-label': words.rulerOf(axis), onClick: () => own.add(axis === 'x' ? 'y' : 'x') } : { 'aria-hidden': true }),
      } as Record<string, unknown>,
      h('span', { className: 'pu-rulers__chosen', 'data-axis': axis, hidden: true }),
      h('svg', { className: 'pu-rulers__marks', 'aria-hidden': true }, h('path')),
      h('span', { className: 'pu-rulers__numbers', 'aria-hidden': true }),
    );

  return h(
    Fragment,
    null,
    h(
      'div',
      { ref: root, className: 'pu-rulers', role: 'group', 'aria-label': words.guides, ...menu.attributes },
      rulers ? [ruler('x'), ruler('y'), h('span', { key: 'corner', className: 'pu-rulers__corner' })] : null,
      guides.map(line),
      held && !guides.some((one) => one.id === held.id) ? line(held) : null,
      typing
        ? h(
            'div',
            { key: `field ${typing.id}`, className: 'pu-guide__typing', 'data-guide-field': typing.id, 'data-axis': typing.axis },
            h(RenameField, {
              className: 'pu-guide__field',
              name: written(typing.at),
              label: words.placeOfGuide(words.guide(typing.axis)),
              onEnd(text: string | null, isHeld?: boolean) {
                own.typed(typing.id, text);
                if (isHeld) return;
                // Ended by a key, the keyboard is the guide's again; by leaving it, it is where it was taken.
                if (root.current?.ownerDocument.activeElement?.closest('[data-guide-field]')) own.want(typing.id);
                setTyping(null);
              },
            }),
          )
        : null,
    ),
    menu.menu,
  );
}
