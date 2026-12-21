'use client';
// A press of one icon in a square: always named, its tooltip says the name and the key; pressed for a toggle, chosen
// for the tool in hand, the key colour for something keyed in time, danger for a delete. The square's side comes
// from the place (--pu-iconbutton: 24 in a panel's head, 28 in a bar, 44 under a finger), never a size prop.
import {
  createElement,
  Fragment,
  useId,
  useRef,
  useState,
  useEffect,
  type ButtonHTMLAttributes,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from 'react';
import { describe, keepPressKeys, Spinner } from './button.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { cx, drawIcon, joinRefs, renderPart, type IconLike, type RenderProp, type Side } from './parts.ts';
import { Tooltip } from './tooltip.ts';
import { useLongPress } from './use-long-press.ts';

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'disabled' | 'aria-label'> & {
  icon: IconLike;
  /** Its name: the accessible name and the tooltip's first words. Required. */
  label: string;
  /** As the key table writes it: "⇧ ⌘ Z". */
  keys?: string;
  /** One sentence in the tooltip. */
  more?: string;
  /** The tooltip's side. Default top. */
  side?: Side;
  /** A toggle: aria-pressed. */
  pressed?: boolean;
  /** plain (default), chosen (the tool in hand), key (keyed in time), danger. */
  tone?: 'plain' | 'chosen' | 'key' | 'danger';
  loading?: boolean;
  /** true, or the reason as words (then focusable, aria-disabled, the reason in its tooltip). */
  disabled?: boolean | string;
  /** Its own right-click menu; left out, its surface's answers. */
  menu?: readonly MenuEntry[] | false;
  render?: RenderProp<{ pressed: boolean; disabled: boolean }>;
  ref?: Ref<HTMLButtonElement>;
};

/** How long a long press shows the name over the button, when it has no menu of its own. */
const NAME_MS = 1400;

export function IconButton(props: IconButtonProps): JSX.Element {
  const {
    icon,
    label,
    keys,
    more,
    side = 'top',
    pressed,
    tone = 'plain',
    loading = false,
    disabled = false,
    menu,
    render,
    className,
    onClick,
    onKeyDown,
    onKeyUp,
    onContextMenu,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
    ref,
    type,
    ...rest
  } = props;
  const platform = useKeyPlatform();
  const id = useId();
  const element = useRef<HTMLButtonElement | null>(null);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number; from: Element | null; how: 'keyboard' | 'pointer' | 'hold' } | null>(null);
  const [named, setNamed] = useState(false);
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const off = disabled !== false;
  const native = disabled === true && !render;
  const about = describe(`${id}-about`, more, reason);
  const lines = menu ? menu : null;

  useEffect(() => {
    if (!named) return;
    const timer = setTimeout(() => setNamed(false), NAME_MS);
    return () => clearTimeout(timer);
  }, [named]);

  const openMenuAtSelf = (): void => {
    const r = element.current?.getBoundingClientRect();
    if (r) setMenuAt({ x: r.left, y: r.bottom, from: element.current, how: 'keyboard' });
  };
  // A finger or a pen held still on it: its menu, or, with none, its name over it. The release after is not a press.
  const hold = useLongPress(
    (at) => {
      if (lines) setMenuAt({ x: at.x, y: at.y, from: element.current, how: at.pointerType === 'mouse' ? 'pointer' : 'hold' });
      else setNamed(true);
    },
    { disabled: loading },
  );
  // Its own handlers first; a handler that called preventDefault keeps the hold's from running.
  const chain =
    <E extends { defaultPrevented: boolean }>(theirs: ((event: E) => void) | undefined, ours: (event: E) => void) =>
    (event: E): void => {
      theirs?.(event);
      if (!event.defaultPrevented) ours(event);
    };

  const own: Record<string, unknown> = {
    ...rest,
    onPointerDown: chain<ReactPointerEvent<HTMLButtonElement>>(onPointerDown, hold.handlers.onPointerDown),
    onPointerMove: chain<ReactPointerEvent<HTMLButtonElement>>(onPointerMove, hold.handlers.onPointerMove),
    onPointerUp: chain<ReactPointerEvent<HTMLButtonElement>>(onPointerUp, hold.handlers.onPointerUp),
    onPointerCancel: chain<ReactPointerEvent<HTMLButtonElement>>(onPointerCancel, hold.handlers.onPointerCancel),
    onPointerLeave: chain<ReactPointerEvent<HTMLButtonElement>>(onPointerLeave, hold.handlers.onPointerLeave),
    ref: joinRefs<HTMLButtonElement | null>(element, ref),
    className: cx('pu-iconbutton', className),
    'aria-label': label,
    'aria-pressed': pressed === undefined ? undefined : pressed,
    'aria-busy': loading || undefined,
    'aria-disabled': off && !native ? true : undefined,
    'aria-describedby': [rest['aria-describedby'], about.describedBy].filter(Boolean).join(' ') || undefined,
    'aria-keyshortcuts': keys ? ariaKeys(keys, platform) : undefined,
    'data-tone': tone,
    'data-pressed': pressed || undefined,
    'data-loading': loading || undefined,
    'data-disabled': off || undefined,
    disabled: native || undefined,
    type: render ? undefined : (type ?? 'button'),
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      if (loading || off) {
        event.preventDefault();
        return;
      }
      onClick?.(event);
    },
    onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>) => {
      onContextMenu?.(event);
      if (event.defaultPrevented) return;
      // With a menu, a right click opens it where it was made. Without one, the surface's menu answers, but for the
      // contextmenu a phone sends after the hold has already shown the name.
      if (lines) hold.handlers.onContextMenu(event);
      else if (hold.fired.current) event.preventDefault();
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      onKeyDown?.(event);
      if (lines && (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) {
        event.preventDefault();
        openMenuAtSelf();
        return;
      }
      keepPressKeys(event);
    },
    onKeyUp: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      onKeyUp?.(event);
      keepPressKeys(event);
    },
    children: loading ? createElement(Spinner) : createElement('span', { className: 'pu-iconbutton__icon', 'aria-hidden': true }, drawIcon(icon)),
  };
  const button = renderPart(render, 'button', own, { pressed: pressed ?? false, disabled: off });
  const tip = createElement(Tooltip, {
    label: reason ?? label,
    ...(keys && !reason ? { keys } : {}),
    ...(more && !reason ? { more } : {}),
    side,
    kind: 'label',
    ...(named ? { open: true } : menuAt ? { open: false } : {}),
    children: button,
  });
  const menu$ =
    lines && menuAt
      ? createElement(Menu, {
          items: lines,
          anchor: { x: menuAt.x, y: menuAt.y, from: menuAt.from },
          openedBy: menuAt.how,
          label,
          open: true,
          onOpenChange: (next: boolean) => {
            if (!next) setMenuAt(null);
          },
        })
      : null;
  return createElement(Fragment, null, tip, about.node, menu$);
}
