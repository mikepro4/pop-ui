'use client';
// One thing as a card: its picture flat in a well of 16:10, in its own shape and as large as the well allows; the
// name and one line of facts under it; a corner badge (a time); chosen with an even ring round the well. The whole card
// is one target (a button laid over it, named by the name and described by the facts), and its actions are reached by
// keys: ↵ and Space open it, F2 renames it, ⇧ F10 or the Menu key opens its menu, which joins a context-menu
// provider's registry when there is one.
//
// It draws, fetches and plays nothing itself. Its picture is the consumer's; a function picture is told whether it may
// play (`live`, inside a LiveLimit, for the card a person is on and the most recently asked) and whether it is near the
// view (worth drawing a still).
import {
  createElement,
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { MoreIcon } from '../icons/icons.ts';
import { useTouchScope } from './density.ts';
import { IconButton } from './icon-button.ts';
import { drawPicture, useLive, type PictureSlot } from './live-limit.ts';
import { useLookingMessages } from './looking-messages.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { joinRefs, ownEvents, renderPart, type RenderProp } from './parts.ts';
import { Tooltip } from './tooltip.ts';

export type { PictureSlot, PictureState } from './live-limit.ts';

/** How long a click on a card's name waits for a second click (a double-click renames) before it opens. */
export const DOUBLE_CLICK_MS = 400;

export type CardProps = {
  name: string;
  /** One line under the name: "Film · 16:9 · 6 scenes · 2 h". */
  facts?: string;
  picture: PictureSlot;
  /** Width over height of the asset. Default 16 / 9. */
  ratio?: number;
  /** In the well's corner: a duration. */
  badge?: ReactNode;
  selected?: boolean;
  /** A press, or ↵ (and Space: a lone card's press is a button). */
  onOpen?(): void;
  /** Its details or a large look: a line of its menu. */
  onDetails?(): void;
  /** F2, or a double-click on the name. */
  onRename?(): void;
  /** Its menu after its own lines (Open, Details, Rename); false for none of its own (a provider's registry answers). */
  menu?: readonly MenuEntry[] | false;
  /** At the foot's end, shown on hover and focus. Default: the ⋯ that opens its menu. */
  actions?: ReactNode;
  loading?: boolean;
  /** The picture could not be drawn: the reason, shown in the well. */
  failed?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLElement>;
  /** Another element drawn as the card's press: render={<a href="/films/12" />}. */
  render?: RenderProp<{ selected: boolean; live: boolean }>;
};

/** Draws a card of one thing. */
export function Card(props: CardProps): JSX.Element {
  const { name, facts, picture, ratio, badge, selected = false, onOpen, onDetails, onRename, menu, actions, loading = false, failed, disabled = false, ref, render } = props;
  const words = useLookingMessages();
  const messages = useMessages();
  const id = useId();
  const article = useRef<HTMLElement | null>(null);
  const nameEl = useRef<HTMLSpanElement | null>(null);
  const touch = useTouchScope(() => article.current);
  const [on, setOn] = useState({ hover: false, focus: false, tapped: false });
  const off = disabled !== false;
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const { live, near, ref: liveRef } = useLive(!off && !loading && (on.hover || on.focus || on.tapped), { alone: touch });

  // Its own lines first (each only when it has the handler), then the consumer's.
  const own: MenuEntry[] = [];
  if (onOpen) own.push({ id: 'open', label: words.open, keys: '↵', onSelect: () => onOpen() });
  if (onDetails) own.push({ id: 'details', label: words.details, onSelect: () => onDetails() });
  if (onRename) own.push({ id: 'rename', label: words.rename, keys: 'F2', onSelect: () => onRename() });
  const lines: readonly MenuEntry[] | false = menu === false ? false : menu && menu.length ? (own.length ? [...own, { type: 'separator' }, ...menu] : menu) : own;
  const owned = useOwnMenu(article, off ? false : lines, 'card', { name });
  const hasMenu = lines !== false && lines.length > 0;

  const openMenuAt = (element: Element, how: 'keyboard' | 'pointer'): void => {
    const box = element.getBoundingClientRect();
    owned.show({ x: box.left, y: box.bottom + 4, how }, article.current);
  };

  // A click on the name waits out a double-click before it opens.
  const opening = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latestOpen = useRef(onOpen);
  latestOpen.current = onOpen;
  useEffect(() => () => clearTimeout(opening.current), []);
  const onName = (event: { clientX: number; clientY: number }): boolean => {
    const box = nameEl.current?.getBoundingClientRect();
    return Boolean(box && box.width > 0 && event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (off || loading) return;
    if (isMenuKey(event)) {
      event.preventDefault();
      if (article.current) owned.show(placeAt(article.current), article.current);
      return;
    }
    if (event.key === 'F2' && onRename) {
      event.preventDefault();
      onRename();
    }
  };

  const nameId = `${id}-name`;
  const factsId = `${id}-facts`;
  const press = renderPart(
    render,
    'button',
    {
      className: 'pu-card__press',
      type: render ? undefined : 'button',
      'aria-labelledby': nameId,
      'aria-describedby': [facts ? factsId : '', reason ? `${id}-why` : ''].filter(Boolean).join(' ') || undefined,
      'aria-disabled': off || loading || undefined,
      'aria-busy': loading || undefined,
      onClick: (event: ReactMouseEvent<HTMLElement>) => {
        if (off || loading) {
          event.preventDefault();
          return;
        }
        clearTimeout(opening.current);
        // On the name, where a double-click renames, a click opens once a double-click can no longer follow; its
        // second click opens nothing. Anywhere else on the card, and from the keys, it opens at once.
        if (onRename && event.detail > 0 && onName(event)) {
          if (event.detail === 1) opening.current = setTimeout(() => latestOpen.current?.(), DOUBLE_CLICK_MS);
          return;
        }
        onOpen?.();
      },
      onDoubleClick: (event: ReactMouseEvent<HTMLElement>) => {
        if (!onRename || off || loading || !onName(event)) return;
        clearTimeout(opening.current);
        onRename();
      },
      onKeyDown,
      onFocus: () => setOn((now) => ({ ...now, focus: true })),
      onBlur: () => setOn((now) => ({ ...now, focus: false })),
    },
    { selected, live },
  );

  const state = loading ? 'loading' : failed ? 'error' : undefined;
  const well = createElement(
    'div',
    { className: 'pu-card__well', ref: liveRef },
    loading || failed
      ? null
      : createElement('div', { className: 'pu-card__picture', 'aria-hidden': true }, drawPicture(picture, { live, near })),
    failed
      ? createElement(
          'span',
          { className: 'pu-card__failed' },
          createElement('span', { className: 'pu-card__dot', 'data-pu-round': '', 'aria-hidden': true }),
          failed || words.notDrawn,
        )
      : null,
    badge !== undefined && badge !== null && !loading ? createElement('span', { className: 'pu-card__badge' }, badge) : null,
  );

  const more = actions ?? (hasMenu
    ? createElement(IconButton, {
        icon: MoreIcon,
        label: messages.menuOf(name),
        tabIndex: -1,
        onClick: (event: ReactMouseEvent<HTMLButtonElement>) => openMenuAt(event.currentTarget, event.detail === 0 ? 'keyboard' : 'pointer'),
      })
    : null);

  const foot = createElement(
    'div',
    { className: 'pu-card__foot' },
    createElement(
      'div',
      { className: 'pu-card__text' },
      loading ? createElement('span', { className: 'pu-card__line pu-skeleton', 'aria-hidden': true }) : null,
      loading ? createElement('span', { className: 'pu-card__line pu-card__line--short pu-skeleton', 'aria-hidden': true }) : null,
      createElement('span', { ref: nameEl, id: nameId, className: 'pu-card__name', hidden: loading || undefined }, name),
      facts ? createElement('span', { id: factsId, className: 'pu-card__facts', hidden: loading || undefined }, facts) : null,
    ),
    createElement('div', { className: 'pu-card__actions' }, more),
  );

  const tip = off && reason ? createElement(Tooltip, { label: reason, kind: 'label', children: press }) : createElement(Tooltip, { label: name, ...(facts ? { more: facts } : {}), kind: 'label', children: press });

  return createElement(
    'article',
    {
      ref: joinRefs<HTMLElement | null>(article, ref),
      className: 'pu-card',
      'data-chosen': selected || undefined,
      'data-live': live || undefined,
      'data-state': state,
      'data-disabled': off || undefined,
      'data-touch': touch || undefined,
      'data-menu-open': owned.open || undefined,
      style: ratio ? ({ '--pu-card-asset': String(ratio) } as Record<string, string>) : undefined,
      ...owned.attributes,
      // Only what happens on the card itself: its menu is drawn at the end of the body, inside the card in React's
      // tree, and a press on a line of it is never the card's hold or hover.
      ...ownEvents({
      ...owned.handlers,
      onPointerEnter: (event: ReactPointerEvent<HTMLElement>) => {
        if (event.pointerType !== 'touch') setOn((now) => ({ ...now, hover: true }));
      },
      onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => {
        owned.handlers.onPointerLeave(event);
        setOn((now) => ({ ...now, hover: false }));
      },
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
        owned.handlers.onPointerDown(event);
        if (event.pointerType === 'touch') setOn((now) => ({ ...now, tapped: true }));
      },
      }),
    },
    well,
    foot,
    tip,
    reason ? createElement('span', { id: `${id}-why`, hidden: true }, reason) : null,
    createElement(Fragment, null, owned.menu),
  );
}
