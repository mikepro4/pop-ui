'use client';
// ChatButton: the round button that opens a chat, where a page has no room for its field. A true circle; what there is to
// know stands inside it, and moves nothing: a whole ring while work goes on, a dot while an answer waits to be read. Both
// are in its name too. A press gives its place to the chat, so a second one of the same hand reaches nothing there.
import { createElement as h, type JSX, type MouseEvent as ReactMouseEvent, type Ref } from 'react';
import { ChatIcon } from '../icons/icons.ts';
import { pressKeys } from './button.ts';
import { useChatMessages } from './chat-messages.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { drawIcon, type IconLike } from './parts.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import { Spinner } from './spinner.ts';
import { Tooltip } from './tooltip.ts';

export type ChatButtonState = 'idle' | 'working' | 'unread';

export type ChatButtonProps = {
  /** At rest, while an answer is being made, or while one waits to be read. Default idle. */
  state?: ChatButtonState;
  /** By a press, ↵ or Space. */
  onPress?(): void;
  /** Its name, and its tooltip's first words. Default "Open the chat". */
  label?: string;
  /** The key its tooltip shows, which is for the page to answer. Default ⌘ J; false for none. */
  keys?: string | false;
  /** One sentence in the tooltip, and its description: that it can be dragged, where the page lets it be. */
  more?: string;
  icon?: IconLike;
  ref?: Ref<HTMLButtonElement>;
};

export function ChatButton({ state = 'idle', onPress, label, keys = '⌘ J', more, icon = ChatIcon, ref }: ChatButtonProps): JSX.Element {
  const words = useChatMessages();
  const platform = useKeyPlatform();
  const name = [label ?? words.open, state === 'working' ? words.chatMarks.working : state === 'unread' && words.newAnswer].filter(Boolean).join(', ');
  return h(Tooltip, {
    label: name,
    ...(keys ? { keys } : {}),
    ...(more ? { more } : {}),
    kind: 'label',
    children: h(
      'button',
      {
        ref,
        type: 'button',
        className: 'pu-chatbutton',
        ...pressKeys,
        'data-state': state,
        'aria-label': name,
        'aria-description': more,
        'aria-keyshortcuts': keys ? ariaKeys(keys, platform) : undefined,
        onKeyDownCapture: pressOnce,
        onClick: (event: ReactMouseEvent) => {
          guardSecondPress(event.nativeEvent);
          onPress?.();
        },
      },
      h('span', { className: 'pu-chatbutton__icon' }, drawIcon(icon)),
      state === 'working' ? h(Spinner) : null,
      state === 'unread' ? h('span', { className: 'pu-chatbutton__dot', 'aria-hidden': true }) : null,
    ),
  });
}
