'use client';
// Keyframe, the diamond: the key slot of a value. Its shape says whether the value moves in time (an outline: no
// keys; an outline with a dot: keys elsewhere, so the value is animated between them; filled: a key at this moment),
// and a press adds or deletes the key here. It never changes its own state: `state` comes in, onToggle goes out.
import {
  cloneElement,
  createContext,
  createElement as h,
  Fragment,
  useContext,
  useId,
  useRef,
  type HTMLAttributes,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type Ref,
} from 'react';
import type { MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import { Tooltip } from './tooltip.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import type { Keyed } from './value.ts';

/**
 * True inside a row that listens for K (with the pointer over it, or the keyboard on its track): only there does the
 * diamond say K, in its tooltip, its menu and aria-keyshortcuts. A diamond standing alone hears no K.
 */
export const KeyListens = createContext(false);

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
  const k = useContext(KeyListens);

  const action = state === 'here' ? messages.deleteKeyframe : messages.addKeyframe;
  const name = label ? `${action}: ${label}` : action;
  const lines: readonly MenuEntry[] =
    menu === false ? [] : (menu ?? [{ id: 'key', label: action, ...(k ? { keys: 'K' } : {}), disabled: !!disabled || !onToggle, onSelect: () => onToggle?.() }]);
  // A right click, or a finger or a pen held still: its menu. The click that ends a hold is swallowed by the hook.
  // Inside a context-menu provider, the provider's: its lines, then the registry's for a keyframe.
  const menuOf = useOwnMenu(own, menu === false ? false : lines, 'keyframe', { name: label ?? action });
  const press = menuOf.handlers;

  const attributes = {
    type: 'button' as const,
    className: 'pu-keyframe',
    'data-state': state,
    'aria-label': name,
    'aria-describedby': state === 'some' ? describe : undefined,
    'aria-keyshortcuts': k ? 'K' : undefined,
    disabled,
    ...menuOf.attributes,
    ref: (element: HTMLButtonElement | null) => {
      own.current = element;
      const outer = props.ref;
      if (typeof outer === 'function') outer(element);
      else if (outer) outer.current = element;
    },
    onClick: () => onToggle?.(),
    // Its own menu, never also the row's around it; with none, the press goes on to that.
    onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>) => {
      if (menuOf.opens('pointer')) event.stopPropagation();
      press.onContextMenu(event);
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (isMenuKey(event)) {
        if (!menuOf.opens('keyboard')) return;
        event.preventDefault();
        event.stopPropagation();
        menuOf.show(placeAt(event.currentTarget), event.currentTarget);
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
    onPointerUp: press.onPointerUp,
    onPointerCancel: press.onPointerCancel,
    onPointerLeave: press.onPointerLeave,
  };
  const children = [h(Fragment, { key: 'mark' }, diamond(state))];
  // Beside the button, not inside it, so a render prop that draws its own element still has it to point at.
  const about = state === 'some' ? h('span', { id: describe, hidden: true }, messages.keysElsewhere) : null;

  let drawn: ReactElement;
  if (typeof render === 'function') drawn = render(attributes as unknown as HTMLAttributes<HTMLElement>, { state });
  else if (render) {
    // Another element in its place: its own class is kept beside the diamond's, and a button's type is not given to it.
    const { type: _type, ...rest } = attributes;
    const theirs = (render.props as { className?: string }).className;
    drawn = cloneElement(render, { ...rest, className: theirs ? `${theirs} pu-keyframe` : 'pu-keyframe' } as Record<string, unknown>, ...children);
  }
  else drawn = h('button', attributes, ...children);

  // Its tooltip: what a press does, with K where a row listens for it. It stands at a row's far end: it lines up with
  // the diamond's end, and placement keeps it inside the window.
  return h(
    Fragment,
    null,
    h(Tooltip, { label: action, ...(k ? { keys: 'K' } : {}), kind: 'label', align: 'end', children: drawn }),
    about,
    menuOf.menu,
  );
}
