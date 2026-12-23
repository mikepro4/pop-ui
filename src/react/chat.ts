'use client';
// Chat: the window a chat stands in beside an editor. It holds what the application gives it, a talk and what is typed
// in, and knows nothing of either: it sends nothing, fetches nothing, and cannot tell who answers.
//
// It is a column of the page, a window over it, or folded to the field at its foot, and it is one thing in all three:
// the same elements stay where they are in the page, and only the box round them changes. So what is typed, its caret,
// the files with it and the place a person had come to in the talk need not be kept through a change. They never left.
//
// - The application says which it is (`housing`); Fold, Open and the key ask for another. What it opens to is what it
//   was folded from.
// - Where a floating window stands and how large it is are the person's, and are kept by chat-window.ts, outside React.
// - Under a finger it is a sheet: folded, it rests at the sheet's lowest height (chat-sheet.ts).
import {
  Component,
  createElement as h,
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { CollapseIcon, ExpandIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { useCarried } from './carried-files.ts';
import { ChatEdges, FieldEdge } from './chat-edges.ts';
import { useChatKey } from './chat-keys.ts';
import { useChatMessages } from './chat-messages.ts';
import { byPointer, ChatFoot, ChatHead, FoldedButton, keepField, LastLine, menuLines, oneLine, useChatMenu, type Asked, type ChatOwn } from './chat-parts.ts';
import { CORNERS, type ChatBounds, type ChatDock, type ChatPlace, type NamedCorner } from './chat-place.ts';
import { ChatSheet } from './chat-sheet.ts';
import { createChatWindow, type ChatHousing, type WindowAsk } from './chat-window.ts';
import type { ComposerHousing } from './composer-housing.ts';
import { useTouchScope } from './density.ts';
import { focusables } from './focus.ts';
import { IconButton } from './icon-button.ts';
import { openedFrom } from './layers.ts';
import { controlAt } from './menu-host.ts';
import type { MenuEntry } from './menu.ts';
import { joinRefs, ownEvents, renderPart, useBrowserLayoutEffect, type RenderProp } from './parts.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import type { SheetProps } from './sheet.ts';
import { useLatest, usePointerDrag } from './use-pointer-drag.ts';

export type { ChatBounds, ChatDock, ChatPlace } from './chat-place.ts';
export type { ChatHousing } from './chat-window.ts';

export type ChatProps = {
  /** A column of the page, a window over it, or folded to its field. */
  housing: ChatHousing;
  /** Asked for by Fold, Open and the key: give it back as `housing`. Left out, the chat neither folds nor opens. */
  onHousing?(housing: ChatHousing): void;
  /** What Open opens when the chat has been folded for as long as the page is there. Default floating. */
  openTo?: 'docked' | 'floating';
  /** What it is folded to: its field, with the last answer over it, or a round button (ChatButton), where a page has no
   *  room for that. What is typed stays, and is not to be seen in the button. Default field. */
  foldTo?: 'field' | 'button';
  /** The chat's name, in its head. */
  title: string;
  /** What the title opens: the other chats (ChatList). Left out, the title is only words. */
  list?: ReactNode;
  listOpen?: boolean;
  onListOpen?(open: boolean): void;
  /** Icon buttons in the head, before Larger and Fold. */
  actions?: ReactNode;
  /** What is said (Talk), or what stands in its place while nobody answers (StepsCard). */
  children: ReactNode;
  /** What is typed: a Composer, and over it whatever goes with it (Suggestions). */
  composer: ReactNode;
  /** Folded, the last answer in one line over the field. It is said to a screen reader as it comes, once. */
  last?: string;
  /** Folded while work goes on: the step it is at, and when it began (ms since the epoch), in the place of `last`. */
  working?: { step: string; startedAt?: number } | null;
  /**
   * Where the floating window stands and how large it is. A place given anew moves it there; what a person makes of it
   * stands whether it is given back or not. A place kept on a larger screen is fitted into this one.
   */
  place?: ChatPlace;
  defaultPlace?: ChatPlace;
  /** At each frame of a move or a resize, for what goes along with it. Set no state here. */
  onPlaceInput?(place: ChatPlace): void;
  /** Once, when it was let go, or moved by a key or from the menu. */
  onPlace?(place: ChatPlace): void;
  /** How small and how large a person can make it. Default 320 × 400 to 640 × 85% of what it stands in. */
  bounds?: Partial<ChatBounds>;
  /** Kept free at the top of what it stands in: a bar of the application's. Default 8. */
  top?: number;
  /** The floating window at its largest, in the middle. Left out, the chat keeps it itself. */
  large?: boolean;
  onLarge?(large: boolean): void;
  /** Docked, how wide it is. As with `place`, given anew it is taken. */
  dockWidth?: number;
  defaultDockWidth?: number;
  onDockInput?(width: number): void;
  onDockWidth?(width: number): void;
  /** Docked: its side (default end), the least and the most of its width, and what a double press gives back. Default 300
   *  to 480, 340. */
  dock?: ChatDock;
  /** Opens the chat with the keyboard in its field, and folds it. Default ⌘ J; false for none. */
  keys?: string | false;
  /** What it is under a finger: a sheet, with these of its own, or (false) nothing at all. */
  sheet?: Omit<SheetProps, 'children'> | false;
  /** Its name to assistive technology. Default "Chat". */
  label?: string;
  /** More lines for the window's own menu. */
  menu?: readonly MenuEntry[];
  ref?: Ref<HTMLElement>;
  render?: RenderProp<{ housing: ChatHousing; large: boolean }>;
};

/** How long an answer has been still before it is said as a whole. */
const SETTLED = 1000;

export function Chat(props: ChatProps): JSX.Element {
  // Where the chat stands in the page, whatever it is drawn as there.
  const here = useRef<HTMLSpanElement | null>(null);
  const touch = useTouchScope(() => here.current);
  const { housing, onHousing, openTo = 'floating', keys = '⌘ J' } = props;
  const words = useChatMessages();
  const folded = housing === 'folded';
  const round = props.foldTo === 'button';
  /** Folded to its field: what is typed is one line, and in sight. */
  const low = folded && !round;
  const root = useRef<HTMLElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const foot = useRef<HTMLDivElement | null>(null);

  const [largeOwn, setLargeOwn] = useState(false);
  const large = props.large ?? largeOwn;
  const setLarge = (next: boolean): void => {
    setLargeOwn(next);
    props.onLarge?.(next);
  };
  const [listOwn, setListOwn] = useState(false);
  const listOpen = (props.listOpen ?? listOwn) && !folded;
  const setList = (next: boolean): void => {
    setListOwn(next);
    if (next !== (props.listOpen ?? listOwn)) props.onListOpen?.(next);
  };

  // --------------------------------------------------------------------------------------------- open and folded
  const from = useRef<'docked' | 'floating'>(openTo);
  /** What a person asked for, and what had the keyboard then: the chat's own, or something else in the page. */
  const asked = useRef<{ by: Asked; had: Element | null; own: boolean } | null>(null);
  const turn = (to: ChatHousing, by: Asked): void => {
    const had = root.current?.ownerDocument.activeElement ?? null;
    asked.current = { by, had, own: Boolean(root.current && had && openedFrom(root.current, had)) };
    if (to === 'folded') setList(false);
    onHousing?.(to);
  };
  const open = (by: Asked): void => turn(from.current, by);
  const fold = (by: Asked): void => turn('folded', by);
  const active = onHousing ? keys : false;
  useChatKey(active, () => root.current, () => {
    if (!root.current?.hasAttribute('data-dragging')) (folded ? open : fold)('key');
  });

  const field = (): HTMLElement | null => foot.current?.querySelector<HTMLElement>('textarea, input:not([type="file"]), [contenteditable]') ?? null;
  const talk = (): HTMLElement | null => body.current?.querySelector<HTMLElement>('.pu-talk__log') ?? null;

  useBrowserLayoutEffect(() => {
    if (housing !== 'folded') from.current = housing;
  }, [housing]);

  // Where the keyboard goes as the chat is folded and opened. The field keeps it if it has it.
  const before = useRef(folded);
  useBrowserLayoutEffect(() => {
    if (before.current === folded) return;
    before.current = folded;
    const why = asked.current;
    asked.current = null;
    const el = root.current;
    if (!el) return;
    const at = el.ownerDocument.activeElement as HTMLElement | null;
    const lost = !at || at === el.ownerDocument.body;
    const inside = Boolean(at && el.contains(at));
    if (!folded) {
      // Opened by the person, it takes the keyboard, unless they have gone on to something else since.
      if (why && (lost || inside || at === why.had)) (touch ? talk() : field())?.focus({ preventScroll: true });
      return;
    }
    if (touch) return void (inside && at!.blur());
    const gone = inside && !(low && foot.current?.contains(at));
    if (!gone && !(lost && why?.own)) return;
    // What had it is out of sight. By the key it goes to the field; by the pointer it is the page's; and else it goes to
    // what brings all this back.
    if (why?.by === 'pointer') at?.blur();
    else if (why?.by === 'key' && low) field()?.focus({ preventScroll: true });
    else (el.querySelector<HTMLElement>(low ? '.pu-composer__open' : '.pu-chatbutton') ?? focusables(foot.current!)[0])?.focus({ preventScroll: true });
  }, [folded]);

  // Folded, the talk is out of sight, and what it says to a screen reader is not heard from there.
  const last = oneLine(props.last ?? '');
  const heard = useRef(last);
  const busy = Boolean(props.working);
  useEffect(() => {
    if (!folded) heard.current = last;
    if (busy || !last || last === heard.current) return;
    const timer = setTimeout(() => {
      heard.current = last;
      announce(last, root.current?.ownerDocument);
    }, SETTLED);
    return () => clearTimeout(timer);
  }, [folded, busy, last]);

  // ------------------------------------------------------------------------------------------- the field's own
  const files = useRef<((files: readonly File[]) => void) | null>(null);
  const { over, handlers } = useCarried(root, {
    takes: () => files.current !== null,
    onFiles: (all) => {
      if (all.length) files.current?.(all);
    },
  });
  const carried: typeof handlers = {
    ...handlers,
    // What the field has taken is not taken again.
    onDrop: (event) => {
      if (!event.defaultPrevented) handlers.onDrop(event);
    },
  };
  const latest = useLatest({ open, talk });
  /** How tall the field was pulled, in pixels; 0, it is as tall as its text. */
  const least = useRef(0);
  // A keyboard put to a tablet, or taken from it, makes the sheet a window or the window a sheet, with a field of its own.
  const form = useMemo(() => ({}), [touch]);
  const typed = useRef<NonNullable<ComposerHousing['typed']>['current']>(null);
  const composerHousing = useMemo<ComposerHousing>(
    () => ({
      form,
      typed,
      folded: low,
      over,
      files,
      edge: low || touch ? null : h(FieldEdge, { foot, words, least }),
      onOpen: () => latest.current.open('press'),
      talk: () => latest.current.talk(),
    }),
    [form, low, over, touch, words],
  );

  // The window outlives what it is drawn as: a chat that was a sheet for a while is where it was.
  const ask = useRef<WindowAsk | null>(null);
  const [window] = useState(() => createChatWindow(() => ask.current!));
  const own: ChatOwn = {
    props,
    words,
    label: props.label ?? words.chat,
    folded,
    round,
    touch,
    root,
    body,
    foot,
    window,
    ask,
    large,
    setLarge,
    open,
    fold,
    keys: active || undefined,
    housing: composerHousing,
    carried,
    list: { open: listOpen, set: setList },
    field,
  };
  return h(
    Fragment,
    null,
    h('span', { ref: here, hidden: true }),
    touch ? (props.sheet === false ? null : h(ChatSheet, { own })) : h(Housing, { own, from: () => from.current }),
  );
}

// --------------------------------------------------------------------------------------------- at a desk

/** Told just before the page changes, when `of` has: nothing but a class component is. */
class JustBefore extends Component<{ of: string; tell(): void }> {
  override getSnapshotBeforeUpdate(before: { of: string }): null {
    if (before.of !== this.props.of) this.props.tell();
    return null;
  }
  // (React asks for one beside the other.)
  override componentDidUpdate(): void {}
  override render(): ReactNode {
    return null;
  }
}

/** The chat as a column, a window, or folded: one box, whose place chat-window.ts writes. */
function Housing({ own, from }: { own: ChatOwn; from(): 'docked' | 'floating' }): JSX.Element {
  const { props, words, folded, round, large, setLarge, root, body, foot, ask, window } = own;
  const { housing, dock } = props;
  const frame = useRef<HTMLDivElement | null>(null);
  const room = useRef<HTMLDivElement | null>(null);
  const [first] = useState({ place: props.place ?? props.defaultPlace, width: props.dockWidth ?? props.defaultDockWidth });
  // Which way its page reads and the corner it is in: known once it stands in the page, and asked after every drawing.
  const [stands, setStands] = useState<{ mirrored: boolean; corner?: NamedCorner | undefined }>({ mirrored: false });
  const stood = (): void => {
    const now = { mirrored: window.mirrored(), corner: window.cornered() };
    setStands((was) => (was.mirrored === now.mirrored && was.corner === now.corner ? was : now));
  };
  const floating = housing === 'floating';
  const big = floating && large;

  const place = props.place ?? first.place;
  const dockWidth = props.dockWidth ?? first.width;
  const next: WindowAsk = {
    housing,
    large: big,
    round,
    from: from(),
    place,
    bounds: props.bounds,
    top: props.top,
    dock,
    dockWidth,
    size: words.size,
    onPlaceInput: props.onPlaceInput,
    onPlace: props.onPlace,
    onDockInput: props.onDockInput,
    onDockWidth: props.onDockWidth,
  };
  // All that the window's place depends on.
  const of = JSON.stringify([housing, big, round, place, props.bounds, props.top, dock, dockWidth]);
  useBrowserLayoutEffect(() => {
    ask.current = { ...next, from: from() };
  });
  useBrowserLayoutEffect(() => window.attach({ root: root.current!, frame: frame.current!, body: body.current!, room: room.current!, foot: foot.current! }), [window]);
  useBrowserLayoutEffect(() => window.settle(), [of]);
  useBrowserLayoutEffect(stood);

  // ------------------------------------------------------------------------------------------------ by its head
  const pressed = useRef<Element | null>(null);
  const onControl = (at: Element | null): boolean => {
    const control = at && controlAt(at);
    return Boolean(control && root.current?.contains(control));
  };
  const drag = usePointerDrag<HTMLDivElement>({
    disabled: !floating || large,
    onPress: () => window.press(),
    onStart: (at) => !onControl(pressed.current) && window.take('move', at),
    onMove: (at) => window.move(at),
    onEnd: () => window.drop(),
    onCancel: () => window.back(),
  });

  const corners = CORNERS.map((name): MenuEntry => ({
    id: name,
    label: words.snapTo(name, stands.mirrored),
    disabled: stands.corner === name,
    onSelect: () => window.corner(name),
  }));
  const menu = useChatMenu(own, menuLines(own, floating && !large ? corners : []));

  const rootRef = useMemo(() => joinRefs<HTMLElement | null>(root, props.ref), [props.ref]);
  const [style] = useState(() => firstStyle(props, place, dockWidth));
  return h(
    Fragment,
    null,
    h(JustBefore, { of, tell: window.look }),
    renderPart(
      props.render,
      'div',
      {
        ...ownEvents({ ...own.carried, ...menu.handlers }),
        ref: rootRef,
        // A button is no part of a page to go to.
        ...(folded && round ? {} : { role: 'complementary', 'aria-label': own.label }),
        className: 'pu-chat',
        'data-form': 'window',
        'data-housing': housing,
        'data-fold': folded ? (round ? 'button' : 'field') : undefined,
        'data-large': big ? '' : undefined,
        'data-side': dock?.side === 'start' ? 'start' : undefined,
        style,
        children: [
          folded ? h(round ? FoldedButton : LastLine, { key: 'line', own }) : null,
          h(
            'div',
            { key: 'frame', ref: frame, className: 'pu-chat__frame' },
            h(
              ChatHead,
              {
                own,
                drag: {
                  ref: drag.ref,
                  'data-moves': floating && !large ? '' : undefined,
                  onPointerDownCapture: (event: ReactPointerEvent) => {
                    pressed.current = event.target as Element;
                  },
                  onMouseDown: (event: ReactMouseEvent) => {
                    if (!onControl(event.target as Element)) keepField(own, event);
                  },
                  onDoubleClick: (event: ReactMouseEvent) => {
                    if (floating && !onControl(event.target as Element)) setLarge(!large);
                  },
                },
              },
              floating
                ? h(IconButton, {
                    icon: large ? CollapseIcon : ExpandIcon,
                    label: large ? words.smaller : words.larger,
                    onMouseDown: (event: ReactMouseEvent) => keepField(own, event),
                    onKeyDownCapture: pressOnce,
                    onClick: (event: ReactMouseEvent<HTMLElement>) => {
                      guardSecondPress(event.nativeEvent);
                      setLarge(!large);
                    },
                  })
                : null,
            ),
            h('div', { ref: body, className: 'pu-chat__body' }, h('div', { ref: room, className: 'pu-chat__room' }, props.children)),
            h(ChatFoot, { own }),
          ),
          folded || big ? null : h(ChatEdges, { key: 'edges', own, docked: housing === 'docked', mirrored: stands.mirrored }),
        ],
      },
      { housing, large: big },
    ),
    menu.menu,
  );
}

/** The place it was given, before anything can be measured: on a server, and in the first drawing. Never drawn anew. */
function firstStyle({ housing, large }: ChatProps, place: ChatPlace | undefined, width: number | undefined): CSSProperties | undefined {
  const style: Record<string, string> = {};
  if (housing === 'docked' && width !== undefined) style['--pu-chat-w'] = `${width}px`;
  if (housing === 'floating' && !large && place) {
    style['--pu-chat-inset'] = `${place.y}px auto auto ${place.x}px`;
    style['--pu-chat-w'] = `${place.w}px`;
    style['--pu-chat-h'] = `${place.h}px`;
  }
  return style as CSSProperties;
}
