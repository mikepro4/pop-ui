'use client';
// The values that several things hold, under a row's control: each with how many hold it, the most first, the rest under
// "5 more". A press on one tells the application which to keep; what is kept, and by which of the things, is its doing.
import { createElement as h, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { pressKeys } from './button.ts';
import { isRtl } from './float.ts';
import { useHeldMessages } from './held-messages.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { Tooltip } from './tooltip.ts';

/** One of the values several things hold, and how many of them hold it. */
export type HeldValue<T = unknown> = {
  value: T;
  /** How many hold it. */
  count: number;
  /** Its words. Default: a number as its row writes it, anything else as text. */
  label?: string;
  /** Drawn in place of its words, which are then its name and its tooltip: a Swatch, a word in its own font. */
  picture?: ReactNode;
};

/** Those drawn; the others are under "5 more". One more than these is drawn too: "1 more" would take its place. */
const DRAWN = 3;

/** The values with a holder, the most held first; those held by as many stay in the order given. */
export const heldInOrder = <T>(held: readonly HeldValue<T>[] | undefined): HeldValue<T>[] =>
  (held ?? []).filter((one) => one.count > 0).sort((a, b) => b.count - a.count);

export type HeldValuesProps<T> = {
  label: string;
  /** In order (heldInOrder). Fewer than two: nothing is drawn. */
  held: readonly HeldValue<T>[];
  /** The row's value is under a hand: what was drawn keeps its place, faint, until the hand lets go. */
  busy: boolean;
  off: boolean;
  write(value: T): string;
  onKeep: ((value: T) => void) | undefined;
  /** Where the keyboard goes once the value it was on has gone with the press. */
  focusable(): HTMLElement | null;
};

export function HeldValues<T>(props: HeldValuesProps<T>): JSX.Element | null {
  const { label, busy, off, write, onKeep, focusable } = props;
  const messages = useHeldMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const [stop, setStop] = useState(0);
  // Whether the keyboard is on one of them: a press takes them away, and the focus with them.
  const inside = useRef(false);
  const before = useRef(props.held);
  useBrowserLayoutEffect(() => {
    if (!busy) before.current = props.held;
  });
  useBrowserLayoutEffect(() => {
    if (!inside.current || root.current?.contains(root.current.ownerDocument.activeElement)) return;
    // They went with the keyboard on one of them, and nothing says so of a thing that is gone. It is given on once: from
    // then on where it is is the page's own doing.
    inside.current = false;
    const to = root.current?.querySelector<HTMLElement>('[tabindex="0"]') ?? focusable();
    const doc = to?.ownerDocument;
    if (!to || (doc?.activeElement && doc.activeElement !== doc.body)) return;
    to.focus({ preventScroll: true });
  });
  const held = busy ? before.current : props.held;
  if (held.length < 2) return null;

  const all = held.reduce((sum, one) => sum + one.count, 0);
  const drawn = held.length <= DRAWN + 1 ? held : held.slice(0, DRAWN);
  const rest = held.slice(drawn.length);
  const stops = drawn.length + (rest.length ? 1 : 0);
  const at = Math.min(stop, stops - 1);
  const words = (one: HeldValue<T>): string => one.label ?? write(one.value);
  const still = off || busy;

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !event.currentTarget.contains(event.target as Node)) return;
    const forward = isRtl(event.currentTarget) ? 'ArrowLeft' : 'ArrowRight';
    const back = isRtl(event.currentTarget) ? 'ArrowRight' : 'ArrowLeft';
    const to = event.key === forward ? at + 1 : event.key === back ? at - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? stops - 1 : null;
    if (to === null) return;
    event.preventDefault();
    root.current?.querySelectorAll<HTMLElement>('.pu-held__value')[Math.min(stops - 1, Math.max(0, to))]?.focus({ preventScroll: true });
  };
  const inOne = (one: HeldValue<T>): ReactNode[] => [
    one.picture === undefined
      ? h('bdi', { key: 'words', className: 'pu-held__words' }, words(one))
      : h('span', { key: 'look', className: 'pu-held__look', 'aria-hidden': true }, one.picture),
    h('span', { key: 'count', className: 'pu-held__count', 'aria-hidden': true }, one.count),
  ];
  const one = (each: HeldValue<T>, index: number): JSX.Element => {
    const name = messages.heldBy(words(each), each.count, all);
    return h(Tooltip, {
      key: index,
      label: onKeep ? messages.keep(words(each)) : words(each),
      more: messages.count(each.count, all),
      kind: 'label',
      children: onKeep
        ? h(
            'button',
            {
              type: 'button',
              className: 'pu-held__value',
              ...pressKeys,
              tabIndex: index === at ? 0 : -1,
              'aria-label': name,
              'aria-disabled': still || undefined,
              onFocus: () => setStop(index),
              onClick: () => {
                if (!still) onKeep(each.value);
              },
            },
            inOne(each),
          )
        : h('span', { className: 'pu-held__value', role: 'img', 'aria-label': name }, inOne(each)),
    });
  };
  const lines: MenuEntry[] = rest.map((each, index) => ({
    id: String(index),
    label: words(each),
    ...(each.picture !== undefined ? { icon: each.picture } : {}),
    hint: String(each.count),
    ...(still || !onKeep ? { disabled: true } : {}),
    onSelect: () => onKeep?.(each.value),
  }));

  return h(
    'div',
    {
      ref: root,
      className: 'pu-held',
      role: 'group',
      'aria-label': messages.valuesOf(label),
      'data-off': off || undefined,
      'data-busy': busy || undefined,
      onKeyDown: onKeep ? onKeyDown : undefined,
      onFocus: () => void (inside.current = true),
      onBlur: () => void (inside.current = false),
    },
    drawn.map(one),
    rest.length
      ? h(Menu, {
          key: 'rest',
          items: lines,
          label: messages.valuesOf(label),
          trigger: h(
            'button',
            { type: 'button', className: 'pu-held__value pu-held__rest', ...pressKeys, tabIndex: !onKeep || at === drawn.length ? 0 : -1, onFocus: () => setStop(drawn.length) },
            messages.more(rest.length),
          ),
        })
      : null,
  );
}
