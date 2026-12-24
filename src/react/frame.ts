'use client';
// The one frame every control on a picture is drawn in: a head with its name and a few actions, the picture (a still,
// a canvas, a map, a graph) in its well, the handles over it, and a foot of exact numbers that reads the same values
// the handles move. A pinch, or ⌘ with the wheel, zooms its view about the fingers or the pointer (1 to 8), two
// fingers pan it, ⇧ 1 fits it; the view is never a step of history. A press or a double press on the picture where no
// handle is, is told to the consumer, and a right click, ⇧ F10 or a long press there opens its menu.
//
// A plain wheel over the picture is the page's (it scrolls on past it), unless the view is zoomed, when it pans the
// view. A frame drawn at a scale is measured through it; a frame inside a turned ancestor is not supported.
import {
  createElement as h,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { FIT, FrameContext, geometryOf, holdView, zoomAbout, type Mods, type View } from './frame-view.ts';
import { wasAnswered } from './hold.ts';
import { askKeys } from './match-keys.ts';
import type { MenuEntry } from './menu.ts';
import { neverTheBrowsers, typedFieldAt } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { keepTyped } from './typing.ts';
import { useLongPress } from './use-long-press.ts';
import { useLatest, usePointerDrag, type DragAt } from './use-pointer-drag.ts';
import { useTouchView } from './use-touch-view.ts';
import { useTrackpad } from './use-trackpad.ts';
import { isMenuKey, partMenu, placeAt, useMenuPlace } from './value.ts';

export type { Mods, View } from './frame-view.ts';
export { useFrame } from './frame-view.ts';

export type FrameProps = {
  /** Draws its loading state (skeleton rows, or the picture's well breathing) until the consumer's data or renderer is ready; everything that already works keeps working. */
  loading?: boolean;
  title: string;
  /** false: no head, where what it stands in already shows the name. The title is still its accessible name; `actions` are not
   *  drawn. */
  head?: boolean;
  /** IconButtons, 24 px, 2 px apart. */
  actions?: ReactNode;
  /** The consumer's picture: a still, a canvas, a map, a graph (PlainLights for lights). */
  picture?: ReactNode;
  /** Width over height of the picture. Default 16 / 9. */
  ratio?: number;
  view?: View;
  defaultView?: View;
  /** Once when a pinch, a wheel or a fit ends. Never history. */
  onView?(view: View): void;
  /** A press or a double press on the picture where no handle is, in shares of the picture. */
  onPicture?(at: { x: number; y: number }, how: 'press' | 'double', mods: Mods): void;
  /** A drag on the picture where no handle is: at most once a frame. Two fingers are still the view's, and a hold that opened
   *  a menu is the menu's however it goes on. */
  onPictureDragInput?(drag: PictureDrag): void;
  /** It is let go: once a drag, with where it came to. */
  onPictureDragCommit?(drag: PictureDrag): void;
  /** Esc, or two fingers for the view: nothing else is told of that drag. */
  onPictureDragCancel?(gesture: string): void;
  /** The exact numbers the handles move. */
  foot?: ReactNode;
  /** The handles. */
  children?: ReactNode;
  /** The menu of the picture, and of a handle on it that has none of its own. With none, or no line in it, a press is for
   *  what is round the frame; the browser's never shows on a picture. */
  menu?: readonly MenuEntry[] | false;
  /** Its accessible name when the title is not enough. */
  label?: string;
  /** The handles are not drawn; the picture stays at full strength; the reason is shown under it. */
  disabled?: boolean | string;
  ref?: Ref<HTMLElement>;
};

/** A drag on a frame's picture: where it began and where it is, in shares of the picture. `gesture` is one for each drag. */
export type PictureDrag = { from: { x: number; y: number }; at: { x: number; y: number }; mods: Mods; gesture: string };

/**
 * What a control built on the frame may ask of it, beyond the public props: to draw its own head, and to take the
 * pinch, the wheel and two fingers for itself (the view then stays fitted). Places are in shares of the picture's box.
 */
export type FrameInside = {
  bare?: boolean;
  takeView?: {
    zoom(factor: number, at: { x: number; y: number }): void;
    pan(dx: number, dy: number): void;
    end(): void;
  };
  className?: string;
};

/** A press that moves no further than this, in the picture's own pixels, is a press (a finger: 8). */
const PRESS_SLOP = 4;
/** The wheel's travel for a factor of e: a step of the ⌘ +/− keys is 1.25. */
const KEY_ZOOM = 1.25;
const WHEEL_END = 180;

export function FrameBase(props: FrameProps & FrameInside): JSX.Element {
  const { title, actions, picture, ratio = 16 / 9, foot, children, menu, label, loading = false, disabled = false, takeView } = props;
  const bare = props.bare === true || props.head === false;
  const messages = useMessages();
  const titleId = useId();
  const root = useRef<HTMLElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [own, setOwn] = useState<View>(() => holdView(props.defaultView ?? FIT));
  // The view a pinch or a wheel is drawing now, ahead of the consumer's: set at most once a frame.
  const [live, setLive] = useState<View | null>(null);
  const given = props.view ? holdView(props.view) : null;
  const view = takeView ? FIT : (live ?? given ?? own);
  const off = disabled !== false;
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const latest = useLatest({ props, view, size });
  const menuAt = useMenuPlace();
  const lines = menu && menu.length ? menu : null;

  // The picture's laid-out size (not as a transform draws it), measured now and whenever it changes.
  useBrowserLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = (): void => {
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
    };
    read();
    const Observer = el.ownerDocument.defaultView?.ResizeObserver;
    if (!Observer) return;
    const watch = new Observer(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // Two fingers down on the picture: set by the touch view, read by every drag inside the frame as it would start.
  const fingers = useRef(false);
  const twoFingers = useCallback(() => fingers.current, []);
  const geometry = useMemo(() => geometryOf(view, size.width, size.height, off, twoFingers), [view.zoom, view.x, view.y, size.width, size.height, off, twoFingers]);

  // ------------------------------------------------------------------------------------------ the view's gestures

  const pending = useRef<{ view: View; frame: number } | null>(null);
  const showLive = useCallback((next: View) => {
    const el = box.current;
    const win = el?.ownerDocument.defaultView;
    if (!win) return;
    const p = (pending.current ??= { view: next, frame: 0 });
    p.view = next;
    if (!p.frame) p.frame = win.requestAnimationFrame(() => {
      const now = pending.current;
      if (!now) return;
      now.frame = 0;
      setLive(now.view);
    });
  }, []);
  /** The view a gesture has reached (ahead of what is drawn). */
  const current = (): View => pending.current?.view ?? latest.current.view;
  const settle = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    if (p.frame) box.current?.ownerDocument.defaultView?.cancelAnimationFrame(p.frame);
    pending.current = null;
    const next = p.view;
    const { props: now } = latest.current;
    if (now.view === undefined) setOwn(next);
    setLive(null);
    now.onView?.(next);
  }, [latest]);
  // A view still waiting for its frame when the frame goes is dropped (the window is taken at mount: React lets go of
  // the ref before this runs).
  useEffect(() => {
    const win = box.current?.ownerDocument.defaultView;
    return () => {
      const p = pending.current;
      if (p?.frame) win?.cancelAnimationFrame(p.frame);
      pending.current = null;
    };
  }, []);

  const shares = (px: { x: number; y: number }) => {
    const { width, height } = latest.current.size;
    return { x: width ? px.x / width : 0.5, y: height ? px.y / height : 0.5 };
  };
  const zoomBy = (factor: number, at: { x: number; y: number }): void => {
    const take = latest.current.props.takeView;
    if (take) return take.zoom(factor, shares(at));
    showLive(zoomAbout(current(), factor, shares(at)));
  };
  const panBy = (dx: number, dy: number): void => {
    const take = latest.current.props.takeView;
    const { width, height } = latest.current.size;
    if (!width || !height) return;
    if (take) return take.pan(dx / width, dy / height);
    const v = current();
    showLive(holdView({ ...v, x: v.x - dx / width / v.zoom, y: v.y - dy / height / v.zoom }));
  };
  const endView = (): void => {
    const take = latest.current.props.takeView;
    if (take) take.end();
    else settle();
  };

  // A pinch on a trackpad, or ⌘ with the wheel: about the pointer. Ended 180 ms after its last event.
  useTrackpad(box, box, (factor, at) => zoomBy(factor, at), [], { onEnd: endView });

  // Two fingers on a trackpad (a wheel without ⌘): they pan a zoomed view; otherwise, and always over a control that
  // takes the view for itself, the page scrolls as usual.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wheel = (event: WheelEvent): void => {
      if (event.ctrlKey || event.metaKey) return;
      if (latest.current.props.takeView || latest.current.view.zoom <= 1) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.offsetHeight : 1;
      const dx = -event.deltaX * unit;
      const dy = -event.deltaY * unit;
      // At the edge the view cannot pan that way: the wheel is the page's again, so the page scrolls on past it.
      const { width, height } = latest.current.size;
      const v = current();
      if (!width || !height) return;
      const next = holdView({ ...v, x: v.x - dx / width / v.zoom, y: v.y - dy / height / v.zoom });
      if (next.x === v.x && next.y === v.y) return;
      event.preventDefault();
      panBy(dx, dy);
      clearTimeout(timer);
      timer = setTimeout(endView, WHEEL_END);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      clearTimeout(timer);
      el.removeEventListener('wheel', wheel);
    };
  }, []);

  // Under a finger: two fingers are the view; a double tap is a double press.
  useTouchView(box, {
    zoom: (factor, at) => zoomBy(factor, at),
    pan: (dx, dy) => panBy(dx, dy),
    start: () => void (fingers.current = true),
    end: () => {
      fingers.current = false;
      endView();
    },
    doubleTap: (at) => {
      const { props: now } = latest.current;
      if (!now.onPicture || overHandle(at)) return;
      now.onPicture(geometryOf(latest.current.view, latest.current.size.width, latest.current.size.height).toShares(at), 'double', { shift: false, alt: false, meta: false });
    },
  });

  /** Whether a point of the box (its own pixels) lies on a handle. */
  const overHandle = (at: { x: number; y: number }): boolean => {
    const el = box.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const sx = el.offsetWidth ? r.width / el.offsetWidth : 1;
    const sy = el.offsetHeight ? r.height / el.offsetHeight : 1;
    const hit = el.ownerDocument.elementFromPoint?.(r.left + at.x * sx, r.top + at.y * sy);
    return Boolean(hit?.closest?.('.pu-handle'));
  };

  // ----------------------------------------------------------------------------------- presses on the picture

  /** The box's own pixels of a pointer event (the frame may be drawn at any scale). */
  const ownPixels = (event: { clientX: number; clientY: number }) => {
    const el = box.current!;
    const r = el.getBoundingClientRect();
    const sx = el.offsetWidth ? r.width / el.offsetWidth : 1;
    const sy = el.offsetHeight ? r.height / el.offsetHeight : 1;
    return { x: (event.clientX - r.left) / sx, y: (event.clientY - r.top) / sy };
  };
  const pressed = useRef<{ x: number; y: number; id: number; touch: boolean; on: Element } | null>(null);
  const lastType = useRef('mouse');
  const empty = (target: EventTarget | null): boolean => !(target instanceof Element && target.closest('.pu-handle'));

  const hold = useLongPress((at) => menuAt.open({ x: at.x, y: at.y, how: at.pointerType === 'mouse' ? 'pointer' : 'hold' }), {
    // With no menu, or in text being typed over the picture, the hold is not the picture's: it is let go by, for what is
    // round the frame. Whoever answers it, a press held this long is no press on the picture as it lifts.
    accept: (at) => {
      pressed.current = null;
      return Boolean(lines) && !typedFieldAt(at.target);
    },
    yieldInside: true,
  });

  // A drag where no handle is, and no text being typed over the picture. Its places are read through the view as it is then.
  // The pointer that went down there, or null.
  const onGround = useRef<number | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const dragAt = (d: DragAt): PictureDrag => {
    const { view: v, size: s } = latest.current;
    const { toShares } = geometryOf(v, s.width, s.height);
    from.current ??= toShares({ x: d.x - d.dx, y: d.y - d.dy });
    return { from: from.current, at: toShares(d), mods: { shift: d.shiftKey, alt: d.altKey, meta: d.metaKey }, gesture: d.gesture };
  };
  const pictureDrag = usePointerDrag<HTMLDivElement>({
    disabled: off || !(props.onPictureDragInput || props.onPictureDragCommit),
    // A press whose hold was answered (a menu is open under the finger) is that and no more, as in `onPicture`.
    accept: () => onGround.current !== null && !wasAnswered(onGround.current) && !fingers.current,
    onStart: () => {
      from.current = null;
      pressed.current = null;
    },
    onMove: (d) => latest.current.props.onPictureDragInput?.(dragAt(d)),
    onEnd: (d, moved) => void (moved && latest.current.props.onPictureDragCommit?.(dragAt(d))),
    onCancel: (gesture) => latest.current.props.onPictureDragCancel?.(gesture),
  });
  const boxRef = useMemo(() => joinRefs<HTMLDivElement | null>(box, pictureDrag.ref), [pictureDrag.ref]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    onGround.current = empty(event.target) && !typedFieldAt(event.target as Element) ? event.pointerId : null;
    lastType.current = event.pointerType;
    hold.handlers.onPointerDown(event);
    if (event.button !== 0 || !empty(event.target) || !event.isPrimary) return;
    const at = ownPixels(event);
    pressed.current = { ...at, id: event.pointerId, touch: event.pointerType === 'touch', on: event.target as Element };
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    hold.handlers.onPointerUp(event);
    const p = pressed.current;
    pressed.current = null;
    if (!p || p.id !== event.pointerId || wasAnswered(p.id)) return;
    const at = ownPixels(event);
    if (Math.hypot(at.x - p.x, at.y - p.y) > (p.touch ? 8 : PRESS_SLOP)) return;
    // The picture hears its press as it lifts, before any click: what is typed anywhere but where it was pressed (in a
    // field laid over the picture) is kept first.
    keepTyped(p.on);
    latest.current.props.onPicture?.(geometry.toShares(at), 'press', { shift: event.shiftKey, alt: event.altKey, meta: event.metaKey });
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const target = event.target as Element;
    // Keys from a menu drawn elsewhere in the page reach here through React's tree: they are the menu's.
    if (event.defaultPrevented || !root.current?.contains(target)) return;
    const onHandle = Boolean(target.closest?.('.pu-handle'));
    const inPicture = Boolean(box.current?.contains(target));
    if (isMenuKey(event) && lines && (inPicture || target === root.current)) {
      event.preventDefault();
      menuAt.open(placeAt(box.current ?? event.currentTarget));
      return;
    }
    if (event.key === 'Escape' && onHandle) {
      // Not during a drag (the drag takes Esc first): leave the picture.
      event.preventDefault();
      box.current?.focus({ preventScroll: true });
      return;
    }
    if (takeView || !(inPicture || target === root.current)) return;
    const is = askKeys(event.nativeEvent, event.currentTarget.ownerDocument);
    if (is('⇧ 1')) {
      event.preventDefault();
      pending.current = { view: FIT, frame: 0 };
      settle();
    } else if (is('⌘ +')) {
      event.preventDefault();
      pending.current = { view: zoomAbout(latest.current.view, KEY_ZOOM, { x: 0.5, y: 0.5 }), frame: 0 };
      settle();
    } else if (is('⌘ −') || is('⇧ ⌘ −') || is('⌘ _')) {
      // ⇧ may still be down from ⌘ +.
      event.preventDefault();
      pending.current = { view: zoomAbout(latest.current.view, 1 / KEY_ZOOM, { x: 0.5, y: 0.5 }), frame: 0 };
      settle();
    }
  };

  // ------------------------------------------------------------------------------------------------ drawing

  const t = 0.5 - view.x * view.zoom;
  const u = 0.5 - view.y * view.zoom;
  const zoomed = view.zoom > 1;
  const head = bare
    ? null
    : h(
        'div',
        { className: 'pu-frame__head' },
        h('span', { className: 'pu-frame__title', id: titleId }, title),
        actions ? h('div', { className: 'pu-frame__actions' }, actions) : null,
      );
  const well = h(
    'div',
    {
      ref: boxRef,
      className: 'pu-frame__picture',
      'data-surface': '',
      tabIndex: -1,
      style: { aspectRatio: String(ratio > 0 ? ratio : 16 / 9) },
      // Only what happens on the picture itself: a press in a menu or a sheet of a handle's, drawn at the end of the
      // body, comes up through React's tree too, and is not the picture's.
      ...ownEvents({
        onPointerDown,
        onPointerUp,
        onPointerMove: hold.handlers.onPointerMove,
        onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => {
          pressed.current = null;
          hold.handlers.onPointerCancel(event);
        },
        onPointerLeave: hold.handlers.onPointerLeave,
        onContextMenu: (event: Parameters<typeof hold.handlers.onContextMenu>[0]) => {
          // A press that asks for a menu is none on the picture. A handle's own menu has answered; text being typed is a field's.
          pressed.current = null;
          if (event.defaultPrevented || typedFieldAt(event.target as Element)) return;
          if (lines) hold.handlers.onContextMenu(event);
          else neverTheBrowsers(event, true);
        },
        onDoubleClick: (event: { target: EventTarget; clientX: number; clientY: number; shiftKey: boolean; altKey: boolean; metaKey: boolean }) => {
          // A finger's double tap is told by the touch view: the browser's own dblclick after it is not a second one.
          if (lastType.current === 'touch' || !empty(event.target)) return;
          props.onPicture?.(geometry.toShares(ownPixels(event)), 'double', { shift: event.shiftKey, alt: event.altKey, meta: event.metaKey });
        },
      }),
    },
    h(
      'div',
      { className: 'pu-frame__well' },
      h('div', { className: 'pu-frame__view', style: zoomed ? { transform: `translate(${t * 100}%, ${u * 100}%) scale(${view.zoom})` } : undefined }, picture),
    ),
    h('div', { className: 'pu-frame__over' }, children),
  );
  return h(
    FrameContext.Provider,
    { value: geometry },
    h(
      'section',
      {
        ref: joinRefs<HTMLElement | null>(root, props.ref),
        className: props.className ? `pu-frame ${props.className}` : 'pu-frame',
        role: 'group',
        'aria-label': label ?? (bare ? title : undefined),
        'aria-labelledby': label || bare ? undefined : titleId,
        'aria-busy': loading || undefined,
        'data-zoomed': zoomed || undefined,
        'data-loading': loading || undefined,
        'data-disabled': off || undefined,
        onKeyDown,
      },
      head,
      well,
      reason ? h('p', { className: 'pu-frame__reason' }, reason) : null,
      foot ? h('div', { className: 'pu-frame__foot' }, foot) : null,
      menuAt.place && lines ? partMenu(lines, menuAt.place, messages.menuOf(label ?? title), box.current, menuAt.close) : null,
    ),
  );
}

/** The frame a control on a picture is drawn in. */
export function Frame(props: FrameProps): JSX.Element {
  return FrameBase(props);
}
