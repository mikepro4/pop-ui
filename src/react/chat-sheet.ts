'use client';
// The chat under a finger: a sheet from the foot of the screen. Nothing of it is moved or sized by hand but the sheet
// itself, whose heights are its housings: at the lowest it is folded, one line and the field; at the others it is open.
// Folded to a button its lowest height is none, and the button stands in the corner of the screen.
//
// While a phone's keyboard is up there is little left over it, and the open sheet takes all of that: the last words of
// the talk stay in view over what is typed.
import { createElement as h, Fragment, useMemo, useRef, useState, type JSX } from 'react';
import { ChatFoot, ChatHead, FoldedButton, LastLine, lineOf, menuLines, useChatMenu, type ChatOwn } from './chat-parts.ts';
import { watchSize } from './float.ts';
import { joinRefs, cx, ownEvents, renderPart, useBrowserLayoutEffect } from './parts.ts';
import { useInsets } from './safe-area.ts';
import { GRAB, Sheet, SheetSteerContext, TOP_BAR, type Detent, type SheetProps, type SheetSteer } from './sheet.ts';

/** Esc is the field's, and the page's: a chat is where a person was working, and is not put away by it. And it is the
 *  landmark it is at a desk. */
const STEER: SheetSteer = { still: true, says: { role: 'complementary' } };
/** Open at its half, no less of the talk than this is seen over the field (px): the last words of it. */
const TALK = 160;

export function ChatSheet({ own }: { own: ChatOwn }): JSX.Element {
  const { props, folded, round, root, body } = own;
  const given: Omit<SheetProps, 'children'> = props.sheet || {};
  const insets = useInsets(true);
  // Open, it is where a person left it.
  const [tall, setTall] = useState<Detent>(given.defaultDetent === 'full' ? 'full' : 'half');
  const drawn = useRef<HTMLDivElement | null>(null);
  const [peek, setPeek] = useState(0);
  // Folded, it is as tall as what it shows: the line, where there is one, and the field, clear of the home strip.
  const low = folded && !round;
  const line = low && lineOf(own) !== '';
  useBrowserLayoutEffect(() => {
    const shown = Array.from(drawn.current?.children ?? []) as HTMLElement[];
    if (!low || !shown.length) return;
    const measure = (): void => {
      const [first, last] = [shown[0]!, shown[shown.length - 1]!];
      setPeek(GRAB + last.offsetTop + last.offsetHeight - first.offsetTop);
    };
    measure();
    return watchSize(shown, measure);
  }, [low, line]);
  // Open, a half of a small screen would be the head and the field and nothing between them.
  const [least, setLeast] = useState(0);
  useBrowserLayoutEffect(() => {
    if (folded || !body.current) return;
    const sides = [body.current.previousElementSibling, body.current.nextElementSibling] as HTMLElement[];
    const measure = (): void => setLeast(sides.reduce((sum, el) => sum + el.offsetHeight, GRAB + TALK));
    measure();
    return watchSize(sides, measure);
  }, [folded]);

  const over = insets.height - insets.top - TOP_BAR;
  const heights: SheetProps['heights'] = {
    ...(peek ? { peek } : {}),
    ...(least > over / 2 ? { half: least } : {}),
    ...given.heights,
    ...(round ? { peek: 0 } : {}),
    ...(insets.keyboard > 0 ? { half: over, full: over } : {}),
  };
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
  const rootRef = useMemo(() => joinRefs<HTMLElement | null>(root, drawn, props.ref), [props.ref]);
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
            'data-fold': folded ? (round ? 'button' : 'field') : undefined,
            children: [
              folded ? h(round ? FoldedButton : LastLine, { key: 'line', own }) : null,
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
