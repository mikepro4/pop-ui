'use client';
// The view of a picture: it fits the frame with air round it, zooms about the pointer or the fingers, pans by a wheel, two
// fingers or Space with a drag, and steps through the zooms by keys and a menu. The picture is the application's, drawn
// in the frame's own units; the view places it, and gives everything that stands on it the one conversion between the
// page's pixels and those units.
//
// While a hand moves the view React draws nothing: the frame's place is three variables on the area, written once a frame
// (canvas-surface.ts), and `onView` is told once, when the hand is done. A view is never a step of history.
import {
  createElement as h,
  useContext,
  useEffect,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { announce } from './announce.ts';
import { CanvasContext, createKit, ProvidedContext } from './canvas-context.ts';
import { LIMITS, percentOf, type Box, type Point, type Size } from './canvas-math.ts';
import { useCanvasMessages } from './canvas-messages.ts';
import { ORDER, type Taker } from './canvas-press.ts';
import { GuideSnapping, RulersOver, type Guide } from './canvas-rulers.ts';
import type { HowSeen } from './canvas-surface.ts';
import { CanvasViewZoom } from './canvas-zoom.ts';
import { useCommitHold } from './commit-hold.ts';
import { FIT, type View } from './frame-view.ts';
import { askedBy } from './hold.ts';
import { heardIn, hearKeys } from './layers.ts';
import { askKeys } from './match-keys.ts';
import { controlAt, neverTheBrowsers, typedFieldAt } from './menu-host.ts';
import { placeOf, useOwnMenu } from './part-menu.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { isHushed } from './quiet-keys.ts';
import { Skeleton } from './skeleton.ts';
import type { Commit } from './types.ts';
import { useLongPress, type LongPressAt } from './use-long-press.ts';
import { useLatest } from './use-pointer-drag.ts';
import { useTouchView } from './use-touch-view.ts';
import { useTrackpad } from './use-trackpad.ts';

export { CanvasViewProvider, useCanvasView, type CanvasViewNow } from './canvas-context.ts';
export { CanvasViewZoom, type CanvasViewZoomProps } from './canvas-zoom.ts';
export type { Guide } from './canvas-rulers.ts';
export type { CanvasDrawn as Drawn, HowSeen } from './canvas-surface.ts';

export type CanvasViewProps = {
  /** The frame's own size in its units: 1920 by 1080. */
  frame: Size;
  /** As Frame's view: zoom 1 fits; x and y the middle shown, in shares of the frame. */
  view?: View;
  defaultView?: View;
  /** Once a gesture ends (never per move). A view is never a step of history. */
  onView?(view: View, how: HowSeen): void;
  /** The true scales it may be zoomed to. Default 0.1 and 8. The fitted scale is always one of them. */
  minScale?: number;
  maxScale?: number;
  /** The box ⇧ 2 zooms to, in the frame's units. Default: what a SelectionBox inside has chosen. */
  selection?: Box | null;
  /** Space tapped without a drag: the application's (Play). Space held with a drag pans. */
  onSpace?(): void;
  /** Where the keys of the view answer: with the focus inside it, which a press on it brings there (default); in the whole
   *  window, where they are what nothing else on the page has taken; or nowhere. In the window a key bound with `useKeys` is
   *  that binding's: play on Space with `onSpace`, or the picture has no hand. Of two pictures that both ask for the window
   *  the first has all of them, even with the keyboard in the second. Those pressed in a field are the field's and the
   *  browser's, in one drawn on the picture too. */
  keys?: 'within' | 'window' | false;
  /** Rulers along the top and the left, in the frame's units at any zoom, with the extent of what is chosen marked on them.
   *  With `onGuidesCommit` a guide is pulled out of one. */
  rulers?: boolean;
  /** Lines across the picture that what is moved on it lines up with. They are never in the picture itself. */
  guides?: readonly Guide[];
  /** All the guides as a gesture has them now, at most once a frame. */
  onGuidesInput?(guides: readonly Guide[], gesture: string): void;
  /** Given: guides are pulled, moved, typed and taken away, each one step; `from` undoes it. Return `false` when you do not
   *  take it. */
  onGuidesCommit?(c: Commit<readonly Guide[]>): void;
  onGuidesCancel?(from: readonly Guide[], gesture: string): void;
  /** The picture is on its way: a still well stands in the frame's box. The view works. */
  loading?: boolean;
  label?: string;
  /** The picture, drawn in the frame's units inside the frame's box; and the parts that stand on it (SelectionBox). */
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/** Where the view has the frame: three variables on the area, written once a frame (canvas-surface.ts). */
const PLACE = 'translate(var(--pu-view-x), var(--pu-view-y)) scale(var(--pu-view-zoom))';
/** A line of a wheel is 16 px, a page the area's height. */
const LINE = 16;
const sameView = (a: View, b: View): boolean => a.zoom === b.zoom && a.x === b.x && a.y === b.y;

function CanvasViewArea(props: CanvasViewProps): JSX.Element {
  const { frame, minScale: least = LIMITS.least, maxScale: most = LIMITS.most, keys = 'within', loading = false, label, children } = props;
  const words = useCanvasMessages();
  const provided = useContext(ProvidedContext);
  const [kit] = useState(() => provided ?? createKit(props.view ?? props.defaultView));
  const { surface, presses } = kit;
  const area = useRef<HTMLDivElement | null>(null);
  const over = useRef<HTMLDivElement | null>(null);

  // The view given, or its own; inside <HoldCommits>, for a moment the one it told that the application has yet to take.
  // Every telling makes a new `own`, so what is given is looked at again after it, taken or not.
  const [own, setOwn] = useState<{ view: View }>(() => ({ view: props.defaultView ?? FIT }));
  const hold = useCommitHold<View>(() => area.current?.ownerDocument.defaultView);
  const view = hold.read(props.view ?? own.view);
  const name = label ?? words.canvas;
  const latest = useLatest({ props, view, hold, words });

  // --------------------------------------------------------------------------------------- what React gives the view
  const given = useRef<{ view: View; own: object } | null>(null);
  /** What the zoom read before a view was told, until what has come of that is said. */
  const readBefore = useRef<number | null>(null);
  useBrowserLayoutEffect(() => {
    surface.give(frame, { least, most });
    const before = given.current;
    given.current = { view, own };
    if (!before || before.own !== own || !sameView(before.view, view)) surface.show(view);
    // Said once the application has had its word: a zoom it does not take is not said.
    const percent = percentOf(surface.settled().scale);
    if (readBefore.current !== null && percent !== readBefore.current) announce(words.zoomOf(percent), area.current?.ownerDocument);
    readBefore.current = null;
  });
  useBrowserLayoutEffect(() => {
    surface.told = (next, how, before) => {
      const { props: now, view: from, hold: held } = latest.current;
      readBefore.current ??= percentOf(before);
      held.keep({ value: next, from });
      setOwn({ view: next });
      // Its answer is asked for by itself: `false` ends the hold.
      const answer: unknown = now.onView?.(next, how);
      held.answer(answer);
    };
  }, [surface, latest]);
  useBrowserLayoutEffect(() => surface.selection(() => latest.current.props.selection ?? null, true), [surface, latest]);
  useBrowserLayoutEffect(() => {
    const [el, layer] = [area.current, over.current];
    if (!el || !layer) return;
    try {
      if (process.env.NODE_ENV !== 'production' && surface.element) warnOnce('two CanvasViews stand in one CanvasViewProvider: a provider goes round one view.');
    } catch {
      // A page with no bundler has no process: nobody is developing there.
    }
    const leave = [surface.attach(el, layer), presses.attach(el)];
    // The presses first: a drag in hand is given back while there is still a picture under it.
    return () => leave.reverse().forEach((off) => off());
  }, [surface, presses]);

  // --------------------------------------------------------------------------------------- the wheel and the fingers
  /** The wheel and the fingers count the area as so many whole pixels wide; it may be 1000.4, and a zoom would run away from
   *  the pointer by that part of it at every step. */
  const inArea = (at: Point): Point => {
    const [el, now] = [area.current, surface.drawn()];
    return el && now ? { x: (at.x * now.area.width) / el.offsetWidth, y: (at.y * now.area.height) / el.offsetHeight } : at;
  };
  useTrackpad(area, area, (factor, at) => surface.zoomBy(factor, inArea(at), true));
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const wheel = (event: WheelEvent): void => {
      if (event.ctrlKey || event.metaKey) return;
      const unit = event.deltaMode === 1 ? LINE : event.deltaMode === 2 ? el.offsetHeight : 1;
      const [across, down] = event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
      // With nowhere to go a wheel is the page's, which scrolls on (a sideways one is the trackpad's, or it would be Back).
      if (surface.pan(-across * unit, -down * unit, true)) event.preventDefault();
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [surface]);
  useTouchView(area, {
    start() {
      presses.fingers(true);
      if (presses.pinched) surface.hold();
    },
    pan(dx, dy) {
      const by = inArea({ x: dx, y: dy });
      if (presses.pinched) surface.pan(by.x, by.y);
    },
    zoom: (factor, at) => void (presses.pinched && surface.zoomBy(factor, inArea(at))),
    end() {
      if (presses.pinched) surface.rest();
      presses.fingers(false);
    },
    doubleTap: () => presses.doubleTap(),
  });

  // --------------------------------------------------------------------------------------- the keys, and Space
  /** Space is held: whether the picture was pressed with it, and the way to let it go. */
  const space = useRef<{ used: boolean; stop(): void } | null>(null);
  useEffect(() => {
    let from: Point = { x: 0, y: 0 };
    /** Where the pointer is in the area, as that stood when it was pressed. */
    const held = ({ x, y }: Point): Point => ({ x: x - surface.shifted.x, y: y - surface.shifted.y });
    const hand: Taker = {
      order: ORDER.hand,
      over: (spot) => (spot && space.current ? 'grab' : undefined),
      // Nothing under the hand is opened.
      double: () => space.current !== null,
      press(at) {
        if (!space.current) return null;
        // Pressed with, it is the hand's, moved or not: it was not a tap of the key.
        space.current.used = true;
        from = held(at.px);
        return {
          cursor: 'pan',
          // Nor is it chosen.
          tap: () => {},
          start: () => surface.hold(),
          move({ px }) {
            const to = held(px);
            const [dx, dy] = [to.x - from.x, to.y - from.y];
            from = to;
            if (dx || dy) surface.pan(dx, dy);
          },
          end: () => surface.rest(),
          cancel: () => surface.release(),
        };
      },
    };
    const leave = presses.take(hand);
    return () => {
      leave();
      space.current?.stop();
    };
  }, [surface, presses]);

  const holdSpace = (window: Window): void => {
    const up = (event: Event): void => {
      const key = event as KeyboardEvent;
      if (event.type === 'keyup' && key.key !== ' ') return;
      // A Mac tells no release of a key let go while ⌘ is down: with ⌘, Space is let go of. So it is when the window is left.
      if (event.type === 'keydown' && key.key !== 'Meta') return;
      if (event.type === 'blur' && event.target !== window) return;
      const tapped = event.type === 'keyup' && !space.current?.used;
      space.current?.stop();
      if (tapped) latest.current.props.onSpace?.();
    };
    const types = ['keyup', 'keydown', 'blur'] as const;
    for (const type of types) window.addEventListener(type, up, true);
    space.current = {
      used: false,
      stop() {
        for (const type of types) window.removeEventListener(type, up, true);
        space.current = null;
        presses.again();
      },
    };
    presses.again();
  };

  /** What a key does to the view; null for one that is not the view's. */
  const keyOf = (is: (keys: string) => boolean): (() => void) | null => {
    if (is('⇧ 1')) return surface.fit;
    if (is('⇧ 0') || is('⌘ 0')) return () => surface.zoomTo(1);
    if (is('⇧ 2') && surface.selected()) return surface.zoomToSelection;
    if (is('⌘ +')) return () => surface.step(true);
    // ⇧ may still be down from ⌘ +.
    if (is('⌘ −') || is('⇧ ⌘ −') || is('⌘ _')) return () => surface.step(false);
    return null;
  };
  const answer = (event: KeyboardEvent): void => {
    const target = event.target as Element;
    const doc = area.current?.ownerDocument;
    if (!doc || event.defaultPrevented || typedFieldAt(target)) return;
    const asked = askKeys(event, doc);
    // In the window they are quiet with all that is bound there (useQuietKeys).
    const is = (name: string): boolean => asked(name) && !(keys === 'window' && isHushed(doc, name));
    const act = is('Space') ? (controlAt(target) ? null : () => (event.repeat || space.current || !doc.defaultView ? undefined : holdSpace(doc.defaultView))) : keyOf(is);
    if (!act) return;
    // Its own even where it does nothing: the browser would zoom the page, or scroll it.
    event.preventDefault();
    if (!presses.dragging) act();
  };
  const answers = useLatest(answer);
  useEffect(() => {
    const el = area.current;
    const page = el?.ownerDocument.defaultView;
    if (keys !== 'window' || !el || !page) return;
    const doc = page.document;
    const hear = (event: KeyboardEvent): void => {
      if (heardIn(doc, event, event.target as Element | null)(el)) answers.current(event);
    };
    // Heard last of all, in the window itself: what is bound with useKeys has it first, whenever it came to the page. What a
    // layer keeps from the page never gets there, and is heard as the layer tells it.
    const deaf = hearKeys(doc, (event) => (event.currentTarget === doc && !event.cancelBubble) || hear(event));
    page.addEventListener('keydown', hear);
    return () => {
      deaf();
      page.removeEventListener('keydown', hear);
    };
  }, [keys, answers]);

  // --------------------------------------------------------------------------------------- the ground's menu
  const ground = useOwnMenu(area, false, 'canvas', { name });
  const open = (at: LongPressAt): void => {
    if (presses.dragging) return;
    const place = placeOf(at);
    // A thing's menu, by the part that chooses things; else the picture's own.
    if (!presses.menu(place)) ground.show(place);
  };
  const { handlers: press } = useLongPress(open, { accept: (at) => presses.mine(at.target) && (ground.joined || presses.holds(placeOf(at))) });

  return h(
    CanvasContext.Provider,
    { value: kit },
    h(
      ProvidedContext.Provider,
      { value: null },
      h(
        'div',
        {
          ref: joinRefs<HTMLDivElement | null>(area, props.ref),
          className: 'pu-canvas',
          role: 'region',
          'aria-label': name,
          'aria-busy': loading || undefined,
          tabIndex: -1,
          'data-surface': '',
          // At rest; the presses mark what is under the pointer.
          'data-pu-cursor': 'arrow',
          ...ground.attributes,
          ...ownEvents({
            ...press,
            onContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => {
              if (event.defaultPrevented || !presses.mine(event.target)) return;
              if (ground.joined || presses.dragging) return press.onContextMenu(event);
              // With no provider the picture has no menu: what is under a right click is chosen, and what is round it answers.
              if (askedBy(event.nativeEvent) === 'mouse') presses.menu({ x: event.clientX, y: event.clientY, how: 'pointer' });
              neverTheBrowsers(event, true);
            },
            onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => {
              if (keys === 'within') answer(event.nativeEvent);
            },
          }),
        },
        h(
          'div',
          { className: 'pu-canvas__frame', style: { width: `${frame.width}px`, height: `${frame.height}px`, transform: PLACE } },
          loading ? h('div', { className: 'pu-canvas__well' }, h(Skeleton, { shape: 'block', width: '100%', height: '100%' })) : null,
          h(GuideSnapping, { kit, guides: props.guides }, children),
        ),
        h('div', { ref: over, className: 'pu-canvas__over' }),
        props.rulers || props.guides
          ? h(RulersOver, { kit, frame, rulers: props.rulers, guides: props.guides, onGuidesInput: props.onGuidesInput, onGuidesCommit: props.onGuidesCommit, onGuidesCancel: props.onGuidesCancel })
          : null,
      ),
    ),
  );
}

/** The view of a picture, and its zoom read-out (`CanvasView.Zoom`, also exported as `CanvasViewZoom`). */
export const CanvasView: ((props: CanvasViewProps) => JSX.Element) & { Zoom: typeof CanvasViewZoom } = /* @__PURE__ */ Object.assign(CanvasViewArea, { Zoom: CanvasViewZoom });
