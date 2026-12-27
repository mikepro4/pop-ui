'use client';
// Words and an icon on a plate: a tag when it only says something, a real button when it does something, a real link when
// it goes somewhere. Its states are worked out from its look (look-css.ts) and are never written in one; its words stand in
// the middle, whatever stands beside them. A tool's own quiet buttons stay Button and IconButton.
import {
  createElement as h,
  Fragment,
  useId,
  type CSSProperties,
  type HTMLAttributes,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import type { Look, LookColour } from '../looks/look.ts';
import { iconVars } from '../looks/look-css.ts';
import type { LookStates } from '../looks/look-states.ts';
import { describe, keepPressKeys } from './button.ts';
import { useMessages } from './messages-provider.ts';
import { cx, warnOnce } from './parts.ts';
import { atRest, useLookVars } from './plate.ts';
import { Spinner } from './spinner.ts';
import { Tooltip } from './tooltip.ts';

export type LabelBase = Omit<HTMLAttributes<HTMLElement>, 'children' | 'onClick'> & {
  /** One look, or a look with its states: a button or a link then shows each of them as it is in it. */
  look: Look | LookStates;
  /** The words: one line, never cut. */
  children: string;
  /** The colour it sits on, against which its states are worked out. Default the theme's. */
  ground?: LookColour;
  /** Draws the icon the look names. `iconByName` draws POP UI's own; without one a look's icon is left out. */
  iconFor?: (name: string) => ReactNode;
};

export type LabelProps = LabelBase &
  (
    | { onClick?: undefined; href?: undefined; ref?: Ref<HTMLSpanElement> }
    | {
        onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void;
        href?: undefined;
        /** Default button. */
        type?: 'button' | 'submit';
        /** true, or the reason as words (then focusable, and said). */
        disabled?: boolean | string;
        /** Keeps its width, takes no press, stays focusable, says it is busy. */
        loading?: boolean;
        ref?: Ref<HTMLButtonElement>;
      }
    | { href: string; onClick?: undefined; target?: string; rel?: string; disabled?: boolean | string; ref?: Ref<HTMLAnchorElement> }
  );

type Any = LabelBase & { onClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void; href?: string; type?: string; disabled?: boolean | string; loading?: boolean; ref?: Ref<HTMLElement> };

export function Label(props: LabelProps): JSX.Element {
  const { look: given, children, ground, iconFor, className, style, onClick, href, type = 'button', disabled = false, loading: busy = false, onKeyDown, onKeyUp, ...rest } = props as unknown as Any;
  const messages = useMessages();
  const id = useId();
  const vars = useLookVars(given, ground);
  const look = atRest(given);
  const tag = href !== undefined ? 'a' : onClick ? 'button' : 'span';
  const pressed = tag !== 'span';
  const off = pressed && disabled !== false;
  const loading = tag === 'button' && busy;
  const reason = off && typeof disabled === 'string' ? disabled : undefined;
  const native = tag === 'button' && off && reason === undefined;
  const about = describe(`${id}-about`, undefined, reason);
  const { icon } = look;
  const dot = icon?.name === 'dot';
  const drawing = icon && !dot ? iconFor?.(icon.name) : null;
  if (icon && !dot && !iconFor) warnOnce(`a Label’s look names the icon "${icon.name}", and nothing draws it. Give the Label iconFor={iconByName}, or a function of your own.`);
  const beside = icon && (dot || drawing) ? h('span', { key: 'i', className: dot ? 'pu-label__dot' : 'pu-label__icon', 'data-side': icon.side, 'aria-hidden': true }, drawing) : null;
  const word = h('span', { key: 'w', className: 'pu-label__word' }, dot ? beside : null, children);
  const keys = pressed
    ? {
        onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
          onKeyDown?.(event);
          keepPressKeys(event);
        },
        onKeyUp: (event: ReactKeyboardEvent<HTMLElement>) => {
          onKeyUp?.(event);
          keepPressKeys(event);
        },
      }
    : { onKeyDown, onKeyUp };
  const element = h(
    tag,
    {
      ...rest,
      ...keys,
      className: cx('pu-plate pu-label', className),
      style: {
        ...vars,
        ...(icon ? iconVars(icon) : {}),
        // An icon in the words' own colour goes with them from state to state.
        ...(given !== look && icon?.colour === look.words.colour ? { '--pu-label-icon-ink': 'var(--pu-plate-ink)' } : {}),
        ...style,
      } as CSSProperties,
      'data-shape': look.shape.corners === 'circle' ? 'circle' : undefined,
      'data-dot': dot || undefined,
      'data-state': off ? 'disabled' : loading ? 'loading' : undefined,
      'aria-busy': loading || undefined,
      'aria-disabled': off && !native ? true : undefined,
      'aria-describedby': [rest['aria-describedby'], about.describedBy].filter(Boolean).join(' ') || undefined,
      ...(tag === 'button'
        ? {
            type,
            tabIndex: rest.tabIndex ?? 0,
            disabled: native || undefined,
            onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
              if (loading || off) event.preventDefault();
              else onClick?.(event);
            },
          }
        : {}),
      // A link that is off has no address: neither a press, a middle press nor a menu goes anywhere. It is still a link.
      ...(tag === 'a' ? (off ? { role: 'link', tabIndex: reason ? 0 : undefined } : { href }) : {}),
    },
    pressed ? h('span', { className: 'pu-label__target', 'aria-hidden': true }) : null,
    icon?.side === 'start' && !dot ? beside : null,
    word,
    icon?.side === 'end' && !dot ? beside : null,
    loading ? h(Spinner, { size: 'sm' }) : null,
    loading ? h('span', { className: 'pu-label__busy' }, messages.loading) : null,
  );
  return h(Fragment, null, reason ? h(Tooltip, { label: reason, kind: 'label', children: element }) : element, about.node);
}
