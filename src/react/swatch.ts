'use client';
// A colour shown as a small shape: a squircle in a row, a true circle on a picture and in a picker, over a checker where
// it is not opaque (its opaque colour in the start half, so both are seen). Alone it is a picture with a name; given
// onPress it is a button, or one of a radio group the consumer draws. Rings outside the shape say it is chosen, or that
// it follows a named colour: the shape itself never changes size.
//
// Its size is its place's (--pu-swatch-size, by the density scope), never a prop. In a group the arrows move the focus
// from one swatch to the next and ↵ or Space presses: a colour is never put on by passing over it.
import {
  createElement as h,
  Fragment,
  useId,
  useRef,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type Ref,
} from 'react';
import { parseColour, toHex } from '../colour/colour.ts';
import { describe, keepPressKeys } from './button.ts';
import { neverTheBrowsers } from './choice.ts';
import { isRtl } from './float.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { joinRefs, renderPart, useBrowserLayoutEffect, type RenderProp } from './parts.ts';
import { Tooltip } from './tooltip.ts';

export type SwatchProps = {
  /** Any colour CSS reads. One that POP UI reads too (hex, rgb(), hsl(), oklab(), oklch()) and that is not opaque is
   *  drawn over a checker. */
  value: string;
  /** What it is called: the palette's name, or the code. Its accessible name and its tooltip. */
  label: string;
  /** Default squircle; circle on a picture and in a picker. */
  shape?: 'squircle' | 'circle';
  /** It follows a named colour, `label`: the accent ring. */
  linked?: boolean;
  /** One of a group's choices, chosen: the ink ring (a radio, aria-checked). */
  chosen?: boolean;
  /** Several colours under one swatch: it is split along its diagonal, `value` and the colour given here (with true,
   *  the checker stands for the others), and its name is messages.mixed. */
  mixed?: boolean | string;
  /** image (default without onPress), button (default with it), or radio (one of a radiogroup the consumer draws). */
  kind?: 'image' | 'button' | 'radio';
  /** A press, ↵ or Space. */
  onPress?(): void;
  /** Its own menu; false: only what a context-menu provider says of a swatch. Left out, its surface's answers. */
  menu?: readonly MenuEntry[] | false;
  /** true, or the reason as words (then it stays focusable, the reason in its tooltip). */
  disabled?: boolean | string;
  ref?: Ref<HTMLElement>;
  render?: RenderProp<{ chosen: boolean; linked: boolean }>;
};

/** The swatches that share one tab stop: those of the nearest data-pu-swatches, else of the radio group. */
const groupOf = (el: Element): Element | null => el.closest('[data-pu-swatches]') ?? el.closest('[role="radiogroup"]');
const radiosIn = (group: Element): HTMLElement[] => Array.from(group.querySelectorAll<HTMLElement>('.pu-swatch[role="radio"]:not(:disabled)'));

/** Gives the group its one tab stop: the swatch with the focus, else the chosen one, else the first. */
function oneStop(group: Element): void {
  const radios = radiosIn(group);
  const stop = radios.find((el) => el === el.ownerDocument.activeElement) ?? radios.find((el) => el.getAttribute('aria-checked') === 'true') ?? radios[0];
  for (const el of radios) if (el.tabIndex !== (el === stop ? 0 : -1)) el.tabIndex = el === stop ? 0 : -1;
}

/** A colour as it is drawn: one POP UI reads, as it would be kept (brought in to what a screen shows, where a browser
 *  would clip it to another colour); any other as it is given. With whether what is under it shows, and its opaque self. */
export function lookOf(value: string): { paint: string; clear: boolean; whole: string } {
  const read = parseColour(value);
  if (read) return { paint: toHex(read), clear: read.a < 1, whole: toHex({ ...read, a: 1 }) };
  return { paint: value, clear: value.trim().toLowerCase() === 'transparent', whole: value };
}

export function Swatch(props: SwatchProps): JSX.Element {
  const { value, shape = 'squircle', linked = false, chosen = false, mixed = false, disabled = false, menu, render } = props;
  const kind = props.kind ?? (props.onPress ? 'button' : 'image');
  const messages = useMessages();
  const id = useId();
  const element = useRef<HTMLElement | null>(null);
  const label = mixed ? messages.mixed : props.label;
  const { paint, clear, whole } = lookOf(value);
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const off = disabled !== false;
  const native = disabled === true && !render;
  const pressable = kind !== 'image';
  const own = useOwnMenu(element, pressable && menu === false ? false : (menu || []), 'swatch', { name: label, label });
  const about = describe(`${id}-about`, linked && !mixed ? messages.linkedTo(label) : undefined, reason);

  // After each drawing: one tab stop for the whole group, whichever of its swatches was drawn again.
  useBrowserLayoutEffect(() => {
    const group = kind === 'radio' && element.current ? groupOf(element.current) : null;
    if (group) oneStop(group);
  });

  const look: Record<string, unknown> = {
    className: 'pu-swatch',
    'data-shape': shape,
    'data-linked': linked || undefined,
    'data-chosen': chosen || undefined,
    'data-clear': clear || undefined,
    'data-mixed': mixed ? true : undefined,
    'aria-label': label,
  };
  const drawn = h('span', {
    className: 'pu-swatch__shape',
    'aria-hidden': true,
    style: {
      '--pu-swatch-colour': paint,
      ...(clear ? { '--pu-swatch-whole': whole } : {}),
      ...(typeof mixed === 'string' ? { '--pu-swatch-other': lookOf(mixed).paint } : {}),
    } as Record<string, string>,
  });
  const state = { chosen, linked };
  if (!pressable) return renderPart(render, 'span', { ...look, ref: joinRefs(element, props.ref), role: 'img', children: drawn }, state);

  const press = own.handlers;
  const hasMenu = (menu !== undefined && menu !== false && menu.length > 0) || (own.joined && menu === false);
  const button = renderPart(
    render,
    'button',
    {
      ...look,
      ref: joinRefs(element, props.ref),
      type: render ? undefined : 'button',
      tabIndex: render ? undefined : 0,
      role: kind === 'radio' ? 'radio' : undefined,
      'aria-checked': kind === 'radio' ? chosen : undefined,
      'aria-disabled': off && !native ? true : undefined,
      'aria-describedby': about.describedBy,
      'data-press': true,
      'data-pu-focus': 'outside',
      ...own.attributes,
      disabled: native || undefined,
      onClick: (event: ReactMouseEvent<HTMLElement>) => {
        if (off) event.preventDefault();
        else props.onPress?.();
      },
      onFocus: () => {
        const group = kind === 'radio' && element.current ? groupOf(element.current) : null;
        if (group) oneStop(group);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        if (hasMenu && isMenuKey(event)) {
          event.preventDefault();
          own.show(placeAt(event.currentTarget), event.currentTarget);
          return;
        }
        keepPressKeys(event);
        if (kind !== 'radio' || event.metaKey || event.ctrlKey || event.altKey) return;
        const group = groupOf(event.currentTarget);
        if (!group) return;
        const radios = radiosIn(group);
        const at = radios.indexOf(event.currentTarget);
        const on = event.key === 'ArrowDown' || event.key === (isRtl(event.currentTarget) ? 'ArrowLeft' : 'ArrowRight');
        const to = event.key === 'Home' ? 0 : event.key === 'End' ? radios.length - 1 : /^Arrow/.test(event.key) ? (at + (on ? 1 : -1) + radios.length) % radios.length : -1;
        if (to < 0) return;
        event.preventDefault();
        event.stopPropagation();
        radios[to]!.focus();
      },
      onKeyUp: keepPressKeys,
      ...(hasMenu
        ? {
            onPointerDown: press.onPointerDown,
            onPointerMove: press.onPointerMove,
            onPointerUp: press.onPointerUp,
            onPointerCancel: press.onPointerCancel,
            onPointerLeave: press.onPointerLeave,
            onContextMenu: press.onContextMenu,
          }
        : { onContextMenu: neverTheBrowsers }),
      children: drawn,
    },
    state,
  );
  const read = parseColour(value);
  // A token of the stylesheet's, and no colour at all, are no code to read out.
  const code = read ? toHex(read).toUpperCase() : /var\(|^\s*transparent\s*$/i.test(value) ? undefined : value;
  const more = reason ?? (mixed || code === label.toUpperCase() ? undefined : code);
  return h(
    Fragment,
    null,
    h(Tooltip, { label, ...(more ? { more } : {}), kind: 'label', ...(own.open ? { open: false } : {}), children: button }),
    about.node,
    own.menu,
  );
}
