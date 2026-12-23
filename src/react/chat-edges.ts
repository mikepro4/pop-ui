'use client';
// The edges of a chat's window, by which it is made larger and smaller: the inner one of a docked column, all four and
// the corners between them of a window that floats. A press and a drag, a double press for the size it rests at. And the
// top edge of its field, which works the same way.
//
// What the pointer can do the keyboard can: the docked edge is a separator that takes the focus, and so are a floating
// window's end and foot, which between them reach every size there is, and the field's. The other edges are the pointer's
// shortcuts, and a screen reader is not told of them.
import { createElement as h, Fragment, useEffect, useMemo, useRef, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { keepField, type ChatOwn } from './chat-parts.ts';
import { sizeByKey } from './chat-place.ts';
import type { Grip } from './chat-window.ts';
import { watchSize } from './float.ts';
import { showCursor } from './gesture.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { goesNoFurther } from './text-keys.ts';
import { usePointerDrag } from './use-pointer-drag.ts';

const FLOATING = ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'] as const satisfies readonly Grip[];

/** What an edge that takes the focus says of itself; `act` is false for a key that is not its own. */
const separator = (label: string, orientation: 'horizontal' | 'vertical', act: (event: ReactKeyboardEvent) => boolean): Record<string, unknown> => ({
  role: 'separator',
  tabIndex: 0,
  'aria-orientation': orientation,
  'aria-label': label,
  onKeyDown: (event: ReactKeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !act(event)) return;
    event.preventDefault();
    goesNoFurther(event);
  },
});

export function ChatEdges({ own, docked, mirrored }: { own: ChatOwn; docked: boolean; mirrored: boolean }): JSX.Element {
  // The end of a line is the left in a page that reads from the right.
  const kept: readonly Grip[] = ['dock', 's', mirrored ? 'w' : 'e'];
  const edge = (grip: Grip): JSX.Element => h(Edge, { key: grip, own, grip, focused: kept.includes(grip) });
  return h(Fragment, null, docked ? edge('dock') : FLOATING.map(edge));
}

/** One of them; `focused`, the keyboard can come to it. */
function Edge({ own, grip, focused }: { own: ChatOwn; grip: Grip; focused: boolean }): JSX.Element {
  const { window, words } = own;
  const tag = useRef<HTMLSpanElement | null>(null);
  const drag = usePointerDrag<HTMLDivElement>({
    onStart: (at) => window.take(grip, at, tag.current),
    onMove: (at) => window.move(at),
    onEnd: () => window.drop(),
    onCancel: () => window.back(),
  });
  // Its value is written by the window, which knows its size: nothing is drawn for it.
  const ref = useMemo(() => joinRefs<HTMLDivElement | null>(drag.ref, focused ? (el) => window.edge(grip, el) : undefined), [drag.ref, focused, grip, window]);
  return h(
    'div',
    {
      ref,
      className: 'pu-chat__edge',
      'data-edge': grip,
      onMouseDown: (event: ReactMouseEvent) => keepField(own, event),
      onDoubleClick: () => window.rest(grip),
      ...(focused ? separator(words.resize, grip === 's' ? 'horizontal' : 'vertical', (event) => window.key(grip, event)) : {}),
    },
    h('span', { ref: tag, className: 'pu-chat__tag', 'aria-hidden': true }),
  );
}

/**
 * The top edge of the field. What a person makes of it is the least that the field is tall (--pu-composer-least, read in
 * composer.css): a longer text makes it taller still, and a low window leaves it no more than half of itself. `least` is
 * the window's to keep: the field may be folded away, or give way to another chat's, and is as tall when it is back.
 */
export function FieldEdge({ foot, words, least }: Pick<ChatOwn, 'foot' | 'words'> & { least: { current: number } }): JSX.Element {
  const edge = useRef<HTMLDivElement | null>(null);
  const hand = useRef<(ReturnType<typeof measured> & { least: number; free(): void }) | null>(null);
  const within = (selector: string): HTMLElement => edge.current!.closest<HTMLElement>(selector)!;
  const field = (): HTMLElement => within('.pu-composer').querySelector<HTMLElement>('.pu-composer__input')!;
  /** How tall the field is, one of its lines, and the most it may be. */
  const measured = (): { tall: number; line: number; most: number } => {
    const { height, lineHeight } = field().ownerDocument.defaultView!.getComputedStyle(field());
    const line = Number.parseFloat(lineHeight) || 1;
    return { tall: Number.parseFloat(height) || line, line, most: Math.max(line, within('.pu-chat__frame').offsetHeight / 2) };
  };
  /** A least of one line is none. */
  const write = (next: number, line: number): void => {
    least.current = next > line ? next : 0;
    within('.pu-composer').style.setProperty('--pu-composer-least', `${least.current}px`);
  };
  const letGo = (): void => {
    hand.current?.free();
    hand.current = null;
  };
  const drag = usePointerDrag<HTMLDivElement>({
    axis: 'y',
    onStart: () => {
      hand.current = { ...measured(), least: least.current, free: showCursor(edge.current!.ownerDocument, 'edge-row') };
    },
    onMove: (at) => {
      const { tall, line, most } = hand.current!;
      write(Math.min(most, Math.round(tall - at.dy)), line);
    },
    onEnd: letGo,
    onCancel: () => {
      write(hand.current!.least, 0);
      letGo();
    },
  });
  useBrowserLayoutEffect(() => {
    write(least.current, 0);
    return watchSize([field(), within('.pu-chat__frame')], () => {
      const { tall, line, most } = measured();
      const said = { now: Math.round(tall), min: Math.round(line), max: Math.round(most), text: words.size(Math.round(tall)) };
      for (const [name, value] of Object.entries(said)) edge.current?.setAttribute(`aria-value${name}`, String(value));
    });
  }, [words]);
  useEffect(() => letGo, []);
  const ref = useMemo(() => joinRefs<HTMLDivElement | null>(edge, drag.ref), [drag.ref]);
  return h('div', {
    ref,
    className: 'pu-chat__edge',
    'data-edge': 'field',
    // (The field takes a press anywhere else in its box.)
    onMouseDown: (event: ReactMouseEvent) => {
      event.stopPropagation();
      keepField({ foot }, event);
    },
    onDoubleClick: () => write(0, 0),
    ...separator(words.resizeField, 'horizontal', (event) => {
      const { tall, line, most } = measured();
      const lines = sizeByKey(event, Math.round(tall / line), { least: 1, most: Math.floor(most / line), rest: 1 }, { more: 'ArrowUp', less: 'ArrowDown' }, 1);
      if (lines !== null) write(lines * line, line);
      return lines !== null;
    }),
  });
}
