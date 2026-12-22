'use client';
// An answer so long that the talk would be lost behind it shows its first lines and a button for the others. Whether it
// is so long is measured, once, when it is done: while it arrives it is drawn whole, and nothing is measured. What is
// folded away stays in the page, so a screen reader reads all of it and the browser's own search finds its words; found
// there, or gone to by the keyboard, it opens.
//
// Opened, it opens downwards: the first words stay where they are. Closed, the button that closed it stays where it is.
// And a person who has the later part of it in hand when it is done, words of it selected or the lines before their eyes
// while they are away from the end, keeps it: it is not folded under them.
import { createElement as h, Fragment, useId, useRef, useState, type JSX, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ChevronDownIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import type { ChatMessages } from './chat-messages.ts';
import { revealIn } from './float.ts';
import type { Follower } from './follow-end.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';

export type LongTextProps = {
  arriving: boolean;
  /** Held at this many lines. */
  lines: number;
  words: ChatMessages;
  /** The talk it stands in: who follows its end, and what measures again when it is wider or narrower. */
  talk: { follower: Follower | null; measures: Set<() => void> };
  children: ReactNode;
};

/** `held` until it is measured (the server's drawing, a chat folded away): cut to its lines, with nothing to press yet. */
type Fold = 'held' | 'whole' | 'folded' | 'open';

/** Whether a person has what would be folded away in hand. */
function inHand(el: HTMLElement, lines: number, follower: Follower | null): boolean {
  const picked = el.ownerDocument.getSelection();
  if (picked && !picked.isCollapsed && picked.getRangeAt(0).intersectsNode(el)) return true;
  const view = el.closest('.pu-talk__log')?.getBoundingClientRect();
  if (!view || !follower || follower.now().following) return false;
  const all = el.getBoundingClientRect();
  return all.top + lines < view.bottom && all.bottom > view.top;
}

export function LongText({ arriving, lines, words, talk, children }: LongTextProps): JSX.Element {
  const id = useId();
  const text = useRef<HTMLDivElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const [fold, setFold] = useState<Fold>(arriving ? 'whole' : 'held');
  // Begun again (Try again): whole, as any that arrives.
  if (arriving && fold !== 'whole') setFold('whole');

  const measure = (): void => {
    const el = text.current!;
    // Not drawn, there is nothing to measure yet.
    if (arriving || !el.clientWidth) return;
    const most = lines * parseFloat(el.ownerDocument.defaultView!.getComputedStyle(el).lineHeight);
    const chosen = fold === 'folded' || fold === 'open';
    const next = !(el.scrollHeight > most + 1) ? 'whole' : chosen ? fold : fold === 'whole' && inHand(el, most, talk.follower) ? 'open' : 'folded';
    if (next !== fold) setFold(next);
  };
  useBrowserLayoutEffect(measure);
  const latest = useRef(measure);
  latest.current = measure;
  useBrowserLayoutEffect(() => {
    const again = (): void => latest.current();
    talk.measures.add(again);
    return () => void talk.measures.delete(again);
  }, [talk]);

  /** Folds or opens it at once, and leaves `still` where it stands in the window. */
  const turn = (to: Fold, still: HTMLElement): void => {
    const change = (): void => {
      flushSync(() => setFold(to));
      text.current!.scrollTop = 0;
    };
    if (talk.follower) talk.follower.holding(still, change);
    else change();
  };
  const press = (event: ReactMouseEvent<HTMLButtonElement>): void => {
    guardSecondPress(event.nativeEvent);
    if (fold === 'folded') {
      talk.follower?.letGo();
      setFold('open');
      return;
    }
    turn('folded', button.current!);
    // Closed by the keyboard from a line farther up, the button was out of view.
    const log = button.current?.closest<HTMLElement>('.pu-talk__log');
    if (log) revealIn(log, button.current!);
  };
  // Only the browser scrolls it: to words that its search has found, or to a link among them that has the focus.
  const found = (): void => {
    const el = text.current!;
    if (fold !== 'folded' || !el.scrollTop) return;
    talk.follower?.letGo();
    turn('open', (el.firstElementChild as HTMLElement | null) ?? el);
  };

  const long = fold === 'folded' || fold === 'open';
  return h(
    Fragment,
    null,
    h('div', { ref: text, id, className: 'pu-talk__text', 'data-fold': fold === 'whole' ? undefined : fold, onScroll: found }, children),
    long
      ? h(Button, {
          ref: button,
          tone: 'quiet',
          iconEnd: ChevronDownIcon,
          className: 'pu-talk__more',
          'aria-expanded': fold === 'open',
          'aria-controls': id,
          onKeyDownCapture: pressOnce,
          onClick: press,
          children: fold === 'open' ? words.showLess : words.showAll,
        })
      : null,
  );
}
