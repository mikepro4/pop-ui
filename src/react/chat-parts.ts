'use client';
// What a chat's window and its sheet both hold, drawn the same in each: the head with the title and its list, the line
// over the folded field, the place of what is typed, and the chat's own menu. (chat.ts says what a chat is.)
import {
  createElement as h,
  useEffect,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { ChevronDownIcon, MinusIcon } from '../icons/icons.ts';
import { pressKeys } from './button.ts';
import type { useCarried } from './carried-files.ts';
import { ChatButton } from './chat-button.ts';
import type { ChatMessages } from './chat-messages.ts';
import type { ChatWindow, WindowAsk } from './chat-window.ts';
import type { ChatProps } from './chat.ts';
import { ChatListContext, ComposerHousingContext, type ComposerHousing } from './composer-housing.ts';
import { IconButton } from './icon-button.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { typedFieldAt, type MenuHow } from './menu-host.ts';
import type { MenuEntry } from './menu.ts';
import { MayBeCut } from './may-be-cut.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { Popover } from './popover.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import { Spinner } from './spinner.ts';
import { Tooltip } from './tooltip.ts';
import { countSeconds } from './work-clock.ts';

/** How a person asked for another housing: by the chat's key, a button's own keys, the pointer, or a line of a menu. */
export type Asked = 'key' | 'press' | 'pointer' | 'menu';

/** What the window and the sheet have in common. */
export type ChatOwn = {
  props: ChatProps;
  words: ChatMessages;
  label: string;
  folded: boolean;
  /** Folded, it is the round button and not the field. */
  round: boolean;
  touch: boolean;
  /** The element with the class of the chat, and in it the talk's and the field's. */
  root: RefObject<HTMLElement | null>;
  body: RefObject<HTMLDivElement | null>;
  foot: RefObject<HTMLDivElement | null>;
  window: ChatWindow;
  /** Read by the window: written by whoever draws it, before it is asked to settle. */
  ask: { current: WindowAsk | null };
  large: boolean;
  setLarge(large: boolean): void;
  open(by: Asked): void;
  fold(by: Asked): void;
  /** Undefined where there is no key, or nothing for it to do. */
  keys: string | undefined;
  housing: ComposerHousing;
  /** Files held over the chat, and let go on it, are the field's. */
  carried: ReturnType<typeof useCarried>['handlers'];
  list: { open: boolean; set(open: boolean): void };
  /** Where a message is typed. */
  field(): HTMLElement | null;
};

/** As much of an answer as a line and a voice are for. */
export const oneLine = (words: string): string => words.replace(/\s+/g, ' ').trim().slice(0, 300);
/** What the line over the folded field says: the work that goes on, or the last answer. Empty, there is no line. */
export const lineOf = ({ props, words }: ChatOwn): string => (props.working ? props.working.step || words.working : oneLine(props.last ?? ''));
/** Whether a click was made by the pointer. */
export const byPointer = (event: ReactMouseEvent): Asked => (event.detail > 0 ? 'pointer' : 'press');

/** The title, which opens the other chats, and the head's buttons. */
export function ChatHead({ own, drag, children }: { own: ChatOwn; drag?: Record<string, unknown>; children?: ReactNode }): JSX.Element {
  const { props, words, fold, keys, list } = own;
  const under = useRef<HTMLSpanElement | null>(null);
  const { title } = props;
  const name = h('span', { className: 'pu-chat__name', dir: 'auto' }, title);
  /** As wide as the window, and no taller than leaves some of the talk in view. */
  const measured = (el: HTMLDivElement | null): void => {
    const frame = own.root.current?.querySelector('.pu-chat__frame');
    if (!el || !frame || own.touch) return;
    el.style.setProperty('--pu-chat-list-w', `${under.current!.offsetWidth}px`);
    el.style.setProperty('--pu-chat-list-h', `${(frame as HTMLElement).offsetHeight}px`);
  };
  /** What is typed next is for the chat that was opened. (Under a finger nothing raises a keyboard but a tap on a field.) */
  const done = (): void => {
    if (!own.touch) own.field()?.focus({ preventScroll: true });
    list.set(false);
  };
  return h(
    'div',
    { ...drag, className: 'pu-chat__head' },
    props.list === undefined
      ? h(MayBeCut, { label: title, at: '.pu-chat__name', children: h('div', { className: 'pu-chat__title' }, name) })
      : h(Popover, {
          label: words.chats,
          open: list.open,
          onOpenChange: list.set,
          anchor: under,
          offset: 4,
          trigger: h('button', { type: 'button', className: 'pu-chat__title', ...pressKeys, 'data-list': '' }, name, h('span', { className: 'pu-chat__more', 'aria-hidden': true }, h(ChevronDownIcon))),
          children: h('div', { ref: measured, className: 'pu-chat__list' }, h(ChatListContext.Provider, { value: { done } }, props.list)),
        }),
    h('span', { ref: under, className: 'pu-chat__under' }),
    h(
      'div',
      { className: 'pu-chat__actions' },
      props.actions,
      props.actions !== undefined && props.actions !== null && (children || props.onHousing) ? h('span', { className: 'pu-chat__divider', 'aria-hidden': true }) : null,
      children,
      props.onHousing
        ? h(IconButton, {
            icon: MinusIcon,
            label: words.fold,
            ...(keys ? { keys } : {}),
            onMouseDown: (event: ReactMouseEvent) => keepField(own, event),
            onKeyDownCapture: pressOnce,
            onClick: (event: ReactMouseEvent<HTMLElement>) => {
              guardSecondPress(event.nativeEvent);
              fold(byPointer(event));
            },
          })
        : null,
    ),
  );
}

/** A press beside the field that acts at once leaves the keyboard in it. */
export function keepField({ foot }: Pick<ChatOwn, 'foot'>, event: ReactMouseEvent): void {
  const at = foot.current?.ownerDocument.activeElement;
  if (at && foot.current!.contains(at) && typedFieldAt(at)) event.preventDefault();
}

/** Over the folded field: the last answer, or the work that is going on, in one line. A press opens the chat. */
export function LastLine({ own }: { own: ChatOwn }): JSX.Element | null {
  const { words, open, keys, props } = own;
  const { working } = props;
  const platform = useKeyPlatform();
  const seconds = useRef<HTMLSpanElement | null>(null);
  /** When the work began, where that is known. */
  const since = Number.isFinite(working?.startedAt) ? working!.startedAt! : null;
  useEffect(() => {
    const el = seconds.current;
    if (!el || since === null) return;
    return countSeconds(el.ownerDocument, since, (n) => {
      el.textContent = words.seconds(n);
    });
  }, [since, words]);
  const said = lineOf(own);
  if (!said) return null;
  return h(Tooltip, {
    label: words.open,
    ...(keys ? { keys } : {}),
    kind: 'label',
    children: h(
      'button',
      {
        type: 'button',
        className: 'pu-chat__line',
        ...pressKeys,
        'data-working': working ? '' : undefined,
        'aria-label': `${words.open}: ${said}`,
        'aria-keyshortcuts': keys ? ariaKeys(keys, platform) : undefined,
        onMouseDown: (event: ReactMouseEvent) => keepField(own, event),
        onKeyDownCapture: pressOnce,
        onClick: (event: ReactMouseEvent<HTMLElement>) => {
          guardSecondPress(event.nativeEvent);
          open(byPointer(event));
        },
      },
      working ? h(Spinner, { size: 'sm' }) : null,
      h('span', { className: 'pu-chat__said', dir: 'auto' }, said),
      since === null ? null : h('span', { ref: seconds, className: 'pu-chat__seconds' }),
    ),
  });
}

/**
 * What stands where the chat is folded to a button. It comes as the chat is folded, so what there was to read then has
 * been read; another last answer, or work that has ended since, has not.
 */
export function FoldedButton({ own }: { own: ChatOwn }): JSX.Element {
  const { props, keys, open } = own;
  const busy = Boolean(props.working);
  const last = oneLine(props.last ?? '');
  const [read] = useState(last);
  const [worked, setWorked] = useState(busy);
  if (busy && !worked) setWorked(true);
  return h(ChatButton, {
    state: busy ? 'working' : worked || (last && last !== read) ? 'unread' : 'idle',
    onPress: () => open('press'),
    keys: keys ?? false,
  });
}

/** What is typed: told what it stands in. */
export function ChatFoot({ own }: { own: ChatOwn }): JSX.Element {
  return h('div', { ref: own.foot, className: 'pu-chat__foot' }, h(ComposerHousingContext.Provider, { value: own.housing }, own.props.composer));
}

/** The lines of the window's own menu; `more` stand after the first of them. */
export function menuLines(own: ChatOwn, more: readonly MenuEntry[] = []): MenuEntry[] {
  const { props, words, folded, large, setLarge, open, fold, keys, touch } = own;
  const key = keys ? { keys } : {};
  const lines: MenuEntry[] = [];
  if (props.housing === 'floating' && !touch) lines.push({ id: 'large', label: large ? words.smaller : words.larger, onSelect: () => setLarge(!large) });
  if (props.onHousing) lines.push(folded ? { id: 'open', label: words.open, ...key, onSelect: () => open('menu') } : { id: 'fold', label: words.fold, ...key, onSelect: () => fold('menu') });
  for (const group of [more, props.menu ?? []]) if (group.length) lines.push(...(lines.length ? [{ type: 'separator' } as const] : []), ...group);
  return lines;
}

/**
 * The chat's own menu, for every right click that nothing inside it has answered but one in a text field, and for a
 * finger held on its head: put on its root.
 */
export function useChatMenu(own: ChatOwn, lines: readonly MenuEntry[]): { handlers: Record<string, unknown>; menu: ReactElement | null } {
  const menu = useOwnMenu(own.root, lines, 'chat', {
    name: own.label,
    accepts: (target: Element, how: MenuHow) => how !== 'touch' || target.closest('.pu-chat__head') !== null,
  });
  return {
    handlers: {
      ...menu.attributes,
      ...menu.handlers,
      onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
        if (!typedFieldAt(event.target as Element)) menu.handlers.onContextMenu(event);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        const target = event.target as HTMLElement;
        if (event.defaultPrevented || !isMenuKey(event) || typedFieldAt(target) || !menu.opens('keyboard', target)) return;
        event.preventDefault();
        menu.show(placeAt(target), own.root.current);
      },
    },
    menu: menu.menu,
  };
}
