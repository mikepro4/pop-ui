'use client';
// A small surface anchored to its control, holding controls of its own. It opens on a press of its trigger (never on
// hover), moves focus in and gives it back as it closes; Esc closes it unless a control inside used the Esc first;
// ⇥ past its last control closes it and focus goes on from the trigger. Non-modal by default; modal, it holds focus
// and makes the rest of the page inert. Drawn at the end of the body with the scope of the place it was opened from,
// placed beside its anchor with no arrow, and kept beside it while a scroll moves that.
//
// Under the touch scope it is a sheet fitted to its content, its title in the sheet's head, modal or not as asked
// (PopoverSheet, at the end of this file); `sheet={false}` keeps it a popover.
import {
  cloneElement,
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { useTouchScope } from './density.ts';
import { edgesOf, followScope, keepScroll, revealIn, standBeside, watchPlace, watchSize } from './float.ts';
import { focusables, focusIsIn, hadKeyboard, leaveFocus, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { Glyph } from './glyphs.ts';
import { IconButton } from './icon-button.ts';
import { keepFocusIn } from './keep-focus.ts';
import { endKey, ESC_WITH_PREVIEW, useLayer } from './layers.ts';
import { Leaving } from './leaving.ts';
import { useMessages } from './messages-provider.ts';
import { anchorElement, joinRefs, setRefs, useBrowserLayoutEffect, type Align, type Anchor, type Side } from './parts.ts';
import { pointEdges, type Edges } from './place.ts';
import { RowContext } from './row-context.ts';
import { Sheet, SheetSteerContext, type Detent, type SheetProps, type SheetSteer } from './sheet.ts';

/** How it was closed: by Esc, by its button (or as its sheet was put away), by a press outside it, by ⇥ past its last
 *  control. */
type Closed = 'escape' | 'button' | 'outside' | 'tab';

export type PopoverProps = {
  /** Its accessible name (and the sheet's title on a phone). */
  label: string;
  /** A head with this title and a close button. */
  title?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  /** To be opened, or closed, and then `how` that was asked. */
  onOpenChange?(open: boolean, how?: Closed): void;
  /** The control that opens it; it gets aria-haspopup="dialog", aria-expanded and aria-controls. */
  trigger?: ReactElement;
  anchor?: Anchor;
  side?: Side;
  align?: Align;
  /** Distance from the anchor. Default 6. */
  offset?: number;
  /** How wide it is. Left out, as its content asks up to 320 px. `'content'`: as its content asks, however much. A number:
   *  so many pixels, for what takes the width it is given and asks for none (a `StaggerPad` has its two columns from 540).
   *  Never wider than the window less 16; the sheet it is under a finger is as wide as every sheet. */
  width?: number | 'content';
  /** Hold focus inside and make the rest inert. Default false. */
  modal?: boolean;
  /** Where focus goes on opening. Default 'first' (its first control). */
  initialFocus?: RefObject<HTMLElement | null> | 'first' | 'none';
  /** Its form under the touch scope; false keeps it a popover. Default: a sheet fitted to its content (detent fit). */
  sheet?: Omit<SheetProps, 'children'> | false;
  /** Not modal, a press outside leaves it open and is a press as any other where it lands: what is changed in it is seen on
   *  the picture, which goes on being touched. Its button, its grabber, Back, Esc and ⇥ past its last control close it.
   *  `'sheet'`: only as the sheet it is under a finger. Default false: a press outside is the one that closes it, and
   *  does nothing more in a `LibraryBrowser` it was opened from, so say `stays` where you keep it open. */
  stays?: boolean | 'sheet';
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

export function Popover(props: PopoverProps): JSX.Element {
  const { label, title, open: given, defaultOpen = false, trigger, anchor, side = 'bottom', align = 'start', offset = 6, modal = false, initialFocus = 'first', width, children } = props;
  const messages = useMessages();
  const id = useId();
  const [own, setOwn] = useState(defaultOpen);
  const open = given ?? own;
  const triggerEl = useRef<HTMLElement | null>(null);
  const surface = useRef<HTMLDivElement | null>(null);
  const opener = useRef<Opener>({ element: null, around: [] });
  // How it is closing: a press outside leaves focus where the press put it; ⇥ has already given it back.
  const closing = useRef<'outside' | 'returned' | null>(null);
  // One ref callback for the trigger's life, so React does not let go of the element as the popover closes.
  const theirRef = (trigger?.props as { ref?: Ref<HTMLElement> } | undefined)?.ref;
  const triggerRef = useMemo(() => joinRefs(triggerEl, theirRef), [theirRef]);
  const told = useRef(props.onOpenChange);
  told.current = props.onOpenChange;
  // Under the touch scope, read where it was opened from (a point names its element).
  const touch = useTouchScope(() => triggerEl.current ?? anchorElement(anchor) ?? (anchor && !('current' in anchor) ? (anchor.from ?? null) : null));
  const asSheet = touch && props.sheet !== false;
  // As a sheet opens (before it moves focus in): what had focus, to give it back.
  const wasOpen = useRef(false);
  if (asSheet && open && !wasOpen.current && typeof document !== 'undefined') {
    opener.current = rememberOpener(triggerEl.current ?? hadKeyboard(document));
    closing.current = null;
  }
  wasOpen.current = open && asSheet;

  const setOpen = useCallback(
    (next: boolean, how?: Closed) => {
      if (given === undefined) setOwn(next);
      told.current?.(next, how);
    },
    [given],
  );
  const doc = (): Document => surface.current?.ownerDocument ?? triggerEl.current?.ownerDocument ?? document;
  const close = (how: Closed): void => {
    if (how === 'tab') {
      closing.current = 'returned';
      returnFocus(doc(), opener.current);
    } else if (how === 'outside') {
      closing.current = 'outside';
      // For as long as the press is heard: closed later by its owner, it gives back a keyboard the press has left in it.
      setTimeout(() => {
        closing.current = null;
      }, 0);
      leaveFocus(surface.current);
    }
    setOpen(false, how);
  };

  // On the layer stack while open; declared before the focus below, so a modal one leaves the stack (the page is live
  // again) before focus goes back.
  useLayer(
    open && !asSheet,
    {
      modal,
      holds: (node) => Boolean(surface.current?.contains(node) || triggerEl.current?.contains(node)),
      surface: () => surface.current,
      opener: () => triggerEl.current ?? anchorElement(anchor) ?? opener.current.element,
      escape: () => close('escape'),
      // Modal: Esc or the close button only, and a press outside leaves it and the focus as they are (keepFocusIn). Otherwise a
      // press outside closes it, unless it stays, and focus stays where it went.
      ...(modal || props.stays === true ? {} : { outside: () => close('outside') }),
    },
    doc,
  );

  const anchorEdges = (): Edges | null => {
    if (anchor && !('current' in anchor)) return pointEdges(anchor);
    const el = anchorElement(anchor) ?? triggerEl.current;
    return el ? edgesOf(el) : null;
  };
  const scopeFrom = (): Element | null => {
    if (anchor && !('current' in anchor)) return anchor.from ?? opener.current.element ?? triggerEl.current;
    return anchorElement(anchor) ?? triggerEl.current;
  };
  const placeNow = (): void => {
    const el = surface.current;
    const at = anchorEdges();
    if (!el || !at) return;
    // Taller than its room, it is held to it and scrolls: it never covers its anchor.
    standBeside(el, at, { side, align, gap: offset }, true);
  };
  const placeLatest = useRef(placeNow);
  placeLatest.current = placeNow;
  const fromLatest = useRef(scopeFrom);
  fromLatest.current = scopeFrom;

  // Placed again when the side, the alignment or the distance asked for change while open. It stands before the next one: drawn open
  // from the start, both run, and a placement lets the held height go, which takes the body back to its top.
  useBrowserLayoutEffect(() => {
    if (open) placeLatest.current();
  }, [side, align, offset, asSheet]);
  // As it opens, in this order: remember what had focus; take the scope it was opened from (and keep it while open);
  // stand beside its anchor, which shows it (a hidden element cannot take focus); then move focus in.
  useBrowserLayoutEffect(() => {
    if (!open) return;
    const el = surface.current;
    if (!el) return;
    const home = el.ownerDocument;
    opener.current = rememberOpener(triggerEl.current ?? hadKeyboard(home));
    closing.current = null;
    const stop = followScope(scopeFrom, el);
    // From here on, so that what is brought into sight under this is heard as well.
    const stopKeep = keepScroll(el);
    placeNow();
    if (initialFocus !== 'none') {
      // Its first control: in its body, before the head's close button.
      const body = el.querySelector('.pu-popover__body');
      const target = initialFocus === 'first' ? ((body && focusables(body)[0]) ?? focusables(el)[0] ?? el) : (initialFocus.current ?? el);
      target.focus({ preventScroll: true });
      // Held to its room, it may open with that control below its fold.
      if (body instanceof HTMLElement && body.contains(target)) revealIn(body, target);
    }
    return () => {
      stop();
      stopKeep();
    };
  }, [open, asSheet]);
  // Modal, it has no scrim that a press beside it could land on.
  useBrowserLayoutEffect(() => (open && modal && surface.current ? keepFocusIn(surface.current) : undefined), [open, modal, asSheet]);
  // As it closes by any way but a press outside, focus that was in it (or was lost with it) goes back to what opened
  // it. After the commit, once the surface (and an opener closed with it) has left the page, and after a modal layer
  // has made the page live again.
  useEffect(() => {
    const el = surface.current;
    if (!open || !el) return;
    const home = el.ownerDocument;
    return () => {
      if (closing.current === null && focusIsIn(home, el)) returnFocus(home, opener.current);
    };
  }, [open, asSheet]);
  // While open it stays beside its anchor. As a scroll moves that, or the window changes size, it is placed at once: a
  // menu open on something in it is asked next, and sees that it moved. When its own content or its anchor changes size,
  // in the next frame. No listener or observer while closed.
  useEffect(() => {
    const el = surface.current;
    if (!open || !el) return;
    const view = doc().defaultView;
    let frame = 0;
    const again = (): void => {
      if (frame || !view) return;
      frame = view.requestAnimationFrame(() => {
        frame = 0;
        placeLatest.current();
      });
    };
    const stopView = watchPlace(view, { at: () => fromLatest.current(), own: (scrolled) => el.contains(scrolled), gone: () => placeLatest.current() });
    const stopSize = watchSize([el, anchorElement(anchor) ?? triggerEl.current], again);
    return () => {
      stopView();
      stopSize();
      if (frame) view?.cancelAnimationFrame(frame);
    };
  }, [open, asSheet]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Tab' || !surface.current) return;
    const list = focusables(surface.current);
    const first = list[0];
    const last = list[list.length - 1];
    const at = surface.current.ownerDocument.activeElement;
    if (modal) {
      // Held inside.
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (!event.shiftKey && (at === last || at === surface.current)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && (at === first || at === surface.current)) {
        event.preventDefault();
        last.focus();
      }
      return;
    }
    if (!event.shiftKey && (at === last || !last)) {
      // Past the last: closed, and ⇥ goes on from the trigger.
      close('tab');
    } else if (event.shiftKey && (at === first || at === surface.current)) {
      event.preventDefault();
      close('tab');
    }
  };

  const head = title
    ? createElement(
        'div',
        { className: 'pu-popover__head' },
        createElement('span', { className: 'pu-popover__title' }, title),
        createElement(IconButton, { icon: createElement(Glyph, { name: 'cross' }), label: messages.close, keys: 'Esc', onClick: () => close('button') }),
      )
    : null;

  const surface$ = open && !asSheet
    ? createElement(
        'div',
        {
          ref: joinRefs<HTMLDivElement | null>(surface, props.ref),
          id,
          role: 'dialog',
          tabIndex: -1,
          className: 'pu-popover',
          'aria-label': label,
          'aria-modal': modal || undefined,
          'data-state': 'open',
          'data-modal': modal || undefined,
          'data-pu-popover': '',
          ...(width === undefined ? {} : { style: { ...(width === 'content' ? {} : { width }), maxWidth: 'calc(100vw - 16px)' } }),
          onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => {
            onKeyDown(event);
            if (modal) endKey(event);
          },
        },
        head,
        // A control inside it is not the control of the row it was opened from. One Esc gives back a
        // picture tried in it and closes it.
        createElement('div', { className: 'pu-popover__body', [ESC_WITH_PREVIEW]: '' }, createElement(RowContext.Provider, { value: null }, children)),
      )
    : null;
  const host = typeof document === 'undefined' ? null : document.body;
  const portal = asSheet
    ? createElement(PopoverSheet, {
        id,
        open,
        label,
        title,
        modal,
        stays: props.stays,
        initialFocus,
        sheet: props.sheet || undefined,
        opener: () => opener.current,
        holds: (node: Node) => Boolean(triggerEl.current?.contains(node)),
        close,
        children,
        ref: props.ref,
      })
    : surface$ && host
      ? createPortal(createElement(Fragment, null, createElement(Leaving, { surface }), surface$), host)
      : null;

  if (!trigger) return createElement(Fragment, null, portal);
  const theirs = (trigger.props ?? {}) as Record<string, unknown> & { ref?: Ref<HTMLElement> };
  const trigger$ = cloneElement(trigger, {
    ref: triggerRef,
    'aria-haspopup': 'dialog',
    'aria-expanded': open,
    'aria-controls': open ? id : undefined,
    'data-state': open ? 'open' : 'closed',
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      const fn = theirs.onClick;
      if (typeof fn === 'function') (fn as (e: unknown) => void)(event);
      if (event.defaultPrevented) return;
      setOpen(!open);
    },
  } as Record<string, unknown>);
  return createElement(Fragment, null, trigger$, portal);
}

// ------------------------------------------------------------------------------------------------ the popover's sheet
// The popover's form under the touch scope: a sheet fitted to its content, its title in the sheet's head, modal or not
// as the popover is; focus lands as the popover's rules say, but opening never raises the phone's keyboard by itself.

type PopoverSheetProps = {
  /** The id the trigger's aria-controls names: given to the sheet. */
  id: string;
  open: boolean;
  label: string;
  title?: ReactNode;
  modal: boolean;
  stays: PopoverProps['stays'];
  initialFocus: RefObject<HTMLElement | null> | 'first' | 'none';
  sheet: Omit<SheetProps, 'children'> | undefined;
  /** What focus goes back to. */
  opener(): Opener;
  /** Besides the sheet, what a press may land on without closing it (the trigger). */
  holds(node: Node): boolean;
  /** Closed by the sheet's ways ('button'), by a press outside a sheet that is not modal, or by ⇥ past its last control. */
  close(how: Closed): void;
  children: ReactNode;
  ref?: Ref<HTMLDivElement> | undefined;
};

/** Fields that raise a phone's keyboard when they take focus. */
const TYPED = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);
function raisesKeyboard(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  if (view && el instanceof view.HTMLTextAreaElement) return !el.readOnly;
  if (view && el instanceof view.HTMLInputElement) return TYPED.has(el.type) && !el.readOnly;
  return (el as HTMLElement).isContentEditable === true;
}

/** The popover's phone form: a sheet fitted to its content, modal or not as the popover is. */
function PopoverSheet(props: PopoverSheetProps): JSX.Element {
  const { open, label, title, modal, sheet = {} } = props;
  const latest = useRef(props);
  latest.current = props;
  const allowed = sheet.detents ?? ['fit'];
  const first: Detent = sheet.defaultDetent && sheet.defaultDetent !== 'closed' ? sheet.defaultDetent : allowed.includes('fit') ? 'fit' : (allowed[0] ?? 'fit');
  const [at, setAt] = useState<Detent>(first);
  // A press outside puts focus where it lands: closing gives nothing back. Forgotten once the press has been heard (its
  // owner may close it later, with the focus in it still), and when it opens again.
  const pressedOutside = useRef(false);
  const sheetEl = useRef<HTMLDivElement | null>(null);
  useBrowserLayoutEffect(() => {
    if (open) pressedOutside.current = false;
  }, [open]);

  const steer = useMemo<SheetSteer>(
    () => ({
      land: (el) => {
        const p = latest.current;
        const head = el.querySelector<HTMLElement>('.pu-sheet__title');
        if (p.initialFocus === 'none') return p.modal ? head : null;
        // Given by the consumer: taken as it is, a field too.
        if (p.initialFocus !== 'first') {
          const given = p.initialFocus.current;
          const body = el.querySelector<HTMLElement>('.pu-sheet__body');
          if (given && body?.contains(given)) revealIn(body, given);
          return given ?? head ?? el;
        }
        // Its first control, unless that would raise the keyboard: then the title, and the field is one ⇥ away.
        const control = focusables(el.querySelector('.pu-sheet__body') ?? el)[0];
        if (control && !raisesKeyboard(control)) return control;
        return head ?? el;
      },
      giveBack: () => (pressedOutside.current ? null : latest.current.opener()),
      holds: (node) => latest.current.holds(node),
      ...(props.stays
        ? { takesBack: true }
        : {
            outside: () => {
              pressedOutside.current = true;
              setTimeout(() => {
                pressedOutside.current = false;
              }, 0);
              leaveFocus(sheetEl.current);
              latest.current.close('outside');
            },
          }),
    }),
    [props.stays],
  );

  const theirRef = props.ref;
  const named = useCallback(
    (el: HTMLDivElement | null) => {
      if (el && el.id !== props.id) el.id = props.id;
      return setRefs(el, sheetEl, theirRef);
    },
    [props.id, theirRef],
  );

  // Not modal, ⇥ past its last control closes it and focus goes on from what opened it, as the popover's does.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (modal || event.key !== 'Tab' || event.shiftKey) return;
    const surface = event.currentTarget.closest('.pu-sheet');
    const list = surface ? focusables(surface) : [];
    if (list[list.length - 1] === event.currentTarget.ownerDocument.activeElement) latest.current.close('tab');
  };

  const { detent: _detent, defaultDetent: _default, onDetent, ...rest } = sheet;
  return createElement(
    SheetSteerContext.Provider,
    { value: steer },
    createElement(Sheet, {
      closable: true,
      side: 'auto',
      detents: allowed,
      title: title ?? label,
      label,
      ...rest,
      modal,
      ref: named,
      detent: open ? at : 'closed',
      onDetent: (d) => {
        onDetent?.(d);
        if (d === 'closed') latest.current.close('button');
        else setAt(d);
      },
      children: createElement('div', { className: 'pu-popover-sheet', 'data-pu-popover': '', 'data-sheet': '', onKeyDown }, props.children),
    }),
  );
}
