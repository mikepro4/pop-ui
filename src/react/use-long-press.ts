'use client';
// A long press is the right click. A finger or a pen held still for 450 ms calls the same handler a right click
// calls, and the release that follows is not a press. With onLift, the hold first lifts the thing: a carry that
// follows belongs to a drag (usePointerDrag with afterHold), and a still release opens the menu.
import { useEffect, useMemo, useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import { forgetAnswer, forgetLift, holdAt, isDragging, markAnswered, markLifted, swallowNextClick, wasAnswered } from './hold.ts';
import { keepTyped } from './typing.ts';
import { useLatest } from './use-pointer-drag.ts';

type Kind = 'mouse' | 'pen' | 'touch';

/** Where the press was, on the screen (client pixels), what it landed on, and by what. */
export type LongPressAt = { x: number; y: number; target: Element; pointerType: Kind };

export type LongPressHandlers = {
  onPointerDown(event: PointerEvent<HTMLElement>): void;
  onPointerMove(event: PointerEvent<HTMLElement>): void;
  onPointerUp(event: PointerEvent<HTMLElement>): void;
  onPointerCancel(event: PointerEvent<HTMLElement>): void;
  onPointerLeave(event: PointerEvent<HTMLElement>): void;
  /** A right click (or Android's own long-press event) calls onLong too; the browser's menu never shows. */
  onContextMenu(event: MouseEvent<HTMLElement>): void;
};

export type LongPressOptions = {
  /** How long the press is held still. Default 450. */
  ms?: number;
  /** Travel, in the element's own pixels, that stops the timer (a drag or a scroll). Default 8. */
  slop?: number;
  /** The pointers the timer runs for. Default touch and pen: a mouse held still on a row opens nothing. */
  pointers?: readonly Kind[];
  disabled?: boolean;
  /**
   * Lift, then decide: when the hold is reached, onLift is called instead of onLong (lift the thing, a tick); travel
   * past the slop after that is a carry (a usePointerDrag with afterHold takes it) and onLong is never called; a
   * release without that travel calls onLong at the press's place, so the menu still opens.
   */
  onLift?: (at: LongPressAt) => void;
  /**
   * Whether a hold reached here is this element's. False lets it go by unanswered (no tick, no click swallowed, not
   * marked answered), so what is round it (a row's menu, a context-menu provider) may answer it: say false wherever
   * onLong would show nothing. A right click is not asked.
   */
  accept?: (at: LongPressAt) => boolean;
  /** A hold that a part inside answered first (its own menu, on the same pointer) is let go by, unanswered here. */
  yieldInside?: boolean;
};

type Press = {
  pointerId: number;
  at: LongPressAt;
  /** The pointer's latest place on the screen while the timer runs: a carry is counted from where the lift found it. */
  last: { x: number; y: number };
  view: Window;
  /** The element's drawn scale, so the slop is counted in its own pixels. */
  scale: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  /** After a lift: the window listeners that hear the carry or the release, wherever the pointer goes. */
  detach: (() => void) | null;
  /** This press lifted its thing: only then is the lift its own to forget (another element's hold on the same pointer,
   *  a panel's round a row, must not take the row's lift away when it lets the hold go). */
  lifted: boolean;
};

const kindOf = (type: string): Kind => (type === 'touch' || type === 'pen' ? type : 'mouse');

/** While developing: the mode as a bundler writes it in, read at the call (a page with no `process` at all is not). */
function developing(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

let warned = false;
function warnStyle(element: HTMLElement, view: Window): void {
  if (warned || !developing()) return;
  const style = view.getComputedStyle?.(element);
  if (!style) return;
  const select = style.getPropertyValue('user-select') || style.getPropertyValue('-webkit-user-select');
  const callout = style.getPropertyValue('-webkit-touch-callout');
  if ((select === '' || select === 'none') && (callout === '' || callout === 'none')) return;
  warned = true;
  console.warn('POP UI: an element with a long press should carry user-select: none and -webkit-touch-callout: none, or a held finger selects its text or shows the system callout.');
}

export function useLongPress(
  onLong: (at: LongPressAt) => void,
  options: LongPressOptions = {},
): { handlers: LongPressHandlers; fired: RefObject<boolean> } {
  const latest = useLatest({ onLong, ...options });
  const fired = useRef(false);
  const press = useRef<Press | null>(null);
  /** The pointers down on the element: a hold is one finger's, never one of two. */
  const down = useRef(new Set<number>());
  const swallowing = useRef<{ off(): void; active(): boolean } | null>(null);

  const handlers = useMemo<LongPressHandlers>(() => {
    const end = (): void => {
      const p = press.current;
      if (!p) return;
      clearTimeout(p.timer);
      p.detach?.();
      if (p.lifted) forgetLift(p.pointerId);
      press.current = null;
    };

    const swallow = (p: Press): void => {
      swallowing.current?.off();
      swallowing.current = swallowNextClick(p.view, p.pointerId);
    };

    // The hold is reached (by the timer, or by Android's own contextmenu coming first).
    const fire = (p: Press): void => {
      clearTimeout(p.timer);
      p.timer = undefined;
      // A drag of the same pointer has already started: the press was a drag, not a hold. A part inside answered it,
      // or it is not this element's: it is let go by.
      const { yieldInside, accept } = latest.current;
      if (isDragging(p.pointerId) || (yieldInside && wasAnswered(p.pointerId)) || (accept && !accept(p.at))) {
        end();
        return;
      }
      // It acts now, and no click follows it: what is typed elsewhere is kept first, which may take away what is held.
      keepTyped(p.at.target);
      if (!p.at.target.isConnected) {
        end();
        return;
      }
      const o = latest.current;
      fired.current = true;
      markAnswered(p.pointerId);
      p.view.navigator?.vibrate?.(10);
      swallow(p);
      if (!o.onLift) {
        end();
        o.onLong(p.at);
        return;
      }
      markLifted(p.pointerId, p.last.x, p.last.y, (o.slop ?? 8) * p.scale);
      p.lifted = true;
      // The carry or the release may happen anywhere, and a drag may capture the pointer: heard on the window. A
      // drag that has started, by the hold's carry or by a pen's own slop, makes the hold a carry: no menu after it.
      let dragged = false;
      const move = (event: globalThis.PointerEvent): void => {
        if (event.pointerId !== p.pointerId) return;
        holdAt(p.pointerId, event.clientX, event.clientY);
        if (isDragging(p.pointerId)) dragged = true;
      };
      const up = (event: globalThis.PointerEvent): void => {
        if (event.pointerId !== p.pointerId) return;
        const carried = holdAt(p.pointerId, event.clientX, event.clientY) === 'carried' || dragged || isDragging(p.pointerId);
        end();
        if (!carried) latest.current.onLong(p.at);
      };
      const cancel = (event: globalThis.PointerEvent): void => {
        if (event.pointerId === p.pointerId) end();
      };
      // The lifted thing is carried, not scrolled: a list whose rows keep touch-action: pan-y (so a swipe before a
      // hold still scrolls it) would otherwise take the carry as a scroll and cancel the pointer. Only from the lift
      // to the release.
      const still = (event: TouchEvent): void => {
        if (event.cancelable) event.preventDefault();
      };
      p.view.addEventListener('pointermove', move, true);
      p.view.addEventListener('pointerup', up, true);
      p.view.addEventListener('pointercancel', cancel, true);
      p.view.addEventListener('touchmove', still, { capture: true, passive: false });
      p.detach = () => {
        p.view.removeEventListener('pointermove', move, true);
        p.view.removeEventListener('pointerup', up, true);
        p.view.removeEventListener('pointercancel', cancel, true);
        p.view.removeEventListener('touchmove', still, { capture: true });
      };
      o.onLift(p.at);
    };

    // Before the hold is reached, the element's own events stop the timer.
    const stopTimer = (event: PointerEvent<HTMLElement>): void => {
      const p = press.current;
      if (p && p.timer !== undefined && event.pointerId === p.pointerId) end();
    };

    return {
      onPointerDown(event) {
        const o = latest.current;
        // A primary pointer is the first of its kind down: whatever was counted before lifted where we could not hear it.
        if (event.isPrimary) down.current.clear();
        down.current.add(event.pointerId);
        // A second finger: two fingers are the view, so a hold still being timed is given up, and a lifted one runs on.
        if (press.current || down.current.size > 1) {
          if (press.current && press.current.timer !== undefined) end();
          return;
        }
        fired.current = false;
        forgetAnswer(event.pointerId);
        if (o.disabled || event.button !== 0) return;
        const pointerType = kindOf(event.pointerType);
        if (!(o.pointers ?? ['touch', 'pen']).includes(pointerType)) return;
        const element = event.currentTarget;
        const view = element.ownerDocument.defaultView;
        if (!view) return;
        const box = element.getBoundingClientRect();
        const scale = element.offsetWidth > 0 && box.width > 0 ? box.width / element.offsetWidth : 1;
        const p: Press = {
          pointerId: event.pointerId,
          at: { x: event.clientX, y: event.clientY, target: event.target as Element, pointerType },
          last: { x: event.clientX, y: event.clientY },
          view,
          scale,
          timer: undefined,
          detach: null,
          lifted: false,
        };
        p.timer = setTimeout(() => fire(p), o.ms ?? 450);
        press.current = p;
        warnStyle(element, view);
      },
      onPointerMove(event) {
        const p = press.current;
        if (!p || p.timer === undefined || event.pointerId !== p.pointerId) return;
        const travel = Math.hypot(event.clientX - p.at.x, event.clientY - p.at.y) / p.scale;
        if (travel > (latest.current.slop ?? 8)) end();
        else p.last = { x: event.clientX, y: event.clientY };
      },
      onPointerUp(event) {
        down.current.delete(event.pointerId);
        stopTimer(event);
      },
      onPointerCancel(event) {
        down.current.delete(event.pointerId);
        stopTimer(event);
      },
      onPointerLeave: stopTimer,
      onContextMenu(event) {
        const o = latest.current;
        if (o.disabled) return;
        const p = press.current;
        // A finger's or a pen's own contextmenu (a phone's long press) on what this element does not take: let it go by,
        // not prevented (words stay the system's to select). A right click is not asked.
        const kind = (event.nativeEvent as globalThis.MouseEvent & { pointerType?: string }).pointerType;
        if ((kind === 'touch' || kind === 'pen') && o.accept && !o.accept({ x: event.clientX, y: event.clientY, target: event.target as Element, pointerType: kind })) {
          if (p && p.timer !== undefined) end();
          return;
        }
        // It came first, and the hold it stands for is not this element's: let it go by, unanswered.
        if (p && p.timer !== undefined && ((o.yieldInside && wasAnswered(p.pointerId)) || (o.accept && !o.accept(p.at)))) {
          end();
          return;
        }
        event.preventDefault();
        // Android's own contextmenu after the hold was reached: the same press, already answered.
        if (fired.current && (p !== null || swallowing.current?.active())) return;
        // It came first: it counts as the hold, and the timer stops.
        if (p && p.timer !== undefined) {
          fire(p);
          return;
        }
        // A right click, ⌃ click, ⇧ F10 or the Menu key: at once.
        const native = event.nativeEvent as globalThis.MouseEvent & { pointerType?: string };
        const pointerType = native.pointerType === 'touch' || native.pointerType === 'pen' ? native.pointerType : 'mouse';
        fired.current = true;
        o.onLong({ x: event.clientX, y: event.clientY, target: event.target as Element, pointerType });
      },
    };
  }, [latest]);

  useEffect(
    () => () => {
      const p = press.current;
      if (p) {
        clearTimeout(p.timer);
        p.detach?.();
        if (p.lifted) forgetLift(p.pointerId);
        press.current = null;
      }
      swallowing.current?.off();
      swallowing.current = null;
    },
    [],
  );

  return { handlers, fired };
}
