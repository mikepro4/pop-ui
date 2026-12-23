'use client';
// The talk: a list of turns, and all that belongs to them together. How a turn looks is in talk-turns.ts. The turns are
// the consumer's: this holds no copy of them, and a press on anything in one is only handed on, with that turn's id.
//
// Three things live here, each once for the whole talk however many turns it has: who follows the end (follow-end.ts),
// the menu of whatever is right-clicked, and what a screen reader hears. The list is a log that says nothing of its own:
// read as it arrives, an answer would be heard word by word, again and again. It is said once, whole, when it is done.
import {
  createElement as h,
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { ArrowDownIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button } from './button.ts';
import { useChatMessages, type ChatMessages } from './chat-messages.ts';
import { watchSize } from './float.ts';
import { focusIsIn } from './focus.ts';
import { followEnd, type Followed } from './follow-end.ts';
import { useKeyboardPlace } from './keyboard-place.ts';
import { besideIn, watchLayers } from './layers.ts';
import { controlAt, neverTheBrowsers, onWords, typedFieldAt, type MenuHow } from './menu-host.ts';
import type { MenuEntry } from './menu-lines.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { joinRefs, ownEvents, renderPart, useBrowserLayoutEffect, type RenderProp } from './parts.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import { Skeleton } from './skeleton.ts';
import { keysOf, sentence, type TalkHandlers, type Turn } from './talk-model.ts';
import { newsOf } from './talk-news.ts';
import { wordsIn } from './talk-text.ts';
import { changesOf, copyWords, isDrawn, nameOfTurn, repliesOf, TurnView, type Given, type TalkShared, type TalkWays } from './talk-turns.ts';

export type TalkProps = TalkHandlers & {
  /** The turns of one talk, the oldest first. Another talk is another `Talk`: give each a `key`, or a turn of one is taken
   *  for the turn of the other that has the same `id`. */
  turns: readonly Turn[];
  /** What assistive technology calls the list. Left out, it is `messages.chat.chat`. */
  label?: string;
  /** What to draw before anybody has said anything. There is no start of the package's own. */
  empty?: ReactNode;
  /** An answer longer than this many lines is held at them. Default 12. */
  foldAt?: number;
  /** Draws the words of whoever answers, for a consumer who reads more in them than the talk does (talk-text.ts). It is
   *  asked once for the same words: another function in its place draws no turn again. What it throws takes the whole
   *  talk with it, up to the nearest error boundary of the page: catch in it what a half written text can do. */
  renderText?(text: string, turn: string): ReactNode;
  /** Adds lines at the end of a turn's menu. With `false` that turn has no menu at all. (On a link in a turn the browser
   *  shows its own, which copies the address or opens it.) */
  menu?(turn: Turn): readonly MenuEntry[] | false;
  /** The turns are on their way: three still ones stand for them until the first is here. */
  loading?: boolean;
  /** The list itself, which scrolls. */
  ref?: Ref<HTMLDivElement>;
  render?: RenderProp<{ arriving: boolean }>;
};

const WAYS = [
  'onBackTo',
  'onUndo',
  'onRedo',
  'onRetry',
  'onGoOn',
  'onReply',
  'onGoTo',
  'onStop',
  'onPreview',
  'onKeep',
  'onUnkeep',
  'onRefer',
  'onJobStop',
  'onJobAction',
  'onCopy',
  'renderText',
  'menu',
] as const satisfies readonly (keyof TalkWays)[];

/** Which ways are given, the same set while they are the same ones. */
function useGiven(ways: TalkWays): Given {
  const names = WAYS.filter((way) => ways[way]).join(' ');
  return useMemo(() => new Set(names.split(' ')) as Set<string> as Given, [names]);
}

/** The end counts as reached from this near (px, --pu-talk-follow). */
const NEAR = 40;
/** What was said is taken out of the page again after this long (ms), when it has been heard. */
const HEARD = 7000;
/** What is said under a window of the page waits this long (ms) for what else ends in the same moment. */
const TOGETHER = 150;
/** Keys that scroll the list. */
const SCROLLS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);
/** The menu's lines while none is asked for: it has some. */
const SOME: readonly MenuEntry[] = [{ id: 'copy', label: '' }];

/** What a screen reader hears of a turn that is done: whose it is, its words as they are drawn, and how it ended. */
function spokenOf(turn: Turn, drawn: Element | undefined, words: ChatMessages): string {
  if (turn.kind === 'said' || turn.kind === 'steps') return '';
  if (turn.kind === 'custom') return turn.label;
  const text = wordsIn(drawn?.querySelector('.pu-talk__text'));
  let after = '';
  if (turn.kind === 'question') after = repliesOf(turn).join(', ');
  else if (turn.kind === 'choices') after = turn.note ?? '';
  else if (turn.kind === 'answer') {
    if (turn.state === 'failed' || turn.state === 'stopped') after = turn.reason || words.ended[turn.state];
    else if (changesOf(turn).length) after = words.changesSaid(changesOf(turn).length);
  }
  return text || after ? words.spoken(words.said(turn.by), after ? sentence(text) : text, after || undefined) : '';
}

/** What a menu was asked for on: a turn, and in it a change, a reply, or the words a person had selected. */
type Asked = { key: string; article: HTMLElement; change: number; reply: number; picked: string };

/** Whether a finger held there selects words: they are there, and may be selected ("3 changes" may not). */
function selectable(target: Element): boolean {
  const style = target.ownerDocument.defaultView!.getComputedStyle(target);
  return onWords(target) && (style.userSelect || style.webkitUserSelect) !== 'none';
}

const linkAt = (target: Element): Element | null => target.closest('a[href]');

/** Where among its brothers the row of a list stands that `target` is in, if it is in one of `list`. */
function rowOf(target: Element, list: string): number {
  const row = target.closest(`${list} > li`);
  return row ? Array.prototype.indexOf.call(row.parentElement!.children, row) : -1;
}

/** Down to the newest words. Drawn by itself, so that a scroll never draws the talk again. */
function Latest({ hear, words, press }: { hear: RefObject<((now: Followed) => void) | null>; words: ChatMessages; press(event: ReactMouseEvent<HTMLButtonElement>): void }): JSX.Element | null {
  const [shown, setShown] = useState(false);
  useBrowserLayoutEffect(() => {
    hear.current = (now) => setShown(now.missed);
    return () => void (hear.current = null);
  }, [hear]);
  return shown ? h(Button, { icon: ArrowDownIcon, className: 'pu-talk__latest', onKeyDownCapture: pressOnce, onClick: press, children: words.latest }) : null;
}

/** A talk in its turns. It goes along with the newest words as long as the person does, and stands still otherwise. */
export function Talk(props: TalkProps): JSX.Element {
  const { turns, label, empty, foldAt = 12, loading = false, ref, render } = props;
  const words = useChatMessages();
  const given = useGiven(props);
  const [talk] = useState<TalkShared>(() => ({ ways: props, follower: null, measures: new Set() }));
  talk.ways = props;
  const log = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const { drawn, keys } = useMemo(() => {
    const some = (turns ?? []).filter(isDrawn);
    return { drawn: some, keys: keysOf(some) };
  }, [turns]);
  const arriving = drawn.some((turn) => turn.kind === 'answer' && turn.state === 'arriving');
  const lastAnswer = drawn.findLastIndex((turn) => turn.kind === 'answer');

  // -------------------------------------------------------------------------------------------------- the end
  const hear = useRef<((now: Followed) => void) | null>(null);
  useBrowserLayoutEffect(() => {
    const scroller = log.current!;
    const doc = scroller.ownerDocument;
    const follower = followEnd({
      scroller,
      content: box.current!,
      near: () => parseFloat(doc.defaultView!.getComputedStyle(scroller).getPropertyValue('--pu-talk-follow')) || NEAR,
      onChange: (now) => hear.current?.(now),
    });
    talk.follower = follower;
    // Long answers are measured again where a line holds more or fewer words: at another width, in the page's own font.
    const again = (): void => flushSync(() => talk.measures.forEach((measure) => measure()));
    let width = scroller.clientWidth;
    const unwatch = watchSize([scroller], () => {
      if (scroller.clientWidth === width) return;
      width = scroller.clientWidth;
      if (width) again();
    });
    if (doc.fonts?.status === 'loading') void doc.fonts.ready.then(again);
    // A menu open on a turn would close as the turn is scrolled from under it: the list keeps still for as long.
    const unhear = watchLayers(doc, () => follower.hold(besideIn(scroller)));
    return () => {
      unhear();
      unwatch();
      follower.stop();
      talk.follower = null;
    };
  }, [talk]);

  const [news] = useState(newsOf);
  /** The turns that have ended and are still to be heard, by where they stand. */
  const ended = useRef<readonly number[]>([]);
  useBrowserLayoutEffect(() => {
    const { came, ended: now } = news(drawn, keys);
    ended.current = now;
    // Another talk in its place, or the first turns of this one: it opens at its end.
    if (came === 'other') talk.follower!.toEndNow();
    // The person has just said it.
    else if (came === 'said') talk.follower!.toEnd();
    else if (came === 'more') talk.follower!.came();
  }, [drawn, keys, news, talk]);

  const toLatest = (event: ReactMouseEvent<HTMLButtonElement>): void => {
    // Words come under the pointer at once: a double press is one press.
    guardSecondPress(event.nativeEvent);
    if (focusIsIn(event.currentTarget.ownerDocument, event.currentTarget)) log.current!.focus({ preventScroll: true });
    talk.follower?.toEnd();
  };

  // ----------------------------------------------------------------------------------------- what is heard of it
  const heard = useRef<HTMLDivElement | null>(null);
  /** What a window over the page keeps from being heard here. */
  const waiting = useRef<string[]>([]);
  useEffect(() => {
    const line = ended.current
      .map((i) => spokenOf(drawn[i]!, box.current!.children[i], words))
      .filter(Boolean)
      .join(' ');
    ended.current = [];
    if (!line) return;
    const region = heard.current!;
    const doc = region.ownerDocument;
    if (region.closest('[inert], [aria-hidden="true"]')) {
      // Then the page's own line says it, which holds one thing at a time: what ends together is said together.
      waiting.current.push(line);
      if (waiting.current.length === 1) setTimeout(() => announce(waiting.current.splice(0).join(' '), doc), TOGETHER);
      return;
    }
    // Beside what was said a moment ago, which may not have been heard yet: each line leaves by itself.
    const p = Object.assign(doc.createElement('p'), { textContent: line });
    region.append(p);
    setTimeout(() => p.remove(), HEARD);
  }, [drawn, keys, words]);

  // ------------------------------------------------------------------------------------- the menu of any of it
  const [asked, setAsked] = useState<Asked | null>(null);
  const noted = useRef<Asked | null>(null);
  /** What was selected as a press began: the browser may select a word of its own on a right click. */
  const pickedBefore = useRef('');
  const pickedNow = (): string => {
    const picked = log.current!.ownerDocument.getSelection();
    return picked && !picked.isCollapsed && log.current!.contains(picked.anchorNode) && log.current!.contains(picked.focusNode) ? picked.toString() : '';
  };
  const copy = (turn: Turn, article: HTMLElement, text: string): void => void copyWords(article, turn.id, text, words, talk);

  const linesOf = ({ article, change, reply, picked }: Asked, turn: Turn): readonly MenuEntry[] => {
    const theirs = talk.ways.menu?.(turn) ?? [];
    if (theirs === false) return [];
    const { ways } = talk;
    const { id } = turn;
    const thing: MenuEntry[] = [];
    const own: MenuEntry[] = [];
    if (turn.kind === 'answer') {
      const to = changesOf(turn)[change];
      if (to && given.has('onGoTo')) thing.push({ id: 'go', label: words.goToIt, onSelect: () => ways.onGoTo?.(id, to) });
    }
    if (turn.kind === 'question' && turn.answered === undefined) {
      const one = repliesOf(turn)[reply];
      if (one && given.has('onReply')) thing.push({ id: 'reply', label: words.sendIt, onSelect: () => ways.onReply?.(id, one) });
    }
    const text = picked || ('text' in turn ? turn.text : '');
    if (text?.trim()) own.push({ id: 'copy', label: words.copy, onSelect: () => copy(turn, article, text) });
    if (turn.kind === 'said' && given.has('onBackTo')) own.push({ id: 'back', label: words.backToHere, onSelect: () => ways.onBackTo?.(id) });
    if (turn.kind === 'answer' && turn.undone && given.has('onRedo')) own.push({ id: 'redo', label: words.redoThis, onSelect: () => ways.onRedo?.(id) });
    if (turn.kind === 'answer' && turn.state !== 'arriving' && !turn.undone && turn.undoable && given.has('onUndo'))
      own.push({ id: 'undo', label: words.undoThis, onSelect: () => ways.onUndo?.(id) });
    return [thing, own, theirs].filter((group) => group.length).flatMap((group, i) => (i ? [{ type: 'separator' as const }, ...group] : group));
  };
  const turnAsked = asked ? drawn[keys.indexOf(asked.key)] : undefined;
  // A turn taken away takes its menu with it.
  const lines = useMemo(() => (!asked ? SOME : turnAsked ? linesOf(asked, turnAsked) : []), [asked, turnAsked, given, words]);
  useEffect(() => {
    if (asked && !turnAsked) setAsked(null);
  }, [asked, turnAsked]);

  /** Whether a press on `target` asks for a turn's menu, and then for what of it. */
  const note = (target: Element, how: MenuHow): boolean => {
    noted.current = null;
    const article = target.closest<HTMLElement>('.pu-talk__turn');
    const at = Array.prototype.indexOf.call(box.current!.children, article);
    const key = keys[at];
    if (!article || key === undefined) return false;
    const change = rowOf(target, '.pu-talk__changes');
    const reply = rowOf(target, '.pu-talk__replies');
    // A finger held on words selects them, and one on a button is that button's.
    if (how === 'touch' && change < 0 && reply < 0 && (controlAt(target) || selectable(target))) return false;
    let picked = pickedNow();
    if (picked && how === 'pointer' && picked !== pickedBefore.current) {
      log.current!.ownerDocument.getSelection()?.removeAllRanges();
      picked = '';
    }
    const one = { key, article, change, reply, picked };
    if (!linesOf(one, drawn[at]!).length) return false;
    noted.current = one;
    return true;
  };
  /** The menu is the turn's, and is called what the turn is ("Ada said"). */
  const name = turnAsked ? nameOfTurn(turnAsked, words) : '';
  const owned = useOwnMenu(log, lines, 'turn', {
    ...(name ? { name, label: name } : {}),
    none: (target) => !note(target, 'keyboard'),
    accepts: note,
    before: () => flushSync(() => setAsked(noted.current)),
    from: () => noted.current?.article ?? null,
  });
  /** Where no turn answers, what the talk stands in may (its window, a row, a registry), and the browser's own menu never. */
  const leave = (event: ReactMouseEvent<HTMLElement>): void => {
    if (!log.current!.closest('.pu-chat')) neverTheBrowsers(event, true);
  };

  // ------------------------------------------------------------------------------------------- hands on the list
  const place = useKeyboardPlace(box, keys, (article) => article);
  const hands = ownEvents({
    ...owned.handlers,
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      pickedBefore.current = pickedNow();
      owned.handlers.onPointerDown(event);
      place.onPointerDown(event);
    },
    onFocus: place.onFocus,
    onBlur: place.onBlur,
    onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
      if (event.defaultPrevented || typedFieldAt(event.target as Element)) return;
      if (linkAt(event.target as Element)) {
        // The browser's own menu, which nobody else on the page answers for: a registry leaves what it never hears.
        event.stopPropagation();
        event.nativeEvent.stopImmediatePropagation();
        return;
      }
      const { pointerType } = event.nativeEvent as globalThis.MouseEvent & { pointerType?: string };
      if (pointerType === 'touch' || pointerType === 'pen' || note(event.target as Element, 'pointer')) owned.handlers.onContextMenu(event);
      else leave(event);
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
      const at = event.target as Element;
      if (event.defaultPrevented || typedFieldAt(at)) return;
      if (isMenuKey(event)) {
        // The browser's own here too. (Inside a registry, which answers the page's keys, it is the turn's.)
        if (linkAt(at)) return;
        if (!note(at, 'keyboard')) return;
        event.preventDefault();
        event.stopPropagation();
        owned.show(placeAt(at), at);
        return;
      }
      if (!SCROLLS.has(event.key) || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      // They scroll the list, and are not also a shortcut of the page round it. (React hears them at its root, and where that is
      // the document, the page listens there too.)
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      if (event.key !== 'End') return;
      event.preventDefault();
      talk.follower?.toEnd();
    },
  });

  // ---------------------------------------------------------------------------------------------------- drawing
  const listed = useMemo(() => joinRefs<HTMLDivElement | null>(log, ref), [ref]);
  const list = h(
    'div',
    {
      key: 'log',
      ref: listed,
      className: 'pu-talk__log',
      role: 'log',
      'aria-live': 'off',
      'aria-busy': arriving || loading || undefined,
      'aria-label': label || words.chat,
      'data-arriving': arriving || undefined,
      tabIndex: 0,
      style: { '--pu-talk-lines': foldAt } as CSSProperties,
      ...owned.attributes,
      ...hands,
    },
    h(
      'div',
      { ref: box, className: 'pu-talk__turns' },
      drawn.length
        ? drawn.map((turn, i) => h(TurnView, { key: keys[i]!, turn, words, given, lines: foldAt, talk, last: i === lastAnswer }))
        : loading
          ? [0, 2, 4].map((lines) => h('div', { key: lines, className: 'pu-talk__coming', 'aria-hidden': true }, h(Skeleton, lines ? { lines } : { shape: 'block', width: '58%' })))
          : empty,
    ),
  );
  const root = renderPart(render, 'div', { className: 'pu-talk', children: [list, h('div', { key: 'ring', className: 'pu-talk__ring' }), h(Latest, { key: 'latest', hear, words, press: toLatest }), h('div', { key: 'heard', ref: heard, className: 'pu-talk__heard', role: 'status', 'aria-live': 'polite', 'aria-atomic': false })] }, { arriving });
  // Its menu beside it, not in it: what happens in the menu is no press on the talk.
  return h(Fragment, null, root, owned.menu);
}
