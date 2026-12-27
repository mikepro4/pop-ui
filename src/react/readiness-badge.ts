'use client';
// What a large piece still waits for, said in the place of its saved dot: a whole ring that fills with a count beside it,
// "Ready to play" once what is needed first is here, and in the danger colour what could not load. Nothing for a load
// that ends at once, and nothing once everything is here: what stands there at rest comes back. A press opens the list
// (ReadinessList), which stands under it.
//
// What it says grows away from the title, so nothing moves under the pointer. The ring is filled by the store on the page
// itself, never by a render. In a phone's bar the ring stands at the end of the name, in a finger's target, and what it
// says under the name.
import { createElement as h, Fragment, useEffect, useId, useRef, type JSX, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { announce } from './announce.ts';
import { describe, keepPressKeys } from './button.ts';
import { useFeedbackWords } from './feedback-messages.ts';
import { focusables, inItsPlace } from './focus.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { badgeLook, NOTHING_SAID, toSay, type Said } from './readiness-model.ts';
import type { Readiness } from './readiness-store.ts';
import { pressOnce } from './second-press.ts';
import { Tooltip } from './tooltip.ts';
import { noteBadge, useTold } from './use-readiness.ts';

export type ReadinessBadgeProps = {
  store: Readiness;
  /** What stands in its place while nothing is loading: the saved dot. */
  rest?: ReactNode;
  /** Whether its list is open: it stays then, to be pressed again. */
  open?: boolean;
  /** A press on it. Left out, it is no button: it says how the load goes, and that is all. */
  onOpen?(open: boolean): void;
};

/** What has been read out of each store's load: once, however many badges show it and however often they are drawn. */
const spoken = new WeakMap<Readiness, Said>();

/** What has the keyboard when the badge goes with the keyboard on it: what came in its place, the next in its bar, else
 *  the one before. */
function inPlaceOf(home: HTMLElement): HTMLElement | undefined {
  const all = focusables(home.closest('[role="toolbar"], [role="region"], header') ?? home.ownerDocument.body);
  return all.find((el) => home.compareDocumentPosition(el) & home.DOCUMENT_POSITION_FOLLOWING) ?? all.at(-1);
}

export function ReadinessBadge(props: ReadinessBadgeProps): JSX.Element {
  const { store, rest, open = false, onOpen } = props;
  const words = useFeedbackWords();
  const now = useTold(store);
  const id = useId();
  const home = useRef<HTMLSpanElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const look = badgeLook(now, words, open);
  // A press outside its list closes it before the badge hears the press: open as the press began, it is closed by it.
  const closedAt = useRef(-Infinity);
  const wasOpen = useRef(false);
  useBrowserLayoutEffect(() => {
    if (!open) return;
    return () => {
      closedAt.current = performance.now();
    };
  }, [open]);
  const press = (event: { detail: number }): void => {
    // Not every browser gives a pressed button the keyboard, and the list gives it back to what had it.
    button.current?.focus({ preventScroll: true });
    onOpen?.(!(event.detail === 0 ? open : wasOpen.current));
  };
  // Whether the keyboard is on it, and whether it goes with it: read before the drawing takes it away.
  const inHand = button.current !== null && button.current === button.current.ownerDocument.activeElement;
  const leaves = !look && inHand;
  // Some readers say the name of what has the keyboard each time it changes, and a count would never end: it keeps the one
  // it had as the keyboard came, until there is something else to say.
  const named = useRef(look);
  if (!inHand || named.current?.state !== look?.state || look?.state === 'failed') named.current = look;
  useBrowserLayoutEffect(() => {
    if (leaves) inPlaceOf(home.current!)?.focus({ preventScroll: true });
  });
  useBrowserLayoutEffect(() => {
    const el = home.current!;
    // A menu or a list that closes after it has gone asks here for who has the keyboard now.
    inItsPlace.set(el, () => inPlaceOf(el));
    return noteBadge(store, el);
  }, [store]);
  const drawn = look !== null;
  useBrowserLayoutEffect(() => (drawn ? store.paint(home.current!) : undefined), [store, drawn]);
  useEffect(() => {
    const { said, line } = toSay(spoken.get(store) ?? NOTHING_SAID, now, words);
    spoken.set(store, said);
    announce(line, home.current?.ownerDocument);
  }, [store, now, words]);

  const says = (): ReactNode => {
    if (!look) return null;
    const mark = look.state === 'failed' ? h('span', { className: 'pu-readybadge__dot', 'data-pu-round': '' }) : look.state === 'here' ? null : h('span', { className: 'pu-ring', 'data-size': 'sm', 'data-pu-round': '' });
    const inside = [mark, h('span', { className: 'pu-readybadge__words' }, look.words)];
    // The same words once more, for the bar that has them under the name: the one or the other is drawn.
    const under = h('span', { className: 'pu-readybadge__under', 'aria-hidden': true, onClick: press }, look.words);
    if (!onOpen) return h(Fragment, null, h('span', { className: 'pu-readybadge__button', role: 'img', 'aria-label': look.name }, ...inside), under);
    const more = [look.state === 'playable' ? words.playableHint : '', words.badgeHint].filter(Boolean).join(' ');
    const about = describe(`${id}-about`, more, undefined);
    return h(
      Fragment,
      null,
      h(Tooltip, {
        label: look.name,
        more,
        side: 'bottom',
        kind: 'label',
        disabled: open,
        children: h(
          'button',
          {
            ref: button,
            type: 'button',
            tabIndex: 0,
            className: 'pu-readybadge__button',
            'aria-label': named.current!.name,
            'aria-describedby': about.describedBy,
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            onKeyDownCapture: (event: ReactKeyboardEvent<HTMLButtonElement>) => pressOnce(event),
            onKeyDown: keepPressKeys,
            onKeyUp: keepPressKeys,
            onClick: press,
          },
          ...inside,
        ),
      }),
      under,
      about.node,
    );
  };
  return h(
    'span',
    {
      ref: home,
      className: 'pu-readybadge',
      'data-state': look?.state,
      onPointerDown: (event: { timeStamp: number }) => {
        wasOpen.current = open || event.timeStamp <= closedAt.current;
      },
    },
    look ? says() : rest,
  );
}
