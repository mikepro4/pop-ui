'use client';
// A control's name, its key and, when wanted, one sentence of what it does: shown after the pointer rests on the
// control, at once on focus from the keyboard, never on a touch. It wraps its one child and adds handlers and aria
// to it (no element of its own round the child), and draws itself at the end of the body, placed beside the child on
// the side asked for or the one that fits. It takes no press.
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
  type FocusEvent as ReactFocusEvent,
  type JSX,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { keyTiles, useKeyPlatform } from './key-hint.ts';
import { openLayer } from './layers.ts';
import { joinRefs, useBrowserLayoutEffect, type Align, type Side } from './parts.ts';
import { boxOf, place } from './place.ts';

export type TooltipProps = {
  /** The control's name: one or two words. */
  label: string;
  /** As the key table writes them: "⇧ ⌘ Z". Shown as the platform writes them. */
  keys?: string;
  /** One sentence of what it does. */
  more?: string;
  side?: Side;
  align?: Align;
  /** The rest before it shows, in ms. Default 350. */
  delay?: number;
  /** label: it repeats the control's own name (an icon button), so it is not read twice. description (the default):
   *  joined to the control by aria-describedby while it shows. */
  kind?: 'label' | 'description';
  disabled?: boolean;
  /** Shown whatever the pointer does (an icon button's name after a long press), or never when false. */
  open?: boolean;
  /** The one element it belongs to; it must take a ref and pass its props on. */
  children: ReactElement;
};

/** How long after one tooltip closes the next opens without waiting. */
const WARM_MS = 400;
let showing = 0;
let lastClosed = -Infinity;

const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** The key tiles a tooltip or a menu line shows. */
export function KeyTiles(props: { keys: string; className: string }): JSX.Element {
  const platform = useKeyPlatform();
  return createElement(
    'span',
    { className: props.className, 'aria-hidden': true },
    keyTiles(props.keys, platform).map((tile, index) => createElement('kbd', { key: index, className: 'pu-key-tile' }, tile)),
  );
}

export function Tooltip(props: TooltipProps): JSX.Element {
  const { label, keys, more, side = 'top', align = 'center', delay = 350, kind = 'description', disabled = false, open, children } = props;
  const id = useId();
  const [hovered, setHovered] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = !disabled && open !== false && (open === true || hovered);

  const stopTimer = (): void => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const hide = useCallback(() => {
    stopTimer();
    setHovered(false);
  }, []);
  const show = (at: 'now' | 'later'): void => {
    if (disabled) return;
    stopTimer();
    if (at === 'now' || showing > 0 || now() - lastClosed < WARM_MS) setHovered(true);
    else timer.current = setTimeout(() => setHovered(true), delay);
  };

  useEffect(() => stopTimer, []);
  useEffect(() => {
    if (disabled) hide();
  }, [disabled, hide]);

  // While it shows: counted for the warm passage, the top layer for Esc, closed by a scroll or a resize.
  useEffect(() => {
    if (!shown) return;
    showing += 1;
    const doc = trigger.current?.ownerDocument ?? document;
    const view = doc.defaultView;
    const close = openLayer(doc, {
      contains: (node) => Boolean(trigger.current?.contains(node) || box.current?.contains(node)),
      root: () => box.current,
      onEscape: () => hide(),
      onOutside: () => hide(),
    });
    const away = (): void => hide();
    view?.addEventListener('scroll', away, true);
    view?.addEventListener('resize', away);
    return () => {
      showing -= 1;
      lastClosed = now();
      close();
      view?.removeEventListener('scroll', away, true);
      view?.removeEventListener('resize', away);
    };
  }, [shown, hide]);

  // Placed once its size is known, written to the element (no render of its own).
  useBrowserLayoutEffect(() => {
    const el = box.current;
    const at = trigger.current;
    if (!shown || !el || !at) return;
    const view = el.ownerDocument.defaultView;
    const r = el.getBoundingClientRect();
    const placed = place({
      anchor: boxOf(at),
      size: { width: r.width, height: r.height },
      view: { width: view?.innerWidth ?? 0, height: view?.innerHeight ?? 0 },
      side,
      align,
      offset: 8,
    });
    el.style.left = `${placed.left}px`;
    el.style.top = `${placed.top}px`;
    el.setAttribute('data-side', placed.side);
    el.setAttribute('data-placed', '');
  });

  const childProps = (children.props ?? {}) as Record<string, unknown> & { ref?: Ref<HTMLElement> };
  const triggerRef = useMemo(() => joinRefs(trigger, childProps.ref), [childProps.ref]);
  const call = (name: string, event: unknown): void => {
    const own = childProps[name];
    if (typeof own === 'function') (own as (e: unknown) => void)(event);
  };
  const describedBy = [childProps['aria-describedby'], shown && kind === 'description' ? id : undefined].filter(Boolean).join(' ') || undefined;

  const trigger$ = cloneElement(children, {
    ref: triggerRef,
    'aria-describedby': describedBy,
    onPointerEnter: (event: ReactPointerEvent<HTMLElement>) => {
      call('onPointerEnter', event);
      if (event.pointerType !== 'touch') show('later');
    },
    onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => {
      call('onPointerLeave', event);
      hide();
    },
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      call('onPointerDown', event);
      hide();
    },
    onFocus: (event: ReactFocusEvent<HTMLElement>) => {
      call('onFocus', event);
      let byKeys = false;
      try {
        byKeys = event.currentTarget.matches(':focus-visible');
      } catch {
        byKeys = false;
      }
      if (byKeys) show('now');
    },
    onBlur: (event: ReactFocusEvent<HTMLElement>) => {
      call('onBlur', event);
      hide();
    },
  } as Record<string, unknown>);

  if (!shown || typeof document === 'undefined') return trigger$;
  const tip = createElement(
    'div',
    {
      ref: box,
      id,
      role: 'tooltip',
      className: 'pu-tooltip',
      'aria-hidden': kind === 'label' ? true : undefined,
      'data-side': side,
    },
    createElement(
      'span',
      { className: 'pu-tooltip__line' },
      createElement('span', { className: 'pu-tooltip__name' }, label),
      keys ? createElement(KeyTiles, { keys, className: 'pu-tooltip__keys' }) : null,
    ),
    more ? createElement('span', { className: 'pu-tooltip__more' }, more) : null,
  );
  const host = trigger.current?.ownerDocument.body ?? document.body;
  return createElement(Fragment, null, trigger$, createPortal(tip, host));
}
