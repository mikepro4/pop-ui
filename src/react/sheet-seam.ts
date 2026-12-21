'use client';
// A sheet from the foot of the screen, for what a finger opens: the library's tiles from an easing's row or from the
// curve editor. It stands in for the shell's Sheet until that part is in the package, and takes the part of Sheet's
// props the easing parts use (title, label, done, onDone, modal), so the swap is one import. Drawn at the end of the
// body with the scope of the place it was opened from; Esc and a press outside are Done; focus moves in once it is
// shown and goes back as it closes.
import { createElement as h, useEffect, useRef, type JSX, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { followScope } from './float.ts';
import { focusIsIn, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { useLayer } from './layers.ts';
import { useMessages } from './messages-provider.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type SheetSeamProps = {
  open: boolean;
  title: ReactNode;
  label: string;
  /** The head's last button. Default messages.done. */
  done?: string;
  onDone(): void;
  /** The element it was opened from: its theme, density and direction are the sheet's. */
  from: () => Element | null;
  children: ReactNode;
};

export function SheetSeam(props: SheetSeamProps): JSX.Element | null {
  const messages = useMessages();
  const surface = useRef<HTMLDivElement | null>(null);
  const opener = useRef<Opener>({ element: null, around: [] });
  const told = useRef(props);
  told.current = props;

  useLayer(
    props.open,
    {
      holds: (node) => Boolean(surface.current?.contains(node)),
      surface: () => surface.current,
      modal: true,
      escape: () => told.current.onDone(),
      outside: () => told.current.onDone(),
    },
    () => surface.current?.ownerDocument,
  );

  // As it opens: remember what had focus, take the scope it was opened from, then (shown) take focus.
  useBrowserLayoutEffect(() => {
    const el = surface.current;
    if (!props.open || !el) return;
    const had = el.ownerDocument.activeElement;
    opener.current = rememberOpener(had instanceof HTMLElement && had !== el.ownerDocument.body ? had : null);
    const stop = followScope(() => told.current.from(), el);
    el.focus({ preventScroll: true });
    return stop;
  }, [props.open]);
  useEffect(() => {
    const el = surface.current;
    if (!props.open || !el) return;
    const home = el.ownerDocument;
    return () => {
      if (focusIsIn(home, el)) returnFocus(home, opener.current);
    };
  }, [props.open]);

  if (!props.open || typeof document === 'undefined') return null;
  return createPortal(
    h(
      'div',
      { ref: surface, className: 'pu-easesheet', role: 'dialog', 'aria-modal': true, 'aria-label': props.label, tabIndex: -1 },
      h(
        'div',
        { className: 'pu-easesheet__head' },
        h('span', { className: 'pu-easesheet__title' }, props.title),
        h('button', { type: 'button', className: 'pu-easesheet__done', onClick: () => told.current.onDone() }, props.done ?? messages.done),
      ),
      h('div', { className: 'pu-easesheet__body' }, props.children),
    ),
    document.body,
  );
}
