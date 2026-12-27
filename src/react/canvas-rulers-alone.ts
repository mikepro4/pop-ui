'use client';
// The rulers and guides of CanvasView for an application that draws and moves its own picture: the same drawing, the same
// hands and keys (canvas-rulers.ts), over a view that is told from outside. It lies over the picture's area and takes only
// the presses on a ruler or a guide; every other goes through it to what is under it.
import { createElement as h, useRef, useState, type JSX, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type Ref, type SyntheticEvent } from 'react';
import type { Guide } from './canvas-guides.ts';
import type { Area, Box, FramePlace, Size } from './canvas-math.ts';
import { createPresses, type PressSurface } from './canvas-press.ts';
import { RulersOver, type RulersKit } from './canvas-rulers.ts';
import { areaOf, type CanvasDrawn } from './canvas-surface.ts';
import { askedBy } from './hold.ts';
import { neverTheBrowsers } from './menu-host.ts';
import { placeOf } from './part-menu.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import type { Commit } from './types.ts';
import { useLongPress } from './use-long-press.ts';

export type CanvasRulersProps = {
  /** The frame's own size in its units: 1920 by 1080. */
  frame: Size;
  /** Where the frame is drawn now, in the pixels of the area the rulers lie over: how many of them one unit takes, and
   *  where the frame's corner stands. Give it anew in the same drawing that moves the picture. */
  place: FramePlace;
  /** The rulers along the top and the left. Default true; false leaves the guides alone. */
  rulers?: boolean;
  /** Lines across the picture, in the frame's units. */
  guides?: readonly Guide[];
  /** All the guides as a gesture has them now, at most once a frame. */
  onGuidesInput?(guides: readonly Guide[], gesture: string): void;
  /** Given: guides are pulled, moved, typed and taken away, each one step; `from` undoes it. Return `false` when you do not
   *  take it. */
  onGuidesCommit?(c: Commit<readonly Guide[]>): void;
  onGuidesCancel?(from: readonly Guide[], gesture: string): void;
  /** The extent of what is chosen, in the frame's units, marked on both rulers. */
  selection?: Box | null;
  ref?: Ref<HTMLDivElement>;
};

type Given = { frame: Size; look: FramePlace; selection: Box | null };

/** What of it takes a press: a strip over each ruler, the corner between them, and a guide. */
const MARKS = '.pu-canvas-rulers__strip, .pu-guide';

const nothing = (): void => {};
/** Its press is its own: an application that hears presses round it would choose or drag with the same one. */
const stop = (event: SyntheticEvent): void => event.stopPropagation();

/** A view that is told, never moved from here: what the rulers and the presses ask of a picture's surface, and no more. */
function createTold(): RulersKit & { tell(given: Given): void; attach(element: HTMLElement): () => void } {
  let element: HTMLElement | null = null;
  let area: Area | null = null;
  let given: Given | null = null;
  let drawn: CanvasDrawn | null = null;
  const followers = new Set<(now: CanvasDrawn) => void>();

  const place = (): void => {
    if (!element || !area || !given) return;
    drawn = { place: given.look, area, frame: given.frame };
    element.toggleAttribute('data-placed', true);
    for (const follower of [...followers]) follower(drawn);
  };
  const measure = (): void => {
    const next = element && areaOf(element);
    if (!next) return;
    const isSized = area?.width !== next.width || area.height !== next.height;
    area = next;
    if (isSized) place();
    else if (drawn) drawn = { ...drawn, area };
  };

  const surface: PressSurface & RulersKit['surface'] = {
    get element() {
      return element;
    },
    drawn: () => drawn,
    measured() {
      measure();
      return drawn;
    },
    follow(follower) {
      followers.add(follower);
      if (drawn) follower(drawn);
      return () => void followers.delete(follower);
    },
    selected: () => given?.selection ?? null,
    // What is chosen is told with the rest, and drawn with it.
    hearSelected: () => nothing,
    // Nothing of the view is on its way, and none of its moves is a press's.
    flush: () => false,
    land: nothing,
    rest: nothing,
    pin: nothing,
    unpin: nothing,
    fit: nothing,
  };
  const presses = createPresses(surface, MARKS);

  return {
    surface,
    presses,
    tell(next) {
      given = next;
      place();
    },
    attach(el) {
      element = el;
      measure();
      const Observer = (el.ownerDocument.defaultView as (Window & typeof globalThis) | null)?.ResizeObserver;
      const watch = Observer ? new Observer(measure) : null;
      watch?.observe(el);
      const leave = presses.attach(el);
      return () => {
        // The presses first: a guide in hand is given back while there is still a picture under it.
        leave();
        watch?.disconnect();
        element = area = drawn = null;
      };
    },
  };
}

/**
 * The rulers and guides of a CanvasView by themselves, over a picture the application draws and moves: put it last in the
 * element the picture is drawn in, which is positioned, and tell it the view.
 */
export function CanvasRulers(props: CanvasRulersProps): JSX.Element {
  const { frame, place: look, rulers = true, selection = null, guides, onGuidesInput, onGuidesCommit, onGuidesCancel } = props;
  const area = useRef<HTMLDivElement | null>(null);
  const [kit] = useState(createTold);
  const { presses } = kit;
  useBrowserLayoutEffect(() => (area.current ? kit.attach(area.current) : undefined), [kit]);
  useBrowserLayoutEffect(() => kit.tell({ frame, look, selection }));

  const { handlers: press } = useLongPress((at) => void (presses.dragging || presses.menu(placeOf(at))), {
    accept: (at) => presses.mine(at.target) && presses.holds(placeOf(at)),
  });

  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(area, props.ref),
      className: 'pu-canvas-rulers',
      tabIndex: -1,
      'data-pu-cursor': 'arrow',
      ...ownEvents({
        ...press,
        onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
          press.onPointerDown(event);
          // And in the field a guide's place is typed in.
          if (presses.mine(event.target) || (event.target as Element).closest('.pu-guide__typing')) stop(event);
        },
        onMouseDown: stop,
        onClick: stop,
        onDoubleClick: stop,
        onContextMenu(event: ReactMouseEvent<HTMLDivElement>) {
          if (event.defaultPrevented || !presses.mine(event.target)) return;
          const place = { x: event.clientX, y: event.clientY, how: 'pointer' } as const;
          // A finger's hold is a guide's or nobody's, as its press was: a phone says it by this event too.
          if (presses.dragging || askedBy(event.nativeEvent) !== 'mouse') {
            press.onContextMenu(event);
            event.preventDefault();
            stop(event);
          } else if (presses.menu(place)) {
            event.preventDefault();
            stop(event);
            // A right click on a ruler is left to what is round it.
          } else neverTheBrowsers(event, true);
        },
      }),
    },
    h(RulersOver, { kit, frame, rulers, guides, onGuidesInput, onGuidesCommit, onGuidesCancel }),
    rulers ? [h('span', { key: 'x', className: 'pu-canvas-rulers__strip', 'data-axis': 'x' }), h('span', { key: 'y', className: 'pu-canvas-rulers__strip', 'data-axis': 'y' })] : null,
  );
}
