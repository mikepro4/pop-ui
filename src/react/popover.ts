'use client';
// A small surface anchored to its control, holding controls of its own. It opens on a press of its trigger (never on
// hover), moves focus in and gives it back as it closes; Esc closes it unless a control inside used the Esc first;
// ⇥ past its last control closes it and focus goes on from the trigger. Non-modal by default; modal, it holds focus
// and makes the rest of the page inert. Drawn at the end of the body, placed beside its anchor, no arrow.
import {
  cloneElement,
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useId,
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
import { Glyph } from './glyphs.ts';
import { openLayer } from './layers.ts';
import { useMessages } from './messages-provider.ts';
import { anchorElement, joinRefs, useBrowserLayoutEffect, type Align, type Anchor, type Side } from './parts.ts';
import { boxOf, place, pointBox } from './place.ts';
import { Tooltip } from './tooltip.ts';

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
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable]:not([contenteditable="false"])';

/** The controls of an element that ⇥ reaches, in order. */
export function focusables(root: Element): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.closest('[inert]') && !el.hidden);
}

export function Popover(props: PopoverProps): JSX.Element {
  const { label, title, open: given, defaultOpen = false, onOpenChange, trigger, anchor, side = 'bottom', align = 'start', offset = 6, modal = false, initialFocus = 'first', children } = props;
  const messages = useMessages();
  const id = useId();
  const [own, setOwn] = useState(defaultOpen);
  const open = given ?? own;
  const triggerEl = useRef<HTMLElement | null>(null);
  const surface = useRef<HTMLDivElement | null>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  const setOpen = useCallback(
    (next: boolean) => {
      if (given === undefined) setOwn(next);
      onOpenChange?.(next);
    },
    [given, onOpenChange],
  );
  const giveBack = useCallback(() => {
    const to = triggerEl.current ?? returnTo.current;
    if (to && to.isConnected) to.focus({ preventScroll: true });
  }, []);
  const close = useCallback(
    (back: boolean) => {
      setOpen(false);
      if (back) giveBack();
    },
    [setOpen, giveBack],
  );

  // As it opens: remember what had focus, place it, move focus in.
  useBrowserLayoutEffect(() => {
    if (!open) return;
    const el = surface.current;
    if (!el) return;
    const doc = el.ownerDocument;
    const active = doc.activeElement;
    returnTo.current = active instanceof HTMLElement && active !== doc.body ? active : null;
    if (initialFocus === 'none') return;
    const target = initialFocus === 'first' ? (focusables(el)[0] ?? el) : (initialFocus.current ?? el);
    target.focus({ preventScroll: true });
  }, [open]);

  useBrowserLayoutEffect(() => {
    const el = surface.current;
    if (!open || !el) return;
    const at = anchor && !('current' in anchor) ? pointBox(anchor) : (anchorElement(anchor) ?? triggerEl.current);
    if (!at) return;
    const view = el.ownerDocument.defaultView;
    const r = el.getBoundingClientRect();
    const placed = place({
      anchor: 'left' in at ? at : boxOf(at),
      size: { width: r.width, height: r.height },
      view: { width: view?.innerWidth ?? 0, height: view?.innerHeight ?? 0 },
      side,
      align,
      offset,
    });
    el.style.left = `${placed.left}px`;
    el.style.top = `${placed.top}px`;
    el.setAttribute('data-side', placed.side);
    el.setAttribute('data-placed', '');
  });

  useEffect(() => {
    if (!open) return;
    const doc = surface.current?.ownerDocument ?? document;
    return openLayer(doc, {
      modal,
      contains: (node) => Boolean(surface.current?.contains(node) || triggerEl.current?.contains(node)),
      root: () => surface.current,
      onEscape: () => close(true),
      // Modal: Esc or the close button only. Otherwise a press outside closes it and focus stays where it went.
      ...(modal ? {} : { onOutside: () => close(false) }),
    });
  }, [open, modal, close]);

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
      close(true);
    } else if (event.shiftKey && (at === first || at === surface.current)) {
      event.preventDefault();
      close(true);
    }
  };

  const head = title
    ? createElement(
        'div',
        { className: 'pu-popover__head' },
        createElement('span', { className: 'pu-popover__title' }, title),
        createElement(
          Tooltip,
          { label: messages.close, keys: 'Esc', kind: 'label', children: createElement(
            'button',
            { type: 'button', className: 'pu-iconbutton', 'aria-label': messages.close, onClick: () => close(true) },
            createElement(Glyph, { name: 'cross' }),
          ) },
        ),
      )
    : null;

  const surface$ = open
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
  const portal = surface$ && host ? createPortal(surface$, host) : null;

  if (!trigger) return createElement(Fragment, null, portal);
  const theirs = (trigger.props ?? {}) as Record<string, unknown> & { ref?: Ref<HTMLElement> };
  const trigger$ = cloneElement(trigger, {
    ref: joinRefs(triggerEl, theirs.ref),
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
