'use client';
// An answer so long that the talk would be lost behind it shows its first lines and a button for the others. Whether it
// is so long is measured, once, when it is done: while it arrives it is drawn whole, and nothing is measured. What is
// folded away stays in the page, so a screen reader reads all of it and the browser's own search finds its words; found
// there, or gone to by the keyboard, it opens.
//
// No fold moves what a person reads. Opened, it opens downwards: the first words stay where they are. Closed, the button
// that closed it stays where it is. And an answer that is done while any of it is in view is not folded before their
// eyes: it stays open, and folds once all of it has left the view, where nobody sees it. (For all of a talk that waits so
// there is one observer, and none when nothing does.) One that a person has opened stays open until they close it.
import { createElement as h, Fragment, useEffect, useId, useRef, useState, type JSX, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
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

/** `held` until it is measured (the server's drawing, a chat folded away): cut to its lines, with nothing to press yet.
 *  `kept`: open, because it was done before the person's eyes. */
type Fold = 'held' | 'whole' | 'folded' | 'kept' | 'open';

const logOf = (text: HTMLElement): HTMLElement | null => text.closest('.pu-talk__log');
const turnOf = (text: HTMLElement): HTMLElement | null => text.closest('.pu-talk__turn');

/** Whether any part of the answer that a text is in can be seen. */
function inView(text: HTMLElement): boolean {
  const view = logOf(text)?.getBoundingClientRect();
  const turn = turnOf(text)?.getBoundingClientRect();
  return Boolean(view && turn && turn.bottom > view.top && turn.top < view.bottom);
}

/** Whether a person has something of it in hand, wherever it is: words that are selected, a link that has the focus. */
function inHand(text: HTMLElement): boolean {
  const { activeElement } = text.ownerDocument;
  const picked = text.ownerDocument.getSelection();
  return text.contains(activeElement) || Boolean(picked && !picked.isCollapsed && picked.getRangeAt(0).intersectsNode(text));
}

/** What waits in a list to be out of its view: one observer for all of it, for as long as there is any. */
type Waiting = { observer: IntersectionObserver; turns: Map<Element, () => void> };
const waiting = new WeakMap<Element, Waiting>();

/** Calls back each time `turn` has left the view of its list, until it is told to stop. (In a browser that cannot say so,
 *  never.) */
function onLeave(log: Element, turn: Element, left: () => void): () => void {
  let all = waiting.get(log);
  const Observer = log.ownerDocument.defaultView?.IntersectionObserver;
  if (!all && Observer) {
    const turns: Waiting['turns'] = new Map();
    const told: IntersectionObserverCallback = (entries) => {
      for (const { target, isIntersecting } of entries) if (!isIntersecting) turns.get(target)?.();
    };
    waiting.set(log, (all = { observer: new Observer(told, { root: log }), turns }));
  }
  all?.turns.set(turn, left);
  all?.observer.observe(turn);
  return () => {
    all?.turns.delete(turn);
    all?.observer.unobserve(turn);
    if (all?.turns.size) return;
    all?.observer.disconnect();
    waiting.delete(log);
  };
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
    const next = !(el.scrollHeight > most + 1) ? 'whole' : fold === 'held' ? 'folded' : fold !== 'whole' ? fold : inView(el) || inHand(el) ? 'kept' : 'folded';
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

  /** Folds or opens it at once, and leaves `still` where it stands in the window: for a fold out of view, all that is in
   *  view. */
  const turn = (to: Fold, still?: HTMLElement): void => {
    const change = (): void => {
      flushSync(() => setFold(to));
      text.current!.scrollTop = 0;
    };
    if (!talk.follower) change();
    else if (still) talk.follower.holding(still, change);
    else talk.follower.unseen(change);
  };
  useEffect(() => {
    const el = text.current!;
    const log = logOf(el);
    if (fold !== 'kept' || !log) return;
    let over = false;
    const leave = (): void => {
      // Back in view meanwhile, or in hand; or it is the whole chat that is folded away, and comes back as it was.
      if (!over && log.clientHeight && !inView(el) && !inHand(el)) turn('folded');
    };
    // A scroll under way goes on: nothing is written into it.
    const stop = onLeave(log, turnOf(el)!, () => talk.follower?.atRest(leave));
    return () => {
      over = true;
      stop();
    };
  }, [fold, talk]);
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

  const open = fold === 'open' || fold === 'kept';
  return h(
    Fragment,
    null,
    h('div', { ref: text, id, className: 'pu-talk__text', 'data-fold': open ? 'open' : fold === 'whole' ? undefined : fold, onScroll: found }, children),
    open || fold === 'folded'
      ? h(Button, {
          ref: button,
          tone: 'quiet',
          iconEnd: ChevronDownIcon,
          className: 'pu-talk__more',
          'aria-expanded': open,
          'aria-controls': id,
          onKeyDownCapture: pressOnce,
          onClick: press,
          children: open ? words.showLess : words.showAll,
        })
      : null,
  );
}
