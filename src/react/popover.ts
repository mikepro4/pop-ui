'use client';
// A small surface anchored to its control, holding controls of its own. It opens on a press of its trigger (never on
// hover), moves focus in and gives it back as it closes; Esc closes it unless a control inside used the Esc first;
// ⇥ past its last control closes it and focus goes on from the trigger. Non-modal by default; modal, it holds focus
// and makes the rest of the page inert. Drawn at the end of the body with the scope of the place it was opened from,
// placed beside its anchor with no arrow, and kept beside it, once a frame, while the page scrolls.
//
// Under the touch scope it is a sheet fitted to its content, its title in the sheet's head, modal or not as asked
// (touch-forms.ts, fetched on first use: a desk never loads it); `sheet={false}` keeps it a popover.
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
import { edgesOf, followScope, keepScroll, standBeside, watchSize, watchViewport } from './float.ts';
import { focusables, focusIsIn, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { Glyph } from './glyphs.ts';
import { IconButton } from './icon-button.ts';
import { useLayer } from './layers.ts';
import { useMessages } from './messages-provider.ts';
import { anchorElement, joinRefs, useBrowserLayoutEffect, type Align, type Anchor, type Side } from './parts.ts';
import { pointEdges, type Edges } from './place.ts';
import type { SheetProps } from './sheet.ts';
import { useTouchForms } from './touch-forms-load.ts';

export type PopoverProps = {
  /** Its accessible name (and the sheet's title on a phone). */
  label: string;
  /** A head with this title and a close button. */
  title?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  /** The control that opens it; it gets aria-haspopup="dialog", aria-expanded and aria-controls. */
  trigger?: ReactElement;
  anchor?: Anchor;
  side?: Side;
  align?: Align;
  /** Distance from the anchor. Default 6. */
  offset?: number;
  /** Hold focus inside and make the rest inert. Default false. */
  modal?: boolean;
  /** Where focus goes on opening. Default 'first' (its first control). */
  initialFocus?: RefObject<HTMLElement | null> | 'first' | 'none';
  /** Its form under the touch scope; false keeps it a popover. Default: a sheet fitted to its content (detent fit). */
  sheet?: Omit<SheetProps, 'children'> | false;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

export function Popover(props: PopoverProps): JSX.Element {
  const { label, title, open: given, defaultOpen = false, trigger, anchor, side = 'bottom', align = 'start', offset = 6, modal = false, initialFocus = 'first', children } = props;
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
  const wantSheet = touch && props.sheet !== false;
  // Each opening asks for the phone form again should the last asking have failed, and is drawn as at a desk only
  // for a failure that came after it began; until the form has come, nothing is drawn.
  const openings = useRef({ count: 0, open: false, failures: 0 });
  const forms = useTouchForms(wantSheet, openings.current.count + (open && !openings.current.open ? 1 : 0));
  if (open && !openings.current.open) openings.current = { count: openings.current.count + 1, open: true, failures: forms.failures };
  if (!open) openings.current.open = false;
  const fallback = wantSheet && open && forms.status === 'failed' && forms.failures > openings.current.failures;
  const sheetForms = wantSheet && forms.status === 'ready' ? forms.forms : null;
  const asSheet = wantSheet && !fallback;
  const drawn = open && (!wantSheet || sheetForms !== null || fallback);
  // As a sheet opens (before it moves focus in): what had focus, to give it back.
  const wasOpen = useRef(false);
  if (asSheet && open && !wasOpen.current && typeof document !== 'undefined') {
    const had = triggerEl.current?.ownerDocument.activeElement ?? document.activeElement;
    opener.current = rememberOpener(triggerEl.current ?? (had instanceof HTMLElement && had !== had.ownerDocument.body ? had : null));
    closing.current = null;
  }
  wasOpen.current = open && asSheet;

  const setOpen = useCallback(
    (next: boolean) => {
      if (given === undefined) setOwn(next);
      told.current?.(next);
    },
    [given],
  );
  const doc = (): Document => surface.current?.ownerDocument ?? triggerEl.current?.ownerDocument ?? document;
  const close = (how: 'keys' | 'outside' | 'tab'): void => {
    if (how === 'tab') {
      closing.current = 'returned';
      returnFocus(doc(), opener.current);
    } else if (how === 'outside') closing.current = 'outside';
    setOpen(false);
  };

  // Waiting for the phone form: Esc (or a second press of the trigger) gives up this opening.
  useLayer(open && wantSheet && !drawn, {
    holds: (node) => Boolean(triggerEl.current?.contains(node)),
    surface: () => null,
    escape: () => close('keys'),
  });

  // On the layer stack while open; declared before the focus below, so a modal one leaves the stack (the page is live
  // again) before focus goes back.
  useLayer(
    open && !asSheet,
    {
      modal,
      holds: (node) => Boolean(surface.current?.contains(node) || triggerEl.current?.contains(node)),
      surface: () => surface.current,
      opener: () => triggerEl.current ?? anchorElement(anchor) ?? opener.current.element,
      escape: () => close('keys'),
      // Modal: Esc or the close button only. Otherwise a press outside closes it and focus stays where it went.
      ...(modal ? {} : { outside: () => close('outside') }),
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

  // As it opens, in this order: remember what had focus; take the scope it was opened from (and keep it while open);
  // stand beside its anchor, which shows it (a hidden element cannot take focus); then move focus in.
  useBrowserLayoutEffect(() => {
    if (!open) return;
    const el = surface.current;
    if (!el) return;
    const home = el.ownerDocument;
    const had = home.activeElement;
    opener.current = rememberOpener(triggerEl.current ?? (had instanceof HTMLElement && had !== home.body ? had : null));
    closing.current = null;
    const stop = followScope(scopeFrom, el);
    placeNow();
    if (initialFocus !== 'none') {
      // Its first control: in its body, before the head's close button.
      const body = el.querySelector('.pu-popover__body');
      const target = initialFocus === 'first' ? ((body && focusables(body)[0]) ?? focusables(el)[0] ?? el) : (initialFocus.current ?? el);
      target.focus({ preventScroll: true });
    }
    return stop;
  }, [open, asSheet]);
  // Placed again when the side, the alignment or the distance asked for change while open.
  useBrowserLayoutEffect(() => {
    if (open) placeLatest.current();
  }, [side, align, offset, asSheet]);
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
  // While open it stays beside its anchor, at most once a frame: when anything outside it scrolls, the window changes
  // size, or its own content or its anchor changes size. Its own scroll is not a reason. No listener or observer
  // while closed.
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
    const stopView = watchViewport(view, (event) => {
      if (event.type === 'scroll' && event.target instanceof Node && el.contains(event.target)) return;
      again();
    });
    const stopSize = watchSize([el, anchorElement(anchor) ?? triggerEl.current], again);
    const stopKeep = keepScroll(el);
    return () => {
      stopView();
      stopSize();
      stopKeep();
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
        createElement(IconButton, { icon: createElement(Glyph, { name: 'cross' }), label: messages.close, keys: 'Esc', onClick: () => close('keys') }),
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
          onKeyDown,
        },
        head,
        createElement('div', { className: 'pu-popover__body' }, children),
      )
    : null;
  const host = typeof document === 'undefined' ? null : document.body;
  const portal = asSheet
    ? sheetForms
      ? createElement(sheetForms.PopoverSheet, {
          id,
          open,
          label,
          title,
          modal,
          initialFocus,
          sheet: props.sheet || undefined,
          opener: () => opener.current,
          holds: (node: Node) => Boolean(triggerEl.current?.contains(node)),
          close,
          children,
          ref: props.ref,
        })
      : null
    : surface$ && host
      ? createPortal(surface$, host)
      : null;

  if (!trigger) return createElement(Fragment, null, portal);
  const theirs = (trigger.props ?? {}) as Record<string, unknown> & { ref?: Ref<HTMLElement> };
  const trigger$ = cloneElement(trigger, {
    ref: triggerRef,
    'aria-haspopup': 'dialog',
    'aria-expanded': drawn,
    'aria-controls': drawn ? id : undefined,
    'data-state': drawn ? 'open' : 'closed',
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      const fn = theirs.onClick;
      if (typeof fn === 'function') (fn as (e: unknown) => void)(event);
      if (event.defaultPrevented) return;
      setOpen(!open);
    },
  } as Record<string, unknown>);
  return createElement(Fragment, null, trigger$, portal);
}
