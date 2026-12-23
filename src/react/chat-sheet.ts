'use client';
// The chat under a finger: a sheet from the foot of the screen. Nothing of it is moved or sized by hand but the sheet
// itself, whose heights are its housings: at the lowest it is folded, one line and the field; at the others it is open.
//
// While a phone's keyboard is up there is little left over it, and the open sheet takes all of that: the last words of
// the talk stay in view over what is typed.
import { createElement as h, Fragment, useMemo, useRef, useState, type JSX } from 'react';
import { ChatFoot, ChatHead, LastLine, lineOf, menuLines, useChatMenu, type ChatOwn } from './chat-parts.ts';
import { watchSize } from './float.ts';
import { joinRefs, cx, ownEvents, renderPart, useBrowserLayoutEffect } from './parts.ts';
import { useInsets } from './safe-area.ts';
import { GRAB, Sheet, SheetSteerContext, TOP_BAR, type Detent, type SheetProps, type SheetSteer } from './sheet.ts';

/** Esc is the field's, and the page's: a chat is where a person was working, and is not put away by it. */
const STEER: SheetSteer = { still: true };

export function ChatSheet({ own }: { own: ChatOwn }): JSX.Element {
  const { props, folded, root, body } = own;
  const given: Omit<SheetProps, 'children'> = props.sheet || {};
  const insets = useInsets(true);
  // Open, it is where a person left it.
  const [tall, setTall] = useState<Detent>(given.defaultDetent === 'full' ? 'full' : 'half');
  const low = useRef<HTMLDivElement | null>(null);
  const [peek, setPeek] = useState(0);
  // Folded, it is as tall as what it shows: the line, where there is one, and the field, clear of the home strip.
  const line = folded && lineOf(own) !== '';
  useBrowserLayoutEffect(() => {
    const shown = Array.from(low.current?.children ?? []) as HTMLElement[];
    if (!folded || !shown.length) return;
    const measure = (): void => {
      const [first, last] = [shown[0]!, shown[shown.length - 1]!];
      setPeek(GRAB + last.offsetTop + last.offsetHeight - first.offsetTop);
    };
    measure();
    return watchSize(shown, measure);
  }, [folded, line]);

  const over = insets.height - insets.top - TOP_BAR;
  const heights: SheetProps['heights'] = { ...(peek ? { peek } : {}), ...given.heights, ...(insets.keyboard > 0 ? { half: over, full: over } : {}) };
  const onDetent = (to: Detent | 'closed'): void => {
    given.onDetent?.(to);
    if (to === 'peek' || to === 'closed') {
      if (!folded) own.fold('pointer');
      return;
    }
    setTall(to);
    if (folded) own.open('pointer');
  };

  const menu = useChatMenu(own, menuLines(own));
  const rootRef = useMemo(() => joinRefs<HTMLElement | null>(root, low, props.ref), [props.ref]);
  return h(
    Fragment,
    null,
    h(
      SheetSteerContext.Provider,
      { value: STEER },
      h(Sheet, {
        side: folded ? false : 'auto',
        detents: ['peek', 'half', 'full'],
        ...given,
        label: given.label ?? own.label,
        className: cx('pu-chat-sheet', given.className),
        heights,
        detent: folded ? 'peek' : tall,
        onDetent,
        children: renderPart(
          props.render,
          'div',
          {
            ...ownEvents({ ...own.carried, ...menu.handlers }),
            ref: rootRef,
            className: 'pu-chat',
            'data-form': 'sheet',
            'data-housing': props.housing,
            children: [
              folded ? h(LastLine, { key: 'line', own }) : null,
              h(
                'div',
                { key: 'frame', className: 'pu-chat__frame' },
                h(ChatHead, { own }),
                // What is said scrolls under the finger, and the sheet stays where it is.
                h('div', { ref: body, className: 'pu-chat__body', 'data-pu-no-drag': '' }, h('div', { className: 'pu-chat__room' }, props.children)),
                h(ChatFoot, { own }),
              ),
            ],
          },
          { housing: props.housing, large: false },
        ),
      }),
    ),
    menu.menu,
  );
}
