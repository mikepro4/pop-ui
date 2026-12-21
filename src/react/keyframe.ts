'use client';
// Keyframe, the diamond: the key slot of a value. Its shape says whether the value moves in time (an outline: no
// keys; an outline with a dot: keys elsewhere, so the value is animated between them; filled: a key at this moment),
// and a press adds or deletes the key here. It never changes its own state: `state` comes in, onToggle goes out.
import {
  cloneElement,
  createElement as h,
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type Ref,
} from 'react';
import { MenuAt, longPress, type MenuEntry, type MenuPlace } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import type { Keyed } from './value.ts';

/** Replaces the element a part draws (render={<a href="…" />}), or draws it from props and state. */
export type RenderProp<S> = ReactElement | ((props: HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement> }, state: S) => ReactElement);

export type KeyframeProps = {
  state: Keyed;
  /** The press. What it means (add here, delete here) is the consumer's. */
  onToggle?: () => void;
  /** The value's name, said with the action: "Add a keyframe: Glow". */
  label?: string;
  disabled?: boolean;
  /** Its right-click menu; by default the one line of its press; false: none of its own (the browser's still never shows). */
  menu?: readonly MenuEntry[] | false;
  ref?: Ref<HTMLButtonElement>;
  render?: RenderProp<{ state: Keyed }>;
};

/** The diamond on the 16 px grid: an outline, the outline with a dot, or filled. Drawn at the scope's small icon size. */
export function diamond(state: Keyed): ReactElement {
  return h(
    'svg',
    { className: 'pu-keyframe__mark', viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false },
    h('path', { d: 'M8 2.25 13.75 8 8 13.75 2.25 8Z', className: 'pu-keyframe__shape' }),
    state === 'some' ? h('circle', { cx: 8, cy: 8, r: 1.75, className: 'pu-keyframe__dot' }) : null,
  );
}

export function Keyframe(props: KeyframeProps): JSX.Element {
  const { state, onToggle, label, disabled, menu, render } = props;
  const messages = useMessages();
  const describe = useId();
  const own = useRef<HTMLButtonElement | null>(null);
  const [place, setPlace] = useState<MenuPlace | null>(null);
  const openAt = useRef((x: number, y: number) => setPlace({ x, y, byKeyboard: false }));
  const [press] = useState(() => longPress((x, y) => openAt.current(x, y)));
  useEffect(() => () => press.stop(), [press]);

  const action = state === 'here' ? messages.deleteKeyframe : messages.addKeyframe;
  const name = label ? `${action}: ${label}` : action;
  const lines: readonly MenuEntry[] = menu === false ? [] : (menu ?? [{ id: 'key', label: action, keys: 'K', disabled: !!disabled || !onToggle, onSelect: () => onToggle?.() }]);

  const attributes = {
    type: 'button' as const,
    className: 'pu-keyframe',
    'data-state': state,
    'aria-label': name,
    'aria-describedby': state === 'some' ? describe : undefined,
    'aria-keyshortcuts': 'K',
    disabled,
    ref: (element: HTMLButtonElement | null) => {
      own.current = element;
      const outer = props.ref;
      if (typeof outer === 'function') outer(element);
      else if (outer) outer.current = element;
    },
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      // The click that ends a long press is not a press.
      if (press.fired()) {
        event.preventDefault();
        return;
      }
      onToggle?.();
    },
    onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (lines.length > 0) setPlace({ x: event.clientX, y: event.clientY, byKeyboard: false });
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
        event.preventDefault();
        event.stopPropagation();
        if (lines.length === 0) return;
        const box = event.currentTarget.getBoundingClientRect();
        setPlace({ x: box.left, y: box.bottom + 4, byKeyboard: true });
        return;
      }
      // ↵ and Space press it, and go no further: an application's Play on Space does not also run.
      if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
    },
    onKeyUp: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
    },
    onPointerDown: press.onPointerDown,
    onPointerMove: press.onPointerMove,
    onPointerUp: press.stop,
    onPointerCancel: press.stop,
  };
  const children = [
    h(Fragment, { key: 'mark' }, diamond(state)),
    h('span', { key: 'tip', className: 'pu-tip', 'aria-hidden': true }, action, h('kbd', { className: 'pu-tip__keys' }, 'K')),
    state === 'some' ? h('span', { key: 'about', id: describe, hidden: true }, messages.keysElsewhere) : null,
  ];

  let drawn: ReactElement;
  if (typeof render === 'function') drawn = render(attributes as unknown as HTMLAttributes<HTMLElement>, { state });
  else if (render) {
    // Another element in its place: its own class is kept beside the diamond's, and a button's type is not given to it.
    const { type: _type, ...rest } = attributes;
    const theirs = (render.props as { className?: string }).className;
    drawn = cloneElement(render, { ...rest, className: theirs ? `${theirs} pu-keyframe` : 'pu-keyframe' } as Record<string, unknown>, ...children);
  }
  else drawn = h('button', attributes, ...children);

  if (!place) return drawn;
  return h(
    Fragment,
    null,
    drawn,
    h(MenuAt, { items: lines, at: place, label: messages.menuOf(label ?? action), from: own.current, onClose: () => setPlace(null) }),
  );
}
