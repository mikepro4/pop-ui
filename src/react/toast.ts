'use client';
// One line that says what just happened and goes by itself, with Undo when it can be taken back: done first, undone if
// wanted, in place of a question before. The Toaster is mounted once, near the root; useToast shows a line in it.
//
// The lines and their time are toast-stack.ts's, where they stand is toast-place.ts's. What is here is how a person
// meets them:
//
//   - It takes nothing from what is being done. No focus as it comes, none from a mouse; a press already on its way when
//     it came, or moved, does nothing on it; a press on it closes no menu and no sheet.
//   - ⌘ Z is the last act's own while its toast shows, once a press, whatever comes of it: no older act goes in its
//     place. It goes on to the application where that act is a step of a history with others over it (the last of them is
//     what the key means), in a field with words of its own, and in a dialog opened since.
//   - F6 goes to the newest line from anywhere and back again. Whatever closes it, the keyboard is where it was before.
//   - A reader hears each line once: a moment after it comes, and again only when it changes or is said anew.
//
// With nothing to show it is one hidden element, and listens to nothing.
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent as ReactFocusEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, InfoIcon, WarningIcon } from '../icons/icons.ts';
import type { IconComponent } from '../icons/icon.ts';
import { Button } from './button.ts';
import { neverTheBrowsers } from './choice.ts';
import { isComposed } from './composed.ts';
import { textUndoOf } from './fields.ts';
import { followScope, scopeAt, watchSize } from './float.ts';
import { focusables, focusIsIn } from './focus.ts';
import { Glyph } from './glyphs.ts';
import { markAnswered, onceLifted, swallowNextClick } from './hold.ts';
import { IconButton } from './icon-button.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { layersIn, OVER_LAYERS, watchLayers } from './layers.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { useOverlaysMessages, type OverlaysMessages } from './overlays-messages.ts';
import { developing, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { guardHeldKey, guardPlace, guardSecondPress, IN_FLIGHT_MS, LIFTED_MS, pressOnce } from './second-press.ts';
import { lessMotion } from './sheet.ts';
import { Spinner } from './spinner.ts';
import { layersSeen, stackUp, standClear } from './toast-place.ts';
import { toastStack, type ToastLine, type Toasts, type ToastStack, type ToastTone } from './toast-stack.ts';
import { TIP_CLEARS, Tooltip } from './tooltip.ts';
import { keepTyped } from './typing.ts';
import { newsOf } from './undo-step.ts';
import { useLongPress } from './use-long-press.ts';
import { usePointerDrag } from './use-pointer-drag.ts';
import { goBack, wayBack, type WayBack } from './way-back.ts';

export type { ToastOptions, Toasts, ToastTone } from './toast-stack.ts';

export type ToasterProps = {
  children?: ReactNode;
  /** Pixels above the window's foot to keep clear (a dock, a tab bar). */
  bottom?: number;
  /** Draft, and may still change. Pixels at the window's end side to keep clear (the right; the left in a right-to-left page):
   *  a panel that is open there. The toasts stand in the middle of what is left. */
  end?: number;
  /** Draft, and may still change. 2: where the toasts have little room (a phone), a title, and the text under it, may each take
   *  a second line before it is cut. Default 1. */
  lines?: 1 | 2;
  /** Names the region. Default messages.overlays.notifications. */
  label?: string;
};

/** How long a closing toast stays drawn (--pu-duration-close). */
const CLOSE_MS = 100;
/** The rest after which a line is read out: a first one, and one that was written over or said again (ms). */
const HEARD_MS = 100;
const AGAIN_MS = 500;
/** A line pulled down this far goes (px). */
const GONE_PX = 20;
/** How long a hold shows a cut line whole (ms). */
const WHOLE_MS = 2400;

const ICONS: Readonly<Partial<Record<ToastTone, IconComponent>>> = { success: CheckIcon, info: InfoIcon, warning: WarningIcon, danger: WarningIcon };

const ToastContext = createContext<Toasts | null>(null);
const NOWHERE: Toasts = { show: () => '', dismiss: () => {} };

/** The toasts of the Toaster this is under: `show` a line, `dismiss` it. The same object for the Toaster's life. */
export function useToast(): Toasts {
  const toasts = useContext(ToastContext);
  if (toasts) return toasts;
  try {
    if (process.env.NODE_ENV === 'production') return NOWHERE;
  } catch {
    return NOWHERE;
  }
  throw new Error('POP UI: useToast has no Toaster over it. Put <Toaster> once near the root, round everything that shows toasts.');
}

/**
 * Where toasts are drawn, and what useToast reads. Mount it once, near the root. Two of them keep two stacks.
 *
 * Its toasts stay in reach over an open Dialog, Sheet or popover, and a press on one closes none of them. A notice that you
 * draw yourself does not: under a modal surface the rest of the page is inert, so a press on it lands on the scrim.
 */
export function Toaster(props: ToasterProps): JSX.Element {
  const { children, bottom = 0, end = 0, lines = 1, label } = props;
  const home = useRef<HTMLSpanElement | null>(null);
  const [{ stack, toasts }] = useState(() => {
    const doc = (): Document => home.current?.ownerDocument ?? document;
    const made = toastStack(
      () => (lessMotion(doc().defaultView) ? 0 : CLOSE_MS),
      () => modalsIn(doc()),
    );
    return { stack: made, toasts: { show: made.show, dismiss: made.dismiss } };
  });
  useEffect(() => stack.run(), [stack]);
  return createElement(
    ToastContext.Provider,
    { value: toasts },
    children,
    createElement('span', { ref: home, hidden: true, 'data-pu-toaster-home': '' }),
    createElement(ToastRegion, { stack, home, bottom, end, most: lines, label }),
  );
}

const modalsIn = (doc: Document): HTMLElement[] => layersIn(doc).flatMap(({ surface, modal }) => (modal ? [surface] : []));

type RegionProps = { stack: ToastStack; home: RefObject<HTMLSpanElement | null>; bottom: number; end: number; most: 1 | 2; label: string | undefined };

function ToastRegion({ stack, home, bottom, end, most, label }: RegionProps): JSX.Element | null {
  const version = useSyncExternalStore(stack.subscribe, stack.version, stack.version);
  const lines = stack.lines();
  const words = useOverlaysMessages();
  const region = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLOListElement | null>(null);
  const drawn = lines.length > 0;

  // ------------------------------------------------------------------------------------------- the keyboard's way
  const way = useRef<WayBack | null>(null);
  /** The line the keyboard is in. */
  const at = useRef<ToastLine | null>(null);
  const elementOf = (line: ToastLine): HTMLElement | null => list.current?.querySelector<HTMLElement>(`[data-key="${line.key}"]`) ?? null;
  const lineAt = (target: EventTarget): ToastLine | null => {
    const key = (target as Element).closest('[data-key]')?.getAttribute('data-key');
    return stack.lines().find((line) => String(line.key) === key) ?? null;
  };

  /** The keyboard goes back to where it was before it came here. */
  const leave = useCallback((): void => {
    const el = region.current;
    if (!el || !at.current) return;
    const doc = el.ownerDocument;
    const back = way.current ?? [];
    way.current = null;
    at.current = null;
    goBack(doc, back);
    const left = doc.activeElement;
    if (left && el.contains(left)) (left as HTMLElement).blur();
  }, []);
  /** To the newest line: its Undo, else its close button. */
  const enter = useCallback((): void => {
    const newest = stack.lines().findLast((line) => line.gone === null);
    const el = newest && elementOf(newest);
    if (el) focusables(el)[0]?.focus({ preventScroll: true });
  }, [stack]);

  const undo = useCallback(
    (line: ToastLine): boolean => {
      const done = stack.press(line);
      if (done && at.current === line) leave();
      return done;
    },
    [stack, leave],
  );

  // A line that closed, or gave way to another, with the keyboard in it.
  useBrowserLayoutEffect(() => {
    const line = at.current;
    const doc = home.current?.ownerDocument;
    if (!line || !doc) return;
    const el = elementOf(line);
    if (line.gone !== null) {
      if (focusIsIn(doc, el)) leave();
      at.current = null;
      stack.hold('keyboard', false);
    } else if (el && focusIsIn(doc, null)) focusables(el)[0]?.focus({ preventScroll: true });
  });

  // ------------------------------------------------------------------------------------ while there is one to see
  useEffect(() => {
    const doc = home.current?.ownerDocument;
    if (!drawn || !doc) return;
    const key = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || isComposed(event)) return;
      const target = (event.target as Node).nodeType === 1 ? (event.target as Element) : null;
      const inside = Boolean(target && region.current?.contains(target));
      // The keyboard is used elsewhere: a pointer left lying on a toast holds it no more.
      if (!inside) stack.hold('pointer', false);
      const take = (): void => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (event.key === 'F6' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        take();
        if (event.repeat) return;
        if (inside) leave();
        else enter();
      } else if (!event.repeat && matchKeys(event, '⌘ Z', keyboardOf(doc)) && textUndoOf(target) !== 'own') {
        const line = stack.undoable();
        const over = modalsIn(doc).at(-1);
        if (!line || (over && !line.under.includes(over)) || newsOf.get(line.options.undo!)?.covered()) return;
        // One press never undoes twice: neither the application's history too, nor another act as the key is held.
        take();
        guardHeldKey(event);
        undo(line);
      }
    };
    const away = (): void => stack.hold('away', doc.visibilityState === 'hidden');
    away();
    doc.addEventListener('keydown', key, true);
    doc.addEventListener('visibilitychange', away);
    return () => {
      doc.removeEventListener('keydown', key, true);
      doc.removeEventListener('visibilitychange', away);
    };
  }, [drawn, stack, undo, enter, leave]);

  // ----------------------------------------------------------------------------------------------- where they stand
  const place = (): void => {
    if (!region.current || !list.current || stack.held()) return;
    stackUp(region.current, list.current, (el) => {
      const line = lineAt(el);
      if (line) line.moved = Date.now();
    });
    if (standClear(region.current, list.current)) stack.moved();
  };
  // A panel that opens or closes beside them moves them all.
  const stood = useRef(end);
  useBrowserLayoutEffect(() => {
    if (stood.current !== end) stack.moved();
    stood.current = end;
  }, [end, stack]);
  useBrowserLayoutEffect(place, [version, bottom, end, most]);
  useBrowserLayoutEffect(() => {
    const el = region.current;
    const view = el?.ownerDocument.defaultView;
    if (!drawn || !el || !view) return;
    const doc = el.ownerDocument;
    let frame = 0;
    let stopSizes = (): void => {};
    const later = (): void => {
      frame ||= view.requestAnimationFrame(() => {
        frame = 0;
        place();
      });
    };
    const layers = (): void => {
      // Over a modal surface and its scrim; under what is opened over that, or from the page (a menu, a list).
      const open = layersIn(doc);
      const over = open.findLast((layer) => layer.modal)?.at ?? -1;
      el.style.zIndex = open.length ? `calc(var(--pu-z-modal) + ${2 * over + 2})` : '';
      stopSizes();
      stopSizes = watchSize(layersSeen(doc), later);
      later();
    };
    layers();
    const stops = [followScope(() => home.current, el), watchLayers(doc, layers), () => stopSizes()];
    const eye = view.visualViewport;
    const heard: [EventTarget | null | undefined, string][] = [[doc, 'focusin'], [view, 'resize'], [eye, 'resize'], [eye, 'scroll']];
    for (const [from, name] of heard) from?.addEventListener(name, later);
    return () => {
      view.cancelAnimationFrame(frame);
      for (const stop of stops) stop();
      for (const [from, name] of heard) from?.removeEventListener(name, later);
    };
  }, [drawn]);

  // -------------------------------------------------------------------------------------------- a pointer on them
  const came = useRef<{ x: number; y: number } | null>(null);
  /** When the press that is on them began; null for none. */
  const pressed = useRef<number | null>(null);
  const lifted = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inFlight = (): boolean => stack.lines().some((line) => Date.now() - line.moved < IN_FLIGHT_MS);
  const pointers = {
    onPointerEnter: (event: ReactPointerEvent): void => {
      came.current = { x: event.clientX, y: event.clientY };
      // One that came under a pointer lying still is not pointed at, until that pointer moves.
      if (event.pointerType !== 'touch' && !inFlight()) stack.hold('pointer', true);
    },
    onPointerMove: (event: ReactPointerEvent): void => {
      const from = came.current;
      if (event.pointerType === 'touch' || (from && from.x === event.clientX && from.y === event.clientY)) return;
      stack.hold('pointer', true);
    },
    onPointerLeave: (): void => stack.hold('pointer', false),
    onPointerDown: (event: ReactPointerEvent<HTMLElement>): void => {
      pressed.current = Date.now();
      clearTimeout(lifted.current);
      stack.hold('press', true);
      onceLifted(event.currentTarget.ownerDocument.defaultView, () => {
        lifted.current = setTimeout(() => {
          pressed.current = null;
          stack.hold('press', false);
        }, LIFTED_MS);
      });
      // A finger held on it is no hold of the ground under it.
      if (event.pointerType !== 'mouse') markAnswered(event.pointerId);
      event.stopPropagation();
    },
    // A press takes the keyboard from nothing, and closes no layer of the application's that listens for one beside it.
    onMouseDown: (event: ReactMouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
    },
    onTouchStart: (event: ReactTouchEvent): void => event.stopPropagation(),
    onClickCapture: (event: ReactMouseEvent): void => {
      const began = pressed.current;
      // A finger's click lands on what is there as it lifts. With no press here it was meant for what stood there before,
      // as it was where its line moved under it or a moment before. (A reader's click names no pointer, nor does a key's.)
      if (began === null ? !(event.nativeEvent as PointerEvent).pointerType : (lineAt(event.target)?.moved ?? 0) <= began - IN_FLIGHT_MS) return;
      event.preventDefault();
      event.stopPropagation();
    },
    // What it stands in on the page is not pressed with it.
    onClick: (event: ReactMouseEvent): void => event.stopPropagation(),
    onContextMenu: (event: ReactMouseEvent<HTMLElement>): void => {
      if (/touch|pen/.test((event.nativeEvent as PointerEvent).pointerType ?? '')) event.preventDefault();
      else neverTheBrowsers(event);
    },
  };

  const keyboard = {
    onFocus: (event: ReactFocusEvent<HTMLElement>): void => {
      if (!at.current) way.current = wayBack(event.relatedTarget as Element | null);
      at.current = lineAt(event.target);
      stack.hold('keyboard', true);
    },
    onBlur: (event: ReactFocusEvent<HTMLElement>): void => {
      const el = event.currentTarget;
      // Within them, or with the window: it is still here.
      if (el.contains(event.relatedTarget as Node | null) || el.contains(el.ownerDocument.activeElement)) return;
      at.current = null;
      way.current = null;
      stack.hold('keyboard', false);
    },
    onKeyDownCapture: (event: ReactKeyboardEvent): void => pressOnce(event),
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>): void => {
      const line = at.current;
      if (event.key === 'Escape' && line) {
        event.preventDefault();
        event.stopPropagation();
        guardHeldKey(event.nativeEvent);
        leave();
        stack.close(line);
      } else if (event.key === 'Tab' && way.current?.length) {
        const stops = focusables(event.currentTarget);
        if (stops[event.shiftKey ? 0 : stops.length - 1] !== event.target) return;
        event.preventDefault();
        leave();
      }
    },
  };

  if (!drawn || typeof document === 'undefined') return null;
  const undoable = stack.undoable();
  return createPortal(
    createElement(
      'div',
      {
        ref: region,
        className: 'pu-toasts',
        role: 'region',
        'aria-label': label ?? words.notifications,
        // Said by the lines themselves; written here so that a modal surface, which makes the page inert, leaves it live.
        'aria-live': 'off',
        'aria-keyshortcuts': 'F6',
        [OVER_LAYERS]: '',
        tabIndex: -1,
        'data-lines': most === 2 ? 2 : undefined,
        style: { '--pu-toast-foot': `${bottom}px`, ...(end ? { '--pu-toast-end': `${end}px` } : {}) },
        ...scopeAt(home.current),
        ...pointers,
        ...keyboard,
      },
      createElement(
        'ol',
        { ref: list, className: 'pu-toasts__list', role: 'list', style: { '--pu-toasts': lines.filter((line) => line.gone === null).length } },
        lines.map((line) => createElement(ToastItem, { key: line.key, line, said: line.said, place: line.place, closed: line.gone !== null, late: line.late, keyed: line === undoable, words, stack, undo, leave })),
      ),
    ),
    home.current?.ownerDocument.body ?? document.body,
  ) as unknown as JSX.Element;
}

type ItemProps = {
  line: ToastLine;
  said: number;
  place: number;
  closed: boolean;
  /** Its time ran out, and it is on its way out: a press still finds it. */
  late: boolean;
  /** Its act is the last one: ⌘ Z is its Undo. */
  keyed: boolean;
  words: OverlaysMessages;
  stack: ToastStack;
  undo(line: ToastLine): boolean;
  leave(): void;
};

function ToastItem({ line, said, place, closed, late, keyed, words, stack, undo, leave }: ItemProps): JSX.Element {
  const { options, answer } = line;
  const back = options.undo && answer !== 'never';
  const action = options.undo ? undefined : options.action;
  const waits = answer === 'waited';
  const byKey = keyed && answer === null;
  // Its undo undid nothing: why, in its place.
  const why = answer === 'later' ? words.undoLater : answer === 'never' ? words.notUndone : undefined;
  const { title, tone = 'neutral', loading = false } = why === undefined ? options : { title: why, tone: 'warning' as const };
  const more = (why === undefined && options.text) || undefined;
  const id = `${useId()}-line`;
  const platform = useKeyPlatform();
  const item = useRef<HTMLLIElement | null>(null);
  const text = useRef<HTMLSpanElement | null>(null);
  if (options.undo && options.action && developing()) warnOnce(`a toast has one thing to press: "${options.title}" has an undo and an action, and shows its Undo alone.`);

  // Said once it has stood for a moment, so that a reader has met the line before its words come into it, and a rush of
  // lines is heard as the few that stay.
  const now = `${said} ${title}${more ?? ''}`;
  const [heard, setHeard] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setHeard(now), said > 1 ? AGAIN_MS : HEARD_MS);
    return () => clearTimeout(timer);
  }, [now]);

  // A line longer than its room is cut: resting on it, or a finger held on it, shows it whole.
  const [cut, setCut] = useState(false);
  const [whole, setWhole] = useState(false);
  const look = (): boolean => {
    const short = [text.current, ...(text.current?.children ?? [])].some((el) => el && (el.scrollWidth > el.clientWidth || (el !== text.current && el.scrollHeight > el.clientHeight + 1)));
    setCut(short);
    return short;
  };
  // On a line that is whole the hold is let go by: it would tick, and show nothing.
  const hold = useLongPress(() => setWhole(true), { accept: look });
  useEffect(() => {
    if (!whole) return;
    const timer = setTimeout(() => setWhole(false), WHOLE_MS);
    return () => clearTimeout(timer);
  }, [whole]);

  // Under a finger a swipe down puts it away.
  const pointer = useRef(0);
  const pull = (px: number): void => item.current?.style.setProperty('--pu-toast-pull', `${px}px`);
  const drag = usePointerDrag<HTMLLIElement>({
    axis: 'y',
    onStart: (point) => {
      if (point.pointerType === 'mouse') return false;
      const view = item.current?.ownerDocument.defaultView;
      if (view) swallowNextClick(view, pointer.current);
      return true;
    },
    onMove: (point) => pull(Math.max(0, point.dy)),
    onEnd: (point, moved) => {
      if (!moved) return;
      if (point.dy < GONE_PX) pull(0);
      else shut();
    },
    onCancel: () => pull(0),
  });
  const itemRef = useCallback(
    (el: HTMLLIElement | null) => {
      item.current = el;
      return drag.ref(el);
    },
    [drag.ref],
  );

  // Its time ran out as a press was on its way to it: once it has gone, that press is not one on what stood under it (the
  // scrim of a dialog, which would close).
  useBrowserLayoutEffect(() => {
    const el = item.current;
    return () => {
      if (el && line.late) guardPlace(el, false, IN_FLIGHT_MS);
    };
  }, [line]);

  const shut = (event?: ReactMouseEvent): void => {
    if (event) guardSecondPress(event.nativeEvent);
    if (item.current?.contains(item.current.ownerDocument.activeElement)) leave();
    stack.close(line);
  };
  const act = (event: ReactMouseEvent): void => {
    guardSecondPress(event.nativeEvent);
    // A text being typed on the page has the keyboard still, and is kept by this press as by any other there: before an
    // action hears of it, but after an Undo, for kept first it would stand over the very act. Not later either: what it is
    // typed in may go, or be another's, with what is undone. An Undo that undid nothing leaves the typing as it is.
    const page = event.currentTarget.ownerDocument.body;
    if (action) keepTyped(page);
    undo(line);
    if (line.answer === null || line.answer === 'waited') keepTyped(page);
  };

  const Icon = ICONS[tone];
  const alert = tone === 'danger';
  return createElement(
    'li',
    {
      ref: itemRef,
      className: 'pu-toast',
      'data-key': line.key,
      'data-tone': tone,
      'data-state': closed ? 'closed' : 'open',
      'data-loading': loading || undefined,
      'data-text': more === undefined ? undefined : '',
      [TIP_CLEARS]: '',
      'data-late': late || undefined,
      inert: (closed && !late) || undefined,
      style: { '--pu-toast-place': place },
      onPointerDown: (event: ReactPointerEvent): void => {
        pointer.current = event.pointerId;
        stack.caught(line);
      },
    },
    loading ? createElement(Spinner, { size: 'md' }) : Icon ? createElement('span', { className: 'pu-toast__icon', 'aria-hidden': true }, createElement(Icon)) : null,
    createElement(
      Tooltip,
      {
        label: title,
        ...(more === undefined ? {} : { more }),
        kind: 'label',
        ...(cut ? (whole ? { open: true } : {}) : { open: false }),
        children: createElement(
          'span',
          {
            // Another kind of saying is another element: a reader knows it by the role it came with.
            key: alert ? 'alert' : 'status',
            ref: text,
            id,
            className: 'pu-toast__line',
            role: alert ? 'alert' : 'status',
            'aria-atomic': true,
            dir: 'auto',
            onPointerEnter: () => void look(),
            ...hold.handlers,
            onContextMenu: undefined,
          },
          createElement('span', { 'aria-hidden': heard === now ? undefined : true }, title),
          more === undefined ? null : createElement('span', { className: 'pu-toast__text', dir: 'auto', 'aria-hidden': heard === now ? undefined : true }, more),
        ),
      },
    ),
    back
      ? createElement(Tooltip, {
          label: words.undo,
          kind: 'label',
          ...(byKey ? {} : { open: false }),
          keys: '⌘ Z',
          children: createElement(Button, { tone: 'quiet', className: 'pu-toast__act', loading: waits, 'aria-describedby': id, 'aria-keyshortcuts': byKey ? ariaKeys('⌘ Z', platform) : undefined, onClick: act, children: words.undo }),
        })
      : action
        ? createElement(Button, { tone: 'quiet', className: 'pu-toast__act', 'aria-describedby': id, onClick: act, children: action.label })
        : null,
    createElement(IconButton, { icon: createElement(Glyph, { name: 'cross' }), label: words.dismiss, keys: 'Esc', 'aria-describedby': id, onClick: shut }),
  );
}
