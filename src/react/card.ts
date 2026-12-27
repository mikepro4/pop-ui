'use client';
// One thing as a card: its picture flat in a well of 16:10, in its own shape and as large as the well allows; the
// name and a line or two of facts under it; a corner badge (a time); a tag in a corner of the picture; chosen with an even
// ring round the well. The whole card is one target (a button laid over it, named by the name and described by the tag and
// the facts), and its actions are reached by keys: ↵ and Space open it, F2 renames it, ⇧ F10 or the Menu key opens its
// menu, which joins a context-menu provider's registry when there is one.
//
// It draws, fetches and plays nothing itself. Its picture is the consumer's; a function picture is told whether it may
// play (`live`, inside a LiveLimit, for the card a person is on and the most recently asked) and whether it is near the
// view (worth drawing a still).
import {
  createElement,
  Fragment,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { MoreIcon } from '../icons/icons.ts';
import { keepPressKeys } from './button.ts';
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


export type CardProps = {
  name: string;
  /** One line under the name: "Film · 16:9 · 6 scenes · 2 h". Or two facts, with a dot between them: where there is no room
   *  the first gives way, and the last stands whole: ["Office tour, second cut", "2 h ago"]. */
  facts?: string | readonly [first: string, last: string];
  /** A second line, under that one: "Edited 2 h ago"; or two facts, as above. */
  moreFacts?: string | readonly [first: string, last: string];
  picture: PictureSlot;
  /** Width over height of the asset. Default 16 / 9. */
  ratio?: number;
  /** In the well's corner: a duration. */
  badge?: ReactNode;
  /** A word or two in a top corner of the picture, on a ground of its own: "Draft". It stays on the picture whatever its shape,
   *  cut where that is narrow; without a picture (loading, failed) there is none. */
  tag?: ReactNode;
  /** The corner its tag stands in. Default start. */
  tagAt?: 'start' | 'end';
  selected?: boolean;
  /** A press, or ↵ (and Space: a lone card's press is a button). */
  onOpen?(): void;
  /** Its details or a large look: a line of its menu. */
  onDetails?(): void;
  /** F2, and the menu's Rename line (a double-click on the name opens the card once; it does not rename). */
  onRename?(): void;
  /** Its menu after its own lines (Open, Details, Rename); false for none of its own (a provider's registry answers). */
  menu?: readonly MenuEntry[] | false;
  /** At the foot's end, shown on hover and focus. Default: the ⋯ that opens its menu. `false`: none, and the words have
   *  their room. */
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

/** What stands between two facts on one line. */
const BETWEEN = ' · ';

/** A line of facts as it is drawn: one, or two of which the first gives way. */
const factsOf = (facts: CardProps['facts']): readonly string[] => (typeof facts === 'string' ? [facts] : (facts ?? [])).filter(Boolean);

/** Draws a card of one thing. */
export function Card(props: CardProps): JSX.Element {
  const { name, picture, ratio, badge, tag, tagAt = 'start', selected = false, onOpen, onDetails, onRename, menu, actions, loading = false, failed, disabled = false, ref, render } = props;
  const [facts, moreFacts] = [factsOf(props.facts), factsOf(props.moreFacts)];
  const words = useLookingMessages();
  const messages = useMessages();
  const id = useId();
  const article = useRef<HTMLElement | null>(null);
  const nameEl = useRef<HTMLSpanElement | null>(null);
  const factsEl = useRef<HTMLSpanElement | null>(null);
  const moreEl = useRef<HTMLSpanElement | null>(null);
  const tagEl = useRef<HTMLSpanElement | null>(null);
  /** Which of its lines had no room as the card was last come to (and the tag's words, where they had none): the tooltip says
   *  those whole. */
  const [cut, setCut] = useState({ name: false, facts: false, more: false, tag: '' });
  const look = (): void => {
    const short = ({ current: el }: { current: HTMLElement | null }): boolean => Boolean(el && el.scrollWidth > el.clientWidth);
    // On a picture too small for a tag it is not drawn, and has no width at all.
    const word = tagEl.current;
    setCut({ name: short(nameEl), facts: short(factsEl), more: short(moreEl), tag: word && (short(tagEl) || !word.clientWidth) ? (word.textContent ?? '') : '' });
  };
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

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    keepPressKeys(event);
    if (off || loading) return;
    if (isMenuKey(event)) {
      if (!article.current || !owned.opens('keyboard')) return;
      event.preventDefault();
      owned.show(placeAt(article.current), article.current);
      return;
    }
    if (event.key === 'F2' && onRename) {
      event.preventDefault();
      onRename();
    }
  };

  const nameId = `${id}-name`;
  const factsId = `${id}-facts`;
  const moreId = `${id}-more`;
  const tagId = `${id}-tag`;
  const tagged = !loading && !failed && Boolean(tag);
  const press = renderPart(
    render,
    'button',
    {
      className: 'pu-card__press',
      type: render ? undefined : 'button',
      tabIndex: render ? undefined : 0,
      'aria-labelledby': nameId,
      'aria-describedby': [tagged ? tagId : '', facts.length ? factsId : '', moreFacts.length ? moreId : '', reason ? `${id}-why` : ''].filter(Boolean).join(' ') || undefined,
      'aria-disabled': off || loading || undefined,
      'aria-busy': loading || undefined,
      onClick: (event: ReactMouseEvent<HTMLElement>) => {
        if (off || loading) {
          event.preventDefault();
          return;
        }
        // A click opens at once, on the name as anywhere on the card. The second click of a double-click (and the
        // third of a triple) opens nothing: a double-click is one press. Renaming is F2 and the menu's line.
        if (event.detail > 1) return;
        onOpen?.();
      },
      onKeyDown,
      onKeyUp: keepPressKeys,
      onPointerEnter: look,
      onFocus: () => {
        look();
        setOn((now) => ({ ...now, focus: true }));
      },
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
          failed,
        )
      : null,
    tagged ? createElement('div', { className: 'pu-card__over', 'data-at': tagAt }, createElement('span', { ref: tagEl, id: tagId, className: 'pu-card__tag' }, tag)) : null,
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

  /** `cut`: what of the line is asked whether it is cut. */
  const line = ([first, last]: readonly string[], lineId: string, cut$: RefObject<HTMLSpanElement | null>): JSX.Element | null => {
    if (!first) return null;
    const box = { id: lineId, className: 'pu-card__facts', hidden: loading || undefined };
    if (!last) return createElement('span', { ...box, ref: cut$ }, first);
    return createElement(
      'span',
      { ...box, 'data-two': '' },
      createElement('span', { ref: cut$, className: 'pu-card__first' }, first),
      createElement('span', { className: 'pu-card__last' }, BETWEEN, last),
    );
  };

  const foot = createElement(
    'div',
    { className: 'pu-card__foot' },
    createElement(
      'div',
      { className: 'pu-card__text' },
      loading ? createElement('span', { className: 'pu-card__line pu-skeleton', 'aria-hidden': true }) : null,
      loading ? createElement('span', { className: 'pu-card__line pu-card__line--short pu-skeleton', 'aria-hidden': true }) : null,
      loading && moreFacts.length ? createElement('span', { className: 'pu-card__line pu-card__line--short pu-skeleton', 'aria-hidden': true }) : null,
      createElement('span', { ref: nameEl, id: nameId, className: 'pu-card__name', hidden: loading || undefined }, name),
      line(facts, factsId, factsEl),
      line(moreFacts, moreId, moreEl),
    ),
    // With none of either it leaves its room to the words.
    more === null || more === false ? null : createElement('div', { className: 'pu-card__actions' }, more),
  );

  // The name, where it is cut, with the facts; where it is not, what is: a line of facts, the tag. Each on a line.
  const [whole, ...rest] = [cut.name && name, cut.tag, (cut.name || cut.facts) && facts.join(BETWEEN), (cut.name || cut.more) && moreFacts.join(BETWEEN)].filter((line): line is string => Boolean(line));
  const tip = off && reason ? createElement(Tooltip, { label: reason, kind: 'label', children: press }) : createElement(Tooltip, { label: whole ?? name, more: rest, kind: 'label', ...(whole ? {} : { open: false }), children: press });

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
